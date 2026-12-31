/** Cobertura entre atacante e alvo (cap. 21). Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { emMetros, metrosEntre } from "./area";
import type { Ajuste } from "./estado";

/** 0 nenhuma · 1 parcial · 2 maior · 3 total. */
export type Grau = 0 | 1 | 2 | 3;
export const NOMES_DA_COBERTURA = ["Nenhuma", "Parcial", "Maior", "Total"] as const;
export const grauValido = (v: unknown): Grau => (v === 1 || v === 2 || v === 3 ? v : 0);

/** Só a melhor vale: a do cenário ou a do escudo. */
export function ajusteDaCobertura(cenario: Grau, escudo: 0 | 1 | 2, ignoraParcial: boolean): Ajuste[] {
  const c = cenario === 1 && ignoraParcial ? 0 : Math.min(2, cenario);
  if (!c && !escudo) return [];
  return [c >= escudo ? { nome: "Cobertura", valor: c } : { nome: "Escudo", valor: escudo }];
}

export interface ObjetoDaCena { id: string; nome: string; pontos: PontoAxial[]; pd: number | null; grande: boolean; grau: 1 | 2 }

/** O objeto mais perto do alvo que fica no meio do caminho e ainda está de pé. */
export function objetoEntre(de: PontoAxial, ate: PontoAxial, objetos: readonly ObjetoDaCena[]): ObjetoDaCena | null {
  const total = metrosEntre(de, ate);
  if (total < 2) return null;
  const a = emMetros(de), b = emMetros(ate), dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let melhor: { o: ObjetoDaCena; t: number } | null = null;
  for (const o of objetos) if (o.pd !== 0) for (const q of o.pontos) {
    const c = emMetros(q), t = ((c.x - a.x) * dx + (c.y - a.y) * dy) / l2;
    if (t < 0.15 || t > 1 || (melhor && t <= melhor.t)) continue;
    if (Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) < 0.62) melhor = { o, t };
  }
  return melhor?.o ?? null;
}

/** O objeto está encostado em quem ele protege. */
export const coladoEm = (alvo: PontoAxial, o: ObjetoDaCena): boolean => o.pontos.some((q) => Math.round(metrosEntre(alvo, q)) <= 1);

/** Errou por pouco: o golpe vai na cobertura. Num objeto Grande, errar por mais também. */
export const acertaCobertura = (margem: number, grau: Grau, grande: boolean): boolean => grau > 0 && margem < 0 && margem >= (grande ? -6 : -2);
