/**
 * O dano entra na conta antes de o golpe aparecer no mapa. Enquanto isso, o
 * token do alvo mostra como estava: a barra de vida desce no impacto, o
 * símbolo da condição entra logo depois, e o item derrubado, quando cai.
 */

import { useRef, useSyncExternalStore } from "react";

/** Se o golpe não vier (aba escondida, escolha que demora), a barra não fica presa. */
export const PRAZO_MS = 20_000;
export type Momento = "golpe" | "selo" | "item";
const MOMENTOS: readonly Momento[] = ["golpe", "selo", "item"];

type Quem = Record<Momento, ReadonlySet<string>>;
const NINGUEM: ReadonlySet<string> = new Set();
let presos = new Map<string, readonly string[]>(), quem: Quem = { golpe: NINGUEM, selo: NINGUEM, item: NINGUEM };
const prazos = new Map<string, ReturnType<typeof setTimeout>>(), soltos = new Set<string>(), ouvintes = new Set<() => void>();
const chave = (grupoId: string, m: Momento) => `${m}:${grupoId}`;
const trocar = (novos: Map<string, readonly string[]>) => {
  presos = novos;
  const de = (m: Momento) => { const s = new Set([...novos].flatMap(([k, ids]) => (k.startsWith(`${m}:`) ? ids : []))), a = quem[m]; return s.size === a.size && [...s].every((x) => a.has(x)) ? a : s; };
  quem = { golpe: de("golpe"), selo: de("selo"), item: de("item") };
  ouvintes.forEach((f) => f());
};

/** Segura os alvos deste ataque. Cada ataque só segura uma vez. */
export function segurar(grupoId: string, ids: readonly string[]) {
  if (!ids.length) return;
  const novos = new Map(presos);
  for (const m of MOMENTOS) {
    const k = chave(grupoId, m);
    if (novos.has(k) || soltos.has(k)) continue;
    prazos.set(k, setTimeout(() => soltar(grupoId, undefined, m), PRAZO_MS));
    novos.set(k, ids);
  }
  if (novos.size !== presos.size) trocar(novos);
}
/** Solta um alvo, ou o ataque inteiro; sem `momento`, tudo o que estava preso. */
export function soltar(grupoId: string, id?: string, momento?: Momento) {
  let novos: Map<string, readonly string[]> | null = null;
  for (const m of momento ? [momento] : MOMENTOS) {
    const k = chave(grupoId, m), ids = presos.get(k);
    if (!ids || (id !== undefined && !ids.includes(id))) continue;
    novos ??= new Map(presos);
    const sobram = id === undefined ? [] : ids.filter((x) => x !== id);
    if (sobram.length) novos.set(k, sobram);
    else { novos.delete(k); soltos.add(k); clearTimeout(prazos.get(k)); prazos.delete(k); }
  }
  if (novos) trocar(novos);
}
/** O ataque foi desfeito: se acontecer de novo, segura de novo. */
export function esquecer(grupoId: string) { for (const m of MOMENTOS) soltos.delete(chave(grupoId, m)); }
export function soltarTudo() {
  prazos.forEach((t) => clearTimeout(t));
  prazos.clear(); soltos.clear();
  if (presos.size) trocar(new Map());
}

const ouvir = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** Quem espera este momento do golpe. */
export const usePresos = (m: Momento = "golpe"): ReadonlySet<string> => useSyncExternalStore(ouvir, () => quem[m], () => NINGUEM);
/** O valor de agora ou, se este token espera o golpe, o de antes dele. */
export function useAteOImpacto<T>(id: string, valor: T): T {
  const preso = useSyncExternalStore(ouvir, () => quem.golpe.has(id), () => false), visto = useRef(valor);
  if (!preso) visto.current = valor;
  return preso ? visto.current : valor;
}
