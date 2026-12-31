/**
 * Uma conjuração do começo ao fim: a leitura do que está gravado e o texto
 * do resultado. Puro.
 *
 *   conjurar → (qual teste) → (resposta do alvo) → (dado) → vale
 *
 * Cada passo grava o estado inteiro no registro da mesa, com o mesmo `id` e
 * um `passo` a mais; vale o maior.
 */

import type { ItemSolto } from "./prazos";
import type { SurtoCobrado } from "@/lib/character/surtoCobranca";
import type { TableLogEntry } from "@/lib/table";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type Dispositivo, type Efeito, type Lugar, dispositivosDeJson, lugarDeJson } from "./efeitos";
import { ARRANQUE, BARREIRA, DESARMAR, ESFERAS, type MagiaDoCombate, PROPULSAO, type PericiaDoTeste, REDLINE, type TesteDoAlvo, type TipoDeDano, TROCA, dadosDoGolpe, magiaDoCombate, noNivel, textoDe } from "./magias";
import { type DadosDoImpacto, impactoNaMagia, somaComImpacto } from "./surtos";
import type { Jogada } from "./arsenalNoMapa";
import type { Lutador, Parcela, Sobressalto } from "./troca";

/** `pisar`: alguém entrou na área. `repetir`: o alvo testa de novo. `avancar`: outro avanço do Arranque ou da Propulsão. `atingir`: uma das pessoas de uma área. `sofrer`: o dano que uma magia já posta cobra depois. */
export type TipoDeConjuracao = "conjurar" | "sofrer" | "atingir" | "pisar" | "repetir" | "avancar";
export type FaseDaConjuracao = "teste" | "resposta" | "liberar" | "dano" | "destino" | "item" | "saida" | "freio" | "aplicar" | "fim" | "encerrada" | "cancelada";
export type Testada = PericiaDoTeste | "Bloquear" | "Tecnomagia" | "Sobressalto";

export interface RespostaAoTeste {
  dado: number | null;
  parcelas: Parcela[];
  total: number | null;
  /** `null`: quem diz é o narrador (o sensor tem a CD do sistema). */
  passou: boolean | null;
  reacao: boolean;
  /** `dado` é o de Sobrecarga. */ sobrecarga?: true;
}
export interface CustoDaMagia { pa: number; abriu: boolean; mana: number; temporaria: number; reacao: boolean; /** A energia absorvida que baixou o custo. */ carga?: Efeito; /** A ação de graça do Último Ciclo que esta magia usou. */ ciclo?: Efeito; /** A aura de Nublar que esta magia tirou de quem conjurou. */ aura?: string; /** O explosivo que se usou, como estava antes. */ item?: ItemGasto; /** A carga ou a flecha do disparo. */ municao?: { instanceId: string; flechaSlug: string | null; quantidade: number } }
export interface ItemGasto { id: string; antes: Record<string, unknown> }
export interface Fim { dano: number | null; feito: string[]; /** Quanto o deslocamento valeu, já com o Contravetor. */ metros: number | null }

