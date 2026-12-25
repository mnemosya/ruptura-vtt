/**
 * TRANSMISSÃO DA ROLAGEM — o que faz os dados 3D caírem em todas as
 * telas da mesa, e não só na de quem rolou.
 *
 * Quem rola simula a física e manda, em lotes, as POSES que os dados de
 * fato tiveram; as outras telas reproduzem essa gravação. Simular de
 * novo em cada cliente não serve: tamanho de tela, quadros por segundo e
 * navegador diferentes levam a faces diferentes, e a mesa veria um
 * número que não é o da rolagem.
 *
 * Cada lote leva também a descrição da rolagem, então perder um (o
 * broadcast não garante entrega) custa um trecho do movimento, nunca a
 * rolagem inteira.
 *
 * Módulo PURO: sem `three`, sem DOM, sem rede.
 */

import type { AvisoDaMao } from "./maoDeDados";

export interface DadoTransmitido {
  sides: number;
  accent?: string;
  corpo?: "brasa";
}

export interface MesaTransmitida {
  dados: DadoTransmitido[];
  accent: string;
  estilo: string;
  /** Meia largura/profundidade da arena de quem rolou, em unidades da física. */
  meiaX: number;
  meiaZ: number;
  /** Os dados esperam quem rolou escolher um deles. */
  escolha?: true;
  /** Token de cuja mão os dados saíram: em cada tela eles partem dele. */
  mao?: string;
}

/** `[ms desde o lançamento, (x, y, z, qx, qy, qz, qw) de cada dado…]`, tudo inteiro em milésimos. */
export type QuadroTransmitido = number[];

export interface LoteDeDados {
  v: 1;
  id: string;
  campaignId: string;
  mesa: MesaTransmitida;
  quadros: QuadroTransmitido[];
  /** Faces lidas quando os dados pararam — só no último lote. */
  fim?: number[];
}

/** Pose de um dado: posição e quaternion. */
export type Pose = [x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number];

/** Intervalo entre amostras: curto o bastante para o giro não se perder entre duas. */
export const AMOSTRA_MS = 33;
/** Intervalo entre lotes. */
export const LOTE_MS = 200;
/** Quanto a reprodução espera antes de começar, para absorver o vaivém da rede. */
export const FOLGA_MS = 350;
/** Sem notícia por este tempo, a transmissão é dada por interrompida. */
export const SILENCIO_MS = 4000;
/** Uma rolagem que esperou mais que isto pela vez já é passado. */
export const VALIDADE_MS = 20000;
const MAX_DADOS = 200;
const MAX_QUADROS_POR_LOTE = 60;
const MAX_QUADROS = 600;
const CAMPOS = 7;
const FACES = new Set([4, 6, 8, 10, 12, 20, 100]);
const COR = /^#[0-9a-fA-F]{6}$/;
const ESTILOS = new Set(["atual", "resina", "vidro", "metal"]);
const UUID = /^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$/;

export function codificarQuadro(ms: number, poses: Pose[]): QuadroTransmitido {
  return [Math.round(ms), ...poses.flatMap((p) => p.map((n) => Math.round(n * 1000)))];
}

const finito = (n: unknown, max: number): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= max;

