/**
 * O que as cenas das famílias do Arsenal 1.5 têm em comum. Cada uma parte do
 * motor dos ataques, que já resolve a etiqueta, a defesa e o sucesso crítico, e
 * muda só o que é dela: tempos, corpos e traço. Tudo em metros, com os números
 * das pranchetas ATH-Familias, ATI-Knockout, ATJ-Energia, ATL-Cristalideo,
 * ATO-Variacoes e ATT-FamiliasDetalhes, onde 1 pixel é `U`.
 */

import type { PM } from "../../area";
import { type CenaDeAtaque, type Corpo, type Disparo, lim, type LinhaMontada, type Pose, sv } from "../motor";
import { type NaTela, type Pt, type Tamanhos, type Tela } from "../pincel";

export type NomeDaFamilia =
  | "sintonia" | "revenant" | "chamada" | "striker" | "serpentina" | "aftershock" | "deadlock" | "aberto" | "concentrado"
  | "punho" | "varredura" | "uppercut" | "ariete" | "martelo" | "sismico"
  | "feixe" | "disruptor" | "voltaica" | "neurochoque"
  | "vibora" | "espectro" | "brasa" | "labareda" | "voragem" | "fulminante" | "vigilia" | "sombra" | "ruina";

/** O que esta cena precisa saber além do ataque. */
export interface Familia {
  nome: NomeDaFamilia;
  /** Sintonia: o alvo já estava sintonizado. */ ressoa?: boolean;
  /** Sintonia: a lâmina fica sintonizada. */ sintoniza?: boolean;
  /** Colapso Harmônico: a proteção do alvo racha. */ racha?: boolean;
  /** Revenant: é a machadinha, e não a faca. */ machado?: boolean;
  /** Striker: estágios da Sobretensão usados e quantos a arma tem. Voragem: cargas guardadas depois do golpe. */ cargas?: number; maximo?: number;
  /** Até onde vai o cone, em metros. */ cone?: number;
  /** Chamada: onde estava cada arma. Pulso: onde há alguém, para quem pode saber. */ pontos?: readonly PM[];
  /** Vigília: com o Pulso Batedor. */ pulso?: boolean;
  /** Sombra: esta pessoa não percebe o virote, só o ferimento. */ velado?: boolean;
  /** Wrecker: a cobertura que o disparo partiu. */ parte?: PM;
}
/** O instante, visto pela cena da família. */
export interface Quadro {
  g: Tela; s: number; t: Tamanhos; ns: readonly NaTela[];
  /** Quem ataca: onde está, quanto o corpo saiu do lugar e o raio. */ A: Pt; des: Pt; ra: number;
  /** Onde o alvo está agora, mesmo que tenha andado; `null` se saiu do mapa. */ corpo: (n: NaTela) => Pt | null;
}
export interface FamiliaMontada {
  inicio?: number; quieto?: number; limpo?: number; assenta?: number;
  /** O traço é todo dela: o da arma não aparece. */ propria?: true;
  /** Quanto quem ataca sai do lugar, em raios de token médio. */ quem?: (s: number) => number;
  /** Para onde ele se move; sem isto, para onde a arma aponta. */ eixo?: PM;
  /** Quando cada pancada pega e com que força. */ pulsos?: (l: LinhaMontada) => readonly (readonly [t: number, forca: number])[];
  /** O que mais acontece ao corpo do alvo. */ alvo?: (p: Pose, l: LinhaMontada, s: number) => void;
  /** Quando a condição deste golpe aparece. */ ficaEm?: number | ((l: LinhaMontada) => number);
  /** A cor da haste, quando não é a de madeira. */ cabo?: string;
  cima?: (q: Quadro) => void; baixo?: (q: Quadro) => void;
  /** Aonde o traço vai além de quem ataca e dos alvos. */ pontos?: readonly PM[]; folga?: number;
}
export interface ParaMontar { f: Familia; cena: CenaDeAtaque; de: Corpo; linhas: LinhaMontada[]; rt: number; ateAParede: (de: PM, ate: PM) => PM }
export type Montador = (x: ParaMontar) => FamiliaMontada | null;

// ── Contas ──────────────────────────────────────────────────────────

export const pt = (p: PM): Pt => [p.x, p.y];
export const pm = ([x, y]: Pt): PM => ({ x, y });
export const dist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const tam = (ps: readonly Pt[]): number => ps.reduce((n, p, i) => (i ? n + dist(ps[i - 1], p) : 0), 0);
export const some = (s: number, t0: number, t1: number): number => lim((s - t0) / 0.06, 0, 1) * (1 - sv((s - t1) / 0.15));
export const acertou = (l: { fim: string }): boolean => l.fim === "acerta";
/** Para onde o golpe chega nesta linha. */
export function chegaPor(l: LinhaMontada, u: Pt) { l.chegada = pm(u); l.lateral = { x: -u[1], y: u[0] }; l.angulo = Math.atan2(u[1], u[0]); }
/** A direção do meio de todos os alvos. */
export function eixoDe(A: Pt, linhas: readonly { alvo: Corpo }[]): number {
  const us = linhas.map(({ alvo: { em } }) => { const d = Math.hypot(em.x - A[0], em.y - A[1]) || 1; return [(em.x - A[0]) / d, (em.y - A[1]) / d]; });
  return Math.atan2(us.reduce((n, u) => n + u[1], 0), us.reduce((n, u) => n + u[0], 0));
}
/** Muda a hora em que o disparo chega; o que passa do alvo segue na mesma velocidade. */
export function chegaEm(h: Disparo, t1: number) { const antes = h.t1 - h.t0; if (h.alem) h.t2 = t1 + (h.t2 - h.t1) * Math.max(0.3, Math.min(1.5, (t1 - h.t0) / (antes || 1))); h.t1 = t1; }
/** O caminho inteiro de um disparo: até onde chega ou, se passou, até sumir. */
export const caminhoDe = (h: Disparo, fim: string): Pt[] => { const ida = h.ida.map(pt); return !h.alem ? ida : fim === "desvia" ? [...ida, pt(h.alem)] : [...ida.slice(0, -1), pt(h.alem)]; };
/** O lugar do alvo agora, contado de onde ele levou o golpe. */
export const desloca = (q: Quadro, n: NaTela): Pt | null => { const c = q.corpo(n); return c && [c[0] - n.B[0], c[1] - n.B[1]]; };
