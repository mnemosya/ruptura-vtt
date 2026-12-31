/**
 * O Arsenal que age no mapa: explosivos, cones, flechas especiais e o que as
 * armas de energia deixam no chão. Cada um é descrito do mesmo jeito que uma
 * magia, para usar a mesma mira, o mesmo teste por criatura e o mesmo
 * Desfazer. Números do capítulo Arsenal. Puro.
 */

import type { PontoAxial } from "../dominio/escalaMapa";
import type { MagiaDoCombate } from "./magias";

export const VERTENTE_DO_ARSENAL = "arsenal";
export const MINA = "explosivos_mina_de_proximidade", CARGA_REMOTA = "explosivos_carga_explosiva_remota", FUMACA = "explosivos_granada_de_fumaca", PEM = "explosivos_granada_pem";
/** A explosão do que estava instalado. Não se usa direto: sai da mina ou da carga. */
export const EXPLODE: Readonly<Record<string, string>> = { [MINA]: "explosao_mina", [CARGA_REMOTA]: "explosao_carga" };
export const CLARAO = "arma_clarao_difuso", ONDA = "arma_onda_ampla", ARPAO_NO_PONTO = "flecha_arpao_no_ponto";
/** O que o tiro deixa ou pede depois de resolvido. */
export const CAMPO_CONGELADO = "arma_campo_congelado", MAR_DE_FOGO = "arma_mar_de_fogo", EXPANSAO = "arma_expansao_termica";
export const FLECHA_EXPLOSIVA = "flecha_explosiva", FLECHA_TOXICA = "flecha_toxica", ARPAO = "flecha_arpao", FIXACAO = "flecha_fixacao", ANCORAR = "arpao_ancorar", PUXAR = "arpao_puxar";
/** O que as habilidades de arma deixam em alguém. */
export const SINTONIA = "arma_sintonia", CADENCIA = "arma_cadencia", FIO = "arma_fio_flamejante", COLHEITA = "arma_colheita", IMPULSO = "arma_impulso", RASTREADORA = "arma_rastreadora", FERIDA = "arma_ferida", AUTONOMIA = "arma_autonomia", FANTASMA = "arma_fantasma", NEUROCHOQUE = "arma_neurochoque", SECRECAO = "arma_secrecao", CONDUCAO = "arma_conducao", SORVER = "arma_sorver", UPPERCUT = "arma_uppercut", CHAMADA = "arma_chamada";
export const METROS_DO_FILAMENTO = 20;
/** De quão longe a carga remota atende ao detonador. */
export const METROS_DO_DETONADOR = 100;
export const PA_DE_DETONAR = 1;

type Entrada = Omit<MagiaDoCombate, "slug" | "vertente">;
const MINUTO = { rodadas: 6 }, CD = 11;
const granada = (nome: string, raio: number, mais: Partial<Entrada>): Entrada => ({ nome, pa: 2, mana: 0, alcance: 10, uso: "mapa", onde: "area", raio, todos: true, arremesso: true, cd: CD, arsenal: "Arremessar", ...mais });
const instalado = (nome: string, dura: string, resumo: string): Entrada => ({
  nome, pa: 2, mana: 0, alcance: 1, uso: "mapa", onde: "ponto", raio: 2, arsenal: "Instalar", dura: { texto: dura }, rotulo: "Quem vê", resumo, efeito: resumo,
  escolhas: [{ nome: "À vista", texto: "Aparece no mapa de todos" }, { nome: "Escondida", texto: "Só quem instalou e o narrador" }],
});
const explosao = (nome: string, contundente: string): Entrada => ({ nome, pa: 0, mana: 0, alcance: 1, uso: "mapa", onde: "nada", raio: 2, todos: true, cd: CD, arsenal: "Detonar", teste: "Esquivar", golpe: { dado: contundente, tipo: "contundente", mais: { dado: "1d6", tipo: "ígneo" }, sucesso: "metade" } });
/** Um cone que sai de quem atira, no lugar do disparo. */
const cone = (nome: string, mais: Partial<Entrada>): Entrada => ({ nome, pa: 2, mana: 0, alcance: 4, uso: "mapa", onde: "area", cone: 4, deMim: true, todos: true, menosEu: true, pontaria: true, arsenal: "Atacar", teste: "Esquivar", bloqueia: true, ...mais });
const doTiro = (nome: string, mais: Partial<Entrada>): Entrada => ({ nome, pa: 0, mana: 0, alcance: 1, uso: "alvo", arsenal: "Atacar", ...mais });