/** O payload vem da rede e vira desenho na tela de todo mundo: nada entra sem passar por aqui. */
export function validarLote(bruto: unknown, campaignId: string): LoteDeDados | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const p = bruto as Record<string, unknown>;
  if (p.v !== 1 || p.campaignId !== campaignId || typeof p.id !== "string" || !UUID.test(p.id)) return null;

  const m = p.mesa as Record<string, unknown> | null;
  if (typeof m !== "object" || m === null || !Array.isArray(m.dados)) return null;
  if (m.dados.length === 0 || m.dados.length > MAX_DADOS) return null;
  if (typeof m.accent !== "string" || !COR.test(m.accent)) return null;
  if (typeof m.estilo !== "string" || !ESTILOS.has(m.estilo)) return null;
  if (!finito(m.meiaX, 500) || !finito(m.meiaZ, 500) || m.meiaX <= 0 || m.meiaZ <= 0) return null;
  const dados: DadoTransmitido[] = [];
  for (const d of m.dados as Record<string, unknown>[]) {
    if (typeof d !== "object" || d === null || !FACES.has(d.sides as number)) return null;
    if (d.accent !== undefined && (typeof d.accent !== "string" || !COR.test(d.accent))) return null;
    if (d.corpo !== undefined && d.corpo !== "brasa") return null;
    dados.push({
      sides: d.sides as number,
      ...(d.accent ? { accent: d.accent as string } : {}),
      ...(d.corpo ? { corpo: "brasa" as const } : {}),
    });
  }

  if (!Array.isArray(p.quadros) || p.quadros.length > MAX_QUADROS_POR_LOTE) return null;
  for (const q of p.quadros) {
    if (!Array.isArray(q) || q.length !== 1 + dados.length * CAMPOS || !q.every((n) => finito(n, 1e6))) return null;
  }
  if (p.fim !== undefined && (!Array.isArray(p.fim) || p.fim.length !== dados.length || !p.fim.every((n) => finito(n, 100)))) return null;

  return {
    v: 1, id: p.id, campaignId,
    mesa: { dados, accent: m.accent, estilo: m.estilo, meiaX: m.meiaX, meiaZ: m.meiaZ, ...(m.escolha === true ? { escolha: true as const } : {}), ...(typeof m.mao === "string" && UUID.test(m.mao) ? { mao: m.mao } : {}) },
    quadros: p.quadros as QuadroTransmitido[],
    ...(p.fim ? { fim: p.fim as number[] } : {}),
  };
}

/** Do lado de quem rola: junta amostras e solta um lote de tempos em tempos. */
export function criarGravador(
  campaignId: string, id: string, mesa: MesaTransmitida, publicar: (l: LoteDeDados) => void,
) {
  let quadros: QuadroTransmitido[] = [];
  let ultimaAmostra = -Infinity;
  let ultimoLote: number | null = null;
  const soltar = (fim?: number[]) => {
    publicar({ v: 1, id, campaignId, mesa, quadros, ...(fim ? { fim } : {}) });
    quadros = [];
  };
  return {
    /** `poses` é função: entre uma amostra e outra ninguém precisa montá-las. */
    quadro(ms: number, poses: () => Pose[]) {
      if (ms - ultimaAmostra < AMOSTRA_MS - 1) return;
      ultimaAmostra = ms;
      quadros.push(codificarQuadro(ms, poses()));
      ultimoLote ??= ms;
      if (ms - ultimoLote >= LOTE_MS || quadros.length >= MAX_QUADROS_POR_LOTE - 1) { ultimoLote = ms; soltar(); }
    },
    parou(ms: number, poses: Pose[], faces: number[]) {
      quadros.push(codificarQuadro(ms, poses));
      soltar(faces);
    },
  };
}

/** Uma rolagem guardada vai de uma vez: poucos lotes cheios, para não afogar o canal. */
export function juntarLotes(lotes: LoteDeDados[]): LoteDeDados[] {
  if (!lotes.length) return [];
  const quadros = lotes.flatMap((l) => l.quadros), fim = lotes.find((l) => l.fim)?.fim, { v, id, campaignId, mesa } = lotes[0];
  const partes = Array.from({ length: Math.max(1, Math.ceil(quadros.length / MAX_QUADROS_POR_LOTE)) }, (_, i) => quadros.slice(i * MAX_QUADROS_POR_LOTE, (i + 1) * MAX_QUADROS_POR_LOTE));
  return partes.map((q, i) => ({ v, id, campaignId, mesa, quadros: q, ...(fim && i === partes.length - 1 ? { fim } : {}) }));
}

