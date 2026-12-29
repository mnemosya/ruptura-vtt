import "server-only";

/**
 * Condições, PV e Colapso na ficha de alguém, e o espelho deles na trilha.
 * A ficha é a verdade; a trilha guarda a cópia que a mesa toda pode ler.
 */

import {
  applyGmDamage, applyGmHealing, computeDerivedStats, characterDerivedFormulas, normalizeCharacter, type ActiveCondition, type Character,
} from "@/lib/character";
import { mudancasDaFicha, reverterMudancas, type MudancaFicha } from "@/lib/character/desfazerDano";
import { applyGmCondition } from "@/lib/character/gmActions";
import { getCharacter, updateCharacterSheetPayload } from "@/lib/character/storage";
import { mutateUnlinkedSelectedTokenHud, readSelectedTokenHud, updateLinkedSelectedTokenCharacter } from "@/lib/vtt/hudStorage";
import type { TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import { espelhoDaFicha, espelhoDoToken, golpeEmQuemCaiu, type Espelho } from "../combate/estado";
import type { Efeito } from "../combate/efeitos";
import { semRecuperar } from "../combate/familias";
import { aplicarComando, receberDaFicha, type EstadoTrilha } from "../combate/modelo";
import { blindar, extrasDeQuemSofre } from "../combate/noAtaque";
import type { Lutador } from "../combate/troca";
import { calcularDano } from "../painel/acoes/calculoDano";
import { espelharNasFichas, gravar, gravarNaCena, recursosDaFicha, regras, trilhaOuLivre } from "./combateServidor";
import { trilhaDaCena } from "./trocaServidor";

const NOMES: Record<string, string> = {
  agarrado: "Agarrado", atordoado: "Atordoado", caido: "Caído", cego: "Cego", contundido: "Contundido", envenenado: "Envenenado", imobilizado: "Imobilizado", inconsciente: "Inconsciente",
  insaturado: "Insaturado", lento: "Lento", ofuscado: "Ofuscado", queimando: "Queimando", sangrando: "Sangrando", saturado: "Saturado", surdo: "Surdo",
};
export const nomeDaCondicao = (slug: string): string => NOMES[slug] ?? slug;

/** O que devolver para a ficha voltar como estava. */
export interface Volta {
  tokenId: string; pv?: number; tirar?: string; por?: { slug: string; name: string }; item?: { id: string; tipo: "pd" | "mit"; regiao?: string; valor: number }[];
  mudancas?: MudancaFicha[];
  /** O item que o Desarme pôs no chão. */ solto?: { cena: string; id: string };
  /** PA que o alvo perdeu: já gastos nesta rodada, ou a cobrar na próxima (o efeito). */ pa?: { cena: string; quanto: number }; semEfeito?: { cena: string; id: string };
  /** O Último Ciclo desta cena volta a valer para a máquina. */ ciclo?: { cena: string };
  /** A magia que tirou as Reações desta pessoa. */ semReacao?: { cena: string; por: string };
  /** A Blindagem ou a Pele Escamada como estavam. */ efeitos?: { cena: string; lista: Efeito[] };
}

/** Muda a ficha do token por quem o controla, tentando de novo se ela mudou no meio. */
export async function mudarFichaDoToken(campaignId: string, tokenId: string, mudar: (c: Character) => Character): Promise<{ antes: Character; depois: Character } | null> {
  for (let i = 0; ; i++) {
    const hud = await readSelectedTokenHud(tokenId);
    if (!hud || String(hud.campaignId) !== campaignId || hud.canControl !== true) throw new Error("Você não pode mudar este personagem.");
    if (!hud.character || !hud.characterUpdatedAt) return null;
    const antes = normalizeCharacter(hud.character), depois = mudar(antes);
    if (depois === antes) return { antes, depois };
    try {
      await updateLinkedSelectedTokenCharacter({ tokenId, expectedUpdatedAt: hud.characterUpdatedAt, payload: normalizeCharacter(depois) });
      return { antes, depois };
    } catch (e) { if (i >= 3) throw e; }
  }
}

const ehEsta = (c: ActiveCondition, slug: string) => c.ativa !== false && (c.conditionId === slug || c.id === slug);
export const temCondicao = (c: Character, slug: string) => (c.condicoes_ativas ?? []).some((x) => ehEsta(x, slug));
export function comCondicao(c: Character, slug: string, nivel: number | null, mais: Partial<ActiveCondition> = {}): Character {
  const lista = c.condicoes_ativas ?? [];
  if (lista.some((x) => ehEsta(x, slug))) return nivel === null ? c : { ...c, condicoes_ativas: lista.map((x) => (ehEsta(x, slug) ? { ...x, nivel } : x)) };
  return { ...c, condicoes_ativas: [...lista, { id: crypto.randomUUID(), conditionId: slug, nome: nomeDaCondicao(slug), aplicadaEm: new Date().toISOString(), removidaEm: null, ativa: true, ...(nivel === null ? {} : { nivel }), ...mais }] };
}
export function semCondicao(c: Character, slug: string): Character {
  const agora = new Date().toISOString();
  return temCondicao(c, slug) ? { ...c, condicoes_ativas: c.condicoes_ativas!.map((x) => (ehEsta(x, slug) ? { ...x, ativa: false, removidaEm: agora } : x)) } : c;
}

/** Põe ou tira. `null` = já estava assim. `nivel` só nas que acumulam. */
export async function condicao(campaignId: string, tokenId: string, slug: string, por: boolean, nivel: number | null = null): Promise<Volta | null> {
  const r = await mudarFichaDoToken(campaignId, tokenId, (c) => (!por ? semCondicao(c, slug) : temCondicao(c, slug) || nivel !== null ? comCondicao(c, slug, nivel) : applyGmCondition(c, { slug, nome: nomeDaCondicao(slug), round: c.current_round }, new Date().toISOString()).character));
  if (r) {
    if (r.antes === r.depois) return null;
    return { tokenId, mudancas: mudancasDaFicha(r.antes, r.depois) };
  }
  const hud = await readSelectedTokenHud(tokenId);
  if (!hud || !!hud.tokenConditions?.includes(slug) === por) return null;
  await mutateUnlinkedSelectedTokenHud({ tokenId, kind: por ? "condition_add" : "condition_remove", value: slug, expectedRevision: hud.tokenRevision });
  return por ? { tokenId, tirar: slug } : { tokenId, por: { slug, name: nomeDaCondicao(slug) } };
}

/** Recuperar PV: quem sofreu a Ferida Persistente não recupera. */
export async function curar(campaignId: string, cena: string, l: Lutador, quanto: number): Promise<{ volta: Volta | null; final: number }> {
  return semRecuperar((await trilhaOuLivre(cena, [])).efeitos, l.tokenId) ? { volta: null, final: 0 } : mudarPv(campaignId, l, quanto);
}
/** Tira ou devolve PV. `golpe`: passa pela proteção do Tronco. Em quem já caiu, dano avança o marcador. */
export async function mudarPv(campaignId: string, l: Lutador, quanto: number, golpe: { rodada: number; tipoDano?: string; subtipoDano?: string; cena?: string } | null = null): Promise<{ volta: Volta | null; final: number }> {
  if (!quanto) return { volta: null, final: 0 };
  const registro = l.characterId ? await getCharacter(l.characterId) : null;
  if (registro && registro.campaign_id === campaignId) {
    const antes = normalizeCharacter(registro.payload), agora = new Date().toISOString();
    if (quanto > 0) {
      const r = await regras(), max = recursosDaFicha(registro.payload, r).derived.pv_max, x = applyGmHealing(antes, "pv", quanto, max, agora);
      await updateCharacterSheetPayload(registro.id, x.character);
      return { volta: { tokenId: l.tokenId, mudancas: mudancasDaFicha(antes, x.character) }, final: x.after - x.before };
    }
    let dano = -quanto;
    const usados: Efeito[] = [];
    if (golpe?.cena) {
      const efeitos = (await trilhaOuLivre(golpe.cena, [])).efeitos, pele = extrasDeQuemSofre(efeitos, l.tokenId, { rodada: golpe.rodada, subtipo: golpe.subtipoDano ?? "contundente" }).find((x) => x.n === 0);
      if (pele) { dano = Math.max(0, dano + pele.mod); usados.push(efeitos.find((e) => e.id === pele.efeitoId)!); }
      const b = blindar(efeitos, l.tokenId, golpe.tipoDano ?? "fisico", dano);
      if (b) { dano = b.resto; usados.push(b.efeito); }
      if (usados.length) await gravarNaCena(golpe.cena, [], (e) => usados.reduce((x, q) => aplicarComando(x, q !== b?.efeito ? { t: "mudarEfeito", efeitoId: q.id, mudar: { usadoEm: x.rodada } } : q.pd! > b.segurou ? { t: "mudarEfeito", efeitoId: q.id, mudar: { pd: q.pd! - b.segurou } } : { t: "tirarEfeito", efeitoId: q.id }), e));
    }
    const calc = golpe ? await calcularDano(antes, { regiao: "tronco", tipoDano: golpe.tipoDano ?? "fisico", subtipoDano: golpe.subtipoDano ?? "contundente" }, dano, { cena: 1, rodada: golpe.rodada }) : { personagem: antes, danoFinal: -quanto };
    const x = applyGmDamage(calc.personagem, "pv", calc.danoFinal, agora), depois = golpeEmQuemCaiu(antes, x.character, "pv", calc.danoFinal);
    await updateCharacterSheetPayload(registro.id, depois);
    return { volta: { tokenId: l.tokenId, mudancas: mudancasDaFicha(antes, depois), ...(usados.length ? { efeitos: { cena: golpe!.cena!, lista: usados } } : {}) }, final: calc.danoFinal };
  }
  const hud = await readSelectedTokenHud(l.tokenId), pv = hud?.resources?.pv;
  if (!hud || !pv || typeof pv.atual !== "number") return { volta: null, final: Math.abs(quanto) };
  const depois = Math.max(0, Math.min(pv.max ?? Infinity, pv.atual + quanto));
  await mutateUnlinkedSelectedTokenHud({ tokenId: l.tokenId, kind: "pv", value: depois, expectedRevision: hud.tokenRevision });
  return { volta: { tokenId: l.tokenId, pv: pv.atual - depois }, final: Math.abs(quanto) };
}

/** Desfaz uma mudança guardada. */
export async function voltar(campaignId: string, l: Lutador, x: Volta): Promise<void> {
  if (x.mudancas) await mudarFichaDoToken(campaignId, x.tokenId, (c) => reverterMudancas(c, x.mudancas!, "desfazer"));
  if (x.tirar) await condicao(campaignId, x.tokenId, x.tirar, false);
  if (x.por) await condicao(campaignId, x.tokenId, x.por.slug, true);
  if (x.pv) await mudarPv(campaignId, l, x.pv);
  if (x.solto) await gravarNaCena(x.solto.cena, [x.tokenId], (e) => { const caidas = e.participantes.find((p) => p.id === x.tokenId)?.estado.caidas; return caidas?.includes(x.solto!.id) ? aplicarComando(e, { t: "mudarEstado", id: x.tokenId, mudar: { caidas: caidas.filter((i) => i !== x.solto!.id) } }) : e; });
  if (x.pa) await gravar(x.pa.cena, (e) => { const p = e.participantes.find((q) => q.id === x.tokenId); return p ? aplicarComando(e, { t: "pa", id: p.id, gasto: Math.max(0, p.paGasto - x.pa!.quanto) }) : e; });
  if (x.semEfeito) await gravarNaCena(x.semEfeito.cena, [], (e) => aplicarComando(e, { t: "tirarEfeito", efeitoId: x.semEfeito!.id }));
  if (x.ciclo) await gravar(x.ciclo.cena, (e) => { const m = e.participantes.find((p) => p.id === x.tokenId)?.estado.maquina; return m?.ciclo ? aplicarComando(e, { t: "maquina", id: x.tokenId, maquina: { cd: m.cd } }) : e; });
  if (x.semReacao) await gravar(x.semReacao.cena, (e) => aplicarComando(e, { t: "comReacao", id: x.tokenId, por: x.semReacao!.por }));
  if (x.efeitos) await gravarNaCena(x.efeitos.cena, [], (e) => x.efeitos!.lista.reduce((y, efeito) => aplicarComando(y, { t: "porEfeito", efeito }), e));
}

// ── Espelho ─────────────────────────────────────────────────────────

/** Sem ficha, PV 0 também derruba: o marcador mora só na trilha. */
function semFicha(e: EstadoTrilha, tokenId: string, condicoes: readonly string[] | undefined, pv: number | undefined): Espelho {
  const x = espelhoDoToken(condicoes), q = e.participantes.find((p) => p.id === tokenId)?.estado.queda;
  if (pv === undefined || pv > 0) return { ...x, curado: q?.inicio ?? null };
  return { ...x, cond: x.cond.inconsciente ? x.cond : { ...x.cond, inconsciente: 1 }, queda: { dim: "corpo", seg: q?.seg ?? 0, estavel: q?.estavel ?? false, bonus: q?.bonus ?? 0, inicio: q?.inicio ?? new Date().toISOString(), fim: q?.fim ?? null } };
}

/** Traz para a trilha o que a ficha diz agora: PA, Reações, condições, Colapso e Ferimentos. */
export async function trazerDaFicha(campaignId: string, sceneId: string, tokenId: string): Promise<{ ok: true; trilha: TrilhaPersistida } | { ok: false; erro: string }> {
  const [hud, r] = await Promise.all([readSelectedTokenHud(tokenId), regras()]);
  if (!hud || String(hud.campaignId) !== campaignId || String(hud.sceneId) !== sceneId || hud.canControl !== true) return { ok: false, erro: "Token indisponível." };
  if (!hud.character) {
    const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "espelhar", id: tokenId, espelho: semFicha(e, tokenId, hud.tokenConditions, hud.resources?.pv?.atual) }));
    return g.ok ? { ok: true, trilha: g.trilha } : g;
  }
  let c = normalizeCharacter(hud.character);
  const f = recursosDaFicha(hud.character, r).trilha, peMax = computeDerivedStats(c.atributos, r, c.mana_bonus_ruptura ?? 0, characterDerivedFormulas(c)).pe_max;
  let espelho = espelhoDaFicha(c, peMax);
  // Quem volta à consciência continua Caído.
  const q = (await trilhaDaCena(sceneId))?.participantes.find((p) => p.id === tokenId)?.estado.queda;
  if (q && !espelho.queda && espelho.curado === q.inicio && !espelho.cond.caido) {
    c = (await mudarFichaDoToken(campaignId, tokenId, (x) => comCondicao(x, "caido", null)))?.depois ?? c;
    espelho = espelhoDaFicha(c, peMax);
  }
  const g = await gravar(sceneId, (e) => aplicarComando(receberDaFicha(e, tokenId, f, true), { t: "espelhar", id: tokenId, espelho }));
  if (!g.ok) return g;
  // Acordar zera os PA da rodada, e a ficha acompanha.
  const antes = g.antes.participantes.find((p) => p.id === tokenId), depois = g.depois.participantes.find((p) => p.id === tokenId);
  if (antes?.estado.queda && depois && !depois.estado.queda) await espelharNasFichas(campaignId, { ...g.antes, participantes: g.antes.participantes.map((p) => (p.id === tokenId ? { ...p, paGasto: f.paGasto } : p)) }, g.depois).catch(() => undefined);
  return { ok: true, trilha: g.trilha };
}