/** A Reação que entrou numa ação ainda aberta: o ataque (o `grupoId`) ou a ação com teste. `faltou`: não deu para pagar o PA a mais, e a ação falhou. */
export interface NaAcao { tipo: "troca" | "prova"; id: string; faltou?: true; laplace?: LaplaceNaAcao }
/** Qual das duas Reações de Laplace foi, a rodada em que ela tinha sido usada antes e, no Segundo Desfecho, quem ataca e quem é atacado. */
export interface LaplaceNaAcao { modo: "antecipa" | "segundo"; usadoEm: number | null; trilho?: [string, string] }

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
  /** A área de que esta pessoa faz parte: o dano é rolado uma vez para todas. */
  grupo?: string | null;
  /** Quem estava na área. */
  atingidos?: string[];
  /** A área acompanha quem conjurou. */
  emVolta?: true;
  /** Troca e Enlace: quem participa. */
  juntos?: string[];
  /** Omissão: quem o alvo deixa de notar. */
  quem?: string | null;
  /** Usurpação: a máquina fez outra ação no lugar da dela. */ trocou?: boolean;
  /** PV ou Mana que se cedeu. */
  quantidade?: number;
  teste: TesteDoAlvo | "Tecnomagia" | null;
  testada: Testada | null;
  resposta: RespostaAoTeste | null;
  /** Contravetor: metros a menos. */
  freio: number;
  /** O empurrão espera um instante por quem pode usar o Contravetor. */
  segura?: { ate: number; por: string[] };
  /** Ninguém segurou. */ solta?: true;
  liberada: boolean;
  /** Dados rolados com a conjuração ou depois da falha. */
  dados: number[];
  custo: CustoDaMagia;
  dispositivos: Dispositivo[];
  fim: Fim | null;
  cancelada: boolean;
  /** O narrador parou aqui, com o custo já pago. */ encerrada?: true;
  desfeita: boolean;
  sobressalto: Sobressalto | null;
  /** Surto de Desequilíbrio: o resultado que o alvo tinha e o que o Surto cobrou. */
  desequilibrio?: { antes: RespostaAoTeste; surto: SurtoCobrado };
  /** Os recibos dos Dados de Sobrecarga usados nos testes daqui: voltam com a magia. */ pagos?: string[];
  /** O que os Surtos anunciados ao conjurar cobraram, um por ponto. */
  surtos?: SurtoCobrado[];
  /** Surto de Impacto: os dados a mais ficam no fim de `dados`. */
  impacto?: DadosDoImpacto;
  /** Surto de Discrição. */ discreta?: true;
  /** O sucesso crítico que pediu este teste. */ golpe?: { workflowId: string; grupoId: string };
  /** Desarme: o que está na mão do alvo e o que quem atacou escolheu. */
  itens?: { id: string; nome: string }[];
  item?: string | null;
  /** O item no chão, depois de solto. */ solto?: ItemSolto;
  /** Hesitação e Pacote: a ação de que fazem parte. O resultado aparece na faixa dela. */ naAcao?: NaAcao;
  /** Arsenal: o arremesso ou a Pontaria de quem usou. */ jogada?: Jogada;
  /** A CD é o resultado de um ataque: Esquivar precisa passar dele, Bloquear empata. */ contraAtaque?: true;
  /** Mina e carga: só quem instalou e o narrador recebem. */ escondida?: true;
  /** O dano que a magia cobra depois de posta, e se a Vertente soma nele. */ depois?: { dado: string; soma: boolean };
  /** Véu: quem sente que esta pessoa foi atingida. */ sentem?: string[];
  /** Pacote: o teste de quem operava o sistema. */ contra?: { dado: number; parcelas: Parcela[]; total: number; sobrecarga?: true };
}
export interface ConjuracaoLida extends Conjuracao { logId: string; em: number; mudou: number }

