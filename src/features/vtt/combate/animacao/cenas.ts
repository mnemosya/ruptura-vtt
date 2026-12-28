/**
 * Os números de cada arma, copiados das pranchetas ATP-ArmasDeFogo,
 * ATN-CorpoACorpo e ATF-Armas. Tempo em segundos; o resto em raios de token
 * médio, salvo quando dito. Quem usa são o motor e o traço.
 */

/** Um tiro, uma rajada ou uma carga de chumbo. */
export interface Fogo {
  /** Do cano ao alvo, seja qual for a distância. */ voo: number;
  /** Entre um disparo e o próximo. */ passo: number;
  coice: number;
  /** Tamanho do clarão no cano. */ boca: number;
  /** O risco: quantos metros tem e a largura. */ risco: number; largura: number;
  /** Quanto o alvo é empurrado. */ forca: number;
  /** A bala sai do outro lado. */ fura: boolean;
  /** Quando a arma cospe o estojo; `null` se ele fica nela. */ estojo: number | null;
  /** Raio da fumaça no cano. */ fumo: number;
  /** Grãos por disparo e quanto eles abrem. */ chumbo: number; abre: number;
  /** Os números já são os de um disparo no meio da Rajada. */ rajada: boolean;
  /** A linha vermelha antes do disparo e o ar que abre no caminho. */ mira: boolean;
  /** O instante mostrado a quem pediu menos movimento. */ quieto: number;
}
const TIRO: Fogo = { voo: 0.05, passo: 0.09, coice: 0.3, boca: 1, risco: 1.2, largura: 1, forca: 1, fura: false, estojo: null, fumo: 0, chumbo: 1, abre: 1, rajada: false, mira: false, quieto: 0.06 };
export const FOGO = {
  bolso: { ...TIRO, coice: 0.16, boca: 0.7, largura: 0.7, forca: 0.6, estojo: 0.02 },
  revolver: { ...TIRO, coice: 0.5, boca: 1.4, fumo: 1, fura: true, quieto: 0.08 },
  pesada: { ...TIRO, coice: 0.42, boca: 1.2, largura: 1.2, forca: 1.2, fura: true, estojo: 0.02 },
  submetralhadora: { ...TIRO, rajada: true, passo: 0.07, coice: 0.12, boca: 0.8, forca: 0.6, estojo: 0.02, quieto: 0.17 },
  carabina: { ...TIRO, voo: 0.035, risco: 2.2, fura: true, estojo: 0.02, quieto: 0.03 },
  escopeta: { ...TIRO, chumbo: 7, abre: 1.7, coice: 0.7, boca: 1.8, forca: 1.7, fumo: 1.1, risco: 0.8 },
  espingarda: { ...TIRO, chumbo: 6, coice: 0.6, boca: 1.6, forca: 1.5, fumo: 0.8, risco: 0.9, estojo: 0.4 },
  assalto: { ...TIRO, coice: 0.36, boca: 1.3, largura: 1.4, risco: 1.8, forca: 1.2, fura: true, estojo: 0.02, quieto: 0.05 },
  precisao: { ...TIRO, voo: 0.02, coice: 0.8, boca: 1.7, largura: 1.8, risco: 9, forca: 1.8, fura: true, estojo: 0.4, mira: true, quieto: 0.04 },
  metralhadora: { ...TIRO, rajada: true, passo: 0.075, coice: 0.16, boca: 1.2, largura: 1.3, forca: 0.8, estojo: 0.02, quieto: 0.25 },
} satisfies Record<string, Fogo>;

