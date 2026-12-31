/**
 * Salas fechadas pelas paredes: geometria pura, sem DOM.
 *
 * Porta e janela moram dentro do trecho da parede, então uma sala continua
 * fechada com a porta aberta. As contas são no plano do mundo com raio 1
 * (o mesmo de `visao.ts`), onde 1 m = √3.
 */

import type { PontoAxial } from "./escalaMapa";
import type { ParedeCena } from "./paredes";
import { dentroDoPoligono, paraMundo, type P } from "./visao";

const RAIZ3 = Math.sqrt(3);
/** Ponta de parede a até 40 cm de outra parede conta como encostada. */
const FOLGA = 0.4 * RAIZ3;
/** Vão menor que 1 m² entre paredes não é sala. */
const AREA_MIN = 3;
const EPS = 1e-6;

export interface Sala {
  contorno: P[];
  /** O que fica isolado dentro dela: um bloco de paredes no meio do pátio. */
  furos: P[][];
}

const area = (c: readonly P[]) => {
  let s = 0;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) s += c[j].x * c[i].y - c[i].x * c[j].y;
  return s / 2;
};

type Trecho = { a: P; b: P; cortes: number[] };
const noTrecho = (s: Trecho, t: number): P => ({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });

export function salasFechadas(paredes: readonly ParedeCena[]): Sala[] {
  const trechos: Trecho[] = [], pontas: P[] = [];
  for (const w of paredes) {
    const ps = w.pontos.map(paraMundo);
    for (let i = 1; i < ps.length; i++) if (Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y) > EPS) trechos.push({ a: ps[i - 1], b: ps[i], cortes: [0, 1] });
    pontas.push(ps[0], ps[ps.length - 1]);
  }
  // Ponta solta perto de outra parede: um trecho curto fecha a fresta.
  for (const p of pontas) {
    let melhor: P | null = null, perto = FOLGA;
    for (const s of trechos) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      if (Math.min(Math.hypot(s.a.x - p.x, s.a.y - p.y), Math.hypot(s.b.x - p.x, s.b.y - p.y)) < EPS) continue;
      const q = noTrecho(s, Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (dx * dx + dy * dy))));
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < perto) { perto = d; melhor = q; }
    }
    // Um tico além, para cruzar a outra parede e virar encontro.
    if (melhor && perto > EPS) trechos.push({ a: p, b: { x: melhor.x + (melhor.x - p.x) * 1e-3, y: melhor.y + (melhor.y - p.y) * 1e-3 }, cortes: [0, 1] });
  }
  for (let i = 0; i < trechos.length; i++) for (let j = i + 1; j < trechos.length; j++) cruzar(trechos[i], trechos[j]);

  // Encontros viram nós; cada pedaço entre dois nós, uma aresta.
  const nos: P[] = [], grade = new Map<string, number[]>(), vizinhos: Set<number>[] = [];
  const MALHA = 0.02;
  const no = (p: P): number => {
    const cx = Math.round(p.x / MALHA), cy = Math.round(p.y / MALHA);
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++)
      for (const n of grade.get(`${cx + i},${cy + j}`) ?? []) if (Math.hypot(nos[n].x - p.x, nos[n].y - p.y) < MALHA) return n;
    nos.push(p); vizinhos.push(new Set());
    const c = `${cx},${cy}`;
    grade.set(c, [...(grade.get(c) ?? []), nos.length - 1]);
    return nos.length - 1;
  };
  for (const s of trechos) {
    const ts = [...new Set(s.cortes)].sort((x, y) => x - y);
    for (let i = 1; i < ts.length; i++) {
      const a = no(noTrecho(s, ts[i - 1])), b = no(noTrecho(s, ts[i]));
      if (a !== b) { vizinhos[a].add(b); vizinhos[b].add(a); }
    }
  }
  // Parede que termina no vazio não fecha nada.
  const soltos = vizinhos.flatMap((v, i) => v.size === 1 ? [i] : []);
  while (soltos.length) {
    const n = soltos.pop()!;
    for (const v of vizinhos[n]) { vizinhos[v].delete(n); if (vizinhos[v].size === 1) soltos.push(v); }
    vizinhos[n].clear();
  }

  // Contorna cada face virando sempre para o mesmo lado.
  const roda = vizinhos.map((v, i) => [...v].sort((a, b) =>
    Math.atan2(nos[a].y - nos[i].y, nos[a].x - nos[i].x) - Math.atan2(nos[b].y - nos[i].y, nos[b].x - nos[i].x)));
  const feitas = new Set<string>(), salas: Sala[] = [], blocos: P[][] = [];
  roda.forEach((saidas, de0) => saidas.forEach((para0) => {
    if (feitas.has(`${de0}>${para0}`)) return;
    const face: P[] = [];
    let de = de0, para = para0;
    while (!feitas.has(`${de}>${para}`)) {
      feitas.add(`${de}>${para}`);
      face.push(nos[de]);
      const r = roda[para], proximo = r[(r.indexOf(de) - 1 + r.length) % r.length];
      de = para; para = proximo;
    }
    const s = area(face);
    if (s >= AREA_MIN) salas.push({ contorno: face, furos: [] }); else if (s < 0) blocos.push(face);
  }));
  salas.sort((a, b) => area(a.contorno) - area(b.contorno));
  for (const b of blocos) {
    const dona = salas.find((s) => area(s.contorno) > -area(b) + EPS && b.every((p) => !s.contorno.includes(p)) && dentroDoPoligono(b[0], s.contorno));
    dona?.furos.push(b);
  }
  return salas;
}

