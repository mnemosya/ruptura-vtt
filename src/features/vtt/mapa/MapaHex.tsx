"use client";

/**
 * Superfície do mapa — grade hexagonal, terreno, coberturas e tokens.
 *
 * Tudo é SVG, não canvas nem imagem raster. Três razões concretas:
 * (1) o pedido pede que ícones e elementos que precisam permanecer
 * precisos sejam SVG; (2) a grade de Ruptura é geométrica por
 * definição (1 hex = 1 m) e precisa continuar exata em qualquer zoom;
 * (3) não há gerador de imagem disponível nesta sessão, então textura e
 * profundidade são construídas com gradiente, ruído e padrão SVG —
 * declarado aqui em vez de disfarçado como arte gerada.
 *
 * O zoom/pan vive num `<g transform>` só, e a grade é desenhada por
 * célula (não por padrão repetido) porque cada célula precisa ser
 * alvo de hover/clique e portadora de estado (terreno, área, alcance).
 */

import { MarcaDoGolpe, RetratoMoldurado } from "./RetratoMoldurado";
import { corDoEstilo } from "@/lib/vtt/estiloToken";
import { NOME_VISIBILIDADE } from "@/lib/vtt/visibilidade";
import { SeloDaRede } from "../shell/trama/pecas";
import { SeloMetadeDosPv, SeloVisibilidade } from "../shell/VisibilidadeToken";
import { centroObjeto, girarObjeto, linhaDoObjeto, type CelulaObjeto } from "./segmentosObjeto";
import { ArteObjeto, type TipoDesenho } from "./ArteObjeto";
import { ObjetoComPd } from "./ObjetoComPd";
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ORDEM_CENA_PADRAO, type CamadaCenaId } from "../ferramentas/camadasPreferencias";
import {
  type Hex,
  TAMANHOS,
  contornoDaPegada,
  hexIguais,
  hexKey,
  hexLinha,
  hexNoRaio,
  hexParaPixel,
  hexPath,
  hexRotacionar,
  hexVertices,
  pixelParaHex, pixelParaHexExato } from "@/lib/vtt/hex";
import {
  type ObjetoCena,
  CONDICOES,
  GRAU_COBERTURA,
} from "../dados/cenaDemo";
import { type TokenApresentacao } from "../dominio/tokenApresentacao";
import { ehCamadaDeFerramenta } from "../shell/PainelCamadas";
import { type AnotacaoCena, hexDaAnotacao } from "../dominio/anotacoes";
import { type BarreirasHex, type TrechoFechado, ateAParede, centroNaParede, distanciaMetros, formatarMetros, oQueSegura } from "../dominio/paredes";
import {
  type Corpo, type MembroLivre, type TrilhaLivre, arredondar, caminhoDaTrilha, corpoDoToken, corposSobrepostos, estenderTrilha, iniciarTrilha, medirLivre,
  pousar as pousarLivre, raioDaPegada, subtrair, textoDaMedida, usaGradeNasCamadas,
} from "../dominio/semGrade";
import { CamadaParedes } from "./CamadaParedes";
import { semFocoNoClique } from "./focoDoMapa";
import { CamadaPortas } from "./CamadaPortas";
import { CamadaParedesJogo } from "./CamadaParedesJogo";
import { SetasAliados, type Aliado } from "./CamadaAliados";
import { CamadaConferir } from "./CamadaConferir";
import { CamadaVisao } from "./CamadaVisao";
import type { OlharDaVisao } from "./pintorDaLuz";
import { CamadaDoCombate, ChaoDoCombate, type PropsDoCombate } from "../combate/animacao/CamadaDoCombate";
import { useAteOImpacto } from "../combate/animacao/ateOImpacto";
import { paraMundo } from "../dominio/visao";
import { CamadaUltimaPosicao, type PropsUltimaPosicao } from "./CamadaUltimaPosicao";
import { CamadaQuemVe, type PropsQuemVe } from "./CamadaQuemVe";
import { direcaoDoCaminho, direcaoDoVetor, grausDaDirecao, normalizarDirecao } from "../dominio/direcao";
import { criarGiros, type GirosDoOlhar } from "./girosDoOlhar";
import { CamadaIluminacao, type PropsIluminacao } from "./luz/CamadaIluminacao";
import { FocosDaLuz, SalasDaLuz, type TokenAlvo } from "./luz/ControlesDaLuz";
import type { Iluminador } from "./luz/pintorDaIluminacao";
import { CamadaClima, LuzDoClima } from "./clima/CamadaClima";
import { CamadaNevoa, contorno, type NevoaNoMapa } from "./nevoa/CamadaNevoa";
import { CamadaSalas } from "./clima/CamadaSalas";
import { type AlcaArrastoLivre, ArrastoLivre } from "./ArrastoLivre";
import { EtiquetaNoMapa, LinhaDoCaminho, LugarDeChegada, corDaChegada, suavizar, type PlanoDoArrasto } from "../combate/Deslocamento";
import { acumuladoNaGrade } from "../combate/caminho";
import { useReservar } from "../combate/reserva";
import { DesenhoMarca } from "./DesenhoMarca";
import { PreviaMarcacao, type EscolhaDeMarca } from "./PreviaMarcacao";

/**
 * Cena pronta pra este componente desenhar — `tokens`, `nome`,
 * `largura` e `altura` vêm SEMPRE do banco (`estadoCena.cena`,
 * `VttClient.tsx`; `tokens` derivado via `tokenApresentacaoDe`;
 * `objetos` vem de `estadoCena.objetos` persistido).
 *
 * NÃO existe mais terreno "decorativo" aqui. Ele nunca chegou a ser
 * persistido (`vtt_scenes` não modelava) e os dois casos que ele cobria
 * já são Objetos: "destroços que encarecem o passo" é um objeto com
 * `terreno_projetado: 'dificil'` e `bloqueia_movimento: false` (o
 * preset `entulho`), e "zona morta" é um objeto sem cobertura, só com
 * nome e efeito no hover. Elevação, o terceiro caso, não é tipo de
 * terreno: mexe em alcance e linha de visão, e merece desenho próprio.
 *
 * O que restou é o terreno FUNCIONAL (`vtt_terrain`, ferramenta
 * Terreno) — difícil e bloqueado, real e persistido.
 */
export interface CenaMapa {
  nome: string;
  largura: number;
  altura: number;
  tokens: TokenApresentacao[];
  objetos: ObjetoCena[];
}
import { type MapaTerreno, type Rota, medirEntreCriaturas, pegadaBloqueada, terrenoComCriaturas } from "../dominio/movimento";
import { DURACAO_ENCAIXE, type MovimentoVisualToken } from "../dominio/animacaoToken";
import {
  type EstadoArrasto,
  arrastoDoAcompanhante, cortarNaParede, iniciarArrastoToken, moverDestino, posicaoVisual, recuarAtePosicaoLivre, rotaDoEstadoArrasto, rotaExibida, semMovimento,
} from "../dominio/arrastoToken";
import {
  type Pegada,
  origemMecanica, pegadaEfetiva, pegadasSobrepoem, projetarPegada, pegadaPadrao } from "../dominio/pegada";
import { elementoEhEditavel } from "../ferramentas/controlador";

import {
  type EstadoMedicao,
  type ModoMedicao,
  comecarAMedir,
  concluir as concluirMedicao,
  cruzouLimiar,
  fixarDobra,
  moverPonta,
  pontosDaMedicao,
  removerUltimaDobra,
  soltarBotao,
  totalDobras,
} from "../dominio/medicaoRegua";
import { type AlcaArea, type AreaDesenhavel, type GuiaGesto, CamadaAreas, CapturaAreas, ContornoAtingidos } from "./CamadaAreas";
import { type RegiaoArea, pontoDentroDaRegiao } from "../dominio/areaEfeito";
import { type PontoAxial, mundoParaAxial } from "../dominio/escalaMapa";
import { type CantoImagem, CamadaImagens } from "./CamadaImagens";
import { type ImagemCena, alturaEfetivaM, pxPorMetro, retanguloDaImagem } from "@/lib/vtt/imagemCena";
import { useAnimacaoToken } from "./useAnimacaoToken";
import { CORES_VERTENTE } from "@/styles/coresVertente";
import { ehEnter } from "@/components/ui/teclado";

/** Anel e selo de quem já agiu na janela — neutro, sem a cor do lado. */
const COR_JA_AGIU = "#5f7492";

export const TAM = 26; // raio do hexágono em px do mundo
function translacaoObjeto(deslocamento?: PontoAxial) {
  if (!deslocamento || (!deslocamento.q && !deslocamento.r)) return undefined;
  const { x, y } = hexParaPixel(deslocamento, TAM);
  return `translate(${x} ${y})`;
}

const AnotacaoNoMapa = memo(function AnotacaoNoMapa({ a, selecionada, delta, bloqueada, podeEditar, interativa, onPressionar }: {
  a: AnotacaoCena; selecionada: boolean; delta: { dq: number; dr: number } | null;
  bloqueada: boolean; podeEditar: boolean; interativa: boolean;
  onPressionar: (e: React.PointerEvent<SVGGElement>, a: AnotacaoCena) => void;
}) {
  const pontos = delta ? a.pontos.map((p) => ({ q: p.q + delta.dq, r: p.r + delta.dr })) : a.pontos;
  const pixels = pontos.map((p) => hexParaPixel(p, TAM));
  const cor = hexDaAnotacao(a.cor);
  const caminho = pixels.map((p) => `${p.x},${p.y}`).join(" ");
  return <g data-annotation-id={a.id} pointerEvents={interativa ? "visiblePainted" : "none"} onPointerDown={(e) => onPressionar(e, a)}
    style={{ cursor: bloqueada ? "default" : podeEditar ? "move" : "pointer" }}>
    {a.tipo === "desenho" ? <>
      <polyline points={caminho} fill="none" stroke="transparent" strokeWidth={Math.max(12, a.espessura + 8)} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={caminho} fill="none" stroke={cor} strokeWidth={a.espessura} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
      {selecionada && <polyline points={caminho} fill="none" stroke="#ffffff" opacity="0.5" strokeWidth={a.espessura + 4} strokeDasharray="4 5" pointerEvents="none" />}
    </> : <text x={pixels[0]?.x ?? 0} y={pixels[0]?.y ?? 0} fontSize={a.tamanho} fill={cor}
      paintOrder="stroke fill" stroke="#0b141c" strokeWidth="3" strokeLinejoin="round"
      textDecoration={selecionada ? "underline" : undefined}>
      {(a.texto ?? "").split("\n").map((linha, i) => <tspan key={i} x={pixels[0]?.x ?? 0} dy={i === 0 ? 0 : a.tamanho * 1.25}>{linha || " "}</tspan>)}
    </text>}
  </g>;
});

/**
 * Quatro arcos iguais do retículo, com uma folga de 20° centrada em
 * cada direção cardeal. Caminhos separados mantêm a fase do tracejado
 * idêntica nos quatro quadrantes — um único círculo tracejado deixava
 * uma sobra no fim da circunferência e fazia o alvo parecer torto.
 */
const ARCOS_ALVO = [[10, 80], [100, 170], [190, 260], [280, 350]] as const;
function arcoCircularSvg(raio: number, inicioGraus: number, fimGraus: number): string {
  const ponto = (graus: number) => {
    const rad = graus * Math.PI / 180;
    return { x: Math.cos(rad) * raio, y: Math.sin(rad) * raio };
  };
  const inicio = ponto(inicioGraus);
  const fim = ponto(fimGraus);
  return `M${inicio.x} ${inicio.y} A${raio} ${raio} 0 0 1 ${fim.x} ${fim.y}`;
}

/**
 * `deltaY` bruto de um `WheelEvent` pra uma escala aproximada de
 * pixels, resolvendo `deltaMode` (que muda a UNIDADE do valor, não só
 * a magnitude): a maioria dos navegadores/mouses manda `deltaMode = 0`
 * (pixels) com valores grandes por notch (~100-120); alguns
 * navegadores em alguns SOs mandam `deltaMode = 1` (linhas) com
 * valores pequenos (~3) que, sem essa conversão, pareceriam quase
 * imóveis comparados a um trackpad — ou o oposto, dependendo de qual
 * lado fica sem normalização.
 */
function normalizarDeltaWheel(e: WheelEvent): number {
  const PX_POR_LINHA = 16;
  const PX_POR_PAGINA = 800;
  if (e.deltaMode === 1) return e.deltaY * PX_POR_LINHA;
  if (e.deltaMode === 2) return e.deltaY * PX_POR_PAGINA;
  return e.deltaY;
}

export interface EstadoVisualToken {
  selecionado: boolean;
  sobCursor: boolean;
  turnoAtual: boolean;
  podeAgir: boolean;
  jaAgiu: boolean;
  /** Fora de combate ou morto: um X por cima, no lugar do check. */
  riscado?: boolean;
  fragmentado: boolean;
  alvo: boolean;
  /**
   * Este token é a ORIGEM escolhida de uma Aura em criação/edição
   * agora (ferramenta Áreas) — nunca confundir com seleção normal
   * (`selecionado`, que é sobre MOVER/editar o próprio token) nem com
   * o halo frontal (que indica orientação). Ver `.rv-token-origem-aura`.
   */
  origemDeAura: boolean;
  /** O cartão de ataque está aberto neste token: o ciano fica para o arco das costas. */
  naMira?: boolean;
}

/* A PALETA DAS VERTENTES vem de `styles/coresVertente.ts`, a mesma
   fonte da Forja de Refratário. */
const COR_VERTENTE: Record<TokenApresentacao["vertente"], string> = CORES_VERTENTE;

/** Ordem de força de grau de cobertura — usada pela sugestão da régua de medir. */
const ORDEM_GRAU: Record<string, number> = { parcial: 1, maior: 2, total: 3 };

/**
 * Hint unificada de mapa — um único formato para qualquer elemento
 * (terreno funcional, terreno decorativo, objeto/cobertura) em vez de
 * um estado e um bloco de JSX por tipo. `x`/`y` são coordenadas de
 * TELA (`clientX/clientY`), consumidas pelo tooltip HTML fixo fora do
 * `<svg>` — ver o retorno do componente.
 */
export interface HintMapa {
  titulo: string;
  classificacao?: string;
  detalhes?: string[];
  efeito?: string;
  x: number;
  y: number;
}

/** Distância mínima em pixels de tela pra distinguir "clique" de "arraste começando". */
const LIMIAR_ARRASTO_PX = 6;
/** Faixa da borda do mapa, em px de tela, onde o token na mão faz o mapa andar. */
const MARGEM_BORDA_PX = 46;
/** Velocidade do mapa com o ponteiro colado na borda, em px de tela por segundo. */
const VEL_BORDA_PX_S = 620;
/** Sai rápido e assenta — a mesma curva do encaixe do token (`useAnimacaoToken`). */
const assentar = (t: number) => 1 - Math.pow(1 - t, 5);
/**
 * Quanto tempo segurando parado até o ping acender — mesma janela que
 * Foundry/Roll20 usam (nem tão curto que dispara num clique comum, nem
 * tão longo que pareça travado).
 */
const DURACAO_SEGURAR_PING_MS = 400;

/** Faixa extra (unidades do mundo) pro hover do botão de edição rápida em formas sem preenchimento (Linha em traço fino). */
const TOLERANCIA_HOVER_MUNDO = 8;

// Máquina de estados da ferramenta Medir: um único valor (não vários
// `useState` paralelos), o que elimina a chance de divergirem e
// permite um só listener de teclado pra qualquer fase não-ociosa. Ela
// mora em `_dominio/medicaoRegua.ts` (lógica pura, testada em
// `tests/unit/test-vtt-medicao-regua.ts`) — aqui só se conectam os
// eventos de ponteiro/teclado às transições de lá.

function hintParaObjeto(o: ObjetoCena): Omit<HintMapa, "x" | "y"> {
  const grau = GRAU_COBERTURA[o.grau];
  // Sem PD atribuído não se inventa "0/0": a linha simplesmente não
  // aparece — o narrador pode não ter definido durabilidade pra este.
  const temPd = o.pd !== null && o.pdMax !== null;
  const danificado = temPd && o.pd! < o.pdMax!;
  return {
    titulo: o.nome,
    classificacao: grau.rotulo,
    detalhes: [
      ...(o.preset === "porta" || o.preset === "janela" ? [o.trancada ? "Trancada" : o.aberta ? "Aberta" : "Fechada"] : []),
      ...(temPd ? [`PD ${o.pd}/${o.pdMax}${o.pd === 0 ? " · Destruído" : danificado ? " · Danificado" : ""}`] : []),
    ],
    efeito: grau.efeito,
  };
}

/** Posição do tooltip evitando corte nas bordas direita/inferior — inverte pro outro lado do cursor em vez de só grudar na borda. */
function posicaoTooltip(clientX: number, clientY: number): { left: number; top: number } {
  const LARGURA = 230, ALTURA = 100, DESLOC = 14, MARGEM = 8;
  let left = clientX + DESLOC;
  let top = clientY + DESLOC;
  if (left + LARGURA > window.innerWidth - MARGEM) left = clientX - LARGURA - DESLOC;
  if (top + ALTURA > window.innerHeight - MARGEM) top = clientY - ALTURA - DESLOC;
  return { left: Math.max(MARGEM, left), top: Math.max(MARGEM, top) };
}

export interface PropsMapaHex {
  cena: CenaMapa;
  zoom: number;
  pan: { x: number; y: number };
  selecionadoId: string | null;
  hoverId: string | null;
  alvoIds: string[];
  estadoPorToken: (t: TokenApresentacao) => EstadoVisualToken;
  celulasRealce: Hex[];
  tipoRealce: "alcance" | "area" | "movimento" | "objeto" | null;
  onSelecionarToken: (id: string, aditivo: boolean) => void;
  onHoverToken: (id: string | null) => void;
  /** Clique concluído sem arrasto. A âncora medida mantém o cartão
   * alinhado ao disco mesmo com zoom/pan. */
  onAtivarCartaoToken: (id: string, ancora: { x: number; y: number; width: number; height: number }) => void;
  onFecharCartaoToken: () => void;
  onClicarCelula?: (h: Hex) => void;

  /**
   * Quem está selecionado AGORA (`selecionadosIds`, `VttClient.tsx`).
   * Duas coisas dependem disto e nada mais: a alça de rotação (só
   * aparece com seleção ÚNICA) e o ARRASTO EM GRUPO — arrastar um
   * token selecionado leva junto todos os outros selecionados.
   * `estadoPorToken(t).selecionado` já diz SE um token específico está
   * selecionado; só a lista (plural) sabe quem são os outros, e só
   * quem chama tem isso pronto — nunca recalculado aqui varrendo
   * `cena.tokens`.
   */
  idsSelecionados?: readonly string[];
  /**
   * Alça de rotação (arrastar no mapa) solta numa orientação
   * ABSOLUTA já validada localmente (borda/bloqueio/colisão, próprio
   * token excluído) — quem chama só precisa disparar a MESMA RPC
   * canônica que o clique de 60° já usa, nunca revalidar de novo.
   */
  onRotacaoAlcaSolta?: (tokenId: string, novaOrientacao: number) => void;
  /**
   * Rotação por PASSO (±60°). Existe separada da absoluta porque o
   * teclado não pode calcular o destino: `t.orientacao` é a orientação
   * já RENDERIZADA, e duas teclas seguidas chegam antes do servidor
   * confirmar a primeira — as duas calculariam o mesmo destino a partir
   * da mesma base velha, e o token giraria um passo pra dois pedidos.
   * Quem sabe qual é a orientação pendente é o `VttClient`; aqui só se
   * declara a direção.
   */
  onRotacaoAlcaPasso?: (tokenId: string, direcao: 1 | -1) => void;

  /**
   * Terreno REAL (persistido) — dificil/bloqueado por célula. Distinto
   * de `cena.terrenos` (decorativo, tipo dificil/elevado/zona_morta —
   * hoje sempre vazio): esta camada é a que as ferramentas de
   * movimento/medição de fato respeitam, então é ela que precisa ser
   * visível e clicável, nunca só decorativa.
   */
  terrenoReal?: MapaTerreno;
  /** Pintura visível do chão. Os bloqueios de objetos já têm arte própria. */
  terrenoPintado?: MapaTerreno;
  objetoSelecionadoId?: string | null;
  /** Ferramenta ativa — controla se o mapa aceita arrastar token / pintar célula. */
  // Espelha `FerramentaId` (`_ferramentas/controlador.ts`) — repetido
  // como literal para o mapa não depender do módulo de ferramentas.
  ferramenta?: "interagir" | "dados" | "medir" | "marcar" | "desenhar" | "texto" | "terreno" | "objetos" | "imagens" | "areas" | "rodadas" | "marcadores";
  /** Paredes traçadas: desenho e traço só para o narrador no Montar; as passagens fechadas valem para todos no aviso de movimento. */
  /** Paredes, grades e vãos do Montar; a câmera (zoom, tamanho, ponto) vem do mapa. */
  paredes?: Omit<ComponentProps<typeof CamadaParedes>, "zoom" | "tam" | "pontoMundo"> | null;
  /** Visão ligada na cena: o escuro fora do que as fontes enxergam. */
  visao?: Omit<ComponentProps<typeof CamadaVisao>, "tam" | "caixa" | "iluminador" | "olhar"> | null;
  /** Em combate: a tela onde os ataques correm. `recorte`: onde a fumaça e a névoa deixam ver. */
  ataques?: Pick<PropsDoCombate, "pintor" | "recorte"> | null;
  /** Narrador com a visão ligada: quem vê o token sob o mouse, ou o que ele vê. */
  quemVe?: PropsQuemVe | null;
  /** Onde os inimigos fora de vista foram vistos pela última vez. */
  ultimaPosicao?: PropsUltimaPosicao | null;
  /** Salas, focos e energia, por baixo dos tokens. `controles`: a ferramenta Luz está aberta. */
  luz?: Pick<PropsIluminacao, "luz" | "segmentos" | "escuro" | "comVisao"> & { controles: { tokens: readonly TokenAlvo[] } | null; /** A luz vai na mão junto com o token. */ segueMao: boolean } | null;
  /** Chuva, tempestade arcana e nevoeiro sobre a cena, por baixo dos tokens. */
  clima?: Pick<ComponentProps<typeof CamadaClima>, "cenaId" | "clima" | "cobertas" | "vista"> | null;
  /** Fumaça e névoa das áreas, por cima dos objetos e por baixo dos tokens. */
  nevoa?: NevoaNoMapa | null;
  /** Tokens que a fumaça ou a névoa esconde em parte (só o que cai no `recorte` aparece) e aliados que ela esconde inteiros. */
  /** Contorno dos objetos que tapam a vista, só para o narrador. */
  contornoOpaco?: string | null;
  naNevoa?: { parciais: ReadonlySet<string>; sumidos: ReadonlySet<string>; recorte: readonly (readonly { x: number; y: number }[])[] } | null;
  /** Modo "Áreas cobertas": as salas fechadas viram botões por cima de tudo. */
  salas?: Omit<ComponentProps<typeof CamadaSalas>, "zoom" | "tam"> | null;
  /** Paredes no jogo (fora do Montar): o traço à vista, por baixo do escuro. */
  paredesJogo?: Omit<ComponentProps<typeof CamadaParedesJogo>, "tam"> | null;
  /** Portas no jogo (fora do Montar): ícone clicável no meio de cada porta. */
  portas?: Omit<ComponentProps<typeof CamadaPortas>, "zoom" | "tam" | "onArrastar"> | null;
  /** Com a visão ligada: os tokens que o escuro nunca cobre (os da pessoa e os do grupo). */
  tokensAcimaDoEscuro?: ReadonlySet<string>;
  /** Quem está em Sessão na Trama: leva o selo de rede. */
  tokensNaTrama?: ReadonlySet<string>;
  /** Outros do grupo com a visão ligada: token por cima do escuro, seta quando fora da tela. */
  aliados?: { lista: Aliado[]; onIr: (id: string) => void } | null;
  /** Conferir do Montar: frestas e olho de teste. */
  conferir?: Omit<ComponentProps<typeof CamadaConferir>, "zoom" | "tam" | "pontoMundo" | "caixa"> | null;
  /** Passagens que as paredes fecham: o token arrastado para nelas. */
  barreirasParedes?: BarreirasHex;
  /** As mesmas paredes como retas: seguram a cópia na mão. */
  trechosParedes?: readonly TrechoFechado[];
  /** Passos que pulam uma janela: custam como terreno difícil. */
  passagensPorJanela?: BarreirasHex;
  /** Narrador: Alt durante o arrasto passa pelas paredes. */
  podeAtravessarParede?: boolean;
  anotacoes?: readonly AnotacaoCena[];
  anotacoesSceneId?: string | null;
  anotacaoSelecionadaId?: string | null;
  onSelecionarAnotacao?: (id: string | null) => void;
  podeEditarAnotacao?: (anotacao: AnotacaoCena) => boolean;
  onCriarTraco?: (pontos: PontoAxial[]) => void;
  corTracoAtual?: string;
  espessuraTracoAtual?: number;
  onInserirTexto?: (ponto: PontoAxial) => void;
  editorTexto?: { ponto: PontoAxial; valor: string; cor: string; tamanho: number; podeEditar: boolean } | null;
  textoEditorRef?: React.RefObject<HTMLTextAreaElement | null>;
  onTextoEditorMudou?: (texto: string) => void;
  onSalvarTextoEditor?: () => void;
  onCancelarTextoEditor?: () => void;
  onMoverAnotacao?: (id: string, pontos: PontoAxial[]) => void;

  /**
   * ÁREAS DE EFEITO — desenho (camada visual, `pointer-events: none`) e
   * interação (camada de captura no topo). Este componente não sabe
   * NADA de regra de área: recebe regiões já resolvidas pelo domínio
   * (`_dominio/areaEfeito.ts`) e devolve coordenadas AXIAIS
   * FRACIONÁRIAS — a conversão tela→mundo→axial acontece aqui, uma vez,
   * com a mesma `pontoMundo` que todo o resto do mapa usa, pra ninguém
   * mais precisar saber de zoom/pan/CTM.
   */
  areas?: readonly AreaDesenhavel[];
  areasMostrarCelulas?: boolean;
  areasMostrarHalos?: boolean;
  /** Guia do gesto de criação em curso — desenhada na camada visual, `pointer-events: none`. */
  areasGuia?: GuiaGesto | null;
  /** Origem mecânica do token candidato ao snap — realce antes do gesto começar. */
  areasCandidatoSnap?: PontoAxial | null;
  /**
   * A ferramenta está esperando o usuário ESCOLHER UM TOKEN (origem da
   * Aura). Só liga um realce discreto na camada de tokens — o clique
   * em si já é interceptado pela camada de captura, que fica por cima
   * de tudo, então nenhum token chega a receber o evento.
   */
  areasEscolhendoToken?: boolean;
  /**
   * Conversor TELA → HEX exposto pra quem precisa reagir a um evento
   * cujo alvo NÃO é este SVG — hoje só o arrasto HTML5 vindo do painel
   * lateral (`dragover`/`drop` acontecem no contêiner do mapa, não
   * dentro do `<svg>`). Mesma ideia (e mesma regra de recálculo) do
   * conversor de edição rápida acima; a diferença é a direção.
   *
   * Existe justamente pra NÃO duplicar a matemática de câmera:
   * `pontoMundo` + `pixelParaHex` continuam sendo o único caminho de
   * tela pra hex em toda a Mesa.
   */
  onConversorHexDaTela?: (conversor: ((clientX: number, clientY: number) => Hex | null) | null) => void;
  /**
   * Áreas candidatas ao HOVER do botão de edição rápida — geometria
   * (`regiao`) de cada uma, independente da ferramenta ativa. Ativo
   * (o pointermove abaixo só reage) com "areas" ou "interagir"; outras
   * ferramentas nunca calculam nem reportam hover nenhum.
   */
  areasParaHover?: readonly { id: string; regiao: RegiaoArea }[];
  onHoverAreaEditavel?: (id: string | null) => void;
  /**
   * Alças de EDIÇÃO de uma área persistida — independentes da
   * ferramenta ativa e de `areasInteracao`, de propósito: editar pelo
   * atalho rápido do mapa precisa funcionar a partir de QUALQUER
   * ferramenta (ex.: Interagir), sem exigir trocar pra "Áreas" — e
   * trocar de ferramenta é o que abre a janela lateral, exatamente o
   * que o atalho promete não fazer. Vazio/`undefined` fora de
   * `estadoAreas.fase === "editando"`, então nunca aparece nada à toa.
   */
  areasAlcas?: readonly AlcaArea[];
  onAreaAlcaMover?: (id: string, ponto: PontoAxial, precisaoLivre?: boolean) => void;
  onAreaAlcaSoltar?: () => void;
  onAreaAlcaCancelar?: () => void;
  areasInteracao?: {
    ativa: boolean;
    contornosSelecionaveis: readonly { id: string; regiao: RegiaoArea; larguraTraco: number }[];
    onPressionar: (ponto: PontoAxial, px: { x: number; y: number }, ev: { altKey: boolean; metaKey: boolean; pointerId: number }) => void;
    onMover: (ponto: PontoAxial, px: { x: number; y: number }, ev: { altKey: boolean; metaKey: boolean }) => void;
    onSoltar: (ponto: PontoAxial) => void;
    onCancelarGesto: () => void;
    onSelecionar: (id: string) => void;
    onCandidatoSelecao: (id: string) => void;
  } | null;
  /** Quem pode mover CADA token — decide se o arraste começa (a autorização de servidor é quem decide de verdade). */
  podeMoverToken?: (tokenId: string) => boolean;
  /** Arraste concluído: rota inteira (origem incluída), pra revalidação e persistência por quem chama. */
  /**
   * `offset` (opcional) é o deslocamento SUB-CÉLULA de onde o token
   * pousou dentro da célula final — só vem com a grade escondida, e é
   * só desenho. Ausente = encaixa no centro do hex, como sempre foi.
   */
  /**
   * `encaixe` (opcional): onde o token estava NA MÃO ao ser solto, em
   * pixels do mundo. Quem arrastou já viu o caminho; o token só assenta
   * dali até o destino, em vez de refazer a rota.
   */
  /** `trajeto` (cena sem grade): o caminho de verdade, em pontos exatos; `rota` é só o registro em células. */
  onSoltarToken?: (tokenId: string, rota: Rota, offset?: { q: number; r: number }, encaixe?: { x: number; y: number }, trajeto?: PontoAxial[]) => void;
  /**
   * Arraste concluído com MAIS DE UM token selecionado — uma rota por
   * token, todas com a mesma forma (ver `arrastoDoAcompanhante`), pra
   * quem chama persistir o conjunto como UMA operação (um só item de
   * desfazer). Sem esta prop o arrasto em grupo não acontece: o gesto
   * continua movendo só o token sob o cursor.
   */
  onSoltarTokens?: (movimentos: { tokenId: string; rota: Rota; offset?: PontoAxial; trajeto?: PontoAxial[]; encaixe?: { x: number; y: number } }[]) => void;
  /**
   * Arrasto AO VIVO pra mesa: chamado quando a ponta da trilha troca de
   * hex (nunca por pixel). `fim: "voltou"` quando o gesto acaba sem mover
   * (soltou onde pegou, Esc, janela perdeu o foco); `fim: "soltou"` quando
   * moveu — aí o movimento final já segue pela mesa via `onSoltarToken`.
   */
  onArrastoAoVivo?: (e: { tokenIds: string[]; lider: string; ponta: Hex; metros: number; direcao?: number } | { fim: "voltou" | "soltou" }) => void;
  /** Combate novo: quanto custa em PA arrastar este token por tantos metros. `null` = etiqueta de sempre. */
  custoDoArrasto?: (tokenId: string, metros: number) => PlanoDoArrasto | null;
  /** Arrastos de OUTRAS pessoas em andamento: a distância aparece na ponta, como no arrasto de quem está aqui. */
  arrastosAlheios?: readonly { lider: string; ponta: Hex; metros: number }[];
  /** Pintura de terreno: pressão inicial numa célula. */
  onPressCelula?: (h: Hex) => void;
  /** Pintura de terreno: entrada numa célula com o botão ainda pressionado (arrastar pintando). */
  onEntrarCelulaPintando?: (h: Hex) => void;
  /** Seleção por caixa (arrastar sobre o piso, fora de qualquer token) — ids dos tokens cujo centro cai dentro do retângulo. */
  onSelecionarCaixa?: (ids: string[], aditivo: boolean) => void;
  /**
   * Raio do pincel de Terreno (0/1/2/… = 1/7/19/… células) pra PRÉ-
   * VISUALIZAR no hover exatamente quais células o próximo clique
   * pinta. `null` = sem prévia (balde, ou ferramenta que não pinta).
   * Sem isto o narrador só descobria a área do pincel DEPOIS de
   * pintar — e desfazer pra corrigir era o único jeito de olhar.
   */
  previaPincelRaio?: number | null;
  /**
   * Espelha a régua corrente pro painel de Medir (total acumulado,
   * distância de cada trecho, dobras fixadas). `null` quando não há
   * régua na tela. O painel é só leitura — a máquina de estados
   * continua morando aqui, nunca duplicada lá.
   */
  onMedicaoMudou?: (r: { trechos: number[]; metros: number; custo: number; atravessaBloqueio: boolean; dobras: number; pontos: Hex[] } | null) => void;
  /**
   * Modo corrente da ferramenta Medir. Em "instantanea", ao CONCLUIR
   * (soltar sem dobra, ou `Enter` com dobra) a régua some da tela na
   * hora — nunca persiste, então não há nada mais a mostrar. Em
   * "permanente" ela continua visível até `onMedicaoConcluida`
   * confirmar a gravação (a troca pela camada de réguas persistidas é
   * responsabilidade de quem chama): sumir na mesma hora deixaria um
   * intervalo sem nada na tela até o servidor responder.
   */
  modoMedicao?: ModoMedicao;
  /**
   * Chamado quando uma medição é CONCLUÍDA (Enter, ou soltar sem
   * dobras) — é o gancho que o modo "Permanente" usa pra persistir.
   * Recebe os pontos em axial; distância nunca é enviada (o servidor
   * guarda só a geometria, ver migration 0087).
   */
  onMedicaoConcluida?: (pontos: Hex[]) => void;
  /**
   * Réguas PERSISTIDAS da cena — visíveis pra todos os participantes.
   * `podeApagar` reflete a policy `vtt_measurements_delete` (autor ou
   * narrador): quem não pode não recebe alvo de clique nenhum, em vez
   * de receber uma ação que sempre falharia no servidor.
   */
  medicoesPermanentes?: { id: string; pontos: Hex[]; autorId: string; podeApagar: boolean; privada?: boolean }[];
  /**
   * Réguas AO VIVO de outros participantes (migration 0128) — puro
   * desenho: não são clicáveis, não persistem, e somem quando quem as
   * publicou termina o gesto. Quem assina o canal e decide o que ainda
   * está vivo é `VttClient`; aqui só se desenha o que chegar.
   */
  reguasAoVivo?: { autorId: string; autorNome: string; pontos: Hex[] }[];
  /** Clique numa régua permanente que o usuário pode apagar. */
  onApagarMedicao?: (id: string) => void;
  /** Ferramenta "Objetos" ativa + clique num objeto já persistido — seleciona pra excluir (não pra criar). */
  onSelecionarObjeto?: (id: string) => void;
  /** Clique sem arrasto num objeto com PD, na ferramenta Interagir: abre o cartão dele. */
  onAtivarCartaoObjeto?: (id: string, ancora: { x: number; y: number; width: number; height: number }) => void;
  onInteragirAbertura?: (id: string, aberta: boolean) => void;
  presetColocacao?: TipoDesenho;
  aberturaNaColocacao?: boolean;
  encaixarObjetosNaGrade?: boolean;
  onMoverObjeto?: (id: string, celulas: Hex[], deslocamento: PontoAxial, rotacao: number) => void;
  onColocarObjeto?: (celulas: Hex[], deslocamento: PontoAxial) => void | Promise<void>;

