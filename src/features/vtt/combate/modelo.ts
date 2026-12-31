/**
 * Combate — regras de turno, PA e deslocamento. Puro: sem React, sem
 * rede. O cliente aplica o comando na hora e o servidor aplica o MESMO
 * comando sobre o estado gravado; por isso tudo passa por
 * `aplicarComando`.
 *
 * Decisões: `docs/product/ESTUDO_COMBATE.md`. As que mandam aqui:
 *  · Ninguém declara. Gastar o 3º PA é o que faz o turno ser lento, e
 *    nada é travado: a mesa pode sempre gastar, devolver e desfazer.
 *  · Vários turnos abertos ao mesmo tempo. Agir abre o próprio turno e
 *    não fecha o de ninguém; passar a janela ou a rodada fecha todos.
 *  · Depois de encerrar, confirmar outra ação reabre.
 */

import { FANTASMA, FIO, IMPULSO, SINTONIA } from "./arsenalNoMapa";
import { recuperaFantasma } from "./familias";
import { type Efeito, type MudancaDeEfeito, efeitoNovo, por, semEfeito, vencer } from "./efeitos";
import { GAIOLA, MANADA, MARIONETE, REDLINE, ULTIMO_CICLO } from "./magias";
import { ESTADO_LIMPO, comQueda, deslocamento, espelhar, estaForaDeAcao, marcaNova, movimentoDaQueda, nomeDaQueda, type Maquina, type Espelho, type EstadoDoCorpo, type Marca, type MudancaDeEstado, type Pedido, type Postura, type Queda, type ResultadoDoFim } from "./estado";
import { type ItemSolto, desvencer, reabrirPrazos, vencerPrazos } from "./prazos";

/** O alvo pode tentar de novo, com vantagem ou por causa disto, se sofreu dano. */
export const COM_DOR: readonly string[] = [GAIOLA, MANADA, MARIONETE];

export type Lado = "pj" | "pn";
export type Janela = "rapidos" | "lentos";
/** O que o PN faz sozinho quando é atacado; "escolho" sempre para no narrador. */
export type DefesaPreferida = "esquivar" | "bloquear" | "aparar" | "escolho";
export const DEFESAS_PREFERIDAS: readonly DefesaPreferida[] = ["esquivar", "bloquear", "aparar", "escolho"];
export type ModoCena = "combate" | "emboscada" | "tregua";

/** Um token no combate. O `id` é o do token. */
export interface Participante {
  id: string;
  nome: string;
  lado: Lado;
  /** PA da rodada e quantos já foram gastos nela. */
  paTotal: number;
  paGasto: number;
  /**
   * Janelas em que já fechou um turno. O gatilho
   * `vtt_expire_compromised_region` do banco lê este campo para saber
   * que o turno de alguém acabou.
   */
  agiuEm: Janela[];
  /** A janela do primeiro turno já encerrado: o que vier depois é o segundo, e só há um por rodada. */
  fragmentouEm: Janela | null;
  /** Encerrou o primeiro turno e ninguém agiu desde então: agir de novo é o mesmo turno, reaberto. */
  reabre: boolean;
  encerrou: boolean;
  /** Inconsciente, fora da cena… */
  incapaz?: { motivo: string } | null;
  /** Turno aberto. Vários podem estar ao mesmo tempo. */
  aberto: boolean;
  reacoesTotal: number;
  reacoesGastas: number;
  defesaPreferida: DefesaPreferida;
  /** Metros de um Andar (10 + Corpo). */
  desloc: number;
  mov: Deslocamento | null;
  /** Correu neste turno: –1 em ataques à distância. */
  correu: boolean;
  /** Metros andados na rodada. */
  andou: number;
  /** Condições, Colapso, Postura e o resto que não é turno. */
  estado: EstadoDoCorpo;
}

export interface EstadoTrilha {
  modo: ModoCena;
  rodada: number;
  janela: Janela;
  /** Quem agiu por último e segue com o turno aberto. O banco também lê. */
  agindoId: string | null;
  /** Na emboscada, qual lado surpreendeu; a trégua guarda, para voltar a ela. */
  ladoSurpresa: Lado | null;
  /** Os PN rolam a própria defesa na hora. */
  defesaAutomatica: boolean;
  /** O resultado vai direto para a mesa, sem passar pelo narrador. */
  liberacaoAutomatica: boolean;
  participantes: Participante[];
  /** O que as magias deixaram valendo. */
  efeitos: Efeito[];
  /** A janela do fim da rodada está aberta, com o que já foi resolvido nela. */
  fim: ResultadoDoFim[] | null;
}

/** `magia`: Arranque, Propulsão ou um empurrão. Quem cobra é a magia. */
export type FormaDeMover = "andar" | "correr" | "manobrar" | "saltar" | "esconder" | "magia";

/** Deslocamento usado neste turno. `null`/ausente = ainda não se deslocou. */
export interface Deslocamento {
  /** Quantas vezes já se deslocou no turno: cada repetição custa +1 PA. */
  vezes: number;
  /** Metros que sobraram do último, para usar sem gastar PA. */
  sobra: number;
  /** Metros que o último dava — só para desenhar a barrinha. */
  total: number;
  forma: "andar" | "correr";
}

/** Sem ficha ligada: o valor do livro para Corpo 0. */
export const DESLOC_PADRAO = 10;
/** Salto horizontal com impulso, por Corpo (cap. 16). */
const SALTO = [1, 2, 3, 4, 5, 6];
/** Teto de PA de quem encerrou um turno nos rápidos ou está na emboscada. */
export const PA_RAPIDO = 2;