const EXPLOSIVOS: Record<string, Entrada> = {
  explosivos_granada_explosiva: granada("Granada Explosiva", 2, { teste: "Esquivar", golpe: { dado: "1d10", tipo: "contundente", mais: { dado: "1d6", tipo: "ígneo" }, sucesso: "metade" }, resumo: "1d10 contundente e 1d6 ígneo em 2 m" }),
  explosivos_granada_criogenica: granada("Granada Criogênica", 3, { teste: "Vigor", golpe: { dado: "1d8", tipo: "gélido", sucesso: "metade" }, condicao: { slug: "lento", prazo: true }, resumo: "1d8 gélido e Lento em 3 m" }),
  explosivos_granada_de_acido: granada("Granada de Ácido", 3, { teste: "Esquivar", golpe: { dado: "1d10", tipo: "ácido", sucesso: "metade" }, resumo: "1d10 ácido em 3 m" }),
  explosivos_granada_de_choque: granada("Granada de Choque", 3, { teste: "Vigor", perdePa: 2, grave: { slug: "atordoado", prazo: true }, resumo: "Tira 2 PA em 3 m" }),
  [FUMACA]: granada("Granada de Fumaça", 5, { espalha: true, dura: MINUTO, efeito: "A fumaça bloqueia a visão", resumo: "Bloqueia a visão em 5 m por 1 minuto" }),
  explosivos_granada_de_luz: granada("Granada de Luz", 2, { teste: "Esquivar", condicao: { slug: "ofuscado", prazo: true }, grave: { slug: "cego", prazo: true }, resumo: "Ofuscado ou Cego em 2 m" }),
  explosivos_granada_irritante: granada("Granada Irritante", 2, { teste: "Vigor", condicao: { slug: "ofuscado", prazo: true }, perdePa: 1, resumo: "Ofuscado e perde 1 PA em 2 m" }),
  [PEM]: granada("Granada PEM", 3, { dura: MINUTO, efeito: "Os eletrônicos na área ficam inativos", conte: "Drones e robôs na área ficam Atordoados até o fim do próximo turno deles", resumo: "Eletrônicos inativos em 3 m por 1 minuto" }),
  [CARGA_REMOTA]: instalado("Carga Explosiva Remota", "Até detonar", "2d6 contundente e 1d6 ígneo em 2 m"),
  [MINA]: instalado("Mina de Proximidade", "Até explodir", "Explode quando alguém entra a até 2 m"),
};
export const NO_ARSENAL: Readonly<Record<string, Entrada>> = {
  ...EXPLOSIVOS,
  explosao_mina: explosao("Mina de Proximidade", "1d6"), explosao_carga: explosao("Carga Explosiva Remota", "2d6"),
  [CLARAO]: cone("Clarão Difuso", { condicao: { slug: "ofuscado", prazo: true }, resumo: "Cone de 4 m: Ofuscado, sem dano" }),
  [ONDA]: cone("Onda Ampla", { golpe: { dado: "1d6", tipo: "contundente", sucesso: "nada" }, empurra: 3, resumo: "Cone de 4 m: 1d6 contundente e empurra 3 m" }),
  [ARPAO_NO_PONTO]: { nome: "Arpão num ponto", pa: 2, mana: 0, alcance: METROS_DO_FILAMENTO, uso: "mapa", onde: "ponto", arsenal: "Atirar", dura: { texto: "Até soltar" }, efeito: "O filamento prende no ponto", resumo: "Prende o filamento numa superfície" },
  [CAMPO_CONGELADO]: { nome: "Campo Congelado", pa: 0, mana: 0, alcance: 4, uso: "mapa", onde: "area", cone: 4, arsenal: "Atirar", cd: 10, pisar: ["Reflexos"], aoAndar: 2, condicao: { slug: "caido" }, efeito: "Terreno difícil. Quem anda 2 m nele testa Reflexos" },
  [MAR_DE_FOGO]: { nome: "Mar de Fogo", pa: 0, mana: 0, alcance: 1, uso: "mapa", onde: "area", raio: 1, arsenal: "Atirar", arde: true, golpe: { dado: "1d6", tipo: "ígneo", sucesso: "nada" }, efeito: "Quem entra ou termina o turno aqui sofre 1d6 ígneo" },
  [EXPANSAO]: doTiro("Expansão Térmica", { raio: 2, teste: "Esquivar", golpe: { dado: "1d6", tipo: "ígneo", sucesso: "nada" } }),
  [FLECHA_EXPLOSIVA]: doTiro("Flecha Explosiva", { raio: 1, teste: "Esquivar", golpe: { dado: "2d6", tipo: "ígneo", sucesso: "nada" } }),
  [FLECHA_TOXICA]: doTiro("Flecha Tóxica", { teste: "Vigor", cd: 10, condicao: { slug: "envenenado" } }),
  [ARPAO]: doTiro("Flecha Arpão", { dura: { texto: "Até soltar" }, efeito: "Preso pelo filamento" }),
  [FIXACAO]: doTiro("Flecha de Fixação", { dura: { texto: "Até Escapar, CD 10" }, cd: 10, efeito: "Preso à parede" }),
  [ANCORAR]: doTiro("Ancorar-se", { arsenal: "Ancorar", alcance: METROS_DO_FILAMENTO, uso: "mapa", onde: "nada", efeito: "Avança pelo filamento", metros: 3 }),
  [SINTONIA]: doTiro("Sintonia", { efeito: "Sintonizada" }),
  [CADENCIA]: doTiro("Cadência Ressonante", { efeito: "O próximo Atacar custa 1 PA a menos" }),
  [FIO]: doTiro("Fio Flamejante", { efeito: "+1d4 ígneo e Queimadura" }),
  [COLHEITA]: doTiro("Vitalidade", {}),
  [IMPULSO]: doTiro("Impulso de Abate", { efeito: "Até 3 m em direção a outro inimigo, sem gastar PA" }),
  [RASTREADORA]: doTiro("Marca Rastreadora", { unica: true, efeito: "Direção e distância até 100 m" }),
  [FERIDA]: doTiro("Ferida Persistente", { efeito: "Não recupera PV" }),
  [AUTONOMIA]: doTiro("Autonomia", {}),
  [FANTASMA]: doTiro("Munição Fantasma", {}),
  [NEUROCHOQUE]: doTiro("Neurochoque", { efeito: "Perdeu 1 Reação" }),
  [SECRECAO]: doTiro("Secreção Tóxica", { teste: "Vigor", cd: 10, condicao: { slug: "envenenado" } }),
  [CONDUCAO]: doTiro("Condução Contínua", { pa: 1, alcance: 4, teste: "Vigor", golpe: { dado: "1d6", tipo: "elétrico", sucesso: "nada" }, condicao: { slug: "atordoado", prazo: true } }),
  [SORVER]: doTiro("Sorver", { pa: 1, uso: "apoio", arsenal: "Sorver", cura: "1d4", escolhas: [1, 2, 3].map((n) => ({ nome: `${n} ${n === 1 ? "carga" : "cargas"}`, texto: `Recupera ${n}d4 PV` })) }),
  [UPPERCUT]: doTiro("Uppercut Propulsado", { efeito: "Caído" }),
  [PUXAR]: doTiro("Puxar", { arsenal: "Puxar", alcance: METROS_DO_FILAMENTO, teste: "Resistir", empurra: 2, puxa: true, sofre: "é puxado 2 m" }),
};