/** Com quanto este teste passa. */
export const alvoDoTeste = (c: Pick<Conjuracao, "cd" | "contraAtaque">, testada: Testada | null): number => c.cd + (c.contraAtaque && testada !== "Bloquear" ? 1 : 0);
/** A magia pegou: o alvo não passou, ou quem conjurou passou no sensor. */
export function funcionou(c: Conjuracao): boolean {
  if (!c.teste || !c.resposta) return !c.teste;
  return c.teste === "Tecnomagia" || c.tipo === "repetir" ? c.resposta.passou === true : c.resposta.passou !== true;
}
const TELECINESE = "cinetica_telecinese", FEBRE = "biotica_febre";
/** O dado que quem conjurou rola depois de a magia pegar. */
export const dadoDepois = (c: Conjuracao): number | null => dadosDepois(c)[0] ?? null;
const dadosDoImpacto = (c: Conjuracao): number[] => Array.from({ length: c.impacto ?? 0 }, () => impactoNaMagia(magiaDoCombate(c.magia)!, c.escolha, c.emObjeto, null)?.lados ?? 6);
/** O que os dados somam, já com o Impacto. */
export const somaDosDados = (c: Conjuracao): number => somaComImpacto(c.dados, c.impacto);
/** O golpe da magia; depois de posta, o que ela cobra. */
const golpeDe = (c: Conjuracao): MagiaDoCombate["golpe"] => (c.depois ? { dado: c.depois.dado, tipo: c.magia === REDLINE ? "contundente" : "psíquico", sucesso: "nada" } : c.tipo === "repetir" ? undefined : magiaDoCombate(c.magia)?.golpe);
/** Repetir um teste e falhar é que machuca. */
const levaCheio = (c: Conjuracao): boolean => (c.depois && c.tipo === "repetir" ? !funcionou(c) : funcionou(c));
export function dadosDepois(c: Conjuracao): number[] {
  if (c.magia === FEBRE && c.tipo === "conjurar") return funcionou(c) ? [4, ...dadosDoImpacto(c)] : [];
  if (!machuca(c)) return [];
  const { dado, mais } = golpeDe(c)!;
  return [...dadosDoGolpe(dado), ...(mais ? dadosDoGolpe(mais.dado) : []), ...dadosDoImpacto(c)];
}
/** Há dano a rolar: o alvo falhou, ou passou e ainda leva metade. */
export function machuca(c: Conjuracao): boolean {
  const g = golpeDe(c);
  return !!g && !!c.para && c.testada !== "Sobressalto" && (levaCheio(c) || g.sucesso === "metade");
}
/** O dano antes das proteções de quem recebe, um por tipo: a metade de cada um arredonda para baixo. */
export function partesDoGolpe(c: Conjuracao): { tipo: TipoDeDano; valor: number }[] {
  if (!machuca(c)) return [];
  const g = golpeDe(c)!, n = g.mais ? dadosDoGolpe(g.mais.dado).length : 0, de = dadosDoGolpe(g.dado).length, soma = (l: number[]) => l.reduce((s, d) => s + d, 0);
  const segundo = n ? soma(c.dados.slice(de, de + n)) : 0, primeiro = somaDosDados(c) - segundo + (c.depois?.soma === false ? 0 : c.vertente), fica = (v: number) => (levaCheio(c) ? v : Math.floor(v / 2));
  return [{ tipo: g.tipo, valor: fica(primeiro) }, ...(g.mais ? [{ tipo: g.mais.tipo, valor: fica(segundo) }] : [])].filter((x) => x.valor > 0);
}
export const danoDoGolpe = (c: Conjuracao): number => partesDoGolpe(c).reduce((s, x) => s + x.valor, 0);
/** O que este total decide: passou, falhou ou falhou por 7 ou mais, quando a magia faz diferença entre os dois. */
export function desfechoDoTeste(magia: string, cd: number, total: number): "passou" | "falhou" | "grave" {
  const m = magiaDoCombate(magia);
  return total >= cd ? "passou" : cd - total >= 7 && (m?.grave || m?.condicao?.critica) ? "grave" : "falhou";
}
/** Quanto faltou para o alvo passar. */
export const margemDaFalha = (c: Conjuracao): number => (c.resposta?.total === null || !c.resposta ? 0 : alvoDoTeste(c, c.testada) - c.resposta.total);

/** O que quem falhou ganha: a condição e os PA que perde no próximo turno. */
export function sofreu(c: Conjuracao): { condicao: { slug: string; prazo: boolean } | null; pa: number } {
  const m = magiaDoCombate(c.magia), critica = margemDaFalha(c) >= 7;
  if (!m || !funcionou(c)) return { condicao: null, pa: 0 };
  if (m.grave && critica) return { condicao: { slug: m.grave.slug, prazo: !!m.grave.prazo }, pa: 0 };
  return { condicao: m.condicao && (!m.condicao.critica || critica) ? { slug: m.condicao.slug, prazo: !!m.condicao.prazo } : null, pa: m.perdePa ?? 0 };
}