export type ComandoCombate =
  | { t: "pa"; id: string; gasto: number }
  | { t: "reacoes"; id: string; gastas: number }
  /** `inteiro`: não entra na ação sem custo do Último Ciclo. */
  | { t: "acao"; id: string; pa: number; inteiro?: true }
  /** `impulso`: contrariou a Manada, que cobra 1 PA a mais. */
  | { t: "mover"; id: string; metros: number; forma?: FormaDeMover; impulso?: string }
  | { t: "encerrar"; id: string }
  | { t: "lentos" } | { t: "rapidos" } | { t: "rodada" } | { t: "tregua" } | { t: "retomar" }
  | { t: "chave"; qual: "defesa" | "liberacao"; ligada: boolean }
  | { t: "preferida"; id: string; defesa: DefesaPreferida }
  /** Só o narrador: esta pessoa é uma máquina. */
  | { t: "maquina"; id: string; maquina: Maquina | null }
  /** Só o servidor manda estes dois, junto do ataque a que pertencem. */
  | { t: "reagir"; id: string; vezes?: number }
  | { t: "devolverAcao"; id: string; pa: number; fecha: boolean; /** O deslocamento de antes, se a ação era um. */ mov?: Deslocamento | null }
  /** Magias: de quem conjurou, de quem recebeu ou do narrador. Da tela, `porEfeito` só desfaz o que ela tirou. */
  | { t: "porEfeito"; efeito: Efeito }
  | { t: "mudarEfeito"; efeitoId: string; mudar: MudancaDeEfeito }
  /** `volta`: o que ele tinha encerrado volta. */
  | { t: "tirarEfeito"; efeitoId: string; volta?: true }
  /** 1 PA para assumir, trocar ou encerrar. */
  | { t: "postura"; id: string; qual: Postura | null }
  /** `pa` 0 desiste do que estava guardado e devolve os PA. */
  | { t: "preparar"; id: string; pa: number }
  /** O gatilho aconteceu: 1 Reação abre o turno só com os PA guardados. */
  | { t: "gatilho"; id: string }
  | { t: "marca"; id: string; marca: Marca }
  | { t: "tirarMarca"; id: string; marcaId: string }
  | { t: "mudarEstado"; id: string; mudar: MudancaDeEstado }
  /** `id` age em `alvo`, e a mesa do narrador escreve na ficha dele. */
  | { t: "pedir"; id: string; alvo: string; pa: number; pedido: Pedido }
  | { t: "conter"; id: string; alvo: string; pa: number }
  | { t: "abrirFim" } | { t: "fecharFim" }
  /** Só o servidor: a ficha mudou, alguém testou o Colapso, um pedido foi atendido. */
  | { t: "espelhar"; id: string; espelho: Espelho }
  | { t: "queda"; id: string; queda: Queda }
  /** Só o servidor: `por` causou dano em `id`, e talvez já uma condição. `nova`: ela não existia antes. `volta`: ela acaba no fim do próximo turno e volta a este nível. */
  | { t: "ferir"; id: string; por: string; condicao?: string; nova?: boolean; volta?: number }
  /** Só o servidor: sofreu dano, e uma magia que o prende pode ser testada de novo com vantagem. */
  | { t: "doeu"; id: string }
  /** Só o servidor: sem Reações até abrir um turno. `por`: a magia que causou. `desde`: antes desta rodada, abrir turno não devolve. */
  | { t: "semReacao"; id: string; por: string; desde: number }
  | { t: "comReacao"; id: string; por: string }
  /** Manada: 1 PA, e a mesa do narrador leva a pessoa para perto da fonte. */
  | { t: "atrair"; id: string }
  /** Só o servidor: o item saiu da mão. */
  | { t: "soltar"; id: string; item: ItemSolto }
  /** Revenant: 1 Reação e as armas no chão voltam à mão, sem passar por ninguém. */
  | { t: "chamar"; id: string; pecas: string[] }
  /** Brasa: 1 PA e a lâmina fica em chamas. */
  | { t: "acender"; id: string; arma: { id: string; nome: string } }
  /** Frenesi: já andou os 3 m; o próximo ataque com a outra lâmina ganha +1. */
  | { t: "impulso"; id: string; contra: string }
  | { t: "atendido"; id: string; pedidoId: string }
  | { t: "resolverFim"; resultados: ResultadoDoFim[] }
  /** Desfazer de um participante: volta exatamente ao que era. */
  | { t: "restaurar"; rodada: number; participante: Participante };

/** Comandos que mexem no relógio da mesa ou nos PN — só do narrador. */
export function ehDoNarrador(c: ComandoCombate): boolean {
  return c.t === "lentos" || c.t === "rapidos" || c.t === "rodada" || c.t === "tregua" || c.t === "retomar"
    || c.t === "chave" || c.t === "preferida" || c.t === "maquina" || c.t === "abrirFim" || c.t === "fecharFim";
}
export const ehDeEfeito = (c: ComandoCombate): c is Extract<ComandoCombate, { t: "porEfeito" | "mudarEfeito" | "tirarEfeito" }> =>
  c.t === "porEfeito" || c.t === "mudarEfeito" || c.t === "tirarEfeito";
/** O que também se manda sem combate, além das magias que duram. */
export const valeSemCombate = (c: ComandoCombate): c is Extract<ComandoCombate, { t: "postura" | "marca" | "tirarMarca" | "mudarEstado" }> =>
  c.t === "postura" || c.t === "marca" || c.t === "tirarMarca" || c.t === "mudarEstado";
export function alvoDoComando(c: ComandoCombate): string | null {
  return c.t === "restaurar" ? c.participante.id : "id" in c ? c.id : null;
}

const limitar = (v: number, max: number) => Math.min(max, Math.max(0, Math.trunc(Number.isFinite(v) ? v : 0)));

// ── Leitura ─────────────────────────────────────────────────────────

/** Na emboscada, quem foi surpreendido não age na primeira rodada. */
export function surpreso(e: EstadoTrilha, p: Participante): boolean {
  return e.modo === "emboscada" && !!e.ladoSurpresa && p.lado !== e.ladoSurpresa;
}

/** PA que valem agora: 2 na emboscada e no segundo turno de quem já agiu nos rápidos. */
export function tetoDePa(e: EstadoTrilha, p: Participante): number {
  if (surpreso(e, p)) return 0;
  if (p.estado.limite !== null) return Math.min(p.estado.limite, p.paTotal);
  // Envenenado: 1 PA a menos.
  const total = Math.max(0, p.paTotal - (p.estado.cond.envenenado ? 1 : 0));
  return e.modo === "emboscada" || (p.fragmentouEm === "rapidos" && !p.reabre) ? Math.min(PA_RAPIDO, total) : total;
}
export function saldoDePa(e: EstadoTrilha, p: Participante): number {
  return Math.max(0, tetoDePa(e, p) - p.paGasto);
}

