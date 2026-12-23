/**
 * Última posição conhecida: o inimigo que sai de vista deixa uma marca onde
 * foi visto, com os últimos metros que andou e para que lado ia.
 *
 * Só entra o que alguém viu: enquanto o token está à vista, o caminho dele é
 * guardado; depois, nada mais muda até alguém olhar o lugar por onde ele
 * sumiu. A marca não é regra: não é alvo e não mexe em Oculto.
 *
 * Mundo de raio 1 (1 m = √3), como em `visao.ts`.
 */

import { METRO } from "./luz";
import type { P } from "./visao";

/** Quantos metros do caminho aparecem. */
export const RASTRO_M = 4;
/** A marca para antes da porta, senão cobre o botão dela. */
export const LONGE_DA_PORTA_M = 1.25;
/** Passar um instante atrás de um batente não recomeça o rastro. */
const PISCADA_MS = 2000, PISCADA_M = 2.5;
const MAX_CAMINHO = 140, MAX_MARCAS = 100;
/** Menos que isto é o token assentando, não andando. */
const PARADO = 0.05 * METRO;

export interface AlvoAcompanhado {
  id: string;
  nome: string;
  sigla: string;
  /** De onde a vista conta. */
  centro: P;
  /** Meio do corpo. */
  disco: P;
  raioM: number;
  visto: boolean;
}
export interface Marca {
  id: string;
  nome: string;
  sigla: string;
  raioM: number;
  lugar: P;
  /** Para que lado andava, em radianos. `null`: estava parado. */
  seta: number | null;
  /** Um ponto por metro, do mais perto da marca ao mais longe. */
  rastro: P[];
  /** Por onde sumiu: quando alguém vê este ponto, a marca sai. */
  alem: P;
  /** Quando sumiu (relógio de quem viu). */
  quando: number;
}
interface Seguido { caminho: P[]; centro: P }
export interface Memoria {
  /** Quem está à vista agora. */
  seguidos: ReadonlyMap<string, Seguido>;
  /** Da mais antiga à mais nova. */
  marcas: readonly Marca[];
}
export const MEMORIA_VAZIA: Memoria = { seguidos: new Map(), marcas: [] };

const dist = (a: P, b: P) => Math.hypot(b.x - a.x, b.y - a.y);
const entre = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Um ponto a cada metro, andando para trás a partir de `ate`. */
function pontosDoRastro(caminho: readonly P[], ate: number): P[] {
  const out: P[] = [];
  let andado = 0, de = caminho[ate];
  for (let k = ate - 1; k >= 0 && out.length < RASTRO_M; k--) {
    const e = dist(de, caminho[k]);
    while (e > 0 && out.length < RASTRO_M && andado + e >= (out.length + 1) * METRO - 1e-6) out.push(entre(de, caminho[k], ((out.length + 1) * METRO - andado) / e));
    andado += e;
    de = caminho[k];
  }
  return out;
}

function marcar(t: AlvoAcompanhado, s: Seguido, ve: (p: P) => boolean, portas: readonly P[], quando: number): Marca {
  const { caminho } = s, fim = caminho[caminho.length - 1], andou = dist(s.centro, t.centro) > PARADO && dist(fim, t.disco) > PARADO;
  const base = { id: t.id, nome: t.nome, sigla: t.sigla, raioM: t.raioM, quando };
  if (!andou) return { ...base, lugar: fim, seta: null, rastro: [], alem: t.centro };
  // Num salto, o ponto por onde ele sumiu é o primeiro do trajeto que ninguém vê.
  const d = dist(s.centro, t.centro), passos = Math.ceil(d / (0.25 * METRO));
  let alem = t.centro;
  for (let i = 1; i < passos; i++) { const p = entre(s.centro, t.centro, i / passos); if (!ve(p)) { alem = p; break; } }
  // Meio metro adiante, para a beirada da luz não apagar a marca sozinha.
  const adiante = { x: alem.x + (t.centro.x - s.centro.x) / d * METRO / 2, y: alem.y + (t.centro.y - s.centro.y) / d * METRO / 2 };
  if (!ve(adiante)) alem = adiante;
  let i = caminho.length - 1;
  while (i > 0 && portas.some((p) => dist(p, caminho[i]) < LONGE_DA_PORTA_M * METRO)) i--;
  const lugar = caminho[i], corpo = { x: alem.x + t.disco.x - t.centro.x, y: alem.y + t.disco.y - t.centro.y };
  return { ...base, lugar, seta: Math.atan2(corpo.y - lugar.y, corpo.x - lugar.x), rastro: pontosDoRastro(caminho, i), alem };
}

