import "server-only";

/**
 * O que as actions do combate dividem: quem pode, ler e gravar a trilha,
 * e levar PA e Reações para a ficha. Fora do `"use server"` de propósito:
 * nada daqui é chamável pelo navegador.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { lerAjustes } from "@/lib/campaign/ajustes";
import { characterDerivedFormulas, computeDerivedStats, normalizeCharacter, type Character, type CharacterRulesPayload } from "@/lib/character";
import { getCharacterRules } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import { readSelectedTokenHud, updateLinkedSelectedTokenCharacter } from "@/lib/vtt/hudStorage";
import { atualizarTrilha, carregarTrilha, type TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import { ESTADO_LIMPO, espelhar, espelhoDaFicha, espelhoDoToken } from "../combate/estado";
import type { Efeito } from "../combate/efeitos";
import { MAGIA_FORA, type Corpos, sobrou, cenaSemCombate, corposQueMudaram, ehFora, mudancaFora, somarMudancas } from "../combate/fora";
import { gastosParaFicha, incapazPor, paDaFicha, type EstadoTrilha, type QuemEntra } from "../combate/modelo";
import { trilhaDeJson, trilhaParaJson } from "../combate/serializacao";
import { diffTrilha, paraComparavel, payloadDoEvento } from "../painel/feed/eventosCombate";
import { seguirSem } from "@/lib/logger";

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
  const doc = await getCharacterRules().catch(seguirSem("combateServidor.getCharacterRules", null));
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

/** Cada token como entra no combate: PA, Reações e condições de agora. */
export async function quemEntra(tokens: readonly LinhaToken[]): Promise<QuemEntra[]> {
  const ids = [...new Set(tokens.map((t) => t.character_id).filter((id): id is string => !!id))];
  const fichas = new Map<string, unknown>();
  if (ids.length > 0) {
    const client = await getScopedTableClient();
    const { data } = await client.from("characters").select("id, payload").in("id", ids);
    for (const f of (data as { id: string; payload: unknown }[] | null) ?? []) fichas.set(f.id, f.payload);
  }
  const r = ids.length > 0 ? await regras() : null;
  return tokens.map((t) => {
    const doToken = espelhar(ESTADO_LIMPO, espelhoDoToken(t.condicoes), t.lado === "pj", 1).estado, base: QuemEntra = {
      id: t.id, nome: t.nome, lado: t.lado,
      incapaz: incapazPor(doToken), estado: doToken,
    };
    const payload = t.character_id ? fichas.get(t.character_id) : undefined;
    if (!payload) return base;
    try {
      const x = recursosDaFicha(payload, r), f = x.trilha, estado = espelhar(ESTADO_LIMPO, espelhoDaFicha(x.character, x.derived.pe_max), t.lado === "pj", 1, 0).estado;
      return { ...base, estado, incapaz: incapazPor(estado), paTotal: f.paTotal, paGasto: f.paGasto, reacoesTotal: f.reacoesTotal, desloc: f.desloc };
    } catch { return base; }
  });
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
 * Sem combate, só `mais` vale: PA e Reações da ficha ficam como estão.
 */
export async function espelharNasFichas(
  campaignId: string, antes: EstadoTrilha, depois: EstadoTrilha, mais?: { tokenId: string; mudar: (c: Character) => Character },
): Promise<void> {
  const fora = ehFora(depois), velho = new Map(antes.participantes.map((p) => [p.id, p]));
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
        if (fora ? !extra : !extra && (jogo.pa_gastos ?? 0) === pa && (jogo.reacoes_usadas ?? 0) === reacoes) return;
        await updateLinkedSelectedTokenCharacter({
          tokenId: p.id, expectedUpdatedAt: hud.characterUpdatedAt,
          payload: normalizeCharacter({
            ...(extra ? extra(character) : character),
            ...(fora ? {} : { estado_jogo: {
              ...jogo, pa_gastos: pa, reacoes_usadas: reacoes,
              // Mesma limpeza do Console ao devolver uma Reação.
              ...(reacoes < (jogo.reacoes_usadas ?? 0) && (jogo.defesas_sem_reacao ?? 0) > 0 ? { defesas_sem_reacao: 0 } : {}),
            } }),
          }, derived),
        });
        return;
      } catch { /* a ficha mudou no meio: relê e tenta de novo */ }
    }
  }));
}

/** Lê, transforma e grava, repetindo se outra pessoa gravou no meio. */
export async function gravar(sceneId: string, transicao: (e: EstadoTrilha) => EstadoTrilha): Promise<
  { ok: true; trilha: TrilhaPersistida; antes: EstadoTrilha; depois: EstadoTrilha } | { ok: false; erro: string; semCombate?: true }
> {
  let erro = "Outra pessoa mexeu no combate ao mesmo tempo. Tente de novo.";
  for (let i = 0; i < TENTATIVAS; i++) {
    const atual = await carregarTrilha(sceneId);
    const antes = trilhaDeJson(atual?.estado);
    if (!atual || !antes) return { ok: false, erro: "Não há combate nesta cena.", semCombate: true };
    const depois = transicao(antes);
    if (depois === antes) return { ok: true, trilha: atual, antes, depois };
    const r = await atualizarTrilha({ sceneId, estado: trilhaParaJson(depois), revisionEsperada: atual.revision });
    if (r.ok && r.trilha) return { ok: true, trilha: r.trilha, antes, depois };
    const nova = await carregarTrilha(sceneId).catch(seguirSem("combateServidor.carregarTrilha", null));
    // Mesma revisão = não foi corrida, foi recusa: repetir não adianta.
    if (nova?.revision === atual.revision) { erro = r.erro ?? erro; break; }
  }
  return { ok: false, erro };
}

