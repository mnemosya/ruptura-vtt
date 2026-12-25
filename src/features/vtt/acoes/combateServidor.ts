import "server-only";

/**
 * O que as actions do combate dividem: quem pode, ler e gravar a trilha,
 * e levar PA e Reações para a ficha. Fora do `"use server"` de propósito:
 * nada daqui é chamável pelo navegador.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { characterDerivedFormulas, computeDerivedStats, normalizeCharacter, type Character, type CharacterRulesPayload } from "@/lib/character";
import { getCharacterRules } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import { readSelectedTokenHud, updateLinkedSelectedTokenCharacter } from "@/lib/vtt/hudStorage";
import { atualizarTrilha, carregarTrilha, type TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import { gastosParaFicha, paDaFicha, type EstadoTrilha } from "../combate/modelo";
import { trilhaDeJson, trilhaParaJson } from "../combate/serializacao";
import { diffTrilha, paraComparavel, payloadDoEvento } from "../painel/feed/eventosCombate";

const TENTATIVAS = 4;

export interface LinhaToken { id: string; nome: string; lado: "pj" | "pn" | "neutro"; character_id: string | null; condicoes: string[] | null }

export async function papel(campaignId: string): Promise<"narrator" | "player" | null> {
  const acesso = await resolveCampaignAccess(campaignId);
  return acesso.kind === "ok" ? (acesso.role === "narrator" ? "narrator" : "player") : null;
}

/**
 * Pela projeção da mesa: `vtt_tokens` não tem leitura direta, e
 * `character_id` só vem para quem controla o token. Quem chama já
 * conferiu que a cena é da campanha.
 */
export async function tokensDaCena(sceneId: string, ids?: readonly string[]): Promise<LinhaToken[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("read_vtt_scene_tokens", { p_scene_id: sceneId });
  if (error) throw new Error("Falha ao ler os tokens da cena.");
  const linhas = (data as LinhaToken[] | null) ?? [];
  return ids ? linhas.filter((t) => ids.includes(t.id)) : linhas;
}

export async function regras(): Promise<CharacterRulesPayload | null> {
  const doc = await getCharacterRules().catch(() => null);
  return (doc?.payload as CharacterRulesPayload | undefined) ?? null;
}

/** O que a ficha diz de PA, Reações e deslocamento. */
export function recursosDaFicha(payload: unknown, r: CharacterRulesPayload | null) {
  const c = normalizeCharacter(payload);
  const d = computeDerivedStats(c.atributos, r, c.mana_bonus_ruptura ?? 0, characterDerivedFormulas(c));
  return {
    character: c, derived: d,
    trilha: {
      ...paDaFicha(d.pa_max, c.estado_jogo?.pa_gastos ?? 0),
      reacoesTotal: d.reacoes_por_rodada, reacoesGastas: c.estado_jogo?.reacoes_usadas ?? 0, desloc: d.andar_m,
    },
  };
}

/** Best-effort: a jogada já foi gravada, o registro não pode desfazê-la. */
export async function registrar(campaignId: string, antes: unknown, depois: unknown): Promise<void> {
  try {
    for (const e of diffTrilha(paraComparavel(antes), paraComparavel(depois))) {
      await addLog({ campaignId, type: "combate_vtt", visibility: "public", payload: payloadDoEvento(e) });
    }
  } catch { /* ver acima */ }
}

/**
 * Leva PA e Reações da trilha para a ficha de quem mudou. `mais` entra na
 * mesma gravação (a munição do ataque), para a ficha nunca ficar pela metade.
 */
export async function espelharNasFichas(
  campaignId: string, antes: EstadoTrilha, depois: EstadoTrilha, mais?: { tokenId: string; mudar: (c: Character) => Character },
): Promise<void> {
  const velho = new Map(antes.participantes.map((p) => [p.id, p]));
  const mudou = depois.participantes.filter((p) => {
    const v = velho.get(p.id);
    return p.id === mais?.tokenId || (v && (v.paGasto !== p.paGasto || v.paTotal !== p.paTotal || (v.reacoesGastas ?? 0) !== (p.reacoesGastas ?? 0)));
  });
  if (mudou.length === 0) return;
  const r = await regras();
  await Promise.all(mudou.map(async (p) => {
    for (let i = 0; i < 3; i++) {
      try {
        const hud = await readSelectedTokenHud(p.id);
        if (!hud || String(hud.campaignId) !== campaignId || !hud.character || !hud.characterUpdatedAt || hud.canControl !== true) return;
        const { character, derived } = recursosDaFicha(hud.character, r);
        const jogo = character.estado_jogo ?? {};
        const pa = gastosParaFicha(derived.pa_max, p);
        const reacoes = p.reacoesGastas ?? 0;
        const extra = p.id === mais?.tokenId ? mais.mudar : null;
        if (!extra && (jogo.pa_gastos ?? 0) === pa && (jogo.reacoes_usadas ?? 0) === reacoes) return;
        await updateLinkedSelectedTokenCharacter({
          tokenId: p.id, expectedUpdatedAt: hud.characterUpdatedAt,
          payload: normalizeCharacter({
            ...(extra ? extra(character) : character),
            estado_jogo: {
              ...jogo, pa_gastos: pa, reacoes_usadas: reacoes,
              // Mesma limpeza do Console ao devolver uma Reação.
              ...(reacoes < (jogo.reacoes_usadas ?? 0) && (jogo.defesas_sem_reacao ?? 0) > 0 ? { defesas_sem_reacao: 0 } : {}),
            },
          }, derived),
        });
        return;
      } catch { /* a ficha mudou no meio: relê e tenta de novo */ }
    }
  }));
}

/** Lê, transforma e grava, repetindo se outra pessoa gravou no meio. */
export async function gravar(sceneId: string, transicao: (e: EstadoTrilha) => EstadoTrilha): Promise<
  { ok: true; trilha: TrilhaPersistida; antes: EstadoTrilha; depois: EstadoTrilha } | { ok: false; erro: string }
> {
  let erro = "Outra pessoa mexeu no combate ao mesmo tempo. Tente de novo.";
  for (let i = 0; i < TENTATIVAS; i++) {
    const atual = await carregarTrilha(sceneId);
    const antes = trilhaDeJson(atual?.estado);
    if (!atual || !antes) return { ok: false, erro: "Não há combate nesta cena." };
    const depois = transicao(antes);
    if (depois === antes) return { ok: true, trilha: atual, antes, depois };
    const r = await atualizarTrilha({ sceneId, estado: trilhaParaJson(depois), revisionEsperada: atual.revision });
    if (r.ok && r.trilha) return { ok: true, trilha: r.trilha, antes, depois };
    const nova = await carregarTrilha(sceneId).catch(() => null);
    // Mesma revisão = não foi corrida, foi recusa: repetir não adianta.
    if (nova?.revision === atual.revision) { erro = r.erro ?? erro; break; }
  }
  return { ok: false, erro };
}

export async function cenaEhDaCampanha(campaignId: string, sceneId: string): Promise<boolean> {
  const client = await getScopedTableClient();
  const { data } = await client.from("vtt_scenes").select("id").eq("id", sceneId).eq("campaign_id", campaignId).maybeSingle();
  return !!data;
}