/** Último Ciclo: uma ação de até 2 PA que não gasta nenhum. */
export const PA_DO_ULTIMO_CICLO = 2;
const pagaAte = (x: Efeito): number => (x.feito ? 0 : x.livre ?? (x.magia === ULTIMO_CICLO ? PA_DO_ULTIMO_CICLO : 0));
/** Último Ciclo, a Antecipação de Laplace ou o Substituir da Usurpação: a próxima ação não gasta PA. */
export const acaoSemCusto = (e: EstadoTrilha, id: string): Efeito | null => e.efeitos.find((x) => x.em === id && pagaAte(x) > 0) ?? null;
/** De quantos PA pode ser essa ação. */
export const paSemCusto = (e: EstadoTrilha, id: string): number => { const x = acaoSemCusto(e, id); return x ? pagaAte(x) : 0; };
/** O que dá para gastar na próxima ação. */
export const paDaProximaAcao = (e: EstadoTrilha, p: Participante): number => Math.max(saldoDePa(e, p), paSemCusto(e, p.id));
/** `null`: a ação custa o de sempre. */
function semCusto(e: EstadoTrilha, id: string, pa: number): EstadoTrilha | null {
  const x = pa > 0 && pa <= paSemCusto(e, id) ? acaoSemCusto(e, id) : null;
  // A máquina do Último Ciclo ainda para; as outras ações acabam aqui.
  return x && { ...e, efeitos: x.livre ? e.efeitos.filter((q) => q !== x) : e.efeitos.map((q) => (q === x ? { ...x, feito: true } : q)) };
}

/** A ação saiu de graça: o que a pagou, como estava antes, para voltar se ela for cancelada. */
export function cicloUsado(antes: EstadoTrilha, depois: EstadoTrilha, id: string): Efeito | null {
  const x = acaoSemCusto(antes, id);
  return x && !depois.efeitos.some((q) => q.id === x.id && !q.feito) ? x : null;
}

export const encerrouTurno = (p: Participante): boolean => !p.aberto && p.encerrou;
/** Encerrou o primeiro turno com PA sobrando: ainda pode voltar nesta rodada. */
export const guardouPa = (p: Participante): boolean => !p.aberto && !p.encerrou && p.fragmentouEm !== null;

/** Um traço por PA na placa: já gasto (ou fora do teto), guardado para o gatilho ou livre. */
export function segmentosDaPlaca(e: EstadoTrilha, p: Participante): ("gasto" | "guardado" | null)[] {
  const mostra = e.modo === "emboscada" ? Math.min(PA_RAPIDO, p.paTotal) : p.paTotal;
  const teto = tetoDePa(e, p);
  return Array.from({ length: mostra }, (_, i) => (i < p.paGasto && i >= p.paGasto - (p.estado.preparado ?? 0) ? "guardado" : i < p.paGasto || i >= teto ? "gasto" : null));
}

export function reacoesRestantes(p: Participante): number {
  return p.estado.semReacao?.length ? 0 : Math.max(0, p.reacoesTotal - p.reacoesGastas);
}

/** Toda defesa feita sem gastar Reação (cap. 21, Defesa sem Reação). Não acumula. */
export const SEM_REACAO = -2;

// ── Deslocamento ────────────────────────────────────────────────────

/** Metros de um Andar agora, com as condições. */
export const andarDe = (p: Participante): number => deslocamento(p.estado, p.desloc);

/** Quem caiu se move sem gastar PA. A máquina do Último Ciclo ainda usa a ação dela. */
const caidoAndando = (p: Participante): boolean => estaForaDeAcao(p.estado) && !p.estado.maquina;

export interface CustoDeMover {
  nome: string;
  pa: number;
  /** Quantos deslocamentos novos este movimento consome (0 = só a sobra). */
  usos: number;
  sobra: number;
  corre: boolean;
  /** Até que metro do caminho é a sobra, e até onde ainda é Andar (daí em diante, Correr). */
  ateSobra: number;
  ateAndar: number;
  aviso?: string;
}

/** O motivo de quem não age. */
export const incapazPor = (e: EstadoDoCorpo): { motivo: string } | null => (estaForaDeAcao(e) ? { motivo: nomeDaQueda(e) } : null);

export const AVISO_CORRER = "–1 em ataques à distância neste turno";

/** Arrastar o token: anda até onde dá, depois corre. A sobra do último deslocamento vem primeiro. */
export function custoDeMover(p: Participante, metros: number): CustoDeMover {
  const n = Math.max(0, Math.round(metros));
  const a = andarDe(p);
  if (caidoAndando(p)) {
    // Quem caiu se move sem gastar PA nem abrir turno; quem é levado, também.
    const como = movimentoDaQueda(p.estado), resta = p.mov?.sobra ?? a;
    return { nome: como ?? "Deslocar", pa: 0, usos: 0, sobra: Math.max(0, resta - n), corre: false, ateSobra: como ? resta : Infinity, ateAndar: Infinity, ...(como && n > resta ? { aviso: `Até ${a} m por turno` } : {}) };
  }
  const sobra = p.mov?.sobra ?? 0;
  const pa = 1 + (p.mov?.vezes ?? 0);
  const falta = n - sobra;
  const marcos = { ateSobra: sobra, ateAndar: sobra + a };
  if (falta <= 0) {
    return { nome: p.mov?.forma === "correr" ? "Correr" : "Andar", pa: 0, usos: 0, sobra: -falta, corre: false, ateSobra: sobra, ateAndar: Infinity };
  }
  if (!a) return { nome: "Andar", pa, usos: 1, sobra: 0, corre: false, ...marcos, aviso: "Deslocamento 0" };
  if (falta <= a) return { nome: "Andar", pa, usos: 1, sobra: a - falta, corre: false, ...marcos };
  if (falta <= 2 * a) return { nome: "Correr", pa, usos: 1, sobra: 2 * a - falta, corre: true, ...marcos, aviso: AVISO_CORRER };
  return { nome: "Deslocar-se 2 vezes", pa: 2 * pa + 1, usos: 2, sobra: 0, corre: true, ...marcos, aviso: "A segunda vez custa 1 PA a mais" };
}