const campanhas = new Map<string, string>();
async function campanhaDaCena(sceneId: string): Promise<string | null> {
  const ja = campanhas.get(sceneId);
  if (ja) return ja;
  const client = await getScopedTableClient(), { data } = await client.from("vtt_scenes").select("campaign_id").eq("id", sceneId).maybeSingle();
  if (data?.campaign_id) campanhas.set(sceneId, data.campaign_id as string);
  return (data?.campaign_id as string | undefined) ?? null;
}

export interface LinhaFora { id: string; created_at: string; payload: Record<string, unknown> }
/** As magias que duram, lançadas sem combate: cada mudança, da mais antiga para a mais nova. */
export async function linhasFora(sceneId: string): Promise<LinhaFora[]> {
  const campaignId = await campanhaDaCena(sceneId);
  if (!campaignId) return [];
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select("id, created_at, payload").eq("campaign_id", campaignId).eq("type", MAGIA_FORA).eq("payload->>sceneId", sceneId).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as LinhaFora[]).reverse();
}
export const valendoFora = async (sceneId: string): Promise<{ efeitos: Efeito[]; corpos: Corpos }> => somarMudancas((await linhasFora(sceneId)).map((l) => l.payload));

/** Guarda o que mudou nas magias que duram e no que cada um carrega, sem combate. */
export async function guardarFora(sceneId: string, antes: readonly Efeito[], depois: readonly Efeito[], corpos: Corpos = {}): Promise<void> {
  const mudou = mudancaFora(antes, depois, corpos), campaignId = mudou && await campanhaDaCena(sceneId);
  if (mudou && campaignId) await addLog({ campaignId, type: MAGIA_FORA, visibility: "public", payload: { sceneId, ...mudou } });
}

/** Sem combate: tira o que ficou guardado de uma condição que já saiu da ficha. Só na mesa do narrador, que lê todas. */
export async function conferirFora(sceneId: string): Promise<void> {
  const { corpos } = await valendoFora(sceneId), tokens = await tokensDaCena(sceneId), x = sobrou(corpos, (id) => tokens.find((t) => t.id === id)?.condicoes ?? null);
  if (Object.keys(x).length && !trilhaDeJson((await carregarTrilha(sceneId))?.estado)) await guardarFora(sceneId, [], [], x);
}

/** O combate da cena ou, sem ele, uma trilha com `ids` e com quem carrega algo guardado. */
export async function trilhaOuLivre(sceneId: string, ids: readonly string[], daCena: Promise<LinhaToken[]> = tokensDaCena(sceneId)): Promise<EstadoTrilha> {
  const [atual, tokens] = await Promise.all([carregarTrilha(sceneId), daCena]);
  const emCombate = trilhaDeJson(atual?.estado);
  if (emCombate) return emCombate;
  const [quem, x, umAUm] = await Promise.all([quemEntra(tokens.filter((t) => ids.includes(t.id))), valendoFora(sceneId), liberaUmAUm(sceneId)]);
  // Quem segura alguém conta mesmo sem ter sido chamado; a ficha dele não interessa aqui.
  const outros = await quemEntra(tokens.filter((t) => x.corpos[t.id] && !ids.includes(t.id)).map((t) => ({ ...t, character_id: null })));
  return { ...cenaSemCombate([...quem, ...outros], x.efeitos, x.corpos), liberacaoAutomatica: !umAUm };
}

/** Configurações da mesa: sem combate aberto, a liberação segue o ajuste da campanha. O acesso já foi lido neste pedido. */
async function liberaUmAUm(sceneId: string): Promise<boolean> {
  const campaignId = await campanhaDaCena(sceneId), acesso = campaignId ? await resolveCampaignAccess(campaignId) : null;
  return acesso?.kind === "ok" && lerAjustes(acesso.campaign.ajustes).liberarUmAUm;
}

/** `gravar`, que sem combate calcula o que mudaria e guarda só as magias que duram. */
export async function gravarOuCalcular(sceneId: string, trilha: EstadoTrilha, transicao: (e: EstadoTrilha) => EstadoTrilha): Promise<
  { ok: true; trilha: TrilhaPersistida | null; antes: EstadoTrilha; depois: EstadoTrilha } | { ok: false; erro: string }
> {
  if (!ehFora(trilha)) return gravar(sceneId, transicao);
  const depois = transicao(trilha);
  await guardarFora(sceneId, trilha.efeitos, depois.efeitos, corposQueMudaram(trilha, depois));
  return { ok: true, trilha: null, antes: trilha, depois };
}
/** O mesmo, para quem não leu a trilha antes. `ids`: quem a mudança toca. */
export async function gravarNaCena(sceneId: string, ids: readonly string[], transicao: (e: EstadoTrilha) => EstadoTrilha): ReturnType<typeof gravarOuCalcular> {
  const g = await gravar(sceneId, transicao);
  return g.ok || !g.semCombate ? g : gravarOuCalcular(sceneId, await trilhaOuLivre(sceneId, ids), transicao);
}

export async function cenaEhDaCampanha(campaignId: string, sceneId: string): Promise<boolean> {
  const client = await getScopedTableClient();
  const { data } = await client.from("vtt_scenes").select("id").eq("id", sceneId).eq("campaign_id", campaignId).maybeSingle();
  return !!data;
}
