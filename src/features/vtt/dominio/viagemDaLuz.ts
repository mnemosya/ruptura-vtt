/**
 * A luz anda junto: quando um token com visão é solto noutro lugar, a luz
 * dele corre da origem ao destino numa curva só e assenta.
 *
 * Ela não segue a rota célula a célula: uma rota de hexágonos anda em
 * zigue-zague, e a sombra de cada parede iria e voltaria. A rota é
 * esticada como um fio entre as portas, com as quinas arredondadas.
 *
 * Tudo no mundo de raio 1 (ver `visao.ts`), sem DOM.
 */

import type { Hex } from "@/lib/vtt/hex";
import { type MovimentoVisualToken, progressoComEasing } from "./animacaoToken";
import { type Caixa, dentroDoPoligono, type P, seVe, type Segmento } from "./visao";

type Ponto = { q: number; r: number };

export interface Viagem {
  movementId: string;
  rota: readonly Hex[];
  /** Token andando pela rota: a luz chega junto com ele. `null` = solto da mão, no ritmo próprio dela. */
  caminhada: { inicio: number; duracao: number } | null;
}
export interface LugarDaLuz extends Ponto {
  viagem: Viagem | null;
  /** De onde a luz está saindo, enquanto o token se move: quem estava à vista ali não some antes de ela ir embora. */
  saindoDe?: Ponto | null;
}

/** De onde sai a luz de um token: onde ela está indo assentar, e por onde. */
export function lugarDaLuz(
  atual: LugarDaLuz | undefined,
  token: Ponto & { offsetQ: number; offsetR: number },
  mov: MovimentoVisualToken | undefined,
): LugarDaLuz {
  // Ainda na mão de alguém: a sala do outro lado só abre quando soltar.
  if (mov?.mola?.aoVivo) return atual ?? { q: mov.rota[0].q, r: mov.rota[0].r, viagem: null };
  const chegou = !mov || (mov.destino.q === token.q && mov.destino.r === token.r
    && (!mov.offsetDestino || Math.hypot(mov.offsetDestino.q - token.offsetQ, mov.offsetDestino.r - token.offsetR) < 0.002));
  const q = chegou ? token.q + token.offsetQ : mov.destino.q + (mov.offsetDestino?.q ?? 0);
  const r = chegou ? token.r + token.offsetR : mov.destino.r + (mov.offsetDestino?.r ?? 0);
  if (atual && atual.q === q && atual.r === r) return !mov && atual.saindoDe ? { ...atual, saindoDe: null } : atual;
  return {
    q, r,
    viagem: mov ? {
      movementId: mov.movementId, rota: mov.rota,
      caminhada: mov.de || mov.mola ? null : { inicio: mov.inicio, duracao: mov.duracao },
    } : null,
    saindoDe: atual && mov ? { q: atual.q, r: atual.r } : null,
  };
}

const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);

/** Quanto cada quina do fio é aparada, e quantas vezes. */
const APARA = 0.2, VOLTAS = 3;

/** A rota esticada: em linha reta sempre que uma parede não estiver no meio. */
export function esticarFio(pontos: readonly P[], segmentos: readonly Segmento[]): P[] {
  if (pontos.length < 2) return [...pontos];
  let fio: P[] = [pontos[0]];
  for (let i = 0; i < pontos.length - 1;) {
    let j = pontos.length - 1;
    while (j > i + 1 && !seVe(pontos[i], pontos[j], segmentos)) j--;
    fio.push(pontos[j]);
    i = j;
  }
  for (let v = 0; v < VOLTAS && fio.length > 2; v++) {
    const novo = [fio[0]];
    for (let i = 0; i < fio.length - 1; i++) {
      const a = fio[i], b = fio[i + 1];
      const em = (f: number): P => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
      if (i > 0) novo.push(em(APARA));
      if (i < fio.length - 2) novo.push(em(1 - APARA));
    }
    novo.push(fio[fio.length - 1]);
    fio = novo;
  }
  return fio;
}

export const comprimento = (fio: readonly P[]) => fio.reduce((s, p, i) => (i ? s + dist(fio[i - 1], p) : 0), 0);

/** O ponto a `f` (0 a 1) do comprimento do fio. */
export function noFio(fio: readonly P[], f: number): P {
  let falta = comprimento(fio) * Math.max(0, Math.min(1, f));
  for (let i = 1; i < fio.length; i++) {
    const a = fio[i - 1], b = fio[i], d = dist(a, b);
    if (d > 0 && falta < d) return { x: a.x + ((b.x - a.x) * falta) / d, y: a.y + ((b.y - a.y) * falta) / d };
    falta -= d;
  }
  return fio[fio.length - 1];
}

/** Quanto a luz leva para correr `d` unidades quando o token é solto da mão. */
export const duracaoDaLuz = (d: number) => 300 + Math.min(320, d * 18);

/** Sai depressa, junto com o token, e assenta devagar. */
const correr = (t: number) => 1 - (1 - t) ** 2.4;

export interface Trajeto {
  fio: P[];
  inicio: number;
  duracao: number;
  andando: boolean;
}
export function criarTrajeto(de: P, para: P, viagem: Viagem, rota: readonly P[], segmentos: readonly Segmento[], agora: number): Trajeto {
  const fio = esticarFio([de, ...rota.slice(1, -1), para], segmentos);
  return viagem.caminhada
    ? { fio, ...viagem.caminhada, andando: true }
    : { fio, inicio: agora, duracao: duracaoDaLuz(comprimento(fio)), andando: false };
}
export function pontoDoTrajeto(t: Trajeto, agora: number): { ponto: P; chegou: boolean } {
  const f = t.duracao <= 0 ? 1 : Math.max(0, Math.min(1, (agora - t.inicio) / t.duracao));
  return { ponto: f >= 1 ? t.fio[t.fio.length - 1] : noFio(t.fio, t.andando ? progressoComEasing(f) : correr(f)), chegou: f >= 1 };
}

