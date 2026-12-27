/**
 * O dano entra na conta antes de o golpe aparecer no mapa. Enquanto isso, o
 * token do alvo mostra como estava: a barra de vida desce no impacto.
 */

import { useRef, useSyncExternalStore } from "react";

/** Se o golpe não vier (aba escondida, escolha que demora), a barra não fica presa. */
const PRAZO_MS = 20_000;

let presos = new Map<string, readonly string[]>(), quem: ReadonlySet<string> = new Set();
const NINGUEM: ReadonlySet<string> = new Set(), prazos = new Map<string, ReturnType<typeof setTimeout>>(), soltos = new Set<string>(), ouvintes = new Set<() => void>();
const trocar = (novos: Map<string, readonly string[]>) => { presos = novos; quem = new Set([...novos.values()].flat()); ouvintes.forEach((f) => f()); };

/** Segura os alvos deste ataque. Cada ataque só segura uma vez. */
export function segurar(grupoId: string, ids: readonly string[]) {
  if (presos.has(grupoId) || soltos.has(grupoId) || !ids.length) return;
  prazos.set(grupoId, setTimeout(() => soltar(grupoId), PRAZO_MS));
  trocar(new Map(presos).set(grupoId, ids));
}
/** Solta um alvo, ou o ataque inteiro. */
export function soltar(grupoId: string, id?: string) {
  const ids = presos.get(grupoId);
  if (!ids || (id !== undefined && !ids.includes(id))) return;
  const novos = new Map(presos), sobram = id === undefined ? [] : ids.filter((x) => x !== id);
  if (sobram.length) novos.set(grupoId, sobram);
  else { novos.delete(grupoId); soltos.add(grupoId); clearTimeout(prazos.get(grupoId)); prazos.delete(grupoId); }
  trocar(novos);
}
export function soltarTudo() {
  prazos.forEach((t) => clearTimeout(t));
  prazos.clear(); soltos.clear();
  if (presos.size) trocar(new Map());
}

const ouvir = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** Quem espera o golpe. */
export const usePresos = (): ReadonlySet<string> => useSyncExternalStore(ouvir, () => quem, () => NINGUEM);
/** O valor de agora ou, se este token espera o golpe, o de antes dele. */
export function useAteOImpacto<T>(id: string, valor: T): T {
  const preso = useSyncExternalStore(ouvir, () => quem.has(id), () => false), visto = useRef(valor);
  if (!preso) visto.current = valor;
  return preso ? visto.current : valor;
}