/** Feixe, flecha, arma que sai da mão ou magia que ataca. */
export interface NoCaminho {
  /** Até chegar: um tempo fixo mais o que a velocidade (m/s) pede. */ voo: number; velocidade: number;
  coice: number;
  /** O braço vai antes de a arma sair da mão. */ arremesso: boolean;
  /** Quanto fica cravada, contando do disparo. */ crava: number;
  /** O instante mostrado a quem pediu menos movimento, contando do impacto. */ quieto: number;
  /** Magia: quanto quem conjura leva antes de soltar. */ prepara?: number;
  /** Entre um disparo e o próximo. */ passo?: number;
  /** Até quando ainda se vê algo dela em quem foi pego, contando do disparo. */ sobra?: number;
  /** O mesmo, quando ninguém foi pego: o que fica no chão do caminho. */ rastro?: number;
  /** O alvo não recua nem cora: o desenho da magia já o marca. */ parado?: true;
  /** Quanto o alvo é empurrado. */ forca?: number;
  /** Depois do impacto, por quanto tempo ainda se vê algo em quem foi pego (s). */ resta?: number;
}
export const NO_CAMINHO = {
  feixe: { voo: 0.02, velocidade: Infinity, coice: 0.24, arremesso: false, crava: 0, quieto: 0.05 },
  descarga: { voo: 0.02, velocidade: Infinity, coice: 0.24, arremesso: false, crava: 0, quieto: 0.05 },
  flecha: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 0, quieto: 0.09 },
  faca: { voo: 0.02, velocidade: 24, coice: 0, arremesso: true, crava: 0, quieto: 0.114 },
  machadinha: { voo: 0.22, velocidade: Infinity, coice: 0, arremesso: true, crava: 2.9, quieto: -0.1 },
  // ATG-Frio e ATJ-Energia.
  ofuscador: { voo: 0.03, velocidade: Infinity, coice: 0.1, arremesso: false, crava: 0, quieto: 0.03, sobra: 0.3, resta: 0.56, forca: 0.5 },
  jato: { voo: 0.02, velocidade: 30, coice: 0.24, arremesso: false, crava: 0, quieto: 0.18, sobra: 2, rastro: 2, resta: 1.2 },
  onda: { voo: 0.02, velocidade: 70, coice: 0.24, arremesso: false, crava: 0, quieto: 0.05, forca: 1.52 },
  plasma: { voo: 0.02, velocidade: 26, coice: 0.24, arremesso: false, crava: 0, quieto: 0.1, resta: 0.5, forca: 1.52 },
  incinerador: { voo: 0.1, velocidade: Infinity, coice: 0.3, arremesso: false, crava: 0, quieto: 0.2, forca: 0.8 },
  // ATK-Flechas.
  arpao: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 0, quieto: 0.4, forca: 0.7 },
  fixacao: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 0.35, quieto: 0.3, forca: 0.5 },
  flecha_eletrica: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 2.9, quieto: 0.1, forca: 0.7 },
  flecha_explosiva: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 0.3, quieto: 0.1, resta: 1.1, forca: 1.3 },
  flamejante: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 2.9, quieto: 0.15, forca: 0.7 },
  toxica: { voo: 0.02, velocidade: 60, coice: 0.16, arremesso: false, crava: 2.9, quieto: 0.8, forca: 0.7 },
  // Rajada Elemental (MG1A) e Esferas de Impacto (ESA-Distorcao).
  ignea: { voo: 0.16, velocidade: Infinity, coice: 0, arremesso: false, crava: 0, quieto: 0.04, prepara: 0.6, sobra: 4.5, parado: true },
  gelida: { voo: 0.14, velocidade: Infinity, coice: 0, arremesso: false, crava: 0, quieto: 1.36, prepara: 0.6, sobra: 3.85, rastro: 3.1, parado: true },
  eletrica: { voo: 0.02, velocidade: Infinity, coice: 0, arremesso: false, crava: 0, quieto: 0.01, prepara: 0.6, sobra: 1.12, parado: true },
  esfera: { voo: 0.17, velocidade: 24, coice: 0, arremesso: false, crava: 0, quieto: 0.05, prepara: 0.1, passo: 0.1, sobra: 3, parado: true },
} satisfies Record<string, NoCaminho>;

