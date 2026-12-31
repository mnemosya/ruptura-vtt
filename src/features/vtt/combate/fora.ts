/**
 * Atacar e conjurar sem combate aberto. A troca é a mesma do combate; o que
 * falta é a trilha, e aqui sai uma no lugar dela: ninguém tem turno, e só as
 * magias que duram e o que cada um carrega (Postura, Mira, Finta, quem segura
 * quem) ficam guardados. A rodada 0 é a marca de que não há combate.
 */

import { type Efeito, efeitoDeJson } from "./efeitos";
import { type EstadoDoCorpo, estadoDeJson } from "./estado";
import { type EstadoTrilha, type QuemEntra, comecarCombate } from "./modelo";

export const ehFora = (e: Pick<EstadoTrilha, "rodada">): boolean => e.rodada === 0;

export const cenaSemCombate = (quem: readonly QuemEntra[], efeitos: Efeito[] = [], corpos: Corpos = {}): EstadoTrilha => comCorpos({ ...comecarCombate(quem, null), modo: "tregua", rodada: 0, efeitos }, corpos);

/** O que não está na ficha e dura até ser usado, solto ou tirado. */
const GUARDA = ["postura", "marcas", "agarra", "caidas"] as const;
/** `cond`: só as que uma ação causou à vista de todos; a ficha de um PN o jogador não lê. Numa mudança, nível 0 tira. */
type Corpo = Partial<Pick<EstadoDoCorpo, (typeof GUARDA)[number] | "cond">>;
export type Corpos = Readonly<Record<string, Corpo>>;
const LARGOU: Corpo = { postura: null, marcas: [], agarra: null, caidas: [] };
const semZeros = (cond: Readonly<Record<string, number>>) => Object.fromEntries(Object.entries(cond).filter(([, n]) => n > 0));
export const comCorpos = (e: EstadoTrilha, corpos: Corpos): EstadoTrilha =>
  e.participantes.some((p) => corpos[p.id]) ? { ...e, participantes: e.participantes.map((p) => (corpos[p.id] ? { ...p, estado: { ...p.estado, ...corpos[p.id], cond: { ...p.estado.cond, ...corpos[p.id].cond } } } : p)) } : e;
/** O que mudou em cada um, de uma trilha para a outra. */
export const corposQueMudaram = (antes: EstadoTrilha, depois: EstadoTrilha): Corpos =>
  Object.fromEntries(depois.participantes.flatMap((p) => {
    const a = antes.participantes.find((x) => x.id === p.id)?.estado, mudou = a ? GUARDA.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(p.estado[k])) : [];
    return mudou.length ? [[p.id, Object.fromEntries(mudou.map((k) => [k, p.estado[k]]))]] : [];
  }));
/** As condições que uma ação pôs (ou tirou) à vista de todos. */
export const aVista = (vistas: readonly { id: string; slug: string; por: boolean }[]): Corpos =>
  vistas.reduce<Record<string, Corpo>>((x, v) => ({ ...x, [v.id]: { cond: { ...x[v.id]?.cond, [v.slug]: v.por ? 1 : 0 } } }), {});
/** Entra no combate: o bônus que esperava o próximo ataque vale a primeira rodada, e as condições vêm da ficha. */
export const noCombate = (corpos: Corpos): Corpos => Object.fromEntries(Object.entries(corpos).map(([id, { cond: _, ...c }]) => [id, c.marcas ? { ...c, marcas: c.marcas.map((m) => (m.fica ? m : { ...m, ate: m.ate + 1 })) } : c]));
/** Ninguém carrega mais nada. */
export const largarTudo = (corpos: Corpos): Corpos => Object.fromEntries(Object.entries(corpos).map(([id, c]) => [id, { ...LARGOU, ...(c.cond ? { cond: Object.fromEntries(Object.keys(c.cond).map((s) => [s, 0])) } : {}) }]));
/** O que ficou para trás quando a condição saiu pela ficha ou pelo cartão do token. `null` = desse token nada se sabe. */
export function sobrou(corpos: Corpos, condicoesDe: (id: string) => readonly string[] | null): Corpos {
  const livre = (id: string) => { const c = condicoesDe(id); return !!c && !c.includes("agarrado") && !c.includes("imobilizado"); };
  return Object.fromEntries(Object.entries(corpos).flatMap(([id, c]): [string, Corpo][] => {
    const tem = condicoesDe(id), cond = tem ? Object.keys(c.cond ?? {}).filter((s) => !tem.includes(s)) : [];
    const solto = !!c.agarra && livre(c.agarra), presas = livre(id) ? (c.marcas ?? []).filter((m) => m.onde !== "escapar") : c.marcas ?? [];
    const x: Corpo = { ...(cond.length ? { cond: Object.fromEntries(cond.map((s) => [s, 0])) } : {}), ...(solto ? { agarra: null } : {}), ...(presas.length !== (c.marcas ?? []).length ? { marcas: presas } : {}) };
    return Object.keys(x).length ? [[id, x]] : [];
  }));
}