export interface OpcaoDeMover {
  forma: FormaDeMover;
  nome: string;
  sub: string;
  pa: number;
  /** Longe demais para este jeito de se mover. */
  longe: boolean;
  /** Por que não dá, com o alcance de quem se move. */
  motivo?: string;
}

/** As linhas do menu do chão, para um ponto a `metros` de distância. `semTerreno`: os metros sem o custo do terreno difícil, que Manobrar e Saltar ignoram. */
export function opcoesDeMover(p: Participante, metros: number, semTerreno = metros): OpcaoDeMover[] {
  const n = Math.round(metros), direto = Math.round(semTerreno);
  const a = andarDe(p);
  const sobra = p.mov?.sobra ?? 0;
  const pa = 1 + (p.mov?.vezes ?? 0);
  const salto = SALTO[Math.min(SALTO.length - 1, Math.max(0, p.desloc - 10))];
  const livre = sobra > 0 && n <= sobra;
  const op = (forma: FormaDeMover, nome: string, sub: string, custo: number, cabe: boolean, alcance = ""): OpcaoDeMover =>
    ({ forma, nome, sub, pa: custo, longe: !cabe || n < 1, ...(cabe ? {} : { motivo: a || forma === "saltar" ? `Longe demais: ${alcance}` : "Seu deslocamento está em 0" }) });
  return [
    op("andar", "Andar", livre ? `Restam ${sobra} m do último` : `Até ${a} m`, livre ? 0 : pa, n <= a + sobra, `você anda até ${a + sobra} m`),
    n > 2 * a + sobra
      ? op("correr", "Correr 2 vezes", "A segunda custa 1 PA a mais", 2 * pa + 1, n <= 4 * a + sobra, `você corre até ${4 * a + sobra} m`)
      : op("correr", "Correr", `Até ${2 * a} m, –1 nos tiros do turno`, pa, true),
    op("manobrar", "Manobrar", `Até ${a} m, ignora terreno difícil`, pa, direto <= a, `você manobra até ${a} m`),
    op("saltar", "Saltar", direto === salto + 1 ? "Um metro além, com teste de Mobilidade" : `Até ${salto} m com impulso, metade parado`, pa, direto <= salto + 1, `você salta até ${salto + 1} m, com teste`),
    op("esconder", "Esconder-se", `Até ${Math.floor(a / 2)} m, fora da vista`, 1, n <= Math.floor(a / 2), `assim você anda até ${Math.floor(a / 2)} m`),
  ];
}

/** O que muda no participante ao se mover deste jeito. */
function deslocar(p: Participante, metros: number, forma?: FormaDeMover): { pa: number; mov: Deslocamento | null; correu: boolean } {
  const a = andarDe(p);
  const vezes = p.mov?.vezes ?? 0;
  const sobraAntes = p.mov?.sobra ?? 0;
  if (forma === "magia") return { pa: 0, mov: p.mov, correu: false };
  if (caidoAndando(p)) return { pa: 0, mov: { vezes: 0, sobra: custoDeMover(p, metros).sobra, total: a, forma: "andar" }, correu: false };
  if (forma === "manobrar" || forma === "saltar") return { pa: 1 + vezes, mov: { vezes: vezes + 1, sobra: 0, total: a, forma: "andar" }, correu: false };
  if (forma === "esconder") return { pa: 1, mov: p.mov, correu: false };
  const c = custoDeMover(p, metros);
  // Escolher Correr no menu para um trecho que caberia em Andar.
  if (forma === "correr" && c.usos === 1 && !c.corre) {
    const n = Math.max(0, Math.round(metros));
    return { pa: c.pa, mov: { vezes: vezes + 1, sobra: 2 * a + sobraAntes - n, total: 2 * a, forma: "correr" }, correu: true };
  }
  if (c.usos === 0) return { pa: 0, mov: { ...p.mov!, sobra: c.sobra }, correu: false };
  return {
    pa: c.pa,
    mov: { vezes: vezes + c.usos, sobra: c.sobra, total: c.corre ? 2 * a : a, forma: c.corre ? "correr" : "andar" },
    correu: c.corre,
  };
}

// ── Transições ──────────────────────────────────────────────────────

const LIMPO_NA_RODADA = { paGasto: 0, fragmentouEm: null, reabre: false, encerrou: false, aberto: false, reacoesGastas: 0, mov: null, correu: false, andou: 0 } as const;

/** Quem age ou encerra não desfaz mais a recarga de antes. */
const semRecibo = (p: Participante): Participante => (p.estado.recarga ? { ...p, estado: { ...p.estado, recarga: null } } : p);

function trocar(e: EstadoTrilha, id: string, f: (p: Participante) => Participante): EstadoTrilha {
  return { ...e, participantes: e.participantes.map((p) => (p.id === id ? f(p) : p)) };
}

/** Ação confirmada: o turno abre (ou reabre), sem fechar o de ninguém. Quem tinha encerrado antes só volta em outro turno, com o deslocamento do zero. */
function abrir(e: EstadoTrilha, id: string): EstadoTrilha {
  // O que durava até o próximo turno desta pessoa acaba aqui.
  const abre = e.participantes.some((p) => p.id === id && !p.aberto), novo = abre && e.efeitos.some((x) => x.ateAbrir === id || (x.magia === SINTONIA && x.de === id) || (x.magia === FANTASMA && x.em === id));
  if (abre && e.participantes.some((p) => p.id === id && p.estado.marcas.some((m) => m.noInicio))) e = noEstado(e, id, (x) => ({ marcas: x.marcas.filter((m) => !m.noInicio) }));
  if (abre && e.participantes.some((p) => p.id === id && p.estado.semReacao?.some((m) => m.desde <= e.rodada))) e = noEstado(e, id, (x) => comReacoes(x, (m) => m.desde > e.rodada));
  return {
    // A Sintonia pede um ataque por turno: a conta recomeça.
    ...e, agindoId: id, ...(novo ? { efeitos: recuperaFantasma(e.efeitos, id).filter((x) => x.ateAbrir !== id).map((x) => (x.magia === SINTONIA && x.de === id && x.feito ? { ...x, feito: false } : x)) } : {}),
    participantes: e.participantes.map((p) => (p.id === id ? { ...semRecibo(p), aberto: true, encerrou: false, ...(p.reabre ? { fragmentouEm: null, reabre: false, estado: reabrirPrazos(semRecibo(p).estado, e.rodada) } : {}) }
      : p.reabre ? { ...p, reabre: false, mov: null, correu: false } : p)),
  };
}