/** Do lado de quem assiste: guarda o que chegou e diz onde cada dado está. */
export class Reproducao {
  readonly id: string;
  readonly mesa: MesaTransmitida;
  readonly chegouEm: number;
  private quadros: QuadroTransmitido[] = [];
  private faces: number[] | null = null;
  private ultimaNoticia: number;

  constructor(lote: LoteDeDados, agora: number) {
    this.id = lote.id;
    this.mesa = lote.mesa;
    this.chegouEm = agora;
    this.ultimaNoticia = agora;
    this.receber(lote, agora);
  }

  receber(lote: LoteDeDados, agora: number) {
    if (lote.mesa.dados.length !== this.mesa.dados.length) return;
    this.ultimaNoticia = agora;
    if (lote.fim) this.faces = lote.fim;
    if (this.quadros.length >= MAX_QUADROS && !lote.fim) return;
    // Lotes podem chegar fora de ordem.
    this.quadros = [...this.quadros, ...lote.quadros].sort((a, b) => a[0] - b[0]);
  }

  /** Fim da gravação recebida até aqui, em ms. */
  get duracao(): number { return this.quadros.at(-1)?.[0] ?? 0; }
  get inicio(): number { return this.quadros[0]?.[0] ?? 0; }

  podeComecar(): boolean {
    return this.quadros.length > 0 && (!!this.faces || this.duracao - this.inicio >= FOLGA_MS);
  }

  /** Faces a destacar, quando a reprodução chegou ao fim; `null` enquanto houver o que mostrar. */
  facesSeAcabou(ms: number, agora: number): number[] | null {
    if (ms < this.duracao) return null;
    if (this.faces) return this.faces;
    // Quem rolou fechou a aba no meio: os dados param onde estavam, sem face destacada.
    return agora - this.ultimaNoticia > SILENCIO_MS ? [] : null;
  }

  /** Pose de cada dado em `ms`, interpolada entre as duas amostras vizinhas. */
  poses(ms: number): Pose[] {
    const qs = this.quadros;
    if (!qs.length) return [];
    let i = 0;
    while (i < qs.length - 1 && qs[i + 1][0] <= ms) i++;
    const a = qs[i];
    const b = qs[Math.min(i + 1, qs.length - 1)];
    const t = b[0] > a[0] ? Math.max(0, Math.min(1, (ms - a[0]) / (b[0] - a[0]))) : 0;
    return this.mesa.dados.map((_, d) => interpolar(a, b, 1 + d * CAMPOS, t));
  }
}

function interpolar(a: number[], b: number[], o: number, t: number): Pose {
  const mix = (k: number) => (a[o + k] + (b[o + k] - a[o + k]) * t) / 1000;
  // Slerp pelo caminho curto: entre duas amostras o dado gira bastante.
  let dot = 0;
  for (let k = 3; k < 7; k++) dot += (a[o + k] * b[o + k]) / 1e6;
  const sinal = dot < 0 ? -1 : 1;
  const teta = Math.acos(Math.min(1, Math.abs(dot)));
  const sen = Math.sin(teta);
  const pa = sen < 1e-3 ? 1 - t : Math.sin((1 - t) * teta) / sen;
  const pb = (sen < 1e-3 ? t : Math.sin(t * teta) / sen) * sinal;
  const q = [3, 4, 5, 6].map((k) => a[o + k] * pa + b[o + k] * pb);
  const n = Math.hypot(...q) || 1;
  return [mix(0), mix(1), mix(2), q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/**
 * Ponte entre o canal (assinado uma vez, no `VttClient`) e o overlay dos
 * dados. Objeto mutável de propósito: trocar o canal não pode recriar a
 * arena no meio de uma rolagem.
 */
export interface CanalDeDados {
  campaignId: string;
  publicar: (l: LoteDeDados | AvisoDaMao) => void;
  receber: (bruto: unknown) => void;
}