// ── O que fica guardado ─────────────────────────────────────────────
//
// Cada mudança é uma linha no registro da mesa; somadas em ordem, dão o que
// está valendo. Repetir uma linha não muda nada.

export const MAGIA_FORA = "magia_fora";
export interface MudancaFora { por: Efeito[]; tirar: string[]; corpos?: Corpos }

/** Sem rodada, "já usado nesta rodada" não existe. */
const semRodada = (e: Efeito): Efeito => (e.usadoEm === 0 || e.teste?.rodada === 0 ? { ...e, usadoEm: e.usadoEm === 0 ? null : e.usadoEm, teste: e.teste?.rodada === 0 ? null : e.teste } : e);

export function mudancaFora(antes: readonly Efeito[], depois: readonly Efeito[], corpos: Corpos = {}): MudancaFora | null {
  const por = depois.filter((e) => !antes.includes(e)).map(semRodada), tirar = antes.filter((a) => !depois.some((d) => d.id === a.id)).map((a) => a.id);
  const mudaram = Object.keys(corpos).length > 0;
  return por.length + tirar.length || mudaram ? { por, tirar, ...(mudaram ? { corpos } : {}) } : null;
}

const niveis = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((x): x is [string, number] => typeof x[1] === "number"));
/** `linhas` da mais antiga para a mais nova. */
export function somarMudancas(linhas: readonly unknown[]): { efeitos: Efeito[]; corpos: Corpos } {
  const valendo = new Map<string, Efeito>(), corpos: Record<string, Corpo> = {};
  for (const l of linhas) {
    const m = l && typeof l === "object" ? l as Record<string, unknown> : {};
    for (const id of Array.isArray(m.tirar) ? m.tirar : []) valendo.delete(id as string);
    for (const x of Array.isArray(m.por) ? m.por : []) { const e = efeitoDeJson(x); if (e) valendo.set(e.id, e); }
    for (const [id, x] of Object.entries(m.corpos && typeof m.corpos === "object" ? m.corpos : {})) {
      if (!x || typeof x !== "object") continue;
      const lido = estadoDeJson(x), cond = semZeros({ ...corpos[id]?.cond, ...niveis((x as { cond?: unknown }).cond) });
      const { cond: _, ...resto } = corpos[id] ?? {}, c: Corpo = { ...resto, ...Object.fromEntries(GUARDA.filter((k) => k in x).map((k) => [k, lido[k]])), ...(Object.keys(cond).length ? { cond } : {}) };
      if (c.postura || c.marcas?.length || c.agarra || c.caidas?.length || c.cond) corpos[id] = c; else delete corpos[id];
    }
  }
  return { efeitos: [...valendo.values()], corpos };
}

/** Sem rodada para contar, o que ficou esperando alguém sai da frente depois de um tempo. */
const ESPERA_MS = 30 * 60_000;

/** Se o que ficou aberto na rodada `x.rodada` ainda aparece na rodada de agora. O começo do combate não some com o ataque que o causou. */
export function aindaEspera(x: { rodada: number | null; em: number }, rodada: number, agora = Date.now()): boolean {
  if (x.rodada === 0) return rodada <= 1 && agora - x.em < ESPERA_MS;
  if (rodada === 0) return false;
  return x.rodada === null || Math.abs(x.rodada - rodada) <= 1;
}
