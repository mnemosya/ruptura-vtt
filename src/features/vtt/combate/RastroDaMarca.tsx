"use client";

/** Marca Rastreadora (Vigília): fora da vista, a direção e a distância aproximadas de quem foi marcado, a até 100 m. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { deMetros, emMetros, metrosEntre } from "./area";
import type { NoMapa } from "./animacao/roteiro";
import type { Efeito } from "./efeitos";
import { rastreadoPor } from "./familias";

export const METROS_DA_MARCA = 100;
const SAI = 1.1, COMPRIDA = 1.6;

export function RastroDaMarca({ efeitos, de, corpos, naTela }: { efeitos: readonly Efeito[]; de: string; corpos: ReadonlyMap<string, NoMapa>; naTela: (p: PontoAxial) => { x: number; y: number } | null }) {
  const marca = rastreadoPor(efeitos, de), eu = corpos.get(de), alvo = marca?.em ? corpos.get(marca.em) : null;
  if (!eu || !alvo || alvo.visto) return null;
  const metros = metrosEntre(eu.centro, alvo.centro), a = emMetros(eu.centro), b = emMetros(alvo.centro), L = Math.hypot(b.x - a.x, b.y - a.y);
  if (metros > METROS_DA_MARCA || L < SAI) return null;
  // Aproximada: um dos dezesseis rumos, e a distância de 5 em 5 m.
  const passo = Math.PI / 8, rumo = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / passo) * passo, ponto = (m: number) => naTela(deMetros({ x: a.x + Math.cos(rumo) * m, y: a.y + Math.sin(rumo) * m }));
  const p = ponto(SAI), q = ponto(SAI + COMPRIDA), texto = `≈ ${Math.max(5, Math.round(metros / 5) * 5)} m`;
  if (!p || !q) return null;
  const giro = Math.atan2(q.y - p.y, q.x - p.x), asa = (g: number) => `${q.x - 9 * Math.cos(giro + g)} ${q.y - 9 * Math.sin(giro + g)}`;
  return (
    <>
      <svg className="cbt-caminho" aria-hidden="true"><path d={`M${p.x} ${p.y}L${q.x} ${q.y}M${asa(0.5)}L${q.x} ${q.y}L${asa(-0.5)}`} fill="none" stroke="#5cc8ff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="cbt-rastro" style={{ left: q.x + 26 * Math.cos(giro), top: q.y + 16 * Math.sin(giro) }} data-testid="combate-rastro" aria-label={`Marca Rastreadora: ${texto}`}>{texto}</span>
    </>
  );
}
