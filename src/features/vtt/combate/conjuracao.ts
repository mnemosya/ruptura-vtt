/**
 * Uma conjuração do começo ao fim: a leitura do que está gravado e o texto
 * do resultado. Puro.
 *
 *   conjurar → (qual teste) → (resposta do alvo) → narrador libera → (dado) → vale
 *
 * Cada passo grava o estado inteiro no registro da mesa, com o mesmo `id` e
 * um `passo` a mais; vale o maior. A rolagem de um PN fica só com o
 * narrador até ele liberar.
 */

import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type Dispositivo, type Lugar, dispositivosDeJson, lugarDeJson } from "./efeitos";
import { ARRANQUE, BARREIRA, ESFERAS, PROPULSAO, type PericiaDoTeste, type TesteDoAlvo, magiaDoCombate, noNivel, textoDe } from "./magias";
import type { Lutador, Parcela, Sobressalto } from "./troca";

/** `pisar`: alguém entrou na área. `repetir`: o alvo testa de novo. `avancar`: outro avanço do Arranque ou da Propulsão. */
export type TipoDeConjuracao = "conjurar" | "pisar" | "repetir" | "avancar";
export type FaseDaConjuracao = "teste" | "resposta" | "liberar" | "dano" | "destino" | "saida" | "aplicar" | "fim" | "cancelada";
export type Testada = PericiaDoTeste | "Bloquear" | "Tecnomagia" | "Sobressalto";

export interface RespostaAoTeste {
  dado: number | null;
  parcelas: Parcela[];
  total: number | null;
  /** `null`: quem diz é o narrador (o sensor tem a CD do sistema). */
  passou: boolean | null;
  reacao: boolean;
}
export interface CustoDaMagia { pa: number; abriu: boolean; mana: number; temporaria: number; reacao: boolean }
export interface Fim { dano: number | null; feito: string[]; /** Quanto o deslocamento valeu, já com o Contravetor. */ metros: number | null }

export interface Conjuracao {
  id: string;
  passo: number;
  sceneId: string;
  rodada: number;
  tipo: TipoDeConjuracao;
  de: Lutador;
  para: Lutador | null;
  magia: string;
  escolha: number;
  nivel: number;
  vertente: number;
  cd: number;
  esferas: number | null;
  arma: { id: string; nome: string } | null;
  emObjeto: boolean;
  lugar: Lugar | null;
  /** Dispositivo, porta ou objeto. */
  alvo: string | null;
  porta: { id: string; abrir: boolean } | null;
  protegido: boolean;
  /** Avanço em linha reta ou deslocamento, em metros. */
  metros: number | null;
  destino: PontoAxial | null;
  /** O efeito de onde veio: a armadilha, a magia que se repete. */
  origem: string | null;
  teste: TesteDoAlvo | "Tecnomagia" | null;
  testada: Testada | null;
  resposta: RespostaAoTeste | null;
  /** Contravetor: metros a menos. */
  freio: number;
  liberada: boolean;
  /** Dados rolados com a conjuração ou depois da falha. */
  dados: number[];
  custo: CustoDaMagia;
  dispositivos: Dispositivo[];
  fim: Fim | null;
  cancelada: boolean;
  desfeita: boolean;
  sobressalto: Sobressalto | null;
}
export interface ConjuracaoLida extends Conjuracao { logId: string; em: number; mudou: number }

/** A magia pegou: o alvo não passou, ou quem conjurou passou no sensor. */
export function funcionou(c: Conjuracao): boolean {
  if (!c.teste || !c.resposta) return !c.teste;
  return c.teste === "Tecnomagia" || c.tipo === "repetir" ? c.resposta.passou === true : c.resposta.passou !== true;
}
const TELECINESE = "cinetica_telecinese", FEBRE = "biotica_febre";
/** O dado que quem conjurou rola depois de a magia pegar. */
export const dadoDepois = (c: Conjuracao): number | null => (c.magia === FEBRE && c.tipo === "conjurar" ? 4 : null);

export function faseDe(c: Conjuracao): FaseDaConjuracao {
  if (c.cancelada) return "cancelada";
  if (c.fim) return "fim";
  if (c.sobressalto?.aberto) return "saida";
  if (c.teste && !c.testada) return "teste";
  if (c.teste && !c.resposta) return "resposta";
  if (!c.liberada) return "liberar";
  if (funcionou(c) && dadoDepois(c) && !c.dados.length) return "dano";
  if (funcionou(c) && c.magia === TELECINESE && c.para && !c.destino) return "destino";
  return "aplicar";
}

/** O narrador tem algo a contar antes de liberar. */
export function oQueContar(c: Conjuracao): string {
  const m = magiaDoCombate(c.magia);
  if (!m || c.tipo !== "conjurar" || (c.teste && c.resposta && !funcionou(c))) return "";
  return textoDe(c.emObjeto ? m.noObjeto?.conte : m.conte, c.escolha, { nivel: c.vertente });
}

