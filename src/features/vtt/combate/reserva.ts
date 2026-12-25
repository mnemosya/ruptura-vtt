"use client";

/**
 * Os PA que o gesto em andamento vai gastar. O arrasto acontece dentro do
 * mapa e a barra fica fora dele: este recado curto liga os dois sem
 * redesenhar a mesa a cada passo do ponteiro.
 */

import { useEffect, useSyncExternalStore } from "react";

interface Reserva { id: string; pa: number }
let atual: Reserva | null = null;
const ouvintes = new Set<() => void>();
function trocar(nova: Reserva | null) {
  if (nova?.id === atual?.id && nova?.pa === atual?.pa) return;
  atual = nova;
  ouvintes.forEach((f) => f());
}

/** Reserva enquanto o gesto durar; solta sozinha quando ele acaba. */
export function useReservar(id: string | undefined, pa: number) {
  useEffect(() => {
    if (!id || pa <= 0) return;
    trocar({ id, pa });
    return () => trocar(null);
  }, [id, pa]);
}

export function useReserva(id: string): number {
  const r = useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => atual, () => null);
  return r?.id === id ? r.pa : 0;
}