/** `guarda`: foi a pessoa que encerrou (ou a janela que passou), e o que sobrou de PA serve para um segundo turno. */
function fechar(e: EstadoTrilha, id: string, guarda = false): EstadoTrilha {
  const p = e.participantes.find((x) => x.id === id);
  if (!p) return e;
  const janela: Janela = e.janela === "lentos" || p.paGasto > PA_RAPIDO ? "lentos" : "rapidos";
  // Sem gastar nada não houve turno: a pessoa só passou a vez.
  const primeiro = guarda && !p.fragmentouEm && p.paGasto > 0, sobra = primeiro && saldoDePa(e, { ...p, fragmentouEm: janela, reabre: false }) > 0;
  const n = trocar(trocar(e, id, (x) => { const y = semRecibo(x), estado = vencerPrazos(y.estado, e.rodada, false); return estado === y.estado ? y : { ...y, estado }; }), id, (x) => ({
    ...x, aberto: false, encerrou: !sobra, reabre: primeiro,
    fragmentouEm: primeiro ? janela : x.fragmentouEm,
    agiuEm: x.agiuEm.includes(janela) ? x.agiuEm : [...x.agiuEm, janela],
    ...(x.estado.marcas.some((m) => m.noTurno) ? { estado: { ...x.estado, marcas: x.estado.marcas.filter((m) => !m.noTurno) } } : {}),
  }));
  const abertos = n.participantes.filter((x) => x.aberto);
  // Encerrou sem atacar quem estava sintonizado; e o Impulso de Abate é só deste turno.
  const perdeu = (x: Efeito) => (x.magia === SINTONIA && x.de === id && !x.feito) || (x.magia === IMPULSO && x.em === id);
  return { ...n, ...(n.efeitos.some(perdeu) ? { efeitos: n.efeitos.filter((x) => !perdeu(x)) } : {}), agindoId: n.agindoId === id ? abertos[abertos.length - 1]?.id ?? null : n.agindoId };
}

function fecharTodos(e: EstadoTrilha, guarda = false): EstadoTrilha {
  return e.participantes.filter((p) => p.aberto).reduce((s, p) => fechar(s, p.id, guarda), e);
}
/** Passou a janela: ninguém reabre mais o turno dos rápidos. */
const semReabrir = (e: EstadoTrilha): EstadoTrilha =>
  ({ ...e, participantes: e.participantes.map((p) => (p.reabre ? { ...p, reabre: false, mov: null, correu: false } : p)) });

const comReacoes = (e: EstadoDoCorpo, fica: (m: { por: string; desde: number; ate: number }) => boolean): Pick<EstadoDoCorpo, "semReacao"> => { const l = e.semReacao?.filter(fica); return { semReacao: l?.length ? l : undefined }; };
/** O que passa de uma rodada para a outra. */
const virarEstado = (e: EstadoDoCorpo, rodada: number): EstadoDoCorpo =>
  ({ ...e, ...(e.semReacao ? comReacoes(e, (m) => m.ate >= rodada) : {}), preparado: null, limite: null, leve: null, secundario: false, recarga: null, vencidas: [], marcas: e.marcas.filter((m) => m.ate >= rodada) });
const noEstado = (e: EstadoTrilha, id: string, mudar: (x: EstadoDoCorpo) => Partial<EstadoDoCorpo>): EstadoTrilha =>
  trocar(e, id, (p) => ({ ...p, estado: { ...p.estado, ...mudar(p.estado) } }));
/** O desfazer do turno devolve o que a pessoa pegou nele e não devolve à mão o que arrancaram dela depois. */
const juntarSoltos = (agora: EstadoDoCorpo, antes: EstadoDoCorpo): Pick<EstadoDoCorpo, "caidas" | "soltos"> =>
  ({ caidas: [...new Set([...antes.caidas, ...agora.soltos.map((s) => s.id)])], soltos: [...agora.soltos, ...antes.soltos.filter((s) => !agora.soltos.some((q) => q.id === s.id))] });
/** Sofreu dano: o próximo teste contra a magia que o prende tem o motivo. */
const comDor = (e: EstadoTrilha, id: string): EstadoTrilha =>
  (e.efeitos.some((x) => x.em === id && COM_DOR.includes(x.magia) && !x.ferido) ? { ...e, efeitos: e.efeitos.map((x) => (x.em === id && COM_DOR.includes(x.magia) ? { ...x, ferido: true as const } : x)) } : e);
const gastarPa = (e: EstadoTrilha, id: string, pa: number): EstadoTrilha =>
  (e.modo === "tregua" || !pa ? e : semCusto(e, id, pa) ?? abrir(trocar(e, id, (x) => ({ ...x, paGasto: limitar(x.paGasto + pa, x.paTotal) })), id));

/** Quantos PA a mais o Redline dá nesta rodada. */
export const doRedline = (e: EstadoTrilha, id: string): number => e.efeitos.filter((x) => x.magia === REDLINE && x.em === id && x.feito).length;
/** O PA a mais entra e sai junto com a magia. */
function acertarRedline(antes: EstadoTrilha, depois: EstadoTrilha): EstadoTrilha {
  if (antes.efeitos === depois.efeitos || ![...antes.efeitos, ...depois.efeitos].some((x) => x.magia === REDLINE)) return depois;
  return { ...depois, participantes: depois.participantes.map((p) => { const d = doRedline(depois, p.id) - doRedline(antes, p.id), total = Math.max(0, p.paTotal + d); return d ? { ...p, paTotal: total, paGasto: Math.min(p.paGasto, total) } : p; }) };
}
/** Ainda não agiu nesta rodada: o que vale no começo do turno ainda vale. */
export const naoAgiu = (p: Participante): boolean => !p.aberto && !p.encerrou && p.paGasto === 0 && p.agiuEm.length === 0;