export const ehExplosivo = (slug: string | null | undefined): boolean => !!slug && slug in EXPLOSIVOS;
/** Mina e carga: ficam no mapa esperando. */
export const ehInstalado = (slug: string): boolean => slug in EXPLODE;
export const ESCONDIDA = 1;

/** PA para tirar um item de onde está. */
export const paDeTirar = (estado: string, sacado: boolean): number => (sacado || estado === "empunhado" ? 0 : estado === "mochila" ? 2 : 1);
/** O que tirar soma ao uso (cap. 21): um uso de 1 PA já vem na ação de sacar; acima disso, os dois se somam. */
export const paDoSaque = (estado: string, sacado: boolean, uso: number): number => { const tirar = paDeTirar(estado, sacado); return tirar && uso < 2 ? tirar - 1 : tirar; };

/** O explosivo volta para onde estava. */
export function devolverItem<C extends { inventario?: { id: string; quantidade: number }[] | null }>(ficha: C, x: { id: string; antes: Record<string, unknown> }): C {
  const l = ficha.inventario ?? [], tem = l.some((i) => i.id === x.id);
  return { ...ficha, inventario: tem ? l.map((i) => (i.id === x.id ? { ...i, quantidade: i.quantidade + 1 } : i)) : [...l, { ...x.antes, id: x.id, quantidade: 1 }] };
}

