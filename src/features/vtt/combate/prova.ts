/**
 * As ações menores que pedem um teste (cap. 21): Mirar, Fintar, as manobras,
 * Escapar, Esconder-se, Usar Perícia e os movimentos com Mobilidade.
 *
 * Regra pura: quem testa contra o quê, em que passo está e o que acontece.
 * Cada passo é uma linha do registro com a prova inteira; vale o maior.
 */

import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../dominio/escalaMapa";
import { metrosEntre } from "./area";
import { ajustesDeQuemAtaca, ajustesDeQuemDefende, ajustesDoTeste, marcasDe, type EstadoDoCorpo, type Marca } from "./estado";
import type { Deslocamento } from "./modelo";
import type { Efeito } from "./efeitos";
import { desfecho, somar, type Lutador, type Parcela, type ReacaoNaAcao } from "./troca";

export type AcaoDaProva =
  | "mirar" | "fintar" | "pericia" | "agarrar" | "derrubar" | "empurrar" | "desarmar" | "estrangular" | "escapar" | "manobrar" | "saltar" | "esconder";
export type Manobra = "agarrar" | "derrubar" | "desarmar" | "empurrar" | "estrangular";

interface Definicao {
  nome: string;
  pa: number;
  atributo: "corpo" | "mente" | "animo";
  pericia: string;
  /** Com que o outro lado responde. Vazio: contra a CD do narrador. */
  contra: readonly RespostaDaProva[];
  /** Responder é uma ação defensiva: gasta Reação, ou fica com –2. */
  reacao?: boolean;
}

/** Perícia (e Atributo) de cada resposta. */
export type RespostaDaProva = "esquivar" | "vigor" | "mobilidade" | "percepcao" | "logica";
export const RESPOSTAS: Record<RespostaDaProva, { nome: string; pericia: string; atributo: "corpo" | "mente" }> = {
  esquivar: { nome: "Esquivar", pericia: "reflexos", atributo: "corpo" },
  vigor: { nome: "Vigor", pericia: "vigor", atributo: "corpo" },
  mobilidade: { nome: "Mobilidade", pericia: "mobilidade", atributo: "corpo" },
  percepcao: { nome: "Percepção", pericia: "percepcao", atributo: "mente" },
  logica: { nome: "Lógica", pericia: "logica", atributo: "mente" },
};
const RESISTIR = ["vigor", "mobilidade"] as const;

export const PROVAS: Record<AcaoDaProva, Definicao> = {
  mirar: { nome: "Mirar", pa: 1, atributo: "mente", pericia: "percepcao", contra: [] },
  fintar: { nome: "Fintar", pa: 1, atributo: "corpo", pericia: "luta", contra: ["percepcao", "logica"] },
  pericia: { nome: "Usar Perícia", pa: 1, atributo: "mente", pericia: "percepcao", contra: [] },
  agarrar: { nome: "Agarrar", pa: 2, atributo: "corpo", pericia: "luta", contra: ["esquivar", ...RESISTIR], reacao: true },
  derrubar: { nome: "Derrubar", pa: 2, atributo: "corpo", pericia: "luta", contra: ["esquivar", ...RESISTIR], reacao: true },
  empurrar: { nome: "Empurrar", pa: 2, atributo: "corpo", pericia: "luta", contra: ["esquivar", ...RESISTIR], reacao: true },
  desarmar: { nome: "Desarmar", pa: 2, atributo: "corpo", pericia: "luta", contra: ["esquivar", ...RESISTIR], reacao: true },
  estrangular: { nome: "Estrangular", pa: 2, atributo: "corpo", pericia: "luta", contra: ["vigor"] },
  escapar: { nome: "Escapar", pa: 2, atributo: "corpo", pericia: "luta", contra: RESISTIR, reacao: true },
  manobrar: { nome: "Manobrar", pa: 1, atributo: "corpo", pericia: "mobilidade", contra: [] },
  saltar: { nome: "Saltar", pa: 1, atributo: "corpo", pericia: "mobilidade", contra: [] },
  esconder: { nome: "Esconder-se", pa: 1, atributo: "corpo", pericia: "furtividade", contra: ["percepcao"] },
};
export const MANOBRAS: readonly Manobra[] = ["agarrar", "derrubar", "desarmar", "empurrar"];
export const ehManobra = (a: AcaoDaProva): a is Manobra => a === "estrangular" || (MANOBRAS as readonly string[]).includes(a);
/** Vai contra alguém, como um ataque: conta de onde ela vem. */
export const ehOfensiva = (a: AcaoDaProva): boolean => a === "fintar" || ehManobra(a);
/** Mexe com o token: o caminho vem junto. */
export const ehMovimento = (a: AcaoDaProva) => a === "manobrar" || a === "saltar" || a === "esconder";