/** Aplica um comando. Comando sem efeito devolve o MESMO objeto. */
export const aplicarComando = (e: EstadoTrilha, c: ComandoCombate): EstadoTrilha => acertarRedline(e, mudar(e, c));
function mudar(e: EstadoTrilha, c: ComandoCombate): EstadoTrilha {
  if (c.t === "lentos") return e.janela === "lentos" ? e : { ...semReabrir(fecharTodos(e, true)), janela: "lentos", agindoId: null, efeitos: vencer(e.efeitos, e.rodada, "rapidos") };
  if (c.t === "rapidos") return e.janela === "rapidos" ? e : { ...e, janela: "rapidos" };
  if (c.t === "rodada") {
    return {
      ...e, modo: e.modo === "emboscada" ? "combate" : e.modo, ladoSurpresa: null,
      rodada: e.rodada + 1, janela: "rapidos", agindoId: null, efeitos: vencer(e.efeitos, e.rodada, "lentos").map((x) => (x.magia === REDLINE && !x.feito ? { ...x, feito: true } : x)), fim: null,
      participantes: e.participantes.map((p) => ({ ...p, ...LIMPO_NA_RODADA, agiuEm: [], estado: virarEstado(vencerPrazos(p.aberto ? vencerPrazos(p.estado, e.rodada, false) : p.estado, e.rodada, true), e.rodada + 1) })),
    };
  }
  if (c.t === "abrirFim") return e.fim ? e : { ...fecharTodos(e), agindoId: null, fim: [] };
  if (c.t === "fecharFim") return e.fim ? { ...e, fim: null } : e;
  if (c.t === "resolverFim") return { ...e, fim: [...(e.fim ?? []), ...c.resultados] };
  if (c.t === "tregua") return e.modo === "tregua" ? e : { ...e, modo: "tregua" };
  if (c.t === "retomar") return e.modo === "tregua" ? { ...e, modo: e.ladoSurpresa ? "emboscada" : "combate" } : e;

  if (c.t === "chave") {
    const campo = c.qual === "defesa" ? "defesaAutomatica" : "liberacaoAutomatica";
    return e[campo] === c.ligada ? e : { ...e, [campo]: c.ligada };
  }

  if (c.t === "porEfeito") return { ...e, efeitos: por(e.efeitos, c.efeito) };
  if (ehDeEfeito(c)) {
    const x = e.efeitos.find((q) => q.id === c.efeitoId);
    if (!x) return e;
    // Sem Durabilidade ou sem Esferas, não sobra nada da magia.
    const novo = c.t === "mudarEfeito" ? { ...x, ...c.mudar } : null, acabou = !novo || novo.pd === 0 || novo.esferas === 0;
    return { ...e, efeitos: c.t === "tirarEfeito" && c.volta ? semEfeito(e.efeitos, x.id) : acabou ? e.efeitos.filter((q) => q !== x) : e.efeitos.map((q) => (q === x ? novo : q)) };
  }

  const id = alvoDoComando(c)!;
  const p = e.participantes.find((x) => x.id === id);
  if (!p) return e;
  if (c.t === "restaurar") {
    if (c.rodada !== e.rodada) return e;
    const n = trocar(e, id, (x) => ({ ...c.participante, nome: x.nome, lado: x.lado, incapaz: x.incapaz,
      // Condições, Colapso e Ferimentos são da ficha: o desfazer do turno não mexe neles.
      estado: { ...c.participante.estado, ...desvencer(x.estado, c.participante.estado), ...juntarSoltos(x.estado, c.participante.estado), ferido: x.estado.ferido, queda: x.estado.queda, delirio: x.estado.delirio, ferimentos: x.estado.ferimentos, pedidos: x.estado.pedidos, recarga: null } }));
    const agindo = c.participante.aberto ? id : e.agindoId === id ? null : e.agindoId;
    return { ...n, agindoId: agindo ?? n.participantes.filter((x) => x.aberto).pop()?.id ?? null };
  }
  if (c.t === "maquina") return JSON.stringify(p.estado.maquina ?? null) === JSON.stringify(c.maquina) ? e : trocar(e, id, (x) => {
    const { maquina: _m, ...resto } = x.estado, estado: EstadoDoCorpo = c.maquina ? { ...resto, maquina: c.maquina } : resto;
    return { ...x, estado, incapaz: x.incapaz ? { motivo: nomeDaQueda(estado) } : null };
  });
  if (c.t === "preferida") return p.defesaPreferida === c.defesa ? e : trocar(e, id, (x) => ({ ...x, defesaPreferida: c.defesa }));
  if (c.t === "reacoes") return trocar(e, id, (x) => ({ ...x, reacoesGastas: limitar(c.gastas, x.reacoesTotal) }));
  if (c.t === "postura") return p.estado.postura === c.qual ? e : gastarPa(noEstado(e, id, () => ({ postura: c.qual })), id, 1);
  if (c.t === "marca") return noEstado(e, id, (x) => ({ marcas: [...x.marcas.filter((m) => m.id !== c.marca.id), c.marca] }));
  if (c.t === "tirarMarca") return p.estado.marcas.some((m) => m.id === c.marcaId) ? noEstado(e, id, (x) => ({ marcas: x.marcas.filter((m) => m.id !== c.marcaId) })) : e;
  // Pegar do chão tira o marcador do mapa.
  if (c.t === "mudarEstado") return noEstado(e, id, (x) => ({ ...c.mudar, ...(c.mudar.caidas && x.soltos.length ? { soltos: (c.mudar.soltos ?? x.soltos).filter((s) => c.mudar.caidas!.includes(s.id)) } : {}) }));
  if (c.t === "chamar") {
    if (reacoesRestantes(p) < 1 || !p.estado.soltos.some((s) => c.pecas.includes(s.id))) return e;
    return trocar(e, id, (x) => ({ ...x, reacoesGastas: limitar(x.reacoesGastas + 1, x.reacoesTotal), estado: { ...x.estado, caidas: x.estado.caidas.filter((i) => !c.pecas.includes(i)), soltos: x.estado.soltos.filter((s) => !c.pecas.includes(s.id)) } }));
  }
  if (c.t === "acender") return gastarPa({ ...e, efeitos: por(e.efeitos, efeitoNovo({ id: `fio:${c.arma.id}`, magia: FIO, de: id, em: id, vertente: 0, arma: c.arma, texto: "até apagar" })) }, id, 1);
  if (c.t === "impulso") {
    const x = e.efeitos.find((q) => q.magia === IMPULSO && q.em === id && !q.feito);
    if (!x?.arma) return e;
    const marca = marcaNova({ id: `impulso:${x.id}`, nome: "Impulso de Abate", valor: 1, onde: "perto", contra: c.contra, arma: x.arma.id, ate: e.rodada, noTurno: true });
    return { ...noEstado(e, id, (y) => ({ marcas: [...y.marcas, marca] })), efeitos: e.efeitos.map((q) => (q === x ? { ...q, feito: true, usadoEm: e.rodada } : q)) };
  }
  if (c.t === "soltar") return noEstado(e, id, (x) => ({ caidas: [...x.caidas.filter((s) => s !== c.item.id), c.item.id], soltos: [...x.soltos.filter((s) => s.id !== c.item.id), c.item] }));
  if (c.t === "doeu") return comDor(e, id);
  if (c.t === "semReacao") return noEstado(e, id, (x) => ({ semReacao: [...(x.semReacao ?? []).filter((m) => m.por !== c.por), { por: c.por, desde: c.desde, ate: Math.max(c.desde, e.rodada + 1) }] }));
  if (c.t === "comReacao") return p.estado.semReacao?.some((m) => m.por === c.por) ? noEstado(e, id, (x) => comReacoes(x, (m) => m.por !== c.por)) : e;
  if (c.t === "ferir") return noEstado(comDor(e, id), id, (x) => {
    const slug = c.condicao, ferido = { por: c.por, rodada: e.rodada };
    if (!slug) return { ferido };
    return {
      ferido, ...(c.nova || !x.condDe[slug] ? { condDe: { ...x.condDe, [slug]: c.por } } : {}),
      // Se a condição já corria com prazo, ela recomeça a contar e volta para onde ia voltar.
      ...(c.volta !== undefined && x.cond[slug] ? { prazos: { ...x.prazos, [slug]: { desde: e.rodada, aberto: p.aberto, agiu: p.aberto || surpreso(e, p) || p.agiuEm.length > 0, volta: x.prazos[slug]?.volta ?? c.volta } } } : {}),
    };
  });
  if (c.t === "atendido") return noEstado(e, id, (x) => ({ pedidos: x.pedidos.filter((q) => q.id !== c.pedidoId) }));
  if (c.t === "queda") return trocar(e, id, (x) => { const estado = comQueda(x.estado, c.queda); return { ...x, estado, incapaz: incapazPor(estado) }; });
  if (c.t === "pedir" || c.t === "conter") {
    if (!e.participantes.some((x) => x.id === c.alvo)) return e;
    return gastarPa(noEstado(e, c.alvo, (x) => (c.t === "conter" ? { contido: e.rodada } : { pedidos: [...x.pedidos.filter((q) => q.id !== c.pedido.id), c.pedido] })), id, c.pa);
  }
  if (c.t === "espelhar") {
    const { estado, acordou, caiu } = espelhar(p.estado, c.espelho, p.lado === "pj", e.rodada);
    // O que andou de pé não conta no que se arrasta, nem o contrário.
    let n = trocar(e, id, (x) => ({ ...x, estado, incapaz: incapazPor(estado), ...(caiu || acordou ? { mov: null } : {}) }));
    if (caiu && p.aberto) n = fechar(n, id);
    // Quem caiu solta quem segurava; quem acorda só tem 1 PA até a rodada virar.
    if (acordou) n = trocar(n, id, (x) => ({ ...x, paGasto: 0, aberto: false, encerrou: false, estado: { ...x.estado, limite: 1 } }));
    return n;
  }
  // Na trégua ninguém tem turno: andar e agir não gastam nada.
  if (e.modo === "tregua") return e;
  if (c.t === "reagir") return reacoesRestantes(p) > 0 ? trocar(e, id, (x) => ({ ...x, reacoesGastas: limitar(x.reacoesGastas + (c.vezes ?? 1), x.reacoesTotal) })) : e;
  if (c.t === "devolverAcao") {
    const n = trocar(e, id, (x) => ({ ...x, paGasto: Math.max(0, x.paGasto - Math.max(0, Math.trunc(c.pa))), ...(c.fecha ? { aberto: false } : {}), ...(c.mov !== undefined ? { mov: c.mov } : {}) }));
    return c.fecha && n.agindoId === id ? { ...n, agindoId: n.participantes.filter((x) => x.aberto).pop()?.id ?? null } : n;
  }
  if (c.t === "preparar") {
    if (c.pa < 1) {
      const pa = p.estado.preparado;
      return pa === null ? e : abrir(noEstado(trocar(e, id, (x) => ({ ...x, paGasto: Math.max(0, x.paGasto - pa) })), id, () => ({ preparado: null })), id);
    }
    const pa = Math.min(Math.max(1, Math.trunc(c.pa)), Math.max(0, p.paTotal - p.paGasto));
    if (!pa || p.estado.preparado !== null) return e;
    return fechar(noEstado(gastarPa(e, id, pa), id, () => ({ preparado: pa })), id);
  }
  if (c.t === "gatilho") {
    const pa = p.estado.preparado;
    if (pa === null) return e;
    const n = trocar(e, id, (x) => ({ ...x, paGasto: Math.max(0, x.paGasto - pa), reacoesGastas: limitar(x.reacoesGastas + 1, x.reacoesTotal), mov: null, correu: false,
      // É o segundo turno da rodada: não dá para guardar PA de novo.
      fragmentouEm: x.fragmentouEm ?? "lentos", estado: { ...x.estado, preparado: null, limite: x.paGasto } }));
    return abrir(n, id);
  }
  if (c.t === "atrair") return e.efeitos.some((x) => x.magia === MANADA && x.em === id && x.escolha === 1) && p.estado.puxado !== e.rodada ? gastarPa(noEstado(e, id, () => ({ puxado: e.rodada })), id, 1) : e;
  if (c.t === "encerrar") return fechar(e, id, true);
  if (c.t === "pa") {
    const gasto = limitar(c.gasto, p.paTotal);
    const n = trocar(e, id, (x) => ({ ...semRecibo(x), paGasto: gasto }));
    return gasto > p.paGasto ? abrir(n, id) : n;
  }
  const deGraca = c.t === "acao" && !c.inteiro ? semCusto(e, id, c.pa) : null;
  if (deGraca) return deGraca;
  if (c.t === "acao") return abrir(trocar(e, id, (x) => ({ ...x, paGasto: limitar(x.paGasto + c.pa, x.paTotal) })), id);
  const d = deslocar(p, c.metros, c.forma), caido = caidoAndando(p), contra = c.impulso && !caido ? e.efeitos.find((x) => x.id === c.impulso && x.em === id && x.magia === MANADA) : undefined;
  if (contra) {
    // O deslocamento custa 1 PA a mais; o dano, uma vez por rodada, quem rola é a mesa do narrador.
    d.pa += 1;
    if (contra.usadoEm !== e.rodada) e = { ...e, efeitos: e.efeitos.map((x) => (x === contra ? { ...x, usadoEm: e.rodada, deve: { rodada: e.rodada, dado: "1d4" } } : x)) };
  }
  const andou = caido ? null : semCusto(e, id, d.pa);
  if (andou) { e = andou; d.pa = 0; }
  return (andou || caido ? (x: EstadoTrilha) => x : (x: EstadoTrilha) => abrir(x, id))(trocar(e, id, (x) => ({
    ...x, paGasto: limitar(x.paGasto + d.pa, x.paTotal), mov: d.mov, correu: x.correu || d.correu, andou: x.andou + Math.max(0, Math.round(c.metros)),
  })));
}

