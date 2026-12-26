/**
 * Área que se espalha: a distância conta pelo caminho, em volta das quinas.
 * Passa por porta aberta e para em parede e porta fechada. Puro.
 */

import type { PontoAxial } from "../dominio/escalaMapa";
import type { Segmento } from "../dominio/visao";
import { type PM, deMetros, emMetros } from "./area";

type Reta = readonly [PM, PM];
const METRO = Math.sqrt(3), MALHA = 0.2, FOLGA = 0.04;
const dist = (a: PM, b: PM) => Math.hypot(a.x - b.x, a.y - b.y);
const lado = (a: PM, b: PM, c: PM) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
/** A reta de `p` a `q` cruza alguma parede? */
const corta = (p: PM, q: PM, retas: readonly Reta[]) => retas.some(([a, b]) => lado(p, q, a) * lado(p, q, b) < 0 && lado(a, b, p) * lado(a, b, q) < 0);

/** O contorno, em metros, do que fica a até `raio` metros de caminho do centro. */
export function espalhar(centro: PontoAxial, raio: number, segmentos: readonly Segmento[]): PM[] {
  const o = emMetros(centro), alem = raio + 1;
  const retas = segmentos.map((s): Reta => [{ x: s.a.x / METRO, y: s.a.y / METRO }, { x: s.b.x / METRO, y: s.b.y / METRO }]).filter(([a, b]) =>
    Math.min(a.x, b.x) < o.x + alem && Math.max(a.x, b.x) > o.x - alem && Math.min(a.y, b.y) < o.y + alem && Math.max(a.y, b.y) > o.y - alem);

  // As quinas alcançadas, cada uma com quanto do raio já se gastou até ela.
  const fontes = [{ p: o, d: 0 }], quinas: { p: PM; d: number }[] = [];
  for (const [a, b] of retas) {
    const n = dist(a, b) || 1, u = { x: ((b.x - a.x) / n) * FOLGA, y: ((b.y - a.y) / n) * FOLGA };
    for (const p of [{ x: a.x - u.x, y: a.y - u.y }, { x: b.x + u.x, y: b.y + u.y }]) {
      if (dist(p, o) < raio && !retas.some(([c, d]) => dist(c, p) + dist(p, d) - dist(c, d) < 1e-6)) quinas.push({ p, d: Infinity });
    }
  }
  for (let i = 0; i < fontes.length; i++) {
    for (const k of quinas) { const d = fontes[i].d + dist(fontes[i].p, k.p); if (d < k.d && d < raio && !corta(fontes[i].p, k.p, retas)) k.d = d; }
    quinas.sort((a, b) => a.d - b.d);
    if (quinas[0]?.d < raio) fontes.push(quinas.shift()!);
  }
  const dentro = (p: PM) => fontes.some((k) => k.d + dist(k.p, p) <= raio && !corta(k.p, p, retas));

  // O contorno sai de uma malha; cada cruzamento é afinado por bisseção.
  const N = Math.ceil(raio / MALHA) + 2, L = 2 * N + 1, no = (i: number, j: number): PM => ({ x: o.x + (i - N) * MALHA + 0.013, y: o.y + (j - N) * MALHA + 0.017 });
  const cheio = Array.from({ length: L * L }, (_, k) => dentro(no(k % L, Math.floor(k / L))));
  const pontos = new Map<string, PM>(), liga = new Map<string, string[]>();
  const cruzar = (a: number, b: number) => {
    const chave = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!pontos.has(chave)) {
      let [p, q] = [a, b].map((k) => no(k % L, Math.floor(k / L)));
      if (!cheio[a]) [p, q] = [q, p];
      for (let v = 0; v < 9; v++) { const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; if (dentro(m)) p = m; else q = m; }
      pontos.set(chave, p);
    }
    return chave;
  };
  const unir = (a: string, b: string) => liga.set(a, [...(liga.get(a) ?? []), b]);
  for (let j = 0; j < L - 1; j++) for (let i = 0; i < L - 1; i++) {
    const k = j * L + i, cantos = [k, k + 1, k + L + 1, k + L], cortes = cantos.flatMap((a, v) => { const b = cantos[(v + 1) % 4]; return cheio[a] !== cheio[b] ? [cruzar(a, b)] : []; });
    for (let v = 0; v + 1 < cortes.length; v += 2) { unir(cortes[v], cortes[v + 1]); unir(cortes[v + 1], cortes[v]); }
  }
  let maior: PM[] = [];
  const visto = new Set<string>();
  for (const comeco of liga.keys()) {
    const volta: PM[] = [];
    for (let k: string | undefined = comeco; k && !visto.has(k); k = liga.get(k)!.find((x) => !visto.has(x))) { visto.add(k); volta.push(pontos.get(k)!); }
    if (volta.length > maior.length) maior = volta;
  }
  return enxugar(maior);
}

/** Tira os pontos que não mudam o desenho (4 cm). */
function enxugar(pol: readonly PM[]): PM[] {
  if (pol.length < 8) return [...pol];
  const meio = Math.floor(pol.length / 2);
  return [...reduzir(pol.slice(0, meio + 1)).slice(0, -1), ...reduzir([...pol.slice(meio), pol[0]]).slice(0, -1)];
}
function reduzir(l: readonly PM[]): PM[] {
  const a = l[0], b = l[l.length - 1], n = dist(a, b) || 1;
  let pior = 0, onde = 0;
  for (let i = 1; i < l.length - 1; i++) { const d = Math.abs(lado(a, b, l[i])) / n; if (d > pior) { pior = d; onde = i; } }
  return pior < 0.04 ? [a, b] : [...reduzir(l.slice(0, onde + 1)).slice(0, -1), ...reduzir(l.slice(onde))];
}

export const emAxiais = (pol: readonly PM[]): PontoAxial[] => pol.map(deMetros);
export function noPoligono(q: PM, pol: readonly PM[]): boolean {
  let sim = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) if (pol[i].y > q.y !== pol[j].y > q.y && q.x < ((pol[j].x - pol[i].x) * (q.y - pol[i].y)) / (pol[j].y - pol[i].y) + pol[i].x) sim = !sim;
  return sim;
}