/** Os dados do teste de quem usa: o arremesso rola também a direção do desvio. */
export const dadosDoUso = (m: Pick<MagiaDoCombate, "arremesso" | "pontaria"> & { slug: string }): number[] => (m.arremesso ? [10, 6] : m.pontaria || m.slug === PUXAR ? [10] : []);

// ── Arremesso ───────────────────────────────────────────────────────

export const CD_DO_ARREMESSO = 10;
/** Quantos metros a granada desvia: 1 na falha limitada, 2 na padrão, 3 na crítica. */
export function desvioDoArremesso(total: number): 0 | 1 | 2 | 3 {
  const margem = total - CD_DO_ARREMESSO;
  return margem >= 0 ? 0 : margem >= -2 ? 1 : margem >= -6 ? 2 : 3;
}
/** As seis direções da grade, na ordem do dado. */
const DIRECOES: readonly PontoAxial[] = [{ q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 }, { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 }];
/** Onde ela cairia sem nada no caminho. */
export function pontoDoDesvio(mira: PontoAxial, metros: number, direcao: number): PontoAxial {
  const d = DIRECOES[(Math.trunc(direcao) - 1 + 6) % 6];
  return { q: mira.q + d.q * metros, r: mira.r + d.r * metros };
}
/** O teste de quem usou: o arremesso contra CD 10, ou a Pontaria contra a defesa de cada um. */
export interface Jogada { dado: number; /** `dado` é o de Sobrecarga. */ sobrecarga?: true; parcelas: { nome: string; valor: number }[]; total: number; /** Arremesso: a face do d6, quanto desviou e onde se mirou. */ direcao?: number; desvio?: number; mira?: PontoAxial }

// ── Armas ───────────────────────────────────────────────────────────

/** As armas que trocam o disparo por um cone. */
export const CONES: Readonly<Record<string, { magia: string; cargas: number }>> = { armas_ofuscador: { magia: CLARAO, cargas: 2 }, armas_ressonador: { magia: ONDA, cargas: 2 } };
export const ARMA_DO_CONE: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(CONES).map(([arma, x]) => [x.magia, arma]));

const FLECHAS = {
  armas_arpao: "arpao", armas_eletrica: "eletrica", armas_explosiva: "explosiva", armas_fixacao: "fixacao",
  armas_armas_de_arremesso_e_disparo_flamejante: "flamejante", armas_armas_de_arremesso_e_disparo_toxica_d8c52d: "toxica",
} as const;
export type Flecha = (typeof FLECHAS)[keyof typeof FLECHAS];
export const flechaDe = (slug: string | null | undefined): Flecha | null => FLECHAS[slug as keyof typeof FLECHAS] ?? null;
/** O que a flecha soma ao disparo e a propriedade que ela dá. */
export const DA_FLECHA: Partial<Record<Flecha, { extra?: string; propriedade?: string }>> = { eletrica: { extra: "Elétrico", propriedade: "atordoamento" }, flamejante: { extra: "Ígneo", propriedade: "queimadura" } };
/** O dano da Flecha Explosiva entra no lugar do dano do disparo. */
export const DANO_DA_EXPLOSIVA = "2d6";

/** O que o disparo faz em volta: quem atira manda, porque é a tela que conhece as paredes. */
export interface Rastro {
  /** Campo Congelado e Mar de Fogo: a área que fica. */
  lugar: unknown;
  /** Quem está perto do impacto, sem parede no meio. */
  perto: string[];
  /** Fixação: a parede ao lado do alvo. */
  parede: PontoAxial | null;
}
export interface DoTiro { /** Fica no chão, acertando ou não. */ fica?: typeof CAMPO_CONGELADO | typeof MAR_DE_FOGO; /** Pega quem está em volta de quem foi atingido. */ emVolta?: { magia: string; raio: number }; flecha?: Flecha }
export function doTiroDe(arma: string | null | undefined, flecha: Flecha | null): DoTiro {
  if (flecha === "explosiva") return { flecha, emVolta: { magia: FLECHA_EXPLOSIVA, raio: 1 } };
  if (flecha) return { flecha };
  return arma === "armas_criojetor" ? { fica: CAMPO_CONGELADO } : arma === "armas_incinerador" ? { fica: MAR_DE_FOGO } : arma === "armas_canhao_de_plasma" ? { emVolta: { magia: EXPANSAO, raio: 2 } } : {};
}