export function faseDe(c: Conjuracao): FaseDaConjuracao {
  if (c.cancelada) return "cancelada";
  if (c.fim) return "fim";
  if (c.encerrada) return "encerrada";
  if (c.sobressalto?.aberto) return "saida";
  if (c.teste && !c.testada) return "teste";
  if (c.teste && !c.resposta) return "resposta";
  if (!c.liberada) return "liberar";
  if (dadosDepois(c).length && !c.dados.length) return "dano";
  if (funcionou(c) && c.para && !c.destino && (c.magia === TELECINESE || (c.tipo === "conjurar" && magiaDoCombate(c.magia)?.metros))) return "destino";
  if (((c.magia === DESARMAR && funcionou(c)) || (c.itens?.length ?? 0) > 1) && !c.item) return "item";
  if (c.segura && !c.freio && !c.solta) return "freio";
  return "aplicar";
}

/** O alvo passou e nada se resolveu depois disso: quem conjurou ainda pode forçar outra rolagem. */
export function podeDesequilibrar(c: Conjuracao): boolean {
  if (!c.para || !c.teste || c.golpe || c.naAcao || c.teste === "Tecnomagia" || c.testada === "Sobressalto" || c.desequilibrio || c.cancelada || c.encerrada || c.desfeita || !c.liberada) return false;
  return c.resposta?.passou === true && c.resposta.dado !== null && !(machuca(c) && c.dados.length > 0);
}
/** O que acontece ao fim de uma conjuração acontece de novo quando o Desequilíbrio refaz o teste. */
export const chaveDaVez = (c: Conjuracao): string => (c.desequilibrio ? `${c.id}:desequilibrio` : c.id);
/** Quanto um resultado fica na tela. Desfeita, a magia avisa de novo, por mais tarde que seja; em cada alvo da área, não. */
export const chaveDoResultado = (c: Conjuracao): string => (c.desfeita && !c.grupo ? `${chaveDaVez(c)}:desfeita` : chaveDaVez(c));

/** A Varredura da Sonda acha o que só o mapa do narrador conhece. */
export const buscaNoMapa = (c: { magia: string; escolha: number }): boolean => c.magia === "sinaptica_sonda" && c.escolha === 0;
/** O narrador decide se o sensor aceita. O resto ninguém precisa liberar. */
export const pedeOVeredito = (c: Conjuracao): boolean => faseDe(c) === "liberar" && c.teste === "Tecnomagia";

/** Ainda espera alguém. O que já está valendo segue até o fim sozinho. */
export const podeEncerrar = (c: Conjuracao): boolean => ["teste", "resposta", "dano", "destino", "item", "saida"].includes(faseDe(c)) || pedeOVeredito(c);

/** O que o narrador conta quando a magia pega. */
export function oQueContar(c: Conjuracao): string {
  const m = magiaDoCombate(c.magia);
  if (!m || c.tipo !== "conjurar" || (c.teste && c.resposta && !funcionou(c))) return "";
  return textoDe(c.emObjeto ? m.noObjeto?.conte : m.conte, c.escolha, { nivel: c.vertente });
}

/** Quem escolhe na etapa do item: no Desarme, quem atacou; no Grito, quem o sofreu. */
export const quemEscolhe = (c: Conjuracao): Lutador => (c.magia === DESARMAR ? c.de : c.para ?? c.de);

/** Metros até o alvo parar, no nível empregado. */
export const alcanceDoEmpurrao = (c: Conjuracao): number =>
  Math.max(0, (c.magia === TELECINESE ? noNivel(magiaDoCombate(TELECINESE)!, c.nivel).metros ?? 5 : c.magia === "energetica_laco_magnetico" && c.escolha > 0 ? 3 : (c.para && (magiaDoCombate(c.magia)?.empurra ?? magiaDoCombate(c.magia)?.metros)) || 0) - c.freio);

