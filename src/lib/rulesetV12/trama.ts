/**
 * Trama — RUPTURA 1.5 (capítulo 20, Tecendo a Malha).
 *
 * Módulo puro: custos, perícias, CDs, Detecção e interfaces, sem saber de
 * tela, banco ou desenho. O que o livro não define (vida, movimento e
 * ataque de Sentinelas e Admins, defesa do avatar) também não está aqui.
 */
import { classificarMargem } from "../dice/rollRuptura";
import type { MargemClassificacao } from "../dice/types";

export type ClasseTramaV12 = "civil" | "corporativa" | "imperial";

export const CLASSES_TRAMA: Record<ClasseTramaV12, { nome: string; cd: number; limite: number }> = {
  civil: { nome: "Civil", cd: 8, limite: 8 },
  corporativa: { nome: "Corporativa", cd: 11, limite: 6 },
  imperial: { nome: "Imperial", cd: 14, limite: 6 },
};

/** Famílias de elemento da Trama. */
export type FamiliaTramaV12 = "acesso" | "dados" | "registros" | "sistema" | "unidade";

export type PericiaTrama = "tecnomagia" | "percepcao" | "logica" | "robotica";

/** Os mesmos slugs de `content/v12/db_acoes_v1_2.json`. */
export type AcaoTramaId =
  | "conectar" | "mergulho" | "avancar" | "sondar" | "examinar" | "monitorar" | "forcar_rota" | "criar_ruido" | "desligar" | "desplugar"
  | "despistar" | "ofuscar" | "expor_nucleo" | "pulso_sinaptico"
  | "controlar_sistema" | "controlar_unidade" | "quebrar_bloqueio" | "travar_acesso" | "extrair_dados" | "corromper_dados"
  | "instalar_virus" | "forjar_credencial" | "modificar_assinatura" | "apagar_rastros";

export interface AcaoTramaV12 {
  nome: string;
  pa: number;
  ram: number;
  /** Sem perícia: não rola. */
  pericia?: PericiaTrama;
  /** Comando: soma 1 de Rastro, mesmo quando falha. */
  comando?: true;
  /** Teste contra a Tecnomagia de uma Sentinela ou Admin. */
  contra?: true;
}

