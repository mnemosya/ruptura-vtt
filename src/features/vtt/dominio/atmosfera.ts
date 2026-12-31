/**
 * O ar desta cena: chuva, tempestade arcana, nevoeiro iridescente, fumaça,
 * névoa e luz. Cada um liga e desliga sozinho, e todos podem estar juntos. Nada aqui
 * depende da condição do tempo da campanha (`tempoCampanha`).
 *
 * Das áreas, o que cada uma é além da forma: fumaça ou névoa, e rodadas.
 *
 * Mora na chave `atmosfera` de `vtt_scenes.camadas`, que todos na mesa leem.
 */

import type { PontoAxial } from "./escalaMapa";
import { LUZ_PADRAO, type LuzDaCena, luzDeJson } from "./luz";

export interface ClimaDaCena {
  chuva: boolean;
  /** 0 a 3: Leve, Moderada, Forte, Tempestade. */
  nivelDaChuva: number;
  pocas: boolean;
  /** 0 a 3: Raras, Poucas, Várias, Muitas. */
  quantasPocas: number;
  tempestade: boolean;
  /** 0 a 4: Baixa a Colapso ambiental. */
  nivelArcano: number;
  /** Para onde a tempestade leva os cristais. 0 a 4: Calmo a Violento. */
  vento: number;
  claroes: boolean;
  nevoeiro: boolean;
  /** 0 a 2: Leve, Moderada, Densa. */
  densidade: number;
  /** Um ponto dentro de cada sala coberta. */
  cobertas: PontoAxial[];
}
export const TIPOS_EFEITO = ["fumaca", "nevoa"] as const;
export type TipoEfeito = (typeof TIPOS_EFEITO)[number];
/** O que preenche uma área. */
export interface EfeitoDeArea {
  tipo: TipoEfeito;
  /** Quantas faltavam na rodada `desde`; `null` sem prazo. */
  rodadas: number | null;
  /** Rodada do combate em que a conta começou; `null` fora de combate. */
  desde: number | null;
}
/** Névoa espessa na cena inteira, menos onde está coberto. */
export interface NevoaDaCena { visivel: boolean; rodadas: number | null; desde: number | null }
export interface Atmosfera {
  clima: ClimaDaCena;
  /** Por id da área. */
  efeitos: Record<string, EfeitoDeArea>;
  nevoaDaCena: NevoaDaCena | null;
  /** Tokens que enxergam na fumaça e na névoa. */
  veFumaca: string[];
  /** Objetos que tapam a vista. */
  opacos: string[];
  /** O inimigo que sai de vista deixa uma marca (`ultimaPosicao.ts`). */
  ultimaPosicao: boolean;
  /** Salas, focos e energia (`luz.ts`). */
  luz: LuzDaCena;
}

export const CLIMA_PADRAO: ClimaDaCena = {
  chuva: false, nivelDaChuva: 2, pocas: true, quantasPocas: 2, tempestade: false, nivelArcano: 2, vento: 0, claroes: true,
  nevoeiro: false, densidade: 1, cobertas: [],
};
export const ATMOSFERA_PADRAO: Atmosfera = { clima: CLIMA_PADRAO, efeitos: {}, nevoaDaCena: null, veFumaca: [], opacos: [], ultimaPosicao: false, luz: LUZ_PADRAO };
export const MAX_COBERTAS = 200;
const MAX_IDS = 500;
export const MAX_RODADAS = 99;
/** Granada de fumaça: 1 minuto ou 6 rodadas (livro 1.5, Arsenal). */
export const RODADAS_DA_FUMACA = 6;

const eObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const grau = (v: unknown, maximo: number, padrao: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= maximo ? v as number : padrao;
const chave = (v: unknown, padrao: boolean) => typeof v === "boolean" ? v : padrao;
const ponto = (v: unknown): PontoAxial | null =>
  eObjeto(v) && Number.isFinite(v.q) && Number.isFinite(v.r) && Math.abs(v.q as number) <= 10000 && Math.abs(v.r as number) <= 10000
    ? { q: v.q as number, r: v.r as number } : null;

const ids = (v: unknown): string[] => Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].slice(0, MAX_IDS) : [];
const prazo = (v: Record<string, unknown>) => {
  const rodadas = grau(v.rodadas, MAX_RODADAS, -1);
  return rodadas < 0 ? { rodadas: null, desde: null } : { rodadas, desde: Number.isInteger(v.desde) && (v.desde as number) > 0 ? v.desde as number : null };
};
function efeitosDeJson(v: unknown): Record<string, EfeitoDeArea> {
  const out: Record<string, EfeitoDeArea> = {};
  if (eObjeto(v)) for (const [id, e] of Object.entries(v).slice(0, MAX_IDS)) {
    if (eObjeto(e) && (TIPOS_EFEITO as readonly unknown[]).includes(e.tipo)) out[id] = { tipo: e.tipo as TipoEfeito, ...prazo(e) };
  }
  return out;
}