const NOME_DA_CONDICAO: Record<string, string> = { atordoado: "Atordoado", ofuscado: "Ofuscado", caido: "Caído", surdo: "Surdo", sangrando: "Sangrando", lento: "Lento", cego: "Cego", envenenado: "Envenenado", agarrado: "Agarrado" };
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A frase do resultado: o que a mesa inteira lê. */
export function fraseDe(c: Conjuracao): string {
  const m = magiaDoCombate(c.magia);
  if (!m) return "";
  const quem = c.para?.nome ?? "", pegou = funcionou(c), op = c.escolha, soma = somaDosDados(c);
  if (c.testada === "Sobressalto") return `${quem} saiu a tempo`;
  if (c.tipo === "repetir") return `${m.nome} ${pegou ? "termina" : "continua"}${c.fim?.dano ? `, e ${quem} sofre ${c.fim.dano}` : ""}`;
  if (c.tipo === "sofrer") return `${m.nome} fere ${quem}`;
  if (c.tipo === "atingir" && c.magia === TROCA) return pegou ? `${quem} troca de lugar` : `${quem} resistiu, e ninguém sai do lugar`;
  if (c.magia === DESARMAR && pegou) { const item = c.itens?.find((x) => x.id === c.item)?.nome; return item ? `${quem} solta ${item}` : `${quem} solta um item`; }
  if (c.tipo === "atingir" || (c.tipo === "pisar" && (m.condicao || m.arde))) {
    const { condicao, pa } = sofreu(c);
    if (c.tipo === "atingir" && pegou && !m.golpe && m.sofre) return `${quem} ${textoDe(m.sofre, op, { nivel: c.vertente })}${m.fonte && c.alvo ? ` ${c.alvo}` : ""}`;
    const tem = [c.fim?.dano ? `sofre ${c.fim.dano}` : "", condicao ? `fica ${NOME_DA_CONDICAO[condicao.slug] ?? condicao.slug}` : "", pa ? `perde ${pa} PA no próximo turno` : "", pegou && m.semReacao ? "fica sem Reações" : ""].filter(Boolean);
    return [quem, tem.length > 1 ? `${tem.slice(0, -1).join(", ")} e ${tem[tem.length - 1]}` : tem[0] ?? (c.testada === "Bloquear" ? "bloqueou" : m.arsenal && c.testada === "Esquivar" ? "esquivou" : "resistiu")].join(" ");
  }
  if (c.tipo === "pisar") {
    if (c.magia === "material_armadilha" && op === 0) return pegou ? `${quem} fica Agarrado` : `${quem} escapou da garra`;
    return pegou ? `${quem} fica Caído` : `${quem} se manteve de pé`;
  }
  if (c.teste && !pegou) return m.golpe && c.fim?.dano ? `${quem} resistiu e sofre ${c.fim.dano}` : c.teste === "Tecnomagia" ? m.falha ?? "O sensor continua normal" : c.testada === "Bloquear" ? `${quem} bloqueou` : c.testada === "Esquivar" ? `${quem} esquivou` : `${quem} resistiu`;
  if (c.naAcao?.laplace) return `${quem} ${c.naAcao.laplace.modo === "antecipa" ? "age antes" : "refaz o teste"}`;
  if (c.naAcao?.faltou) return `${quem} não tem o PA a mais, e a ação falha`;
  // Granada que saiu do ponto: é isso que a mesa precisa ouvir.
  if (c.jogada?.desvio) return `${m.nome} desviou ${c.jogada.desvio} m`;
  if (m.arsenal === "Instalar") return `${m.nome} no lugar`;
  if (m.arsenal && m.todos && c.tipo === "conjurar" && !m.dura) return c.atingidos?.length ? `${m.nome} pega ${c.atingidos.length} ${c.atingidos.length > 1 ? "alvos" : "alvo"}` : `${m.nome} não pega ninguém`;
  if (c.magia === ARRANQUE) return c.para ? `${quem} recebe o impacto` : `Avanço ${c.metros ?? 0} m`;
  if (c.magia === PROPULSAO) return `Salto ${c.metros ?? 0} m`;
  if (c.magia === ESFERAS) return `${c.esferas} esferas suspensas`;
  if (c.magia === BARREIRA) return `${c.lugar?.forma === "domo" ? "O domo" : "A parede"} bloqueia passagem e visão`;
  if (c.porta) return `A porta ${c.porta.abrir ? "abre" : "fecha"} sozinha`;
  if (c.magia === "sinaptica_sonda" && op === 0) return c.fim ? `${c.dispositivos.length} ${c.dispositivos.length === 1 ? "dispositivo" : "dispositivos"} em 15 m` : "Dispositivos em 15 m";
  if (m.cura) return `+${soma} PV`;
  if (m.recupera) return `${quem} recupera ${soma} ${m.recupera.o}`;
  if (m.quantidade) return m.quantidade.de === "pv" ? `${quem} recupera ${2 * (c.quantidade ?? 0)} PV` : `${quem} recebe ${c.quantidade ?? 0} de Mana temporária`;
  if (c.magia === "material_consertar") return `+${soma} ${c.emObjeto || op === 0 ? "PD" : "MIT"}`;
  if (c.emObjeto && m.noObjeto) return m.noObjeto.efeito;
  if (c.magia === "energetica_revestimento" && c.arma) return `Revestimento ${m.escolhas![op]?.nome.toLowerCase()} em ${c.arma.nome}`;
  if (c.magia === TELECINESE && c.para) return `${quem} é deslocado ${c.metros ?? alcanceDoEmpurrao(c)} m`;
  if (c.para && m.sofre) {
    if (c.freio > 0 && alcanceDoEmpurrao(c) === 0 && op > 0) return `${quem} não sai do lugar`;
    if (m.foco && c.alvo) return `${quem} só presta atenção em ${c.alvo}`;
    return `${quem} ${textoDe(m.sofre, op, { nivel: c.vertente })}${m.presenca && c.alvo ? ` ${c.alvo}` : ""}`;
  }
  return maiuscula(textoDe(m.efeito, op, { nivel: c.vertente }));
}