export const ACOES_TRAMA: Record<AcaoTramaId, AcaoTramaV12> = {
  conectar: { nome: "Conectar", pa: 1, ram: 0, pericia: "tecnomagia" },
  mergulho: { nome: "Mergulho", pa: 1, ram: 0, pericia: "tecnomagia" },
  avancar: { nome: "Avançar", pa: 1, ram: 0 },
  sondar: { nome: "Sondar", pa: 1, ram: 1, pericia: "percepcao" },
  examinar: { nome: "Examinar", pa: 1, ram: 1, pericia: "logica" },
  monitorar: { nome: "Monitorar", pa: 1, ram: 1, pericia: "percepcao" },
  forcar_rota: { nome: "Forçar Rota", pa: 2, ram: 3, pericia: "tecnomagia" },
  criar_ruido: { nome: "Criar Ruído", pa: 2, ram: 2, pericia: "tecnomagia" },
  desligar: { nome: "Desligar", pa: 2, ram: 0, pericia: "tecnomagia" },
  desplugar: { nome: "Desplugar", pa: 0, ram: 0 },
  despistar: { nome: "Despistar", pa: 2, ram: 2, pericia: "tecnomagia", contra: true },
  ofuscar: { nome: "Ofuscar", pa: 2, ram: 2, pericia: "tecnomagia", contra: true },
  expor_nucleo: { nome: "Expor Núcleo", pa: 1, ram: 2, pericia: "logica", contra: true },
  pulso_sinaptico: { nome: "Pulso Sináptico", pa: 2, ram: 2, pericia: "tecnomagia", contra: true },
  controlar_sistema: { nome: "Controlar Sistema", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  controlar_unidade: { nome: "Controlar Unidade", pa: 2, ram: 2, pericia: "robotica", comando: true },
  quebrar_bloqueio: { nome: "Quebrar Bloqueio", pa: 2, ram: 1, pericia: "tecnomagia", comando: true },
  travar_acesso: { nome: "Travar Acesso", pa: 2, ram: 1, pericia: "tecnomagia", comando: true },
  extrair_dados: { nome: "Extrair Dados", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  corromper_dados: { nome: "Corromper Dados", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  instalar_virus: { nome: "Instalar Vírus", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  forjar_credencial: { nome: "Forjar Credencial", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  modificar_assinatura: { nome: "Modificar Assinatura", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
  apagar_rastros: { nome: "Apagar Rastros", pa: 2, ram: 2, pericia: "tecnomagia", comando: true },
};

export const NOME_PERICIA_TRAMA: Record<PericiaTrama, string> = {
  tecnomagia: "Tecnomagia", percepcao: "Percepção", logica: "Lógica", robotica: "Robótica",
};

export const COMANDOS_TRAMA = (Object.keys(ACOES_TRAMA) as AcaoTramaId[]).filter((id) => ACOES_TRAMA[id].comando);

/** Avançar anda até 10 espaços por 1 PA. */
export const ESPACOS_POR_PA = 10;
/** 1 minuto, em rodadas de 10 segundos. */
export const RODADAS_DE_UM_MINUTO = 6;

/** Detecção que uma falha soma: limitada +1, padrão +2, crítica +3. */
export const DETECCAO_DA_FALHA: Partial<Record<MargemClassificacao, number>> = { falha_limitada: 1, falha_padrao: 2, falha_critica: 3 };

/** Ordens enquanto durar o controle: só PA, sem RAM. */
export const ORDENS_DE_UNIDADE: readonly { id: string; nome: string; pa: number }[] = [
  { id: "mover", nome: "Mover", pa: 1 },
  { id: "sensores", nome: "Usar sensores e visão", pa: 1 },
  { id: "simples", nome: "Ação simples", pa: 1 },
  { id: "desligar", nome: "Desligar a unidade", pa: 1 },
  { id: "rotina", nome: "Alterar rotina, rota ou alvo", pa: 2 },
  { id: "atacar", nome: "Atacar", pa: 2 },
];
export const PA_DA_ORDEM_DE_SISTEMA = 1;

export interface InterfaceTramaV12 {
  id: "deck_civil" | "deck_corporativo" | "deck_imperial" | "mergulho";
  nome: string;
  alcanceM: number;
  /** No Mergulho a RAM depende da Mana gasta (`ramDoMergulho`). */
  ram: number;
  /** `null` = todos, ou lista que a ficha não guarda. */
  comandos: AcaoTramaId[] | null;
}

/** Decks do catálogo de Escalpos, com os Comandos de cada modelo. */
export const DECKS_TRAMA: Record<string, InterfaceTramaV12> = {
  escalpos_deck_sinaptico_civil: { id: "deck_civil", nome: "Deck Civil", alcanceM: 5, ram: 5, comandos: ["controlar_sistema", "extrair_dados", "quebrar_bloqueio"] },
  escalpos_deck_sinaptico_corporativo: {
    id: "deck_corporativo", nome: "Deck Corporativo", alcanceM: 10, ram: 10,
    comandos: ["controlar_sistema", "controlar_unidade", "corromper_dados", "extrair_dados", "forjar_credencial", "quebrar_bloqueio"],
  },
  escalpos_deck_sinaptico_imperial: { id: "deck_imperial", nome: "Deck Imperial", alcanceM: 20, ram: 15, comandos: null },
};
export const MERGULHO_TRAMA: InterfaceTramaV12 = { id: "mergulho", nome: "Mergulho", alcanceM: 15, ram: 5, comandos: null };

/** RAM do Mergulho: 5 + 2 por Mana gasta (no mínimo 1). */
export const ramDoMergulho = (mana: number) => MERGULHO_TRAMA.ram + 2 * Math.max(1, Math.trunc(mana));

/** Com o que esta ficha entra em uma Trama: o Deck mais forte que funciona e, à parte, o Mergulho. */
export function interfacesDaFicha(ficha: {
  escalpos_instalados?: readonly { contentId: string; desgaste?: number }[];
  niveis_vertente?: Partial<Record<string, number>>;
}): InterfaceTramaV12[] {
  const decks = (ficha.escalpos_instalados ?? [])
    .filter((e) => (e.desgaste ?? 0) === 0)
    .map((e) => DECKS_TRAMA[e.contentId])
    .filter((d): d is InterfaceTramaV12 => !!d)
    .sort((a, b) => b.ram - a.ram);
  return [...decks.slice(0, 1), ...((ficha.niveis_vertente?.sinaptica ?? 0) > 0 ? [MERGULHO_TRAMA] : [])];
}

/** Um teste da Trama já resolvido. */
export interface TesteTramaV12 {
  dado: number;
  mente: number;
  pericia: PericiaTrama;
  nivel: number;
  vantagem: number;
  total: number;
  /** CD, ou o resultado de quem defende em um teste contestado (`null` até o narrador dizer). */
  cd: number | null;
  contra?: string;
  margem: number | null;
  faixa: MargemClassificacao | null;
}

export function resolverTesteTrama(p: {
  dado: number; mente: number; pericia: PericiaTrama; nivel: number; vantagem?: number; cd: number | null; contra?: string;
}): TesteTramaV12 {
  const vantagem = p.vantagem ?? 0, total = p.dado + p.mente + p.nivel + vantagem;
  const base = { dado: p.dado, mente: p.mente, pericia: p.pericia, nivel: p.nivel, vantagem, total, ...(p.contra ? { contra: p.contra } : {}) };
  if (p.cd === null) return { ...base, cd: null, margem: null, faixa: null };
  const margem = total - p.cd;
  return { ...base, cd: p.cd, margem, faixa: classificarMargem(margem) };
}

export const passou = (t: TesteTramaV12 | null): boolean => !t || (t.margem !== null && t.margem >= 0);
