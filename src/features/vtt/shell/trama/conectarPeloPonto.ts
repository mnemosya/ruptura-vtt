"use client";

/**
 * Ponte entre o Ponto de Interesse e a Trama: um Ponto de Acesso da Trama
 * a até 1 m de um Ponto de Interesse vira a linha "Conectar" no cartão dele.
 * A Trama diz onde estão os acessos que esta pessoa pode usar; o cartão do
 * ponto pede a conexão e a Trama abre o cartão dela.
 */

import { useSyncExternalStore } from "react";

type Lugar = { q: number; r: number };
const VAZIO: readonly Lugar[] = [];
let acessos: readonly Lugar[] = VAZIO;
const ouvintes = new Set<() => void>();
const pedidos = new Set<(p: Lugar) => void>();

/** Metros entre dois pontos do mapa (1 hex = 1 m). */
export function metrosEntre(a: Lugar, b: Lugar) {
  const dx = Math.sqrt(3) * (a.q - b.q + (a.r - b.r) / 2), dy = 1.5 * (a.r - b.r);
  return Math.hypot(dx, dy) / Math.sqrt(3);
}
export const ALCANCE_DO_ACESSO_M = 1;

export function publicarAcessosDaTrama(lista: readonly Lugar[]) {
  const nova = lista.length ? lista : VAZIO;
  if (nova === acessos || JSON.stringify(nova) === JSON.stringify(acessos)) return;
  acessos = nova;
  ouvintes.forEach((f) => f());
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useAcessosDaTrama = () => useSyncExternalStore(assinar, () => acessos, () => VAZIO);

export const pedirConexaoEm = (p: Lugar) => pedidos.forEach((f) => f(p));
export function aoPedirConexao(f: (p: Lugar) => void) { pedidos.add(f); return () => { pedidos.delete(f); }; }