function cruzar(s: Trecho, u: Trecho) {
  const rx = s.b.x - s.a.x, ry = s.b.y - s.a.y, qx = u.b.x - u.a.x, qy = u.b.y - u.a.y, dx = u.a.x - s.a.x, dy = u.a.y - s.a.y;
  const ls = Math.hypot(rx, ry), lu = Math.hypot(qx, qy), den = rx * qy - ry * qx;
  if (Math.abs(den) < 1e-9 * ls * lu) {
    // Uma sobre a outra: as pontas de cada uma cortam a outra.
    if (Math.abs(dx * ry - dy * rx) > 1e-4 * ls) return;
    for (const p of [u.a, u.b]) { const t = ((p.x - s.a.x) * rx + (p.y - s.a.y) * ry) / (ls * ls); if (t > 0 && t < 1) s.cortes.push(t); }
    for (const p of [s.a, s.b]) { const t = ((p.x - u.a.x) * qx + (p.y - u.a.y) * qy) / (lu * lu); if (t > 0 && t < 1) u.cortes.push(t); }
    return;
  }
  const t = (dx * qy - dy * qx) / den, v = (dx * ry - dy * rx) / den, ft = 1e-4 / ls, fv = 1e-4 / lu;
  if (t < -ft || t > 1 + ft || v < -fv || v > 1 + fv) return;
  s.cortes.push(Math.max(0, Math.min(1, t)));
  u.cortes.push(Math.max(0, Math.min(1, v)));
}

export function dentroDaSala(p: P, sala: Sala): boolean {
  return dentroDoPoligono(p, sala.contorno) && !sala.furos.some((f) => dentroDoPoligono(p, f));
}

/** As salas que têm um dos pontos marcados. Se as paredes mudarem, o ponto continua valendo para a sala nova em volta dele. */
export function salasCobertas(salas: readonly Sala[], cobertas: readonly PontoAxial[]): Sala[] {
  const pontos = cobertas.map(paraMundo);
  return salas.filter((s) => pontos.some((p) => dentroDaSala(p, s)));
}

/** Cobre a sala deste ponto, ou abre se já estava coberta. `null`: não há sala fechada ali. */
export function alternarCobertura(salas: readonly Sala[], cobertas: readonly PontoAxial[], ponto: PontoAxial): PontoAxial[] | null {
  const sala = salas.find((s) => dentroDaSala(paraMundo(ponto), s));
  if (!sala) return null;
  const resto = cobertas.filter((c) => !dentroDaSala(paraMundo(c), sala));
  return resto.length < cobertas.length ? resto : [...cobertas, { q: Math.round(ponto.q * 1000) / 1000, r: Math.round(ponto.r * 1000) / 1000 }];
}

/** Onde escrever o nome da sala: o ponto de dentro mais longe das paredes. */
export function meioDaSala(sala: Sala): P {
  const xs = sala.contorno.map((p) => p.x), ys = sala.contorno.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), l = Math.max(...xs) - x0, a = Math.max(...ys) - y0;
  let melhor: P = sala.contorno[0], folga = -1;
  const N = 14;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p = { x: x0 + l * i / N, y: y0 + a * j / N };
    if (!dentroDaSala(p, sala)) continue;
    let d = Infinity;
    for (const c of [sala.contorno, ...sala.furos]) for (let k = 0, m = c.length - 1; k < c.length; m = k++) {
      const dx = c[k].x - c[m].x, dy = c[k].y - c[m].y, t = Math.max(0, Math.min(1, ((p.x - c[m].x) * dx + (p.y - c[m].y) * dy) / (dx * dx + dy * dy || 1)));
      d = Math.min(d, Math.hypot(c[m].x + dx * t - p.x, c[m].y + dy * t - p.y));
    }
    // Quase empate: fica o mais perto do meio da caixa.
    d -= 0.02 * Math.hypot(p.x - x0 - l / 2, p.y - y0 - a / 2);
    if (d > folga) { folga = d; melhor = p; }
  }
  return melhor;
}