/**
 * A memória depois de olhar a cena de novo. Quem saiu da lista (o narrador
 * escondeu ou apagou) não deixa marca nova, e a que já havia fica: sumir com
 * ela contaria ao jogador o que ele não viu.
 */
export function acompanhar(antes: Memoria, alvos: readonly AlvoAcompanhado[], ve: (p: P) => boolean, portas: readonly P[], agora = 0): Memoria {
  const seguidos = new Map<string, Seguido>(), vistos = new Set<string>(), novas: Marca[] = [];
  let mexeu = false;
  for (const t of alvos) {
    const s = antes.seguidos.get(t.id);
    if (t.visto) {
      vistos.add(t.id);
      const fim = s?.caminho[s.caminho.length - 1];
      if (s && fim && dist(fim, t.disco) <= PARADO) { seguidos.set(t.id, s); continue; }
      mexeu = true;
      const m = s ? undefined : antes.marcas.find((x) => x.id === t.id);
      const piscou = m && agora - m.quando <= PISCADA_MS && dist(m.lugar, t.disco) <= PISCADA_M * METRO;
      const atras = s ? s.caminho.slice(1 - MAX_CAMINHO) : piscou ? [...[...m.rastro].reverse(), m.lugar] : [];
      seguidos.set(t.id, { caminho: [...atras, t.disco], centro: t.centro });
    } else if (s) {
      mexeu = true;
      const m = marcar(t, s, ve, portas, agora);
      if (!ve(m.alem)) novas.push(m);
    }
  }
  if (seguidos.size !== antes.seguidos.size) mexeu = true;
  const trocadas = new Set(novas.map((m) => m.id));
  const ficam = antes.marcas.filter((m) => !vistos.has(m.id) && !trocadas.has(m.id) && !ve(m.alem));
  if (!mexeu && ficam.length === antes.marcas.length) return antes;
  const iguais = !novas.length && ficam.length === antes.marcas.length;
  return { seguidos, marcas: iguais ? antes.marcas : [...ficam, ...novas].slice(-MAX_MARCAS) };
}

const ponto = (v: unknown): P | null => {
  const p = v as P | null;
  return p && typeof p === "object" && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
};
/** Marcas lidas do navegador: o que vier torto fica de fora. */
export function marcasDeJson(v: unknown): Marca[] {
  return (Array.isArray(v) ? v : []).slice(-MAX_MARCAS).flatMap((m: Partial<Marca> | null) => {
    const lugar = ponto(m?.lugar), alem = ponto(m?.alem);
    if (!m || !lugar || !alem || typeof m.id !== "string" || typeof m.nome !== "string" || typeof m.sigla !== "string" || !Number.isFinite(m.raioM)) return [];
    return [{
      id: m.id, nome: m.nome, sigla: m.sigla, raioM: m.raioM as number, quando: Number.isFinite(m.quando) ? m.quando as number : 0, lugar, alem, seta: Number.isFinite(m.seta) ? m.seta as number : null,
      rastro: (Array.isArray(m.rastro) ? m.rastro : []).slice(0, RASTRO_M).map(ponto).filter((p): p is P => !!p),
    }];
  });
}

/**
 * Para o narrador, onde a mesa acha que cada inimigo está: a marca mais nova
 * entre as de todos os personagens, enquanto ninguém o vê.
 */
export function marcasDaMesa(memorias: Iterable<Memoria>): Marca[] {
  const todas = [...memorias], porId = new Map<string, Marca>();
  for (const { marcas } of todas) for (const m of marcas) if (m.quando >= (porId.get(m.id)?.quando ?? -1)) porId.set(m.id, m);
  return [...porId.values()].filter((m) => !todas.some((x) => x.seguidos.has(m.id)));
}
