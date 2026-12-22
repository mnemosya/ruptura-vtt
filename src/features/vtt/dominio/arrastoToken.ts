/**
 * Estado e transições PURAS do arraste de token — RASTRO DO CURSOR,
 * nunca uma rota prevista.
 *
 * A rota é exatamente por onde o ponteiro passou: cada `pointermove`
 * estende a trilha pelas células REALMENTE atravessadas entre a ponta
 * atual e o cursor. Não há pathfinding, não há reotimização, não há
 * "cauda provisória" que o algoritmo possa redesenhar — o que está na
 * tela é o que a mão fez, e por isso não muda sozinho.
 *
 * Histórico (documentado porque já foram tentadas três abordagens
 * antes desta, e cada uma falhou por um motivo diferente):
 *
 *  1. Rastro bruto célula a célula, sem simplificação: tremor da mão
 *     virava zigue-zague real na rota, com custo cobrado por isso.
 *  2. "Sempre reta pro destino atual": estável, mas o jogador não
 *     conseguia contornar nada — a rota ignorava o gesto inteiro.
 *  3. Pathfinding GLOBAL (origem→destino) a cada movimento, depois
 *     pathfinding LOCAL com cauda provisória e confirmação
 *     incremental: nas duas, o algoritmo escolhia o caminho, e a
 *     sensação era de disputar o controle com o sistema — a linha
 *     mudava de lado sozinha, ou "corrigia" um desvio deliberado.
 *
 * O que resolve as três de uma vez: o rastro é do cursor (resolve 2 e
 * 3 — quem decide o caminho é a mão), e voltar por cima do próprio
 * caminho CORTA o excedente em vez de acumular (resolve 1 — o
 * zigue-zague se desfaz sozinho ao refazer o percurso, sem custo
 * fantasma e sem loop).
 *
 * Nada aqui toca DOM, React nem `requestAnimationFrame` — testável sem
 * browser (`tests/unit/test-vtt-arrasto-token.ts`), e é a MESMA lógica
 * que `MapaHex.tsx` usa nos handlers de `pointermove`/`keydown`.
 */

import type { BarreirasHex } from "./paredes";
import { type Hex, hexDistancia, hexIguais, hexKey, hexLinha } from "@/lib/vtt/hex";
import { type MapaTerreno, custoDePasso, type Rota } from "./movimento";
import { type Pegada, pegadaPadrao, projetarPegada } from "./pegada";
import { bloqueiosNaRota, passoCruzaParede } from "./pathfindingHex";

const PEGADA_UMA_CELULA: Pegada = pegadaPadrao("medio");

export interface EstadoArrasto {
  tokenId: string;
  /** Posição inicial do token — nunca muda durante o arraste, é sempre `rota[0]`. */
  origem: Hex;
  /**
   * A trilha percorrida, célula a célula, sempre adjacente e sempre
   * LEGAL (a pegada inteira cabe em cada posição). Começa na origem.
   * Cresce pelas células que o cursor atravessa; encolhe quando o
   * cursor volta por cima dela (corte do excedente). É a ÚNICA lista
   * que alimenta preview, custo, envio ao servidor, animação,
   * broadcast, undo e redo.
   */
  rota: Hex[];
  /** Hex sob o cursor. Diverge da ponta de `rota` quando o cursor está sobre uma posição onde a pegada não cabe. */
  destinoAtual: Hex;
  /**
   * `false` quando a ponta da trilha está sobre outro token (do próprio
   * token ou de um acompanhante): dá pra passar, não pra parar, e soltar
   * recua. Terreno bloqueado NUNCA entra aqui: é regra consultiva, vira
   * aviso via `celulasBloqueadas`, nunca impedimento.
   */
  destinoAlcancavel: boolean;
  /** O cursor está do outro lado de uma parede: a trilha parou nela. */
  barrado: boolean;
  /**
   * Terreno bloqueado de fato atravessado pela trilha atual —
   * recomputado a cada movimento sobre a rota inteira, nunca acumulado
   * (senão um corte gestual deixaria células fantasma). Puramente
   * informativo pro destaque visual — nunca decide autorização.
   */
  celulasBloqueadas: Hex[];
  /**
   * Paralelo a `rota` (mesmo comprimento, mesma ordem, índice 0 sempre
   * `false`) — `passosBloqueados[i]` diz se a pegada projetada NAQUELE
   * passo toca alguma célula bloqueada. Existe pra `MapaHex.tsx`
   * colorir cada segmento sem recomputar a regra por conta própria —
   * pra pegada multicelular, um passo pode ficar problemático mesmo
   * quando a ÂNCORA cai em terreno livre, se uma célula SECUNDÁRIA da
   * pegada cai sobre bloqueio.
   */
  passosBloqueados: boolean[];
}

