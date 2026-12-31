/**
 * Condições que acabam no fim do próximo turno de quem as sofreu: o Ofuscado,
 * o Atordoado e o Cego do sucesso crítico. O prazo corre junto do turno e o
 * servidor leva para a ficha o que ele mudou. Puro.
 */

import type { EstadoDoCorpo } from "./estado";

export interface Prazo {
  /** A rodada em que a condição veio. */
  desde: number;
  /** O turno de quem sofreu estava aberto: o que conta é o seguinte. */
  aberto: boolean;
  /** Já tinha agido nesta rodada, ou não age nela: o próximo turno pode ser só na outra. */
  agiu: boolean;
  /** O nível para o qual a condição volta. 0: ela acaba. */
  volta: number;
}
/** Um item arrancado da mão: de onde saiu e onde parou. */
export interface ItemSolto { id: string; nome: string; de: { q: number; r: number }; para: { q: number; r: number }; /** Arremessada em alguém: só aparece depois que chega. */ em?: string }

const sem = <T>(o: Record<string, T>, slug: string): Record<string, T> => { const { [slug]: _fora, ...resto } = o; return resto; };

/** O nível da condição, com o resto do espelho em dia. */
function comNivel(x: EstadoDoCorpo, slug: string, nivel: number): EstadoDoCorpo {
  return nivel > 0 ? { ...x, cond: { ...x.cond, [slug]: nivel } } : { ...x, cond: sem(x.cond, slug), condEm: sem(x.condEm, slug), condDe: sem(x.condDe, slug) };
}

/** Um turno acabou, ou a rodada virou (`vira`): o que vence agora. Sem mudança, devolve o mesmo objeto. */
export function vencerPrazos(x: EstadoDoCorpo, rodada: number, vira: boolean): EstadoDoCorpo {
  const todos = Object.entries(x.prazos);
  if (!todos.length) return x;
  const prazos: Record<string, Prazo> = {}, vencem: [string, Prazo][] = [];
  for (const [slug, p] of todos) {
    if (!x.cond[slug]) continue;
    if (p.aberto) prazos[slug] = { ...p, aberto: false, agiu: true };
    else if (vira && p.agiu && p.desde === rodada) prazos[slug] = p;
    else vencem.push([slug, p]);
  }
  // O Cego que veio do Ofuscado 2 volta a ser Ofuscado 2: ele não acaba junto.
  const ofuscado = vencem.findIndex(([s]) => s === "ofuscado");
  if (ofuscado >= 0 && vencem.some(([s]) => s === "cego")) {
    const [[, p]] = vencem.splice(ofuscado, 1);
    prazos.ofuscado = vira ? { ...p, desde: rodada + 1, agiu: false } : { ...p, desde: rodada, agiu: true };
  }
  const n = vencem.reduce((s, [slug, p]) => comNivel(s, slug, p.volta), x);
  return { ...n, prazos, vencidas: [...new Set([...x.vencidas, ...vencem.map(([s]) => s)])] };
}

/** O mesmo turno reabriu: o que já esperava o seguinte continua esperando. */
export function reabrirPrazos(x: EstadoDoCorpo, rodada: number): EstadoDoCorpo {
  const l = Object.entries(x.prazos);
  return l.some(([, p]) => p.agiu && p.desde === rodada) ? { ...x, prazos: Object.fromEntries(l.map(([s, p]) => [s, p.agiu && p.desde === rodada ? { ...p, aberto: true } : p])) } : x;
}

/** O turno foi desfeito: volta o que ele tinha feito vencer. `antes` é o retrato, `agora` é como está. */
export function desvencer(agora: EstadoDoCorpo, antes: EstadoDoCorpo): Pick<EstadoDoCorpo, "cond" | "condEm" | "condDe" | "prazos" | "vencidas"> {
  let n = agora;
  for (const slug of agora.vencidas) {
    const p = antes.prazos[slug];
    if (!p || agora.prazos[slug] || !antes.cond[slug] || (agora.cond[slug] ?? 0) !== p.volta) continue;
    n = { ...n, cond: { ...n.cond, [slug]: antes.cond[slug] }, condEm: { ...n.condEm, [slug]: antes.condEm[slug] ?? p.desde }, condDe: antes.condDe[slug] ? { ...n.condDe, [slug]: antes.condDe[slug] } : n.condDe, prazos: { ...n.prazos, [slug]: p } };
  }
  // O que ainda corre volta a contar como contava.
  const prazos = Object.fromEntries(Object.entries(n.prazos).map(([s, p]) => [s, antes.prazos[s]?.desde === p.desde ? antes.prazos[s] : p]));
  return { cond: n.cond, condEm: n.condEm, condDe: n.condDe, prazos, vencidas: antes.vencidas };
}

type Quem = { id: string; estado: EstadoDoCorpo };
/** O que os prazos mudaram entre dois estados da mesa, para a ficha ou o token acompanhar. `nivel` 0 tira a condição. */
export function mudancasDePrazo(antes: readonly Quem[], depois: readonly Quem[]): { id: string; slug: string; nivel: number }[] {
  return depois.flatMap((d) => {
    const a = antes.find((x) => x.id === d.id);
    if (!a || a.estado.prazos === d.estado.prazos) return [];
    return [...new Set([...Object.keys(a.estado.prazos), ...Object.keys(d.estado.prazos)])]
      .filter((s) => !a.estado.prazos[s] !== !d.estado.prazos[s] && (a.estado.cond[s] ?? 0) !== (d.estado.cond[s] ?? 0))
      .map((slug) => ({ id: d.id, slug, nivel: d.estado.cond[slug] ?? 0 }));
  });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const objeto = (v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null);
export function prazosDeJson(v: unknown): Record<string, Prazo> {
  return Object.fromEntries(Object.entries(objeto(v) ?? {}).slice(0, 20).flatMap(([slug, x]) => {
    const p = objeto(x), desde = num(p?.desde);
    return p && desde !== null ? [[slug, { desde: Math.trunc(desde), aberto: p.aberto === true, agiu: p.agiu === true, volta: Math.max(0, Math.trunc(num(p.volta) ?? 0)) }]] : [];
  }));
}
const ponto = (v: unknown) => { const p = objeto(v), q = num(p?.q), r = num(p?.r); return q !== null && r !== null ? { q, r } : null; };
export function soltosDeJson(v: unknown): ItemSolto[] {
  return (Array.isArray(v) ? v : []).slice(0, 20).flatMap((x) => {
    const p = objeto(x), de = ponto(p?.de), para = ponto(p?.para);
    return p && typeof p.id === "string" && p.id && typeof p.nome === "string" && de && para ? [{ id: p.id, nome: p.nome, de, para, ...(typeof p.em === "string" ? { em: p.em } : {}) }] : [];
  });
}