  /**
   * Marcações PERSISTIDAS (ferramenta "Marcar") — camada mínima desta
   * fase: um ponto colorido por marcação. Desenhos e textos agora vivem
   * na camada própria `anotacoes`, apesar dos valores legados do schema. Não
   * confundir com "Ping" (`pingsExibidos`, abaixo) — marcação fica no
   * mapa até alguém apagar; ping desaparece sozinho em ~2s e nunca vai
   * pro banco. `podeApagar` decide se o clique nesta marcação
   * específica dispara `onClicarMarca` (autor ou narrador).
   */
  marcas?: { id: string; q: number; r: number; cor: string; podeApagar: boolean; sinal: string; texto: string | null; privada?: boolean }[];
  onClicarMarca?: (id: string) => void;
  /** O que o próximo clique de Marcar vai pôr no mapa. `null` = sem prévia. */
  previaMarca?: EscolhaDeMarca | null;

  /**
   * Ping efêmero ATIVO no momento — no máximo um por autor (um ping
   * novo do mesmo autor substitui o anterior, decisão de quem chama).
   * `proprio` diferencia visualmente o próprio ping do de outro
   * participante, sem precisar mostrar nome (`_realtime/vttRealtime.ts`
   * documenta por que `autorId` aqui é confiável — vem do servidor).
   */
  /** `escuro`: fora do que o jogador vê — desenhado por cima do escuro. `ruido`: do narrador no escuro, só ondas. */
  pingsExibidos?: { id: string; q: number; r: number; cor: string; proprio: boolean; escuro?: boolean; ruido?: boolean }[];
  /** Ferramenta "Ping" ativa + clique numa célula (ou em cima de token/objeto/marca, que usam o hex correspondente) — dispara o envio. */
  onPingCelula?: (h: Hex) => void;

  /** Deslocamento do mapa por arrasto do botão direito — recebe o delta já convertido pra unidades do mundo. */
  onPan?: (dx: number, dy: number) => void;

  /**
   * Botão direito CLICADO (sem arrastar) — abre menu contextual.
   * `tokenId` vem de `data-token-id` do elemento sob o cursor (`null`
   * = célula vazia). Nunca compete com pan: só dispara quando o
   * movimento total do gesto ficou abaixo do limiar de arrasto.
   */
  onMenuContextual?: (info: { clientX: number; clientY: number; tokenId: string | null; objetoId?: string; hex: Hex }) => void;
  /** ⌘/Ctrl + clique esquerdo: alterna target sem seleção, cartão ou arrasto. */
  onAlternarAlvo?: (tokenId: string) => void;

  /**
   * Fantasma ao vivo do POSICIONAMENTO de um token novo (fluxo de
   * criação em duas etapas — `VttClient.tsx` possui o estado, este
   * componente só desenha e reporta hover/clique). `celulas`/`valida`
   * já vêm projetadas e validadas pelo domínio (`_dominio/pegada.ts`/
   * `movimento.ts`) — nunca calculado aqui. `ativo=false` ou objeto
   * ausente: nada é desenhado, nenhuma captura de clique acontece.
   */
  posicionamentoToken?: {
    ativo: boolean;
    ancora: Hex | null;
    celulas: Hex[];
    /** Cena sem grade: o círculo que o token vai ocupar, no lugar das células. */
    corpo?: Corpo;
    valida: boolean;
    orientacao: number;
    podeGirar: boolean;
    sigla: string;
    imagemUrl: string | null;
  } | null;
  /** Cursor moveu sobre um hex NOVO enquanto `posicionamentoToken.ativo` — reporta a âncora candidata, nunca decide validade. */
  onMoverPosicionamento?: (h: Hex) => void;
  /** Clique esquerdo num hex enquanto `posicionamentoToken.ativo` — quem chama decide se confirma (célula válida) ou ignora (inválida); nunca uma decisão deste componente. */
  onConfirmarPosicionamento?: (h: Hex) => void;

  /**
   * Visibilidade/bloqueio de interação LOCAL por camada
   * (`_shell/PainelCamadas.tsx`) — nunca muda regra de jogo, só o que
   * este componente desenha/aceita clique. `undefined` = todas
   * visíveis e destravadas (comportamento de sempre).
   */
  camadas?: import("../shell/PainelCamadas").EstadoCamadas;
  /**
   * Quem esconde continua enxergando.
   *
   * As camadas são da CENA (0093): o narrador esconde e some pra mesa.
   * Mas ele precisa ver o que escondeu pra poder trabalhar — mesmo
   * princípio de `vtt_tokens.visivel`, que já mostra ao narrador, com
   * marca de oculto, o token que os jogadores não veem. Aqui a camada
   * escondida aparece atenuada em vez de sumir.
   */
  verCamadasOcultas?: boolean;
  /**
   * Ordem do "Conteúdo da cena", TOPO → FUNDO (preferência local de
   * quem vê — `_ferramentas/camadasPreferencias.ts`). `undefined` = a
   * pilha de sempre.
   */
  ordemCamadas?: readonly CamadaCenaId[];

  /**
   * IMAGENS da cena — fundo e tiles (migration 0100). Decoração pura:
   * este componente as desenha e deixa arrastar, e nada mais. Elas não
   * entram em pathfinding, colisão nem custo de terreno, pelo mesmo
   * princípio que separa objeto tático de enfeite.
   *
   * `urlsImagens` chega ASSINADA de fora. Este componente nunca assina
   * nada: quem decide se uma pessoa pode ver um arquivo é o servidor
   * (`vtt_asset_assinavel_para`), e um mapa que pudesse pedir a própria
   * URL seria uma segunda porta para a mesma decisão.
   */
  /**
   * Onde o ponteiro está sobre o mapa, em axial CONTÍNUO — escrito por
   * este componente, lido por quem cola ou solta um arquivo.
   *
   * É REF, não callback com estado: um `setState` por `pointermove`
   * redesenharia o mapa inteiro dezenas de vezes por segundo para
   * alimentar um valor que só é lido no instante de um `paste`. Fica
   * `null` enquanto o ponteiro não entrou no mapa — e esse `null` é
   * informação, não ausência: é ele que manda a colagem cair no centro
   * da viewport em vez de num ponto que a pessoa nunca apontou.
   */
  ancoraPonteiroRef?: React.MutableRefObject<PontoAxial | null>;
  /**
   * Conversor tela→axial, publicado por este componente para quem
   * precisa dele fora do mapa — hoje, o `drop` de arquivo.
   *
   * Um arraste de arquivo NÃO emite `pointermove`, então a âncora
   * guardada está parada onde o mouse esteve antes do arraste começar:
   * o ponto do drop só existe nas coordenadas do próprio evento, e
   * convertê-las exige o CTM do SVG, que só este componente tem.
   */
  conversorPontoRef?: React.MutableRefObject<((x: number, y: number) => PontoAxial | null) | null>;
  imagensCena?: readonly ImagemCena[];
  urlsImagens?: Record<string, string>;
  imagemSelecionadaId?: string | null;
  onSelecionarImagem?: (id: string | null) => void;
  /** Fim do gesto de mover — âncora axial CONTÍNUA (nada encaixa em célula). */
  onMoverImagem?: (id: string, centroQ: number, centroR: number) => void;
  /** Fim do gesto de giro — o ângulo já normalizado em [0, 360). */
  onRotacionarImagem?: (id: string, graus: number) => void;
  /** Fim do gesto de escalar — largura em metros; a altura segue a proporção. */
  /** Escalar pelo canto muda largura E centro na mesma escrita (0110). */
  onEscalarImagem?: (id: string, larguraM: number, centro: { q: number; r: number }) => void;

  /**
   * Zoom pela roda do mouse/trackpad — recebe o delta já normalizado
   * (`deltaMode` resolvido pra uma escala aproximada de pixels, ver
   * `normalizarDeltaWheel`) e o ponto do MUNDO que estava sob o cursor
   * no instante do evento, pra quem chama poder ancorar o zoom nesse
   * ponto (mantê-lo visualmente parado na tela). O clamp de limites e a
   * escala exponencial ficam em quem chama (`VttClient`, dono de
   * `zoom`/`pan`) — este componente só reporta o evento cru convertido.
   */
  onWheelZoom?: (deltaNormalizado: number, pontoMundo: { x: number; y: number }) => void;

  /**
   * Animações de movimento ATIVAS, uma por token, chaveadas pelo id
   * DEMO (`cena.tokens[].id`) — a mesma chave que já indexa seleção e
   * hover em todo o resto deste arquivo. Muda de referência só em
   * eventos discretos (início/fim/substituição de UM movimento), nunca
   * por frame — a interpolação de 60fps acontece inteira dentro de
   * `useAnimacaoToken`, sem reconciliar este componente a cada tick.
   */
  movimentosVisuais?: ReadonlyMap<string, MovimentoVisualToken>;
  /** Uma animação terminou — quem chama decide o que fazer da entrada em `movimentosVisuais` (normalmente: apagá-la). */
  onAnimacaoConcluida?: (tokenId: string, movementId: string, destino?: Hex) => void;
}

const SEM_TOKENS: ReadonlySet<string> = new Set();