/** O que a trilha precisa pra validar cada célula que o cursor atravessa. */
export interface ContextoArrasto {
  terreno: MapaTerreno;
  /** Passagens fechadas por paredes: a trilha para nelas. */
  barreiras?: BarreirasHex;
  /** O narrador passando de propósito: a parede vira só aviso. */
  atravessaParede?: boolean;
  /** O centro desta célula está em cima de uma parede. Quem já estava ali pode sair. */
  sobreParede?: (h: Hex) => boolean;
  /** Já a UNIÃO de todas as células de todas as pegadas de OUTROS tokens — nunca só âncoras alheias. */
  ocupados: ReadonlySet<string>;
  largura: number;
  altura: number;
  /** Pegada do token em arrasto, na orientação ATUAL — constante durante todo o deslocamento (a orientação não muda arrastando). Omitida = 1 célula. */
  pegada?: Pegada;
  /**
   * ACOMPANHANTES — os outros tokens selecionados, que se deslocam
   * JUNTO com o líder, rigidamente: cada um mantém exatamente o mesmo
   * vetor que tinha pra ele no início do gesto. Numa grade axial uma
   * translação é soma componente a componente, então a trilha do
   * acompanhante é a do líder somada ao `deslocamento` dele — mesma
   * forma, mesma adjacência, sem nenhum caminho próprio a calcular.
   *
   * A consequência que importa: o token só PARA onde o GRUPO INTEIRO
   * cabe. É isso que mantém a formação intacta em vez de um acompanhante
   * ficar empilhado sobre outro token.
   *
   * `ocupados` (acima) NÃO pode conter as células de quem está no
   * grupo: eles saem das próprias células no mesmo instante, e se
   * contassem como obstáculo o grupo colidiria consigo mesmo antes do
   * primeiro passo.
   */
  grupo?: readonly { deslocamento: Hex; pegada: Pegada }[];
}