// ── Vista rápida ────────────────────────────────────────────────────
//
// A mesma conta de `poligonoVisivel`, para rodar várias vezes por quadro:
// paredes e pontas numa lista só de números, cada ponta uma vez.

export interface CampoDeVisao {
  caixa: Caixa;
  /** ax, ay, ex, ey de cada parede (a borda da cena inclusive). */
  paredes: Float64Array;
  /** De que objeto é cada trecho (0: parede). A vista só para ao sair do objeto. */
  donos: Uint16Array;
  objetos: (readonly (readonly P[])[])[];
  pontas: Float64Array;
}
export function prepararCampo(segmentos: readonly Segmento[], caixa: Caixa): CampoDeVisao {
  const { minX, minY, maxX, maxY } = caixa;
  const c = [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }];
  const todos: Segmento[] = [...segmentos, ...c.map((a, i) => ({ a, b: c[(i + 1) % 4] }))];
  const pontas = new Map<string, P>(), objetos = [...new Set(segmentos.flatMap((s) => s.bloco ? [s.bloco] : []))];
  const ponta = (p: P) => pontas.set(`${p.x.toFixed(6)},${p.y.toFixed(6)}`, p);
  for (const s of todos) { ponta(s.a); ponta(s.b); }
  // Onde duas paredes se cruzam, ou uma sai da caixa, há um canto sem ponta: sem ele a vista corta caminho.
  for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) {
    const s = todos[i], u = todos[j];
    if (s.bloco && u.bloco) continue;
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, ex = u.b.x - u.a.x, ey = u.b.y - u.a.y, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const fx = u.a.x - s.a.x, fy = u.a.y - s.a.y, t = (fx * ey - fy * ex) / den, w = (fx * dy - fy * dx) / den;
    if (t > 0 && t < 1 && w > 0 && w < 1) ponta({ x: s.a.x + dx * t, y: s.a.y + dy * t });
  }
  return {
    caixa,
    objetos,
    donos: Uint16Array.from(todos.map((s) => s.bloco ? objetos.indexOf(s.bloco) + 1 : 0)),
    paredes: Float64Array.from(todos.flatMap(({ a, b }) => [a.x, a.y, b.x - a.x, b.y - a.y])),
    pontas: Float64Array.from([...pontas.values()].flatMap((p) => [p.x, p.y])),
  };
}

/** x, y de cada canto do que se vê de `o`, em ordem de ângulo; vazio fora da cena. */
export function verDe(campo: CampoDeVisao, o: P): Float64Array {
  const { caixa, paredes, pontas, donos } = campo;
  if (o.x <= caixa.minX || o.x >= caixa.maxX || o.y <= caixa.minY || o.y >= caixa.maxY) return new Float64Array(0);
  const n = pontas.length / 2, angulos = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(pontas[i * 2 + 1] - o.y, pontas[i * 2] - o.x);
    angulos[i * 2] = a - 1e-5;
    angulos[i * 2 + 1] = a + 1e-5;
  }
  angulos.sort();
  const emVolta = campo.objetos.map((b) => b.some((c) => dentroDoPoligono(o, c)));
  const out = new Float64Array(angulos.length * 2);
  let k = 0;
  for (const ang of angulos) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let perto = Infinity;
    for (let i = 0; i < paredes.length; i += 4) {
      const ex = paredes[i + 2], ey = paredes[i + 3], den = dx * ey - dy * ex;
      if (den < 1e-12 && den > -1e-12) continue;
      const dono = donos[i >> 2];
      if (dono && (den < 0 || emVolta[dono - 1])) continue;
      const fx = paredes[i] - o.x, fy = paredes[i + 1] - o.y, t = (fx * ey - fy * ex) / den;
      if (t < 0 || t >= perto) continue;
      const u = (fx * dy - fy * dx) / den;
      if (u >= -1e-9 && u <= 1 + 1e-9) perto = t;
    }
    if (perto === Infinity) continue;
    out[k++] = o.x + dx * perto;
    out[k++] = o.y + dy * perto;
  }
  return out.subarray(0, k);
}

/** Raio do disco de onde a luz sai: é ele que desfaz a borda da sombra longe da parede. */
const RAIO_DA_LUZ = 0.5;
const AMOSTRAS_MAX = 18, AMOSTRAS_MIN = 6;

/** Vistas de vários pontos do disco: somadas em partes iguais, dão a borda macia. */
export function vistasMacias(campo: CampoDeVisao, segmentos: readonly Segmento[], o: P): Float64Array[] {
  // Cena com parede demais: menos amostras, para o quadro caber no tempo.
  const custo = (campo.pontas.length * campo.paredes.length) / 4;
  const n = Math.max(AMOSTRAS_MIN, Math.min(AMOSTRAS_MAX, Math.floor(2.4e6 / custo)));
  const out: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const r = RAIO_DA_LUZ * Math.sqrt((i + 0.5) / n), a = i * 2.399963;
    const p = { x: o.x + r * Math.cos(a), y: o.y + r * Math.sin(a) };
    // O disco nunca passa para o outro lado de uma parede.
    out.push(verDe(campo, seVe(o, p, segmentos) ? p : o));
  }
  return out;
}
