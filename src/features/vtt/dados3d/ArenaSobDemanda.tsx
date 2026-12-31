"use client";

/**
 * A arena dos dados sem o peso dela na entrada: `three` e `cannon-es` só
 * servem quando alguém rola, então descem com a mesa ociosa, antes da
 * primeira rolagem. Quem rolar antes disso espera só o que falta baixar.
 *
 * Se o módulo não vier de jeito nenhum, a rolagem sai sem o espetáculo:
 * quem pediu os dados está esperando um resultado, não uma animação.
 */
import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { PhysicsDiceArena } from "./ArenaDados";

type Arena = typeof PhysicsDiceArena;

let arena: Arena | null = null;
let emVoo: Promise<Arena> | null = null;

function carregarArena(): Promise<Arena> {
  emVoo ??= import("./ArenaDados").then((m) => (arena = m.PhysicsDiceArena)).catch((e) => { emVoo = null; throw e; });
  return emVoo;
}

/** Adianta o download quando o navegador estiver à toa. */
export function usePreCargaDaArena(): void {
  useEffect(() => {
    const baixar = () => { void carregarArena().catch(() => {}); };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(baixar, { timeout: 6000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(baixar, 3000);
    return () => window.clearTimeout(t);
  }, []);
}

/** Mesmas faces que a arena leria: o percentil sai em dezenas. */
function sortear(lados: number): number {
  const faces = lados === 100 ? 10 : lados;
  const limite = Math.floor(2 ** 32 / faces) * faces;
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= limite);
  const face = (n[0] % faces) + 1;
  return lados === 100 ? (face - 1) * 10 : face;
}

export function ArenaSobDemanda(props: ComponentProps<Arena>) {
  const [Componente, setComponente] = useState<Arena | null>(() => arena);
  const propsRef = useRef(props);
  propsRef.current = props;
  useEffect(() => {
    if (Componente) return;
    let vivo = true;
    carregarArena().catch(() => carregarArena()).then(
      (a) => { if (vivo) setComponente(() => a); },
      () => { if (vivo) propsRef.current.onSettled(propsRef.current.dice.map((d) => ({ ...d, value: sortear(d.sides) }))); },
    );
    return () => { vivo = false; };
  }, [Componente, props.rollToken]);
  return Componente ? <Componente {...props} /> : null;
}