/** As dificuldades do livro, para o narrador escolher. */
export const CDS: readonly (readonly [string, readonly number[]])[] = [
  ["Trivial", [4]], ["Baixa", [5, 6, 7, 8]], ["Regular", [9, 10, 11]], ["Alta", [12, 13, 14]], ["Insana", [15, 16, 17]], ["Extrema", [18]],
];
export const cdValida = (n: unknown): n is number => typeof n === "number" && CDS.some(([, l]) => l.includes(n));

/** O que um teste bem-sucedido muda. `contra`: só vale com esta pessoa. */
export interface Muda { tipo: "cena" | "mais" | "menos"; quem: string | null }
export const NA_CENA: Muda = { tipo: "cena", quem: null };

export interface Rival {
  quem: Lutador;
  resposta: RespostaDaProva | null;
  dado: number | null;
  parcelas: Parcela[];
  /** `null` = ainda não respondeu, ou não pôde responder. */
  total: number | null;
  respondeu: boolean;
  reacao: boolean;
}
export interface FimDaProva {
  /** Metros que o alvo recua. */
  metros: number;
  dano: number | null;
  rodadas: number;
  /** Quem não sabe mais onde a pessoa está. */
  oculto: string[];
  /** O bônus que ficou guardado. */
  bonus: number;
}
export interface Prova {
  id: string;
  passo: number;
  sceneId: string;
  rodada: number;
  acao: AcaoDaProva;
  de: Lutador;
  para: Lutador | null;
  /** O nome do teste na faixa: a ação, ou a Perícia escolhida. */
  nome: string;
  dado: number;
  parcelas: Parcela[];
  total: number;
  cd: number | null;
  rivais: Rival[];
  /** Desarmar: a arma. */
  item: { id: string; nome: string } | null;
  /** De onde saiu, aonde queria ir e onde (e com quantos metros) para se falhar. */
  caminho: { origem: PontoAxial; destino: PontoAxial; metade: PontoAxial; metros: number; ate: number } | null;
  muda: Muda;
  custo: { pa: number; abriu: boolean; mov: Deslocamento | null; /** A aura de Nublar que esta ação tirou de quem agiu. */ aura?: string };
  liberada: boolean;
  /** Estrangular: as faces do dano. */
  dados: number[];
  fim: FimDaProva | null;
  cancelada: boolean;
  desfeita: boolean;
  /** Hesitação e Pacote nesta ação. */ reacoes?: ReacaoNaAcao[];
  /** Faltou o PA do Pacote: a ação falhou. */ engasgou?: true;
  /** Quantas vezes já foi reaberta depois disso. */ vez?: number;
  /** A ação saiu de graça: o Último Ciclo como estava antes. */ ciclo?: Efeito;
}
export interface ProvaLida extends Prova { logId: string; em: number; mudou: number }
export type FaseDaProva = "resposta" | "cd" | "liberar" | "dano" | "aplicar" | "fim" | "cancelada";

// ── Contas ──────────────────────────────────────────────────────────

/** Contra a CD, contra a resposta, ou contra quem não pôde responder. O empate é de quem age. */
export function margemContra(p: Prova, r: Rival): number { return desfecho(p.total, r.total === null ? null : { tipo: "esquivar", total: r.total }).margem; }
export function margemDe(p: Prova): number | null {
  if (p.engasgou) return null;
  if (!PROVAS[p.acao].contra.length || !p.rivais.length) return p.cd === null || p.acao === "esconder" ? null : p.total - p.cd;
  if (p.acao === "esconder" || !p.rivais[0].respondeu) return null;
  return margemContra(p, p.rivais[0]);
}
export const conseguiu = (p: Prova): boolean => { const m = margemDe(p); return m !== null && m >= 0; };
/** Só o narrador escolhe a dificuldade. */
export const pedeCd = (p: Prova) => p.acao !== "esconder" && !p.rivais.length;
/** Quem perdeu de vista quem se escondeu. */
export const perderamDeVista = (p: Prova) => p.rivais.filter((r) => r.respondeu && margemContra(p, r) >= 0);
export const dadosDoEstrangular = (m: number): number => (m >= 7 ? 2 : m >= 3 ? 1 : 0);
export const recuo = (m: number) => (m < 3 ? 1 : Math.min(5, m));