/** Um golpe com a arma na mão. */
export interface NaMao {
  /** Quando começa a armar o golpe e quando ele chega. */ inicio: number; chega: number;
  /** Quem ataca pega impulso: quanto recua, desde quando e em quanto tempo. */ impulso: readonly [recua: number, desde: number, em: number];
  /** E avança: quanto, em quanto tempo, até quando fica e em quanto volta. */ avanco: readonly [vai: number, em: number, ate: number, volta: number];
  /** Onde a mão segura a arma, do centro de quem ataca. */ punho: number;
  /** Quanto o alvo é empurrado. */ forca: number;
  /** Até onde a arma entra, do centro do alvo: 1 é o contorno. */ fundo: number;
  /** Quanto a arma passa do ponto que a guia. */ ponta: number;
  /** Até quando ainda se vê algo do golpe em cheio. */ sobra: number;
  /** O instante mostrado a quem pediu menos movimento. */ quieto: number;
}
/** Por quanto tempo a motosserra fica encostada. */
export const MORDE = 0.7;
export const NA_MAO = {
  soco: { inicio: -0.2, chega: 0.045, impulso: [0.22, 0.2, 0.16], avanco: [0.6, 0.05, 0.13, 0.22], punho: 0.75, forca: 0.8, fundo: 1, ponta: 0, sobra: 0, quieto: 0.1 },
  estocada: { inicio: -0.2, chega: 0.05, impulso: [0.22, 0.2, 0.16], avanco: [0.55, 0.05, 0.13, 0.22], punho: 1.2, forca: 0.7, fundo: 0.6, ponta: 0.51, sobra: 0, quieto: 0.1 },
  haste: { inicio: -0.3, chega: 0.06, impulso: [0.22, 0.2, 0.16], avanco: [0.5, 0.05, 0.13, 0.22], punho: 0.6, forca: 0.8, fundo: 1.2, ponta: 0.38, sobra: 0.75, quieto: 0.1 },
  marreta: { inicio: -0.32, chega: 0.08, impulso: [0.3, 0.3, 0.26], avanco: [0.5, 0.06, 0.24, 0.26], punho: 1, forca: 1.3, fundo: 0.45, ponta: 0.275, sobra: 2.08, quieto: 0.14 },
  nunchaku: { inicio: -0.44, chega: 0.05, impulso: [0.22, 0.2, 0.16], avanco: [0.45, 0.05, 0.13, 0.22], punho: 0.8, forca: 0.8, fundo: 1, ponta: 0, sobra: 0, quieto: -0.12 },
  motosserra: { inicio: -0.3, chega: 0.05, impulso: [0.2, 0.25, 0.2], avanco: [0.35, 0.08, 0.05 + MORDE, 0.25], punho: 0.7, forca: 0.9, fundo: 0.8, ponta: 1.35, sobra: 0, quieto: 0.4 },
} satisfies Record<string, NaMao>;

/** `corte` é o arco que o golpe comum já fazia. */
export type CenaDeArma = keyof typeof FOGO | keyof typeof NO_CAMINHO | keyof typeof NA_MAO | "corte";
export const fogoDe = (a: CenaDeArma | null | undefined): Fogo | null => (a && a in FOGO ? FOGO[a as keyof typeof FOGO] : null);
export const noCaminhoDe = (a: CenaDeArma | null | undefined): NoCaminho | null => (a && a in NO_CAMINHO ? NO_CAMINHO[a as keyof typeof NO_CAMINHO] : null);
export const naMaoDe = (a: CenaDeArma | null | undefined): NaMao | null => (a && a in NA_MAO ? NA_MAO[a as keyof typeof NA_MAO] : null);

/** O que quem apara segura no caminho do golpe. */
export type PecaNaMao = "faca" | "facao" | "espada" | "rapieira" | "taco" | "tonfa" | "manopla" | "haste" | "machado" | "martelo" | "nunchaku";
