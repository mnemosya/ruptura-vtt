"use client";

/** Impulso de Abate (Frenesi): o risco violeta de onde a pessoa saiu até onde o impulso a levou (ATL-Cristalideo). */

import { useEffect, useRef, useState } from "react";
import type { PontoAxial } from "../dominio/escalaMapa";
import { metrosEntre } from "./area";
import type { NoMapa } from "./animacao/roteiro";
import { IMPULSO } from "./arsenalNoMapa";
import type { Efeito } from "./efeitos";

/** O token e o uso chegam por caminhos diferentes: um espera o outro por este tempo. */
const JUNTOS_MS = 3000, DURA_MS = 900;
interface Visto { onde: PontoAxial; antes: PontoAxial | null; quando: number; feito: number | null; mostrado: boolean }

export function RastroDoImpulso({ efeitos, corpos, naTela }: { efeitos: readonly Efeito[]; corpos: ReadonlyMap<string, NoMapa>; naTela: (p: PontoAxial) => { x: number; y: number } | null }) {
  const vistos = useRef(new Map<string, Visto>()), [risco, setRisco] = useState<{ id: string; a: PontoAxial; b: PontoAxial; raio: number } | null>(null);
  useEffect(() => {
    const agora = Date.now(), impulsos = efeitos.filter((e) => e.magia === IMPULSO && e.em);
    for (const id of vistos.current.keys()) if (!impulsos.some((e) => e.id === id)) vistos.current.delete(id);
    for (const e of impulsos) {
      const c = corpos.get(e.em!);
      if (!c?.visto) continue;
      const v = vistos.current.get(e.id);
      if (!v) { vistos.current.set(e.id, { onde: c.centro, antes: null, quando: 0, feito: null, mostrado: e.feito }); continue; }
      if (metrosEntre(v.onde, c.centro) > 0.3) { v.antes = v.onde; v.onde = c.centro; v.quando = agora; }
      if (e.feito && v.feito === null) v.feito = agora;
      if (v.mostrado || v.feito === null || !v.antes || Math.abs(v.quando - v.feito) > JUNTOS_MS) continue;
      v.mostrado = true;
      setRisco({ id: e.id, a: v.antes, b: v.onde, raio: c.raio });
    }
  }, [efeitos, corpos]);
  useEffect(() => { if (!risco) return; const t = setTimeout(() => setRisco(null), DURA_MS); return () => clearTimeout(t); }, [risco]);
  const a = risco && naTela(risco.a), b = risco && naTela(risco.b);
  if (!risco || !a || !b) return null;
  const metro = Math.hypot(b.x - a.x, b.y - a.y) / Math.max(0.1, metrosEntre(risco.a, risco.b)), d = `M${a.x} ${a.y}L${b.x} ${b.y}`;
  return (
    <svg key={risco.id} className="cbt-caminho cbt-impulso" aria-hidden="true" data-testid="combate-impulso">
      <path d={d} pathLength={1} stroke="rgba(196,160,255,.3)" strokeWidth={risco.raio * 1.1 * metro} /><path d={d} pathLength={1} stroke="rgba(226,246,255,.8)" strokeWidth={2} />
    </svg>
  );
}
