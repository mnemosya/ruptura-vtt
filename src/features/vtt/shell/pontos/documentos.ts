"use client";

/** Documento que cada Ponto de Interesse guarda, na tela do narrador: a faixa do teste oferece a entrega. */

import { useSyncExternalStore } from "react";

export interface Documento { entryId: string; titulo: string }
const VAZIO: ReadonlyMap<string, Documento> = new Map();
let atual = VAZIO;
const ouvintes = new Set<() => void>();

export function publicarDocumentosDosPontos(m: ReadonlyMap<string, Documento>) { atual = m.size ? m : VAZIO; ouvintes.forEach((f) => f()); }
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** Nomes dos pontos na tela do narrador: a faixa do teste mostra o nome mesmo quando o jogador não o vê. */
let nomes: ReadonlyMap<string, string> = new Map();
export function publicarNomesDosPontos(m: ReadonlyMap<string, string>) { nomes = m; ouvintes.forEach((f) => f()); }
export const useNomeDoPonto = (pontoId: string | undefined): string | null =>
  useSyncExternalStore(assinar, () => (pontoId ? nomes.get(pontoId) ?? null : null), () => null);
export const useDocumentoDoPonto = (pontoId: string | undefined): Documento | null =>
  useSyncExternalStore(assinar, () => (pontoId ? atual.get(pontoId) ?? null : null), () => null);
