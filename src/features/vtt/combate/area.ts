/** Pontos do mapa em metros, para medir áreas sem passar pela grade. Puro. */

import { paraAxial, paraMundo } from "../dominio/visao";
import type { PontoAxial } from "../dominio/escalaMapa";

export interface PM { x: number; y: number }
const METRO = Math.sqrt(3);
export const emMetros = (p: PontoAxial): PM => { const m = paraMundo(p); return { x: m.x / METRO, y: m.y / METRO }; };
export const deMetros = (p: PM): PontoAxial => paraAxial({ x: p.x * METRO, y: p.y * METRO });
export const metrosEntre = (a: PontoAxial, b: PontoAxial): number => { const p = emMetros(a), q = emMetros(b); return Math.hypot(p.x - q.x, p.y - q.y); };
/** A `metros` de `de`, na direção de `para`; negativo = para trás. */
export function adiante(de: PontoAxial, para: PontoAxial, metros: number): PontoAxial {
  const a = emMetros(de), b = emMetros(para), n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return deMetros({ x: a.x + ((b.x - a.x) / n) * metros, y: a.y + ((b.y - a.y) / n) * metros });
}
