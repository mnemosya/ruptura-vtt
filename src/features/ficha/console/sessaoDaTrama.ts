"use client";

/**
 * A Sessão da Trama que a mesa está rodando, para a ficha do personagem
 * mostrar a mesma RAM, Detecção e Rastro. A mesa publica; fora dela, vazio.
 */

import { useSyncExternalStore } from "react";
import type { RecursosAbaAcoes } from "@/lib/character/abaAcoes";

export type SessaoDaTrama = NonNullable<RecursosAbaAcoes["trama"]>;

let sessoes: Readonly<Record<string, SessaoDaTrama>> = {};
const ouvintes = new Set<() => void>();

export function publicarSessoesDaTrama(novas: Readonly<Record<string, SessaoDaTrama>>) {
  sessoes = novas;
  ouvintes.forEach((f) => f());
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useSessaoDaTrama = (characterId: string | undefined): SessaoDaTrama | null => useSyncExternalStore(assinar, () => (characterId ? sessoes[characterId] ?? null : null), () => null);