export function MapaHex({
  cena,
  zoom,
  pan,
  selecionadoId,
  hoverId,
  alvoIds,
  estadoPorToken,
  celulasRealce,
  tipoRealce,
  onSelecionarToken,
  onHoverToken,
  onAtivarCartaoToken,
  onFecharCartaoToken,
  onClicarCelula,
  terrenoReal,
  terrenoPintado = terrenoReal,
  objetoSelecionadoId,
  ferramenta = "interagir",
  podeMoverToken,
  onSoltarToken,
  onSoltarTokens,
  onArrastoAoVivo,
  custoDoArrasto,
  arrastosAlheios,
  onPressCelula,
  onEntrarCelulaPintando,
  onSelecionarCaixa,
  previaPincelRaio,
  onMedicaoMudou,
  modoMedicao,
  onMedicaoConcluida,
  medicoesPermanentes,
  reguasAoVivo,
  onApagarMedicao,
  onSelecionarObjeto,
  onAtivarCartaoObjeto,
  onInteragirAbertura, encaixarObjetosNaGrade: encaixarPedido = true, onMoverObjeto, presetColocacao, aberturaNaColocacao, onColocarObjeto,
  marcas,
  onClicarMarca,
  previaMarca,
  paredes,
  conferir,
  visao,
  ataques,
  quemVe,
  ultimaPosicao,
  luz,
  clima,
  nevoa,
  contornoOpaco,
  naNevoa,
  salas,
  portas,
  aliados,
  tokensAcimaDoEscuro,
  tokensNaTrama,
  paredesJogo,
  barreirasParedes,
  trechosParedes,
  passagensPorJanela,
  podeAtravessarParede = false,
  anotacoes,
  anotacoesSceneId,
  anotacaoSelecionadaId,
  onSelecionarAnotacao,
  podeEditarAnotacao,
  onCriarTraco,
  corTracoAtual,
  espessuraTracoAtual,
  onInserirTexto,
  editorTexto,
  textoEditorRef,
  onTextoEditorMudou,
  onSalvarTextoEditor,
  onCancelarTextoEditor,
  onMoverAnotacao,
  pingsExibidos,
  onPingCelula,
  onPan,
  onMenuContextual,
  onAlternarAlvo,
  onWheelZoom,
  movimentosVisuais,
  onAnimacaoConcluida,
  posicionamentoToken,
  onMoverPosicionamento,
  onConfirmarPosicionamento,
  camadas,
  idsSelecionados,
  onRotacaoAlcaSolta,
  onRotacaoAlcaPasso,
  areas,
  areasMostrarCelulas = true,
  areasMostrarHalos = true,
  areasGuia,
  areasCandidatoSnap,
  areasEscolhendoToken = false,
  onConversorHexDaTela,
  areasParaHover,
  onHoverAreaEditavel,
  areasAlcas,
  onAreaAlcaMover,
  onAreaAlcaSoltar,
  onAreaAlcaCancelar,
  areasInteracao,
  verCamadasOcultas,
  ordemCamadas,
  ancoraPonteiroRef,
  conversorPontoRef,
  imagensCena,
  urlsImagens,
  imagemSelecionadaId,
  onSelecionarImagem,
  onMoverImagem,
  onRotacionarImagem,
  onEscalarImagem,
}: PropsMapaHex) {
  /** Sem grade, nada aqui se prende a célula: a mão, a régua e o destino são pontos exatos. */
  const usaGrade = usaGradeNasCamadas(camadas);
  const encaixarObjetosNaGrade = encaixarPedido && usaGrade;
  const ignorarBlurTextoRef = useRef(false);
  const cOculta = (id: keyof NonNullable<PropsMapaHex["camadas"]>) => (camadas?.[id]?.visivel ?? true) === false;
  /**
   * Camada de FERRAMENTA (grade, marcações, pings) escondida some pra
   * todo mundo — esconder a grade e continuar vendo a grade não é
   * esconder nada. Só CONTEÚDO da cena fica visível pro narrador que o
   * escondeu, e atenuado, igual a um token com `visivel: false`.
   */
  const cVisivel = (id: keyof NonNullable<PropsMapaHex["camadas"]>) =>
    (camadas?.[id]?.visivel ?? true) || (verCamadasOcultas === true && !ehCamadaDeFerramenta(id));
  /** Opacidade de "escondi isto da mesa, mas continuo vendo". */
  const cAtenuacao = (id: keyof NonNullable<PropsMapaHex["camadas"]>) =>
    cOculta(id) && !ehCamadaDeFerramenta(id) ? 0.35 : undefined;
  const cBloqueada = (id: keyof NonNullable<PropsMapaHex["camadas"]>) => camadas?.[id]?.bloqueada ?? false;
  // Grade inteira, memoizada — só muda se a cena mudar de tamanho.
  const celulas = useMemo(() => {
    const out: Hex[] = [];
    for (let r = 0; r < cena.altura; r++) {
      for (let q = 0; q < cena.largura; q++) {
        out.push({ q: q - Math.floor(r / 2), r });
      }
    }
    return out;
  }, [cena.largura, cena.altura]);


  const realceSet = useMemo(() => new Set(celulasRealce.map(hexKey)), [celulasRealce]);

  // Um handler por gesto na grade, em vez de vários closures por célula.
  // O índice aponta para a lista memoizada pela dimensão da cena.
  const celulaDoAlvo = (target: EventTarget): Hex | null => {
    if (!(target instanceof Element)) return null;
    const index = target.closest<SVGPathElement>(".rv-celula[data-cell-index]")?.dataset.cellIndex;
    return index === undefined ? null : celulas[Number(index)] ?? null;
  };

  const dHex = hexPath(TAM);
  /** Um disco por célula, num traçado só: vizinhos se fundem numa mancha, sem desenhar hexágono. */
  const mancha = (cs: readonly PontoAxial[]) => cs.map((c) => {
    const p = hexParaPixel(c, TAM);
    return `M${p.x - TAM},${p.y}a${TAM},${TAM} 0 1 0 ${TAM * 2},0a${TAM},${TAM} 0 1 0 ${-TAM * 2},0Z`;
  }).join("");

  // Limites do mundo, pra centralizar o viewBox.
  const { minX, minY, maxX, maxY } = useMemo(() => {
    // Ao abrir, a mesa existe por um instante sem célula nenhuma. Sem isto o
    // tamanho sairia infinito, e as camadas pintadas (visão, luz) quebrariam a mesa.
    if (celulas.length === 0) return { minX: -TAM * 2, minY: -TAM * 2, maxX: TAM * 2, maxY: TAM * 2 };
    let esquerda = Infinity, topo = Infinity, direita = -Infinity, base = -Infinity;
    for (const celula of celulas) {
      const { x, y } = hexParaPixel(celula, TAM);
      esquerda = Math.min(esquerda, x);
      topo = Math.min(topo, y);
      direita = Math.max(direita, x);
      base = Math.max(base, y);
    }
    return { minX: esquerda - TAM * 2, minY: topo - TAM * 2,
      maxX: direita + TAM * 2, maxY: base + TAM * 2 };
  }, [celulas]);
  // Folga ALÉM do mundo — o quanto de vazio em volta da grade ainda
  // conta como "mapa" pra quem arrasta uma seleção por caixa lá fora
  // (ver o retângulo `rv-fora-da-grade`). Uma vez o tamanho do próprio
  // mundo pra cada lado cobre com sobra qualquer token que uma grade
  // encolhida tenha deixado de fora, em qualquer zoom.
  const folgaFora = Math.max(maxX - minX, maxY - minY);

  // ── Arraste de token — CONFIRMAÇÃO INCREMENTAL ──────────────────
  // Estado LOCAL ao mapa de propósito: geometria/snap não precisa
  // subir pro componente pai a cada pixel de movimento do mouse — só o
  // resultado final (rota completa) sai via `onSoltarToken`. Cancelar
  // (Esc) só precisa zerar este estado, sem round-trip nenhum.
  //
  // A rota é o RASTRO do cursor (`_dominio/arrastoToken.ts`): cada
  // movimento estende a trilha pelas células realmente atravessadas
  // (interpoladas quando o mouse anda rápido), e voltar por cima dela
  // corta o excedente. Não há pathfinding nenhum aqui — nada pra
  // "mudar de ideia" e redesenhar a linha por conta própria.
  const svgRef = useRef<SVGSVGElement | null>(null);
  const luzDoClimaRef = useRef<HTMLCanvasElement | null>(null);
  const olharRef = useRef<OlharDaVisao | null>(null);
  const chaoDoCombateRef = useRef<HTMLCanvasElement | null>(null), chaoDasMagiasRef = useRef<HTMLCanvasElement | null>(null);
  const [arrasto, setArrasto] = useState<EstadoArrasto | null>(null);
  const [pintando, setPintando] = useState(false);
  /* `useMemo` e não `terrenoReal ?? new Map()` solto: sem cena de
     terreno, cada render criava um Map NOVO, e ele é dependência de um
     `useCallback` e de um `useMemo` que alimentam efeitos com
     `setState`. Uma identidade nova por render é a receita do
     "Maximum update depth exceeded". */
  const terrenoParaRota: MapaTerreno = useMemo(() => terrenoReal ?? new Map(), [terrenoReal]);

  /* Criatura no caminho encarece a régua como terreno difícil. */
  const celulasDasCriaturas = useMemo(
    () => cena.tokens.map((t) => projetarPegada(
      t.pos, pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
    ).map(hexKey)),
    [cena.tokens],
  );
  const corposNoMapa = useMemo(() => new Map(cena.tokens.map((t) => [t.id, corpoDoToken(
    { q: t.pos.q + (t.offset?.q ?? 0), r: t.pos.r + (t.offset?.r ?? 0) },
    pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
  )])), [cena.tokens]);
  // Régua feita sem grade tem pontos fora do centro: mede em linha reta
  // mesmo que a grade tenha sido ligada depois.
  const medirNoMapa = useCallback(
    (pontos: Hex[]) => usaGrade && pontos.every((p) => Number.isInteger(p.q) && Number.isInteger(p.r))
      ? medirEntreCriaturas(pontos, terrenoParaRota, celulasDasCriaturas, passagensPorJanela)
      : medirLivre(pontos, terrenoParaRota, [...corposNoMapa.values()], passagensPorJanela),
    [usaGrade, terrenoParaRota, celulasDasCriaturas, passagensPorJanela, corposNoMapa],
  );
  /** O ponto do mundo que o mapa entende: a célula embaixo ou, sem grade, o lugar exato. */
  const pontoDoMapa = useCallback((x: number, y: number): Hex => {
    if (usaGrade) return pixelParaHex(x, y, TAM);
    const p = pixelParaHexExato(x, y, TAM);
    return { q: Math.round(p.q * 1000) / 1000, r: Math.round(p.r * 1000) / 1000 };
  }, [usaGrade]);

  /* Espelho de zoom/pan lido DENTRO de `pontoMundo`. Antes a função
     tinha zoom/pan nas dependências, ou seja: identidade nova a cada
     passo de zoom, e todo efeito que a usa (roda, arrasto de pan,
     hover de área, medição) desinscrevia e reinscrevia seus listeners
     a cada tique da roda — o "travado" do gesto. Escrever o espelho no
     render mantém a leitura sempre atual sem custar identidade nova. */
  const zoomPanAtualRef = useRef({ zoom, pan });
  zoomPanAtualRef.current = { zoom, pan };
  const pontoMundo = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    // O `<g>` de conteúdo aplica translate(pan) scale(zoom) — desfaz
    // isso pra chegar nas coordenadas do MUNDO, onde `pixelParaHex` opera.
    const { zoom: z, pan: pa } = zoomPanAtualRef.current;
    return { x: (p.x - pa.x) / z, y: (p.y - pa.y) / z };
  }, []);
  const gestoObjeto = useRef<{ id: number; inicio: Hex; ultima: Hex; deslocamento: PontoAxial; marcadas: Map<string, CelulaObjeto> } | null>(null);
  const proximoEnvio = useRef(0);
  const [objetosEmEnvio, setObjetosEmEnvio] = useState<{
    id: number; cenaId?: string | null; tipo: TipoDesenho; celulas: Hex[]; deslocamento: PontoAxial; aberta?: boolean;
  }[]>([]);
  const [deslocamentoPrevia, setDeslocamentoPrevia] = useState({ q: 0, r: 0 });
  const [previaObjeto, setPreviaObjeto] = useState<Hex[]>([]);
  const cancelarColocacao = useCallback(() => {
    gestoObjeto.current = null;
    setPreviaObjeto([]);
  }, []);
  useEffect(() => {
    cancelarColocacao();
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape" && gestoObjeto.current) cancelarColocacao(); };
    window.addEventListener("keydown", aoTeclar);
    window.addEventListener("blur", cancelarColocacao);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("blur", cancelarColocacao);
    };
  }, [ferramenta, presetColocacao, encaixarObjetosNaGrade, anotacoesSceneId, cancelarColocacao]);

  const arrastoObjeto = useRef<{ pointerId: number; objetoId: string; girar: boolean; x: number; y: number } | null>(null);
  const [giroArrasto, setGiroArrasto] = useState(0);
  const suprimirClique = useRef(false);
  const [translacaoArrasto, setTranslacaoArrasto] = useState<PontoAxial | null>(null);
  const cancelarArrastoObjeto = useCallback(() => {
    arrastoObjeto.current = null;
    setGiroArrasto(0);
    setTranslacaoArrasto(null);
  }, []);
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape") cancelarArrastoObjeto(); };
    window.addEventListener("keydown", aoTeclar);
    window.addEventListener("blur", cancelarArrastoObjeto);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener("blur", cancelarArrastoObjeto);
      cancelarArrastoObjeto();
    };
  }, [ferramenta, anotacoesSceneId, encaixarObjetosNaGrade, cancelarArrastoObjeto]);

  function aplicarGiro(objeto: ObjetoCena, passos: number, soltar: boolean) {
    const destino = girarObjeto(objeto.celulas, objeto.deslocamento ?? { q: 0, r: 0 }, passos);
    if (destino.celulas.some(c => {
      const col = c.q + Math.floor(c.r/2);
      return col < 0 || col >= cena.largura || c.r < 0 || c.r >= cena.altura;
    })) return;
    if (!soltar) setGiroArrasto(passos);
    else if (passos % 6) onMoverObjeto?.(objeto.id, destino.celulas, destino.deslocamento, ((objeto.rotacao ?? 0) + passos + 6) % 6);
  }

  function iniciarManipulacao(e: React.PointerEvent<SVGElement>, objeto: ObjetoCena, girar: boolean) {
    if (e.button !== 0 || !e.isPrimary || !onMoverObjeto || cBloqueada("objetos") || objeto.travado) return;
    const ponto = pontoMundo(e.clientX, e.clientY);
    if (!ponto) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    suprimirClique.current = girar;
    arrastoObjeto.current = { pointerId: e.pointerId, objetoId: objeto.id, girar, ...ponto };
    onSelecionarObjeto?.(objeto.id);
    setHint(null);
  }

  function moverPeca(e: React.PointerEvent<SVGGElement>, objeto: ObjetoCena, soltar: boolean) {
    const gesto = arrastoObjeto.current;
    if (gesto?.pointerId !== e.pointerId || gesto.objetoId !== objeto.id) return;
    const ponto = pontoMundo(e.clientX, e.clientY);
    if (soltar) cancelarArrastoObjeto();
    if (!ponto) return;
    const dx = ponto.x - gesto.x, dy = ponto.y - gesto.y;
    const origem = objeto.deslocamento ?? { q: 0, r: 0 };
    if (gesto.girar) {
      const centro = hexParaPixel(centroObjeto(objeto.celulas), TAM);
      const offset = hexParaPixel(origem, TAM);
      const x = centro.x + offset.x, y = centro.y + offset.y;
      onFecharCartaoToken();
      const delta = Math.atan2(ponto.y-y, ponto.x-x) - Math.atan2(gesto.y-y, gesto.x-x);
      aplicarGiro(objeto, Math.round(delta/(Math.PI/3)), soltar);
      return;
    }
    if (Math.hypot(dx, dy) < 2) {
      setTranslacaoArrasto(null);
      return;
    }
    suprimirClique.current = true;
    onFecharCartaoToken();
    const base = hexParaPixel(origem, TAM);
    const inteira = pixelParaHex(base.x + dx, base.y + dy, TAM);
    const total = encaixarObjetosNaGrade ? inteira : pixelParaHexExato(base.x + dx, base.y + dy, TAM);
    const celulas = objeto.celulas.map(c => ({ ...c, q: c.q + inteira.q, r: c.r + inteira.r }));
    if (celulas.some(c => {
      const col = c.q + Math.floor(c.r / 2);
      return col < 0 || col >= cena.largura || c.r < 0 || c.r >= cena.altura;
    })) return;
    if (!soltar) setTranslacaoArrasto(total);
    else if (Math.abs(total.q - origem.q) + Math.abs(total.r - origem.r) > 0.000001) {
      onMoverObjeto?.(objeto.id, celulas, { q: total.q - inteira.q, r: total.r - inteira.r }, objeto.rotacao ?? 0);
    }
  }

  function avancarColocacao(e: React.PointerEvent) {
    const gesto = gestoObjeto.current;
    if (!gesto || gesto.id !== e.pointerId) return;
    const pt = pontoMundo(e.clientX, e.clientY);
    if (!pt) return;
    const delta = hexParaPixel(gesto.deslocamento, TAM);
    const h = pixelParaHex(pt.x - delta.x, pt.y - delta.y, TAM);
    const coluna = h.q + Math.floor(h.r / 2);
    if (h.r < 0 || h.r >= cena.altura || coluna < 0 || coluna >= cena.largura) return;
    const rigido = presetColocacao !== "muro" && presetColocacao !== "entulho" && presetColocacao !== "barril";
    if (rigido || (!encaixarObjetosNaGrade && presetColocacao !== "barril")) {
      const ponta = encaixarObjetosNaGrade ? h : pixelParaHexExato(pt.x - delta.x, pt.y - delta.y, TAM);
      const linha = linhaDoObjeto(gesto.inicio, h, ponta);
      if (!linha.length || linha.some(c => c.q + Math.floor(c.r/2) < 0 || c.q + Math.floor(c.r/2) >= cena.largura)) return;
      gesto.marcadas = new Map(linha.map(c => [hexKey(c), c]));
      setPreviaObjeto(linha);
      return;
    }
    if (hexIguais(h, gesto.ultima)) return;
    for (const passo of hexLinha(gesto.ultima, h)) {
      const col = passo.q + Math.floor(passo.r / 2);
      if (gesto.marcadas.size >= 64) break;
      if (col >= 0 && col < cena.largura) gesto.marcadas.set(hexKey(passo), passo);
    }
    gesto.ultima = h;
    setPreviaObjeto([...gesto.marcadas.values()]);
  }

  const [tracoPreview, setTracoPreview] = useState<PontoAxial[]>([]);
  const [movimentoAnotacao, setMovimentoAnotacao] = useState<{ id: string; dq: number; dr: number } | null>(null);
  const limparGestoAnotacaoRef = useRef<(() => void) | null>(null);
  useEffect(() => () => limparGestoAnotacaoRef.current?.(), []);
  useEffect(() => { limparGestoAnotacaoRef.current?.(); setTracoPreview([]); setMovimentoAnotacao(null); }, [anotacoesSceneId, ferramenta]);

  const axialDoPonteiroAnotacao = useCallback((clientX: number, clientY: number) => {
    const p = pontoMundo(clientX, clientY);
    return p ? mundoParaAxial(p.x, p.y, TAM) : null;
  }, [pontoMundo]);

  const pressionarParaAnotacao = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || (ferramenta !== "desenhar" && ferramenta !== "texto")
      || !cVisivel("anotacoes") || cBloqueada("anotacoes")) return;
    if ((e.target as Element).closest("[data-annotation-id]")) return;
    const inicio = axialDoPonteiroAnotacao(e.clientX, e.clientY);
    if (!inicio) return;
    e.preventDefault(); e.stopPropagation();
    onSelecionarAnotacao?.(null);
    if (ferramenta === "texto") { onInserirTexto?.(inicio); return; }
    let pontos: PontoAxial[] = [inicio];
    let frame = 0;
    const mover = (ev: PointerEvent) => {
      const p = axialDoPonteiroAnotacao(ev.clientX, ev.clientY);
      if (!p) return;
      const ultimo = pontos[pontos.length - 1];
      if (Math.hypot(p.q - ultimo.q, p.r - ultimo.r) < 0.012) return;
      if (pontos.length < 4096) pontos.push(p);
      if (!frame) frame = requestAnimationFrame(() => { setTracoPreview(pontos.slice()); frame = 0; });
    };
    const limpar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("blur", cancelar);
      if (frame) cancelAnimationFrame(frame);
      limparGestoAnotacaoRef.current = null;
      setTracoPreview([]);
    };
    const soltar = (ev: PointerEvent) => {
      const p = axialDoPonteiroAnotacao(ev.clientX, ev.clientY);
      if (p && Math.hypot(p.q - pontos[pontos.length - 1].q, p.r - pontos[pontos.length - 1].r) > 0.01) pontos = [...pontos, p];
      limpar();
      if (pontos.length > 1) onCriarTraco?.(pontos);
    };
    const cancelar = () => limpar();
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("blur", cancelar);
    limparGestoAnotacaoRef.current = limpar;
    setTracoPreview(pontos);
  }, [ferramenta, camadas, axialDoPonteiroAnotacao, onSelecionarAnotacao, onInserirTexto, onCriarTraco]);

  const pressionarAnotacao = useCallback((e: React.PointerEvent<SVGGElement>, a: AnotacaoCena) => {
    if (e.button !== 0 || !onSelecionarAnotacao || cBloqueada("anotacoes")
      || (ferramenta === "desenhar" ? a.tipo !== "desenho" : ferramenta === "texto" ? a.tipo !== "texto" : true)) return;
    e.preventDefault(); e.stopPropagation();
    onSelecionarAnotacao(a.id);
    if (!podeEditarAnotacao?.(a)) return;
    const inicio = axialDoPonteiroAnotacao(e.clientX, e.clientY);
    if (!inicio) return;
    let delta = { dq: 0, dr: 0 };
    const mover = (ev: PointerEvent) => {
      const p = axialDoPonteiroAnotacao(ev.clientX, ev.clientY);
      if (!p) return;
      delta = { dq: p.q - inicio.q, dr: p.r - inicio.r };
      setMovimentoAnotacao({ id: a.id, ...delta });
    };
    const limpar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("blur", cancelar);
      setMovimentoAnotacao(null);
      limparGestoAnotacaoRef.current = null;
    };
    const soltar = () => {
      limpar();
      if (Math.hypot(delta.dq, delta.dr) > 0.02) onMoverAnotacao?.(a.id, a.pontos.map((p) => ({ q: p.q + delta.dq, r: p.r + delta.dr })));
    };
    const cancelar = () => limpar();
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("blur", cancelar);
    limparGestoAnotacaoRef.current = limpar;
  }, [camadas, ferramenta, axialDoPonteiroAnotacao, onSelecionarAnotacao, onMoverAnotacao, podeEditarAnotacao]);

  // Espelho síncrono do `arrasto` mais recente — `soltar()` precisa
  // dele pra chamar `onSoltarToken` (um efeito colateral real: dispara
  // a animação, chama o servidor) FORA do updater de `setArrasto`.
  // Chamar um efeito colateral DE DENTRO de um updater de `setState` é
  // o mesmo anti-padrão já corrigido antes nesta base de código — React
  // pode invocar o updater mais de uma vez (achado real aqui: em
  // desenvolvimento, isso disparava `onSoltarToken` duas vezes pro
  // MESMO gesto de soltar, a segunda com uma revisão já desatualizada
  // pela primeira, que o servidor recusava — antes disto isso passava
  // despercebido porque uma recusa só mostrava uma mensagem de erro;
  // com a animação de retração da rejeição, a segunda chamada passou a
  // puxar o token visivelmente de volta pra origem logo depois dele
  // chegar no destino certo).
  const arrastoRef = useRef<typeof arrasto>(null);
  // Coordenada de tela em que o gesto começou. O cartão do token só
  // fecha quando o ponteiro realmente cruza o limiar de arrasto — não
  // no pointerdown — para o clique simples continuar alternando o
  // cartão normalmente.
  const inicioArrastoTelaRef = useRef<{ x: number; y: number; cartaoFechado: boolean } | null>(null);

  /**
   * ACOMPANHANTES do arrasto em grupo — congelados no INÍCIO do gesto,
   * nunca relidos de `idsSelecionados` durante ele: a formação que
   * começou a se mover é a que termina de se mover, mesmo que a
   * seleção mude no meio (e ela muda, por exemplo, se o gesto for
   * cancelado e recomeçado). Cada um guarda o vetor FIXO que o separa
   * do líder e a pegada na orientação atual — as duas coisas que a
   * translação precisa e que não mudam durante o deslocamento.
   */
  const [acompanhantes, setAcompanhantes] = useState<{ tokenId: string; deslocamento: Hex; exato: PontoAxial; pegada: Pegada }[]>([]);
  const acompanhantesRef = useRef(acompanhantes);
  useEffect(() => { acompanhantesRef.current = acompanhantes; }, [acompanhantes]);
  /** Cena sem grade: quem está na mão (o primeiro é o do ponteiro), por onde passou, e o desenho disso. */
  const membrosLivresRef = useRef<MembroLivre[]>([]);
  const trilhaLivreRef = useRef<TrilhaLivre | null>(null);
  const arrastoLivreRef = useRef<AlcaArrastoLivre | null>(null);
  const encerrarArrasto = useCallback(() => {
    trilhaLivreRef.current = null;
    arrastoLivreRef.current?.desenhar(null);
    arrastoRef.current = null;
    inicioArrastoTelaRef.current = null;
    acompanhantesRef.current = [];
    setArrasto(null);
    setAcompanhantes([]);
  }, []);

  // ── Token NA MÃO ─────────────────────────────────────────────────
  // Passado o limiar de clique, uma cópia do próprio token (retrato,
  // anel, tudo) segue o ponteiro 1:1, guardando o ponto onde foi pego,
  // e o original fica apagado na origem. A cópia é escrita direto no
  // DOM, uma vez por quadro, sem React; só a troca de hex (trilha,
  // destino aceso, distância) passa pelo estado. A trilha segue o
  // CENTRO do token, não o ponteiro: pegar pela borda não empurra a
  // conta uma casa pra frente.
  const [naMao, setNaMao] = useState<string[] | null>(null);
  const maoRef = useRef<SVGGElement | null>(null);
  const [giros] = useState(criarGiros);
  /** Para onde cada token na mão olhava ao ser pego, em graus. */
  const olharDaPegaRef = useRef<ReadonlyMap<string, number>>(new Map());
  /** Os tokens na mão olham para onde vão ficar olhando se forem soltos agora. `null`: para onde olhavam. */
  const virarNaMao = useCallback((direcao: number | null) => {
    for (const [id, antes] of olharDaPegaRef.current) giros.apontar(`mao:${id}`, direcao === null ? antes : grausDaDirecao(direcao));
  }, [giros]);
  const direcaoDaMao = (pontos: readonly Hex[]) => direcaoDoCaminho(pontos.map((h) => hexParaPixel(h, TAM)), 2 * Math.sqrt(3) * TAM, !usaGrade);
  const devolucaoRef = useRef(0);
  const gestoMaoRef = useRef<{
    pointerId: number | null;
    /** Ponteiro em relação ao centro do token, em pixels do mundo. */
    pega: { x: number; y: number };
    /** Onde o token estava ao ser pego — é pra lá que ele volta se o gesto não mover nada. */
    base: { x: number; y: number };
    pos: { x: number; y: number };
    cliente: { x: number; y: number };
    inicio: { x: number; y: number };
    naMao: boolean;
    /** Medidas tiradas uma vez, ao passar o limiar: nenhum quadro lê layout. */
    inversa: DOMMatrix | null;
    escalaTela: number;
    rect: DOMRect | null;
    quadro: number;
    antes: number;
    saiuDaBorda: boolean;
    naBordaDesde: number;
    /** Alt apertado agora (só o narrador). */
    atravessa: boolean;
    /** Passou por uma parede com Alt neste gesto: soltar não desfaz. */
    atravessou: boolean;
    /** A parede está segurando a cópia, ou ela ainda está voltando para a mão. */
    presa: boolean;
  } | null>(null);
  const paredesDoArrastoRef = useRef({ barreiras: barreirasParedes, trechos: trechosParedes ?? [], podeAtravessar: podeAtravessarParede });
  paredesDoArrastoRef.current = { barreiras: barreirasParedes, trechos: trechosParedes ?? [], podeAtravessar: podeAtravessarParede };

  // A cópia nasce quando o token vai pra mão e some quando ele assenta.
  useLayoutEffect(() => {
    const camada = maoRef.current;
    if (!camada) return;
    camada.replaceChildren();
    camada.classList.remove("is-erguida");
    if (!naMao) return;
    const svg = svgRef.current;
    const NS = "http://www.w3.org/2000/svg";
    const olhares = new Map(cena.tokens.filter((t) => naMao.includes(t.id)).map((t) => [t.id, grausDaDirecao(t.direcao)]));
    olharDaPegaRef.current = olhares;
    const desligar: (() => void)[] = [];
    for (const [i, id] of naMao.entries()) {
      const original = svg?.querySelector<SVGGElement>(`g.rv-token[data-token-id="${CSS.escape(id)}"]`);
      if (!original) continue;
      const copia = original.cloneNode(true) as SVGGElement;
      for (const a of ["transform", "opacity", "tabindex", "role", "data-token-id", "aria-label"]) copia.removeAttribute(a);
      copia.setAttribute("aria-hidden", "true");
      // Na mão vai só o token: alça de girar, anel de seleção, halo de
      // direção, marca de "pode agir" e nome voltam quando ele assenta.
      copia.querySelectorAll(".rv-token-alca-rotacao, .rv-token-alca-rotacao-toque, .rv-token-anel-selecao, .rv-token-halo-frontal, .rv-token-apto, .rv-token-nome").forEach((n) => n.remove());
      const seguidor = i === 0 ? null : acompanhantesRef.current.find((s) => s.tokenId === id);
      const d = seguidor ? hexParaPixel(seguidor.exato, TAM) : { x: 0, y: 0 };
      const peca = document.createElementNS(NS, "g");
      peca.setAttribute("transform", `translate(${d.x} ${d.y})`);
      const erguer = document.createElementNS(NS, "g");
      erguer.setAttribute("class", "rv-mao-peca");
      erguer.append(copia);
      peca.append(erguer);
      camada.append(peca);
      const olhar = copia.querySelector<SVGGElement>(".rv-token-olhar");
      if (!olhar) continue;
      const parar = giros.ligar(`mao:${id}`, olhar, olhares.get(id) ?? 0);
      // Ao pousar, o token de verdade segue o giro de onde a cópia estava.
      desligar.push(() => { giros.assumir(id, `mao:${id}`); parar(); });
    }
    const g = gestoMaoRef.current;
    if (g) camada.setAttribute("transform", `translate(${g.pos.x} ${g.pos.y})`);
    // Um quadro depois, pra subida ter de onde sair.
    const q = requestAnimationFrame(() => camada.classList.add("is-erguida"));
    return () => { cancelAnimationFrame(q); for (const f of desligar) f(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naMao]);

  // A luz de um token vai na mão junto com ele: o pintor pergunta, a cada quadro, onde a cópia está.
  const iluminadorRef = useRef<Iluminador | null>(null);
  const luzNaMaoRef = useRef<string[] | null>(null);
  useLayoutEffect(() => {
    luzNaMaoRef.current = luz?.segueMao ? naMao : null;
    if (luzNaMaoRef.current) iluminadorRef.current?.pedir();
  }, [naMao, luz?.segueMao]);
  const pontoNaMao = useCallback((id: string) => {
    const i = luzNaMaoRef.current?.indexOf(id) ?? -1, camada = maoRef.current;
    if (i < 0 || !camada) return null;
    const [a, b] = [camada, camada.children[i]].map((el) => /translate\((\S+) (\S+)\)/.exec(el?.getAttribute("transform") ?? ""));
    return a && b ? { x: (Number(a[1]) + Number(b[1])) / TAM, y: (Number(a[2]) + Number(b[2])) / TAM } : null;
  }, []);

  // Todos os OUTROS tokens são obstáculo pro pathfinding — o projeto
  // não distingue token "atravessável" de "bloqueante" hoje, então
  // trata todos uniformemente (decisão explícita, não uma lacuna). É a
  // UNIÃO de TODAS as células da PEGADA de cada token alheio — nunca só
  // a âncora — senão um token multicelular "vazaria" colisão pelas
  // bordas. O próprio token em arrasto nunca entra aqui: ele pode sair
  // da própria pegada sem ela continuar "ocupada por ele mesmo".
  const ocupados = useMemo(() => {
    const s = new Set<string>();
    // Nem o líder nem os acompanhantes entram: TODOS saem das próprias
    // células no mesmo instante, e contá-los como obstáculo faria o
    // grupo colidir consigo mesmo no primeiro passo.
    const doGrupo = new Set(acompanhantes.map((a) => a.tokenId));
    for (const t of cena.tokens) {
      if (t.id === arrasto?.tokenId || doGrupo.has(t.id)) continue;
      const pegada = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
      for (const c of projetarPegada(t.pos, pegada)) s.add(hexKey(c));
    }
    return s;
  }, [cena.tokens, arrasto?.tokenId, acompanhantes]);

  /* No arrasto, `ocupados` já exclui quem está sendo movido. */
  const terrenoDoArrasto = useMemo(() => terrenoComCriaturas(terrenoParaRota, ocupados), [terrenoParaRota, ocupados]);

  // Pegada do token EM ARRASTO, na orientação atual — constante durante
  // todo o deslocamento (a orientação não muda arrastando, ver
  // `_dominio/pegada.ts`). `undefined` quando não há arrasto — o
  // pathfinding cai no padrão de 1 célula.
  const pegadaEmArrasto: Pegada | undefined = useMemo(() => {
    if (!arrasto) return undefined;
    const tok = cena.tokens.find((t) => t.id === arrasto.tokenId);
    if (!tok) return undefined;
    return pegadaEfetiva({ categoria: tok.tamanho, orientacao: tok.orientacao, pegadaPersonalizada: tok.pegadaPersonalizada });
  }, [arrasto, cena.tokens]);

  /** O que o domínio precisa saber sobre os acompanhantes — só vetor e pegada, nunca o token inteiro. */
  const grupoParaRota = useMemo(
    () => acompanhantes.map(({ deslocamento, pegada }) => ({ deslocamento, pegada })),
    [acompanhantes],
  );

  /**
   * Começa o arrasto e devolve SE ele começou — quem chama (o
   * `pointerdown` do token) usa a resposta pra decidir se pode
   * preservar uma seleção múltipla ou se deve colapsá-la na hora.
   *
   * Os acompanhantes são os OUTROS tokens selecionados que esta pessoa
   * também pode mover. Quem ela não pode mover fica pra trás em vez de
   * abortar o gesto inteiro: selecionar por caixa costuma pegar token
   * alheio junto, e perder o gesto por causa disso seria pior que mover
   * só o que é seu.
   */
  const iniciarArrasto = useCallback((tokenId: string, origem: Hex, clientX: number, clientY: number, pointerId?: number): boolean => {
    if (ferramenta !== "interagir") return false;
    if (podeMoverToken && !podeMoverToken(tokenId)) return false;
    // Um token voltando pra origem é largado ali na hora.
    if (devolucaoRef.current) { cancelAnimationFrame(devolucaoRef.current); devolucaoRef.current = 0; setNaMao(null); }
    // Onde o token está DESENHADO agora — no meio de um encaixe não é o
    // centro do hex, e pegá-lo no ar não pode fazê-lo pular.
    const no = svgRef.current?.querySelector<SVGGElement>(`g.rv-token[data-token-id="${CSS.escape(tokenId)}"]`);
    const lido = no?.getAttribute("transform")?.match(/translate\(\s*(-?[\d.e+-]+)[\s,]+(-?[\d.e+-]+)/);
    const tokDaPega = cena.tokens.find((t) => t.id === tokenId);
    const base = lido
      ? { x: Number(lido[1]), y: Number(lido[2]) }
      : hexParaPixel({ q: origem.q + (tokDaPega?.offset?.q ?? 0), r: origem.r + (tokDaPega?.offset?.r ?? 0) }, TAM);
    const mundo = pontoMundo(clientX, clientY);
    gestoMaoRef.current = {
      pointerId: pointerId ?? null,
      pega: mundo ? { x: mundo.x - base.x, y: mundo.y - base.y } : { x: 0, y: 0 },
      base, pos: base, cliente: { x: clientX, y: clientY }, inicio: { x: clientX, y: clientY },
      naMao: false, inversa: null, escalaTela: 1, rect: null, quadro: 0, antes: 0, saiuDaBorda: false, naBordaDesde: 0,
      atravessa: false, atravessou: false, presa: false,
    };
    const emGrupo = onSoltarTokens && (idsSelecionados?.includes(tokenId) ?? false)
      ? cena.tokens.filter((t) => t.id !== tokenId
          && (idsSelecionados?.includes(t.id) ?? false)
          && (podeMoverToken?.(t.id) ?? true))
      : [];
    const inicial = iniciarArrastoToken(tokenId, origem);
    arrastoRef.current = inicial;
    inicioArrastoTelaRef.current = { x: clientX, y: clientY, cartaoFechado: false };
    const exatoDe = (t: TokenApresentacao): PontoAxial => ({ q: t.pos.q + (t.offset?.q ?? 0), r: t.pos.r + (t.offset?.r ?? 0) });
    const noMao = tokDaPega ? [tokDaPega, ...emGrupo] : [];
    membrosLivresRef.current = noMao.map((t) => ({
      tokenId: t.id, celula: t.pos, exato: exatoDe(t),
      pegada: pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
    }));
    trilhaLivreRef.current = !usaGrade && tokDaPega ? iniciarTrilha(exatoDe(tokDaPega)) : null;
    const seguidores = emGrupo.map((t) => ({
      tokenId: t.id,
      deslocamento: { q: t.pos.q - origem.q, r: t.pos.r - origem.r },
      exato: usaGrade || !tokDaPega ? { q: t.pos.q - origem.q, r: t.pos.r - origem.r } : subtrair(exatoDe(t), exatoDe(tokDaPega)),
      pegada: pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
    }));
    acompanhantesRef.current = seguidores;
    setAcompanhantes(seguidores);
    setArrasto(inicial);
    // Apertou, já subiu: o token vai pra mão no aperto, antes de andar.
    // Soltar sem mover o devolve ao lugar (`devolver`).
    setNaMao([tokenId, ...seguidores.map((s) => s.tokenId)]);
    return true;
  }, [ferramenta, podeMoverToken, onSoltarTokens, idsSelecionados, cena.tokens, pontoMundo, usaGrade]);

  // ── Alça de rotação (arrastar no mapa) ────────────────────────────
  // Estado LOCAL a este componente, mesmo espírito de `arrasto`: a
  // prévia (ângulo → uma das 6 orientações, validade célula a célula)
  // não precisa subir pro pai a cada pixel — só o COMMIT final
  // (`onRotacaoAlcaSolta`) sai daqui. Diferente do arrasto de token
  // (que usa listeners GLOBAIS de `window`), este gesto usa
  // `setPointerCapture` de verdade — pedido explícito — então os
  // handlers ficam DIRETO no elemento da alça (todo evento pro mesmo
  // `pointerId` é roteado pra ele, não importa onde o cursor esteja).
  type EstadoRotacaoAlca = {
    tokenId: string;
    /** DIREÇÃO (olhar), não pegada — ver o comentário da alça. */
    orientacaoInicial: number;
    orientacaoAtual: number;
    valida: boolean;
    inicioClientXY: { x: number; y: number };
    moveuSignificativamente: boolean;
    /** Graus entre o olhar e a alça, congelados no começo do gesto. */
    desvio: number;
  };
  const [rotacaoAlca, setRotacaoAlca] = useState<EstadoRotacaoAlca | null>(null);
  const rotacaoAlcaRef = useRef<EstadoRotacaoAlca | null>(null);

  /* SEM VALIDAÇÃO AQUI (0135). A alça virou o OLHAR, e olhar não ocupa
     célula nenhuma: não há terreno pra bloquear nem token pra
     atropelar, e por isso nenhuma direção pode ser recusada. Girar a
     FORMA — que de fato muda o que o token ocupa — saiu deste gesto e
     virou uma ação própria no menu do token, onde a recusa faz
     sentido. */

  /**
   * Em que lado do olhar fica a alça, em graus: na frente, ou no lado livre
   * mais perto. Quem anda até alguém termina olhando para ele, e ali a alça
   * cobriria o vizinho e pegaria os cliques dele.
   */
  const desvioDaAlca = (t: (typeof cena.tokens)[number]): number => {
    const disco = (x: typeof t) => TAM * 0.82 * TAMANHOS[x.tamanho].escala;
    const centro = (x: typeof t) => hexParaPixel(corposNoMapa.get(x.id)?.centro ?? x.pos, TAM);
    const c = centro(t), braco = disco(t) + 22, frente = grausDaDirecao(t.direcao);
    const vizinhos = cena.tokens.filter((x) => x.id !== t.id).map((x) => ({ ...centro(x), r: disco(x) + 13 })).filter((v) => Math.hypot(v.x - c.x, v.y - c.y) < braco + v.r);
    return [0, 60, -60, 120, -120, 180].find((d) => {
      const a = ((frente + d) * Math.PI) / 180, x = c.x + Math.cos(a) * braco, y = c.y + Math.sin(a) * braco;
      return vizinhos.every((v) => Math.hypot(v.x - x, v.y - y) >= v.r);
    }) ?? 0;
  };

  const iniciarRotacaoAlca = useCallback((t: TokenApresentacao, e: React.PointerEvent, desvio: number) => {
    if (ferramenta !== "interagir") return;
    // Nunca deixa o MESMO gesto começar seleção/arrasto/pan por baixo
    // da alça — a captura de ponteiro sozinha não impede isso, porque
    // o `pointerdown` ainda passaria pela árvore normal de eventos
    // antes da captura entrar em vigor.
    e.stopPropagation();
    /* A CAPTURA PODE FALHAR e não é motivo pra derrubar a mesa: o
       ponteiro some entre o `pointerdown` e esta linha (um `pointercancel`
       do sistema, uma caneta levantada, um evento sintético de teste) e
       o navegador lança `NotFoundError`. O gesto sem captura ainda
       funciona enquanto o cursor ficar sobre a alça; sem o `try`, a
       exceção subia até o boundary e a página inteira virava tela de
       erro. */
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
    const inicial: EstadoRotacaoAlca = {
      tokenId: t.id, orientacaoInicial: t.direcao, orientacaoAtual: t.direcao, valida: true,
      inicioClientXY: { x: e.clientX, y: e.clientY }, moveuSignificativamente: false, desvio,
    };
    rotacaoAlcaRef.current = inicial;
    setRotacaoAlca(inicial);
  }, [ferramenta]);

  const moverRotacaoAlca = useCallback((e: React.PointerEvent) => {
    const atual = rotacaoAlcaRef.current;
    if (!atual) return;
    const t = cena.tokens.find((x) => x.id === atual.tokenId);
    if (!t) return;
    const distTotal = Math.hypot(e.clientX - atual.inicioClientXY.x, e.clientY - atual.inicioClientXY.y);
    const moveuSignificativamente = atual.moveuSignificativamente || distTotal >= LIMIAR_ARRASTO_PX;
    const pMundo = pontoMundo(e.clientX, e.clientY);
    if (!pMundo) return;
    const pAncora = hexParaPixel({ q: t.pos.q + (t.offset?.q ?? 0), r: t.pos.r + (t.offset?.r ?? 0) }, TAM);
    const pegadaAtual = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
    const origLocal = hexParaPixel(origemMecanica(pegadaAtual), TAM);
    const dx = pMundo.x - (pAncora.x + origLocal.x);
    const dy = pMundo.y - (pAncora.y + origLocal.y);
    // Só reavalia a orientação depois de cruzar o limiar de arrasto —
    // um tremor de poucos pixels não deve "escolher" uma direção
    // ainda; é exatamente o que permite distinguir clique de arrasto
    // no soltar (ver `soltarRotacaoAlca`).
    const novaOrientacao = moveuSignificativamente ? normalizarDirecao(direcaoDoVetor(dx, dy, !usaGrade) + atual.desvio / 60) : atual.orientacaoAtual;
    const novo: EstadoRotacaoAlca = { ...atual, orientacaoAtual: novaOrientacao, valida: true, moveuSignificativamente };
    rotacaoAlcaRef.current = novo;
    setRotacaoAlca(novo);
  }, [cena.tokens, pontoMundo, usaGrade]);

  const finalizarRotacaoAlca = useCallback((confirmar: boolean) => {
    const atual = rotacaoAlcaRef.current;
    rotacaoAlcaRef.current = null;
    setRotacaoAlca(null);
    if (!confirmar || !atual) return;
    // Clique simples (sem arrasto significativo): passo de 60° no
    // sentido horário — alternativa acessível, melhor em touch. Um
    // arrasto de verdade já escolheu `orientacaoAtual` célula a
    // célula; um clique nunca cruzou o limiar, então `orientacaoAtual`
    // ainda é igual à inicial — o passo de 60° é aplicado por cima
    // dela aqui, não durante o movimento.
    if (!atual.moveuSignificativamente) {
      const passoClique = normalizarDirecao(atual.orientacaoInicial + 1);
      onRotacaoAlcaSolta?.(atual.tokenId, passoClique);
      return;
    }
    if (atual.orientacaoAtual === atual.orientacaoInicial) return; // sem mudança real — nunca chama RPC
    onRotacaoAlcaSolta?.(atual.tokenId, atual.orientacaoAtual);
  }, [onRotacaoAlcaSolta]);

  const soltarRotacaoAlca = useCallback((e: React.PointerEvent) => {
    // Mesma razão do `setPointerCapture`: soltar uma captura que já não
    // existe lança, e o gesto já terminou de qualquer forma.
    try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* já solta */ }
    finalizarRotacaoAlca(true);
  }, [finalizarRotacaoAlca]);
  // `pointercancel`/perda de captura — encerra com segurança, SEM
  // persistir nada (gesto interrompido pelo sistema/navegador, nunca
  // uma confirmação do usuário).
  const cancelarRotacaoAlca = useCallback(() => { finalizarRotacaoAlca(false); }, [finalizarRotacaoAlca]);

  // Teclado — INSTANTÂNEO, nunca um gesto de arrasto por teclas: cada
  // tecla já é a decisão final (mesmo espírito do clique simples), não
  // uma prévia que precisa de confirmação separada. Passa direto pela
  // MESMA `onRotacaoAlcaSolta` (⇒ `aplicarRotacaoAbsoluta` em
  // VttClient.tsx) que o clique/arrasto já usam — mesma RPC canônica,
  // mesma guarda de revisão/RPC-em-voo, mesmo registro de undo/redo
  // como UMA operação. Nunca decide autorização aqui: só chega neste
  // handler quem já passou por `mostrarAlca` (autorização/seleção
  // única/ferramenta já resolvidos por quem chama).
  const tecladoRotacaoAlca = useCallback((t: TokenApresentacao, e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowRight": case "e": case "E":
        e.preventDefault();
        onRotacaoAlcaPasso?.(t.id, 1);
        return;
      case "ArrowLeft": case "q": case "Q":
        e.preventDefault();
        onRotacaoAlcaPasso?.(t.id, -1);
        return;
      case "Home":
        e.preventDefault();
        onRotacaoAlcaSolta?.(t.id, 0);
        return;
      case "Escape":
        // Defensivo: se por algum motivo um gesto de ponteiro estiver
        // ativo enquanto o foco de teclado também está na alça, Esc
        // cancela a prévia sem persistir — mesmo caminho do gesto de
        // arrasto. Fora de gesto (o caso comum de uso por teclado) é
        // um no-op seguro, já que não há prévia nenhuma pra desfazer.
        if (rotacaoAlcaRef.current) { e.preventDefault(); cancelarRotacaoAlca(); }
        return;
      default:
        return;
    }
  }, [onRotacaoAlcaSolta, onRotacaoAlcaPasso, cancelarRotacaoAlca]);

  // Esc durante o gesto: cancela a prévia, restaura a orientação
  // inicial (nunca escreve nada — a orientação exibida já É a
  // persistida, já que este estado é só uma prévia local), sem RPC.
  useEffect(() => {
    if (!rotacaoAlca) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); cancelarRotacaoAlca(); }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [rotacaoAlca, cancelarRotacaoAlca]);

  useEffect(() => {
    if (!conversorPontoRef) return;
    const ref = conversorPontoRef;
    ref.current = (x, y) => {
      const p = pontoMundo(x, y);
      return p ? mundoParaAxial(p.x, p.y, TAM) : null;
    };
    return () => { ref.current = null; };
  }, [conversorPontoRef, pontoMundo]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !ancoraPonteiroRef) return;
    const ref = ancoraPonteiroRef;
    function aoMover(e: PointerEvent) {
      const p = pontoMundo(e.clientX, e.clientY);
      ref.current = p ? mundoParaAxial(p.x, p.y, TAM) : null;
    }
    function aoSair() { ref.current = null; }
    svg.addEventListener("pointermove", aoMover);
    svg.addEventListener("pointerleave", aoSair);
    return () => {
      svg.removeEventListener("pointermove", aoMover);
      svg.removeEventListener("pointerleave", aoSair);
      ref.current = null;
    };
  }, [ancoraPonteiroRef, pontoMundo]);

  // ── Gesto de IMAGEM: mover e escalar ───────────────────────────────
  //
  // Deliberadamente SEPARADO de `arrasto` (o de token), e não uma
  // variante dele. O arrasto de token carrega rota, pathfinding,
  // pegada, trilha e colisão; imagem não tem nada disso — ela flutua
  // livre em coordenada contínua, sem encaixar em célula e sem
  // consultar terreno. Enfiar os dois no mesmo estado significaria um
  // punhado de campos sempre nulos num deles e uma condição de "qual
  // modo é este" em cada leitura.
  //
  // O gesto vive num ref e só produz UMA escrita, no `pointerup` —
  // mesma disciplina do token: nada é persistido durante o arraste. O
  // que muda durante o gesto é só o `transform` de prévia, aplicado no
  // SVG sem passar pelo servidor.
  const gestoImagemRef = useRef<{
    id: string;
    canto: CantoImagem | "girar" | null;
    /** Ponto de mundo onde a pressão começou. */
    origem: { x: number; y: number };
    /** Estado da imagem no início — a prévia é sempre relativa a ele. */
    inicial: ImagemCena;
  } | null>(null);
  const [previaImagem, setPreviaImagem] = useState<
    { id: string; dx: number; dy: number; escala: number; giro: number } | null
  >(null);
  /* Mesmo motivo do `arrastoRef`: `soltar()` é efeito colateral real
     (chama o servidor) e precisa do valor do gesto que acabou de
     acontecer, não do que o último commit refletiu. */
  const previaImagemRef = useRef<typeof previaImagem>(null);
  previaImagemRef.current = previaImagem;

  /**
   * A lista que o SVG desenha — igual à recebida, exceto pela imagem
   * em gesto, que ganha a prévia aplicada. A prévia vive só aqui: o
   * servidor não sabe dela até o `pointerup`, e é isso que faz um
   * arraste custar uma escrita e não trinta.
   */
  const imagensDesenhaveis = useMemo<readonly ImagemCena[]>(() => {
    const lista = imagensCena ?? [];
    if (!previaImagem) return lista;
    return lista.map((img) => {
      if (img.id !== previaImagem.id) return img;
      /* Escala e deslocamento CONVIVEM: arrastar um canto mantém o
         canto oposto parado, e isso muda tamanho e centro ao mesmo
         tempo. Antes eram exclusivos (ou escalava, ou movia), e por
         isso a escala só podia ser a partir do centro. */
      const escalada = previaImagem.escala !== 1
        ? {
            ...img,
            larguraM: img.larguraM * previaImagem.escala,
            // A altura explícita escala JUNTO — senão a imagem que
            // alguém distorceu de propósito voltaria à proporção do
            // arquivo no meio de um gesto de tamanho.
            alturaM: img.alturaM === null ? null : img.alturaM * previaImagem.escala,
          }
        : img;
      const girada = previaImagem.giro === 0
        ? escalada
        : { ...escalada, rotacaoGraus: img.rotacaoGraus + previaImagem.giro };
      if (previaImagem.dx === 0 && previaImagem.dy === 0) return girada;
      const r = retanguloDaImagem(img, TAM);
      const destino = mundoParaAxial(r.centroX + previaImagem.dx, r.centroY + previaImagem.dy, TAM);
      return { ...girada, centroQ: destino.q, centroR: destino.r };
    });
  }, [imagensCena, previaImagem]);

  const pressionarImagem = useCallback((id: string, canto: CantoImagem | "girar" | null, e: React.PointerEvent) => {
    const img = imagensCena?.find((i) => i.id === id);
    if (!img || img.travado) return;
    const p = pontoMundo(e.clientX, e.clientY);
    if (!p) return;
    e.stopPropagation();
    gestoImagemRef.current = { id, canto, origem: p, inicial: img };
    setPreviaImagem({ id, dx: 0, dy: 0, escala: 1, giro: 0 });
  }, [imagensCena, pontoMundo]);

  useEffect(() => {
    if (!previaImagem) return;

    function mover(e: PointerEvent) {
      const g = gestoImagemRef.current;
      const p = g ? pontoMundo(e.clientX, e.clientY) : null;
      if (!g || !p) return;
      const dx = p.x - g.origem.x;
      const dy = p.y - g.origem.y;

      if (g.canto === null) {
        setPreviaImagem({ id: g.id, dx, dy, escala: 1, giro: 0 });
        return;
      }

      if (g.canto === "girar") {
        /* GIRO em torno do CENTRO — o único centro de rotação que não
           faz a imagem fugir da mão. O ângulo é a diferença entre onde
           o ponteiro está e onde ele estava, não a direção absoluta:
           assim a haste não "salta" pro cursor no primeiro pixel.

           Livre por padrão, com Shift travando em passos de 15° —
           encostar um mapa na ortogonal é o caso comum, e é ele que
           merece o atalho, não o contrário. */
        const r = retanguloDaImagem(g.inicial, TAM);
        const anguloDe = (x: number, y: number) =>
          (Math.atan2(y - r.centroY, x - r.centroX) * 180) / Math.PI;
        let giro = anguloDe(p.x, p.y) - anguloDe(g.origem.x, g.origem.y);
        if (e.shiftKey) {
          const alvo = Math.round((g.inicial.rotacaoGraus + giro) / 15) * 15;
          giro = alvo - g.inicial.rotacaoGraus;
        }
        setPreviaImagem({ id: g.id, dx: 0, dy: 0, escala: 1, giro });
        return;
      }

      /* ESCALA PELO CANTO, com o canto OPOSTO ancorado — o gesto que
         todo VTT tem. A escala sai da distância ao ponto âncora (não ao
         centro), e o centro anda metade do que a imagem cresceu, que é
         o que mantém a âncora parada.

         Uniforme de propósito: arrastar um canto nunca DISTORCE. A
         distorção é deliberada e mora no ajuste fino, com um botão pra
         desfazer — esticar sem querer um mapa inteiro é o tipo de
         estrago que se descobre tarde. */
      const r = retanguloDaImagem(g.inicial, TAM);
      const ancoraX = g.canto === "tl" || g.canto === "bl" ? r.x + r.largura : r.x;
      const ancoraY = g.canto === "tl" || g.canto === "tr" ? r.y + r.altura : r.y;
      const antesX = Math.abs(g.origem.x - ancoraX);
      const antesY = Math.abs(g.origem.y - ancoraY);
      const agoraX = Math.abs(p.x - ancoraX);
      const agoraY = Math.abs(p.y - ancoraY);
      // Perto da âncora a razão explode (divisão por ~0): abaixo de um
      // limiar o gesto simplesmente não escala, em vez de saltar. O
      // eixo que domina é o que mais andou, para o gesto seguir a mão.
      const base = Math.max(antesX, antesY);
      const escala = base < 4
        ? 1
        : Math.max(0.05, (antesX >= antesY ? agoraX / antesX : agoraY / antesY));
      // Centro novo = âncora + metade do retângulo já escalado, no
      // sentido em que a imagem se estende a partir dela.
      const sinalX = r.centroX >= ancoraX ? 1 : -1;
      const sinalY = r.centroY >= ancoraY ? 1 : -1;
      const novoCentroX = ancoraX + sinalX * (r.largura * escala) / 2;
      const novoCentroY = ancoraY + sinalY * (r.altura * escala) / 2;
      setPreviaImagem({
        id: g.id,
        dx: novoCentroX - r.centroX,
        dy: novoCentroY - r.centroY,
        escala,
        giro: 0,
      });
    }

    function soltar() {
      const g = gestoImagemRef.current;
      gestoImagemRef.current = null;
      const previa = previaImagemRef.current;
      setPreviaImagem(null);
      if (!g || !previa) return;

      if (g.canto === null) {
        // Nada de `pixelParaHex`: a âncora é contínua de propósito. Um
        // fundo quase nunca cai sobre o centro de um hexágono, e
        // encaixar aqui desalinharia o mapa da grade por até meia
        // célula — o erro nº 1 de mapa em VTT.
        if (Math.abs(previa.dx) < 0.5 && Math.abs(previa.dy) < 0.5) return;
        const r = retanguloDaImagem(g.inicial, TAM);
        const destino = mundoParaAxial(r.centroX + previa.dx, r.centroY + previa.dy, TAM);
        onMoverImagem?.(g.id, destino.q, destino.r);
        return;
      }

      if (g.canto === "girar") {
        if (Math.abs(previa.giro) < 0.5) return;
        // Normalizado em [0, 360): o servidor guarda o ângulo, e um
        // "-730°" acumulado por gestos sucessivos desenharia igual mas
        // leria péssimo no painel.
        const graus = ((g.inicial.rotacaoGraus + previa.giro) % 360 + 360) % 360;
        onRotacionarImagem?.(g.id, graus);
        return;
      }

      if (Math.abs(previa.escala - 1) < 0.01) return;
      /* UMA escrita com tamanho e centro: duas (escalar, depois mover)
         fariam a segunda chegar com a revisão que a primeira
         invalidou, e quem assiste veria a imagem crescer e só depois
         pular de lugar. */
      const r = retanguloDaImagem(g.inicial, TAM);
      const centro = mundoParaAxial(r.centroX + previa.dx, r.centroY + previa.dy, TAM);
      onEscalarImagem?.(g.id, g.inicial.larguraM * previa.escala, centro);
    }

    // `pointercancel`/`blur` cancelam sem gravar, como no arrasto de
    // token: um gesto roubado pelo sistema não é um gesto concluído.
    function cancelar() {
      gestoImagemRef.current = null;
      setPreviaImagem(null);
    }
    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") cancelar();
    }

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("blur", cancelar);
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("blur", cancelar);
      window.removeEventListener("keydown", tecla);
    };
  }, [previaImagem !== null, pontoMundo, onMoverImagem, onEscalarImagem, onRotacionarImagem]);

  /** Quem não está na mão, para o arrasto sem grade. Lido na hora: a mesa anda durante o gesto. */
  const alheiosRef = useRef<{ corpos: Corpo[]; ocupados: ReadonlySet<string> }>({ corpos: [], ocupados: new Set() });
  if (arrasto && !usaGrade) {
    const naMaoIds = new Set([arrasto.tokenId, ...acompanhantes.map((a) => a.tokenId)]);
    alheiosRef.current = { corpos: [...corposNoMapa].filter(([id]) => !naMaoIds.has(id)).map(([, c]) => c), ocupados };
  }

  useEffect(() => {
    if (!arrasto) return;
    // Paredes lidas na hora: uma porta pode abrir ou fechar no meio do gesto.
    const ctxRota = () => ({
      barreiras: paredesDoArrastoRef.current.barreiras,
      sobreParede: (h: Hex) => centroNaParede(h, paredesDoArrastoRef.current.trechos),
      atravessaParede: gestoMaoRef.current?.atravessa ?? false,
      terreno: terrenoParaRota, ocupados, largura: cena.largura, altura: cena.altura, pegada: pegadaEmArrasto, grupo: grupoParaRota,
    });
    type Gesto = NonNullable<typeof gestoMaoRef.current>;

    /** Ponto do MUNDO sob o ponteiro, com a matriz medida ao passar o limiar. */
    function mundoDe(g: Gesto): { x: number; y: number } | null {
      if (!g.inversa) return pontoMundo(g.cliente.x, g.cliente.y);
      const p = new DOMPoint(g.cliente.x, g.cliente.y).matrixTransform(g.inversa);
      const { zoom: z, pan: pa } = zoomPanAtualRef.current;
      return { x: (p.x - pa.x) / z, y: (p.y - pa.y) / z };
    }

    /** Estende a trilha até `hex` e avisa a mesa quando a ponta troca de casa. */
    function irPara(hex: Hex) {
      const a = arrastoRef.current;
      if (!a) return;
      // `pegada` garante que CADA posição candidata valida a pegada
      // inteira, não só a âncora.
      const novo = moverDestino(a, hex, ctxRota());
      if (novo === a) return;
      const g = gestoMaoRef.current;
      if (g?.atravessa && novo.passosBloqueados.some(Boolean)) g.atravessou = true;
      // Síncrono: `soltar()` sempre lê o valor mais recente, mesmo numa
      // rajada de movimentos no mesmo laço de eventos.
      arrastoRef.current = novo;
      setArrasto(novo);
      const antes = posicaoVisual(a), depois = posicaoVisual(novo), olha = direcaoDaMao(novo.rota);
      virarNaMao(olha);
      if (onArrastoAoVivo && (!hexIguais(antes, depois) || a.rota.length !== novo.rota.length)) {
        onArrastoAoVivo({
          tokenIds: [novo.tokenId, ...acompanhantesRef.current.map((s) => s.tokenId)],
          lider: novo.tokenId, ponta: depois, metros: novo.rota.length - 1, ...(olha === null ? {} : { direcao: olha }),
        });
      }
    }

    /**
     * O mapa anda quando a mão encosta na borda — devagar na entrada da
     * faixa, mais rápido colado nela. Só depois que a mão FOI até lá:
     * pegar um token que já está perto da borda não sai arrastando o mapa.
     */
    function andarNaBorda(g: Gesto, agora: number, dt: number): boolean {
      if (!onPan || !g.rect) return false;
      const r = g.rect;
      const dentro = (d: number) => Math.min(1, Math.max(0, (MARGEM_BORDA_PX - d) / MARGEM_BORDA_PX));
      const vx = dentro(g.cliente.x - r.left) - dentro(r.right - g.cliente.x);
      const vy = dentro(g.cliente.y - r.top) - dentro(r.bottom - g.cliente.y);
      if (!vx && !vy) { g.saiuDaBorda = true; g.naBordaDesde = 0; return false; }
      const foiAteLa = g.saiuDaBorda
        || (g.cliente.x - g.inicio.x) * -Math.sign(vx) > 28
        || (g.cliente.y - g.inicio.y) * -Math.sign(vy) > 28;
      if (!foiAteLa) return false;
      if (!g.naBordaDesde) g.naBordaDesde = agora;
      const partida = Math.min(1, (agora - g.naBordaDesde) / 320);
      // `onPan` recebe unidades do viewBox; `escalaTela` é px de tela por unidade.
      const passo = (v: number) => (Math.sign(v) * v * v * VEL_BORDA_PX_S * partida * dt) / (g.escalaTela || 1);
      onPan(passo(vx), passo(vy));
      return true;
    }

    /** Até onde a parede deixa a mão ir, saindo do centro da ponta da trilha. */
    function segurarNaParede(g: Gesto, mao: { x: number; y: number }): { x: number; y: number } {
      const a = arrastoRef.current;
      const { trechos } = paredesDoArrastoRef.current;
      if (!a || g.atravessa || trechos.length === 0) return mao;
      const c = hexParaPixel(posicaoVisual(a), TAM);
      const t = ateAParede({ x: c.x / TAM, y: c.y / TAM }, { x: mao.x / TAM, y: mao.y / TAM }, trechos, 0.62);
      return t >= 1 ? mao : { x: c.x + (mao.x - c.x) * t, y: c.y + (mao.y - c.y) * t };
    }

    /** Sem grade: a mão andou. Atualiza a trilha, o desenho e a mesa; devolve o ponto em que o token fica. */
    function andarLivre(g: Gesto, mao: { x: number; y: number }): { x: number; y: number } {
      const antes = trilhaLivreRef.current!;
      const membros = membrosLivresRef.current;
      const { trechos, podeAtravessar } = paredesDoArrastoRef.current;
      const grupo = membros.map((m) => subtrair(m.exato, membros[0].exato));
      const exato = pixelParaHexExato(mao.x, mao.y, TAM);
      const t = estenderTrilha(antes, exato, trechos, g.atravessa, grupo);
      trilhaLivreRef.current = t;
      if (t.atravessou) g.atravessou = true;
      const { alheios, caminho, medida } = medirTrilha(t), olha = direcaoDaMao(caminho);
      virarNaMao(olha);
      const corpos = membros.map((m, i) => corpoDoToken({ q: t.ponta.q + grupo[i].q, r: t.ponta.r + grupo[i].r }, m.pegada));
      const segura = t.barrado
        ? { parede: "Parede", grade: "Grade", porta: "Porta fechada" }[oQueSegura(t.ponta, exato, trechos) ?? "parede"] : null;
      arrastoLivreRef.current?.desenhar({
        medida, corpos, ocupado: corpos.some((c) => alheios.some((o) => corposSobrepostos(c, o))),
        obstaculo: segura && `${segura}${podeAtravessar ? " · Alt passa" : segura === "Porta fechada" ? "" : " no caminho"}`,
      });
      if (onArrastoAoVivo && Math.hypot(t.ponta.q - antes.ponta.q, t.ponta.r - antes.ponta.r) > 0.01) {
        onArrastoAoVivo({ tokenIds: membros.map((m) => m.tokenId), lider: membros[0].tokenId, ponta: t.ponta, metros: medida.metros, ...(olha === null ? {} : { direcao: olha }) });
      }
      return t.barrado ? hexParaPixel(t.ponta, TAM) : mao;
    }
    function medirTrilha(t: TrilhaLivre) {
      const membros = membrosLivresRef.current;
      const alheios = alheiosRef.current.corpos;
      const caminho = caminhoDaTrilha(t, paredesDoArrastoRef.current.trechos, membros.map((m) => subtrair(m.exato, membros[0].exato)));
      return { alheios, caminho, medida: medirLivre(caminho, terrenoParaRota, alheios, passagensPorJanela, raioDaPegada(membros[0].pegada)) };
    }

    /** Sem grade: solta onde a mão está. `false` = não andou, ou não cabe em lugar nenhum. */
    function soltarLivre(g: Gesto): boolean {
      const membros = membrosLivresRef.current;
      const { caminho } = medirTrilha(trilhaLivreRef.current!);
      const pouso = pousarLivre(caminho, membros, alheiosRef.current.corpos, alheiosRef.current.ocupados, paredesDoArrastoRef.current.trechos, g.atravessou || g.atravessa);
      if (!pouso) return false;
      onArrastoAoVivo?.({ fim: "soltou" });
      const movimentos = pouso.pousos.map((p, i) => {
        const d = hexParaPixel(subtrair(membros[i].exato, membros[0].exato), TAM);
        const { rota } = medirLivre(p.trajeto, terrenoParaRota, alheiosRef.current.corpos, passagensPorJanela, raioDaPegada(membros[i].pegada));
        return { tokenId: p.tokenId, rota: { ...rota, pontos: p.rota }, offset: p.offset, trajeto: p.trajeto, encaixe: { x: g.pos.x + d.x, y: g.pos.y + d.y } };
      });
      if (movimentos.length > 1 && onSoltarTokens) onSoltarTokens(movimentos);
      else onSoltarToken?.(movimentos[0].tokenId, movimentos[0].rota, movimentos[0].offset, movimentos[0].encaixe, movimentos[0].trajeto);
      return true;
    }

    /** `dt` em segundos. Devolve `true` enquanto a cópia ainda não alcançou o lugar dela. */
    function pousar(g: Gesto, dt: number): boolean {
      const p = mundoDe(g);
      if (!p) return false;
      const mao = { x: p.x - g.pega.x, y: p.y - g.pega.y };
      if (!trilhaLivreRef.current) irPara(pixelParaHex(mao.x, mao.y, TAM));
      // Livre, a cópia é a mão, sem atraso nenhum. Só ao encostar numa
      // parede e ao se soltar dela é que ela corre atrás, para não pular.
      const alvo = trilhaLivreRef.current ? andarLivre(g, mao) : segurarNaParede(g, mao);
      if (alvo !== mao) g.presa = true;
      if (g.presa) {
        const k = 1 - Math.exp(-dt * 32);
        g.pos = { x: g.pos.x + (alvo.x - g.pos.x) * k, y: g.pos.y + (alvo.y - g.pos.y) * k };
        if (Math.hypot(alvo.x - g.pos.x, alvo.y - g.pos.y) < 0.4) { g.pos = alvo; g.presa = alvo !== mao; }
      } else g.pos = alvo;
      maoRef.current?.setAttribute("transform", `translate(${g.pos.x} ${g.pos.y})`);
      return g.pos !== alvo;
    }

    function quadro(agora: number) {
      const g = gestoMaoRef.current;
      if (!g) return;
      g.quadro = 0;
      const dt = Math.min(0.05, Math.max(0, (agora - g.antes) / 1000));
      g.antes = agora;
      const andou = andarNaBorda(g, agora, dt);
      const atrasada = pousar(g, dt);
      if (andou || atrasada) pedirQuadro(g); else g.antes = 0;
    }
    function pedirQuadro(g: Gesto) {
      if (g.quadro) return;
      if (!g.antes) g.antes = performance.now();
      g.quadro = requestAnimationFrame(quadro);
    }

    function mover(e: PointerEvent) {
      const g = gestoMaoRef.current;
      if (!g) return;
      if (g.pointerId === null) g.pointerId = e.pointerId;
      if (e.pointerId !== g.pointerId) return;
      g.cliente = { x: e.clientX, y: e.clientY };
      g.atravessa = e.altKey && paredesDoArrastoRef.current.podeAtravessar;
      if (!g.naMao) {
        if (Math.hypot(e.clientX - g.inicio.x, e.clientY - g.inicio.y) < LIMIAR_ARRASTO_PX) return;
        const svg = svgRef.current;
        const ctm = svg?.getScreenCTM();
        const a = arrastoRef.current;
        if (!svg || !ctm || !a) return;
        g.naMao = true;
        g.inversa = ctm.inverse();
        g.escalaTela = ctm.a;
        g.rect = svg.getBoundingClientRect();
        const inicioTela = inicioArrastoTelaRef.current;
        if (inicioTela && !inicioTela.cartaoFechado) { inicioTela.cartaoFechado = true; onFecharCartaoToken(); }
        // Com o token na mão, nada embaixo do ponteiro acende nem abre balão.
        try { svg.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
      }
      pedirQuadro(g);
    }

    /** Sem movimento: a cópia desce e volta pra onde o token estava, e então some. */
    function devolver() {
      const g = gestoMaoRef.current;
      gestoMaoRef.current = null;
      if (g?.quadro) cancelAnimationFrame(g.quadro);
      virarNaMao(null);
      const camada = maoRef.current;
      if (!g || !camada || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) { setNaMao(null); return; }
      camada.classList.remove("is-erguida");
      const de = g.pos, para = g.base, t0 = performance.now();
      const passo = (agora: number) => {
        const t = Math.min(1, (agora - t0) / DURACAO_ENCAIXE), k = assentar(t);
        camada.setAttribute("transform", `translate(${de.x + (para.x - de.x) * k} ${de.y + (para.y - de.y) * k})`);
        if (t < 1) { devolucaoRef.current = requestAnimationFrame(passo); return; }
        devolucaoRef.current = 0;
        setNaMao(null);
      };
      devolucaoRef.current = requestAnimationFrame(passo);
    }

    function soltar(e: PointerEvent) {
      const g = gestoMaoRef.current;
      if (g && g.pointerId !== null && e.pointerId !== g.pointerId) return;
      if (g?.quadro) { cancelAnimationFrame(g.quadro); g.quadro = 0; }
      // O último movimento pode ainda estar esperando o quadro.
      if (g?.naMao) { g.cliente = { x: e.clientX, y: e.clientY }; pousar(g, 0); }
      const gesto = arrastoRef.current;
      if (trilhaLivreRef.current && g?.naMao) {
        if (soltarLivre(g)) {
          gestoMaoRef.current = null;
          setNaMao(null);
        } else {
          onArrastoAoVivo?.({ fim: "voltou" });
          devolver();
        }
        encerrarArrasto();
        return;
      }
      // Gesto que não andou = CLIQUE. É aqui que o clique num token já
      // selecionado dentro de uma seleção múltipla finalmente colapsa
      // a seleção nele — o `pointerdown` adiou essa decisão de
      // propósito, pra não desfazer o grupo antes de saber se era
      // clique ou arrasto.
      if (gesto && !gesto.barrado && semMovimento(gesto) && acompanhantesRef.current.length > 0) onSelecionarToken(gesto.tokenId, false);
      // Soltou em cima de uma criatura: para na última célula livre.
      const a = gesto && recuarAtePosicaoLivre(g?.atravessou ? gesto : cortarNaParede(gesto, ctxRota()), ctxRota());
      if (a && !semMovimento(a)) {
        // `rotaDoEstadoArrasto` só lê `a.rota` — dado puro do ESTADO.
        // UMA persistência por gesto: nada é gravado durante o arraste.
        const rota = rotaDoEstadoArrasto(a, terrenoDoArrasto, pegadaEmArrasto, passagensPorJanela);
        const encaixe = g?.naMao ? g.pos : undefined;
        const seguidores = acompanhantesRef.current;
        onArrastoAoVivo?.({ fim: "soltou" });
        if (seguidores.length > 0 && onSoltarTokens) {
          // Grupo: UMA chamada com todas as rotas, pra quem chama
          // persistir tudo como uma operação só (um item de desfazer,
          // não N). Com grade, o bloco inteiro encaixa nas células.
          onSoltarTokens([
            { tokenId: a.tokenId, rota, encaixe },
            ...seguidores.map((seg) => {
              const d = hexParaPixel(seg.deslocamento, TAM);
              return {
                tokenId: seg.tokenId,
                rota: rotaDoEstadoArrasto(arrastoDoAcompanhante(a, seg.tokenId, seg.deslocamento), terrenoDoArrasto, seg.pegada, passagensPorJanela),
                encaixe: encaixe && { x: encaixe.x + d.x, y: encaixe.y + d.y },
              };
            }),
          ]);
        } else {
          onSoltarToken?.(a.tokenId, rota, undefined, encaixe);
        }
        // O token de verdade assenta a partir de onde a cópia estava
        // (`movimentoVisual.de`), no mesmo commit em que ela some.
        gestoMaoRef.current = null;
        setNaMao(null);
      } else {
        if (g?.naMao) onArrastoAoVivo?.({ fim: "voltou" });
        devolver();
      }
      encerrarArrasto();
    }
    // `pointercancel` (gesto roubado pelo sistema/toque) e `blur` da
    // janela (alt-tab no meio do arraste) CANCELAM — nunca confirmam
    // um movimento que o usuário não terminou. Sem isto, o estado
    // ficaria preso: o `pointerup` correspondente nunca chega, e o
    // token seguiria "em arraste" depois do gesto ter morrido.
    function cancelar() {
      if (gestoMaoRef.current?.naMao) onArrastoAoVivo?.({ fim: "voltou" });
      devolver();
      encerrarArrasto();
    }
    function tecla(e: KeyboardEvent) {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      // Já atendido: este Esc devolve o token e não fecha a ferramenta aberta.
      if (e.key === "Escape") { e.preventDefault(); cancelar(); }
      if (e.key === "Alt") alt(e, true);
    }
    /** Alt vale na hora, mesmo com a mão parada. */
    function alt(e: KeyboardEvent, apertado: boolean) {
      const g = gestoMaoRef.current;
      if (!g || !paredesDoArrastoRef.current.podeAtravessar) return;
      e.preventDefault(); // no Windows, Alt sozinho leva o foco ao menu do navegador
      g.atravessa = apertado;
      if (g.naMao) pedirQuadro(g);
    }
    function soltarTecla(e: KeyboardEvent) { if (e.key === "Alt") alt(e, false); }

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("blur", cancelar);
    window.addEventListener("keydown", tecla);
    window.addEventListener("keyup", soltarTecla);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("blur", cancelar);
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("keyup", soltarTecla);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!arrasto]);

  // A rota exibida vem DIRETO do estado (`rotaConfirmada +
  // caudaProvisoria`, já construída incrementalmente em `moverDestino`)
  // — nada é recalculado aqui. Preview e envio (`soltar()`, acima) leem
  // exatamente os mesmos campos do MESMO `arrasto`, garantindo que
  // nunca divergem sem precisar cachear nada entre os dois.
  const hexesPreview = arrasto ? rotaExibida(arrasto) : null;
  const rotaPreview = arrasto ? rotaDoEstadoArrasto(arrasto, terrenoDoArrasto, undefined, passagensPorJanela) : null;
  const planoDoArrasto = arrasto && rotaPreview && custoDoArrasto ? custoDoArrasto(arrasto.tokenId, rotaPreview.custoTotal) : null;
  useReservar(usaGrade ? planoDoArrasto?.id : undefined, planoDoArrasto?.pa ?? 0);
  // Em combate a linha conta o caminho sozinha: sem ziguezague e sem células acesas.
  const linhaDoArrasto = planoDoArrasto && hexesPreview ? suavizar(hexesPreview.map((h) => hexParaPixel(h, TAM))) : null;
  // Realce por célula: a pegada INTEIRA (não só a âncora) projetada em
  // CADA passo da rota — o "varrido" de área que o token multicelular
  // realmente ocupa ao longo do caminho, não uma linha fina de 1 célula.
  const emCombate = !!planoDoArrasto;
  const celulasPreview = useMemo(() => {
    if (!hexesPreview || !usaGrade || emCombate) return null;
    const pegada = pegadaEmArrasto ?? [{ q: 0, r: 0 }];
    const s = new Set<string>();
    for (const ancora of hexesPreview) for (const c of projetarPegada(ancora, pegada)) s.add(hexKey(c));
    return s;
  }, [hexesPreview, pegadaEmArrasto, usaGrade, emCombate]);

  // Pintura de terreno: pressão + entrada com botão preso.
  useEffect(() => {
    if (!pintando) return;
    function soltar() { setPintando(false); }
    window.addEventListener("pointerup", soltar);
    return () => window.removeEventListener("pointerup", soltar);
  }, [pintando]);

  // ── Apontar (ping) — SEGURAR o botão esquerdo, igual Foundry/Roll20 ──
  //
  // Deixou de ser uma FERRAMENTA (`ferramenta === "ping"`, um item na
  // barra que precisava ser selecionado antes de usar). Agora é um
  // GESTO global do mapa: segurar o botão esquerdo parado por
  // `DURACAO_SEGURAR_PING_MS` acende um ping ali — em QUALQUER
  // ferramenta, sem trocar de nada.
  //
  // Por que fase de CAPTURA no `<svg>` inteiro, e não mais um
  // `onPointerDown` condicional espalhado pelas células/marcas/objetos/
  // tokens (que era como a ferramenta antiga funcionava): a captura
  // ENXERGA o pointerdown antes de qualquer handler de bolha da
  // ferramenta ativa decidir o que fazer com ele — então este gesto
  // nunca precisa saber (nem competir) sobre o que está por baixo do
  // dedo. Ele só OBSERVA; nunca chama `preventDefault`/
  // `stopPropagation`, então arrastar um token, desenhar uma área ou
  // selecionar por caixa continuam acontecendo exatamente como sempre
  // — segurar parado tempo demais SÓ ACRESCENTA o ping por cima.
  //
  // Cancela se: soltar antes da duração, mover além do MESMO limiar
  // que distingue clique de arrasto em todo o resto deste arquivo
  // (`LIMIAR_ARRASTO_PX` — sem isto, arrastar um token ou desenhar uma
  // área lentamente disparia um ping no meio do gesto), ou o botão não
  // ser o esquerdo.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onPingCelula) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let origem: { x: number; y: number } | null = null;

    function limpar() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      origem = null;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", limpar);
      window.removeEventListener("pointercancel", limpar);
    }
    function mover(e: PointerEvent) {
      if (!origem) return;
      if (Math.hypot(e.clientX - origem.x, e.clientY - origem.y) >= LIMIAR_ARRASTO_PX) limpar();
    }
    function aoPressionar(e: PointerEvent) {
      if (e.button !== 0) return;
      // Só um gesto de cada vez — um segundo dedo/botão durante a
      // espera não reinicia nem soma outro timer.
      if (timer !== null) return;
      origem = { x: e.clientX, y: e.clientY };
      const pt = pontoMundo(e.clientX, e.clientY);
      if (!pt) return;
      const hex = pontoDoMapa(pt.x, pt.y);
      window.addEventListener("pointermove", mover);
      window.addEventListener("pointerup", limpar);
      window.addEventListener("pointercancel", limpar);
      timer = setTimeout(() => {
        onPingCelula!(hex);
        limpar();
      }, DURACAO_SEGURAR_PING_MS);
    }

    svg.addEventListener("pointerdown", aoPressionar, { capture: true });
    return () => {
      svg.removeEventListener("pointerdown", aoPressionar, { capture: true });
      limpar();
    };
  }, [onPingCelula, pontoMundo, pontoDoMapa]);

  // ── Clique no vazio DESSELECIONA — em QUALQUER ferramenta ────────
  //
  // Selecionar um token sempre funcionou em qualquer ferramenta (o
  // `pointerdown` do token chama `onSelecionar` sem olhar qual está
  // ativa). DESselecionar, não: isso morava só na seleção por caixa,
  // que sai cedo fora da Interagir. O resultado era uma assimetria que
  // na mesa lê como bug — dá pra selecionar pintando terreno ou
  // marcando, mas o clique no vazio não solta, e a seleção fica presa
  // até trocar de ferramenta ou apertar Esc.
  //
  // Mesmo desenho do gesto de ping, e pelo mesmo motivo: captura no
  // `<svg>` inteiro, sem `preventDefault`/`stopPropagation`, então ele
  // só OBSERVA — pintar terreno, medir, desenhar área e a própria
  // caixa continuam acontecendo exatamente como antes. Na Interagir
  // isto e a caixa 0×0 chegam à mesma conclusão; chamar duas vezes com
  // a mesma lista vazia é idempotente.
  //
  // Não desseleciona quando: o gesto começou sobre um token ou sobre
  // uma alça (o elemento tem dono), com Shift (alternância), com botão
  // que não seja o esquerdo, ou quando a mão andou além do limiar de
  // arrasto — aí foi arrasto, não clique.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onSelecionarCaixa) return;

    let origem: { x: number; y: number } | null = null;

    function aoPressionar(e: PointerEvent) {
      origem = null;
      if (e.button !== 0 || e.shiftKey) return;
      const alvo = e.target as Element | null;
      // `closest` sobe a árvore SVG normalmente — é o mesmo mecanismo
      // que o menu contextual já usa pra descobrir o token sob o
      // cursor. Alças de área/rotação e imagens têm gesto próprio: um
      // clique nelas não é "clique no vazio".
      if (alvo?.closest?.(".rv-token, .rv-objeto[data-selecionavel], .rv-camada-paredes, .rv-camada-portas, .rv-area-alca, .rv-token-alca-rotacao, .rv-imagem-cena")) return;
      origem = { x: e.clientX, y: e.clientY };
    }
    function aoSoltar(e: PointerEvent) {
      const o = origem;
      origem = null;
      if (!o) return;
      if (Math.hypot(e.clientX - o.x, e.clientY - o.y) >= LIMIAR_ARRASTO_PX) return;
      onSelecionarCaixa!([], false);
    }

    // Nomeado, não anônimo: um `pointercancel` registrado com função
    // anônima não tem como ser removido depois — vira listener órfão a
    // cada reinscrição do efeito.
    function cancelar() { origem = null; }

    svg.addEventListener("pointerdown", aoPressionar, { capture: true });
    window.addEventListener("pointerup", aoSoltar);
    window.addEventListener("pointercancel", cancelar);
    window.addEventListener("blur", cancelar);
    return () => {
      svg.removeEventListener("pointerdown", aoPressionar, { capture: true });
      window.removeEventListener("pointerup", aoSoltar);
      window.removeEventListener("pointercancel", cancelar);
      window.removeEventListener("blur", cancelar);
    };
  }, [onSelecionarCaixa]);

  // ── Seleção por caixa ────────────────────────────────────────────
  // Só nasce a partir de um pointerdown no PISO (nunca num token — o
  // token já trata o próprio pointerdown como início de seleção/
  // arrasto). Um clique simples no piso sem arrastar vira "caixa"
  // 0×0 — tratado como deselecionar tudo (nenhum token dentro).
  const [caixa, setCaixa] = useState<{ inicio: { x: number; y: number }; atual: { x: number; y: number }; aditivo: boolean } | null>(null);
  // Espelho síncrono de `caixa` — o motivo é o mesmo de `estadoCenaRef`/
  // `historicoRef` em `VttClient.tsx`: `soltar()`, abaixo, precisa do
  // valor mais RECENTE (com `atual` já atualizado pelo arrasto) num
  // handler nativo de `pointerup`, sem reler `caixa` fechado no closure
  // do efeito (que ficaria preso ao valor de quando o efeito assinou).
  const caixaRef = useRef(caixa);
  useEffect(() => { caixaRef.current = caixa; }, [caixa]);

  const iniciarCaixa = useCallback((e: React.PointerEvent) => {
    // Só botão esquerdo — mesma guarda que toda outra ferramenta já
    // aplica no próprio handler (terreno, ping). Passou despercebido
    // enquanto isto só vivia no piso (`<rect>`, praticamente
    // inalcançável por baixo da grade): agora que a célula da grade
    // também inicia a caixa, um CLIQUE DIREITO (que abre o menu
    // contextual) sem esta guarda também nascia uma seleção-por-caixa
    // por baixo — as duas coisas competindo pelo mesmo gesto.
    if (e.button !== 0) return;
    if (ferramenta !== "interagir" || !onSelecionarCaixa) return;
    const p = pontoMundo(e.clientX, e.clientY);
    if (!p) return;
    setCaixa({ inicio: p, atual: p, aditivo: e.shiftKey });
  }, [ferramenta, onSelecionarCaixa, pontoMundo]);

  useEffect(() => {
    if (!caixa) return;
    function mover(e: PointerEvent) {
      const p = pontoMundo(e.clientX, e.clientY);
      if (!p) return;
      setCaixa((c) => (c ? { ...c, atual: p } : c));
    }
    function soltar() {
      // Lê a caixa MAIS RECENTE via ref e decide FORA do updater — nunca
      // chamar `onSelecionarCaixa` (setState de um componente ALHEIO, o
      // `VttClient`) de dentro do updater funcional de `setCaixa`. Um
      // updater pode ser invocado mais de uma vez pelo React (Strict
      // Mode, renders concorrentes descartados) e inclusive durante a
      // fase de render de outro componente — foi exatamente isso que
      // produziu "Cannot update a component while rendering a different
      // component" assim que clicar no mapa passou a alcançar este
      // caminho de verdade. Mesma disciplina do undo/redo, mais acima
      // neste arquivo: ler o estado atual, decidir, só ENTÃO efeito.
      const c = caixaRef.current;
      setCaixa(null);
      if (!c || !onSelecionarCaixa) return;

      const minCx = Math.min(c.inicio.x, c.atual.x);
      const maxCx = Math.max(c.inicio.x, c.atual.x);
      const minCy = Math.min(c.inicio.y, c.atual.y);
      const maxCy = Math.max(c.inicio.y, c.atual.y);
      // Inclui o token quando a caixa ENCOSTA em qualquer célula da
      // pegada — a célula inteira conta, não só o ponto do centro.
      //
      // Com o teste antigo (centro do hex dentro do retângulo) uma
      // caixa que passava visivelmente por cima de um token não o
      // pegava sempre que o centro dele caía alguns pixels fora: pra
      // quem arrasta, o resultado é "selecionei em volta dele e ele
      // ficou de fora". A regra que a pessoa enxerga é a área coberta,
      // então o teste é área-contra-área: caixa × caixa envolvente da
      // célula (hexágono de ponta pra cima com `TAM` de raio — largura
      // `√3·TAM`, altura `2·TAM`). Aproximar o hexágono pela caixa
      // envolvente inclui de raspão quem só encosta nos cantos
      // vazios, e isso é de propósito: errar PRA MAIS num gesto de
      // laço é o que a mão espera; errar pra menos é o bug.
      const meiaLargura = (Math.sqrt(3) / 2) * TAM;
      // CLIQUE (caixa degenerada, abaixo do limiar de arrasto em
      // unidades do mundo) nunca seleciona por área: um clique no piso
      // é "desselecionar", e um clique num token nem chega aqui (o
      // token trata o próprio pointerdown). Sem esta guarda, a caixa
      // envolvente — generosa de propósito no ARRASTO — faria um
      // clique no vazio a poucos pixels de um token selecioná-lo.
      const arrastou = maxCx - minCx > 0.5 || maxCy - minCy > 0.5;
      const ids = !arrastou ? [] : cena.tokens
        .filter((t) => {
          if (!usaGrade) {
            // Sem célula, conta o corpo do token onde ele está.
            const corpo = corposNoMapa.get(t.id)!, c = hexParaPixel(corpo.centro, TAM), raio = corpo.raio * Math.sqrt(3) * TAM;
            return Math.hypot(c.x - Math.max(minCx, Math.min(maxCx, c.x)), c.y - Math.max(minCy, Math.min(maxCy, c.y))) <= raio;
          }
          const pegada = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
          return projetarPegada(t.pos, pegada).some((celula) => {
            const p = hexParaPixel(celula, TAM);
            return p.x + meiaLargura >= minCx && p.x - meiaLargura <= maxCx
              && p.y + TAM >= minCy && p.y - TAM <= maxCy;
          });
        })
        .map((t) => t.id);
      // Clique simples no piso (caixa 0×0, sem token dentro) TEM que
      // desselecionar — é o próprio comentário desta seção, que a
      // guarda antiga (`ids.length > 0`) contradizia na prática: sem
      // token nenhum sob a caixa, a chamada nunca acontecia e a seleção
      // ficava presa até Esc. Só o caso ADITIVO (Shift) continua
      // preservando a seleção atual quando a caixa não pega ninguém —
      // arrastar uma caixa vazia com Shift não deve apagar o que já
      // estava selecionado.
      if (ids.length > 0 || !c.aditivo) onSelecionarCaixa(ids, c.aditivo);
    }
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!caixa]);

  // ── Pan (arrasto do botão direito) ──────────────────────────────
  // Delta em pixels de tela precisa virar delta em unidades do MUNDO —
  // mesma conversão de `pontoMundo`, só que como diferença entre dois
  // pontos convertidos (não dá pra usar `movementX/Y` cru: a escala do
  // CTM muda com zoom e com o quanto o SVG está reduzido pra caber no
  // contêiner).
  const panRef = useRef<{ x: number; y: number } | null>(null);
  // Distingue "botão direito CLICADO" (abre menu contextual) de "botão
  // direito ARRASTADO" (pan) pela distância total percorrida — o
  // mesmo limiar de `LIMIAR_ARRASTO_PX` usado pra distinguir clique de
  // arrasto em qualquer outro gesto deste arquivo.
  const panOrigemRef = useRef<{ x: number; y: number } | null>(null);
  const panDistanciaRef = useRef(0);
  const onPointerDownSvg = useCallback((e: React.PointerEvent) => {
    if (e.button !== 2) return;
    e.preventDefault();
    onFecharCartaoToken();
    panOrigemRef.current = { x: e.clientX, y: e.clientY };
    panDistanciaRef.current = 0;
    if (onPan) panRef.current = { x: e.clientX, y: e.clientY };
  }, [onPan, onFecharCartaoToken]);

  // Espelho síncrono de `pontoMundo` — ele muda de referência a cada
  // tick de pan (depende de `pan.x/y`), e é EXATAMENTE esse tick que
  // este efeito reage. Sem o ref, o efeito reinscreveria os listeners
  // de `window` a cada pixel arrastado: mais que reinscrição
  // desperdiçada, é a receita de um `pointermove` real acionando
  // `mover` de uma instância ANTIGA do listener ainda não limpa (visto
  // em produção: "Maximum update depth exceeded" saindo justamente
  // deste `onPan`). O efeito abaixo agora só depende do que de fato
  // muda por GESTO (`onPan`, `onMenuContextual`) — nunca por PIXEL.
  const pontoMundoRef = useRef(pontoMundo);
  useEffect(() => { pontoMundoRef.current = pontoMundo; }, [pontoMundo]);

  useEffect(() => {
    if (!onPan && !onMenuContextual) return;
    function mover(e: PointerEvent) {
      if (panOrigemRef.current) {
        // A maior distância: arrastar e voltar ao começo continua sendo arrasto.
        panDistanciaRef.current = Math.max(panDistanciaRef.current, Math.hypot(e.clientX - panOrigemRef.current.x, e.clientY - panOrigemRef.current.y));
      }
      if (!panRef.current || !onPan) return;
      const antes = pontoMundoRef.current(panRef.current.x, panRef.current.y);
      const agora = pontoMundoRef.current(e.clientX, e.clientY);
      panRef.current = { x: e.clientX, y: e.clientY };
      if (antes && agora) onPan!((agora.x - antes.x) * zoom, (agora.y - antes.y) * zoom);
    }
    function soltar(e: PointerEvent) {
      // Botão direito solto sem ter arrastado (praticamente) nada —
      // era um CLIQUE, não um pan: abre o menu contextual no que
      // estiver sob o cursor (token ou célula vazia).
      if (e.button===2 && panOrigemRef.current && panDistanciaRef.current < LIMIAR_ARRASTO_PX) {
        // A alça de girar cai em cima do vizinho da frente: o clique é dele.
        const noPonto = document.elementsFromPoint(e.clientX, e.clientY), topo = noPonto[0];
        const alvo = topo?.closest(".rv-token-alca-rotacao") ? noPonto.find((x) => x.closest(".rv-token") && !x.closest(".rv-token-alca-rotacao")) ?? topo : topo;
        const tokenId = alvo?.closest(".rv-token")?.getAttribute("data-token-id") ?? null;
        const objetoId = !tokenId ? alvo?.closest("[data-objeto-id]")?.getAttribute("data-objeto-id") ?? undefined : undefined;
        const p = pontoMundoRef.current(e.clientX, e.clientY);
        const hex = p ? pontoDoMapa(p.x, p.y) : { q: 0, r: 0 };
        onMenuContextual?.({ clientX: e.clientX, clientY: e.clientY, tokenId, objetoId, hex });
      }
      panRef.current = null;
      panOrigemRef.current = null;
    }
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    // `pontoMundo` de propósito FORA desta lista — ver o comentário do
    // `pontoMundoRef` acima. `zoom` fica: não muda por pixel de pan
    // (só pela roda), então não gera a mesma reinscrição por tick.
  }, [onPan, onMenuContextual, zoom, pontoDoMapa]);

  // ── Zoom pela roda do mouse/trackpad ─────────────────────────────
  // Listener NATIVO (não `onWheel` do React) — o listener sintético do
  // React pro evento wheel é registrado como passivo por padrão desde o
  // React 17 (evita o aviso do Chrome sobre listeners de scroll lentos),
  // e `preventDefault()` dentro de um listener passivo é ignorado
  // silenciosamente. Sem isso, a página por trás do mapa poderia rolar
  // junto com o zoom em navegadores/layouts onde `.rv-palco` não
  // bloqueia o scroll sozinho.
  //
  // `deltaY` bruto do navegador varia MUITO por dispositivo: um mouse
  // manda poucos eventos com `deltaY` grande (~100-120 por "clique" da
  // roda); um trackpad manda DEZENAS de eventos pequenos e contínuos
  // por gesto. `deltaMode` também muda a UNIDADE (pixels/linhas/
  // páginas) dependendo do navegador e sistema operacional. Aplicar
  // `deltaY` cru — como a versão anterior fazia, ignorando tudo isso e
  // só olhando o SINAL — é o que deixava o zoom "nervoso": mesma
  // sensibilidade nominal, mas um gesto de trackpad disparava dezenas
  // de incrementos onde um clique de mouse disparava um só.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onWheelZoom) return;
    function aoRolar(e: WheelEvent) {
      e.preventDefault();
      const p = pontoMundo(e.clientX, e.clientY);
      if (!p) return;
      onFecharCartaoToken();
      onWheelZoom!(normalizarDeltaWheel(e), p);
    }
    svg.addEventListener("wheel", aoRolar, { passive: false });
    return () => svg.removeEventListener("wheel", aoRolar);
  }, [onWheelZoom, pontoMundo, onFecharCartaoToken]);

  /**
   * Hover do botão de edição rápida — geometria REAL de cada área
   * (`pontoDentroDaRegiao`), nunca a caixa envolvente nem só o
   * contorno. Ouvido em FASE DE BOLHA no `<svg>` inteiro: nunca
   * intercepta nada por baixo (token, pan, seleção por caixa,
   * criação de área) — só OBSERVA a posição depois que o alvo real do
   * evento já foi processado normalmente. Ativo com "areas" ou
   * "interagir"; qualquer outra ferramenta não calcula hover nenhum
   * (e o botão nunca aparece, por construção).
   *
   * Sobreposição: itera na ORDEM recebida e fica com o ÚLTIMO match —
   * mesma ordem de pintura de `CamadaAreas` (quem é desenhado por
   * cima, "ganha"), resultado sempre determinístico pro mesmo estado.
   */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onHoverAreaEditavel) return;
    // Fora de Áreas/Interagir: nunca calcula hover — e LIMPA o que
    // sobrou de antes, senão trocar de ferramenta e voltar sem mover o
    // mouse reexibiria um hover que já não é mais real.
    if (ferramenta !== "areas" && ferramenta !== "interagir") { onHoverAreaEditavel(null); return; }
    const areas = areasParaHover ?? [];
    if (areas.length === 0) { onHoverAreaEditavel(null); return; }

    function aoMover(e: PointerEvent) {
      const p = pontoMundo(e.clientX, e.clientY);
      if (!p) { onHoverAreaEditavel!(null); return; }
      let achado: string | null = null;
      for (const a of areas) {
        if (pontoDentroDaRegiao(p, a.regiao, TOLERANCIA_HOVER_MUNDO)) achado = a.id;
      }
      onHoverAreaEditavel!(achado);
    }
    // O ponteiro pode sair do `<svg>` de vez (pra cima da barra de
    // ferramentas, do painel de Áreas, da trilha…) sem NUNCA gerar
    // outro `pointermove` sobre uma célula vazia — sem isto o hover
    // ficaria PRESO na última área sob o cursor pra sempre.
    function aoSair() { onHoverAreaEditavel!(null); }
    svg.addEventListener("pointermove", aoMover);
    svg.addEventListener("pointerleave", aoSair);
    return () => {
      svg.removeEventListener("pointermove", aoMover);
      svg.removeEventListener("pointerleave", aoSair);
    };
  }, [ferramenta, areasParaHover, onHoverAreaEditavel, pontoMundo]);

  // ── Medir (pressionar, arrastar, soltar) ─────────────────────────
  // Máquina de estados explícita (ver `EstadoMedicao`): ociosa →
  // pressionada → medindo → concluída. `pressionada` nunca renderiza
  // nada — só vira visível (`medindo`) depois de cruzar o limiar de
  // arraste (`LIMIAR_ARRASTO_PX` em tela OU mudança de hexágono). Isso
  // sozinho resolve dois pedidos ao mesmo tempo: um clique simples
  // nunca desenha marcador (nunca sai de `pressionada`), e um clique
  // simples sobre uma régua CONCLUÍDA a apaga sem criar outra — todo
  // pointerdown novo entra em `pressionada`, o que já limpa a régua
  // antiga da tela (`medicaoAtiva` abaixo só considera `medindo`/
  // `concluida`), e como o clique não cruza o limiar, o gesto termina
  // em `ociosa` sem nunca ter mostrado nada novo.
  const [estadoMedicao, setEstadoMedicao] = useState<EstadoMedicao>({ fase: "ociosa" });
  // Espelha `estadoMedicao` pra ser lido de dentro de callbacks/efeitos
  // com deps enxutas (`iniciarMedicao`, a troca de ferramenta) sem
  // precisar reinscrevê-los a cada tick da régua.
  const estadoMedicaoRef = useRef(estadoMedicao);
  useEffect(() => { estadoMedicaoRef.current = estadoMedicao; }, [estadoMedicao]);

  // Dedupe de persistência: a MESMA régua (mesma sequência de pontos)
  // nunca é gravada duas vezes, seja ela concluída por `Enter` (efeito
  // abaixo) seja INTERROMPIDA por um gesto novo ou troca de ferramenta
  // (chamadas diretas logo abaixo) — os dois caminhos compartilham
  // este ref e esta função.
  const medicaoConcluidaRef = useRef<string | null>(null);
  const tentarPersistirPontos = useCallback((pontos: Hex[]) => {
    if (pontos.length < 2) return;
    const calc = medirNoMapa(pontos);
    if (calc.metros === 0) return;
    const chave = pontos.map((p) => `${p.q},${p.r}`).join("|");
    if (medicaoConcluidaRef.current === chave) return;
    medicaoConcluidaRef.current = chave;
    onMedicaoConcluida?.(pontos);
  }, [medirNoMapa, onMedicaoConcluida]);

  const iniciarMedicao = useCallback((h: Hex, clientX: number, clientY: number, botao: number) => {
    if (ferramenta !== "medir" || botao !== 0) return;
    // Uma medição com dobra que ficou "livre" (botão solto, esperando
    // Enter) e nunca foi concluída seria descartada em silêncio ao
    // começar o gesto seguinte — persiste ela primeiro, exatamente
    // como se o usuário tivesse apertado Enter antes de clicar de novo.
    const anterior = estadoMedicaoRef.current;
    if (anterior.fase === "medindo") tentarPersistirPontos(pontosDaMedicao(anterior));
    setEstadoMedicao({ fase: "pressionada", origem: h, inicioPx: { x: clientX, y: clientY } });
  }, [ferramenta, tentarPersistirPontos]);

  useEffect(() => {
    if (estadoMedicao.fase !== "pressionada" && estadoMedicao.fase !== "medindo") return;
    function mover(e: PointerEvent) {
      const p = pontoMundo(e.clientX, e.clientY);
      if (!p) return;
      const hexAtual = pontoDoMapa(p.x, p.y);
      setEstadoMedicao((s) => {
        if (s.fase === "pressionada") {
          // Sem grade não há "mudou de célula": só os pixels andados contam.
          return cruzouLimiar(s, usaGrade ? hexAtual : s.origem, { x: e.clientX, y: e.clientY }, LIMIAR_ARRASTO_PX)
            ? comecarAMedir(s, hexAtual)
            : s;
        }
        return moverPonta(s, hexAtual);
      });
    }
    // Soltar com dobras fixadas NÃO encerra: `soltarBotao` mantém a
    // medição viva em modo livre, pra atravessar o mapa (com zoom/pan)
    // sem manter o botão pressionado. Sem dobra nenhuma conclui, que é
    // o gesto de clicar-arrastar-soltar de sempre, intacto.
    function soltar() { setEstadoMedicao(soltarBotao); }
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoMedicao.fase, pontoMundo, pontoDoMapa]);

  // UM listener de teclado para qualquer estado não-ocioso — nunca
  // vários divergentes competindo pelo mesmo evento. Todos respeitam
  // foco editável pelo mesmo motivo que o controlador global da barra
  // já respeita (`VttClient`): tecla digitada num campo de texto não
  // pode mexer numa régua no mapa por baixo.
  //
  // `Q` dobra a régua, `Backspace` desfaz a última dobra, `Enter`
  // conclui, `Esc` descarta.
  useEffect(() => {
    if (estadoMedicao.fase === "ociosa") return;
    function tecla(e: KeyboardEvent) {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (e.key === "Escape") { setEstadoMedicao({ fase: "ociosa" }); return; }
      if (e.key === "Enter") {
        // `preventDefault` porque Enter, com foco em algum botão da
        // barra, dispararia aquele botão junto com concluir a régua.
        e.preventDefault();
        setEstadoMedicao(concluirMedicao);
        return;
      }
      if (e.key.toLowerCase() === "q") { setEstadoMedicao(fixarDobra); return; }
      if (e.key === "Backspace") {
        // Sem `preventDefault` o Backspace pode navegar pra trás em
        // alguns navegadores — e perder a cena inteira no meio de uma
        // medição seria um estrago bem maior que o atalho.
        e.preventDefault();
        setEstadoMedicao(removerUltimaDobra);
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [estadoMedicao.fase]);

  // Trocar de ferramenta sempre limpa — inclusive voltando pra "medir"
  // numa sessão nova, nunca deixando régua fantasma de antes. Mesma
  // regra de `iniciarMedicao`: uma régua com dobra "livre" (esperando
  // Enter) é persistida antes de limpar, nunca descartada em silêncio.
  useEffect(() => {
    if (ferramenta === "medir") return;
    const atual = estadoMedicaoRef.current;
    if (atual.fase === "medindo") tentarPersistirPontos(pontosDaMedicao(atual));
    // Já ociosa: um objeto novo aqui redesenharia o mapa a cada token que se move.
    if (atual.fase !== "ociosa") setEstadoMedicao({ fase: "ociosa" });
  }, [ferramenta, tentarPersistirPontos]);

  // ── Prévia do pincel de terreno ──────────────────────────────────
  // Só a CÉLULA sob o cursor entra em estado (atualizada no
  // `onMouseEnter` de cada célula, nunca no `onMouseMove`): o disco
  // inteiro é derivado dela por `useMemo`, então mexer o mouse dentro
  // da mesma célula não recalcula nem re-renderiza nada.
  const [celulaSobCursor, setCelulaSobCursor] = useState<Hex | null>(null);
  const previaPincel = useMemo(() => {
    if (previaPincelRaio == null || !celulaSobCursor) return null;
    const dentro = (h: Hex) => {
      if (h.r < 0 || h.r >= cena.altura) return false;
      const qMin = -Math.floor(h.r / 2);
      return h.q >= qMin && h.q < qMin + cena.largura;
    };
    return new Set(hexNoRaio(celulaSobCursor, previaPincelRaio).filter(dentro).map(hexKey));
  }, [previaPincelRaio, celulaSobCursor, cena.largura, cena.altura]);

  // Trocar de ferramenta (ou desligar a prévia) limpa o cursor — sem
  // isto a última célula apontada ficaria "presa" ao voltar pro modo.
  useEffect(() => {
    if (previaPincelRaio == null) setCelulaSobCursor(null);
  }, [previaPincelRaio]);

  const medicaoAtiva = estadoMedicao.fase === "medindo" || estadoMedicao.fase === "concluida" ? estadoMedicao : null;
  // `medir()` já monta rota multi-ponto (segmento a segmento, com
  // totais) — a régua só decide QUAIS pontos entram; o cálculo de
  // distância/custo/bloqueio continua sendo o mesmo do movimento.
  //
  // Memoizados de propósito: os dois ALOCAM, e o resultado alimenta um
  // efeito que avisa o painel. Sem memo, cada render produziria uma
  // referência nova, o efeito dispararia sempre e o `setState` do pai
  // realimentaria o render — laço infinito, não só desperdício.
  const pontosMedicao = useMemo(
    () => (medicaoAtiva ? pontosDaMedicao(medicaoAtiva) : null),
    [medicaoAtiva],
  );
  const medicaoCalc = useMemo(
    () => (pontosMedicao ? medirNoMapa(pontosMedicao) : null),
    [pontosMedicao, medirNoMapa],
  );
  // Sugestão de cobertura: qual objeto cruzado pela régua dá o MAIOR
  // grau de cobertura — só sugestão, o narrador confirma ou substitui
  // (nunca aplicado sozinho). Ignora as duas pontas da linha
  // (atacante/alvo não são cobertura de si mesmos), olha só o MEIO.
  // `useMemo`'d: sem isto, recalculava a cada render (não só a cada
  // tick do arrasto — também em re-renders de qualquer outra coisa,
  // ex. outro jogador movendo token, comuns numa mesa ativa).
  const coberturaSugerida = useMemo<ObjetoCena | null>(() => {
    if (!pontosMedicao || pontosMedicao.length < 2) return null;
    // Com dobras, a "linha de tiro" é a reta entre as PONTAS da régua
    // (primeiro e último ponto) — não o caminho dobrado. Cobertura é
    // sobre o que está entre atirador e alvo; as dobras são o trajeto
    // percorrido, e um obstáculo contornado por elas não cobre nada.
    const de = pontosMedicao[0];
    const para = pontosMedicao[pontosMedicao.length - 1];
    if (!usaGrade) {
      // A reta de verdade, de 25 em 25 cm, contra o lugar exato de cada objeto.
      const metros = distanciaMetros(de, para);
      const meio: PontoAxial[] = [];
      for (let m = 0.5; m <= metros - 0.5; m += 0.25) {
        meio.push({ q: de.q + (para.q - de.q) * m / metros, r: de.r + (para.r - de.r) * m / metros });
      }
      return cena.objetos
        .filter((o) => o.celulas.some((c) => meio.some((p) => distanciaMetros(p, { q: c.q + (o.deslocamento?.q ?? 0), r: c.r + (o.deslocamento?.r ?? 0) }) <= 0.5)))
        .reduce<ObjetoCena | null>((a, o) => (!a || ORDEM_GRAU[o.grau] > ORDEM_GRAU[a.grau] ? o : a), null);
    }
    const celulasMeio = hexLinha(de, para).slice(1, -1);
    if (celulasMeio.length === 0) return null;
    const chavesMeio = new Set(celulasMeio.map(hexKey));
    let melhor: ObjetoCena | null = null;
    for (const o of cena.objetos) {
      if (!o.celulas.some((c) => chavesMeio.has(hexKey(c)))) continue;
      if (!melhor || ORDEM_GRAU[o.grau] > ORDEM_GRAU[melhor.grau]) melhor = o;
    }
    return melhor;
  }, [pontosMedicao, cena.objetos, usaGrade]);

  // ── Ponte régua → painel ─────────────────────────────────────────
  // O painel (`PainelMedir`, em `VttClient`) mostra total e trechos,
  // mas NÃO tem uma cópia da máquina de estados: recebe o resumo já
  // calculado. Duplicar o estado lá é exatamente o tipo de "segunda
  // implementação da mesma coisa" que divergiria na primeira mudança.
  //
  // Só avisa quando o CONTEÚDO muda, não quando a referência muda —
  // cinto e suspensório sobre os `useMemo` acima: o painel nunca
  // recebe um update redundante, aconteça o que acontecer no render.
  const ultimoResumoRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onMedicaoMudou) return;
    const resumo = medicaoCalc && medicaoAtiva
      ? {
          trechos: medicaoCalc.rota.segmentos.map((s) => s.distancia),
          metros: medicaoCalc.metros,
          custo: medicaoCalc.custo,
          atravessaBloqueio: medicaoCalc.atravessaBloqueio,
          dobras: totalDobras(medicaoAtiva),
          // Os PONTOS vêm junto pra quem chama poder transmitir a régua
          // ao vivo ("instantânea + pra mesa", migration 0128) sem
          // precisar de um segundo canal de aviso a cada movimento —
          // este resumo já muda exatamente quando a régua muda, e o
          // dedupe abaixo já evita repetir o que não mudou.
          pontos: pontosDaMedicao(medicaoAtiva),
        }
      : null;
    const chave = resumo ? JSON.stringify(resumo) : null;
    if (chave === ultimoResumoRef.current) return;
    ultimoResumoRef.current = chave;
    onMedicaoMudou(resumo);
  }, [medicaoCalc, medicaoAtiva, onMedicaoMudou]);

  // Persistência do modo "Permanente" — via `Enter` (fase vira
  // `concluida` de propósito). O reset do dedupe pra `null` sempre que
  // a fase SAI de `concluida` é o que permite medir de novo o mesmo
  // trajeto exato mais tarde sem ser tratado como duplicata: tanto
  // `iniciarMedicao` quanto a troca de ferramenta levam a fase pra
  // longe de `concluida`/`medindo` (`pressionada`/`ociosa`), o que já
  // dispara este reset ANTES do próximo gesto poder colidir.
  useEffect(() => {
    if (!medicaoAtiva || medicaoAtiva.fase !== "concluida") { medicaoConcluidaRef.current = null; return; }
    tentarPersistirPontos(pontosDaMedicao(medicaoAtiva));
    // "Instantânea" não persiste — a régua concluída não tem mais
    // função nenhuma na tela, então some IMEDIATAMENTE, em vez de
    // esperar o próximo gesto/troca de ferramenta pra ser limpa.
    // "Permanente" fica como estava: some só quando `onMedicaoConcluida`
    // confirmar a gravação e a camada de réguas persistidas assumir —
    // sumir daqui na mesma hora abriria um intervalo sem nada visível
    // até o servidor responder.
    if (modoMedicao?.duracao !== "permanente") setEstadoMedicao({ fase: "ociosa" });
  }, [medicaoAtiva, tentarPersistirPontos, modoMedicao]);

  // ── Hint unificada de mapa (hover) ────────────────────────────────
  // Coordenadas de TELA — a hint é renderizada como HTML
  // `position: fixed` FORA do `<svg>` (ver o retorno do componente),
  // de propósito: dentro do `<g>` com `scale(zoom)` o texto encolheria/
  // cresceria junto com o mapa; como elemento HTML irmão do svg, o
  // tamanho da fonte é sempre o mesmo, em qualquer nível de zoom. Um
  // único estado compartilhado por token/objeto/terreno garante nunca
  // mostrar duas hints ao mesmo tempo — a prioridade (token > objeto >
  // terreno funcional > terreno decorativo > nada) nasce da própria
  // ordem de pintura no DOM: cada camada só recebe o ponteiro quando
  // nada acima dela o está bloqueando, sem lógica de prioridade
  // explícita nem `pointer-events: none` em token/objeto.
  const [hint, setHint] = useState<HintMapa | null>(null);

  // Pan/zoom deslocam o MUNDO sob um cursor parado — nenhum dos dois
  // dispara mouseenter/mousemove nos elementos do SVG (só o conteúdo
  // visual se move, não o ponteiro), então uma hint mostrada antes do
  // gesto ficaria presa numa posição/célula que não é mais a de baixo
  // do cursor. Mais simples e robusto que recalcular "o que há agora
  // sob o cursor": só limpar.
  //
  // Só chama `setHint` se HÁ hint: um `setHint(null)` incondicional a
  // cada quadro de pan enfileirava um update dentro de efeito por quadro
  // (o React nem sempre descarta o valor igual no meio de uma sequência
  // de renders), e num arrasto longo isso estourava o "Maximum update
  // depth exceeded" apontando pro `setPan`.
  const hintRef = useRef(hint);
  hintRef.current = hint;
  useEffect(() => { if (hintRef.current) setHint(null); }, [pan.x, pan.y, zoom]);

  const hintParaCelula = useCallback((c: Hex): Omit<HintMapa, "x" | "y"> | null => {
    const real = terrenoReal?.get(hexKey(c));
    if (real === "dificil") return { titulo: "Terreno difícil", efeito: "Custa o dobro do deslocamento." };
    if (real === "bloqueado") return { titulo: "Área bloqueada", efeito: "Não permite movimento." };
    return null;
  }, [terrenoReal]);

  // ── Ferramenta Áreas — conversão de coordenada e captura de ponteiro
  // Estado LOCAL mínimo: só QUAL alça está sendo arrastada. A geometria
  // em si vive no dono do estado da ferramenta (`VttClient`), que é
  // quem sabe validar e persistir — este componente nunca decide nada
  // sobre a área, só traduz posição de ponteiro.
  const alcaAtivaRef = useRef<string | null>(null);
  const gestoAreaRef = useRef(false);

  const axialDoEvento = useCallback((clientX: number, clientY: number): PontoAxial | null => {
    const p = pontoMundo(clientX, clientY);
    if (!p) return null;
    return mundoParaAxial(p.x, p.y, TAM);
  }, [pontoMundo]);

  const areaPointerDown = useCallback((e: React.PointerEvent) => {
    // Só botão esquerdo cria. O direito continua inteiro com o pan e o
    // menu contextual (ouvidos no `<svg>`/`window`), sem competição.
    if (!areasInteracao || e.button !== 0) return;
    const axial = axialDoEvento(e.clientX, e.clientY);
    if (!axial) return;
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
    gestoAreaRef.current = true;
    areasInteracao.onPressionar(axial, { x: e.clientX, y: e.clientY }, { altKey: e.altKey, metaKey: e.metaKey, pointerId: e.pointerId });
  }, [areasInteracao, axialDoEvento]);

  const areaPointerMove = useCallback((e: React.PointerEvent) => {
    if (!areasInteracao) return;
    const axial = axialDoEvento(e.clientX, e.clientY);
    if (!axial) return;
    areasInteracao.onMover(axial, { x: e.clientX, y: e.clientY }, { altKey: e.altKey, metaKey: e.metaKey });
  }, [areasInteracao, axialDoEvento]);

  const areaPointerUp = useCallback((e: React.PointerEvent) => {
    if (!areasInteracao) return;
    if ((e.currentTarget as Element).hasPointerCapture?.(e.pointerId)) {
      try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* já solta */ }
    }
    if (!gestoAreaRef.current) return;
    gestoAreaRef.current = false;
    const axial = axialDoEvento(e.clientX, e.clientY);
    if (axial) areasInteracao.onSoltar(axial);
  }, [areasInteracao, axialDoEvento]);

  // `pointercancel` / perda de captura: gesto interrompido pelo
  // sistema, nunca uma confirmação — encerra sem criar nada.
  const areaPointerCancel = useCallback(() => {
    if (!areasInteracao) return;
    gestoAreaRef.current = false;
    areasInteracao.onCancelarGesto();
  }, [areasInteracao]);

  const alcaPointerDown = useCallback((id: string, e: React.PointerEvent) => {
    if (!onAreaAlcaMover) return;
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
    alcaAtivaRef.current = id;
  }, [onAreaAlcaMover]);

  const alcaPointerMove = useCallback((e: React.PointerEvent) => {
    const id = alcaAtivaRef.current;
    if (!id || !onAreaAlcaMover) return;
    const axial = axialDoEvento(e.clientX, e.clientY);
    // Lido do EVENTO atual — mesma regra do arrasto de criação, nunca
    // um listener de teclado global que possa ficar preso.
    if (axial) onAreaAlcaMover(id, axial, e.altKey || e.metaKey);
  }, [onAreaAlcaMover, axialDoEvento]);

  const alcaPointerUp = useCallback((e: React.PointerEvent) => {
    if ((e.currentTarget as Element).hasPointerCapture?.(e.pointerId)) {
      try { (e.currentTarget as Element).releasePointerCapture(e.pointerId); } catch { /* já solta */ }
    }
    if (!alcaAtivaRef.current) return;
    alcaAtivaRef.current = null;
    onAreaAlcaSoltar?.();
  }, [onAreaAlcaSoltar]);

  const alcaPointerCancel = useCallback(() => {
    if (!alcaAtivaRef.current) return;
    alcaAtivaRef.current = null;
    onAreaAlcaCancelar?.();
  }, [onAreaAlcaCancelar]);

  /* A conversão MUNDO → TELA dos botões flutuantes (ações de área,
     edição rápida) mora em `VttClient` (`mundoParaTela`), que já tem
     zoom/pan — devolver daqui por `setState` a cada quadro de pan
     estourava o limite de updates encadeados do React. */

  /**
   * Conversor TELA → HEX (ver a prop). Reconstruído junto com o de
   * cima, pelas mesmas dependências — `pontoMundo` já embute zoom/pan,
   * e o CTM muda com o layout.
   */
  useEffect(() => {
    if (!onConversorHexDaTela) return;
    onConversorHexDaTela((clientX: number, clientY: number) => {
      const p = pontoMundo(clientX, clientY);
      return p ? pontoDoMapa(p.x, p.y) : null;
    });
    return () => onConversorHexDaTela(null);
  }, [pontoMundo, pontoDoMapa, onConversorHexDaTela]);

  // Desmontar (ou trocar de ferramenta) com um gesto em curso não pode
  // deixar estado pendurado no dono da ferramenta.
  useEffect(() => {
    if (areasInteracao?.ativa) return;
    gestoAreaRef.current = false;
    alcaAtivaRef.current = null;
  }, [areasInteracao?.ativa]);

  /**
   * PILHA DA CENA reordenável. SVG não tem z-index: quem fica por cima
   * é quem vem DEPOIS no DOM — então a ordem escolhida no painel vira
   * a ordem em que as cinco partes são emitidas.
   *
   * A grade é a âncora fixa: cada imagem diz se fica Sob ou Sobre ela
   * (`camada`), e isso continua valendo. Por isso a pilha é emitida
   * DUAS vezes — uma abaixo da grade (só as imagens `abaixo_grade`) e
   * outra acima (terreno, imagens `acima_grade`, objetos, tokens) —
   * sempre na mesma ordem relativa.
   *
   * As SOBREPOSIÇÕES (áreas, marcações, desenhos, pings, caixa de
   * seleção e prévia de rota) não se reordenam: ficam logo abaixo da
   * mais baixa entre Objetos e Tokens (a regra de sempre: sinal sobre o
   * chão, por baixo das peças), mas nunca abaixo do Mapa — um mapa
   * opaco não pode engolir as marcações da mesa. Com a ordem padrão
   * a pilha é a antiga com UMA diferença deliberada: imagem "Sobre a
   * grade" agora fica abaixo da hachura de terreno (antes a cobria) —
   * a lista diz Terreno acima de Imagens, e terreno é regra, não
   * decoração. Quem quiser o telhado por cima sobe Imagens na lista.
   */
  const pilhaCena: readonly CamadaCenaId[] = [...(ordemCamadas ?? ORDEM_CENA_PADRAO)].reverse(); // fundo → topo
  const posSobreposicoes = Math.max(
    Math.min(pilhaCena.indexOf("objetos"), pilhaCena.indexOf("tokens")),
    pilhaCena.indexOf("imagemFundo") + 1,
  );
  const empilhar = (partes: Partial<Record<CamadaCenaId | "sobreposicoes", ReactNode>>) => {
    const out: ReactNode[] = [];
    pilhaCena.forEach((id, i) => {
      if (i === posSobreposicoes && partes.sobreposicoes) out.push(<Fragment key="sobreposicoes">{partes.sobreposicoes}</Fragment>);
      out.push(<Fragment key={id}>{partes[id]}</Fragment>);
    });
    if (posSobreposicoes >= pilhaCena.length && partes.sobreposicoes) out.push(<Fragment key="sobreposicoes">{partes.sobreposicoes}</Fragment>);
    return out;
  };
  /**
   * Imagens de UM papel numa das duas passadas. Fundo e peças viraram
   * grupos separados pra poderem ocupar lugares diferentes da pilha;
   * dentro de cada um a ordem por `z` continua a do `CamadaImagens`.
   *
   * `cOculta`, não `cVisivel`: para o narrador `cVisivel` já devolve
   * `true` de propósito (o mapa separa "desenhar" de "atenuar"). A
   * camada de imagens faz as duas coisas junto — precisa do estado CRU
   * pra decidir entre sumir (jogador) e virar fantasma (narrador).
   */
  const imagensDaCamada = (camada: "abaixo_grade" | "acima_grade", papel: "fundo" | "tile") => (
    <CamadaImagens
      imagens={imagensDesenhaveis.filter((img) => img.papel === papel)} camada={camada} tamanhoCelula={TAM}
      urls={urlsImagens ?? {}}
      visivelFundo={!cOculta("imagemFundo")}
      visivelTiles={!cOculta("tiles")}
      ehNarrador={verCamadasOcultas === true}
      ferramentaAtiva={ferramenta === "imagens"}
      bloqueadaFundo={cBloqueada("imagemFundo")}
      bloqueadaTiles={cBloqueada("tiles")}
      selecionadaId={imagemSelecionadaId ?? null}
      onSelecionar={onSelecionarImagem}
      onPressionarCorpo={(id, e) => pressionarImagem(id, null, e)}
      onPressionarCanto={(id, canto, e) => pressionarImagem(id, canto, e)}
      onPressionarGiro={(id, e) => pressionarImagem(id, "girar", e)}
    />
  );

  // Com a visão ligada, os tokens da própria pessoa e os do grupo são os
  // mesmos de sempre, só que desenhados por cima do escuro (estejam à vista
  // ou não, para não trocar de camada no meio de um movimento).
  const acima = tokensAcimaDoEscuro ?? SEM_TOKENS;
  const desenharToken = (t: (typeof cena.tokens)[number]) => {
    const est = estadoVisual(t, estadoPorToken, selecionadoId, hoverId, alvoIds);
    // Token na mão fica apagado na origem — quem se move de verdade
    // é a cópia dele na camada `maoRef`. O grupo inteiro também.
    const emArrasto = naMao?.includes(t.id) ?? false;
    const tokensBloqueados = cBloqueada("tokens");
    const movimentoDesteToken = movimentosVisuais?.get(t.id);
    // Elegibilidade da ALÇA DE ROTAÇÃO — todas as condições do
    // pedido, numa expressão só: ferramenta certa, sem
    // posicionamento de token novo em andamento, sem animação
    // de movimento NESTE token, seleção ÚNICA (nunca com
    // seleção múltipla), este token de fato selecionado, e
    // autorizado a mexer nele (mesma checagem do arrasto — quem
    // pode mover pode girar). Pegada simétrica também gira —
    // girar só muda a direção "pra frente", nunca esconde a alça.
    const elegívelParaAlca = ferramenta === "interagir" && !posicionamentoToken?.ativo && !movimentoDesteToken
      && (idsSelecionados?.length ?? 0) <= 1 && est.selecionado && (podeMoverToken?.(t.id) ?? false);
    const estadoAlcaDesteToken = rotacaoAlca?.tokenId === t.id
      ? { emGesto: true, orientacaoAtual: rotacaoAlca.orientacaoAtual, valida: rotacaoAlca.valida }
      : null;
    const desvio = !elegívelParaAlca ? 0 : rotacaoAlca?.tokenId === t.id ? rotacaoAlca.desvio : desvioDaAlca(t);
    // Escondido pela fumaça ou pela névoa: só o pedaço à vista. O aliado que some deixa um anel.
    return (
      <g key={t.id} mask={naNevoa?.parciais.has(t.id) ? "url(#rv-na-nevoa)" : undefined} display={naNevoa?.sumidos.has(t.id) ? "none" : undefined}>
      <Token
        token={t} giros={giros}
        estado={est}
        semGrade={!usaGrade}
        opacoReduzido={emArrasto}
        naTrama={tokensNaTrama?.has(t.id)}
        ferramenta={ferramenta}
        onSelecionar={tokensBloqueados ? () => {} : onSelecionarToken}
        onHover={onHoverToken}
        onAtivarCartao={onAtivarCartaoToken}
        onAlternarAlvo={onAlternarAlvo}
        onFecharCartao={onFecharCartaoToken}
        onIniciarArrasto={tokensBloqueados ? undefined : (clientX, clientY, pointerId) => iniciarArrasto(t.id, t.pos, clientX, clientY, pointerId)}
        onIniciarMedicao={(clientX, clientY) => iniciarMedicao(usaGrade ? t.pos : arredondar(corposNoMapa.get(t.id)?.centro ?? t.pos), clientX, clientY, 0)}
        movimentoVisual={movimentoDesteToken}
        onAnimacaoConcluida={onAnimacaoConcluida}
        desvioDaAlca={desvio}
        elegívelParaAlcaRotacao={onRotacaoAlcaSolta ? elegívelParaAlca : false}
        estadoAlcaRotacao={estadoAlcaDesteToken}
        onIniciarAlcaRotacao={onRotacaoAlcaSolta ? (e) => iniciarRotacaoAlca(t, e, desvio) : undefined}
        onMoverAlcaRotacao={onRotacaoAlcaSolta ? moverRotacaoAlca : undefined}
        onSoltarAlcaRotacao={onRotacaoAlcaSolta ? soltarRotacaoAlca : undefined}
        onCancelarAlcaRotacao={onRotacaoAlcaSolta ? cancelarRotacaoAlca : undefined}
        onTeclaAlcaRotacao={onRotacaoAlcaSolta ? (e) => tecladoRotacaoAlca(t, e) : undefined}
      />
      </g>
    );
  };

  const aneisNaNevoa = naNevoa && cena.tokens.filter((t) => t.lado === "pj" && acima.has(t.id) && (naNevoa.sumidos.has(t.id) || naNevoa.parciais.has(t.id))).map((t) => {
    const c = corposNoMapa.get(t.id), p = hexParaPixel(c?.centro ?? t.pos, TAM);
    return (
      <g key={t.id} className="rv-anel-aliado" transform={`translate(${p.x} ${p.y})`} pointerEvents="none" data-testid="vtt-anel-aliado">
        <circle r={TAM * 0.82 * TAMANHOS[t.tamanho].escala} />
        <text y={4} textAnchor="middle">{t.sigla}</text>
      </g>
    );
  });

  /** O ícone da porta cobre o token encostado nela: o arrasto que começa ali é do token. */
  const arrastarTokenSobPorta = (clientX: number, clientY: number, pointerId: number) => {
    if (cBloqueada("tokens")) return;
    for (const el of document.elementsFromPoint(clientX, clientY)) {
      const id = el.closest<SVGGElement>(".rv-token[data-token-id]")?.dataset.tokenId;
      const t = id ? cena.tokens.find((x) => x.id === id) : undefined;
      const mov = t && movimentosVisuais?.get(t.id);
      if (!t || (mov && !mov.de)) continue;
      if (!iniciarArrasto(t.id, t.pos, clientX, clientY, pointerId)) continue;
      if (!idsSelecionados?.includes(t.id)) onSelecionarToken(t.id, false);
      return;
    }
  };

  /** Sem grade, o lugar exato do ponteiro; com grade, `null` (vale a célula). */
  const pontoDoEvento = (e: { clientX: number; clientY: number }): Hex | null => {
    const p = usaGrade ? null : pontoMundo(e.clientX, e.clientY);
    return p ? pontoDoMapa(p.x, p.y) : null;
  };

  // Onde o grupo vai PARAR se soltar agora: o hex da ponta da trilha
  // aceso, com a pegada inteira de cada token. Mesma cor pro grupo todo
  // (verde/vermelho): a validade é do GRUPO — quando um não cabe,
  // nenhum anda. O token em si vai na mão (camada `maoRef`).
  const fantasmasDoArrasto = arrasto && naMao && arrasto.rota.length > 1 ? (() => {
    const ponta = posicaoVisual(arrasto);
    const cor = arrasto.destinoAlcancavel ? "#22d3aa" : "#ff5f74";
    const membros = [
      { tokenId: arrasto.tokenId, deslocamento: { q: 0, r: 0 }, pegada: pegadaEmArrasto ?? [{ q: 0, r: 0 }] },
      ...acompanhantes,
    ];
    return (
      <g className="rv-destino-arrasto" data-testid="vtt-destino-arrasto" pointerEvents="none">
        {planoDoArrasto && rotaPreview ? membros.map((m) => {
          const celulas = projetarPegada({ q: ponta.q + m.deslocamento.q, r: ponta.r + m.deslocamento.r }, m.pegada).map((c) => hexParaPixel(c, TAM));
          const x = celulas.reduce((s, c) => s + c.x, 0) / celulas.length, y = celulas.reduce((s, c) => s + c.y, 0) / celulas.length;
          return <LugarDeChegada key={m.tokenId} x={x} y={y} metro={Math.sqrt(3) * TAM} cor={arrasto.destinoAlcancavel ? corDaChegada(planoDoArrasto, rotaPreview.custoTotal) : cor}
            raio={corposNoMapa.get(m.tokenId)?.raio ?? 0.5} />;
        }) : membros.flatMap((m) => projetarPegada({ q: ponta.q + m.deslocamento.q, r: ponta.r + m.deslocamento.r }, m.pegada).map((c) => {
          const p = hexParaPixel(c, TAM);
          return <path key={`${m.tokenId}:${c.q},${c.r}`} d={hexPath(TAM - 1.5)} transform={`translate(${p.x} ${p.y})`}
            fill={cor} fillOpacity={0.2} stroke={cor} strokeWidth={2} />;
        }))}
      </g>
    );
  })() : null;

  return (
    <>
    <svg
      ref={svgRef}
      className={naMao ? "rv-mapa is-token-na-mao" : "rv-mapa"}
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Mapa da cena ${cena.nome}, ${usaGrade ? "grade hexagonal de " : ""}${cena.largura} por ${cena.altura} metros`}
      onPointerDownCapture={pressionarParaAnotacao}
      onPointerDown={onPointerDownSvg}
      onContextMenuCapture={(e) => {
        if (e.target instanceof Element && e.target.closest("textarea")) return;
        if (onPan || onMenuContextual) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
        const elemento = (e.target as Element).closest('.rv-token');
        const id = elemento?.getAttribute('data-token-id');
        const token = cena.tokens.find(t => t.id === id);
        if (!elemento || !token || !onMenuContextual) return;
        e.preventDefault();
        const r = elemento.getBoundingClientRect();
        onMenuContextual({ clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, tokenId: token.id, hex: token.pos });
      }}
    >
      <defs>
        {/* Luz radial do piso copiada do board Trilha compacta B. */}
        <radialGradient id="rv-piso" cx="45%" cy="45%" r="70%">
          <stop offset="0%" stopColor="#14384a" />
          <stop offset="100%" stopColor="#071621" />
        </radialGradient>
        <pattern id="rv-hachura" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#f5a200" strokeWidth="1.4" opacity="0.5" />
        </pattern>
        <pattern id="rv-jammer" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#ff5f74" strokeWidth="1.2" opacity="0.42" />
        </pattern>
        <filter id="rv-brilho" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <linearGradient id="rv-elevado" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3a46" />
          <stop offset="100%" stopColor="#1a242c" />
        </linearGradient>
        {/* Terreno REAL (persistido) — hachura mais grossa e cor mais
            saturada que a decorativa, pra ler como "isto é funcional". */}
        <pattern id="rv-dificil-real" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill="rgba(245,162,0,0.1)" />
          <line x1="0" y1="0" x2="0" y2="7" stroke="#f5a200" strokeWidth="2" opacity="0.7" />
        </pattern>
        <pattern id="rv-bloqueado-real" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="rgba(255,95,116,0.14)" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="#ff5f74" strokeWidth="2" opacity="0.75" />
        </pattern>
        {naNevoa && naNevoa.parciais.size > 0 && (
          <mask id="rv-na-nevoa" maskUnits="userSpaceOnUse" x={minX} y={minY} width={maxX - minX} height={maxY - minY}>
            <g filter="url(#rv-na-nevoa-borda)">{naNevoa.recorte.map((c, i) => <path key={i} d={contorno([c])} fill="#fff" />)}</g>
            <filter id="rv-na-nevoa-borda" filterUnits="userSpaceOnUse" x={minX} y={minY} width={maxX - minX} height={maxY - minY}><feGaussianBlur stdDeviation="4" /></filter>
          </mask>
        )}
      </defs>

      <g data-camera-grupo transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}><g id="rv-mapa-mundo">
        {/* ── FORA DA GRADE ────────────────────────────────────────
            Superfície transparente muito maior que o piso, PRIMEIRA
            de todas (nada fica escondido atrás dela — tudo é desenhado
            por cima). Existe por um motivo só: a seleção por caixa
            nascia apenas no piso e nas células da grade, então o vazio
            em volta não iniciava gesto nenhum — e é exatamente ali que
            ficam os tokens que a grade deixou pra trás ao encolher.
            Sem isto, laçar quem está fora da grade só funcionava
            começando o arrasto DE DENTRO dela.

            A folga acompanha o tamanho do mundo em vez de um número
            fixo: o que precisa ser alcançável é "o entorno do mapa",
            e num mapa grande isso é proporcionalmente maior. Nunca
            atrapalha pan (botão direito — `iniciarCaixa` só reage ao
            esquerdo) nem as ferramentas que têm superfície própria
            mais acima (Áreas), e em qualquer ferramenta que não seja
            Interagir ela nem recebe handler. */}
        <rect
          className="rv-fora-da-grade"
          x={minX - folgaFora} y={minY - folgaFora}
          width={maxX - minX + folgaFora * 2} height={maxY - minY + folgaFora * 2}
          fill="transparent"
          onPointerDown={ferramenta === "interagir" && onSelecionarCaixa ? iniciarCaixa : undefined}
        />

        {/* ── Piso ─────────────────────────────────────────────── */}
        <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill="url(#rv-piso)"
          onPointerDown={onSelecionarCaixa ? iniciarCaixa : undefined} />
        {/* Aqui viviam duas elipses de "mancha de umidade/óleo do
            pátio". Removidas: os raios eram FIXOS em unidades de mundo
            (280×190 e 200×140), então a mesma decoração era um borrão
            discreto numa cena grande e cobria quase o mapa inteiro numa
            pequena — e o efeito colateral era pior que o enfeite, porque
            sombra sem significado num mapa tático compete com as sombras
            que SIGNIFICAM (terreno difícil, área de efeito, atenuação de
            camada). O piso continua tendo variação de luz pela vinheta
            do próprio gradiente `rv-piso`, que é regular e centrada. */}

        {/* ── IMAGENS (abaixo da grade) ── o caso normal: a planta é o
            chão, e grade/terreno/tokens se apoiam nela. Fica DEPOIS do
            piso porque o piso é o "cinza vazio" que ela substitui, e
            ANTES da grade porque a grade precisa continuar legível por
            cima de qualquer mapa. ─────────────────────────────────── */}
        {/* Fundo e peças na ordem escolhida no painel de Camadas. */}
        {empilhar({ imagemFundo: imagensDaCamada("abaixo_grade", "fundo"), tiles: imagensDaCamada("abaixo_grade", "tile") })}

        {/* ── Grade ── visibilidade é só opacidade (nunca `display:none`
            nem tira o `<path>` da árvore): Medir/pintura de terreno
            continuam funcionando através da grade mesmo "oculta" — a
            camada existe pra decluttering visual, não pra desligar
            interação (isso é o que o bloqueio de camada faz, campo
            separado). ─────────────────────────────────────────── */}
        <g
          className={`rv-camada-grade${cVisivel("grade") ? "" : " rv-camada-grade--oculta"}`}
          /* A grade cobre o mapa INTEIRO e é irmã (posterior) da camada
             de imagens de fundo: com a ferramenta Imagens ativa era ela
             quem recebia o pointerdown, e a imagem embaixo nunca via o
             gesto — dava pra selecionar pela alça, mas não pra arrastar
             o corpo. Sob Imagens a grade não tem nenhum gesto próprio,
             então deixá-la transparente ao ponteiro não custa nada. */
          pointerEvents={ferramenta === "imagens" ? "none" : undefined}
          // Sair da grade inteira apaga a prévia — sem isto o disco
          // ficava desenhado na última célula depois do cursor já ter
          // ido pro painel ou pra fora do mapa.
          onMouseLeave={previaPincelRaio != null ? () => setCelulaSobCursor(null) : undefined}
          onClick={onClicarCelula ? (e) => {
            const celula = celulaDoAlvo(e.target);
            if (celula) onClicarCelula(pontoDoEvento(e) ?? celula);
          } : undefined}
          onPointerDown={(e) => {
            const celula = celulaDoAlvo(e.target);
            if (!celula) return;
            if (ferramenta === "objetos" && presetColocacao && onColocarObjeto) {
              if (e.button !== 0 || !e.isPrimary || cBloqueada("objetos") || gestoObjeto.current) return;
              const pt = pontoMundo(e.clientX, e.clientY);
              if (!pt) return;
              const exato = pixelParaHexExato(pt.x, pt.y, TAM);
              const deslocamento = encaixarObjetosNaGrade ? { q: 0, r: 0 } : { q: exato.q - celula.q, r: exato.r - celula.r };
              setDeslocamentoPrevia(deslocamento);
              e.currentTarget.setPointerCapture(e.pointerId);
              gestoObjeto.current = { id: e.pointerId, inicio: celula, ultima: celula, deslocamento, marcadas: new Map([[hexKey(celula), celula]]) };
              setPreviaObjeto([celula]);
              return;
            }
            if ((ferramenta === "terreno" || ferramenta === "objetos") && onPressCelula && !cBloqueada("terrenoFuncional")) {
              if (e.button !== 0) return;
              setPintando(true);
              onPressCelula(celula);
            } else if (ferramenta === "medir") {
              iniciarMedicao(pontoDoEvento(e) ?? celula, e.clientX, e.clientY, e.button);
            } else if (ferramenta === "interagir" && onSelecionarCaixa) {
              iniciarCaixa(e);
            }
          }}
          onPointerMove={avancarColocacao}
          onPointerUp={e => {
            const gesto = gestoObjeto.current;
            if (!gesto || gesto.id !== e.pointerId) return;
            avancarColocacao(e);
            cancelarColocacao();
            const celulas = [...gesto.marcadas.values()];
            const envio = onColocarObjeto?.(celulas, gesto.deslocamento);
            if (envio && presetColocacao) {
              const id = ++proximoEnvio.current;
              const objeto = { id, cenaId: anotacoesSceneId, tipo: presetColocacao, celulas,
                deslocamento: gesto.deslocamento, aberta: aberturaNaColocacao };
              setObjetosEmEnvio(anteriores => [...anteriores, objeto]);
              const encerrar = () => setObjetosEmEnvio(anteriores => anteriores.filter(o => o.id !== id));
              void envio.then(encerrar, encerrar);
            }
          }}
          onLostPointerCapture={e => { if (gestoObjeto.current?.id === e.pointerId) cancelarColocacao(); }}
          onPointerCancel={e => { if (gestoObjeto.current?.id === e.pointerId) cancelarColocacao(); }}
          onPointerOver={(e) => {
            if ((ferramenta !== "terreno" && ferramenta !== "objetos") || !pintando || !onEntrarCelulaPintando || cBloqueada("terrenoFuncional")) return;
            const celula = celulaDoAlvo(e.target);
            if (celula) onEntrarCelulaPintando(celula);
          }}
          onMouseOver={(e) => {
            const celula = celulaDoAlvo(e.target);
            if (!celula) return;
            const hint = hintParaCelula(celula);
            if (hint) setHint({ ...hint, x: e.clientX, y: e.clientY });
            if (previaPincelRaio != null) setCelulaSobCursor((atual) => atual && hexIguais(atual, celula) ? atual : celula);
          }}
          onMouseMove={(e) => {
            const celula = celulaDoAlvo(e.target);
            if (!celula) return;
            const hint = hintParaCelula(celula);
            if (hint) setHint((atual) => atual ? { ...atual, x: e.clientX, y: e.clientY } : { ...hint, x: e.clientX, y: e.clientY });
          }}
          onMouseOut={(e) => {
            if (celulaDoAlvo(e.target)) setHint((atual) => atual ? null : atual);
          }}
        >
          {celulas.map((c, index) => {
            const p = hexParaPixel(c, TAM);
            const realce = realceSet.has(hexKey(c));
            const noPreview = celulasPreview?.has(hexKey(c)) ?? false;
            const noPincel = previaPincel?.has(hexKey(c)) ?? false;
            return (
              <path
                key={hexKey(c)}
                data-cell-index={index}
                d={dHex}
                transform={`translate(${p.x} ${p.y})`}
                className={`rv-celula${realce ? ` rv-celula--realce rv-celula--${tipoRealce ?? "alcance"}` : ""}${noPreview ? " rv-celula--rota" : ""}${noPincel ? " rv-celula--pincel" : ""}`}
              />
            );
          })}
        </g>

        {!usaGrade && previaPincel && (
          <path className="rv-pincel-livre" pointerEvents="none"
            d={mancha([...previaPincel].map((k) => { const [q, r] = k.split(",").map(Number); return { q, r }; }))} />
        )}

        {/* ── PILHA DA CENA (acima da grade) ── ver `empilhar`. */}
        {empilhar({
          terrenoFuncional: (<>
        {/* ── Terreno REAL (persistido) — o que as ferramentas de
            movimento/medição de fato respeitam. Camada própria, visual
            distinto do terreno decorativo de `cena.terrenos` (acima,
            hoje sempre vazio), pra nunca prometer efeito que não
            existe. ── */}
        {terrenoPintado && terrenoPintado.size > 0 && cVisivel("terrenoFuncional") && (
          <g className="rv-camada-terreno-real" pointerEvents="none">
            {/* `pointerEvents="none"` — camada puramente decorativa
                (hachura + rótulo ×2/X), desenhada POR CIMA da grade no
                DOM. Sem isto, ela intercepta o hover antes de chegar na
                célula por baixo, que é quem tem os handlers do tooltip
                de terreno — achado real ao testar: passar o mouse
                numa célula com terreno nunca disparava a hint. */}
            {!usaGrade && (["dificil", "bloqueado"] as const).map((tipo) => {
              const cs = [...terrenoPintado].filter(([, t]) => t === tipo).map(([k]) => { const [q, r] = k.split(",").map(Number); return { q, r }; });
              return cs.length > 0 && (
                <g key={tipo} className={`rv-terreno-real rv-terreno-real--${tipo}`}>
                  <path d={mancha(cs)} fill={`url(#rv-${tipo}-real)`} />
                </g>
              );
            })}
            {usaGrade && [...terrenoPintado.entries()].map(([key, tipo]) => {
              const [q, r] = key.split(",").map(Number);
              const p = hexParaPixel({ q, r }, TAM);
              return (
                <g key={key} transform={`translate(${p.x} ${p.y})`} className={`rv-terreno-real rv-terreno-real--${tipo}`}>
                  <path d={dHex} fill={tipo === "bloqueado" ? "url(#rv-bloqueado-real)" : "url(#rv-dificil-real)"} />
                  {/* Sem `opacity` inline: quem controla a intensidade
                      da hachura e do marcador é `vtt.css`
                      (`.rv-terreno-real > path` / `> g` / `> text`),
                      num lugar só — dois números pro mesmo pixel é
                      exatamente como um "escurece um pouco" vira
                      caçada por qual dos dois está vencendo. */}
                  {tipo === "bloqueado" ? (
                    <g stroke="#ff5f74" strokeWidth="2">
                      <line x1={-9} y1={-9} x2={9} y2={9} /><line x1={9} y1={-9} x2={-9} y2={9} />
                    </g>
                  ) : (
                    <text textAnchor="middle" y={4} fontSize="11" fill="#f5a200"
                      paintOrder="stroke fill" stroke="#0b141c" strokeWidth="3" strokeLinejoin="round">×2</text>
                  )}
                </g>
              );
            })}
          </g>
        )}

          </>),
          /* ── IMAGENS (acima da grade) ── o recorte que precisa tapar a
            grade: tapete, telhado, mancha. Continua ABAIXO de áreas,
            marcações, objetos e tokens — decoração nunca esconde quem
            está em cena nem um sinal deixado pela mesa. ───────────── */
          imagemFundo: imagensDaCamada("acima_grade", "fundo"),
          tiles: imagensDaCamada("acima_grade", "tile"),
          sobreposicoes: (<>
        {/* ── ÁREAS DE EFEITO (visual) ─────────────────────────────
            Abaixo de marcas, objetos e tokens de propósito: a área é
            informação de fundo, e nada dela pode cobrir retrato,
            sigla, PV, condição, orientação, alça de rotação, terreno,
            objeto ou marca. A camada inteira é `pointer-events: none`;
            quem intercepta clique é `CapturaAreas`, lá no topo. */}
        {((areas && areas.length > 0) || areasGuia || areasCandidatoSnap) && (
          <CamadaAreas areas={areas ?? []} tamanhoCelula={TAM} mostrarCelulas={areasMostrarCelulas && usaGrade} mostrarHalos={areasMostrarHalos}
            guia={areasGuia ?? null} candidatoSnap={areasCandidatoSnap ?? null} />
        )}

        {/* ── Marcações PERSISTIDAS (ferramenta "Marcar") ─────────
            Não confundir com o ping efêmero (camada própria, mais
            abaixo) — esta é a marcação que fica até alguém apagar. */}
        {/* Mesma regra de token/objeto: uma marcação é anotação sobre o
            chão, nunca uma tampa que impeça pintar a célula. */}
        {marcas && marcas.length > 0 && cVisivel("marcas") && (
          <g
            className="rv-camada-marcas"
            style={{ pointerEvents: ferramenta === "terreno" || ferramenta === "objetos" ? "none" : undefined }}
            /* Interagir: a marca não é uma tampa que impeça laçar o que
               está por baixo dela. O `pointerdown` de uma marca só é
               consumido quando ela de fato faz algo (apagar, medir);
               em Interagir ele borbulha até aqui e vira o MESMO início
               de seleção-por-caixa do piso e da grade. Sem isto,
               começar o laço em cima de uma marca simplesmente não
               fazia nada. */
            onPointerDown={ferramenta === "interagir" && onSelecionarCaixa ? iniciarCaixa : undefined}
          >
            {marcas.map((m) => {
              const p = hexParaPixel({ q: m.q, r: m.r }, TAM);
              const bloqueada = cBloqueada("marcas");
              return (
                <g
                  key={m.id}
                  data-marca-id={m.id}
                  transform={`translate(${p.x} ${p.y})`}
                  className="rv-marca-ping"
                  style={{ cursor: m.podeApagar && !bloqueada ? "pointer" : "default" }}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    if (ferramenta === "medir") { iniciarMedicao({ q: m.q, r: m.r }, e.clientX, e.clientY, 0); return; }
                    if (bloqueada) return;
                    if (m.podeApagar && onClicarMarca) { e.stopPropagation(); onClicarMarca(m.id); }
                  }}
                >
                  {/* Área de clique. Os glifos abaixo são de CONTORNO:
                      sem esta base preenchida, o pixel do meio não é
                      hit-testável e o clique atravessa pro hex — em
                      Marcar isso criaria uma segunda marcação em cima
                      da primeira em vez de apagá-la. Só existe quando o
                      gesto tem pra onde ir; caso contrário a marcação
                      não rouba o clique de quem não pode apagá-la. */}
                  <circle
                    r={usaGrade ? 12 : 23}
                    fill={ferramenta === "medir" || (m.podeApagar && !bloqueada) ? "transparent" : "none"}
                  />
                  <DesenhoMarca sinal={m.sinal} cor={m.cor} texto={m.texto} privada={m.privada} redonda={!usaGrade} />
                </g>
              );
            })}
          </g>
        )}

        {/* Anotações da cena: ferramenta e camada próprias, sem semântica de Marcar. */}
        {cVisivel("anotacoes") && (
          <g className="rv-camada-anotacoes" pointerEvents={ferramenta === "desenhar" || ferramenta === "texto" ? "visiblePainted" : "none"}>
            {anotacoes?.filter((a) => !(editorTexto && a.tipo === "texto" && a.id === anotacaoSelecionadaId)).map((a) => <AnotacaoNoMapa key={a.id} a={a}
              selecionada={anotacaoSelecionadaId === a.id}
              delta={movimentoAnotacao?.id === a.id ? movimentoAnotacao : null}
              bloqueada={cBloqueada("anotacoes")}
              podeEditar={podeEditarAnotacao?.(a) ?? false}
              interativa={(ferramenta === "desenhar" && a.tipo === "desenho") || (ferramenta === "texto" && a.tipo === "texto")}
              onPressionar={pressionarAnotacao} />)}
            {tracoPreview.length > 0 && <polyline points={tracoPreview.map((p) => { const px = hexParaPixel(p, TAM); return `${px.x},${px.y}`; }).join(" ")}
              fill="none" stroke={corTracoAtual ?? "#00d4ff"} strokeWidth={espessuraTracoAtual ?? 2} strokeLinecap="round" strokeLinejoin="round" opacity="0.8" pointerEvents="none" />}
          </g>
        )}
        {ferramenta === "texto" && editorTexto && cVisivel("anotacoes") && (() => {
          const ponto = hexParaPixel(editorTexto.ponto, TAM);
          return <foreignObject x={ponto.x - 4} y={ponto.y - editorTexto.tamanho * 1.15}
            width={Math.max(250, editorTexto.valor.length * editorTexto.tamanho * .65 + 24)} height={Math.max(56, editorTexto.valor.split("\n").length * editorTexto.tamanho * 1.3 + 18)}
            className="rv-texto-no-mapa" onPointerDown={(e) => e.stopPropagation()}>
            <textarea ref={textoEditorRef}
              value={editorTexto.valor} maxLength={500} autoFocus disabled={!editorTexto.podeEditar}
              aria-label="Texto no mapa" placeholder="Digite…"
              style={{ color: editorTexto.cor, fontSize: editorTexto.tamanho }}
              onChange={(e) => onTextoEditorMudou?.(e.target.value)}
              onBlur={() => {
                if (ignorarBlurTextoRef.current) { ignorarBlurTextoRef.current = false; return; }
                editorTexto.valor.trim() ? onSalvarTextoEditor?.() : onCancelarTextoEditor?.();
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); ignorarBlurTextoRef.current = true; onCancelarTextoEditor?.(); e.currentTarget.blur(); }
                if (ehEnter(e) && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); ignorarBlurTextoRef.current = true; onSalvarTextoEditor?.(); e.currentTarget.blur(); }
              }} />
          </foreignObject>;
        })()}

        {/* ── Ping efêmero — pulso curto, some sozinho (nunca persiste,
            nunca entra em undo/redo). `pointerEvents="none"`: um ping
            nunca deveria capturar clique, é só um sinal visual passando
            por cima de qualquer coisa. */}
        {pingsExibidos && pingsExibidos.length > 0 && cVisivel("pings") && (
          <g className="rv-camada-pings" pointerEvents="none">
            {pingsExibidos.filter((pg) => !pg.escuro).map((pg) => {
              const p = hexParaPixel({ q: pg.q, r: pg.r }, TAM);
              return (
                <g key={pg.id} transform={`translate(${p.x} ${p.y})`} className={`rv-ping${pg.proprio ? " rv-ping--proprio" : ""}`}>
                  <circle r={8} fill="none" stroke={pg.cor} strokeWidth="4" className="rv-ping-anel rv-ping-anel--1" />
                  <circle r={8} fill="none" stroke={pg.cor} strokeWidth="4" className="rv-ping-anel rv-ping-anel--2" />
                  <circle r={6} fill={pg.cor} className="rv-ping-nucleo" />
                </g>
              );
            })}
          </g>
        )}

        {/* ── Caixa de seleção (arrastar sobre o piso) ──────────── */}
        {caixa && (
          <rect
            x={Math.min(caixa.inicio.x, caixa.atual.x)}
            y={Math.min(caixa.inicio.y, caixa.atual.y)}
            width={Math.abs(caixa.atual.x - caixa.inicio.x)}
            height={Math.abs(caixa.atual.y - caixa.inicio.y)}
            fill="rgba(0,212,255,0.08)" stroke="#00d4ff" strokeWidth="1.2" strokeDasharray="4 3"
            pointerEvents="none"
          />
        )}

        {/* ── Preview de rota (arraste em andamento) ─────────────
            Uma linha por célula, direto da trilha do cursor
            (`hexesPreview`) — nunca recalculado aqui, só desenhado.
            Toda a trilha tem o MESMO peso visual: não existe mais
            "trecho provisório" porque nada nela é provisório — é o que
            a mão fez, e só um gesto de voltar por cima muda.
            A trilha passa por cima de criaturas (custa o dobro). Com a
            ponta sobre uma delas (`destinoAlcancavel === false`), o
            token fica vermelho e soltar para antes.
            Regra CONSULTIVA: um segmento cuja PEGADA INTEIRA projetada
            naquele passo toca alguma célula bloqueada — `arrasto.
            passosBloqueados[i]`, já calculado no domínio
            (`_dominio/pathfindingHex.ts:bloqueiosNaRota`), NUNCA
            recomputado aqui via `estaBloqueada` direto — fica
            âmbar/tracejado grosso em vez do verde normal, mesmo quando
            só uma célula SECUNDÁRIA do footprint (não a âncora) cruza o
            bloqueio. Nunca impede montar/confirmar a rota, só avisa. */}
        {arrasto && hexesPreview && rotaPreview && (
          <g className="rv-camada-rota-preview" pointerEvents="none">
            {planoDoArrasto && linhaDoArrasto && (
              <LinhaDoCaminho pontos={linhaDoArrasto} ateAndar={planoDoArrasto.ateAndar}
                acumulado={acumuladoNaGrade(hexesPreview, terrenoDoArrasto, pegadaEmArrasto ?? pegadaPadrao("medio"), passagensPorJanela)} />
            )}
            {!planoDoArrasto && hexesPreview.map((h, i) => {
              if (i === 0) return null;
              const a = hexParaPixel(hexesPreview[i - 1], TAM);
              const b = hexParaPixel(h, TAM);
              const atravessaBloqueio = arrasto.passosBloqueados[i] ?? false;
              return (
                <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={atravessaBloqueio ? "#ff9d4d" : "#22d3aa"} strokeWidth={atravessaBloqueio ? 3.5 : 2.5}
                  strokeDasharray={atravessaBloqueio ? "3 3" : "6 4"} opacity={0.85} />
              );
            })}
            {/* Destaque opcional: as células ESPECÍFICAS da pegada que
                cruzam bloqueio, já calculadas no domínio
                (`arrasto.celulasBloqueadas`) — nunca uma nova varredura
                aqui, só desenho de dado pronto. */}
            {arrasto.celulasBloqueadas.map((c, i) => {
              const p = hexParaPixel(c, TAM);
              return (
                <path key={`bloq-${i}`} d={hexPath(TAM - 3)} transform={`translate(${p.x} ${p.y})`}
                  fill="#ff9d4d26" stroke="#ff9d4d" strokeWidth="1.5" strokeDasharray="2 2" opacity="0.9" />
              );
            })}
          </g>
        )}

          </>),
          objetos: (<>
        {/* ── Coberturas / objetos ─────────────────────────────── */}
        {/* Terreno pinta o CHÃO, que existe por baixo do objeto — um
            muro em cima da célula não pode impedir de marcá-la como
            difícil/bloqueada. Só em Terreno: na ferramenta Objetos o
            clique no objeto é justamente o que o SELECIONA. */}
        <g
          className="rv-camada-objetos"
          style={{
            display: cVisivel("objetos") ? undefined : "none",
            opacity: cAtenuacao("objetos"),
            pointerEvents: ferramenta === "terreno" ? "none" : undefined,
          }}
          /* Mesma razão da camada de marcas: em Interagir um objeto
             não tem gesto próprio, então o pointerdown que borbulha
             dele começa a seleção-por-caixa em vez de morrer no
             caminho. Nas ferramentas Objetos/Medir o objeto continua
             consumindo o gesto (selecionar/medir), e este handler
             nunca é montado. */
          onPointerDown={ferramenta === "interagir" && onSelecionarCaixa ? iniciarCaixa : undefined}
        >
          {objetosEmEnvio.filter(o => o.cenaId === anotacoesSceneId).map(o =>
            <g key={o.id} pointerEvents="none" transform={translacaoObjeto(o.deslocamento)}>
              <ArteObjeto tipo={o.tipo} celulas={o.celulas} aberta={o.aberta} raio={TAM}/>
            </g>
          )}
          {presetColocacao && previaObjeto.length > 0 && <g className={usaGrade ? undefined : "rv-objeto-contorno"} transform={translacaoObjeto(deslocamentoPrevia)} opacity=".8" pointerEvents="none">
            <ArteObjeto tipo={presetColocacao} celulas={previaObjeto} aberta={aberturaNaColocacao} raio={TAM}/>
            {usaGrade && contornoDaPegada(previaObjeto, TAM).map(d => <path key={d} d={d} fill="none" stroke="#61e2e5"/>)}
          </g>}
          {cena.objetos.map((o) => {
            const tipo = o.preset ?? (o.tipo === "banca" ? "mesa" : o.tipo);
            const podeInteragir = ferramenta === "interagir" && !!onInteragirAbertura && (tipo === "porta" || tipo === "janela");
            const ativar = () => onInteragirAbertura?.(o.id, !!o.aberta);
            const abreCartao = ferramenta === "interagir" && !!onAtivarCartaoObjeto && !podeInteragir && o.pd !== null && o.pdMax !== null && o.celulas.length > 0;
            const manipulavel = Boolean(onMoverObjeto) && !o.travado && !cBloqueada("objetos") && (ferramenta === "objetos" || ferramenta === "interagir");
            const selecionado = objetoSelecionadoId === o.id;
            const movendoEste = selecionado && manipulavel;
            const centro = movendoEste && o.celulas.length ? hexParaPixel(centroObjeto(o.celulas), TAM) : null;
            const angulo = (o.rotacao ?? 0) * Math.PI/3;
            const nx = Math.sin(angulo), ny = -Math.cos(angulo);
            const alcance = centro ? TAM + 13 + Math.max(...o.celulas.map(c => {
              const p = hexParaPixel(c, TAM);
              return (p.x-centro.x)*nx + (p.y-centro.y)*ny;
            })) : 0;
            const translacao = translacaoObjeto(movendoEste && translacaoArrasto ? translacaoArrasto : o.deslocamento);
            return (
              <g
                key={o.id}
                className="rv-objeto"
                transform={centro && giroArrasto ? `${translacao ?? ""} rotate(${giroArrasto*60} ${centro.x} ${centro.y})` : translacao}
                data-objeto-id={o.id}
                data-selecionavel={manipulavel || (ferramenta === "objetos" && onSelecionarObjeto) ? "" : undefined}
                aria-label={podeInteragir ? `${o.aberta ? "Fechar" : "Abrir"} ${o.nome}${o.trancada ? " (trancada)" : ""}` : o.nome}
                role={podeInteragir ? "button" : undefined}
                tabIndex={podeInteragir ? 0 : undefined}
                onClick={podeInteragir ? e => { e.stopPropagation(); if (!suprimirClique.current || !manipulavel) ativar(); suprimirClique.current = false; } : abreCartao ? e => {
                  if (manipulavel && suprimirClique.current) { suprimirClique.current = false; return; }
                  // A âncora são as células: o grupo inclui a alça de girar, que fica fora da peça.
                  const r = [...e.currentTarget.querySelectorAll("[data-celula-objeto]")].map(c => c.getBoundingClientRect());
                  const x = Math.min(...r.map(c => c.left)), y = Math.min(...r.map(c => c.top));
                  setHint(null);
                  onAtivarCartaoObjeto!(o.id, { x, y, width: Math.max(...r.map(c => c.right)) - x, height: Math.max(...r.map(c => c.bottom)) - y });
                } : undefined}
                onKeyDown={podeInteragir ? e => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) ativar(); }
                } : undefined}
                style={manipulavel ? { cursor: translacaoArrasto ? "grabbing" : "grab", touchAction: "none" } : undefined}
                onPointerMove={manipulavel ? e => moverPeca(e, o, false) : undefined}
                onPointerUp={manipulavel ? e => moverPeca(e, o, true) : undefined}
                onPointerCancel={manipulavel ? cancelarArrastoObjeto : undefined}
                onLostPointerCapture={manipulavel ? cancelarArrastoObjeto : undefined}
                onPointerDown={
                  manipulavel ? e => iniciarManipulacao(e, o, false) :
                  ferramenta === "medir"
                    ? (e) => {
                        if (e.button !== 0) return;
                        const pt = pontoMundo(e.clientX, e.clientY);
                        if (!pt) return;
                        iniciarMedicao(pontoDoMapa(pt.x, pt.y), e.clientX, e.clientY, 0);
                      }
                    : ferramenta === "objetos" && onSelecionarObjeto
                      ? (e) => { if (e.button === 0) onSelecionarObjeto(o.id); }
                      : podeInteragir ? e => { if (e.button === 0) e.stopPropagation(); } : undefined
                }
                onMouseEnter={movendoEste ? undefined : (e) => setHint({ ...hintParaObjeto(o), x: e.clientX, y: e.clientY })}
                onMouseMove={(e) => setHint((h) => (h ? { ...h, x: e.clientX, y: e.clientY } : h))}
                onMouseLeave={() => setHint((h) => (h ? null : h))}
              >
                {o.celulas.map(c => {
                  const p = hexParaPixel(c, TAM);
                  return <path key={hexKey(c)} data-celula-objeto="" d={dHex} transform={`translate(${p.x} ${p.y})`} fill="transparent"/>;
                })}
                <g className={selecionado && !usaGrade ? "rv-objeto-contorno" : undefined}>
                  <ObjetoComPd id={o.id} pd={o.pd} pdMax={o.pdMax} tipo={tipo} celulas={o.celulas} aberta={o.aberta} raio={TAM} rotacao={o.rotacao}/>
                </g>
                {usaGrade && selecionado && contornoDaPegada(o.celulas, TAM).map(d =>
                  <path key={d} d={d} fill="none" stroke="#61e2e5" strokeWidth="1.5" pointerEvents="none"/>)}
                {centro && <g className="rv-area-alca rv-area-alca--direcao" transform={`translate(${centro.x + nx*alcance} ${centro.y + ny*alcance}) rotate(${(o.rotacao ?? 0)*60})`}>
                  <path d="M0 0v13" stroke="#00d4ff" pointerEvents="none"/>
                  <circle r={5} fill="#00d4ff" stroke="#0b141c" strokeWidth={1.2} pointerEvents="none"/>
                  <circle r={13} fill="transparent" role="slider" tabIndex={0} aria-label={`Girar ${o.nome}`}
                    aria-valuemin={0} aria-valuemax={300} aria-valuenow={((o.rotacao ?? 0)+giroArrasto+6)%6*60}
                    style={{cursor:"grab"}} onMouseDown={semFocoNoClique} onPointerDown={e => iniciarManipulacao(e, o, true)}
                    onClick={e => e.stopPropagation()}
                    onKeyDown={e => {
                      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                        e.preventDefault(); e.stopPropagation();
                        aplicarGiro(o, e.key === "ArrowRight" ? 1 : -1, true);
                      }
                    }}/>
                </g>}

              </g>
            );
          })}
        </g>

          </>),
          tokens: (<>
        {contornoOpaco && cVisivel("objetos") && <path className="rv-contorno-opaco" d={contornoOpaco} pointerEvents="none" />}
        {nevoa && <CamadaNevoa {...nevoa} pan={pan} zoom={zoom} minX={minX} minY={minY} maxX={maxX} maxY={maxY} />}
        {clima && <CamadaClima {...clima} luz={luzDoClimaRef} objetos={cena.objetos} pan={pan} zoom={zoom}
          minX={minX} minY={minY} maxX={maxX} maxY={maxY} />}
        {luz && <CamadaIluminacao luz={luz.luz} segmentos={luz.segmentos} escuro={luz.escuro} comVisao={luz.comVisao} tam={TAM} iluminador={iluminadorRef} naMao={pontoNaMao}
          girando={rotacaoAlca && { token: rotacaoAlca.tokenId, direcao: rotacaoAlca.orientacaoAtual }}
          caixa={{ minX: minX / TAM, minY: minY / TAM, maxX: maxX / TAM, maxY: maxY / TAM }} />}
        {luz?.controles && <SalasDaLuz luz={luz.luz} tam={TAM} />}
        {ataques && <ChaoDoCombate tela={chaoDoCombateRef} magias={chaoDasMagiasRef} />}
        {/* ── Tokens ───────────────────────────────────────────── */}
        {/* Terreno e Objetos trabalham no CHÃO: um token em pé numa
            célula não pode impedir de pintar aquela célula nem de
            incluí-la na pegada de um objeto (decisão D7 — o narrador
            pode montar cenário sobre token de propósito). Com estas
            ferramentas ativas a camada inteira fica transparente ao
            ponteiro e o clique chega na célula embaixo. */}
        <g className={`rv-camada-tokens${areasEscolhendoToken ? " rv-camada-tokens--escolhendo-aura" : ""}`}
          style={{
            display: cVisivel("tokens") ? undefined : "none",
            opacity: cAtenuacao("tokens"),
            pointerEvents: ferramenta === "terreno" || ferramenta === "objetos" ? "none" : undefined,
          }}>
          {cena.tokens.filter((t) => !acima.has(t.id)).map(desenharToken)}
          {acima.size === 0 && fantasmasDoArrasto}
        </g>

        {areasMostrarHalos && areas && cVisivel("tokens") && <ContornoAtingidos areas={areas} tamanhoCelula={TAM} />}

          </>),
        })}

        {/* ── Posicionamento de token novo (fluxo de criação em duas
            etapas, `VttClient.tsx`) ───────────────────────────────
            Uma camada CAPTURADORA transparente, do tamanho do mundo,
            por CIMA da grade/tokens (ordem de pintura = ordem de
            hit-test do SVG) — é isto, sozinho, que impede clicar num
            token existente de selecioná-lo/arrastá-lo, e impede Medir/
            Marcar/pintar terreno de iniciar por baixo: nenhum desses
            elementos recebe o evento enquanto esta camada está no
            topo. Pan (botão direito, ouvido no `<svg>`/`window`) e
            zoom (`wheel`, nativo no próprio `<svg>`) continuam
            funcionando — nenhum dos dois depende de QUAL elemento
            estava sob o cursor. */}
        {posicionamentoToken?.ativo && (
          <rect
            className="rv-captura-posicionamento"
            x={minX} y={minY} width={maxX - minX} height={maxY - minY}
            fill="transparent"
            onPointerMove={onMoverPosicionamento ? (e) => {
              const p = pontoMundo(e.clientX, e.clientY);
              if (p) onMoverPosicionamento(pontoDoMapa(p.x, p.y));
            } : undefined}
            onClick={onConfirmarPosicionamento ? (e) => {
              const p = pontoMundo(e.clientX, e.clientY);
              if (p) onConfirmarPosicionamento(pontoDoMapa(p.x, p.y));
            } : undefined}
          />
        )}
        {posicionamentoToken?.ativo && posicionamentoToken.ancora && (() => {
          const cor = posicionamentoToken.valida ? "#22d3aa" : "#ff5f74";
          const pAncora = hexParaPixel(posicionamentoToken.ancora, TAM);
          return (
            <g
              className="rv-camada-posicionamento-token" pointerEvents="none"
              data-valida={posicionamentoToken.valida} data-orientacao={posicionamentoToken.orientacao}
              data-ancora={`${posicionamentoToken.ancora.q},${posicionamentoToken.ancora.r}`}
            >
              {posicionamentoToken.corpo && (() => {
                const p = hexParaPixel(posicionamentoToken.corpo.centro, TAM);
                return <circle cx={p.x} cy={p.y} r={posicionamentoToken.corpo.raio * Math.sqrt(3) * TAM} fill={`${cor}33`} stroke={cor} strokeWidth="2" />;
              })()}
              {!posicionamentoToken.corpo && posicionamentoToken.celulas.map((c, i) => {
                const p = hexParaPixel(c, TAM);
                return (
                  <path key={i} d={hexPath(TAM - 1.5)} transform={`translate(${p.x} ${p.y})`}
                    fill={`${cor}33`} stroke={cor} strokeWidth="2" strokeDasharray={i === 0 ? undefined : "5 3"} />
                );
              })}
              {/* Orientação atual — mesma rotação canônica de `_dominio/pegada.ts` via `hexRotacionar`, nunca uma trigonometria própria. TODO fantasma mostra a seta, qualquer tamanho — pegada simétrica só muda pra qual direção ele aponta, nunca as células. */}
              {posicionamentoToken.podeGirar && (() => {
                const offsetDirecao = hexRotacionar({ q: 1, r: 0 }, posicionamentoToken.orientacao);
                const pd = hexParaPixel(offsetDirecao, 1);
                const norma = Math.hypot(pd.x, pd.y) || 1;
                const dx = (pd.x / norma) * TAM * 1.7, dy = (pd.y / norma) * TAM * 1.7;
                return (
                  <g transform={`translate(${pAncora.x} ${pAncora.y})`}>
                    <line x1={0} y1={0} x2={dx} y2={dy} stroke="#00d4ff" strokeWidth={3} markerEnd="url(#rv-seta-posicionamento)" />
                    <defs>
                      <marker id="rv-seta-posicionamento" markerWidth={8} markerHeight={8} refX={4} refY={4} orient="auto">
                        <path d="M0,0 L8,4 L0,8 Z" fill="#00d4ff" />
                      </marker>
                    </defs>
                  </g>
                );
              })()}
              {/* Nome/sigla/imagem do token — mesmo círculo de âncora que o fantasma de arrasto já usa, pra consistência visual entre "movendo" e "posicionando". */}
              <g transform={`translate(${pAncora.x} ${pAncora.y})`}>
                <circle r={TAM * 0.72} fill="#0d141b" stroke={cor} strokeWidth="2.5" strokeDasharray="4 3" />
                {posicionamentoToken.imagemUrl ? (
                  <>
                    <clipPath id="rv-clip-posicionamento"><circle r={TAM * 0.68} /></clipPath>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <image href={posicionamentoToken.imagemUrl} x={-TAM * 0.68} y={-TAM * 0.68} width={TAM * 1.36} height={TAM * 1.36}
                      clipPath="url(#rv-clip-posicionamento)" preserveAspectRatio="xMidYMid slice" />
                  </>
                ) : posicionamentoToken.sigla ? (
                  <text textAnchor="middle" y={TAM * 0.16} style={{ fontSize: TAM * 0.56, fontFamily: "monospace", fontWeight: 700, fill: "#eafcff" }}>
                    {posicionamentoToken.sigla}
                  </text>
                ) : (
                  // Sem sigla nem imagem (nome vazio → nome/sigla
                  // automáticos só existem depois de confirmar, no
                  // servidor) — glifo NEUTRO, nunca "??": um ponto
                  // simples não afirma nada sobre o token, só marca a
                  // âncora.
                  <circle className="rv-token-sigla-placeholder" r={TAM * 0.14} fill="#eafcff" opacity={0.55} />
                )}
              </g>
            </g>
          );
        })()}

        {/* ── Medição (pressionar/arrastar/soltar) ────────────────
            Depois de objetos e tokens de propósito: a régua e o
            rótulo de distância precisam continuar legíveis por CIMA
            de qualquer token/objeto que a linha atravesse, nunca
            escondidos atrás deles — achado real ao medir cruzando um
            token ou uma cobertura, onde a camada antiga (antes da
            camada de objetos/tokens) deixava o texto ilegível. */}
        {/* Visão: depois dos tokens, antes de régua e medições — as ferramentas ficam por cima do escuro. */}
        {paredesJogo && <CamadaParedesJogo {...paredesJogo} tam={TAM} />}
        {visao && (
          <CamadaVisao {...visao} tam={TAM} iluminador={iluminadorRef} olhar={olharRef}
            caixa={{ minX: minX / TAM, minY: minY / TAM, maxX: maxX / TAM, maxY: maxY / TAM }} />
        )}
        {quemVe && (() => {
          const foco = naMao?.[0] ?? quemVe.apontado ?? hoverId;
          return foco && <CamadaQuemVe tokens={quemVe.tokens} cena={quemVe.cena} foco={foco} tam={TAM} zoom={zoom} naMao={naMao} maoRef={maoRef} iluminador={iluminadorRef} svgRef={svgRef}
            caixa={{ minX: minX / TAM, minY: minY / TAM, maxX: maxX / TAM, maxY: maxY / TAM }} />;
        })()}
        {ultimaPosicao && cVisivel("tokens") && (() => {
          const foco = ultimaPosicao.soComMouse && !naMao ? hoverId : null, corpo = foco ? corposNoMapa.get(foco) : null;
          return <CamadaUltimaPosicao marcas={ultimaPosicao.soComMouse ? ultimaPosicao.marcas.filter((m) => m.id === foco) : ultimaPosicao.marcas}
            foco={foco} de={corpo ? paraMundo(corpo.centro) : null} tam={TAM} svgRef={svgRef} />;
        })()}
        {/* Ping no escuro: por cima da sombra. O do narrador é ruído — ondas claras, sem o ponto. */}
        {pingsExibidos && pingsExibidos.some((pg) => pg.escuro) && cVisivel("pings") && (
          <g className="rv-camada-pings rv-camada-pings--escuro" pointerEvents="none">
            {pingsExibidos.filter((pg) => pg.escuro).map((pg) => {
              const p = hexParaPixel({ q: pg.q, r: pg.r }, TAM);
              const cor = pg.ruido ? "#cfeff4" : pg.cor;
              return (
                <g key={pg.id} transform={`translate(${p.x} ${p.y})`} data-testid={pg.ruido ? "vtt-ruido" : undefined}
                  className={`rv-ping${pg.proprio ? " rv-ping--proprio" : ""}${pg.ruido ? " rv-ping--ruido" : ""}`}>
                  <circle r={8} fill="none" stroke={cor} strokeWidth="4" className="rv-ping-anel rv-ping-anel--1" />
                  <circle r={8} fill="none" stroke={cor} strokeWidth="4" className="rv-ping-anel rv-ping-anel--2" />
                  {pg.ruido
                    ? <circle r={8} fill="none" stroke={cor} strokeWidth="4" className="rv-ping-anel rv-ping-anel--3" />
                    : <circle r={6} fill={cor} className="rv-ping-nucleo" />}
                </g>
              );
            })}
          </g>
        )}
        {acima.size > 0 && (
          <g className="rv-camada-tokens" data-testid="vtt-tokens-acima"
            style={{
              display: cVisivel("tokens") ? undefined : "none",
              opacity: cAtenuacao("tokens"),
              pointerEvents: ferramenta === "terreno" || ferramenta === "objetos" ? "none" : undefined,
            }}>
            {aneisNaNevoa}
            {cena.tokens.filter((t) => acima.has(t.id)).map(desenharToken)}
            {fantasmasDoArrasto}
          </g>
        )}
        {clima && <LuzDoClima tela={luzDoClimaRef} />}
        {ataques && <CamadaDoCombate {...ataques} olhar={olharRef} iluminador={iluminadorRef} chao={chaoDoCombateRef} chaoDasMagias={chaoDasMagiasRef} acima={acima} tam={TAM} pan={pan} zoom={zoom} />}
        {portas && portas.portas.length > 0 && <CamadaPortas {...portas} zoom={zoom} tam={TAM} onArrastar={arrastarTokenSobPorta} />}
        {salas && <CamadaSalas {...salas} zoom={zoom} tam={TAM} />}
        {luz?.controles && <FocosDaLuz luz={luz.luz} tokens={luz.controles.tokens} zoom={zoom} tam={TAM} pontoMundo={pontoMundo} caixa={{ x: minX, y: minY, l: maxX - minX, a: maxY - minY }} />}
        {/* ── Medições PERMANENTES (persistidas, de todos) ─────────
            Desenhadas ANTES da régua ativa: a que você está fazendo
            agora tem que ficar por cima das que já estavam lá. Traço
            contínuo (a ativa é tracejada) — a diferença entre "salva"
            e "em andamento" não pode depender só de cor. */}
        {/* RÉGUAS AO VIVO de outros participantes — "instantânea +
            pra mesa". Tracejadas e com o nome de quem mede, porque a
            pergunta que elas respondem na tela é "quem está medindo
            isso, e por que apareceu sozinho?". Nunca clicáveis: não
            são objeto da cena, são o gesto de outra pessoa acontecendo
            agora. Desenhadas ANTES das permanentes pra uma régua salva
            nunca ficar escondida por uma que vai sumir em segundos. */}
        {reguasAoVivo && reguasAoVivo.length > 0 && (
          <g className="rv-camada-reguas-ao-vivo" pointerEvents="none">
            {reguasAoVivo.map((r) => {
              if (r.pontos.length < 2) return null;
              const pts = r.pontos.map((h) => hexParaPixel(h, TAM));
              const calc = medirNoMapa(r.pontos);
              const pFim = pts[pts.length - 1];
              const texto = `${r.autorNome ? `${r.autorNome} · ` : ""}${formatarMetros(calc.metros)}`;
              const larg = Math.max(52, texto.length * 6.4 + 16);
              return (
                <g key={r.autorId} className="rv-regua-ao-vivo">
                  <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none" stroke="#0b141c" strokeWidth="5" strokeLinejoin="round" opacity="0.5" />
                  <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none" stroke="#c9a6ff" strokeWidth="2" strokeLinejoin="round" strokeDasharray="6 4" opacity="0.9" />
                  {pts.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={i === 0 || i === pts.length - 1 ? 3.5 : 2.5}
                      fill="#c9a6ff" stroke="#0b141c" strokeWidth="1.2" />
                  ))}
                  <g transform={`translate(${pFim.x} ${pFim.y - 16})`}>
                    <rect x={-larg / 2} y={-9} width={larg} height={18} rx={2}
                      fill="#0b141c" stroke="#c9a6ff" strokeWidth="1" opacity="0.92" />
                    <text textAnchor="middle" y={4}
                      style={{ fontSize: 11, fontFamily: "monospace", fontWeight: 700, fill: "#eadcff" }}>
                      {texto}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}

        {medicoesPermanentes && medicoesPermanentes.length > 0 && (
          <g className="rv-camada-medicoes-fixas">
            {medicoesPermanentes.map((m) => {
              if (m.pontos.length < 2) return null;
              const pts = m.pontos.map((h) => hexParaPixel(h, TAM));
              const calc = medirNoMapa(m.pontos);
              const pFim = pts[pts.length - 1];
              const texto = textoDaMedida(calc.metros, calc.custo);
              // Régua PRIVADA (0128) desenha com o mesmo traço, em
              // tracejado curto e com um prefixo no rótulo. Não é
              // decoração: se nada distingue, o autor não tem como
              // saber quais das próprias réguas a mesa está vendo — e
              // ele vê as duas coisas na mesma tela. Quem não é o autor
              // nunca recebe esta linha (a RLS filtra na leitura), então
              // este estilo só existe pros olhos de quem criou.
              const rotuloTexto = m.privada ? `◆ ${texto}` : texto;
              const larg = Math.max(46, rotuloTexto.length * 6.4 + 16);
              const clicavel = m.podeApagar && !!onApagarMedicao;
              return (
                <g key={m.id} className="rv-medicao-fixa" data-privada={m.privada || undefined}>
                  {/* Alvo invisível por baixo, pra apagar: a faixa da
                      linha, a ponta e o rótulo. Com a régua na mão os
                      três são folgados; nas outras ferramentas fica só a
                      faixa fina, pra não roubar o clique de um token
                      debaixo da medição. */}
                  {clicavel && (
                    <g
                      style={{ cursor: "pointer" }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        // Impede que o mesmo gesto comece uma régua
                        // nova por baixo — clicar numa medição salva é
                        // uma ação sobre ELA, não sobre o mapa.
                        e.stopPropagation();
                        onApagarMedicao(m.id);
                      }}
                    >
                      <polyline
                        points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                        fill="none" stroke="transparent" strokeWidth={ferramenta === "medir" ? 28 : 16}
                        strokeLinejoin="round" strokeLinecap="round" pointerEvents="stroke"
                        aria-label={`Apagar esta medição (${texto}${m.privada ? " · só você vê" : ""})`}
                      />
                      {ferramenta === "medir" && (
                        <>
                          <circle cx={pFim.x} cy={pFim.y} r={20} fill="transparent" pointerEvents="all" />
                          <rect x={pFim.x - larg / 2 - 8} y={pFim.y - 34} width={larg + 16} height={34}
                            fill="transparent" pointerEvents="all" />
                        </>
                      )}
                    </g>
                  )}
                  <polyline points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none" stroke="#7fb2ff" strokeWidth="2" strokeLinejoin="round" opacity="0.75"
                    strokeDasharray={m.privada ? "3 3" : undefined} pointerEvents="none" />
                  <circle cx={pts[0].x} cy={pts[0].y} r={3.5} fill="#7fb2ff" stroke="#0b141c" strokeWidth="1.2" pointerEvents="none" />
                  {pts.slice(1, -1).map((p, i) => (
                    <rect key={i} x={p.x - 3.2} y={p.y - 3.2} width={6.4} height={6.4}
                      transform={`rotate(45 ${p.x} ${p.y})`}
                      fill="#0b141c" stroke="#7fb2ff" strokeWidth="1.6" pointerEvents="none" />
                  ))}
                  <circle cx={pFim.x} cy={pFim.y} r={5} fill="none" stroke="#7fb2ff" strokeWidth="2" pointerEvents="none" />
                  <g transform={`translate(${pFim.x} ${pFim.y - 15})`} pointerEvents="none">
                    <rect x={-larg / 2} y={-9} width={larg} height={17} rx={4} fill="#0b141c" opacity="0.9" />
                    <text textAnchor="middle" y={3} fontSize="9.5" fontFamily="monospace" fill="#bcd8ff" style={{ userSelect: "none" }}>
                      {rotuloTexto}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}

        {medicaoAtiva && medicaoCalc && pontosMedicao && (() => {
          const pts = pontosMedicao.map((h) => hexParaPixel(h, TAM));
          const pOrigem = pts[0];
          const pAtual = pts[pts.length - 1];
          // "Mesma célula" agora é sobre a régua INTEIRA: com dobras,
          // mesmo voltando ao ponto de partida há trajeto a mostrar.
          const mesmaCelula = medicaoCalc.metros === 0;
          const valida = !medicaoCalc.atravessaBloqueio;
          const cor = valida ? "#22d3aa" : "#ff5f74";
          const meio = { x: (pOrigem.x + pAtual.x) / 2, y: (pOrigem.y + pAtual.y) / 2 };
          const texto = textoDaMedida(medicaoCalc.metros, medicaoCalc.custo);
          const larguraTexto = Math.max(60, texto.length * 6.6 + 18);
          const segmentos = medicaoCalc.rota.segmentos;
          // O total fica na PONTA (junto do cursor), não no meio: com
          // vários trechos o "meio" geométrico da régua pode cair longe
          // de tudo, ou em cima de uma dobra. Na ponta ele acompanha o
          // olhar de quem está medindo.
          const alturaTotal = segmentos.length > 1 ? -34 : -15;
          return (
            <g className="rv-camada-medicao" pointerEvents="none">
              {/* Uma linha POR TRECHO — com a distância do trecho ao
                  lado, girada junto com ele. É o que permite ler "8 +
                  5 + 3" no mapa em vez de só o total no fim. */}
              {segmentos.map((s, i) => {
                const a = pts[i];
                const b = pts[i + 1];
                if (s.distancia === 0) return null;
                const corTrecho = s.invalido ? "#ff5f74" : cor;
                const mTrecho = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                // Nunca de cabeça pra baixo: acima de ±90° o texto
                // ficaria invertido — gira mais 180° pra manter sempre
                // legível da esquerda pra direita, ainda seguindo a
                // orientação da linha.
                let ang = Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI);
                if (ang > 90 || ang < -90) ang += 180;
                const rotulo = formatarMetros(s.distancia);
                const larg = Math.max(34, rotulo.length * 6.6 + 14);
                return (
                  <g key={i}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                      stroke={corTrecho} strokeWidth="2.5" strokeDasharray="7 5" opacity="0.9" />
                    {/* Com um trecho só, o rótulo por trecho seria a
                        repetição exata do total — mostra só o total. */}
                    {segmentos.length > 1 && (
                      <g transform={`translate(${mTrecho.x} ${mTrecho.y}) rotate(${ang})`}>
                        <g transform="translate(0 -13)">
                          <rect x={-larg / 2} y={-9} width={larg} height={17} rx={4} fill="#0b141c" opacity="0.92" />
                          <text textAnchor="middle" y={3} fontSize="9.5" fontFamily="monospace"
                            fill={s.invalido ? "#ff96a8" : "#bfe9f5"} style={{ userSelect: "none" }}>
                            {rotulo}
                          </text>
                        </g>
                      </g>
                    )}
                  </g>
                );
              })}
              {/* marcador de origem — preenchido */}
              <circle cx={pOrigem.x} cy={pOrigem.y} r={5} fill={cor} stroke="#0b141c" strokeWidth="1.5" />
              {/* Dobras fixadas com Q — losango, distinto por FORMA das
                  duas pontas (círculo cheio / anel), não só por cor. */}
              {pts.slice(1, -1).map((p, i) => (
                <rect key={`dobra-${i}`} x={p.x - 4.5} y={p.y - 4.5} width={9} height={9}
                  transform={`rotate(45 ${p.x} ${p.y})`}
                  fill="#0b141c" stroke={cor} strokeWidth="2.2" />
              ))}
              {/* marcador do cursor atual — anel, distinto por FORMA (não só cor) */}
              <circle cx={pAtual.x} cy={pAtual.y} r={7.5} fill="none" stroke={cor} strokeWidth="2.5" />
              {!mesmaCelula && (
                <g transform={`translate(${pAtual.x} ${pAtual.y + alturaTotal})`}>
                  <rect x={-larguraTexto / 2} y={-11} width={larguraTexto} height={20} rx={4} fill="#0b141c" opacity="0.94" />
                  <text textAnchor="middle" y={3} fontSize="10.5" fontFamily="monospace" fill={valida ? "#eafcff" : "#ff96a8"} style={{ userSelect: "none" }}>
                    {texto}
                  </text>
                </g>
              )}
              {/* Rota inválida: além da cor, um "×" no meio — não depender só de cor. */}
              {!valida && !mesmaCelula && (
                <g transform={`translate(${meio.x} ${meio.y})`} stroke="#ff5f74" strokeWidth="2.4" opacity="0.95">
                  <line x1={-6} y1={-6} x2={6} y2={6} /><line x1={6} y1={-6} x2={-6} y2={6} />
                </g>
              )}
              {/* Sugestão de cobertura — nunca rotada com a linha (mesmo
                  padrão do aviso de bloqueio no arrasto de token): fica
                  sempre legível da esquerda pra direita, acima do
                  marcador de destino. */}
              {coberturaSugerida && !mesmaCelula && (() => {
                const rotuloGrau = GRAU_COBERTURA[coberturaSugerida.grau].rotulo.toLowerCase();
                const pdTexto = coberturaSugerida.pd !== null && coberturaSugerida.pdMax !== null
                  ? `, ${coberturaSugerida.pd}/${coberturaSugerida.pdMax} PD` : "";
                const textoSugestao = `Possível ${rotuloGrau}: ${coberturaSugerida.nome}${pdTexto}`;
                const larguraSugestao = Math.max(90, textoSugestao.length * 6.2 + 18);
                return (
                  <g transform={`translate(${pAtual.x} ${pAtual.y - 34})`}>
                    <rect x={-larguraSugestao / 2} y={-11} width={larguraSugestao} height={20} rx={4} fill="#0b141c" opacity="0.94" />
                    <text textAnchor="middle" y={3} fontSize="10" fontFamily="monospace" fill="#ffc98a" style={{ userSelect: "none" }}>
                      {textoSugestao}
                    </text>
                  </g>
                );
              })()}
            </g>
          );
        })()}

        {/* ── ÁREAS DE EFEITO (interação) ──────────────────────────
            Último elemento do `<g>` = topo da ordem de hit-test do
            SVG. A captura de CRIAÇÃO (retângulo/contornos) só existe
            com a ferramenta Áreas ativa, mas as ALÇAS de edição
            (`areasAlcas`) são independentes disso — ver comentário
            na declaração de `alcaPointerDown` acima. */}
        {(areasInteracao || (areasAlcas && areasAlcas.length > 0)) && (
          <CapturaAreas
            ativa={areasInteracao?.ativa ?? false}
            limites={{ minX, minY, largura: maxX - minX, altura: maxY - minY }}
            tamanhoCelula={TAM}
            contornosSelecionaveis={areasInteracao?.contornosSelecionaveis ?? []}
            alcas={areasAlcas ?? []}
            onPointerDownMapa={areaPointerDown}
            onPointerMoveMapa={areaPointerMove}
            onPointerUpMapa={areaPointerUp}
            onPointerCancelMapa={areaPointerCancel}
            onSelecionarArea={areasInteracao?.onSelecionar ?? (() => {})}
            onCandidatoSelecao={areasInteracao?.onCandidatoSelecao ?? (() => {})}
            onAlcaPointerDown={alcaPointerDown}
            onAlcaPointerMove={alcaPointerMove}
            onAlcaPointerUp={alcaPointerUp}
            onAlcaPointerCancel={alcaPointerCancel}
            onAlcaMoverPara={onAreaAlcaMover ?? (() => {})}
          />
        )}
        {paredes && (
          <CamadaParedes {...paredes} zoom={zoom} tam={TAM} pontoMundo={pontoMundo} />
        )}
        {conferir && (
          <CamadaConferir {...conferir} zoom={zoom} tam={TAM} pontoMundo={pontoMundo}
            caixa={{ minX: minX / TAM, minY: minY / TAM, maxX: maxX / TAM, maxY: maxY / TAM }} />
        )}
        {/* Em Medir o clique na marca mede; com a camada travada, não apaga. */}
        {cVisivel("marcas") && (ferramenta === "marcar" ? previaMarca : ferramenta !== "medir" && !cBloqueada("marcas") && onClicarMarca) && (
          <PreviaMarcacao escolha={ferramenta === "marcar" ? previaMarca ?? null : null} marcas={marcas ?? []} svgRef={svgRef} celulaDoAlvo={celulaDoAlvo}
            pontoLivre={usaGrade ? undefined : pontoDoEvento}
            zoom={zoom} pan={pan} tam={TAM} />
        )}
        {/* Distância/custo do arraste, na ponta da trilha. Última camada do
            mapa: paredes, portas, tokens e sombra nunca passam por cima.
            Tamanho de tela fixo (o `scale` desfaz o zoom). */}
        {/* Token NA MÃO: a cópia que segue o ponteiro, por cima de tudo
            (é o que a pessoa está segurando). Preenchida e movida fora
            do React — ver `naMao`. */}
        {!usaGrade && <ArrastoLivre ref={arrastoLivreRef} tam={TAM} zoom={zoom} custo={arrasto && custoDoArrasto ? (m) => custoDoArrasto(arrasto.tokenId, m) : undefined} />}
        <g ref={maoRef} className="rv-mao" data-testid="vtt-token-na-mao" pointerEvents="none" aria-hidden="true" />
        {/* Arrasto de OUTRA pessoa: a distância na ponta, como no próprio. */}
        {arrastosAlheios?.map((a) => {
          const p = hexParaPixel(a.ponta, TAM);
          return (
            <g key={a.lider} className="rv-rotulo-arrasto" data-testid="vtt-rotulo-arrasto-alheio" pointerEvents="none"
              transform={`translate(${p.x} ${p.y - TAM}) scale(${1 / zoom})`}>
              <foreignObject x={-200} y={-38} width={400} height={40} overflow="visible">
                <div className="rv-mt rv-mt-naTela is-centro"><span className="rv-mt-medida">{formatarMetros(a.metros)}</span></div>
              </foreignObject>
            </g>
          );
        })}
        {arrasto && naMao && rotaPreview && usaGrade && (() => {
          const ponta = hexParaPixel(arrasto.rota[arrasto.rota.length - 1], TAM);
          const bloqueado = arrasto.celulasBloqueadas.length > 0;
          const distancia = `${rotaPreview.distanciaTotal} m`;
          if (planoDoArrasto && linhaDoArrasto && rotaPreview.distanciaTotal > 0) {
            const segura = arrasto.barrado ? "Parede no caminho" : !arrasto.destinoAlcancavel ? "Espaço ocupado" : bloqueado ? "Caminho bloqueado" : null;
            return <EtiquetaNoMapa pontos={linhaDoArrasto} metro={Math.sqrt(3) * TAM} zoom={zoom} metros={rotaPreview.distanciaTotal} custo={rotaPreview.custoTotal} plano={planoDoArrasto} obstaculo={segura} />;
          }
          const obstaculo = arrasto.barrado
            ? { parede: "Parede", grade: "Grade", porta: "Porta fechada" }[oQueSegura(posicaoVisual(arrasto), arrasto.destinoAtual, trechosParedes ?? []) ?? "parede"]
            : null;
          return (
            <g className="rv-rotulo-arrasto" data-testid="vtt-rotulo-arrasto" pointerEvents="none"
              transform={`translate(${ponta.x} ${ponta.y - TAM}) scale(${1 / zoom})`}>
              <foreignObject x={-200} y={-38} width={400} height={40} overflow="visible">
                <div className="rv-mt rv-mt-naTela is-centro">
                  <span className={`rv-mt-medida${arrasto.barrado || !arrasto.destinoAlcancavel ? " is-ocupado" : bloqueado ? " is-ambar" : ""}`}>
                    {arrasto.barrado
                      ? <>{distancia} · <b>{obstaculo}{podeAtravessarParede ? " · Alt passa" : obstaculo === "Porta fechada" ? "" : " no caminho"}</b></>
                      : !arrasto.destinoAlcancavel
                      ? <>{distancia} · <b>Espaço ocupado</b></>
                      : bloqueado
                        ? <>{distancia} · <b>Caminho bloqueado</b></>
                        : rotaPreview.custoTotal === rotaPreview.distanciaTotal
                          ? distancia
                          : `${distancia} · custa ${rotaPreview.custoTotal} m`}
                  </span>
                </div>
              </foreignObject>
            </g>
          );
        })()}
      </g></g>
    </svg>

    {aliados && aliados.lista.length > 0 && (
      <SetasAliados aliados={aliados.lista} svgRef={svgRef} zoom={zoom} pan={pan} tam={TAM} onIr={aliados.onIr} />
    )}

    {/* Hint de mapa — HTML, fora do SVG, de propósito (ver comentário
        acima de `hint`): tamanho de fonte fixo, nunca afetado por
        `zoom`. `position: fixed` com coordenadas de tela calculadas
        por `posicaoTooltip` (que já soma o deslocamento do cursor e
        inverte de lado perto da borda direita/inferior), por isso
        `transform: none` sobrepõe o `translate(14px,14px)` fixo que a
        folha de estilo aplica por padrão. */}
    {hint && (() => {
      const pos = posicaoTooltip(hint.x, hint.y);
      return (
        <div
          className="rv-tooltip-terreno"
          role="status"
          style={{ left: pos.left, top: pos.top, transform: "none" }}
        >
          <strong>{hint.titulo}</strong>
          {hint.classificacao && <span>{hint.classificacao}</span>}
          {hint.detalhes?.map((d, i) => <span key={i}>{d}</span>)}
          {hint.efeito && <span>{hint.efeito}</span>}
        </div>
      );
    })()}
    </>
  );
}

function estadoVisual(
  t: TokenApresentacao,
  fn: (t: TokenApresentacao) => EstadoVisualToken,
  selecionadoId: string | null,
  hoverId: string | null,
  alvoIds: string[],
): EstadoVisualToken {
  const base = fn(t);
  return {
    ...base,
    // `base.selecionado` vem de `estadoPorToken` (VttClient), que lê o
    // CONJUNTO inteiro (`selecionadosIds`) — é ele quem sabe de seleção
    // múltipla. `selecionadoId` é só o token em FOCO (o do HUD, o da
    // alça de rotação), sempre um só.
    //
    // Sobrescrever por `selecionadoId === t.id` — que era o que estava
    // aqui — jogava o conjunto fora a cada render: shift-clique e
    // seleção por caixa marcavam N tokens no estado e o mapa desenhava
    // contorno em UM. Na tela, seleção múltipla simplesmente não
    // existia. A união é o certo: quem está no conjunto está
    // selecionado, e o token em foco também (garante o contorno mesmo
    // para quem chama com um `estadoPorToken` que não conhece o
    // conjunto — o harness visual, por exemplo).
    selecionado: base.selecionado || selecionadoId === t.id,
    sobCursor: hoverId === t.id,
    alvo: alvoIds.includes(t.id),
  };
}

/**
 * Um token.
 *
 * Acessibilidade: nenhum estado depende SÓ de cor. Lado vem da FORMA do
 * anel (PJ = anel contínuo, PN = anel serrilhado, neutro = tracejado),
 * "já agiu" vem de dessaturação + barra diagonal, "turno atual" vem de
 * anel duplo animado + cunha, alvo vem de retículo. Cor reforça, nunca
 * carrega sozinha.
 */
function Token({
  token, giros,
  estado,
  opacoReduzido, semGrade, naTrama,
  ferramenta,
  onSelecionar,
  onHover,
  onAtivarCartao,
  onAlternarAlvo,
  onFecharCartao,
  onIniciarArrasto,
  onIniciarMedicao,
  movimentoVisual,
  onAnimacaoConcluida,
  elegívelParaAlcaRotacao, desvioDaAlca = 0,
  estadoAlcaRotacao,
  onIniciarAlcaRotacao,
  onMoverAlcaRotacao,
  onSoltarAlcaRotacao,
  onCancelarAlcaRotacao,
  onTeclaAlcaRotacao,
}: {
  token: TokenApresentacao;
  giros: GirosDoOlhar;
  estado: EstadoVisualToken;
  opacoReduzido?: boolean;
  naTrama?: boolean;
  /** Cena sem grade: o espaço ocupado é um círculo, não células. */
  semGrade?: boolean;
  ferramenta?: PropsMapaHex["ferramenta"];
  onSelecionar: (id: string, aditivo: boolean) => void;
  /**
   * `opcoes.imediato` pula a carência de fechamento do cartão. A
   * carência existe pra deixar o ponteiro viajar do token até o cartão
   * (o caminho entre os dois passa por fora dos dois); quando quem
   * pediu o fechamento é um CONTROLE que está debaixo do cartão, como
   * a alça de rotação, esperar 200ms é esperar o clique ser comido.
   */
  onHover: (id: string | null) => void;
  onAtivarCartao: (id: string, ancora: { x: number; y: number; width: number; height: number }) => void;
  onAlternarAlvo?: (tokenId: string) => void;
  onFecharCartao: () => void;
  /** Devolve SE o arrasto começou — o `pointerdown` precisa disso pra saber se pode adiar a decisão sobre a seleção (ver o handler). */
  onIniciarArrasto?: (clientX: number, clientY: number, pointerId?: number) => boolean;
  onIniciarMedicao?: (clientX: number, clientY: number) => void;
  movimentoVisual?: MovimentoVisualToken;
  onAnimacaoConcluida?: (tokenId: string, movementId: string, destino?: Hex) => void;
  /** Já considera ferramenta/posicionamento/animação/seleção-única/autorização — só falta a checagem de SIMETRIA, que este componente já sabe fazer da própria pegada. */
  elegívelParaAlcaRotacao?: boolean;
  /** Graus entre o olhar e a alça: outro token está na frente. */
  desvioDaAlca?: number;
  /** Não-nulo só enquanto ESTE token específico está sendo arrastado pela alça. */
  estadoAlcaRotacao?: { emGesto: boolean; orientacaoAtual: number; valida: boolean } | null;
  onIniciarAlcaRotacao?: (e: React.PointerEvent) => void;
  onMoverAlcaRotacao?: (e: React.PointerEvent) => void;
  onSoltarAlcaRotacao?: (e: React.PointerEvent) => void;
  onCancelarAlcaRotacao?: (e: React.PointerEvent) => void;
  /** ArrowRight/E, ArrowLeft/Q, Home, Escape — teclado real, não um segundo caminho paralelo: chama a MESMA `onRotacaoAlcaSolta` que o gesto de ponteiro usa. */
  onTeclaAlcaRotacao?: (e: React.KeyboardEvent) => void;
}) {
  const gRef = useRef<SVGGElement>(null);
  const inicioCliqueRef = useRef<{ x: number; y: number } | null>(null);
  useAnimacaoToken({
    gRef,
    movimento: movimentoVisual,
    tamanhoCelula: TAM,
    onConcluido: (movementId) => onAnimacaoConcluida?.(token.id, movementId, movimentoVisual?.destino),
  });

  // A ÂNCORA (`token.pos`) continua sendo o que `useAnimacaoToken`
  // anima via `translate` no `<g>` raiz — zero mudança nesse mecanismo.
  // A pegada e a origem mecânica são desenhadas em coordenadas LOCAIS
  // (relativas à âncora), então a animação move a entidade inteira
  // como um corpo rígido de graça, sem saber que existe uma pegada.
  // Âncora + deslocamento sub-célula: com a grade escondida o token
  // para ONDE foi solto, em vez de saltar pro centro do hex.
  // `hexParaPixel` já aceita coordenada fracionária (é o que
  // `origemMecanica` usa), então isto não é um caminho novo de desenho.
  const p = hexParaPixel({ q: token.pos.q + (token.offset?.q ?? 0), r: token.pos.r + (token.offset?.r ?? 0) }, TAM);
  const pegada = useMemo(
    () => pegadaEfetiva({ categoria: token.tamanho, orientacao: token.orientacao, pegadaPersonalizada: token.pegadaPersonalizada }),
    [token.tamanho, token.orientacao, token.pegadaPersonalizada],
  );
  const origemLocal = hexParaPixel(origemMecanica(pegada), TAM);
  const multicelular = pegada.length > 1;
  // Alça de rotação: qualquer token que já passou por TODAS as outras
  // condições (ferramenta/posicionamento/animação/seleção-única/
  // autorização, decididas por quem chama) mostra a alça — pegada
  // simétrica não é mais motivo pra escondê-la.
  const mostrarAlca = !!elegívelParaAlcaRotacao;
  const emGestoDeRotacao = !!estadoAlcaRotacao?.emGesto;
  // Enquanto a alça está sendo arrastada, TUDO que depende de
  // orientação (pegada desenhada, indicador de direção, a própria
  // alça) usa a CANDIDATA local — nunca a persistida — sem tocar
  // `token.orientacao` de verdade até o servidor confirmar.
  /* A PEGADA NÃO GIRA COM A ALÇA (0135): as células que o token ocupa
     são decisão de posicionamento, e mexer nelas por causa de um olhar
     empurrava criatura grande pra fora do corredor. O que gira é a
     DIREÇÃO — a seta, o halo e a própria alça. */
  const orientacaoExibida = emGestoDeRotacao ? estadoAlcaRotacao!.orientacaoAtual : movimentoVisual?.direcao ?? token.direcao;
  const pegadaExibida = pegada;
  // O giro é escrito direto no DOM; o React só põe o ângulo de quando o token aparece.
  const olharRef = useRef<SVGGElement>(null);
  const grausDoOlhar = grausDaDirecao(orientacaoExibida);
  const [grausIniciais] = useState(`rotate(${grausDoOlhar})`);
  const grausRef = useRef(grausDoOlhar);
  grausRef.current = grausDoOlhar;
  useLayoutEffect(() => giros.ligar(token.id, olharRef.current!, grausRef.current), [giros, token.id]);
  // Sem grade, a alça segue a mão ponto a ponto: ali não há o que suavizar.
  const olharNaMao = emGestoDeRotacao && !!semGrade;
  useLayoutEffect(() => giros.apontar(token.id, grausDoOlhar, olharNaMao), [giros, token.id, grausDoOlhar, olharNaMao]);
  /* Nunca vermelho: virar não pode ser recusado. */
  const corGestoRotacao = emGestoDeRotacao ? "#00d4ff" : null;
  const origemMecanicaExibida = useMemo(() => origemMecanica(pegadaExibida), [pegadaExibida]);
  const escala = TAMANHOS[token.tamanho].escala;
  const raio = TAM * 0.82 * escala;
  const cor = COR_VERTENTE[token.vertente];
  // Quem está para levar um golpe no mapa ainda aparece como antes dele.
  const { pv, pvMax, pvParte, pvMetade, incapaz, riscado, jaAgiu } = useAteOImpacto(token.id, { riscado: estado.riscado === true, jaAgiu: estado.jaAgiu, pv: token.pv, pvMax: token.pvMax, pvParte: token.pvParte ?? null, pvMetade: token.pvMetade === true, incapaz: token.condicoes.some((c) => c === "inconsciente" || c === "morrendo" || c === "delirando") });
  // PV é opcional (`null` = narrador nunca definiu pra este token).
  // Sem ele o `aria-label` não anuncia recurso nenhum, em vez de
  // fingir 0/0.
  const temPv = pv !== null && pvMax !== null && pvMax > 0;
  // Quem pode ver já vem filtrado do banco (`read_vtt_scene_tokens`):
  // quem controla (inclui o narrador), Vitalista (PV) e Terapeuta (PE), dos aliados.
  // De um PN que o narrador mostra, vem só o tamanho da barra.
  const pvVisivel = temPv
    ? Math.max(0, Math.min(1, pv! / pvMax!))
    : pvParte;
  const metadeVisivel = pvMetade && pvVisivel === null;
  const temPe = token.pe !== null && token.peMax !== null && token.peMax > 0;
  const peVisivel = temPe
    ? Math.max(0, Math.min(1, token.pe! / token.peMax!))
    : null;

  // Quem caiu não leva o check: ele diria só que o turno acabou.
  const jaAgiuMarca = jaAgiu && !estado.turnoAtual && !incapaz && !riscado;
  const classes = [
    "rv-token",
    `rv-token--${token.lado}`,
    estado.selecionado ? "is-sel" : "",
    estado.sobCursor ? "is-hover" : "",
    estado.turnoAtual ? "is-turno" : "",
    jaAgiuMarca ? "is-agiu" : "",
    estado.podeAgir ? "is-apto" : "",
    estado.alvo ? "is-alvo" : "",
    incapaz || riscado ? "is-incapaz" : "",
    riscado ? "is-riscado" : "",
    // Só chega aqui pro NARRADOR — a linha nem existe no payload de um
    // jogador quando oculta (RLS de `vtt_tokens_select`, migration
    // 0065), então `token.visivel === false` só é alcançável em
    // sessão de narrador. Nunca por cor sozinha: tracejado + rótulo.
    !token.visivel ? "is-oculto" : "",
  ].filter(Boolean).join(" ");

  return (
    <g
      ref={gRef}
      className={classes}
      data-token-id={token.id}
      // Enquanto uma animação está ativa pra este token, o `transform`
      // fica FORA do controle declarativo do React — `useAnimacaoToken`
      // escreve nele diretamente a cada frame. Passar `undefined` aqui
      // (em vez de recalcular `translate(p.x,p.y)`) é o que impede a
      // reconciliação de re-render (por hover, seleção, etc.) brigar
      // com essas escritas imperativas: o valor do prop não muda entre
      // esses renders, então o React nunca toca o atributo real. No
      // frame em que a animação termina, o hook já deixou o `<g>`
      // EXATAMENTE no destino antes de avisar quem chama — a troca de
      // volta pro modo declarativo (quando `movimentoVisual` some) cai
      // na mesma posição, sem salto.
      transform={movimentoVisual ? undefined : `translate(${p.x} ${p.y})`}
      opacity={opacoReduzido ? 0.35 : undefined}
      tabIndex={0}
      role="button"
      aria-label={`${token.nome}, ${token.lado === "pj" ? "aliado" : token.lado === "pn" ? "hostil" : "neutro"}${temPv ? `, PV ${token.pv} de ${token.pvMax}` : ""}${metadeVisivel ? ", metade dos PV ou menos" : ""}${peVisivel !== null ? `, PE ${token.pe} de ${token.peMax}` : ""}${peVisivel !== null ? `, PE ${token.pe} de ${token.peMax}` : ""}${token.condicoes.length ? `, condições: ${token.condicoes.map((c) => CONDICOES[c].rotulo).join(", ")}` : ""}${token.visibilidade?.length ? `, visibilidade: ${token.visibilidade.map((m) => NOME_VISIBILIDADE[m]).join(", ")}` : ""}${riscado ? ", fora de combate" : ""}${token.visivel ? "" : ", oculto"}${estado.alvo ? ", marcado como alvo" : ""}`}
      // Seleção + início de arraste no MESMO evento (pointerdown), não
      // em onClick — onClick dispararia DE NOVO no soltar do mesmo
      // gesto (mousedown+mouseup no mesmo alvo geram click), chamando
      // onSelecionar duas vezes por interação.
      //
      // Com Medir ativa, o pointerdown sobre um token NUNCA seleciona
      // nem inicia arraste — vira origem de medição (centro do hex do
      // token), como qualquer outra célula. Em qualquer outra
      // ferramenta o comportamento de sempre continua intocado.
      //
      // Com uma animação de movimento ativa, o token AINDA pode ser
      // selecionado (mantém o HUD/ficha associados a ele) mas nunca
      // inicia um NOVO arraste — evita duas rotas/animações
      // competindo pelo mesmo token ao mesmo tempo.
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        // ⌘/Ctrl + clique marca o alvo: não seleciona, não arrasta e,
        // sem `inicioCliqueRef`, o `click` que vem depois não abre o cartão.
        if ((e.metaKey || e.ctrlKey) && onAlternarAlvo) {
          inicioCliqueRef.current = null;
          onAlternarAlvo(token.id);
          return;
        }
        inicioCliqueRef.current = { x: e.clientX, y: e.clientY };
        if (ferramenta === "medir") { onIniciarMedicao?.(e.clientX, e.clientY); return; }
        // Pressionar um token QUE JÁ ESTÁ SELECIONADO, dentro de uma
        // seleção múltipla, NÃO colapsa a seleção aqui: colapsar seria
        // desfazer o grupo exatamente no gesto que existe pra movê-lo
        // (o `pointerdown` acontece antes de qualquer arrasto, então
        // não dá pra "ver depois" que era um arrasto). A decisão fica
        // pro fim do gesto: soltar SEM ter andado colapsa a seleção
        // neste token (ver `soltar()`), soltar depois de andar move o
        // grupo. Shift continua sendo alternância, sempre.
        // Exceção: o ENCAIXE curto de quem acabou de soltar pode ser
        // pego no ar — o token para onde está e volta pra mão.
        const comecouArrasto = (!movimentoVisual || !!movimentoVisual.de) && (onIniciarArrasto?.(e.clientX, e.clientY, e.pointerId) ?? false);
        if (estado.selecionado && !e.shiftKey && comecouArrasto) return;
        onSelecionar(token.id, e.shiftKey);
      }}
      onClick={(e) => {
        const inicio = inicioCliqueRef.current;
        inicioCliqueRef.current = null;
        if (ferramenta !== "interagir" || e.shiftKey || !inicio) return;
        if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 4) return;
        const alvo = e.currentTarget.querySelector("[data-token-disco]") ?? e.currentTarget;
        const r = alvo.getBoundingClientRect();
        onAtivarCartao(token.id, { x: r.x, y: r.y, width: r.width, height: r.height });
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onSelecionar(token.id, e.shiftKey);
        if (ferramenta !== "interagir" || e.shiftKey) return;
        const alvo = e.currentTarget.querySelector("[data-token-disco]") ?? e.currentTarget;
        const r = alvo.getBoundingClientRect();
        onAtivarCartao(token.id, { x: r.x, y: r.y, width: r.width, height: r.height });
      }}
      onMouseEnter={() => onHover(token.id)}
      onMouseLeave={() => onHover(null)}
    >
      {/* Pegada: realce discreto de TODA célula ocupada, em coordenadas
          LOCAIS (relativas à âncora — nunca `pointerEvents="none"`:
          clicar em qualquer célula da pegada precisa selecionar o
          MESMO token, não vazar pro terreno por baixo). Só desenhada
          pra pegadas multicelulares — pequeno/médio continuam só o
          marcador central, sem mudança visual nenhuma. */}
      {multicelular && (
        // Em gesto de rotação: mostra a pegada CANDIDATA (não a
        // persistida) em verde/vermelho — "a prévia deve atualizar a
        // pegada inteira do token", nunca só um indicador de direção
        // isolado. Fora de gesto, exatamente o visual de sempre. A
        // espessura NÃO reage mais à seleção — isso agora é o
        // contorno de perímetro logo abaixo, sem arestas internas.
        <g className="rv-token-pegada" data-em-gesto-rotacao={emGestoDeRotacao || undefined}>
          {semGrade && (() => {
            const o = hexParaPixel(origemMecanica(pegadaExibida), TAM), c = corGestoRotacao ?? cor;
            return <circle cx={o.x} cy={o.y} r={raioDaPegada(pegadaExibida) * Math.sqrt(3) * TAM} fill={`${c}${emGestoDeRotacao ? "33" : "1f"}`} stroke={c}
              strokeWidth={emGestoDeRotacao ? 2 : 1.2} strokeOpacity={emGestoDeRotacao ? 0.9 : 0.6} />;
          })()}
          {!semGrade && pegadaExibida.map((offset, i) => {
            const lp = hexParaPixel(offset, TAM);
            const corCelula = corGestoRotacao ?? cor;
            return (
              <g key={i} transform={`translate(${lp.x} ${lp.y})`}>
                <path d={hexPath(TAM - 1.5)} fill={`${corCelula}${emGestoDeRotacao ? "33" : "1f"}`} stroke={corCelula}
                  strokeWidth={emGestoDeRotacao ? 2 : 1.2} strokeOpacity={emGestoDeRotacao ? 0.9 : 0.6}
                  strokeDasharray={emGestoDeRotacao ? "5 3" : undefined} />
              </g>
            );
          })}
        </g>
      )}

      {/* Marcador central — na ORIGEM MECÂNICA (pode cair entre
          células, ex.: Grande), nunca arbitrariamente numa das células
          da pegada. Todo o conteúdo que já existia (sombra, aura,
          retrato, PV, condições…) continua aqui dentro, intocado. */}
      <g transform={`translate(${origemLocal.x} ${origemLocal.y})`}>
      <g className="rv-token-avatar">
      {/* Na mira, o retículo do alvo faz as vezes deste anel (e gira): um aro só. */}
      {estado.selecionado && !estado.alvo && <circle className="rv-token-anel-selecao" r={raio + 12} fill="none" stroke={token.lado === "pj" ? "#00d4ff" : token.lado === "pn" ? "#ff6b7d" : cor} strokeWidth="2" strokeDasharray="10 8" pointerEvents="none" />}
      {/* sombra de contato */}
      <ellipse cx={0} cy={raio * 0.72} rx={raio * 0.78} ry={raio * 0.26} fill="#04070b" opacity="0.6" />

      {/* aura de turno — anel duplo, só quem está agindo */}
      {estado.turnoAtual && (
        <>
          <circle r={raio + 7} className="rv-token-aura" fill="none" stroke={cor} strokeWidth="1.6" filter="url(#rv-brilho)" />
          <path d={`M0,${-raio - 12} l6,-9 l-12,0 Z`} fill={cor} className="rv-token-cunha" />
        </>
      )}

      {/* base — e a ÂNCORA de quem precisa apontar pro token na tela
          (o cartão de hover). É este disco, não o `<g>` inteiro: o
          grupo inclui rótulo de nome, ícones de condição, aura de
          turno e o selo "OCULTO", então a caixa dele é bem maior que o
          token e o centro dela não é o centro do token — ancorar ali
          deixava o cartão visivelmente torto. */}
      {/* Já agiu: o anel "descansa" — tracejado e neutro, sem a cor do
          lado. O token em si não apaga nem é riscado: apagado + riscado
          lia como morto (ver o selo de visto mais abaixo). */}
      <g className="rv-token-corpo">
      {token.estilo ? (
        <RetratoMoldurado token={token} raio={raio} cor={jaAgiuMarca ? COR_JA_AGIU : corDoEstilo(token.estilo.cor)} />
      ) : (<>
      <circle data-token-disco="" r={raio} fill="#0d141b" stroke={jaAgiuMarca ? COR_JA_AGIU : cor} strokeWidth={estado.selecionado ? 3 : 2}
        strokeDasharray={jaAgiuMarca ? "4 3" : token.lado === "neutro" ? "5 4" : undefined} />
      {/* PN: anel serrilhado por FORMA (não só cor) */}
      {token.lado === "pn" && (
        <circle r={raio - 3.5} fill="none" stroke={jaAgiuMarca ? COR_JA_AGIU : cor} strokeWidth="1.4" strokeDasharray="2 3" opacity="0.9" />
      )}

      {/* ── Retrato ───────────────────────────────────────────────────
          A imagem REAL quando existe; a silhueta procedural quando não.
          Até aqui o mapa desenhava só a silhueta — o retrato do token
          aparecia no HUD e em lugar nenhum no tabuleiro, que é onde ele
          serve para alguma coisa: distinguir cinco tokens de relance é
          o trabalho da cara, não da sigla.

          `token.retrato` já chega resolvido por `tokenApresentacaoDe`:
          arquivo próprio, endereço externo, ou o avatar HERDADO da
          ficha (0105). O mapa não conhece essa precedência e não
          deveria — para ele é uma URL ou nada. */}
      {/* O recorte encosta na borda: `raio - LARGURA_ANEL / 2` é a margem
          INTERNA do anel, não uma folga arbitrária. Com retrato, cada
          pixel que sobra de fundo é rosto que não coube — e o disco é
          pequeno na tela, então não há de onde tirar. A silhueta
          procedural usa o mesmo recorte e não perde nada com isso. */}
      <clipPath id={`clip-${token.id}`}><circle r={raio - (estado.selecionado ? 1.5 : 1)} /></clipPath>
      <g clipPath={`url(#clip-${token.id})`}>
        {token.retrato ? (
          <image
            href={token.retrato}
            x={-raio} y={-raio} width={raio * 2} height={raio * 2}
            // `slice`: o recorte é quadrado e o destino é círculo, então
            // preencher e cortar é o certo — `meet` deixaria faixa de
            // fundo aparecendo dentro do disco.
            preserveAspectRatio="xMidYMid slice"
            pointerEvents="none"
          />
        ) : (
          <>
            <rect x={-raio} y={-raio} width={raio * 2} height={raio * 2} fill={`${cor}1f`} />
            <circle cx={0} cy={-raio * 0.18} r={raio * 0.34} fill={cor} opacity="0.55" />
            <ellipse cx={0} cy={raio * 0.62} rx={raio * 0.58} ry={raio * 0.46} fill={cor} opacity="0.42" />
          </>
        )}
      </g>
      {/* A sigla é o retrato de quem não tem retrato. Com imagem ela sai
          de cena inteira — nem carimbo no meio da cara, nem faixa no
          rodapé comendo um terço do disco. Quem precisa do nome tem o
          rótulo do token, o HUD ao selecionar e o hover; o disco é
          pequeno demais para carregar as duas coisas. */}
      {!token.retrato && (
        <text className="rv-token-sigla" y={raio * 0.16} textAnchor="middle" style={{ fontSize: raio * 0.62 }}>
          {token.sigla}
        </text>
      )}
      </>)}
      <MarcaDoGolpe raio={raio} moldura={token.estilo?.moldura ?? null} />
      </g>
      {/* Mouse em cima: um aro fino colado na borda, por fora (a moldura passa do disco). */}
      <circle className="rv-token-aro-hover" r={token.estilo ? raio * 1.2 : raio + 2} fill="none" stroke="#00d4ff" strokeWidth={2} pointerEvents="none" aria-hidden="true" />

      {/* ── Orientação, setor traseiro e alça de rotação — DELIBERADAMENTE
          antes dos rótulos/indicadores abaixo (PV, condições, cadeado,
          OCULTO): rótulo sempre acima do que descreve (seção 6) — um
          token virado pro sul não pode ter a cunha ou a alça cobrindo
          a fileira de condições. */}
      {(() => {
        /* A DIREÇÃO GIRA AO REDOR DO DISCO, não do contorno da pegada.
           Isto antes se ancorava numa QUINA REAL da pegada
           (`ancoraFrontalDaPegada`), e fazia sentido enquanto girar
           significava girar a FORMA: a farpa marcava a aresta que tinha
           acabado de mudar de lugar. Agora que a direção é só o olhar
           (0135), as junções atrapalham de duas formas:

           · elas não seguem a grade das 6 direções, então duas direções
             canônicas diferentes caíam na MESMA junção — arrastar a
             alça parecia não alcançar todas as seis;
           · numa pegada grande a junção fica longe do corpo, e a alça
             ia parar num canto do contorno enquanto o halo continuava
             desenhado em volta do disco. Os dois diziam direções
             diferentes ao mesmo tempo.

           Com o ângulo do olhar, farpa, halo e alça saem do mesmo
           ponto: as 6 direções vizinhas com grade, qualquer uma sem. */
        // Aqui tudo aponta para a direita: quem vira é o grupo inteiro
        // (`girosDoOlhar`), para os três girarem juntos e sem saltar.
        // Ponto médio da aresta frontal, convertido pro referencial
        // LOCAL deste `<g>` (que já está transladado pra `origemLocal`
        // — ver o `<g transform=...>` logo acima na árvore).
        const meioLocal = { x: raio + 5, y: 0 };
        const alcaLocal = { x: raio + 22, y: 0 };
        // Indicador: pequena farpa saindo da própria aresta, apontando
        // pela normal — nunca mais o "raio do corpo + 5px" solto.
        const pontaX = meioLocal.x + 5;

        // Halo frontal — faixa curva translúcida ao redor da borda do
        // token, centralizada na MESMA direção da aresta frontal
        // (~120° de abertura). Puramente VISUAL — a forma circular não
        // representa uma área mecânica precisa; a região oposta ao
        // halo é implicitamente "as costas", sem marca nenhuma
        // desenhada ali. Visível só em hover/seleção de QUALQUER
        // usuário (ajuda a interpretar a orientação, não é uma trava)
        // — nunca aplica vantagem sozinho, nunca dispara requisição.
        const mostrarHalo = estado.selecionado || estado.sobCursor;
        const raioHalo = raio + 5;
        const circunferenciaHalo = 2 * Math.PI * raioHalo;
        const arcoHalo = circunferenciaHalo / 3; // 120°
        const dashHalo = `${arcoHalo} ${circunferenciaHalo - arcoHalo}`;
        // `stroke-dasharray` num círculo começa no ângulo 0 (leste) e
        // segue no sentido horário — pra centralizar os 120° no olhar,
        // o giro precisa começar 60° antes dele.
        const anguloHaloGraus = -60;

        const corAlca = corGestoRotacao ?? "#00d4ff";
        // Com o mouse em cima, arco e farpa acendem no ciano do aro. Na mira, a cor é a do token.
        const corFrente = corGestoRotacao ?? (estado.sobCursor && !estado.naMira ? "#00d4ff" : cor);

        return (
          <g ref={olharRef} className="rv-token-olhar" transform={grausIniciais}>
            {mostrarHalo && (
              <g className="rv-token-halo-frontal" pointerEvents="none">
                {/* Contorno escuro por trás — garante contraste em terreno claro, escuro, colorido ou hachurado por baixo. */}
                <circle
                  r={raioHalo} fill="none" stroke="#0b141c" strokeWidth={7}
                  strokeDasharray={dashHalo} strokeLinecap="round"
                  transform={`rotate(${anguloHaloGraus})`}
                />
                <circle
                  r={raioHalo} fill="none" stroke={corFrente}
                  strokeWidth={estado.sobCursor ? 4.5 : 4}
                  opacity={estado.sobCursor ? 0.68 : 0.55}
                  strokeDasharray={dashHalo} strokeLinecap="round"
                  transform={`rotate(${anguloHaloGraus})`}
                />
              </g>
            )}

            {/* orientação — farpa curta na aresta frontal da pegada
                (orientação 0 = leste, rotacionada como a própria
                pegada). TODO token tem — mesmo pegada simétrica
                (Pequeno/Médio/Enorme) só muda pra qual direção está
                "olhando", nunca a forma ocupada. */}
            <path
              className="rv-token-orientacao"
              pointerEvents="none"
              d={`M${pontaX} 0 L${meioLocal.x} 3.5 L${meioLocal.x} -3.5 Z`}
              fill={corFrente} stroke="#0b141c" strokeWidth="1"
            />

            {/* ── Alça de rotação — todo token ÚNICO selecionado,
                autorizado, ferramenta "Interagir", sem posicionamento de
                token novo nem animação em andamento (tudo decidido por
                quem chama) — pegada simétrica também gira. Um pequeno
                círculo um pouco ALÉM da mesma aresta frontal, ligado
                por um conector curto que começa NA aresta (nunca no
                centro do token — em multicelulares grandes isso
                cruzaria a própria pegada) — mesma direção canônica do
                indicador acima, só mais afastado, pra nunca competir
                visualmente com ele nem com o clique de seleção/arrasto
                do próprio token. Alvo de toque maior que o círculo
                visível (`rv-token-alca-rotacao-toque`, raio maior,
                transparente) — mouse, caneta, touch E teclado (foco +
                setas/E/Q/Home) usam o MESMO elemento. */}
            {mostrarAlca && onIniciarAlcaRotacao && (
              <g
                className="rv-token-alca-rotacao"
                transform={desvioDaAlca ? `rotate(${desvioDaAlca})` : undefined}
                data-valida={emGestoDeRotacao ? estadoAlcaRotacao!.valida : undefined}
                /* O CARTÃO DE HOVER SAI DA FRENTE DA ALÇA.
                   
                   A alça fica DENTRO do `<g>` do token, então pousar
                   nela conta como pousar no token e abre o cartão. E o
                   cartão é ancorado acima do disco — que é exatamente
                   onde a alça está quando o token olha pra cima. Ele
                   abria em cima dela e comia o `pointerdown`: girar
                   com o mouse ficava impossível, e como o cartão tem
                   os botões de PV/PE/Mana, a pressão podia cair num
                   deles e MUDAR um recurso no lugar de girar.
                   
                   A regra já estava escrita em `VttClient` ("um gesto
                   de mapa tira o cartão da frente na hora: ele é ajuda
                   passiva, nunca obstáculo"); faltava a alça ser
                   tratada como o controle que é. Sair dela devolve o
                   cartão, reancorado no disco — quem só passou por
                   cima a caminho do token não perde nada. */
                onMouseEnter={() => onHover(null)}
                onMouseLeave={() => onHover(token.id)}
              >
                <line x1={meioLocal.x} y1={meioLocal.y} x2={alcaLocal.x} y2={alcaLocal.y}
                  stroke={corAlca} strokeWidth="1.5" strokeDasharray="2 2" opacity="0.85" pointerEvents="none" />
                <circle cx={alcaLocal.x} cy={alcaLocal.y} r={4.5} fill={corAlca} stroke="#0b141c" strokeWidth="1.2" pointerEvents="none" />
                {/* Alvo de toque — bem maior que o círculo visível, cobre o próprio círculo. */}
                <circle
                  className="rv-token-alca-rotacao-toque"
                  cx={alcaLocal.x} cy={alcaLocal.y} r={13}
                  fill="transparent"
                  role="slider"
                  tabIndex={0}
                  aria-label={`Rotacionar ${token.nome}`}
                  aria-valuemin={0} aria-valuemax={semGrade ? 359 : 5} aria-valuenow={semGrade ? Math.round(orientacaoExibida * 60) % 360 : orientacaoExibida}
                  aria-valuetext={semGrade ? `${Math.round(orientacaoExibida * 60) % 360} graus` : `Orientação ${Math.round(orientacaoExibida) % 6 + 1} de 6`}
                  style={{ cursor: emGestoDeRotacao ? "grabbing" : "grab" }}
                  onMouseDown={semFocoNoClique}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    onFecharCartao();
                    onIniciarAlcaRotacao(e);
                  }}
                  onPointerMove={onMoverAlcaRotacao}
                  onPointerUp={onSoltarAlcaRotacao}
                  onPointerCancel={onCancelarAlcaRotacao}
                  onLostPointerCapture={onCancelarAlcaRotacao}
                  onKeyDown={onTeclaAlcaRotacao}
                />
              </g>
            )}
          </g>
        );
      })()}

      {/* Barra visual do retrato da referência. O recurso privado só é
          mostrado para quem controla o token. */}
      {pvVisivel !== null && (
        <g className="rv-token-pv" pointerEvents="none">
          <rect x={-raio + 5} y={raio + 4} width={raio * 2 - 10} height={4} fill="rgba(6,18,28,.9)" />
          <rect x={-raio + 5} y={raio + 4} width={(raio * 2 - 10) * pvVisivel} height={4} fill="#e0455e" />
        </g>
      )}
      {metadeVisivel && <SeloMetadeDosPv y={raio + 8} />}
      {peVisivel !== null && (
        <g className="rv-token-pe" pointerEvents="none">
          <rect x={-raio + 5} y={raio + (pvVisivel !== null ? 10 : 4)} width={raio * 2 - 10} height={4} fill="rgba(6,18,28,.9)" />
          <rect x={-raio + 5} y={raio + (pvVisivel !== null ? 10 : 4)} width={(raio * 2 - 10) * peVisivel} height={4} fill="#8878d6" />
        </g>
      )}
      <text className="rv-token-nome" x={0} y={raio + (metadeVisivel ? 30 : pvVisivel !== null && peVisivel !== null ? 26 : 20)} textAnchor="middle" pointerEvents="none">{token.nome}</text>

      {/* já agiu: selo de visto neutro no canto — "cumpriu a vez", não
          "saiu de combate". Mesma cor apagada do anel. */}
      {jaAgiuMarca && (
        <g className="rv-token-ja-agiu" transform={`translate(${raio * 0.72} ${-raio * 0.72})`} aria-hidden="true">
          <circle r={7.5} fill="#0b1a22" stroke={COR_JA_AGIU} strokeWidth="1.2" />
          <path d="M-3.2 0.2 L-1 2.4 L3.3 -2" fill="none" stroke="#9fb2c9" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {/* Fora de combate: o X corta o token e passa da borda. O contorno
          escuro separa o vermelho de qualquer retrato. */}
      {riscado && (
        <g className="rv-token-riscado" transform={`scale(${raio / 100})`} fill="none" pointerEvents="none" aria-hidden="true">
          {["M-86 -86L86 86", "M86 -86L-86 86"].map((d) => (
            <g key={d}>
              <path d={d} pathLength={1} stroke="#0a141b" strokeWidth={35} />
              <path d={d} pathLength={1} stroke="#ff4b5f" strokeWidth={19} />
            </g>
          ))}
        </g>
      )}

      {/* fragmentado: meia-lua âmbar (PA guardado) */}
      {estado.fragmentado && (
        <path d={`M${raio * 0.55},${-raio * 0.55} a${raio * 0.4},${raio * 0.4} 0 1,1 -0.1,0`} fill="none" stroke="#f5a200" strokeWidth="2.4" strokeDasharray="3 2" />
      )}

      {/* oculto: SÓ o narrador chega aqui (ver `classes` acima) — anel
          tracejado próprio + rótulo textual, nunca só opacidade/cor
          (que já é usada por "já agiu"). */}
      {!token.visivel && (
        <g className="rv-token-oculto">
          <circle r={raio + 2} fill="none" stroke="#8fa3b0" strokeWidth="1.4" strokeDasharray="1 4" opacity="0.85" />
          <g transform={`translate(0 ${-raio - 20})`}>
            <rect x={-22} y={-8} width={44} height={14} rx={3} fill="#0b141c" opacity="0.9" />
            <text textAnchor="middle" y={2.5} fontSize="8.5" fontFamily="monospace" letterSpacing="0.08em" fill="#8fa3b0">OCULTO</text>
          </g>
        </g>
      )}

      {/* travado: glifo de cadeado — nunca só uma borda diferente */}
      {token.bloqueado && (
        <g className="rv-token-travado" transform={`translate(${raio * 0.66} ${raio * 0.66})`}>
          <circle r={7} fill="#0d141b" stroke="#f5a200" strokeWidth="1" />
          <text textAnchor="middle" y={2.6} fontSize="8" fill="#f5a200">🔒</text>
        </g>
      )}

      {/* apto a agir: pontilhado externo pulsante */}
      {estado.podeAgir && !estado.turnoAtual && (
        <circle r={raio + 4} fill="none" stroke={cor} strokeWidth="1.2" strokeDasharray="2 5" opacity="0.75" className="rv-token-apto" />
      )}

      {/* alvo: retículo */}
      {estado.alvo && (
        <g className="rv-token-alvo" stroke="#ff5f74" strokeWidth="1.8" fill="none">
          {ARCOS_ALVO.map(([inicio, fim]) => (
            <path
              key={inicio}
              d={arcoCircularSvg(raio + 10, inicio, fim)}
              pathLength={100}
              strokeDasharray="24 14 24 14 24 0"
            />
          ))}
          <line x1={-raio - 15} y1={0} x2={-raio - 5} y2={0} /><line x1={raio + 5} y1={0} x2={raio + 15} y2={0} />
          <line x1={0} y1={-raio - 15} x2={0} y2={-raio - 5} /><line x1={0} y1={raio + 5} x2={0} y2={raio + 15} />
        </g>
      )}

      {/* Origem de Aura escolhida — anel próprio, DELIBERADAMENTE fora
          do raio do halo frontal (r+5), do apto (r+4) e do alvo
          (r+10): nunca compete visualmente com nenhum deles. Cor ciano
          (`--cy`) reaproveitada da própria ferramenta Áreas — mesma
          identidade do realce de candidato ao snap e do marcador de
          token capturado na guia de arrasto — nunca vermelho (que já
          significa "alvo") nem a cor própria do token (que já
          significa "orientação"/"seleção"). Contorno escuro por baixo
          garante contraste em terreno claro OU escuro. `pointerEvents:
          none` inteiro — nunca intercepta o clique que a camada de
          captura de Áreas já trata. */}
      {estado.origemDeAura && (
        <g className="rv-token-origem-aura" pointerEvents="none">
          <circle r={raio + 13} fill="none" stroke="#0b141c" strokeWidth={4.5} strokeDasharray="6 5" opacity={0.85} />
          <circle r={raio + 13} fill="none" stroke="#00d4ff" strokeWidth={2.2} strokeDasharray="6 5" />
        </g>
      )}


      {/* O mapa mostra só o resumo. A lista detalhada vive no cartão
          HTML de hover do token, fora do SVG, e portanto não encolhe
          nem cresce com o zoom do mapa. */}
      {token.condicoes.length > 0 && (
        <g
          className="rv-token-condicao-resumo"
          transform={`translate(${raio * 0.72} ${raio * 0.72})`}
          aria-label={`${token.condicoes.length} ${token.condicoes.length === 1 ? "condição" : "condições"}: ${token.condicoes.map((c) => CONDICOES[c].rotulo).join(", ")}`}
        >
          <circle className="rv-token-condicao-badge" r={4.5} />
        </g>
      )}
      {!!token.visibilidade?.length && <SeloVisibilidade marcas={token.visibilidade} raio={raio} />}
      {naTrama && <SeloDaRede raio={raio} />}

      </g>
      </g>
    </g>
  );
}
