/** Por onde passa um projétil: superfícies que o rebatem e barreiras que o desviam. Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { type Segmento, seVe } from "../dominio/visao";
import { type PM, deMetros, emMetros } from "./area";

export interface Superficie { ponto: PontoAxial; metros: number }
const METRO = Math.sqrt(3), dist = (a: PM, b: PM) => Math.hypot(a.x - b.x, a.y - b.y), mundo = (p: PM) => ({ x: p.x * METRO, y: p.y * METRO });

/** Até cinco pontos de parede que quem atira vê e que veem o alvo, do caminho mais curto para o mais longo. */
export function superficies(de: PontoAxial, alvo: PontoAxial, segmentos: readonly Segmento[]): Superficie[] {
  const a = emMetros(de), b = emMetros(alvo), achados: { p: PM; metros: number }[] = [];
  for (const s of segmentos) {
    const i = { x: s.a.x / METRO, y: s.a.y / METRO }, f = { x: s.b.x / METRO, y: s.b.y / METRO }, L = dist(i, f), n = Math.max(1, Math.floor(L / 1.5));
    if (L < 0.8) continue;
    for (let k = 1; k <= n; k++) {
      // Um pouco para fora da parede, do lado de quem atira.
      const t = k / (n + 1), p = { x: i.x + (f.x - i.x) * t, y: i.y + (f.y - i.y) * t }, d = dist(a, p) || 1, q = { x: p.x + ((a.x - p.x) / d) * 0.12, y: p.y + ((a.y - p.y) / d) * 0.12 };
      if (seVe(mundo(a), mundo(q), segmentos) && seVe(mundo(q), mundo(b), segmentos)) achados.push({ p: q, metros: dist(a, q) + dist(q, b) });
    }
  }
  const escolhidos: typeof achados = [];
  for (const x of achados.sort((u, v) => u.metros - v.metros)) if (escolhidos.length < 5 && escolhidos.every((y) => dist(x.p, y.p) > 2.5)) escolhidos.push(x);
  return escolhidos.map((x) => ({ ponto: deMetros(x.p), metros: x.metros }));
}
/** Um ponto só, como a Cama Elástica. */
export const pelaSuperficie = (de: PontoAxial, alvo: PontoAxial, ponto: PontoAxial): Superficie => ({ ponto, metros: dist(emMetros(de), emMetros(ponto)) + dist(emMetros(ponto), emMetros(alvo)) });

/** O caminho entra ou sai de uma Barreira Giratória, de 2 m de raio. */
export function cruzaGiro(caminho: readonly PontoAxial[], centros: readonly PontoAxial[], raio = 2): boolean {
  const l = caminho.map(emMetros);
  return centros.map(emMetros).some((c) => l.slice(1).some((b, i) => {
    const a = l[i], dentro = [a, b].filter((p) => dist(p, c) <= raio + 0.2).length;
    if (dentro) return dentro === 1;
    const n = dist(a, b) ** 2 || 1, t = Math.max(0, Math.min(1, ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / n));
    return dist({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, c) < raio;
  }));
}
