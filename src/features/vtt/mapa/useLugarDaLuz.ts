"use client";

/**
 * De onde sai a luz de cada token que enxerga: na origem enquanto ele está
 * na mão, no destino assim que é solto. O caminho até lá quem desenha é o
 * `pintorDaLuz` (ver `dominio/viagemDaLuz.ts`).
 *
 * Sai na mesma passada em que o movimento começa, sem um render a mais:
 * redesenhar a mesa com a luz correndo a faria engasgar.
 */

import { useMemo, useRef } from "react";
import type { MovimentoVisualToken } from "../dominio/animacaoToken";
import { type LugarDaLuz, lugarDaLuz } from "../dominio/viagemDaLuz";

export function useLugarDaLuz(
  fontes: readonly { id: string; q: number; r: number; offsetQ: number; offsetR: number }[] | null,
  movimentos: ReadonlyMap<string, MovimentoVisualToken>,
): ReadonlyMap<string, LugarDaLuz> {
  const ultimosRef = useRef<ReadonlyMap<string, LugarDaLuz>>(new Map());
  return useMemo(() => {
    const atuais = ultimosRef.current;
    const novos = new Map((fontes ?? []).map((t) => [t.id, lugarDaLuz(atuais.get(t.id), t, movimentos.get(t.id))]));
    // Repetir a conta com o próprio resultado dá o mesmo resultado, então guardar aqui é seguro.
    if (novos.size !== atuais.size || [...novos].some(([id, l]) => atuais.get(id) !== l)) ultimosRef.current = novos;
    return ultimosRef.current;
  }, [fontes, movimentos]);
}