function somar(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

/**
 * A posição é livre pro GRUPO INTEIRO?
 *
 * A ÚNICA coisa que impede uma posição é COLISÃO com um token de fora
 * do grupo. A borda da cena não impede: o vazio em volta da grade é
 * área de trabalho legítima (fila de reforços, inimigos que ainda não
 * entraram, tokens que uma grade encolhida deixou pra trás), e sair
 * pra lá precisa ser tão possível quanto voltar de lá. Terreno
 * bloqueado também não impede — é regra consultiva desde sempre, vira
 * aviso via `celulasBloqueadas`.
 *
 * Por isso a checagem é escrita aqui em vez de reusar
 * `posicaoDaPegadaValida`: aquela função continua valendo os limites do
 * mapa, e ela é o que o PATHFINDING usa — rota automática e medição
 * seguem confinadas à grade, que é onde a mecânica de combate vive.
 * São duas regras de fato diferentes, não a mesma com um parâmetro.
 */
function posicaoDoGrupoValida(ancora: Hex, pegada: Pegada, ctx: ContextoArrasto): { valido: boolean; celulas: Hex[] } {
  const celulas = projetarPegada(ancora, pegada);
  for (const membro of ctx.grupo ?? []) {
    celulas.push(...projetarPegada(somar(ancora, membro.deslocamento), membro.pegada));
  }
  return { valido: !celulas.some((c) => ctx.ocupados.has(hexKey(c))), celulas };
}

/** O passo atravessa parede, pelo líder ou por alguém do grupo? */
function passoBarrado(origem: Hex, de: Hex, para: Hex, pegada: Pegada, ctx: ContextoArrasto): boolean {
  if (ctx.atravessaParede || !ctx.barreiras?.size) return false;
  return [{ deslocamento: { q: 0, r: 0 }, pegada }, ...(ctx.grupo ?? [])].some((m) => {
    const a = somar(de, m.deslocamento);
    if (!passoCruzaParede(a, somar(para, m.deslocamento), m.pegada, ctx.barreiras).length) return false;
    return !(hexIguais(de, origem) && ctx.sobreParede && projetarPegada(a, m.pegada).some(ctx.sobreParede));
  });
}

export function iniciarArrastoToken(tokenId: string, origem: Hex): EstadoArrasto {
  return {
    tokenId, origem,
    rota: [origem], destinoAtual: origem, destinoAlcancavel: true, barrado: false,
    celulasBloqueadas: [], passosBloqueados: [false],
  };
}

/**
 * `pointermove` — estende a trilha pelas células REALMENTE atravessadas
 * entre a ponta atual e o cursor.
 *
 * Interpolação: um `pointermove` pode saltar várias células quando o
 * mouse anda rápido (o browser não garante um evento por pixel).
 * `hexLinha` preenche as intermediárias, então a trilha nunca tem
 * buracos nem teleporte — e como cada intermediária passa pelas mesmas
 * regras abaixo, um salto sobre um obstáculo para NELE, não do outro
 * lado.
 *
 * Cada célula interpolada, na ordem, cai num de três casos:
 *
 * 1. JÁ ESTÁ NA TRILHA — o cursor está voltando por cima do próprio
 *    caminho: corta tudo depois dela. É o que desfaz um desvio (e
 *    dissolve zigue-zague de tremor) sem tecla nenhuma, e o que impede
 *    laço acumulado e custo cobrado duas vezes pela mesma ida-e-volta.
 * 2. QUALQUER OUTRA — entra na trilha, mesmo que haja uma criatura ali:
 *    passar é permitido (e custa o dobro, ver `terrenoComCriaturas`).
 *    Parar não: com a ponta sobre outro token, `destinoAlcancavel` vira
 *    `false`, e soltar recua (`recuarAtePosicaoLivre`). Nem a borda da
 *    cena nem terreno bloqueado contam aqui.
 * 3. DO OUTRO LADO DE UMA PAREDE — a trilha para ali (`barrado`) e
 *    recomeça quando houver passagem da ponta até o cursor. Ela não
 *    procura a volta sozinha: isso contaria ao jogador onde fica a porta.
 */
export function moverDestino(a: EstadoArrasto, hex: Hex, ctx: ContextoArrasto): EstadoArrasto {
  // Barrado tenta de novo mesmo parado: a porta pode ter aberto.
  if (hexIguais(a.destinoAtual, hex) && !a.barrado) return a;

  const pegada = ctx.pegada ?? PEGADA_UMA_CELULA;
  const ponta = a.rota[a.rota.length - 1];
  // `hexLinha` inclui as duas pontas; a primeira já é a ponta atual.
  const atravessadas = hexLinha(ponta, hex).slice(1);

  let rota = a.rota;
  let cortou = false;
  let barrado = false;

  for (const c of atravessadas) {
    const idx = rota.findIndex((r) => hexIguais(r, c));
    if (idx !== -1) {
      // Caso 1 — voltando por cima do caminho: corta o excedente.
      // `idx + 1` mantém a própria célula como nova ponta.
      if (idx + 1 !== rota.length) { rota = rota.slice(0, idx + 1); cortou = true; }
      continue;
    }
    if (passoBarrado(a.origem, rota[rota.length - 1], c, pegada, ctx)) { barrado = true; break; }
    // Caso 2 — entra.
    if (rota === a.rota) rota = [...a.rota];
    rota.push(c);
  }

  // Sem quina: na divisa de duas fileiras o cursor alterna entre elas e
  // a trilha vira serrote, contando até o dobro de metros por um gesto
  // reto. Só remove; um contorno feito de propósito continua inteiro.
  const simples = semQuina(rota, (de, para) => passoBarrado(a.origem, de, para, pegada, ctx));
  if (simples.length !== rota.length) rota = simples;

  // A PONTA precisa estar livre para o token parar. A origem sempre está.
  const alcancavel = rota.length === 1 || posicaoDoGrupoValida(rota[rota.length - 1], pegada, ctx).valido;

  const mudou = rota !== a.rota || cortou;
  if (!mudou && alcancavel === a.destinoAlcancavel) {
    if (barrado === a.barrado && hexIguais(a.destinoAtual, hex)) return a;
    // Nada na trilha mudou — só a célula sob o cursor. Ainda precisa
    // registrar `destinoAtual` (o rótulo de aviso o acompanha), mas
    // evita recomputar bloqueios à toa.
    return { ...a, destinoAtual: hex, barrado };
  }

  const { celulas: celulasBloqueadas, passos: passosBloqueados } = bloqueiosNaRota(rota, pegada, ctx.terreno, ctx.barreiras);
  return { ...a, rota, destinoAtual: hex, destinoAlcancavel: alcancavel, barrado, celulasBloqueadas, passosBloqueados };
}

/**
 * Se a célula de antes e a de depois já são vizinhas, a do meio sai.
 * Mantém a trilha adjacente (o servidor exige) e nunca acrescenta
 * célula: só tira o desvio de uma casa que a mão não quis fazer. O desvio
 * que contorna a ponta de uma parede fica (`barrado`).
 */
export function semQuina(rota: readonly Hex[], barrado: (de: Hex, para: Hex) => boolean = () => false): Hex[] {
  const s: Hex[] = [];
  for (const c of rota) {
    while (s.length >= 2 && hexDistancia(s[s.length - 2], c) <= 1 && !barrado(s[s.length - 2], c)) s.pop();
    s.push(c);
  }
  return s;
}

/**
 * Ao soltar: uma porta que fechou no meio do gesto corta a trilha nela.
 * Devolve a MESMA referência quando nada mudou.
 */
export function cortarNaParede(a: EstadoArrasto, ctx: ContextoArrasto): EstadoArrasto {
  const pegada = ctx.pegada ?? PEGADA_UMA_CELULA;
  const i = a.rota.findIndex((h, k) => k > 0 && passoBarrado(a.origem, a.rota[k - 1], h, pegada, ctx));
  if (i < 0) return a;
  const rota = a.rota.slice(0, i);
  const { celulas: celulasBloqueadas, passos: passosBloqueados } = bloqueiosNaRota(rota, pegada, ctx.terreno, ctx.barreiras);
  return { ...a, rota, destinoAtual: rota[i - 1], barrado: true, celulasBloqueadas, passosBloqueados };
}

/**
 * Soltar com a ponta sobre uma criatura: o token para na última célula
 * livre da trilha. Devolve a MESMA referência quando a ponta já é livre.
 */
export function recuarAtePosicaoLivre(a: EstadoArrasto, ctx: ContextoArrasto): EstadoArrasto {
  const pegada = ctx.pegada ?? PEGADA_UMA_CELULA;
  let n = a.rota.length;
  while (n > 1 && !posicaoDoGrupoValida(a.rota[n - 1], pegada, ctx).valido) n--;
  if (n === a.rota.length) return a;
  const rota = a.rota.slice(0, n);
  const { celulas: celulasBloqueadas, passos: passosBloqueados } = bloqueiosNaRota(rota, pegada, ctx.terreno, ctx.barreiras);
  return { ...a, rota, destinoAtual: rota[n - 1], destinoAlcancavel: true, celulasBloqueadas, passosBloqueados };
}

/**
 * A MESMA trilha, vista do lugar de um acompanhante — o gesto do líder
 * transladado pelo vetor fixo que separa os dois.
 *
 * É o que garante que o grupo se move como um bloco: ninguém calcula
 * caminho próprio (dois caminhos separados divergiriam ao contornar um
 * obstáculo e a formação se desfaria), e a adjacência célula a célula
 * que o servidor exige é preservada, porque translação não muda
 * vizinhança numa grade axial.
 *
 * `celulasBloqueadas`/`passosBloqueados` do líder NÃO são transladados:
 * eles são aviso visual sobre terreno, e o terreno sob o acompanhante é
 * outro. Vão vazios — quem precisar do aviso por token recalcula com
 * `bloqueiosNaRota`.
 */
export function arrastoDoAcompanhante(a: EstadoArrasto, tokenId: string, deslocamento: Hex): EstadoArrasto {
  return {
    ...a,
    tokenId,
    origem: somar(a.origem, deslocamento),
    rota: a.rota.map((c) => somar(c, deslocamento)),
    destinoAtual: somar(a.destinoAtual, deslocamento),
    celulasBloqueadas: [],
    passosBloqueados: a.rota.map(() => false),
  };
}

/** A trilha percorrida, célula a célula. */
export function rotaExibida(a: EstadoArrasto): Hex[] {
  return a.rota;
}

/** Onde o token está VISUALMENTE durante o arraste — a ponta da trilha, nunca o cursor (que pode estar sobre um obstáculo). */
export function posicaoVisual(a: EstadoArrasto): Hex {
  return a.rota[a.rota.length - 1];
}

/** Voltar exatamente pra origem não é um movimento: nada a persistir, nenhuma animação. */
export function semMovimento(a: EstadoArrasto): boolean {
  return a.rota.length === 1;
}

/**
 * Converte a trilha (célula a célula, já adjacente — cada elemento é a
 * posição da ÂNCORA) pro formato `Rota` que o resto do pipeline
 * consome. Custo de cada PASSO é `custoDePasso` sobre a pegada
 * projetada na posição de chegada — o MAIOR multiplicador entre as
 * células ocupadas, nunca a soma célula a célula (ver
 * `_dominio/movimento.ts`).
 */
export function rotaDoEstadoArrasto(a: EstadoArrasto, terreno: MapaTerreno, pegada: Pegada = PEGADA_UMA_CELULA, janelas?: BarreirasHex): Rota {
  const hexes = rotaExibida(a);
  if (hexes.length <= 1) {
    return { pontos: hexes, segmentos: [], distanciaTotal: 0, custoTotal: 0, valida: true };
  }
  const de = hexes[0];
  const para = hexes[hexes.length - 1];
  const celulas = hexes.slice(1);
  const custoTotal = celulas.reduce((acc, ancora, i) => acc + custoDePasso(terreno, projetarPegada(hexes[i], pegada), projetarPegada(ancora, pegada), janelas), 0);
  // `bloqueios`/`invalido` (regra consultiva): informam QUE a rota
  // atravessa terreno bloqueado — nunca decidem se ela pode ser
  // confirmada. `a.celulasBloqueadas` já reflete a trilha inteira.
  return {
    pontos: hexes,
    segmentos: [{ de, para, celulas, distancia: hexes.length - 1, custo: custoTotal, invalido: a.celulasBloqueadas.length > 0, bloqueios: a.celulasBloqueadas }],
    distanciaTotal: hexes.length - 1,
    custoTotal,
    valida: a.celulasBloqueadas.length === 0,
  };
}