export function faseDaProva(p: Prova): FaseDaProva {
  if (p.cancelada) return "cancelada";
  if (p.fim) return "fim";
  if (p.rivais.some((r) => !r.respondeu)) return "resposta";
  if (pedeCd(p) && p.cd === null) return "cd";
  if (!p.liberada) return "liberar";
  if (p.acao === "estrangular" && conseguiu(p) && p.dados.length < dadosDoEstrangular(margemDe(p)!)) return "dano";
  return "aplicar";
}

/** O que a prova faz quando vale, sem tocar em nada. */
export function fimDe(p: Prova): FimDaProva {
  const m = margemDe(p) ?? -1, ok = conseguiu(p);
  return {
    metros: p.acao === "empurrar" && ok ? recuo(m) : 0,
    dano: p.dados.length ? p.dados.reduce((a, b) => a + b, 0) : null,
    rodadas: p.acao === "estrangular" && ok ? (m >= 7 ? 5 : m >= 3 ? Math.min(4, m) : 1) : 0,
    oculto: p.acao === "esconder" ? perderamDeVista(p).map((r) => r.quem.tokenId) : [],
    bonus: ok && (p.acao === "mirar" || p.acao === "fintar") ? (p.acao === "mirar" && m >= 7 ? 2 : 1) : 0,
  };
}

const lista = (l: readonly string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** O resultado em uma linha: número grande (se houver) e o que aconteceu. */
export function textoDaProva(p: Prova): { valor: string | null; texto: string } {
  const ok = conseguiu(p), m = margemDe(p) ?? 0, x = p.para?.nome ?? "", f = p.fim ?? fimDe(p);
  if (p.engasgou) return { valor: null, texto: `${p.de.nome} não tem o PA a mais, e a ação falha` };
  switch (p.acao) {
    case "mirar": return ok ? { valor: `+${f.bonus}`, texto: `no próximo ataque à distância contra ${x}` } : { valor: null, texto: `${p.de.nome} não acertou a mira` };
    case "fintar": return ok ? { valor: "+1", texto: "no teste e no dano do próximo golpe" } : { valor: null, texto: `${x} não caiu na finta` };
    case "pericia": return { valor: null, texto: ok ? "Conseguiu" : "Não conseguiu" };
    case "manobrar": return { valor: null, texto: ok ? "Chega aonde queria" : `Avança só ${p.caminho?.ate ?? 0} m` };
    case "saltar": return { valor: null, texto: ok ? "Passa um metro além do limite" : "Cai na metade do salto" };
    case "escapar": return { valor: null, texto: ok ? "Não está mais Agarrado" : "Continua Agarrado" };
    case "esconder": {
      const v = perderamDeVista(p);
      return { valor: null, texto: v.length === p.rivais.length ? "Fica Oculto para todos" : v.length ? `Fica Oculto para ${lista(v.map((r) => r.quem.nome))}` : "Continua à vista" };
    }
    default: break;
  }
  if (!ok) return { valor: null, texto: `${x} escapou` };
  if (p.acao === "agarrar") return { valor: null, texto: `${x} fica ${m >= 7 ? "Imobilizado" : "Agarrado"}` };
  if (p.acao === "derrubar") return { valor: null, texto: `${x} fica Caído` };
  if (p.acao === "desarmar") return { valor: null, texto: `A arma de ${x} cai no chão` };
  if (p.acao === "empurrar") return { valor: null, texto: (f.metros ? `${x} recua ${f.metros} m` : `${x} não tem para onde recuar`) + (m >= 7 ? " e fica Caído" : "") };
  return { valor: null, texto: `${x} fica Inconsciente por ${f.rodadas} ${f.rodadas === 1 ? "rodada" : "rodadas"}` };
}
/** O ponto a tantos metros do começo de um caminho. */
export function pontoEm(pontos: readonly PontoAxial[], metros: number): PontoAxial {
  let falta = metros;
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1], b = pontos[i], d = metrosEntre(a, b);
    if (falta <= d) return d ? { q: a.q + ((b.q - a.q) * falta) / d, r: a.r + ((b.r - a.r) * falta) / d } : a;
    falta -= d;
  }
  return pontos[pontos.length - 1];
}
/** Falhou: Manobrar ainda anda metade do que poderia; o salto, metade do que tentou. Arredonda para baixo. */
export const metrosDaFalha = (acao: AcaoDaProva, metros: number, max: number) => (acao === "manobrar" ? Math.min(metros, Math.floor(max / 2)) : acao === "saltar" ? Math.floor(metros / 2) : 0);

