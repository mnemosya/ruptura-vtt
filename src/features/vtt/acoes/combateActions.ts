"use server";

/**
 * Combate — a escrita no servidor.
 *
 * O cliente manda o COMANDO ("andei 6 m"), nunca o estado pronto: com
 * vários turnos abertos ao mesmo tempo, duas pessoas gravam no mesmo
 * segundo, e reaplicar um comando sobre a trilha mais nova sempre dá
 * certo. Um estado pronto apagaria a jogada do outro.
 *
 * PA e Reações moram na trilha E na ficha. Aqui a trilha é gravada
 * primeiro e a ficha acompanha; o caminho contrário (ataque pelo
 * Console, chat) é `sincronizarCombateAction`.
 */

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { fetchControlledCharacterIdsStrict } from "@/lib/campaign/session";
import { characterDerivedFormulas, computeDerivedStats, normalizeCharacter, type CharacterRulesPayload } from "@/lib/character";
import { getCharacterRules } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import { renovarRecursosDaRodadaVtt } from "@/lib/table/renovarRodadaVtt";
import { readSelectedTokenHud, updateLinkedSelectedTokenCharacter } from "@/lib/vtt/hudStorage";
import { atualizarTrilha, carregarTrilha, expirarMarcasDaCena, iniciarTrilha, type TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import {
  alvoDoComando, aplicarComando, comecarCombate, ehDoNarrador, gastosParaFicha, paDaFicha, participanteNovo, receberDaFicha,
  type ComandoCombate, type QuemEntra,
} from "../combate/modelo";
import type { EstadoTrilha, Lado } from "../combate/modelo";
import { participanteDeJson, trilhaDeJson, trilhaParaJson } from "../combate/serializacao";
import { diffTrilha, paraComparavel, payloadDoEvento } from "../painel/feed/eventosCombate";

type Resultado = { ok: true; dados: TrilhaPersistida | null } | { ok: false; erro: string };
const falha = (erro: string): Resultado => ({ ok: false, erro });
const TENTATIVAS = 4;

interface LinhaToken { id: string; nome: string; lado: "pj" | "pn" | "neutro"; character_id: string | null; condicoes: string[] | null }

async function papel(campaignId: string): Promise<"narrator" | "player" | null> {
  const acesso = await resolveCampaignAccess(campaignId);
  return acesso.kind === "ok" ? (acesso.role === "narrator" ? "narrator" : "player") : null;
}

/**
 * Pela projeção da mesa: `vtt_tokens` não tem leitura direta, e
 * `character_id` só vem para quem controla o token. Quem chama já
 * conferiu que a cena é da campanha.
 */
async function tokensDaCena(sceneId: string, ids?: readonly string[]): Promise<LinhaToken[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("read_vtt_scene_tokens", { p_scene_id: sceneId });
  if (error) throw new Error("Falha ao ler os tokens da cena.");
  const linhas = (data as LinhaToken[] | null) ?? [];
  return ids ? linhas.filter((t) => ids.includes(t.id)) : linhas;
}

async function regras(): Promise<CharacterRulesPayload | null> {
  const doc = await getCharacterRules().catch(() => null);
  return (doc?.payload as CharacterRulesPayload | undefined) ?? null;
}

/** O que a ficha diz de PA, Reações e deslocamento. */
function recursosDaFicha(payload: unknown, r: CharacterRulesPayload | null) {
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

async function quemEntra(tokens: readonly LinhaToken[]): Promise<QuemEntra[]> {
  const ids = [...new Set(tokens.map((t) => t.character_id).filter((id): id is string => !!id))];
  const fichas = new Map<string, unknown>();
  if (ids.length > 0) {
    const client = await getScopedTableClient();
    const { data } = await client.from("characters").select("id, payload").in("id", ids);
    for (const f of (data as { id: string; payload: unknown }[] | null) ?? []) fichas.set(f.id, f.payload);
  }
  const r = ids.length > 0 ? await regras() : null;
  return tokens.map((t) => {
    const base: QuemEntra = {
      id: t.id, nome: t.nome, lado: t.lado,
      incapaz: t.condicoes?.includes("inconsciente") ? { motivo: "Inconsciente" } : null,
    };
    const payload = t.character_id ? fichas.get(t.character_id) : undefined;
    if (!payload) return base;
    try {
      const f = recursosDaFicha(payload, r).trilha;
      return { ...base, paTotal: f.paTotal, paGasto: f.paGasto, reacoesTotal: f.reacoesTotal, desloc: f.desloc };
    } catch { return base; }
  });
}

/** Best-effort: a jogada já foi gravada, o registro não pode desfazê-la. */
async function registrar(campaignId: string, antes: unknown, depois: unknown): Promise<void> {
  try {
    for (const e of diffTrilha(paraComparavel(antes), paraComparavel(depois))) {
      await addLog({ campaignId, type: "combate_vtt", visibility: "public", payload: payloadDoEvento(e) });
    }
  } catch { /* ver acima */ }
}

/** Leva PA e Reações da trilha para a ficha de quem mudou. */
async function espelharNasFichas(campaignId: string, antes: EstadoTrilha, depois: EstadoTrilha): Promise<void> {
  const velho = new Map(antes.participantes.map((p) => [p.id, p]));
  const mudou = depois.participantes.filter((p) => {
    const v = velho.get(p.id);
    return v && (v.paGasto !== p.paGasto || v.paTotal !== p.paTotal || (v.reacoesGastas ?? 0) !== (p.reacoesGastas ?? 0));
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
        if ((jogo.pa_gastos ?? 0) === pa && (jogo.reacoes_usadas ?? 0) === reacoes) return;
        await updateLinkedSelectedTokenCharacter({
          tokenId: p.id, expectedUpdatedAt: hud.characterUpdatedAt,
          payload: normalizeCharacter({
            ...character,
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
async function gravar(sceneId: string, transicao: (e: EstadoTrilha) => EstadoTrilha): Promise<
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

async function cenaEhDaCampanha(campaignId: string, sceneId: string): Promise<boolean> {
  const client = await getScopedTableClient();
  const { data } = await client.from("vtt_scenes").select("id").eq("id", sceneId).eq("campaign_id", campaignId).maybeSingle();
  return !!data;
}

/** Zera a ficha de todos para a rodada e traz de volta o que ela disser (crédito do Caçador, condições que tiram PA). */
async function virarRodadaNasFichas(campaignId: string, sceneId: string, estado: EstadoTrilha): Promise<TrilhaPersistida | null> {
  const tokens = await tokensDaCena(sceneId, estado.participantes.map((p) => p.id));
  const characterIds = tokens.map((t) => t.character_id).filter((id): id is string => !!id);
  if (characterIds.length === 0) return null;
  await renovarRecursosDaRodadaVtt({ campaignId, characterIds, rodada: estado.rodada });
  const fichas = new Map((await quemEntra(tokens)).map((q) => [q.id, q]));
  const r = await gravar(sceneId, (e) => tokens.filter((t) => t.character_id).reduce((s, t) => {
    const q = fichas.get(t.id);
    if (!q || q.paTotal === undefined) return s;
    return receberDaFicha(s, t.id, { paTotal: q.paTotal, paGasto: q.paGasto ?? 0, reacoesTotal: q.reacoesTotal ?? 0, reacoesGastas: 0, desloc: q.desloc ?? 10 }, false);
  }, e));
  return r.ok ? r.trilha : null;
}

export async function comecarCombateAction(params: {
  campaignId: string; sceneId: string; tokenIds: string[]; surpreende: Lado | null;
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador começa o combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const tokens = await tokensDaCena(params.sceneId, params.tokenIds);
    if (tokens.length === 0) return falha("Escolha pelo menos um participante.");
    // A ordem é a que o narrador vê na janela; ela não muda durante o combate.
    const ordem = new Map(params.tokenIds.map((id, i) => [id, i]));
    tokens.sort((a, b) => ordem.get(a.id)! - ordem.get(b.id)!);
    const estado = comecarCombate((await quemEntra(tokens)).map((q) => ({ ...q, paGasto: 0 })), params.surpreende);
    const r = await iniciarTrilha({ sceneId: params.sceneId, estado: trilhaParaJson(estado) });
    if (!r.ok) return falha(r.erro ?? "Falha ao começar o combate.");
    await registrar(params.campaignId, null, estado);
    const renovada = await virarRodadaNasFichas(params.campaignId, params.sceneId, estado).catch(() => null);
    return { ok: true, dados: renovada ?? r.trilha ?? null };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao começar o combate.");
  }
}

function comandoValido(c: unknown): ComandoCombate | null {
  if (!c || typeof c !== "object") return null;
  const b = c as Record<string, unknown>;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const id = typeof b.id === "string";
  switch (b.t) {
    case "pa": return id && num(b.gasto) ? { t: "pa", id: b.id as string, gasto: b.gasto as number } : null;
    case "reacoes": return id && num(b.gastas) ? { t: "reacoes", id: b.id as string, gastas: b.gastas as number } : null;
    case "acao": return id && num(b.pa) && (b.pa as number) >= 0 ? { t: "acao", id: b.id as string, pa: Math.trunc(b.pa as number) } : null;
    case "mover": {
      const formas = ["andar", "correr", "manobrar", "saltar", "esconder"] as const;
      return id && num(b.metros) ? { t: "mover", id: b.id as string, metros: b.metros as number, forma: formas.find((f) => f === b.forma) } : null;
    }
    case "encerrar": case "fragmentar": return id ? { t: b.t, id: b.id as string } : null;
    case "lentos": case "rapidos": case "rodada": case "tregua": case "retomar": return { t: b.t };
    case "restaurar": {
      const participante = participanteDeJson(b.participante);
      return participante && num(b.rodada) ? { t: "restaurar", rodada: b.rodada as number, participante } : null;
    }
    default: return null;
  }
}

export async function aplicarNoCombateAction(params: {
  campaignId: string; sceneId: string; comando: ComandoCombate;
}): Promise<Resultado> {
  const quem = await papel(params.campaignId);
  if (!quem) return falha("Você não tem acesso a esta campanha.");
  const comando = comandoValido(params.comando);
  if (!comando) return falha("Ação inválida.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    if (quem !== "narrator") {
      if (ehDoNarrador(comando)) return falha("Só o narrador passa a rodada.");
      const meus = await fetchControlledCharacterIdsStrict(params.campaignId);
      const [token] = await tokensDaCena(params.sceneId, [alvoDoComando(comando)!]);
      if (!token?.character_id || !meus.includes(token.character_id)) return falha("Você só pode agir pelos personagens que controla.");
    }
    const r = await gravar(params.sceneId, (e) => aplicarComando(e, comando));
    if (!r.ok) return falha(r.erro);
    if (r.depois === r.antes) return { ok: true, dados: r.trilha };
    await registrar(params.campaignId, r.antes, r.depois);
    if (comando.t === "rodada") {
      await expirarMarcasDaCena({ sceneId: params.sceneId, rodadaAtual: r.depois.rodada, combateEncerrado: false }).catch(() => 0);
      const renovada = await virarRodadaNasFichas(params.campaignId, params.sceneId, r.depois).catch(() => null);
      return { ok: true, dados: renovada ?? r.trilha };
    }
    await espelharNasFichas(params.campaignId, r.antes, r.depois).catch(() => undefined);
    return { ok: true, dados: r.trilha };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao atualizar o combate.");
  }
}

/** Narrador: põe quem chegou depois e tira quem saiu. Quem fica não muda de lugar. */
export async function elencoDoCombateAction(params: {
  campaignId: string; sceneId: string; entram?: string[]; saem?: string[];
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador muda quem está no combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const novos = params.entram?.length ? await quemEntra(await tokensDaCena(params.sceneId, params.entram)) : [];
    const saem = new Set(params.saem ?? []);
    const r = await gravar(params.sceneId, (e) => {
      const ficam = e.participantes.filter((p) => !saem.has(p.id));
      const entram = novos.filter((q) => !e.participantes.some((p) => p.id === q.id)).map(participanteNovo);
      if (entram.length === 0 && ficam.length === e.participantes.length) return e;
      const participantes = [...ficam, ...entram];
      // Combate sem ninguém não existe: o narrador encerra.
      if (participantes.length === 0) return e;
      return { ...e, participantes, agindoId: participantes.some((p) => p.id === e.agindoId) ? e.agindoId : null };
    });
    return r.ok ? { ok: true, dados: r.trilha } : falha(r.erro);
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao mudar o combate.");
  }
}

/** Desfazer do narrador depois de passar a janela, a rodada ou encerrar: volta ao estado guardado. */
export async function restaurarCombateAction(params: {
  campaignId: string; sceneId: string; estado: unknown;
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador volta a rodada.");
  const alvo = trilhaDeJson(params.estado);
  if (!alvo) return falha("Não dá para voltar este combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const atual = await carregarTrilha(params.sceneId);
    if (!atual) {
      const vivos = new Set((await tokensDaCena(params.sceneId)).map((t) => t.id));
      const participantes = alvo.participantes.filter((p) => vivos.has(p.id));
      if (participantes.length === 0) return falha("Ninguém daquele combate está mais na cena.");
      const estado = { ...alvo, participantes, agindoId: vivos.has(alvo.agindoId ?? "") ? alvo.agindoId : null };
      const r = await iniciarTrilha({ sceneId: params.sceneId, estado: trilhaParaJson(estado) });
      if (!r.ok) return falha(r.erro ?? "Falha ao retomar o combate.");
      await registrar(params.campaignId, null, estado);
      return { ok: true, dados: r.trilha ?? null };
    }
    const r = await gravar(params.sceneId, () => alvo);
    if (!r.ok) return falha(r.erro);
    await espelharNasFichas(params.campaignId, r.antes, r.depois).catch(() => undefined);
    return { ok: true, dados: r.trilha };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao voltar a rodada.");
  }
}

/** A ficha mudou fora da barra (ataque, Console, chat): traz PA e Reações para a trilha. */
export async function sincronizarCombateAction(params: {
  campaignId: string; sceneId: string; tokenId: string;
}): Promise<Resultado> {
  if (!(await papel(params.campaignId))) return falha("Você não tem acesso a esta campanha.");
  try {
    const [hud, r] = await Promise.all([readSelectedTokenHud(params.tokenId), regras()]);
    if (!hud || String(hud.campaignId) !== params.campaignId || String(hud.sceneId) !== params.sceneId || hud.canControl !== true || !hud.character) {
      return falha("Token indisponível.");
    }
    const f = recursosDaFicha(hud.character, r).trilha;
    const g = await gravar(params.sceneId, (e) => receberDaFicha(e, params.tokenId, f, true));
    return g.ok ? { ok: true, dados: g.trilha } : falha(g.erro);
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao ler a ficha.");
  }
}