// ── Começo ──────────────────────────────────────────────────────────

export interface QuemEntra {
  id: string;
  nome: string;
  lado: "pj" | "pn" | "neutro";
  incapaz?: { motivo: string } | null;
  paTotal?: number;
  paGasto?: number;
  reacoesTotal?: number;
  desloc?: number;
  estado?: Partial<EstadoDoCorpo>;
}

export function participanteNovo(t: QuemEntra): Participante {
  return {
    id: t.id, nome: t.nome, lado: t.lado === "pj" ? "pj" : "pn",
    paTotal: Math.max(0, Math.trunc(t.paTotal ?? 3)), paGasto: Math.max(0, Math.trunc(t.paGasto ?? 0)),
    agiuEm: [], fragmentouEm: null, reabre: false, encerrou: false, incapaz: t.incapaz ?? null,
    aberto: false, reacoesTotal: Math.max(0, Math.trunc(t.reacoesTotal ?? 1)), reacoesGastas: 0,
    defesaPreferida: "esquivar",
    desloc: Math.max(0, Math.trunc(t.desloc ?? DESLOC_PADRAO)), mov: null, correu: false, andou: 0, estado: { ...ESTADO_LIMPO, ...t.estado },
  };
}

/** O que acontece sozinho na mesa: escolhido antes de começar, mudado a qualquer hora. */
export type ChavesDoCombate = Pick<EstadoTrilha, "defesaAutomatica" | "liberacaoAutomatica">;