// ── O que entra na conta ────────────────────────────────────────────

/** Postura, condições e bônus de quem age, e as marcas que este teste gasta. */
export function ajustesDaProva(e: EstadoDoCorpo, alvo: EstadoDoCorpo | null, x: { acao: AcaoDaProva; pericia: string; atributo: string; quemId: string; alvoId: string | null; rodada: number; pontoCego?: boolean }): { ajustes: Parcela[]; marcas: Marca[] } {
  const doTeste = marcasDe(e, { onde: "teste", contra: x.alvoId }, x.rodada, x.atributo), soTeste = { pericia: x.pericia, atributo: x.atributo, contra: x.alvoId, rodada: x.rodada };
  if (alvo && x.alvoId && ehOfensiva(x.acao)) {
    // Ação ofensiva sem ser Atacar: a Mira e a Finta esperam o golpe.
    const golpe = ajustesDeQuemAtaca({ ...e, marcas: [] }, alvo, { pericia: x.pericia, perto: true, quemId: x.quemId, alvoId: x.alvoId, rodada: x.rodada, pontoCego: x.pontoCego, atributo: x.atributo });
    return { ajustes: [...doTeste.map((m) => ({ nome: m.nome, valor: m.valor })), ...golpe], marcas: doTeste };
  }
  if (x.acao !== "escapar") return { ajustes: ajustesDoTeste(e, soTeste), marcas: doTeste };
  const solta = e.marcas.filter((m) => m.onde === "escapar");
  return { ajustes: [...ajustesDoTeste(e, soTeste), ...solta.filter((m) => m.valor).map((m) => ({ nome: m.nome, valor: m.valor }))], marcas: doTeste };
}
export function ajustesDaResposta(e: EstadoDoCorpo, x: { acao: AcaoDaProva; resposta: RespostaDaProva; contra: string; rodada: number }): { ajustes: Parcela[]; marcas: Marca[] } {
  const r = RESPOSTAS[x.resposta], defende = !!PROVAS[x.acao].reacao;
  return {
    ajustes: defende ? ajustesDeQuemDefende(e, { pericia: r.pericia, contra: x.contra, rodada: x.rodada }) : ajustesDoTeste(e, { pericia: r.pericia, atributo: r.atributo, contra: x.contra, rodada: x.rodada }),
    marcas: marcasDe(e, { onde: defende ? "defesa" : "teste", contra: x.contra }, x.rodada, r.atributo),
  };
}
/** Falhou ao estrangular: o alvo tenta sair sem gastar PA. */
export const ESCAPA_LIVRE = "escapar-livre";
export const paDeEscapar = (e: EstadoDoCorpo) => (e.marcas.some((m) => m.id === ESCAPA_LIVRE) ? 0 : PROVAS.escapar.pa);

// ── Registro ────────────────────────────────────────────────────────

export const PASSO_DA_PROVA = "prova_passo";
export function lerProva(l: TableLogEntry): ProvaLida | null {
  if (l.type !== PASSO_DA_PROVA) return null;
  const p = (l.payload as { prova?: Prova }).prova;
  if (!p?.id || !PROVAS[p.acao] || !Array.isArray(p.rivais) || !Array.isArray(p.parcelas)) return null;
  const em = Date.parse(l.created_at);
  return { ...p, total: p.dado + somar(p.parcelas), logId: l.id, em, mudou: em };
}
export function lerProvas(logs: readonly TableLogEntry[], sceneId: string): ProvaLida[] {
  const por = new Map<string, ProvaLida>();
  for (const l of logs) {
    const p = lerProva(l);
    if (!p || p.sceneId !== sceneId) continue;
    const a = por.get(p.id), novo = !a || p.passo > a.passo ? p : a, outro = novo === p ? a : p;
    // Dois podem responder ao mesmo tempo: nenhuma resposta se perde.
    const rivais = novo.rivais.map((r, i) => (r.respondeu ? r : outro?.rivais[i]?.respondeu ? outro.rivais[i] : r));
    por.set(p.id, { ...novo, rivais, em: Math.min(p.em, a?.em ?? p.em), mudou: Math.max(p.mudou, a?.mudou ?? p.mudou) });
  }
  return [...por.values()].sort((a, b) => b.em - a.em);
}