/** Metros até o alvo parar, no nível empregado. */
export const alcanceDoEmpurrao = (c: Conjuracao): number =>
  Math.max(0, (c.magia === TELECINESE ? noNivel(magiaDoCombate(TELECINESE)!, c.nivel).metros ?? 5 : c.magia === "energetica_laco_magnetico" && c.escolha > 0 ? 3 : 0) - c.freio);

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A frase do resultado: o que a mesa inteira lê. */
export function fraseDe(c: Conjuracao): string {
  const m = magiaDoCombate(c.magia);
  if (!m) return "";
  const quem = c.para?.nome ?? "", pegou = funcionou(c), op = c.escolha, soma = c.dados.reduce((s, x) => s + x, 0);
  if (c.testada === "Sobressalto") return `${quem} saiu a tempo`;
  if (c.tipo === "repetir") return `${m.nome} ${pegou ? "termina" : "continua"}`;
  if (c.tipo === "pisar") {
    if (c.magia === "material_armadilha" && op === 0) return pegou ? `${quem} fica Agarrado` : `${quem} escapou da garra`;
    return pegou ? `${quem} fica Caído` : `${quem} se manteve de pé`;
  }
  if (c.teste && !pegou) return c.teste === "Tecnomagia" ? "O sensor continua normal" : c.testada === "Bloquear" ? `${quem} bloqueou` : c.testada === "Esquivar" ? `${quem} esquivou` : `${quem} resistiu`;
  if (c.magia === ARRANQUE) return c.para ? `${quem} recebe o impacto` : `Avanço ${c.metros ?? 0} m`;
  if (c.magia === PROPULSAO) return `Salto ${c.metros ?? 0} m`;
  if (c.magia === ESFERAS) return `${c.esferas} esferas suspensas`;
  if (c.magia === BARREIRA) return `${c.lugar?.forma === "domo" ? "O domo" : "A parede"} bloqueia passagem e visão`;
  if (c.porta) return `A porta ${c.porta.abrir ? "abre" : "fecha"} sozinha`;
  if (c.magia === "sinaptica_sonda" && op === 0) return c.fim ? `${c.dispositivos.length} ${c.dispositivos.length === 1 ? "dispositivo" : "dispositivos"} em 15 m` : "Dispositivos em 15 m";
  if (m.cura) return `+${soma} PV`;
  if (c.magia === "material_consertar") return `+${soma} ${c.emObjeto || op === 0 ? "PD" : "MIT"}`;
  if (c.emObjeto && m.noObjeto) return m.noObjeto.efeito;
  if (c.magia === TELECINESE && c.para) return `${quem} é deslocado ${c.metros ?? alcanceDoEmpurrao(c)} m`;
  if (c.para && m.sofre) {
    if (c.freio > 0 && alcanceDoEmpurrao(c) === 0 && op > 0) return `${quem} não sai do lugar`;
    return `${quem} ${textoDe(m.sofre, op, { nivel: c.vertente })}`;
  }
  return maiuscula(textoDe(m.efeito, op, { nivel: c.vertente }));
}

// ── Leitura ─────────────────────────────────────────────────────────

export const PASSOS_DA_MAGIA = ["spell_cast", "magia_passo"] as const;
type O = Record<string, unknown>;
const lutador = (v: unknown): Lutador | null => {
  const l = v as Partial<Lutador> | null;
  return l && typeof l.tokenId === "string" ? { tokenId: l.tokenId, characterId: typeof l.characterId === "string" ? l.characterId : null, nome: typeof l.nome === "string" ? l.nome : "—", pn: l.pn === true } : null;
};

export function lerConjuracao(log: TableLogEntry): ConjuracaoLida | null {
  const c = (log.payload as O).conjuracao as Conjuracao | undefined;
  const de = lutador(c?.de), quando = Date.parse(log.created_at);
  if (!c || typeof c !== "object" || typeof c.id !== "string" || !de || !magiaDoCombate(c.magia) || typeof c.passo !== "number") return null;
  return {
    ...c, de, para: lutador(c.para), lugar: lugarDeJson(c.lugar), sobressalto: c.sobressalto ?? null, dispositivos: dispositivosDeJson(c.dispositivos), dados: Array.isArray(c.dados) ? c.dados.filter((d) => typeof d === "number") : [],
    logId: log.id, em: quando, mudou: quando,
  };
}

/** As conjurações desta cena, da mais nova para a mais velha. */
export function lerConjuracoes(logs: readonly TableLogEntry[], sceneId: string): ConjuracaoLida[] {
  const por = new Map<string, ConjuracaoLida>();
  for (const l of logs) {
    if (!(PASSOS_DA_MAGIA as readonly string[]).includes(l.type)) continue;
    const c = lerConjuracao(l);
    if (!c || c.sceneId !== sceneId) continue;
    const v = por.get(c.id), vence = !v || c.passo > v.passo ? c : v;
    por.set(c.id, { ...vence, em: Math.min(c.em, v?.em ?? c.em), mudou: Math.max(c.mudou, v?.mudou ?? 0) });
  }
  return [...por.values()].sort((a, b) => b.em - a.em);
}