export function comecarCombate(quem: readonly QuemEntra[], surpreende: Lado | null, chaves?: ChavesDoCombate): EstadoTrilha {
  return {
    modo: surpreende ? "emboscada" : "combate", rodada: 1, janela: "rapidos",
    agindoId: null, ladoSurpresa: surpreende,
    defesaAutomatica: chaves?.defesaAutomatica ?? true, liberacaoAutomatica: chaves?.liberacaoAutomatica ?? true, participantes: quem.map(participanteNovo), efeitos: [], fim: null,
  };
}

// ── Ficha ⇄ trilha ──────────────────────────────────────────────────

/**
 * A ficha conta PA gastos e aceita negativo (o crédito do Caçador entra
 * como PA extra). A trilha não tem negativo: o crédito aumenta o total.
 */
export function paDaFicha(paMax: number, paGastos: number): { paTotal: number; paGasto: number } {
  const extra = Math.max(0, -Math.trunc(paGastos));
  const paTotal = Math.max(0, Math.trunc(paMax)) + extra;
  return { paTotal, paGasto: Math.min(paTotal, Math.max(0, Math.trunc(paGastos) + extra)) };
}
/** Volta: o total da trilha menos o PA do Ranking é o crédito. */
export function gastosParaFicha(paMax: number, p: Pick<Participante, "paTotal" | "paGasto">): number {
  return p.paGasto - Math.max(0, p.paTotal - Math.max(0, Math.trunc(paMax)));
}

/**
 * A ficha mudou por fora da mesa (Console, ataque, chat): leva PA e
 * Reações para a trilha. Gastar a mais abre o turno, como qualquer ação
 * — menos na renovação da rodada (`abre: false`).
 */
export function receberDaFicha(
  e: EstadoTrilha, id: string,
  ficha: { paTotal: number; paGasto: number; reacoesTotal: number; reacoesGastas: number; desloc: number },
  abre: boolean,
): EstadoTrilha {
  const p = e.participantes.find((x) => x.id === id);
  if (!p) return e;
  const reacoesGastas = limitar(ficha.reacoesGastas, ficha.reacoesTotal);
  if (p.paTotal === ficha.paTotal && p.paGasto === ficha.paGasto && p.reacoesTotal === ficha.reacoesTotal
    && p.reacoesGastas === reacoesGastas && p.desloc === ficha.desloc) return e;
  // PA mexido pela ficha: desfazer a recarga devolveria o mesmo PA duas vezes.
  const n = trocar(e, id, (x) => ({ ...(x.paGasto === ficha.paGasto ? x : semRecibo(x)), paTotal: ficha.paTotal, paGasto: ficha.paGasto, reacoesTotal: ficha.reacoesTotal, reacoesGastas, desloc: ficha.desloc }));
  return abre && ficha.paGasto > p.paGasto && e.modo !== "tregua" ? abrir(n, id) : n;
}