/** Uma área é uma coisa só: quem foi atingido junto fecha e abre junto. */
export const chaveDaFaixa = (c: Conjuracao): string => c.grupo ?? c.id;
/** O que falta, em poucas palavras, para a aba de uma magia guardada. */
export function oQueFalta(cs: readonly Conjuracao[]): string {
  const [c] = cs, f = faseDe(c), quem = c.para?.nome ?? c.de.nome;
  if (cs.length > 1 && (f === "teste" || f === "resposta")) return `${cs.length} alvos resistem`;
  if (f === "teste") return `${quem} resiste`;
  if (f === "resposta") return `${quem} testa ${c.testada}`;
  if (f === "dano") return `${c.de.nome} rola o dano`;
  if (f === "destino") return `${c.de.nome} escolhe para onde levar`;
  if (f === "item") return c.magia === DESARMAR ? `${c.de.nome} escolhe o item` : `${quem} escolhe o que perde`;
  if (f === "saida") return `${quem} sai do lugar`;
  if (f === "freio") return `${quem} vai recuar`;
  return c.teste === "Tecnomagia" ? "O sensor aceita?" : fraseDe(c);
}

/** Falta alguém da mesma área testar: o dano espera. */
export const esperaOsOutros = (c: Conjuracao, todas: readonly Conjuracao[]): boolean => !!c.grupo && todas.some((x) => x.grupo === c.grupo && x.id !== c.id && ["teste", "resposta", "liberar", "saida"].includes(faseDe(x)));
/** A Troca já foi paga, mas ainda falta alguém testar: ninguém saiu do lugar. */
export const trocaEspera = (c: Conjuracao, todas: readonly Conjuracao[]): boolean => c.magia === TROCA && c.tipo === "conjurar" && !!c.fim && !c.desfeita && !!c.atingidos?.length && trocou(c, todas) === null;
/** A Troca só acontece quando todos os testes acabaram e ninguém resistiu. `null` = ainda falta. */
export function trocou(c: Conjuracao, todas: readonly Conjuracao[]): boolean | null {
  const deles = todas.filter((x) => x.grupo === c.id);
  if (deles.some((x) => x.desfeita || x.cancelada || faseDe(x) === "encerrada")) return false;
  return (c.atingidos?.length ?? 0) > deles.filter((x) => x.fim).length ? null : deles.every(funcionou);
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