/** Dado externo (banco e Realtime): o que faltar ou vier torto vira o padrão. */
export function atmosferaDeJson(camadas: unknown): Atmosfera {
  const v = eObjeto(camadas) ? camadas.atmosfera : null, a = eObjeto(v) ? v : {}, c = eObjeto(a.clima) ? a.clima : {}, p = CLIMA_PADRAO;
  return {
    clima: {
      chuva: chave(c.chuva, p.chuva), nivelDaChuva: grau(c.nivelDaChuva, 3, p.nivelDaChuva), pocas: chave(c.pocas, p.pocas), quantasPocas: grau(c.quantasPocas, 3, p.quantasPocas),
      tempestade: chave(c.tempestade, p.tempestade), nivelArcano: grau(c.nivelArcano, 4, p.nivelArcano), vento: grau(c.vento, 4, p.vento), claroes: chave(c.claroes, p.claroes),
      nevoeiro: chave(c.nevoeiro, p.nevoeiro), densidade: grau(c.densidade, 2, p.densidade),
      cobertas: (Array.isArray(c.cobertas) ? c.cobertas : []).slice(0, MAX_COBERTAS).map(ponto).filter((x): x is PontoAxial => !!x),
    },
    efeitos: efeitosDeJson(a.efeitos),
    nevoaDaCena: eObjeto(a.nevoaDaCena) ? { visivel: chave(a.nevoaDaCena.visivel, true), ...prazo(a.nevoaDaCena) } : null,
    veFumaca: ids(a.veFumaca),
    opacos: ids(a.opacos),
    ultimaPosicao: chave(a.ultimaPosicao, false),
    luz: luzDeJson(a.luz),
  };
}

/** O que o mapa desenha agora. `null` em cada efeito desligado. */
export interface ClimaNoMapa {
  /** 0 a 3. */
  chuva: number | null;
  /** Quantidade de poças. */
  pocas: number | null;
  /** 0 a 4. */
  tempestade: number | null;
  /** 0 a 2. */
  nevoeiro: number | null;
  claroes: boolean;
  vento: number;
}
export function climaNoMapa(c: ClimaDaCena): ClimaNoMapa | null {
  if (!c.chuva && !c.tempestade && !c.nevoeiro) return null;
  return {
    chuva: c.chuva ? c.nivelDaChuva : null, pocas: c.chuva && c.pocas ? c.quantasPocas : null,
    tempestade: c.tempestade ? c.nivelArcano : null, nevoeiro: c.nevoeiro ? c.densidade : null, claroes: c.claroes, vento: c.vento,
  };
}

/** Alcance da vista no nevoeiro iridescente, em metros (livro 1.5, Perigos e Ambientes). */
export const ALCANCE_NO_NEVOEIRO = [20, 10, 3] as const;
/** Penalidade em ataque à distância no nevoeiro iridescente. */
export const PENALIDADE_NO_NEVOEIRO = [0, 1, 2] as const;
/** Alcance da vista na névoa espessa, em metros. */
export const ALCANCE_NA_NEVOA = 3;
export const alcanceDoEfeito = (tipo: TipoEfeito): number | null => tipo === "fumaca" ? null : ALCANCE_NA_NEVOA;
/** Penalidade em ataque à distância. */
export const penalidadeDoEfeito = (tipo: TipoEfeito): number => tipo === "fumaca" ? 0 : 2;

export const EFEITO_NOVO: Record<TipoEfeito, EfeitoDeArea> = {
  fumaca: { tipo: "fumaca", rodadas: RODADAS_DA_FUMACA, desde: null },
  nevoa: { tipo: "nevoa", rodadas: null, desde: null },
};

/**
 * Rodadas que faltam. Só conta a partir da rodada em que o prazo começou, então
 * voltar a rodada devolve o tempo. Fora de combate, nada passa.
 */
export function rodadasQueFaltam(e: Pick<EfeitoDeArea, "rodadas" | "desde">, rodada: number | null): number | null {
  if (e.rodadas === null || rodada === null) return e.rodadas;
  return Math.max(0, Math.min(e.rodadas, e.rodadas - (rodada - (e.desde ?? 1))));
}
/** O prazo contado a partir de agora. */
export const prazoAgora = (rodadas: number | null, rodada: number | null) => ({ rodadas, desde: rodadas === null ? null : rodada });
