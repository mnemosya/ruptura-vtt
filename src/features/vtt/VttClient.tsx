"use client";

/**
 * Mesa de Ruptura.
 *
 * O MAPA ocupa a tela inteira e todo o resto FLUTUA por cima dele:
 * cena no canto, ferramentas, painel à direita e, em combate, os turnos
 * nas laterais com a barra de quem age no rodapé (`./combate`).
 */

import { esperaDeDica } from "@/components/ui/dicaQuente";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MousePointer2, Ruler, PaintBucket, MapPin, MapPinPlus, Images, Menu, Hexagon, Swords, Undo2, Redo2, Loader2, UserPlus, Box, Radio, Focus, ClipboardPaste, DoorOpen, Move, Pencil, Copy, CopyPlus, RotateCcw, Eye, EyeOff, Lock, Unlock, Trash2, Dices, ImageUp, ChevronDown, Type, Palette, ScanEye } from "lucide-react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { CamadaModal } from "@/components/ui/CamadaModal";
import { MapaHex, TAM, type EstadoVisualToken, type CenaMapa } from "./mapa/MapaHex";
import { useTargets } from "./realtime/useTargets";
import { lerDaMesa } from "./leituras/lerDaMesa";
import { ChartPie, ChevronRight, HeartPulse, CloudRainWind, DoorClosed, FilePlus, Flashlight, Footprints, Lightbulb, LockKeyhole, MoonStar } from "lucide-react";
import { AcoesRapidasToken } from "./shell/AcoesRapidasToken";
import { type CategoriaAcaoToken, type PedidoDaFicha, valeSemTurno } from "./dominio/targets";
import { type AlcaArea, type AreaDesenhavel, type EstadoVisualArea, type GuiaGesto } from "./mapa/CamadaAreas";
import { type Hex, type TamanhoCriatura, hexDistancia, hexKey, hexNoRaio, hexIguais, hexParaPixel, centroDaGrade, panParaCentralizar } from "@/lib/vtt/hex";
import { type ObjetoCena } from "./dados/cenaDemo";
import { buscarCatalogos } from "./painel/janelas/ConsoleNoVtt";
import type { ObjetoDaCena } from "./combate/cobertura";
import { etiquetasDe } from "./combate/etiquetas";
import { cenaSemCombate } from "./combate/fora";
import { useEfeitosFora } from "./combate/useEfeitosFora";
import { trilhaDeJson } from "./combate/serializacao";
import { JanelaDoCombate } from "./combate/JanelaDoCombate";
import { criarFilaDoCombate } from "./combate/fila";
import type { CanalDaTroca } from "./combate/useTroca";
import type { RecadoDoDado } from "./combate/recadoDoDado";
import { FaixaDoDado, useEscolhaDoDado } from "./combate/useEscolhaDoDado";
import { planejarCaminho } from "./combate/caminho";
import { type AlvoDoMenu, MesaDeCombate } from "./combate/MesaDeCombate";
import { CartaoDeRecursos, useRecursosDoToken } from "./combate/CartaoDeRecursos";
import { DanoNaTela } from "./combate/DanoNaTela";
import { RetratoDaFicha } from "./combate/pecas";
import { condicaoAction, condicaoSemCombateAction } from "./acoes/corpoActions";
import { CartaoDoToken, type Chave as ChaveDoToken, type EdicaoDoToken, temCartao } from "./token/CartaoDoToken";
import { DicaDoLugar, ListaDeTokens, NomeNoMapa } from "./token/CriarToken";
import { ESTADO_LIMPO, espelhar, espelhoDoToken, estaRiscado } from "./combate/estado";
import type { CondicaoSlug } from "./dados/cenaDemo";
import { type CopiaDeToken, comSentidosDaCopia, copiaDoToken, passoDaColagem } from "./dominio/copiaDeToken";
import { nomeLivre } from "./dominio/serieDeTokens";
import { juntarAvisos } from "./dominio/avisosJuntos";
import { encaixarRelidos } from "./dominio/tokensRelidos";
import type { PintorDoCombate } from "./combate/animacao/pintorDoCombate";
import { type NoMapa, raioDoDesenho } from "./combate/animacao/roteiro";
import { contraOImpulso, manadaEm } from "./combate/mente";
import { type EstadoTrilha, type FormaDeMover, custoDeMover, ehDeEfeito, encerrouTurno, paDaProximaAcao, valeSemCombate } from "./combate/modelo";
import { CAMPO_CONGELADO, FUMACA } from "./combate/arsenalNoMapa";
import { type Lugar, dentroDoLugar, ehBarreira, emQuem, linhasDaBarreira } from "./combate/efeitos";
import type { AreaNaMesa } from "./mapa/nevoa/useNevoaDaCena";
import { BARREIRA } from "./combate/magias";
import type { ParedeCena } from "./dominio/paredes";
import { useCombate } from "./combate/useCombate";
import {
  type Comando, type EstadoHistorico, type FerramentaId,
  ATALHO_FERRAMENTA, HISTORICO_VAZIO, ROTULO_FERRAMENTA,
  decidirTrocaFerramenta, elementoEhEditavel, ferramentasParaPapel, interpretarAtalho, prepararRedo, prepararUndo, registrarComando,
} from "./ferramentas/controlador";
import { useAjustesDaMesa, useRecarregarSeONarradorMudar } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { useMesaPausada } from "@/features/campanhas/sessao/useMesaPausada";
import { AvisoDePausa } from "./shell/AvisoDePausa";
import { Aviso } from "@/components/ui/Aviso";
import { AvisosNoTopo } from "@/components/ui/AvisosNoTopo";
import { type MapaTerreno, type TipoTerreno, dentroDoMapa, pegadaBloqueada, expandirRota, montarRota, terrenoComCriaturas } from "./dominio/movimento";
import { rotaDaPosicaoAtual } from "./dominio/pathfindingHex";
import { criarFilaDoToken } from "./dominio/filaDoToken";
import { useLugarDaLuz } from "./mapa/useLugarDaLuz";
import { usePosicoesEmMovimento } from "./mapa/usePosicoesEmMovimento";
import { type ObjetoTatico, montarMapaTatico } from "./dominio/mapaTatico";
import { PRESETS_OBJETO, valoresIniciaisDoPreset } from "./dominio/presetsObjeto";
import { type PresetObjeto, type AcaoAbertura, type GrauCoberturaObjeto, type CategoriaObjeto, type ObjetoVtt, type TokenVtt } from "@/lib/vtt/sceneStorage";
import {
  type MovimentoVisualToken,
  DURACAO_ENCAIXE, DURACAO_FALLBACK_SEM_BROADCAST, DURACAO_RECONCILIACAO, DISTANCIA_MAXIMA_FALLBACK_RETO,
  calcularDuracao, pesosDaRota,
} from "./dominio/animacaoToken";
import {
  type ProtecaoMovimentoVisual,
  criarProtecaoMovimento, reconciliarPosicaoOnToken, limparProtecaoToken, limparTodasAsProtecoes, mesmoOffset,
  decidirNovoMovimento, proximaExpiracao, removerProtecoesExpiradas,
} from "./dominio/reconciliacaoPosicao";
import {
  garantirCenaSemente, lerCenaAtiva, lerTokensDaCenaAction, lerCenaAction, lerCenaApresentadaAction,
  lerMinhaCenaAction,
  moverTokenAction, moverTokensAction,
  pintarTerrenoAction, criarMarcaAction, apagarMarcaAction, rotacionarTokenAction, apontarTokenAction,
  criarMedicaoAction, apagarMedicaoAction, limparMedicoesAction,
  criarTokenAction, editarTokenAction,
  colarTokensAction, removerTokenAction, definirFlagsTokenAction, definirVisibilidadeTokensAction, criarFichaDoTokenAction, enviarPingAction, listarPersonagensAction,
  criarAreaAction, atualizarAreaAction, removerAreaAction, lerObjetosCenaAction,
  encerrarTrilhaAction, lerTrilhaAction,
  interagirAberturaAction, criarObjetoAction, removerObjetoAction, atualizarObjetoAction, moverObjetoAction, danificarObjetoAction,
  type AtualizarObjetoParams, definirCamadasCenaAction, salvarConfigCenaAction } from "./acoes/sceneActions";
import { refreshAccessToken } from "@/lib/auth/actions";
import { distanciaEntrePegadas, pegadaEfetiva, projetarPegada, pegadasSobrepoem, origemMecanica } from "./dominio/pegada";
import {
  type Corpo, ancorar, arredondar, celulaDe, corpoDoToken, corpoNaArea, corposSobrepostos, distanciaEntreCorpos, pesosDoTrajeto, rotaLogica, usaGradeNasCamadas,
} from "./dominio/semGrade";
import {
  type ParametrosArea, type RegiaoArea, type TipoArea,
  HEX_COR_AREA, ancoraDaRegiao, origemDeAura, regiaoDaArea, resolverArea, validarParametros,
} from "./dominio/areaEfeito";
import { direcaoDoCaminho, direcaoDoVetor, normalizarDirecao } from "./dominio/direcao";
import { type PontoAxial, axialParaMundo, mundoParaAxial } from "./dominio/escalaMapa";
import { CORES_ANOTACAO, corAnotacaoValida, hexDaAnotacao, limitarTraco, type AnotacaoCena, type CorAnotacao, type CorPredefinida } from "./dominio/anotacoes";
import { useAnotacoesDaCena } from "./shell/useAnotacoesDaCena";
import { PinosDeHandout, usePinosDeHandout } from "./handouts/PinosDeHandout";
import { ColocarHandout } from "./handouts/ColocarHandout";
import { HandoutsNaMesa } from "./handouts/HandoutsNaMesa";
import { EVENTO_POR_NO_MAPA, MIME_HANDOUT, selecionarPino } from "./handouts/mime";
import { porPino } from "@/lib/campaign/handoutMesaActions";
import { useMarcadoresDaCampanha } from "./shell/useMarcadoresDaCampanha";
import { FaixaMarcadores } from "./shell/FaixaMarcadores";
import { PainelMarcadores } from "./shell/PainelMarcadores";
import { JanelaFerramenta } from "./shell/JanelaFerramenta";
import { TempoDaCampanha } from "./shell/TempoDaCampanha";
import { FerramentaAmbiente, type PainelDoAmbiente } from "./shell/ambiente/FerramentaAmbiente";
import { useClimaDaCena } from "./shell/ambiente/useClimaDaCena";
import { FerramentaLuz } from "./shell/luz/FerramentaLuz";
import { useLuzDaCena } from "./shell/luz/useLuzDaCena";
import { useLanternas } from "./shell/luz/useLanternas";
import { usarInterruptorAction, usarLanternaAction } from "./acoes/luzActions";
import type { Lanterna } from "@/lib/character/lanternas";
import { idDeFoco, levaLuz, interruptoresDaLuz, levarDosJogadores, pontoDaSala, usarInterruptor, luzDeixaVer, METRO, porFoco, semToken, type LuzDaCena } from "./dominio/luz";
import { ATMOSFERA_PADRAO, atmosferaDeJson, rodadasQueFaltam, type Atmosfera, type ClimaDaCena, type TipoEfeito } from "./dominio/atmosfera";
import { alcancaNaNevoa } from "./dominio/nevoa";
import { bordaDoObjeto } from "./dominio/objetosOpacos";
import { quantoSeVeDeCada, tetoDaNevoa, useNevoaDaCena, useNevoaNoMapa } from "./mapa/nevoa/useNevoaDaCena";
import { contorno as contornoDaNevoa } from "./mapa/nevoa/CamadaNevoa";
import { BarraDoEfeito } from "./shell/areas/BarraDoEfeito";
import { EtiquetasDosEfeitos, type EtiquetaDeEfeito } from "./shell/areas/EtiquetasDosEfeitos";
import { CENA_INTEIRA, pararPrazos, pegadaDoBruto, useAreasNoAr, useEfeitosDasAreas } from "./shell/areas/useEfeitosDasAreas";
import { andarMedida, medidaDaArea } from "./ferramentas/medidaDaArea";
import { type ImagemBiblioteca, type ImagemCena, alturaEfetivaM, caixaDaGrade, gradeParaMapa } from "@/lib/vtt/imagemCena";
import type { AbaId } from "./painel/tipos";
import { camposDeParametros, corValida, parametrosDaAreaPersistida } from "./dominio/areaPersistida";
import {
  type ConfigAreas, type EstadoAreas,
  AREAS_OCIOSA, CONFIG_AREAS_PADRAO, adicionarPonto, alterarParametros, cancelar as cancelarAreas, emAndamento,
  comecarEdicao, comecarPersistencia, concluirPersistencia, concluirPontos, emAndamento as areaEmAndamento,
  falharPersistencia, gestoDoTipo, mover as moverAreas, ocupada as areaOcupada, paramsDaFase,
  podeConcluirPontos, pressionar as pressionarAreas, removerUltimoPonto, reguaDosParametros, soltar as soltarAreas,
  alcasDeParametros, aplicarAlca, comecarEscolhaDeTokenDaAura, escolherTokenDaAura, escapeNaAura, gestoVisivel,
  tokenOrigemDaAura,
} from "./ferramentas/areasEstado";
import { PainelAreas } from "./shell/PainelAreas";
import { BarraAnotar, BarraMedir, BarraMarcar } from "./shell/BarrasContextuais";
import { ICONE_VISIBILIDADE, IconeVisibilidade } from "./shell/VisibilidadeToken";
import { MARCAS_VISIBILIDADE, NOME_VISIBILIDADE, comMarca, type MarcaVisibilidade, type VisibilidadeNoMapa } from "@/lib/vtt/visibilidade";
import { useOrdemCamadas } from "./ferramentas/camadasPreferencias";
import { categoriaDoPd, PainelObjetos, type AjustePdObjeto } from "./shell/PainelObjetos";
import { MenuAncorado } from "./painel/ui/MenuAncorado";
import { GavetaMontar, categoriaDaPeca, primeiraPeca, type CategoriaMontar, type PecaMontar } from "./shell/GavetaMontar";
import { useParedesDaCena } from "./shell/useParedesDaCena";
import type { ModoTraco, PecaEstrutura } from "./mapa/CamadaParedes";
import {
  type AberturaParede, comprimentoTrecho, distanciaMetros, type EstadoPorta, LARGURA_PADRAO_ABERTURA, type TipoTraco,
} from "./dominio/paredes";
import { type CenaDaVista, comoVe, portasFechadas } from "./dominio/quemVe";
import { type AlvoNaCena, type CenaObservada, type Observador, useUltimaPosicao } from "./mapa/useUltimaPosicao";
import {
  acharFrestas, alvosVistos, caixaDasCelulas, celulasDaCena, celulasVistas, paraMundo, portaAoAlcance, portasNoMapa, portasVistas,
  aberturaDeixaFumaca, segmentosQueTapam, unirFresta, seVe,
} from "./dominio/visao";
import { ColocarImagem } from "./shell/ColocarImagem";
import { useImagensDaCena } from "./shell/useImagensDaCena";
import { type ModoMedicao } from "./shell/PainelMedir";
import { MODO_MEDICAO_PADRAO } from "./dominio/medicaoRegua";
import { PainelDados } from "./shell/PainelDados";
import { MesaDadosOverlay } from "./dados3d/MesaDadosOverlay";
import type { CanalDeDados } from "./dados3d/transmissao";
import { AcoesAreaFlutuantes, BotaoEdicaoRapidaArea, usePosicoesEdicaoRapida } from "./shell/AcoesAreaFlutuantes";
import {
  type PreferenciasAreas, PREFERENCIAS_AREAS_PADRAO,
  carregarPreferenciasAreas, chavePreferenciasAreas, salvarPreferenciasAreas,
} from "./ferramentas/areasPreferencias";
import {
  type TokenParaSnap,
  candidatoAoSnap, formatarMetros, precisaoLivreDoEvento, resolverOrigemArea, resolverSnapToken, tipoTemDirecao,
} from "./ferramentas/areasSnap";
import { type TokenApresentacao, tokenApresentacaoDe } from "./dominio/tokenApresentacao";
import {
  type EventoMovimentoToken, type EventoPing, type EventoRegua, REGUA_VALIDADE_MS,
  subscribeToVttScene, subscribeToVttTokenMovement, subscribeToVttPing, subscribeToVttRegua, subscribeToVttTokensChanged, type AvisoDoCombate,
  ARRASTO_VALIDADE_MS, type EventoArrastoAoVivo,
  subscribeToVttAreasChanged, subscribeToCamadasDaCena, subscribeToVttPalco,
  subscribeToVttAtribuicoes, direcaoDaRede, lugarExatoDoMovimento } from "./realtime/vttRealtime";
import { useCampaignCharacterControllersRealtime } from "@/lib/realtime/useCampaignRealtime";
import { GerenciadorToken, type ValoresFormularioToken, sugerirSigla, tamanhoTemOrientacaoVariavel } from "./shell/GerenciadorToken";
import { MenuContextual, type ItemMenuContextual } from "./shell/MenuContextual";
import { ProvedorJanelasFerramenta } from "./shell/JanelaFerramenta";
import { PainelCamadas, type EstadoCamadas, CAMADAS_PADRAO, camadasDeJson } from "./shell/PainelCamadas";
import { type CorMarcaUi, type SinalMarcaUi, type DuracaoMarcaUi } from "./shell/PainelMarcar";
import { GerenciadorCenas } from "./cenas/GerenciadorCenas";
import { esquecerCenaVista, gravarCenaVista, lerCenaVista } from "./cenas/modelo";
import { CartaoObjeto } from "./shell/CartaoObjeto";
import { useAcessoNaMesa } from "./shell/desafio/useAcessoNaMesa";
import { usePontosDaCena, usePontosNaMesa } from "./shell/pontos/usePontosNaMesa";
import type { PontoDaProva } from "./combate/prova";
import { ALCANCE_CAMERA_M, CONE_CAMERA, metrosAteOPonto, naCamera, type OlharDaTrama } from "./dominio/tramaNoMapa";
import { useTramaNaMesa } from "./shell/trama/useTramaNaMesa";
import { useConsoleDaMesa } from "@/features/campanhas/sessao/ConsoleDaMesa";
import { BootPanel } from "@/components/layout/boundaries/BootPanel";
import { useAvisarCortina } from "@/features/campanhas/global/EntradaNaMesa";
import { imagensDoMapaProntas } from "./mapa/imagensDoMapa";
import { AvisoSincronizacao } from "./shell/AvisoSincronizacao";
import { MenuDaMesa, posicaoAoLadoDe, type PosicaoMenuMesa } from "./shell/MenuDaMesa";
import { setSelectedTokenHudVisibilityAction } from "./acoes/hudActions";
import type { SelectedTokenHudData } from "@/lib/vtt/hudTypes";
import { VisualizadorImagem } from "./painel/VisualizadorImagem";
import {
  definirRetratoImagemAction,
  finalizarUploadRetratoAction,
  guardarImagemInteiraAction,
  lerImagemInteiraAction,
  reservarUploadAction,
} from "@/lib/vtt/imageActions";
import { dadosDaInteira, enviarParaUrlAssinada, prepararRetrato, type ImagemPreparada } from "@/lib/vtt/imagePreparation";
import { PainelVtt } from "./painel/PainelVtt";
import {
  MIME_PERSONAGEM_ARRASTADO,
  desserializarPersonagemArrastado,
  type PersonagemArrastado,
} from "./painel/personagensModelo";
import type { CharacterRulesPayload, ReactionRules } from "@/lib/character";
import "@/styles/console.css";
import "./vtt.css";
import "./tema/tema-forja.css";
import "./shell/barra-compacta.css";
import "./tema/janelas-f.css";
import "./tema/janela-dados.css";
import "./tema/janela-medir-marcar.css";
import "./tema/gaveta-montar.css";
import "./tema/desafio-acesso.css";
import "./tema/trama.css";
import "./tema/janela-anotacoes-areas.css";
import "./tema/area-compacta.css";
import "./tema/barras-contextuais.css";
import "./tema/janela-mapa.css";
import "./tema/janela-objetos-token.css";
import "./combate/combate.css";
import "./combate/animacao/animacao.css";
import { useTemaVtt } from "./tema/useTemaVtt";
import { EnvioImagem } from "@/features/ficha/console/EnvioImagem";
import { useFichaCompacta } from "@/features/ficha/console/useFichaCompacta";

type EstadoCenaVtt = Awaited<ReturnType<typeof lerCenaAtiva>>["dados"];
type LeituraDeCena = Awaited<ReturnType<typeof lerCenaAtiva>>;

/**
 * Promessas de cena já usadas. Voltar à mesa pelo histórico do navegador
 * reaproveita a página guardada, com a cena de quando ela foi lida.
 *
 * Fica fora do módulo: em desenvolvimento, salvar este arquivo o avalia de
 * novo, e a lista vazia trazia de volta um combate já encerrado.
 */
const naPagina = globalThis as typeof globalThis & { cenasIniciaisUsadas?: WeakSet<object> };
const cenasIniciaisUsadas = (naPagina.cenasIniciaisUsadas ??= new WeakSet<object>());

const COR_MARCA_HEX: Record<string, string> = {
  vermelho: "#e0455f", laranja: "#f07a1f", ambar: "#f5a200", verde: "#3ccf6e", ciano: "#35c7d8", roxo: "#8b5cf6", branco: "#eafcff",
};

const ICONE_FERRAMENTA: Record<FerramentaId, typeof MousePointer2> = {
  interagir: MousePointer2, dados: Dices, medir: Ruler, marcar: MapPin, terreno: PaintBucket, objetos: Box,
  imagens: Images, areas: Hexagon, rodadas: Swords,
  desenhar: Pencil, texto: Type, marcadores: ChartPie, ambiente: CloudRainWind, luz: Lightbulb, pontos: MapPinPlus,
};
const ICONES_TRILHA_COMPACTA = new Set<FerramentaId>([
  "interagir", "dados", "medir", "marcar", "desenhar", "terreno",
  "objetos", "imagens", "areas", "rodadas", "marcadores",
]);



/** Limites de zoom — mantidos idênticos aos que já existiam antes. */
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.4;
/** Zoom com que toda cena abre (ao entrar na mesa e ao trocar de cena). */
const ZOOM_ENTRADA = 0.8;

/** Deslocamento do centro do palco para o centro que continua visível ao lado do painel. */
function deslocamentoCentroVisivel(svg: SVGSVGElement): number | null {
  const escala = svg.getScreenCTM()?.a;
  if (!escala) return null;
  const palco = svg.getBoundingClientRect();
  const mesa = svg.closest<HTMLElement>(".rv-mesa");
  const painel = mesa?.querySelector<HTMLElement>(':scope > .rv-painel[data-aberto="true"]:not([data-drawer="true"])');
  const direita = painel ? Math.min(palco.right, painel.getBoundingClientRect().left) : palco.right;
  if (direita <= palco.left) return 0;
  return ((palco.left + direita) / 2 - (palco.left + palco.right) / 2) / escala;
}
/**
 * Fator da escala exponencial do zoom pela roda. Multiplicativo (`z *
 * exp(-delta*k)`), não aditivo (`z + delta*k`) — um zoom multiplicativo
 * sente-se com o mesmo "peso" por notch em qualquer nível de zoom
 * atual; um aditivo faria cada notch parecer enorme perto do limite
 * mínimo e minúsculo perto do máximo. Calibrado por teste manual: um
 * notch típico de mouse (~100-120 de `deltaY` normalizado) muda o zoom
 * em ~15-18%, perceptível mas nunca um salto.
 */
const SENSIBILIDADE_ZOOM = 0.0016;
/**
 * Clampa cada delta de wheel individual ANTES de aplicar a escala —
 * mesmo já normalizado (`normalizarDeltaWheel`, em MapaHex.tsx), um
 * evento isolado enorme (ex.: Ctrl+scroll no Windows, que multiplica
 * `deltaY`, ou um `deltaMode` de página) não deve produzir um salto de
 * zoom maior que um notch comum.
 */
const MAX_DELTA_WHEEL_NORMALIZADO = 140;

// A lista de formatos de área que existia aqui como constante MORTA
// (declarada, nunca lida) virou o catálogo real do domínio —
// `META_AREA` em `_dominio/areaEfeito.ts`, com rótulo, glifo, instrução,
// descrição e marca de tridimensionalidade, consumido pelo painel.

/**
 * Estado do fluxo de gerenciamento de token — união discriminada, sem
 * combinação de booleans que permita estado contraditório. "Fechado" é
 * a AUSÊNCIA de valor (`null`, no `useState` que usa este tipo) —
 * mesma convenção já usada por `menuContextual`/`confirmandoRemocao`
 * neste arquivo, não um quinto tag redundante.
 *
 *  - "configurando": o formulário (`GerenciadorToken.tsx`) está aberto
 *    — modo "criar" (rascunho ainda sem RPC nenhuma) ou "editar" (RPC
 *    de update/resize disparada de dentro do próprio formulário, sem
 *    passar pelas fases abaixo).
 *  - "posicionando"/"enviando"/"erro": SÓ existem no modo criar — o
 *    formulário já fechou, um fantasma segue o cursor no mapa
 *    (`_mapa/MapaHex.tsx`), e a RPC só é chamada ao confirmar uma
 *    posição válida. "Erro" preserva rascunho/âncora/orientação
 *    (nunca reseta o que já foi escolhido) e aceita nova tentativa.
 */
type FluxoToken =
  | { fase: "configurando"; modo: "criar"; valoresIniciais: ValoresFormularioToken; ancoraPreservada: Hex | null; orientacaoPreservada: number }
  | { fase: "configurando"; modo: "editar"; tokenId: string; valoresIniciais: ValoresFormularioToken }
  /** A lista da ferramenta Token está aberta. */
  | { fase: "escolhendo" }
  | { fase: "posicionando"; rascunho: ValoresFormularioToken; ancora: Hex | null; orientacao: number; /** Sem ficha e sem nome ainda: o clique abre o nome no lugar. */ novo?: boolean }
  /** O lugar já foi escolhido e o nome está sendo escrito nele. Nada foi gravado. */
  | { fase: "nomeando"; rascunho: ValoresFormularioToken; ancora: Hex; orientacao: number }
  | { fase: "enviando"; rascunho: ValoresFormularioToken; ancora: Hex; orientacao: number }
  | { fase: "erro"; rascunho: ValoresFormularioToken; ancora: Hex; orientacao: number; mensagem: string };

/**
 * Valida a âncora candidata de um token NOVO contra o domínio
 * (bordas/bloqueio/colisão) — mesmas 3 regras de sempre, só que em
 * tempo FUTURO ("ficaria", nunca "fica"/"sobrepõe"): durante o
 * posicionamento o token ainda não existe, então a mensagem nunca pode
 * soar como se ele já estivesse ali.
 */
/**
 * O rascunho de token que nasce de um personagem arrastado do painel.
 * Fora do componente porque é uma CONVERSÃO — personagem em token —, e
 * porque dois caminhos a usam: soltar no mapa (que cria na hora) e
 * abrir o formulário.
 */
function rascunhoDePersonagem(p: PersonagemArrastado): ValoresFormularioToken {
  return {
    nome: p.nome,
    sigla: p.sigla || sugerirSigla(p.nome),
    lado: p.tipo === "pn" ? "pn" : "pj",
    vertente: "nenhuma",
    tamanho: "medio",
    orientacao: 0,
    q: 0,
    r: 0,
    characterId: p.characterId,
    visivel: true,
    bloqueado: false,
    retratoUrl: null,
    retratoArquivo: null,
    pvAtual: null,
    pvMax: null,
    peAtual: null,
    peMax: null,
    manaAtual: null,
    manaMax: null,
    condicoes: [],
  };
}

function validarPosicaoToken(params: {
  tamanho: TamanhoCriatura; orientacao: number; ancora: Hex; largura: number; altura: number;
  terreno: MapaTerreno; ocupadosPorOutros: ReadonlySet<string>;
}): { valida: boolean; motivo: string | null; celulas: Hex[] } {
  const pegada = pegadaEfetiva({ categoria: params.tamanho, orientacao: params.orientacao, pegadaPersonalizada: null });
  const celulas = projetarPegada(params.ancora, pegada);
  if (!celulas.every((c) => dentroDoMapa(c, params.largura, params.altura))) {
    return { valida: false, motivo: "Parte da pegada ficaria fora do mapa.", celulas };
  }
  if (pegadaBloqueada(params.terreno, celulas)) {
    return { valida: false, motivo: "Parte da pegada ocuparia terreno bloqueado.", celulas };
  }
  const celulasOutros = [...params.ocupadosPorOutros].map((k) => { const [q, r] = k.split(",").map(Number); return { q, r }; });
  if (pegadasSobrepoem(celulas, celulasOutros)) {
    return { valida: false, motivo: "Parte da pegada ficaria sobre outro token.", celulas };
  }
  return { valida: true, motivo: null, celulas };
}

type ComLugar = Pick<TokenApresentacao, "pos" | "offset" | "tamanho" | "orientacao" | "pegadaPersonalizada">;
/** O círculo que o token ocupa na cena sem grade. */
const corpoDe = (t: ComLugar): Corpo => corpoDoToken(
  { q: t.pos.q + (t.offset?.q ?? 0), r: t.pos.r + (t.offset?.r ?? 0) },
  pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
);

/** Lugar e nome de um token pedido que ainda não voltou do servidor: colar duas vezes seguidas não repete nenhum dos dois. */
interface Reserva { nome: string; celulas: string[]; corpo: Corpo }
const RAIO_DA_COLAGEM = 6;
const NO_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
const teclasDe = (letra: string) => (NO_MAC ? ["⌘", letra] : ["Ctrl", letra]);

/** Balão único da barra de ferramentas e das abas do painel: espera + aquecimento. */
const ESPERA_DICA_FERR = esperaDeDica();

/** Lista fixa: um `[]` novo a cada render refaria a conta da luz sem motivo. */
const SEM_FONTES: never[] = [];
const SEM_IDS: ReadonlySet<string> = new Set();
const CHAVE_FERRAMENTAS_NARRADOR = "rv-ferramentas-narrador";
const CHAVE_QUEM_VE = "rv-quem-ve-quem";
const contornoNaTela = (partes: readonly (readonly { x: number; y: number }[])[]) => contornoDaNevoa(partes.map((c) => c.map((p) => ({ x: p.x * TAM, y: p.y * TAM }))));

export function VttClient({
  campaignId,
  papel,
  cenaInicial = null,
}: {
  campaignId: string;
  papel: "narrator" | "player";
  /** A cena de entrada, que o servidor começou a ler junto com a página. */
  cenaInicial?: Promise<LeituraDeCena> | null;
}) {
  const ehNarrador = papel === "narrator";

  useTemaVtt();
  const [ferramenta, setFerramenta] = useState<FerramentaId>("interagir");
  /** Na ferramenta Ambiente: os controles de um clima ou a escolha das salas cobertas. */
  const [painelAmbiente, setPainelAmbiente] = useState<PainelDoAmbiente | null>(null);
  /* A aba do painel à vista. Com a aba IMAGENS aberta, o narrador edita
     as imagens do mapa (selecionar, arrastar, escalar) — o que antes
     pedia a ferramenta Imagens da barra. Vale só sob "Interagir": outra
     ferramenta escolhida manda no mapa. */
  const [abaPainel, setAbaPainel] = useState<AbaId | null>(null);
  const editandoImagens = ehNarrador && abaPainel === "imagens" && (ferramenta === "interagir" || ferramenta === "imagens");
  const ferramentaDoMapa: FerramentaId = editandoImagens ? "imagens" : ferramenta;
  const editandoImagensRef = useRef(editandoImagens);
  editandoImagensRef.current = editandoImagens;

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Espelho síncrono de `zoom`+`pan` pro zoom da roda. Eventos `wheel`
  // de trackpad chegam em RAJADA — várias dezenas de eventos síncronos
  // no MESMO laço de eventos nativo, todos antes de React sequer
  // começar a processar o primeiro `setState` (efeitos só rodam depois
  // do commit). Um `useRef` sincronizado só por `useEffect` ainda
  // ficaria "velho" durante a rajada inteira — cada evento leria o
  // mesmo valor inicial, e 20 eventos pequenos não se acumulariam como
  // 1 grande (bug real, pego testando: uma rajada de 20 deltas pequenos
  // não mudava o zoom NADA, porque cada um recomeçava do mesmo zoom
  // "antigo"). A correção é gravar o ref DIRETO dentro do handler,
  // antes de qualquer `setState` — leitura e escrita 100% síncronas,
  // sem esperar o React confirmar nada. Também fecha o outro problema
  // (chamar `setPan` de DENTRO do updater funcional de `setZoom` — o
  // mesmo anti-padrão já corrigido nesta sessão pro undo/redo): os
  // dois setters agora são chamados como IRMÃOS, nunca um aninhado no
  // outro.
  const zoomPanRef = useRef({ zoom, pan });
  const deslocamentoCentroVisivelRef = useRef<number | null>(null);
  /**
   * Último valor que um GESTO escreveu no ref de forma síncrona, ainda
   * esperando o React confirmar. Sem isto o espelho abaixo desfazia o
   * próprio gesto: numa rajada de roda os eventos 2..N já gravaram
   * zooms novos no ref enquanto o commit do evento 1 ainda não rodou —
   * e quando o efeito daquele commit rodava, ele escrevia o zoom VELHO
   * por cima do novo. O evento seguinte da rajada lia esse valor
   * atrasado e o zoom voltava: é o "tremendo, indo e voltando".
   */
  const zoomPanPendenteRef = useRef<{ zoom: number; pan: { x: number; y: number } } | null>(null);
  /** Grava zoom/pan no ref JÁ, síncrono, e marca o valor como pendente de confirmação. */
  const marcarZoomPan = useCallback((zoom: number, pan: { x: number; y: number }) => {
    zoomPanRef.current = { zoom, pan };
    zoomPanPendenteRef.current = { zoom, pan };
  }, []);
  useEffect(() => {
    const pendente = zoomPanPendenteRef.current;
    if (pendente) {
      // Chegou o eco do próprio gesto: nada a escrever. Se for um eco
      // ATRASADO (state ainda atrás do que o gesto já gravou), também
      // não escreve — o ref é que está certo, não este render.
      if (pendente.zoom === zoom && pendente.pan.x === pan.x && pendente.pan.y === pan.y) {
        zoomPanPendenteRef.current = null;
      }
      return;
    }
    // Mudança vinda de fora de um gesto (como centralizar): o
    // estado é a fonte da verdade e o ref acompanha.
    zoomPanRef.current = { zoom, pan };
  }, [zoom, pan]);
  // Sem valor demo pra começar selecionado — tokens ainda não
  // carregaram no primeiro render (`estadoCena` começa `null`); a
  // seleção nasce vazia e o usuário escolhe.
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [selecionadosIds, setSelecionadosIds] = useState<Set<string>>(new Set());
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [radialTokenId, setRadialTokenId] = useState<string | null>(null);
  const fecharRadial = useCallback(() => setRadialTokenId(null), []);
  /** Token cujo retrato está aberto em tamanho grande. */
  const [vendoRetratoDe, setVendoRetratoDe] = useState<string | null>(null);
  /** Imagem inteira do retrato aberto; `undefined` enquanto procura, `null` quando só há o recorte. */
  const [retratoInteiro, setRetratoInteiro] = useState<string | null | undefined>(undefined);
  /** O token clicado, com o retrato e os recursos no canto. Segue a seleção; em combate, sem ele, o canto é de quem age. */
  const [tokenNoCanto, setTokenNoCanto] = useState<string | null>(null);
  useEffect(() => { setTokenNoCanto((id) => (id === selecionadoId ? id : null)); }, [selecionadoId]);

  const aoHoverToken = useCallback((id: string | null) => setHoverId(id), []);

  const [cartaoObjeto, setCartaoObjeto] = useState<{ id: string; ancora: { x: number; y: number; width: number; height: number } } | null>(null);
  const aoAtivarCartaoObjeto = useCallback((id: string, ancora: { x: number; y: number; width: number; height: number }) => {
    setCartaoObjeto((c) => (c?.id === id ? null : { id, ancora }));
  }, []);

  /** Fecha o cartão do objeto aberto no mapa. */
  const fecharCartaoObjeto = useCallback(() => setCartaoObjeto(null), []);

  useEffect(() => {
    const aoPointerDown = (e: PointerEvent) => {
      const alvo = e.target as Element | null;
      if (alvo?.closest?.(".rv-cartao-token")) return;
      // No próprio objeto o cartão fica: quem fecha é o clique, que alterna.
      const objeto = alvo?.closest?.("[data-objeto-id]")?.getAttribute("data-objeto-id");
      if (objeto) {
        setCartaoObjeto((c) => (c?.id === objeto ? c : null));
        return;
      }
      fecharCartaoObjeto();
    };
    const aoTeclar = (e: KeyboardEvent) => { if (e.key === "Escape") fecharCartaoObjeto(); };
    document.addEventListener("pointerdown", aoPointerDown, true);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("pointerdown", aoPointerDown, true);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, [fecharCartaoObjeto]);

  const [modoTerreno, setModoTerreno] = useState<TipoTerreno | null>("dificil");
  const gestoTerrenoRef = useRef<Map<string, { hex: Hex; tipoAntes: TipoTerreno | null }> | null>(null);
  const [presetObjeto, setPresetObjeto] = useState<PresetObjeto>("caixa");
  // Peça de Estrutura armada no Montar (parede, grade, porta, janela): a
  // ferramenta continua "objetos", e a camada de paredes toma o clique.
  const [estruturaArmada, setEstruturaArmada] = useState<Extract<PecaMontar, { tipo: "traco" | "abertura" }> | null>(null);
  const [modoTraco, setModoTraco] = useState<ModoTraco>("pontos");
  const [imaParede, setImaParede] = useState(true);
  const [larguraVao, setLarguraVao] = useState(LARGURA_PADRAO_ABERTURA);
  // Conferir do Montar: aberto, Planta, olho de teste e a fresta da vez.
  // Tudo some ao fechar o Montar — o olho não é peça da cena.
  const [conferirAberto, setConferirAberto] = useState(false);
  /** Selecionar do Montar: nenhuma peça na mão, o clique pega o que está no mapa. */
  const [selecionarAberto, setSelecionarAberto] = useState(false);
  const [plantaLigada, setPlantaLigada] = useState(false);
  const [olhoLigado, setOlhoLigado] = useState(false);
  const [olhoTeste, setOlhoTeste] = useState<PontoAxial | null>(null);
  const [frestaAtual, setFrestaAtual] = useState(0);
  const [paredeSelecionadaId, setParedeSelecionadaIdBruto] = useState<string | null>(null);
  const [aberturaSelecionadaId, setAberturaSelecionadaIdBruto] = useState<string | null>(null);
  // Uma seleção de Estrutura por vez: parede/grade OU abertura.
  const setParedeSelecionadaId = useCallback((id: string | null) => { setParedeSelecionadaIdBruto(id); if (id) setAberturaSelecionadaIdBruto(null); }, []);
  const setAberturaSelecionadaId = useCallback((id: string | null) => { setAberturaSelecionadaIdBruto(id); if (id) setParedeSelecionadaIdBruto(null); }, []);
  /** Última peça armada em cada categoria do Montar — voltar à categoria rearma ela. */
  const ultimaPecaMontar = useRef<Partial<Record<CategoriaMontar, PecaMontar>>>({});
  const [encaixarObjetosNaGrade, setEncaixarObjetosNaGrade] = useState(true);
  const [destinoObjeto, setDestinoObjeto] = useState<{ id: string; celulas: Hex[]; deslocamento: PontoAxial; rotacao: number } | null>(null);
  const [ajusteDoGesto, setAjusteDoGesto] = useState<AjustePdObjeto>();
  const ultimaGravacaoObjetos = useRef(0);
  const [objetoSelecionadoId, setObjetoSelecionadoId] = useState<string | null>(null);
  const [excluindoObjeto, setExcluindoObjeto] = useState(false);
  const [movendoObjeto, setMovendoObjeto] = useState(false);
  /** "Bloqueia a visão" na janela do objeto: grava junto com o resto. */
  const [opacoEmEdicao, setOpacoEmEdicao] = useState(false);
  const [rascunhoEdicaoObjeto, setRascunhoEdicaoObjeto] = useState<{
    nome: string;
    bloqueiaMovimento: boolean;
    terrenoProjetado: "dificil" | null;
    grauCobertura: GrauCoberturaObjeto | null;
    categoria: CategoriaObjeto | null;
    pd: number | null;
    pdMax: number | null;
    visivel: boolean;
    travado: boolean;
  } | null>(null);
  const [salvandoEdicaoObjeto, setSalvandoEdicaoObjeto] = useState(false);
  const [deltaPdObjeto, setDeltaPdObjeto] = useState("");
  const [aplicandoDanoObjeto, setAplicandoDanoObjeto] = useState(false);

  // ── Estado persistido (banco) ────────────────────────────────────
  const [estadoCena, setEstadoCena] = useState<EstadoCenaVtt>(null);
  const [camadas, setCamadas] = useState<EstadoCamadas>(CAMADAS_PADRAO);
  const camadasRef = useRef(camadas);
  // Clima e fumaça da cena moram junto das camadas (`dominio/atmosfera.ts`) e gravam pela mesma fila.
  const [atmosfera, setAtmosfera] = useState<Atmosfera>(ATMOSFERA_PADRAO);
  const atmosferaRef = useRef(atmosfera);
  const atmosferaConfirmadaRef = useRef(atmosfera);
  const gravarAtmosferaRef = useRef<(nova: Atmosfera) => Promise<boolean>>(async () => false);
  /** Sem grade, nada se prende a célula: lugar, distância e caminho são exatos (`dominio/semGrade.ts`). */
  const usaGrade = usaGradeNasCamadas(camadas);
  const usaGradeRef = useRef(usaGrade);
  usaGradeRef.current = usaGrade;
  // O cartão é uma sobreposição do modo de interação e de uma cena
  // específica. Trocar qualquer um dos dois invalida tanto o conteúdo
  // quanto a posição usada como âncora, inclusive quando a troca vem
  // de realtime e não de um clique local.
  useEffect(() => {
    fecharCartaoObjeto();
    setTokenNoCanto(null);
  }, [ferramenta, estadoCena?.cena.id, fecharCartaoObjeto]);

  /**
   * IMAGENS da cena. Todo o assunto — lista, URLs assinadas, preparo em
   * memória e as escritas — vive no hook; aqui só se liga o resultado
   * na barra, no mapa e no painel.
   */
  /* DECLARADOS AQUI EM CIMA, e não junto do resto do fluxo de token:
     a leva de assinatura de imagens (logo abaixo) precisa saber qual
     avatar o token EM POSICIONAMENTO usa, e hook não lê estado que
     ainda não foi declarado. Subir dois `useState` custa menos que
     abrir uma segunda leva de assinatura só pro fantasma. */
  const [fluxoToken, setFluxoToken] = useState<FluxoToken | null>(null);
  const [personagensNarrador, setPersonagensNarrador] = useState<{ id: string; nome: string; avatarImageId: string | null; pn: boolean }[]>([]);
  /** O avatar da ficha vinculada no rascunho — ver `imagemDoFantasma`. */
  const avatarDoRascunho = useMemo(() => {
    const id = fluxoToken && "rascunho" in fluxoToken ? fluxoToken.rascunho.characterId : null;
    if (!id) return null;
    return personagensNarrador.find((p) => p.id === id)?.avatarImageId ?? null;
  }, [fluxoToken, personagensNarrador]);

  /**
   * Retratos de ARQUIVO em cena. Entram na mesma leva de assinatura das
   * imagens de cena — são o mesmo bucket, a mesma autorização e o mesmo
   * ciclo de renovação, e uma segunda leva seria uma segunda chance de
   * as duas discordarem sobre o que está válido.
   */
  const idsRetratoEmCena = useMemo(
    () => (estadoCena?.tokens ?? [])
      // O EFETIVO, não o próprio: é ele que vai ser desenhado, e um
      // retrato herdado da ficha tem `retratoImageId` nulo. Assinar o
      // campo cru deixava justamente a herança sem URL — token de volta
      // à sigla, com a cara existindo no banco.
      .map((t) => t.retratoEfetivoId)
      .filter((id): id is string => id !== null),
    [estadoCena?.tokens],
  );
  /**
   * O avatar do token que está SENDO POSICIONADO entra na mesma leva.
   * Ele ainda não é token de cena — não está em `estadoCena.tokens` —,
   * então sem esta linha o fantasma teria o id da imagem e nenhuma URL
   * pra desenhar, que é a sigla de volta por outro caminho.
   */
  const idsParaAssinar = useMemo(
    () => (avatarDoRascunho && !idsRetratoEmCena.includes(avatarDoRascunho)
      ? [...idsRetratoEmCena, avatarDoRascunho]
      : idsRetratoEmCena),
    [idsRetratoEmCena, avatarDoRascunho],
  );
  const idRetratoAberto = vendoRetratoDe
    ? estadoCena?.tokens.find((t) => t.id === vendoRetratoDe)?.retratoEfetivoId ?? null
    : null;
  useEffect(() => {
    if (!vendoRetratoDe || !idRetratoAberto) { setRetratoInteiro(null); return; }
    let vivo = true;
    setRetratoInteiro(undefined);
    lerImagemInteiraAction(campaignId, idRetratoAberto)
      .then((r) => { if (vivo) setRetratoInteiro(r.dados?.url ?? null); })
      .catch(() => { if (vivo) setRetratoInteiro(null); });
    return () => { vivo = false; };
  }, [campaignId, vendoRetratoDe, idRetratoAberto]);
  const imgs = useImagensDaCena({
    campaignId,
    sceneId: estadoCena?.cena.id ?? null,
    ehNarrador,
    larguraCena: estadoCena?.cena.largura ?? 0,
    alturaCena: estadoCena?.cena.altura ?? 0,
    idsExtras: idsParaAssinar,
    inicial: estadoCena?.inicial.imagens ?? null,
  });
  /** Último ponto do ponteiro sobre o mapa — escrito pelo `MapaHex`. */
  const ancoraPonteiroRef = useRef<PontoAxial | null>(null);
  /* A assinatura do canal de Realtime não pode depender da identidade
     de `recarregar`: ela muda a cada troca de cena, e re-inscrever o
     canal inteiro por causa disso derrubaria e refaria a conexão da
     mesa. O ref mantém o handler estável e sempre apontando pra função
     corrente — o mesmo padrão que o resto deste arquivo já usa. */
  const palcoRef = useRef<HTMLElement | null>(null);
  /** Realce do palco enquanto um arquivo paira sobre ele. */
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);
  const conversorPontoRef = useRef<((x: number, y: number) => PontoAxial | null) | null>(null);
  const pontoAxialDoEvento = useCallback(
    (x: number, y: number): PontoAxial | null => conversorPontoRef.current?.(x, y) ?? null,
    [],
  );
  const imagensRecarregarRef = useRef(imgs.recarregar);
  imagensRecarregarRef.current = imgs.recarregar;
  const [carregandoCena, setCarregandoCena] = useState(true);
  const [cenaVisivelId, setCenaVisivelId] = useState<string | null>(null);
  const [erroCena, setErroCena] = useState<string | null>(null);
  /** O painel nasce recolhido a cada visita e atravessa a troca de cena como estava. */
  const painelAbertoRef = useRef(false);
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  const [usuarioResolvido, setUsuarioResolvido] = useState(false);
  const [historico, setHistorico] = useState<EstadoHistorico>(HISTORICO_VAZIO);
  const historicoRef = useRef(historico);
  useEffect(() => { historicoRef.current = historico; }, [historico]);
  const [erroAcao, setErroAcao] = useState<string | null>(null);

  // Áreas (migration 0083): qualquer participante válido da campanha
  // pode criar — sem autorização explícita por jogador. Editar/
  // excluir/duplicar continua exigindo narrador OU autoria, decidido
  // sempre no servidor (`pode_editar_vtt_area`).
  /** Configurações da mesa: o que o jogador faz no mapa, e a pausa sem o narrador. */
  const { ajustes: ajustesDaMesa } = useAjustesDaMesa();
  const mesaPausada = useMesaPausada();
  useRecarregarSeONarradorMudar();
  const jogadorMede = ehNarrador || (ajustesDaMesa.medir && !mesaPausada);
  const jogadorMarca = ehNarrador || (ajustesDaMesa.marcar && !mesaPausada);
  const ferramentasDisponiveis = useMemo(() => ferramentasParaPapel(ehNarrador).filter((id) =>
    ehNarrador || (mesaPausada ? id === "interagir" || id === "dados" : (id !== "medir" || jogadorMede) && (id !== "marcar" || jogadorMarca))),
  [ehNarrador, mesaPausada, jogadorMede, jogadorMarca]);
  /** Na pausa, a barra não encolhe: o que a pausa trava fica no lugar, apagado. */
  const ferramentasNaBarra = useMemo(() => (ehNarrador || !mesaPausada ? ferramentasDisponiveis
    : ferramentasParaPapel(false).filter((id) => (id !== "medir" || ajustesDaMesa.medir) && (id !== "marcar" || ajustesDaMesa.marcar))),
  [ehNarrador, mesaPausada, ferramentasDisponiveis, ajustesDaMesa.medir, ajustesDaMesa.marcar]);
  // A ferramenta em uso deixou de existir para o jogador: volta para a mão.
  useEffect(() => { if (!ferramentasDisponiveis.includes(ferramenta)) setFerramenta("interagir"); }, [ferramentasDisponiveis, ferramenta]);

  /**
   * O MENU DA MESA. Com a casca da campanha fora desta rota, ele é a
   * porta pra tudo que não é o mapa — inclusive pra fora da mesa.
   */
  const [menuMesa, setMenuMesa] = useState<PosicaoMenuMesa | null>(null);
  /** O botão que abriu o menu: o da barra ou o da tela da Trama. */
  const disparadorMenuRef = useRef<HTMLElement | null>(null);
  const botaoMenuMesaRef = useRef<HTMLButtonElement | null>(null);

  // A cena inteira, sempre fresca — lida por comandos de undo/redo/
  // movimento NO MOMENTO em que rodam, nunca capturada no fechamento
  // (a revisão muda a cada escrita, e um comando pode ser desfeito
  // muito depois de criado). Fonte ÚNICA de verdade: uma versão
  // anterior mantinha um `Map<tokenId,revision>` PARALELO, resincronizado
  // por um efeito disparado em QUALQUER mudança de `estadoCena` — dois
  // efeitos escrevendo revisão por caminhos diferentes (o próprio
  // `aplicar()` e esse efeito) é exatamente a receita de uma leitura
  // stale vencer a mais recente por ordem de execução; ler direto do
  // único estado (via ref) elimina a corrida por construção.
  const estadoCenaRef = useRef<EstadoCenaVtt>(null);
  useEffect(() => { estadoCenaRef.current = estadoCena; }, [estadoCena]);

  /**
   * Põe um ponto do mundo no meio do palco, zoom intacto. A ÚNICA conta
   * de câmera — área, token, ping e painel passam todos por aqui.
   */
  const centralizarCameraEmPonto = useCallback((alvo: { x: number; y: number }) => {
    const cena = estadoCenaRef.current?.cena;
    if (!cena) return;
    const { zoom: z } = zoomPanRef.current;
    setPan(panParaCentralizar(alvo, z, cena.largura, cena.altura, TAM));
  }, []);

  // ── Combate (`combate/`) ─────────────────────────────────────────
  // `null` = não há combate nesta cena. Quem entra é escolha do narrador.
  const [trilha, setTrilha] = useState<EstadoTrilha | null>(null);
  const [trilhaOcupada, setTrilhaOcupada] = useState(false);
  const trilhaRef = useRef<EstadoTrilha | null>(null);
  trilhaRef.current = trilha;

  /**
   * Adota o que o servidor devolveu/transmitiu. `null` = encerrada.
   * Passa SEMPRE pelo validador — um payload de realtime não é mais
   * confiável que uma linha lida, e um estado ilegível nunca vira
   * trilha meio montada na tela.
   */
  const avisarCombateRef = useRef<(troca: boolean) => void>(() => {}), lancouRef = useRef<(golpes: string[]) => void>(() => {}), recadoDoDadoRef = useRef<(r: RecadoDoDado) => void>(() => {});
  /** Quando o servidor contou a última mudança do combate. */
  const trilhaChegouRef = useRef(0);
  const [filaCombate] = useState(() => criarFilaDoCombate({
    mostrar: (g) => setTrilha(g.estado),
    falhou: (erro) => setErroAcao(erro),
    confirmou: () => avisarCombateRef.current(false),
    reler: async () => {
      const id = estadoCenaRef.current?.cena.id;
      const r = id ? await lerTrilhaAction(campaignId, id) : null;
      return r?.ok ? { estado: r.dados ? trilhaDeJson(r.dados.estado) : null, revisao: r.dados?.revision ?? 0 } : null;
    },
  }));
  const adotarTrilha = useCallback((persistida: { estado: unknown; revision: number } | null, outraCena = false) => {
    filaCombate.receber({ estado: persistida ? trilhaDeJson(persistida.estado) : null, revisao: persistida?.revision ?? 0 }, outraCena);
  }, [filaCombate]);


  // Ids de token com uma rotação em voo — guarda contra clique
  // duplo/rotações concorrentes no mesmo token (ver `onRotacionarToken`).
  const rotacoesPendentesRef = useRef<Set<string>>(new Set());
  /**
   * Última orientação PEDIDA enquanto uma rotação do mesmo token ainda
   * estava em voo. Segurar Q/E (ou clicar duas vezes rápido no giro de
   * 60°) chega mais rápido que a ida e volta ao servidor, e antes disso
   * a segunda tecla era simplesmente DESCARTADA — no teclado o token
   * girava um passo quando quem jogou pediu dois. Guardar a intenção e
   * aplicá-la quando a chamada em voo termina é o que faz o teclado
   * responder como qualquer VTT: uma tecla, um passo.
   */
  const rotacaoEnfileiradaRef = useRef<Map<string, number>>(new Map());
  /**
   * Orientação já PEDIDA (em voo ou na fila) por token — a base contra
   * a qual um passo de ±60° deve ser calculado. `token.orientacao` é a
   * RENDERIZADA: durante a ida e volta ao servidor ela ainda é a
   * antiga, e dois passos seguidos calculados a partir dela dariam o
   * mesmo destino (o token girava um passo pra dois pedidos).
   *
   * Guardar `de` (de onde o pedido partiu) além de `para` é o que dá
   * VALIDADE — e fim — a essa base. A entrada só vale enquanto o
   * desenho ainda mostra `de`; assim que mostra `para`, chegou. E se
   * mostrar QUALQUER OUTRA coisa (um undo, outra sessão girando o mesmo
   * token, uma recusa), o mundo andou por fora e o desenho volta a ser
   * a autoridade. Sem esse terceiro caso a entrada ficava presa num
   * valor que o desenho nunca mais alcançava, e passava a recusar
   * rotações legítimas por "já é essa orientação".
   */
  const orientacaoPedidaRef = useRef<Map<string, { de: number; para: number }>>(new Map());
  const usuarioIdRef = useRef(usuarioId);
  /** Releitura dos tokens, para quem é declarado antes dela (movimento recusado). */
  const recarregarTokensRef = useRef<() => Promise<void>>(() => Promise.resolve());
  /** Escritas do mesmo token, uma de cada vez — ver `dominio/filaDoToken.ts`. */
  const [filaDoToken] = useState(criarFilaDoToken);
  /** O último gesto de movimento de cada token nesta janela: só ele pode reposicionar ao responder. */
  const gestoVigenteRef = useRef(new Map<string, string>());
  useEffect(() => { usuarioIdRef.current = usuarioId; }, [usuarioId]);
  // Ler dentro de `finalizarPincelTerreno` (efeito com listener GLOBAL
  // de pointerup) — evita esse efeito precisar de `modoTerreno` no
  // array de dependências, que reinscreveria o listener a cada troca
  // de tipo de pincel no meio de nada.
  const modoTerrenoRef = useRef<TipoTerreno | null>(modoTerreno);
  useEffect(() => { modoTerrenoRef.current = modoTerreno; }, [modoTerreno]);

  // ── Animação de movimento de token ────────────────────────────────
  // Uma entrada por token ATUALMENTE animando, chaveada pelo id DEMO
  // (mesma chave de seleção/hover em todo o resto do arquivo) — só
  // muda em eventos discretos (início/fim/substituição de UM
  // movimento), nunca por frame: a interpolação de 60fps mora inteira
  // dentro de `useAnimacaoToken`, sem tocar este estado.
  const [movimentosVisuais, setMovimentosVisuais] = useState<Map<string, MovimentoVisualToken>>(new Map());
  // Espelho SÍNCRONO de `movimentosVisuais` — necessário porque
  // `onAnimacaoConcluida` (abaixo) precisa LER o valor mais recente e
  // DECIDIR com base nele (destino a aplicar em `estadoCena`, se algum)
  // antes de disparar qualquer `setState`. Um updater funcional
  // (`setMovimentosVisuais((m) => ...)`) não serve pra isso: React não
  // garante que ele rode antes da próxima instrução (pode ser adiado,
  // rodar mais de uma vez em Strict Mode, ou nem rodar se a atualização
  // for descartada) — usar sua execução como sinal pra alimentar uma
  // variável local lida logo em seguida é uma corrida real, não só
  // teórica. Toda escrita em `movimentosVisuais` PRECISA passar por
  // `aplicarMovimentosVisuais` abaixo, nunca por `setMovimentosVisuais`
  // direto, pra manter os dois coerentes.
  const movimentosVisuaisRef = useRef<Map<string, MovimentoVisualToken>>(new Map());
  const onAnimacaoConcluidaRef = useRef<(tokenId: string, movementId: string, destino?: Hex) => void>(() => {});
  const aplicarMovimentosVisuais = useCallback((proximo: Map<string, MovimentoVisualToken>) => {
    movimentosVisuaisRef.current = proximo;
    setMovimentosVisuais(proximo);
  }, []);
  // Movimentos "conhecidos" (autor local OU já animados via broadcast
  // recebido), por id PERSISTIDO — é como o eco de `postgres_changes`
  // (`onToken`, abaixo) decide "isto eu já sei animar, não reanima"
  // sem precisar que a linha do banco carregue `movementId` nenhum: a
  // correlação é por token + destino + uma janela curta de tempo.
  const movimentosConhecidosRef = useRef<Map<string, { destino: Hex; offset?: { q: number; r: number }; ateQuando: number }>>(new Map());
  const publicarMovimentoRef = useRef<(e: EventoMovimentoToken) => void>(() => {});
  // Proteção da posição DECLARATIVA contra eventos `onToken`
  // (postgres_changes) intermediários/atrasados de um movimento SUPERADO
  // — sobrevive à conclusão da animação (ao contrário de
  // `movimentosVisuais`, apagada assim que ela termina). Ver
  // `_dominio/reconciliacaoPosicao.ts` pra a política pura completa e o
  // cenário exato que motiva isto (movimento A→B, onToken atrasado de A
  // não pode fazer o token "voltar" antes do onToken de B confirmar).
  const protecoesPosicaoRef = useRef<Map<string, ProtecaoMovimentoVisual>>(new Map());
  // Identidade do movimento mais NOVO conhecido por token — separada de
  // `protecoesPosicaoRef` de propósito. `protecoesPosicaoRef` só existe
  // pra impedir `q/r` intermediário de aparecer visualmente, e por isso
  // é encerrada assim que o destino é CONFIRMADO (não precisa mais
  // proteger nada — a linha já está certa). Se `decidirNovoMovimento`
  // comparasse contra ELA, a confirmação apagaria a única memória de
  // "qual foi o último movimento" — e um broadcast ATRASADO e mais
  // ANTIGO, chegando DEPOIS da confirmação, encontraria `atual = null`
  // e seria aceito por engano (reabrindo exatamente o bug que a ordem
  // de origem devia impedir). `ultimosMovimentosRef` sobrevive à
  // confirmação, por uma janela limitada própria — é contra ELA que
  // `decidirNovoMovimento` sempre compara.
  const ultimosMovimentosRef = useRef<Map<string, ProtecaoMovimentoVisual>>(new Map());
  // Mesma janela de folga de `movimentosConhecidosRef` (duração do
  // movimento + folga de rede) — nunca protege/lembra indefinidamente.
  const JANELA_PROTECAO_POSICAO_MS = 1500;
  // UM ÚNICO timer pra expiração — nunca um por token, nunca um por
  // frame — cobrindo OS DOIS mapas (a próxima expiração é o mínimo
  // entre os dois). Reagendado toda vez que qualquer um dos dois muda;
  // ao disparar, varre e remove de AMBOS o que já expirou (sempre a
  // partir do mapa ATUAL, nunca uma referência capturada — ver
  // `removerProtecoesExpiradas`), então um timer "velho" nunca apaga
  // uma entrada mais nova do mesmo token que a substituiu nesse
  // meio-tempo.
  const timerExpiracaoProtecaoRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reagendarExpiracaoProtecao = useCallback(() => {
    if (timerExpiracaoProtecaoRef.current !== null) {
      clearTimeout(timerExpiracaoProtecaoRef.current);
      timerExpiracaoProtecaoRef.current = null;
    }
    const candidatos = [proximaExpiracao(protecoesPosicaoRef.current), proximaExpiracao(ultimosMovimentosRef.current)]
      .filter((v): v is number => v !== null);
    const proxima = candidatos.length > 0 ? Math.min(...candidatos) : null;
    if (proxima === null) return;
    const atraso = Math.max(0, proxima - Date.now());
    timerExpiracaoProtecaoRef.current = setTimeout(() => {
      timerExpiracaoProtecaoRef.current = null;
      const agora = Date.now();
      // Proteção que expira SEM o banco confirmar o destino: o movimento foi
      // recusado, ou outro mais novo foi descartado em favor deste. A posição
      // na tela pode estar errada com a revisão certa, e nenhum evento futuro
      // a corrigiria — só reler resolve.
      const antes = protecoesPosicaoRef.current;
      protecoesPosicaoRef.current = removerProtecoesExpiradas(antes, agora);
      // Escrita ainda em curso nesta janela: a resposta dela resolve a posição.
      if ([...antes.keys()].some((id) => !protecoesPosicaoRef.current.has(id) && !filaDoToken.pendente(id))) recarregarTokensRef.current();
      ultimosMovimentosRef.current = removerProtecoesExpiradas(ultimosMovimentosRef.current, agora);
      // Pode haver outra entrada com expiração diferente ainda em
      // algum dos dois mapas (ou nenhuma) — reagenda a partir do que
      // sobrou.
      reagendarExpiracaoProtecao();
    }, atraso);
  }, [filaDoToken]);

  // ── "O que eu controlo" — mesma infraestrutura de `character_controllers`
  // que o resto do app já usa (`lib/campaign/session.ts`), nunca
  // `characterId !== null` sozinho: um token TER personagem vinculado
  // não dá controle a QUALQUER jogador, só a quem está em
  // `character_controllers` pra aquele personagem. Recarrega ao
  // ganhar foco da janela — mesmo padrão já estabelecido alhures nesta
  // base de código pra "controle mudou enquanto eu estava noutra aba"
  // sem exigir reload de página inteira.
  const [controlledCharacterIds, setControlledCharacterIds] = useState<string[]>([]);
  const carregarControle = useCallback(() => {
    // `.catch` obrigatório: sem ele, uma rede caída vira rejeição não
    // tratada (nada na tela, erro solto no console). Aqui a falha é
    // mesmo silenciosa — a lista fica vazia, que é o padrão seguro
    // (nenhum controle presumido) e o próximo reload tenta de novo.
    lerDaMesa(campaignId, "controle")
      .then((r) => { if (r.ok && r.dados) setControlledCharacterIds(r.dados.controlledCharacterIds); })
      .catch(() => { /* sem controle conhecido — padrão seguro */ });
  }, [campaignId]);
  useEffect(() => {
    carregarControle();
    function aoFocar() { carregarControle(); }
    window.addEventListener("focus", aoFocar);
    document.addEventListener("visibilitychange", aoFocar);
    return () => {
      window.removeEventListener("focus", aoFocar);
      document.removeEventListener("visibilitychange", aoFocar);
    };
  }, [carregarControle]);
  // Recarrega ao vivo quando `character_controllers` muda pra esta
  // campanha — sem esperar foco/visibilitychange (que continuam acima
  // como rede de segurança, ex.: timer perdido em aba em segundo
  // plano). Hook já existente e comprovado (`MesaClient.tsx`, "Seus
  // personagens"), reaproveitado aqui, não reimplementado. Só o
  // JOGADOR precisa — o narrador já move qualquer token independente
  // de quem controla o quê.
  useCampaignCharacterControllersRealtime(!ehNarrador ? campaignId : null, carregarControle);

  useEffect(() => {
    let cancelado = false;
    lerDaMesa(campaignId, "usuario")
      .then((r) => {
        if (cancelado) return;
        if (r.ok && r.dados) setUsuarioId(r.dados.id);
        setUsuarioResolvido(true);
      })
      .catch(() => {
        // Sem id, o painel usa a preferência anônima; o servidor segue
        // sendo a autoridade para as ações da mesa.
        if (!cancelado) setUsuarioResolvido(true);
      });
    return () => { cancelado = true; };
  }, [campaignId]);

  /**
   * A geração da carga de cena CORRENTE.
   *
   * Trocar de cena é assíncrono, e as respostas não voltam na ordem em
   * que foram pedidas: A → B → C com a resposta de B chegando por
   * último deixaria o narrador na cena B com o catálogo marcando C.
   * Todo caminho que substitui `estadoCena` — a carga de entrada e cada
   * clique de cartão — leva um número, e só escreve se ele ainda for o
   * corrente. Um `cancelado` por efeito não bastaria: os cliques não
   * são efeitos, e nada os cancelaria entre si.
   */
  const geracaoCenaRef = useRef(0);

  /**
   * Por onde a mesa ABRE.
   *
   * JOGADOR: a cena apresentada, sempre — `presented_scene_id` é a
   * única resposta, e é do servidor. Nenhuma memória local participa;
   * se participasse, uma aba velha manteria o jogador numa cena da
   * qual o narrador já o tirou.
   *
   * NARRADOR: a última cena que ELE abriu, quando ainda existe e ainda
   * é dele. É o que permite fechar o navegador no meio da preparação e
   * voltar onde parou, em vez de ser jogado de volta pra cena da mesa
   * a cada recarga.
   *
   * O id lembrado não é autoridade: `lerCenaAction` responde `null`
   * quando a cena sumiu, foi arquivada ou nunca foi dele — e aí a
   * memória é descartada e a mesa abre como sempre abriu.
   */
  const cenaInicialRef = useRef(cenaInicial);
  cenaInicialRef.current = cenaInicial;
  /** Cena que veio do servidor e ainda não foi conferida (ver `conferirCenaInicial`). */
  const conferirCenaRef = useRef<EstadoCenaVtt>(null);
  const conferirCenaInicialRef = useRef<(sceneId: string) => void>(() => {});
  const relerCenaNaVoltaRef = useRef<(sceneId: string) => void>(() => {});
  const carregarCenaDeEntrada = useCallback(async (): Promise<LeituraDeCena> => {
    const lembrada = ehNarrador ? lerCenaVista(campaignId) : null;
    const doServidor = cenaInicialRef.current;
    if (doServidor && !cenasIniciaisUsadas.has(doServidor)) {
      const r = await Promise.resolve(doServidor).catch(() => null);
      if (r?.ok && r.dados && (!lembrada || r.dados.cena.id === lembrada)) return r;
    }
    if (!ehNarrador) return lerCenaAtiva(campaignId);

    if (lembrada) {
      const r = await lerCenaAction({ campaignId, sceneId: lembrada });
      if (r.ok && r.dados) return r;
      esquecerCenaVista(campaignId);
    }
    return garantirCenaSemente(campaignId);
  }, [campaignId, ehNarrador]);

  useEffect(() => {
    const geracao = ++geracaoCenaRef.current;
    const cancelou = () => geracao !== geracaoCenaRef.current;
    setCenaVisivelId(null);
    setCarregandoCena(true);
    carregarCenaDeEntrada().then((r) => {
      if (cancelou()) return;
      if (!r.ok) { setErroCena(r.erro ?? "Falha ao carregar a cena."); setCarregandoCena(false); return; }
      const promessa = cenaInicialRef.current;
      if (promessa && !cenasIniciaisUsadas.has(promessa)) {
        cenasIniciaisUsadas.add(promessa);
        conferirCenaRef.current = r.dados ?? null;
      }
      setEstadoCena(r.dados ?? null);
      // A trilha vem na MESMA carga (`carregarCenaAtiva`): recarregar a
      // página no meio do combate volta na rodada e janela certas, sem
      // um piscar de "sem combate" antes.
      adotarTrilha(r.dados?.trilha ?? null, true);
      setErroCena(null);
      setCarregandoCena(false);
    }).catch((e) => {
      // Uma Server Action que REJEITA (em vez de devolver `{ok:false}`)
      // nunca deveria travar a tela em "carregando" pra sempre — mesmo
      // sendo um caso inesperado, precisa virar mensagem visível.
      if (cancelou()) return;
      setErroCena(e instanceof Error ? e.message : "Falha inesperada ao carregar a cena.");
      setCarregandoCena(false);
    });
    // Desmontar invalida a geração: uma resposta que chegue depois não
    // escreve num componente que já saiu.
    return () => { geracaoCenaRef.current++; };
  }, [carregarCenaDeEntrada, adotarTrilha]);

  /**
   * ABRIR outra cena — o gesto do catálogo.
   *
   * Não toca no palco: `vtt_campaign_stage` continua onde estava e os
   * jogadores não se movem. Essa é a Fase 2 inteira em uma função, e é
   * a razão de a Fase 1 ter separado as duas colunas.
   *
   * Substituir `estadoCena` basta pra religar a mesa: o efeito do
   * Realtime depende de `estadoCena?.cena.id` e já derruba o canal
   * anterior antes de assinar o novo, e as imagens seguem o mesmo id
   * pelo `useImagensDaCena`.
   */
  const trocarParaCena = useCallback((sceneId: string, opcoes: { lembrar: boolean }) => {
    if (estadoCenaRef.current?.cena.id === sceneId) return;
    const geracao = ++geracaoCenaRef.current;
    setCenaVisivelId(null);
    setCarregandoCena(true);
    setErroCena(null);
    lerCenaAction({ campaignId, sceneId }).then((r) => {
      if (geracao !== geracaoCenaRef.current) return;
      if (!r.ok) { setErroCena(r.erro ?? "Falha ao abrir a cena."); setCarregandoCena(false); return; }
      if (!r.dados) {
        // Sumiu, foi arquivada, ou nunca foi dele — a distinção fica no
        // banco de propósito (ver `carregarCena`). A memória local vai
        // junto: insistir nela na próxima recarga repetiria o erro.
        if (opcoes.lembrar) esquecerCenaVista(campaignId);
        setErroCena("Esta cena não está mais disponível.");
        setCarregandoCena(false);
        return;
      }
      setEstadoCena(r.dados);
      adotarTrilha(r.dados.trilha ?? null, true);
      if (opcoes.lembrar) gravarCenaVista(campaignId, sceneId);
      setCarregandoCena(false);
    }).catch((e) => {
      if (geracao !== geracaoCenaRef.current) return;
      setErroCena(e instanceof Error ? e.message : "Falha inesperada ao abrir a cena.");
      setCarregandoCena(false);
    });
  }, [campaignId, adotarTrilha]);

  /** O gesto do catálogo: abre pro narrador e LEMBRA onde ele estava. */
  const abrirCena = useCallback(
    (sceneId: string) => trocarParaCena(sceneId, { lembrar: true }),
    [trocarParaCena],
  );

  // ── PALCO (fase 3) ───────────────────────────────────────────────
  /**
   * O palco conhecido por este cliente — a cena onde a MESA está.
   *
   * `cenaApresentadaRef` e não `palcoRef` porque `palcoRef` já é outra
   * coisa neste arquivo: o elemento DOM `.rv-palco`. Dois "palcos" a
   * dez linhas um do outro seriam duas coisas sem relação nenhuma
   * dividindo um nome.
   *
   * Ref e não estado: quem apresenta precisa da revisão no INSTANTE do
   * clique, e um estado leria a do render anterior — exatamente o valor
   * velho que `present_vtt_scene` existe pra recusar.
   */
  const cenaApresentadaRef = useRef<{ sceneId: string; revision: number } | null>(null);
  /** Bump = "o catálogo tem um selo velho". Só o narrador se importa. */
  const [versaoPalco, setVersaoPalco] = useState(0);
  /** "O narrador mudou a cena" — some sozinho. */
  const [avisoPalco, setAvisoPalco] = useState<string | null>(null);
  /**
   * TOK-03 — camada do narrador, à la camada GM do Roll20. É um MODO do
   * rail, não um lugar: o mapa é o mesmo, e todo token que o narrador
   * põe enquanto ela está ligada nasce `visivel = false` (TOK-02) — os
   * jogadores não recebem nada, nem pela leitura nem pelo realtime.
   * Trocar um token de camada depois é o clique direito (Ocultar/Revelar
   * com outro nome). Só do narrador, e só nesta tela: não é estado da cena.
   */
  const [camadaNarrador, setCamadaNarrador] = useState(false);
  const camadaNarradorRef = useRef(camadaNarrador);
  useEffect(() => { camadaNarradorRef.current = camadaNarrador; }, [camadaNarrador]);
  const alternarCamadaNarrador = useCallback(() => {
    const ativa = !camadaNarradorRef.current;
    camadaNarradorRef.current = ativa;
    setCamadaNarrador(ativa);
    setAvisoPalco(ativa
      ? "Camada do narrador: o que você puser agora só você vê."
      : "Camada de tokens: o que você puser agora os jogadores veem.");
  }, []);
  /** Rascunho de token novo já na camada certa — vale para N, arrasto da aba Personagens e soltar direto. */
  const naCamadaAtual = useCallback((v: ValoresFormularioToken): ValoresFormularioToken => (
    camadaNarradorRef.current ? { ...v, visivel: false } : v
  ), []);

  /**
   * O que este cliente FAZ quando a mesa muda de cena.
   *
   * Jogador: vai junto. É a fase inteira — chegar na cena nova sem
   * recarregar a página.
   *
   * Narrador: NÃO vai junto. Ele pode estar montando a cena seguinte
   * enquanto apresenta outra, e ser arrastado pelo próprio gesto
   * desfaria a separação que a 0111 construiu. Só o selo do catálogo
   * se atualiza.
   */
  /**
   * Onde EU deveria estar — perguntado ao servidor, nunca calculado
   * aqui.
   *
   * Desde a 0118 a resposta é `atribuição ?? palco`, e essa regra mora
   * no banco. Recalculá-la no navegador seria uma segunda
   * implementação, divergindo no primeiro caso difícil — "fui
   * atribuído e o palco mudou no mesmo segundo". Perguntar custa um
   * round-trip por evento, e esses eventos são raros.
   *
   * O NARRADOR nunca é arrastado: ele pode estar montando a cena
   * seguinte, e ser movido pelo próprio gesto desfaria a separação que
   * a 0111 construiu.
   */
  const reavaliarMinhaCena = useCallback((motivo: string) => {
    if (ehNarrador) return;
    void lerMinhaCenaAction(campaignId).then((r) => {
      if (!r.ok || !r.dados?.sceneId) return;
      const destino = r.dados.sceneId;
      if (estadoCenaRef.current?.cena.id === destino) return;
      // O aviso vem ANTES da carga: a cena nova pode demorar, e trocar
      // o mapa sob os pés de alguém sem dizer por quê é o pior dos dois.
      setAvisoPalco(motivo);
      trocarParaCena(destino, { lembrar: false });
    }).catch(() => { /* a próxima reconexão reconcilia */ });
  }, [campaignId, ehNarrador, trocarParaCena]);

  const aplicarPalco = useCallback((palco: { sceneId: string; revision: number }) => {
    const anterior = cenaApresentadaRef.current;
    // Evento repetido (eco da própria escrita, reconciliação logo após
    // o evento) não é motivo pra reprocessar nada.
    if (anterior && anterior.revision === palco.revision && anterior.sceneId === palco.sceneId) return;
    cenaApresentadaRef.current = palco;
    setVersaoPalco((v) => v + 1);
    // O palco ter mudado NÃO significa que este jogador se move: ele
    // pode estar atribuído a outra cena. Quem decide é o servidor.
    reavaliarMinhaCena("O narrador mudou a cena.");
  }, [reavaliarMinhaCena]);

  /**
   * A cena que o narrador estava olhando foi arquivada ou excluída.
   *
   * Ficar nela seria pior que sair: excluída, ela não existe mais;
   * arquivada, o gatilho da 0115 recusa toda escrita, e as ferramentas
   * responderiam "restaure antes de editar" a cada gesto sem que nada
   * na tela explicasse o motivo.
   *
   * O destino é o PALCO — a cena que a mesa está usando é o lugar
   * seguro por definição, e é onde ele estaria se nunca tivesse aberto
   * o catálogo. A memória local vai junto: insistir na cena que acabou
   * de sair de uso repetiria o problema na próxima recarga.
   */
  const aoCenaSairDeUso = useCallback((sceneId: string) => {
    if (estadoCenaRef.current?.cena.id !== sceneId) return;
    esquecerCenaVista(campaignId);
    const destino = cenaApresentadaRef.current?.sceneId;
    if (destino && destino !== sceneId) {
      trocarParaCena(destino, { lembrar: false });
      return;
    }
    // Sem palco conhecido (campanha que nunca apresentou): relê o
    // caminho de entrada, que sabe escolher sozinho.
    void lerCenaApresentadaAction(campaignId).then((r) => {
      if (r.ok && r.dados) {
        setEstadoCena(r.dados);
        adotarTrilha(r.dados.trilha ?? null, true);
      }
    }).catch(() => { /* a mensagem de erro da própria escrita já está na janela */ });
  }, [campaignId, trocarParaCena, adotarTrilha]);

  useEffect(() => {
    if (!avisoPalco) return;
    const t = setTimeout(() => setAvisoPalco(null), 5000);
    return () => clearTimeout(t);
  }, [avisoPalco]);

  useEffect(() => {
    return subscribeToVttPalco({
      campaignId,
      onPalco: aplicarPalco,
      /**
       * Toda vez que a inscrição (re)estabelece — inclusive a primeira.
       *
       * O canal não guarda histórico: quem ficou offline não recebe o
       * que perdeu, e voltaria a jogar numa cena que a mesa abandonou
       * há dez minutos, sem nada na tela denunciando isso. Reler o
       * palco é a única reconciliação possível.
       */
      onReconectado: () => {
        void lerDaMesa(campaignId, "palco")
          .then((r) => { if (r.ok && r.dados) aplicarPalco(r.dados); })
          .catch(() => { /* a próxima reconexão tenta de novo */ });
      },
    });
  }, [campaignId, aplicarPalco]);

  /**
   * As ATRIBUIÇÕES individuais (0118).
   *
   * Canal separado do palco porque são fatos diferentes: o palco move a
   * mesa, a atribuição move UMA pessoa. Para o jogador, a RLS garante
   * que só a própria linha chega — então qualquer evento aqui é sobre
   * ele. Para o narrador, chegam todas, e servem aos indicadores.
   */
  useEffect(() => {
    return subscribeToVttAtribuicoes({
      campaignId,
      onAtribuicoesMudaram: () => {
        setVersaoPalco((v) => v + 1); // o catálogo mostra quem está onde
        reavaliarMinhaCena("O narrador levou você para outra cena.");
      },
      onReconectado: () => {
        // Reconciliação: quem ficou offline pode ter sido movido sem
        // receber o evento, e continuaria numa cena que já não é a dele.
        setVersaoPalco((v) => v + 1);
        reavaliarMinhaCena("O narrador levou você para outra cena.");
      },
    });
  }, [campaignId, reavaliarMinhaCena]);

  // ── Fonte canônica ────────────────────────────────────────────────
  // `estadoCena.tokens` (persistido) é a ÚNICA fonte da lista de
  // tokens depois do carregamento. Identidade é sempre `vtt_tokens.id`
  // — não existe mais "id demo" pra rotear/casar nada.
  //
  // Visibilidade pro jogador já é filtrada no SERVIDOR (RLS
  // `vtt_tokens_select`, migration 0065: `visivel or is_campaign_owner`)
  // — uma linha oculta nem chega em `estadoCena.tokens` pra um jogador,
  // então não há filtro de visibilidade a refazer aqui.
  /** As magias que duram e foram lançadas sem combate. */
  const registrarMagiaForaRef = useRef<(c: Comando) => void>(() => {});
  const magiasFora = useEfeitosFora({ campaignId, sceneId: estadoCena?.cena.id ?? null, emCombate: !!trilha || carregandoCena, usuarioId, condicoesDe: ehNarrador ? (id) => estadoCena?.tokens.find((t) => t.id === id)?.condicoes ?? null : null, registrar: (c) => registrarMagiaForaRef.current(c), onErro: setErroAcao });
  // A Barreira barra o passo e a vista enquanto a magia vale.
  const linhasDeBarreira = JSON.stringify((trilha?.efeitos ?? magiasFora.efeitos).flatMap((e) => (ehBarreira(e) && e.lugar ? [{ id: `magia:${e.id}`, pontos: linhasDaBarreira(e.lugar) }] : [])));
  const paredesMagicas = useMemo<ParedeCena[]>(() => (JSON.parse(linhasDeBarreira) as { id: string; pontos: PontoAxial[] }[]).filter((b) => b.pontos.length > 1)
    .map((b) => ({ ...b, sceneId: "", tipo: "parede", bloqueiaMovimento: true, revision: 0 })), [linhasDeBarreira]);
  const paredesCena = useParedesDaCena(campaignId, estadoCena?.cena.id ?? null, estadoCena?.inicial ?? null, paredesMagicas);
  const mudarClima = useCallback((campos: Partial<ClimaDaCena>) => {
    const a = atmosferaRef.current;
    void gravarAtmosferaRef.current({ ...a, clima: { ...a.clima, ...campos } }).then((ok) => { if (!ok) setErroAcao("Não foi possível salvar o clima da cena."); });
  }, []);
  const executarComandoRef = useRef<(cmd: Comando) => void>(() => {});
  const cobrindoSalas = ferramenta === "ambiente" && painelAmbiente === "cobertas";
  const climaCena = useClimaDaCena({ valor: atmosfera.clima, paredes: paredesCena.paredes, cobrindo: cobrindoSalas, mudar: mudarClima });
  const frestas = useMemo(() => acharFrestas(paredesCena.paredes), [paredesCena.paredes]);
  const frestaDaVez = frestas.length ? Math.min(frestaAtual, frestas.length - 1) : 0;
  // Fechar o Montar leva junto o Conferir: Planta e olho de teste não ficam na mesa.
  useEffect(() => {
    if (ehNarrador && (ferramenta === "terreno" || ferramenta === "objetos")) return;
    setConferirAberto(false);
    setPlantaLigada(false);
    setOlhoLigado(false);
    setOlhoTeste(null);
  }, [ehNarrador, ferramenta]);
  // ── Visão (por cena) ─────────────────────────────────────────────
  // Jogador vê pelos próprios tokens; tokens fora da vista nem chegam ao
  // mapa, ao cartão ou à trilha. Narrador vê tudo, com sombra no que
  // nenhum PJ vê, ou "vê como" um personagem. Durante o arrasto a
  // visão não muda; solto o token, ela anda junto com ele.
  const [verComoId, setVerComoId] = useState<string | null>(null);
  const [chipVisao, setChipVisao] = useState<HTMLButtonElement | null>(null);
  const [menuVisaoAberto, setMenuVisaoAberto] = useState(false);
  /** Objetos que o narrador marcou como "Bloqueia a visão". Porta e janela abertas deixam ver; escondido, o jogador nem sabe dele. */
  const bordasOpacas = useMemo(
    () => (estadoCena?.objetos ?? [])
      .filter((o) => atmosfera.opacos.includes(o.id) && o.visivel && !((o.preset === "porta" || o.preset === "janela") && !o.bloqueiaMovimento))
      .flatMap((o) => bordaDoObjeto(o.celulas, o.deslocamento)),
    [estadoCena?.objetos, atmosfera.opacos],
  );
  const segmentosVisao = useMemo(
    () => [...segmentosQueTapam(paredesCena.paredes, paredesCena.aberturas), ...segmentosQueTapam(paredesMagicas), ...bordasOpacas],
    [paredesCena.paredes, paredesCena.aberturas, paredesMagicas, bordasOpacas],
  );
  const segmentosDoAr = useMemo(() => [...segmentosQueTapam(paredesCena.paredes, paredesCena.aberturas, aberturaDeixaFumaca), ...segmentosQueTapam(paredesMagicas)], [paredesCena.paredes, paredesCena.aberturas, paredesMagicas]);
  // Fumaça e névoa: o que está no ar e quanto cada token enxerga nelas.
  const areasDaAtmosfera = useAreasNoAr(estadoCena?.areas, estadoCena?.tokens, atmosfera.efeitos, usaGrade);
  // A Granada de Fumaça usa a mesma fumaça do Ambiente, pelo tempo que a trilha marca.
  const granadasNoAr = JSON.stringify((trilha?.efeitos ?? []).flatMap((e) => (e.magia === FUMACA && e.lugar ? [{ id: `fumaca:${e.id}`, c: e.lugar.c, raio: e.lugar.tam }] : [])));
  const areasNoAr = useMemo<readonly AreaNaMesa[]>(() => {
    const granadas = JSON.parse(granadasNoAr) as { id: string; c: PontoAxial; raio: number }[];
    return !granadas.length ? areasDaAtmosfera : [...areasDaAtmosfera, ...granadas.map((g): AreaNaMesa => ({ id: g.id, visivel: true, efeito: { tipo: "fumaca", rodadas: null, desde: null }, params: { tipo: "esfera", origem: g.c, raioM: g.raio, alturaM: null, nivelOrigemM: null } }))];
  }, [areasDaAtmosfera, granadasNoAr]);
  const ar = useNevoaDaCena({
    areas: areasNoAr, atmosfera, clima: climaCena.clima, cobertas: climaCena.cobertas,
    paredes: paredesCena.paredes, aberturas: paredesCena.aberturas,
  });
  const verComo = paredesCena.visaoLigada && ehNarrador && verComoId
    ? (estadoCena?.tokens ?? []).find((t) => t.id === verComoId) ?? null : null;
  // Jogador: até a primeira leitura das paredes chegar, não se sabe se a
  // visão está ligada — fica tudo escuro, só os próprios tokens à vista.
  const aguardandoVisao = !ehNarrador && !paredesCena.carregado;
  const visaoAtiva = paredesCena.visaoLigada || aguardandoVisao;
  const vistaDeJogador = visaoAtiva && (!ehNarrador || verComo !== null);
  /** Em Sessão na Trama, o operador vê o que o resto do grupo vê, mais a câmera que controla. */
  const [olharDaTrama, setOlharDaTrama] = useState<OlharDaTrama | null>(null);
  const fontesVisao = useMemo(() => {
    if (!visaoAtiva) return null;
    const todos = estadoCena?.tokens ?? [];
    if (verComo) return [verComo];
    if (ehNarrador) return todos.filter((t) => t.lado === "pj");
    if (olharDaTrama?.conectados.length) return todos.filter((t) => t.lado === "pj" && !olharDaTrama.conectados.includes(t.id));
    return todos.filter((t) => t.podeControlar === true || (!!t.characterId && controlledCharacterIds.includes(t.characterId)));
  }, [visaoAtiva, estadoCena?.tokens, verComo, ehNarrador, controlledCharacterIds, olharDaTrama]);
  // ── Luz (por cena) ───────────────────────────────────────────────
  const gravarLuz = useCallback(async (luz: LuzDaCena) => {
    if (!await gravarAtmosferaRef.current({ ...atmosferaRef.current, luz })) setErroAcao("Não foi possível salvar a luz da cena.");
  }, []);
  const luzCena = useLuzDaCena({
    cenaId: estadoCena?.cena.id, valor: atmosfera.luz, paredes: paredesCena.paredes, aberturas: paredesCena.aberturas,
    tokens: estadoCena?.tokens, movimentos: movimentosVisuais, aberta: ferramenta === "luz" && ehNarrador, autorId: usuarioId ?? "",
    ler: () => atmosferaRef.current.luz, gravar: gravarLuz, registrar: (c) => executarComandoRef.current(c),
  });
  const { lanternas, reler: relerLanternas } = useLanternas(campaignId, estadoCena?.tokens);
  /** A luz só decide o que se vê com a visão ligada; fora dela, é só aparência. */
  const luzNaVista = vistaDeJogador && luzCena.il.emUso ? luzCena.il : null;
  const veNoEscuro = atmosfera.luz.veNoEscuro;
  /** O que a conta da visão usa: nada enquanto se espera a leitura. */
  const fontesCalculo = aguardandoVisao ? SEM_FONTES : fontesVisao;
  const lugaresDaLuz = useLugarDaLuz(fontesCalculo, movimentosVisuais);
  const lugaresExatosRef = useRef<ReadonlyMap<string, Hex>>(new Map());
  const celulasEmMovimento = usePosicoesEmMovimento(
    movimentosVisuais, visaoAtiva, (id, movementId, destino) => onAnimacaoConcluidaRef.current(id, movementId, destino), lugaresDaLuz, lugaresExatosRef,
  );
  /** De onde o token vê (e é visto) agora: onde está a luz dele, a célula por onde passa, ou a posição salva. */
  const lugarNaVisao = useCallback((t: { id: string; q: number; r: number; offsetQ: number; offsetR: number }) => {
    const luz = lugaresDaLuz.get(t.id);
    if (luz) return luz;
    const mov = movimentosVisuais.get(t.id);
    return mov ? celulasEmMovimento.get(t.id) ?? mov.rota[0] : { q: t.q + t.offsetQ, r: t.r + t.offsetR };
  }, [lugaresDaLuz, movimentosVisuais, celulasEmMovimento]);
  const camerasVistas = useMemo(() => (vistaDeJogador && !aguardandoVisao ? olharDaTrama?.cameras ?? [] : []).map((c) => ({ ...c, de: paraMundo(c.p) })), [vistaDeJogador, aguardandoVisao, olharDaTrama]);
  /** Este ponto do mundo aparece em alguma câmera? */
  const vePelaCamera = useCallback((p: { x: number; y: number }, comLuzPropria = false) => camerasVistas.some((c) => naCamera(c.de, c.dir, p) && seVe(c.de, p, segmentosVisao)
    && (comLuzPropria || !luzNaVista || luzDeixaVer(luzNaVista, [{ de: c.de, veNoEscuro: false }], p, segmentosVisao))), [camerasVistas, segmentosVisao, luzNaVista]);
  const tokensVistosDePerto = useMemo(() => {
    if (!vistaDeJogador || !fontesVisao) return null;
    if (aguardandoVisao) return { ids: new Set(fontesVisao.map((t) => t.id)), parciais: SEM_IDS, sumidos: SEM_IDS };
    const comCentro = (t: { id: string; q: number; r: number; offsetQ: number; offsetR: number }) =>
      ({ id: t.id, centro: paraMundo(lugarNaVisao(t)) });
    const fontes = fontesVisao.flatMap((t) => {
      const de = lugaresDaLuz.get(t.id)?.saindoDe;
      return de ? [comCentro(t), { id: t.id, centro: paraMundo(de) }] : [comCentro(t)];
    });
    const ids = alvosVistos(fontes, (estadoCena?.tokens ?? []).map(comCentro), segmentosVisao);
    if (luzNaVista) {
      // No escuro ninguém aparece — a não ser de perto, ou carregando luz.
      const olhos = fontes.map((f) => ({ de: f.centro, veNoEscuro: veNoEscuro.includes(f.id) })), meus = new Set(fontesVisao.map((t) => t.id));
      for (const t of estadoCena?.tokens ?? [])
        if (ids.has(t.id) && !meus.has(t.id) && !levaLuz(luzNaVista, t.id) && !luzDeixaVer(luzNaVista, olhos, comCentro(t).centro, segmentosVisao)) ids.delete(t.id);
    }
    if (!ar.temFumaca && !ar.temBancos) return { ids, parciais: SEM_IDS, sumidos: SEM_IDS };
    // O que as paredes deixam ver ainda passa pela fumaça e pela névoa.
    const proprios = new Set(fontesVisao.map((t) => t.id)), parciais = new Set<string>(), sumidos = new Set<string>();
    const quanto = quantoSeVeDeCada(fontes.map((f) => ar.olharDe({ id: f.id, de: f.centro })), (estadoCena?.tokens ?? []).filter((t) => ids.has(t.id) && !proprios.has(t.id)).map((t) => {
      const corpo = corpoDoToken(lugarNaVisao(t), pegadaDoBruto(t));
      return { ...comCentro(t), disco: paraMundo(corpo.centro), raioM: corpo.raio };
    }), segmentosVisao);
    for (const [id, q] of quanto) {
      if (q === 2) continue;
      (q ? parciais : sumidos).add(id);
      if (!q) ids.delete(id);
    }
    return { ids, parciais, sumidos };
  }, [vistaDeJogador, fontesVisao, aguardandoVisao, estadoCena?.tokens, segmentosVisao, lugarNaVisao, lugaresDaLuz, ar.temFumaca, ar.temBancos, ar.olharDe, luzNaVista, veNoEscuro]);
  const tokensVistos = useMemo(() => {
    if (!tokensVistosDePerto || !camerasVistas.length) return tokensVistosDePerto;
    const filmados = (estadoCena?.tokens ?? []).filter((t) => vePelaCamera(paraMundo(lugarNaVisao(t)), !!luzNaVista && levaLuz(luzNaVista, t.id))).map((t) => t.id);
    if (!filmados.length) return tokensVistosDePerto;
    const { ids, parciais, sumidos } = tokensVistosDePerto, sem = (s: ReadonlySet<string>) => new Set([...s].filter((id) => !filmados.includes(id)));
    return { ids: new Set([...ids, ...filmados]), parciais: sem(parciais), sumidos: sem(sumidos) };
  }, [tokensVistosDePerto, camerasVistas, estadoCena?.tokens, vePelaCamera, lugarNaVisao, luzNaVista]);
  // Quem vê quem: só o narrador vendo tudo, com Selecionar na mão. Lembrado neste navegador.
  const [quemVeLigado, setQuemVeLigado] = useState(false);
  const [apontadoNoMenu, setApontadoNoMenu] = useState<string | null>(null);
  useEffect(() => {
    try { setQuemVeLigado(window.localStorage.getItem(CHAVE_QUEM_VE) === "ligado"); } catch { /* sem storage: começa desligado */ }
  }, []);
  const alternarQuemVe = () => {
    setQuemVeLigado(!quemVeLigado);
    try { window.localStorage.setItem(CHAVE_QUEM_VE, quemVeLigado ? "desligado" : "ligado"); } catch { /* sem storage: vale até recarregar */ }
  };
  const quemVeAtivo = quemVeLigado && ehNarrador && paredesCena.visaoLigada && !verComo && ferramentaDoMapa === "interagir";
  const cenaDeQuemVe = useMemo(() => !quemVeAtivo ? null : {
    segmentos: segmentosVisao, portas: portasFechadas(paredesCena.paredes, paredesCena.aberturas),
    il: luzCena.il.emUso ? luzCena.il : null, veNoEscuro, olharDe: ar.olharDe,
  }, [quemVeAtivo, segmentosVisao, paredesCena.paredes, paredesCena.aberturas, luzCena.il, veNoEscuro, ar.olharDe]);
  const tokensDeQuemVe = useMemo(() => !quemVeAtivo ? [] : (estadoCena?.tokens ?? []).map((t) => {
    const lugar = lugarNaVisao(t), corpo = corpoDoToken(lugar, pegadaDoBruto(t));
    return { id: t.id, nome: t.nome, sigla: t.sigla, pj: t.lado === "pj", oculto: !t.visivel, centro: paraMundo(lugar), disco: paraMundo(corpo.centro), raioM: corpo.raio };
  }), [quemVeAtivo, estadoCena?.tokens, lugarNaVisao]);
  // Última posição: o inimigo que sai de vista deixa uma marca. Cada jogador
  // guarda a do que os próprios personagens viram; o narrador, a de cada personagem.
  const cenaObservada = useMemo((): CenaObservada | null => {
    if (!paredesCena.visaoLigada || !paredesCena.carregado || !fontesVisao) return null;
    const todos = estadoCena?.tokens ?? [], meus = new Set(ehNarrador ? [] : fontesVisao.map((t) => t.id));
    const vista: CenaDaVista = { segmentos: segmentosVisao, portas: [], il: luzCena.il.emUso ? luzCena.il : null, veNoEscuro, olharDe: ar.olharDe };
    const veDe = (quem: typeof todos) => {
      const olhos = quem.flatMap((t) => {
        const de = lugaresDaLuz.get(t.id)?.saindoDe;
        return [lugarNaVisao(t), ...(de ? [de] : [])].map((l) => ({ id: t.id, centro: paraMundo(l) }));
      });
      return (a: { id: string; oculto: boolean; centro: { x: number; y: number }; disco: { x: number; y: number }; raioM: number }) => olhos.some((o) => comoVe(o, a, vista).motivo === "ve");
    };
    const vePonto = (ve: ReturnType<typeof veDe>) => (p: { x: number; y: number }) => ve({ id: "", oculto: false, centro: p, disco: p, raioM: 0.5 });
    const escondidos = new Set(todos.filter((t) => !t.visivel).map((t) => t.id));
    const observadores: Observador[] = ehNarrador
      ? todos.filter((t) => t.lado === "pj").map((t) => { const ve = veDe([t]); return { id: t.id, veToken: (a) => ve({ ...a, oculto: escondidos.has(a.id) }), vePonto: vePonto(ve) }; })
      : [{ id: "eu", veToken: (a) => !!tokensVistos?.ids.has(a.id), vePonto: vePonto(veDe(fontesVisao)) }];
    const alvos: AlvoNaCena[] = todos.filter((t) => t.lado !== "pj" && !meus.has(t.id)).map((t) => {
      const lugar = lugarNaVisao(t), corpo = corpoDoToken(!usaGrade && movimentosVisuais.has(t.id) ? lugaresExatosRef.current.get(t.id) ?? lugar : lugar, pegadaDoBruto(t));
      return { id: t.id, nome: t.nome, sigla: t.sigla || t.nome.slice(0, 2).toUpperCase(), centro: paraMundo(lugar), disco: paraMundo(corpo.centro), raioM: corpo.raio };
    });
    // Porta secreta fica de fora: a marca longe dela entregaria onde está.
    const portas = portasNoMapa(paredesCena.paredes, paredesCena.aberturas).filter((p) => p.abertura.estado !== "secreta").map((p) => paraMundo(p.centro));
    return { observadores, alvos, portas };
  }, [paredesCena.visaoLigada, paredesCena.carregado, paredesCena.paredes, paredesCena.aberturas, fontesVisao, estadoCena?.tokens, ehNarrador, segmentosVisao, luzCena.il, veNoEscuro, ar.olharDe, lugaresDaLuz, lugarNaVisao, tokensVistos, usaGrade, movimentosVisuais]);
  const ultimaPosicao = useUltimaPosicao(
    usuarioId && estadoCena ? `rv-ultima-posicao:${estadoCena.cena.id}:${usuarioId}` : null, cenaObservada, paredesCena.versaoEsquecida,
  );
  const maoNaUltimaPosicao = ultimaPosicao.naMao;
  const marcasUltimaPosicao = !atmosfera.ultimaPosicao || !cenaObservada ? null
    : !ehNarrador ? ultimaPosicao.porOlhar.get("eu") : verComo ? ultimaPosicao.porOlhar.get(verComo.id) : ferramentaDoMapa === "interagir" ? ultimaPosicao.daMesa : null;
  const ultimaPosicaoNoMapa = useMemo(() => {
    if (!marcasUltimaPosicao?.length) return null;
    const porId = new Map((estadoCena?.tokens ?? []).map((t) => [t.id, t]));
    return { soComMouse: !vistaDeJogador, marcas: marcasUltimaPosicao.map((m) => { const t = porId.get(m.id); return { ...m, retrato: t ? tokenApresentacaoDe(t, imgs.urls).retrato ?? null : null }; }) };
  }, [marcasUltimaPosicao, vistaDeJogador, estadoCena?.tokens, imgs.urls]);
  const alternarUltimaPosicao = () => {
    const a = atmosferaRef.current;
    void gravarAtmosferaRef.current({ ...a, ultimaPosicao: !a.ultimaPosicao }).then((ok) => { if (!ok) setErroAcao("Não foi possível salvar a última posição."); });
  };
  // Ver como some junto com a visão ou com o token.
  useEffect(() => {
    if (verComoId && !verComo) setVerComoId(null);
  }, [verComoId, verComo]);
  // Área explorada: o que as fontes veem entra para o grupo, inclusive o
  // que só se viu de passagem. Manda em lotes, no máximo um a cada 800 ms.
  const larguraCena = estadoCena?.cena.largura ?? 0;
  const alturaCena = estadoCena?.cena.altura ?? 0;
  const celulasCena = useMemo(() => celulasDaCena(larguraCena, alturaCena), [larguraCena, alturaCena]);
  const caixaCena = useMemo(() => caixaDasCelulas(celulasCena), [celulasCena]);
  const chaveFontes = (fontesCalculo ?? []).map((t) => { const l = lugarNaVisao(t); return `${l.q},${l.r},${t.id}`; }).join(";");
  const fontesNoMundo = useMemo(() => chaveFontes ? chaveFontes.split(";").map((k) => {
    const [q, r, id] = k.split(",");
    return { id, de: paraMundo({ q: Number(q), r: Number(r) }) };
  }) : [], [chaveFontes]);
  /** Das células à vista, as que a luz deixa ver. */
  const comLuz = useCallback((celulas: Iterable<string>, olhos: readonly { id: string; de: { x: number; y: number } }[]) => {
    if (!luzNaVista) return celulas;
    const deles = olhos.map((o) => ({ de: o.de, veNoEscuro: veNoEscuro.includes(o.id) }));
    return [...celulas].filter((k) => { const [q, r] = k.split(",").map(Number); return luzDeixaVer(luzNaVista, deles, paraMundo({ q, r }), segmentosVisao); });
  }, [luzNaVista, veNoEscuro, segmentosVisao]);
  /** O que as fontes veem agora, como "q,r" — para o ruído; o explorado usa a mesma conta. */
  const celulasVistasAgora = useMemo(() => {
    if (!fontesNoMundo.length || !celulasCena.length) return null;
    const teto = tetoDaNevoa(new Map(fontesNoMundo.map((f) => [f.de, ar.olharDe(f)])));
    return new Set(comLuz(celulasVistas(fontesNoMundo.map((f) => f.de), celulasCena, segmentosVisao, caixaCena, teto), fontesNoMundo));
  }, [fontesNoMundo, celulasCena, caixaCena, segmentosVisao, ar.olharDe, comLuz]);
  const pingsNoEscuro = vistaDeJogador ? celulasVistasAgora : null;
  const marcarExplorado = paredesCena.marcarExplorado;
  // Depois de "esquecer", o que os personagens veem agora volta na hora.
  const exploradoVazio = paredesCena.explorado.size === 0;
  const aExplorarRef = useRef({ celulas: new Set<string>(), passagem: [] as { id: string; hex: Hex }[], espera: 0 });
  useEffect(() => () => {
    window.clearTimeout(aExplorarRef.current.espera);
    aExplorarRef.current = { celulas: new Set(), passagem: [], espera: 0 };
  }, [marcarExplorado]);
  const mandarExplorado = useCallback(() => {
    const lote = aExplorarRef.current;
    if (lote.espera) return;
    lote.espera = window.setTimeout(() => {
      lote.espera = 0;
      const celulas = new Set(lote.celulas);
      if (lote.passagem.length) {
        const olhos = lote.passagem.map(({ id, hex }) => ({ id, de: paraMundo(hex) })), olhares = new Map(olhos.map((o) => [o.de, ar.olharDe(o)] as const));
        for (const k of comLuz(celulasVistas([...olhares.keys()], celulasCena, segmentosVisao, caixaCena, tetoDaNevoa(olhares)), olhos)) celulas.add(k);
      }
      lote.celulas.clear();
      lote.passagem = [];
      void marcarExplorado([...celulas]);
    }, 800); // depois de a luz assentar: até lá, o rastro dela segura o que se viu
  }, [marcarExplorado, celulasCena, segmentosVisao, caixaCena, ar.olharDe, comLuz]);
  useEffect(() => {
    if (!celulasVistasAgora) return;
    for (const k of celulasVistasAgora) aExplorarRef.current.celulas.add(k);
    mandarExplorado();
  }, [celulasVistasAgora, mandarExplorado, exploradoVazio]);
  // A luz corre até o destino sem parar em cada célula; o que se viu do
  // caminho entra no explorado.
  // Só de movimento feito: um token ainda na mão não conta.
  const passagensRef = useRef(new Map<string, string>());
  useEffect(() => {
    const vistas = passagensRef.current;
    for (const id of [...vistas.keys()]) if (!movimentosVisuais.has(id)) vistas.delete(id);
    for (const { id } of fontesCalculo ?? []) {
      const mov = movimentosVisuais.get(id);
      if (!mov || mov.mola?.aoVivo || vistas.get(id) === mov.movementId) continue;
      vistas.set(id, mov.movementId);
      if (mov.rota.length < 3) continue;
      aExplorarRef.current.passagem.push(...mov.rota.slice(1, -1).map((hex) => ({ id, hex })));
      mandarExplorado();
    }
  }, [movimentosVisuais, fontesCalculo, mandarExplorado]);

  // Portas no jogo: o jogador só vê as que alguém do grupo vê ou já viu,
  // e nunca as secretas. O narrador vê todas.
  const portasCena = useMemo(() => portasNoMapa(paredesCena.paredes, paredesCena.aberturas), [paredesCena.paredes, paredesCena.aberturas]);
  /** O que está à vista agora ou já foi visto, entre portas e outros lugares do mapa. */
  const soVistos = useMemo(() => {
    if (!fontesCalculo || !vistaDeJogador) return null;
    const olhares = new Map(fontesNoMundo.map((f) => [f.de, { ...ar.olharDe(f), noEscuro: veNoEscuro.includes(f.id) }]));
    return <T extends { lados: readonly { x: number; y: number }[] }>(lugares: readonly T[]) => {
      const deles = new Set(portasVistas(fontesNoMundo.map((f) => f.de), lugares, segmentosVisao, paredesCena.explorado,
        ar.temBancos || luzNaVista ? (de, alvo) => (!ar.temBancos || alcancaNaNevoa(de, alvo, olhares.get(de)?.bancos ?? []))
          && (!luzNaVista || luzDeixaVer(luzNaVista, [{ de, veNoEscuro: !!olhares.get(de)?.noEscuro }], alvo, segmentosVisao)) : undefined));
      return lugares.filter((l) => deles.has(l) || l.lados.some((p) => vePelaCamera(p)));
    };
  }, [vistaDeJogador, fontesCalculo, segmentosVisao, paredesCena.explorado, fontesNoMundo, ar.temBancos, ar.olharDe, luzNaVista, veNoEscuro, vePelaCamera]);
  const portasMostradas = useMemo(() => {
    const semSecretas = vistaDeJogador || !ehNarrador ? portasCena.filter((p) => p.abertura.estado !== "secreta") : portasCena;
    return soVistos ? soVistos(semSecretas) : semSecretas;
  }, [portasCena, vistaDeJogador, ehNarrador, soVistos]);
  // Grupo nunca se perde: os outros PJs aparecem mesmo fora da vista.
  const aliadosVisao = useMemo(() => {
    if (!fontesVisao || !vistaDeJogador) return null;
    const proprios = new Set(fontesVisao.map((t) => t.id));
    return (estadoCena?.tokens ?? [])
      .filter((t) => t.lado === "pj" && !proprios.has(t.id))
      .map((t) => ({
        id: t.id, nome: t.nome, sigla: t.sigla || t.nome.slice(0, 2).toUpperCase(),
        pos: { q: t.q + t.offsetQ, r: t.r + t.offsetR },
      }));
  }, [fontesVisao, vistaDeJogador, estadoCena?.tokens]);
  const tokensAcimaDoEscuro = useMemo(
    () => new Set([...(vistaDeJogador ? fontesVisao ?? [] : []), ...(aliadosVisao ?? [])].map((t) => t.id)),
    [vistaDeJogador, fontesVisao, aliadosVisao],
  );
  /** Onde a luz pode ser presa: o corpo de cada token. */
  const comFerramentaLuz = ferramenta === "luz" && ehNarrador;
  const tokensParaLuz = useMemo(() => comFerramentaLuz ? (estadoCena?.tokens ?? []).map((t) => {
    const corpo = corpoDoToken({ q: t.q + t.offsetQ, r: t.r + t.offsetR }, pegadaDoBruto(t));
    return { id: t.id, nome: t.nome, centro: paraMundo(corpo.centro), raio: corpo.raio * METRO };
  }) : [], [comFerramentaLuz, estadoCena?.tokens]);
  const cobertasNoMapa = useMemo(
    () => climaCena.cobertas.flatMap((s) => [s.contorno, ...s.furos]).map((c) => c.map((p) => ({ x: p.x * TAM, y: p.y * TAM }))),
    [climaCena.cobertas],
  );
  const cenaDoClima = estadoCena?.cena.id;
  const climaNoMapaHex = useMemo(
    () => cenaDoClima ? { cenaId: cenaDoClima, clima: climaCena.clima, cobertas: cobertasNoMapa, vista: null } : null,
    [cenaDoClima, climaCena.clima, cobertasNoMapa],
  );
  const [menuPorta, setMenuPorta] = useState<{ id: string; x: number; y: number } | null>(null);

  // Esc volta a ver tudo — em captura, antes de quem fecha ferramentas.
  useEffect(() => {
    if (!verComoId) return;
    const ouvir = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[aria-modal="true"], .da-janela, [data-testid="acesso-cartao"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setVerComoId(null);
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [verComoId]);

  const tokensApresentacao = useMemo(
    // `(t) => …` e não `map(tokenApresentacaoDe)`: passar a função nua
    // entregaria o ÍNDICE do `map` no segundo parâmetro, que agora é o
    // mapa de URLs assinadas.
    () => (estadoCena?.tokens ?? [])
      .filter((t) => !tokensVistos || tokensVistos.ids.has(t.id) || t.lado === "pj")
      .map((t) => tokenApresentacaoDe(t, imgs.urls)),
    [estadoCena, imgs.urls, tokensVistos],
  );
  const tokenPorId = useMemo(() => new Map(tokensApresentacao.map((t) => [t.id, t])), [tokensApresentacao]);
  const idsTargetsVisiveis = useMemo(() => new Set(tokenPorId.keys()), [tokenPorId]);
  const targets = useTargets(campaignId, estadoCena?.cena.id ?? null, usuarioId, idsTargetsVisiveis);
  // Os outros tokens vão sem a distância, para a ficha não se redesenhar a cada passo no mapa.
  const meusAlvos = useMemo(() => [...targets.meus.flatMap(id => {
    const t = tokenPorId.get(id);
    if (!t) return [];
    const celulas = (x: typeof t) => projetarPegada(x.pos, pegadaEfetiva({ categoria: x.tamanho, orientacao: x.orientacao, pegadaPersonalizada: x.pegadaPersonalizada }));
    const distancias = Object.fromEntries(tokensApresentacao.filter((x) => x.podeControlar && x.characterId && x.id !== id)
      .map((x) => [x.id, usaGrade ? distanciaEntrePegadas(celulas(x), celulas(t)) : distanciaEntreCorpos(corpoDe(x), corpoDe(t))]));
    return [{ tokenId: id, marcado: true, characterId: t.characterId ?? null, nome: t.nome, lado: t.lado, retrato: t.retrato ?? null, sigla: t.sigla, distancias }];
  }), ...tokensApresentacao.filter((t) => !targets.meus.includes(t.id)).map((t) => ({ tokenId: t.id, marcado: false, characterId: t.characterId ?? null, nome: t.nome, lado: t.lado }))], [targets.meus, tokenPorId, tokensApresentacao, usaGrade]);
  /**
   * Objetos PERSISTIDOS no formato que a camada de mapa já desenha
   * (sombra, faces, rachadura de dano, hint) — reaproveitar aquele
   * renderizador evita um segundo desenho paralelo que divergiria.
   * Uma cena sem objeto nenhum simplesmente não desenha objeto nenhum
   * — nada de conteúdo decorativo pra preencher o vazio.
   */
  const objetosDesenhaveis = useMemo<ObjetoCena[]>(() => {
    const persistidos = estadoCena?.objetos ?? [];
    return persistidos.map((o) => {
      const preset = PRESETS_OBJETO[o.preset] ?? PRESETS_OBJETO.personalizado;
      return {
        id: o.id,
        nome: o.nome,
        celulas: destinoObjeto?.id === o.id ? destinoObjeto.celulas : o.celulas,
        rotacao: destinoObjeto?.id === o.id ? destinoObjeto.rotacao : o.rotacao,
        travado: o.travado,
        deslocamento: destinoObjeto?.id === o.id ? destinoObjeto.deslocamento : o.deslocamento,
        // Cobertura/categoria são informativas; sem valor definido, cai
        // no padrão do preset só pra ter o que desenhar e rotular.
        grau: (o.grauCobertura ?? preset.grauCobertura ?? "parcial") as ObjetoCena["grau"],
        categoria: (o.categoria ?? preset.categoria ?? "media") as ObjetoCena["categoria"],
        pd: o.pd,
        pdMax: o.pdMax,
        tipo: preset.aparencia,
        preset: o.preset,
        aberta: !o.bloqueiaMovimento,
        trancada: o.trancada,
      };
    });
  }, [estadoCena?.objetos, destinoObjeto]);

  // `carregandoCena`/`erroCena`, quando `estadoCena` já é garantido
  // não-nulo — mas o hook roda incondicionalmente a cada render, então
  // precisa de ALGUM valor tipável enquanto ainda carrega.
  const cenaExibida: CenaMapa = useMemo(() => ({
    nome: estadoCena?.cena.nome ?? "",
    largura: estadoCena?.cena.largura ?? 0,
    altura: estadoCena?.cena.altura ?? 0,
    objetos: objetosDesenhaveis,
    tokens: tokensApresentacao,
  }), [tokensApresentacao, objetosDesenhaveis, estadoCena?.cena.nome, estadoCena?.cena.largura, estadoCena?.cena.altura]);

  /** O que dá cobertura no combate: só objeto com grau. O destruído segue na lista, com 0 PD, para a cena do golpe que o partiu. O Total é decisão do narrador na hora da defesa. */
  const objetosDoCombate = useMemo<ObjetoDaCena[]>(
    () => (estadoCena?.objetos ?? []).filter((o) => o.visivel && o.grauCobertura && !(o.preset === "porta" && !o.bloqueiaMovimento)).map((o) => ({
      id: o.id, nome: o.nome, pd: o.pd, grande: o.celulas.length > 1, grau: o.grauCobertura === "parcial" ? 1 : 2,
      pontos: o.celulas.map((c) => ({ q: c.q + (o.deslocamento?.q ?? 0), r: c.r + (o.deslocamento?.r ?? 0) })),
    })),
    [estadoCena?.objetos],
  );

  const ataquesNoMapa = useRef<PintorDoCombate | null>(null);
  /** Onde cada token está e o tamanho do desenho dele, para os ataques: quem está no escuro também, só que sem estar à vista. */
  const maquinas = useMemo(() => new Set((trilha?.participantes ?? []).flatMap((q) => (q.estado.maquina ? [q.id] : []))), [trilha?.participantes]);
  const corposDoCombate = useMemo<ReadonlyMap<string, NoMapa>>(() => new Map((estadoCena?.tokens ?? []).map((t) => [t.id, {
    centro: corpoDoToken({ q: t.q + t.offsetQ, r: t.r + t.offsetR }, pegadaDoBruto(t)).centro,
    raio: raioDoDesenho(t.tamanho, !!tokenPorId.get(t.id)?.estilo), visto: tokenPorId.has(t.id),
    ...(tokenPorId.get(t.id)?.estilo?.olhos ? { olhos: tokenPorId.get(t.id)!.estilo!.olhos } : {}), ...(maquinas.has(t.id) ? { maquina: true as const } : {}),
  }])), [estadoCena?.tokens, tokenPorId, maquinas]);

  /** Terreno PINTADO pelo narrador, cru — uma das fontes do mapa tático. */
  const terrenoPintado: MapaTerreno = useMemo(
    () => new Map((estadoCena?.terreno ?? []).map((c) => [hexKey({ q: c.q, r: c.r }), c.tipo])),
    [estadoCena],
  );
  /**
   * Recorte MECÂNICO dos objetos da cena — só o que decide passagem.
   * Nome, PD, cobertura e aparência não entram: quem desenha o painel lê
   * `estadoCena.objetos` direto.
   */
  const objetosTaticos = useMemo<ObjetoTatico[]>(
    () => (estadoCena?.objetos ?? []).map((o) => ({
      id: o.id,
      celulas: o.celulas,
      bloqueiaMovimento: o.bloqueiaMovimento,
      terrenoProjetado: o.terrenoProjetado,
    })),
    [estadoCena?.objetos],
  );

  /**
   * Terreno EFETIVO — o que movimento, pathfinding, posicionamento e
   * rotação consomem. Passa por `montarMapaTatico` de propósito: é o
   * único lugar onde a precedência entre fontes mora (terreno pintado ×
   * objetos), então nenhuma função de movimento precisa saber se o
   * bloqueio veio de um muro, de um veículo ou de pintura manual.
   * O servidor revalida por conta própria (`vtt_celula_bloqueada`,
   * migration 0085) — isto aqui é a prévia, nunca a verdade.
   */
  const chaoCongelado = JSON.stringify((trilha?.efeitos ?? []).flatMap((e) => (e.magia === CAMPO_CONGELADO && e.lugar ? [e.lugar] : [])));
  const terrenoReal: MapaTerreno = useMemo(
    () => {
      const mapa = montarMapaTatico({ terrenoPintado, objetos: objetosTaticos }).terrenoEfetivo, gelo = JSON.parse(chaoCongelado) as Lugar[];
      return gelo.length ? terrenoComCriaturas(mapa, celulasCena.filter((c) => gelo.some((l) => dentroDoLugar(c, l))).map(hexKey)) : mapa;
    },
    [terrenoPintado, objetosTaticos, chaoCongelado, celulasCena],
  );
  const terrenoRealRef = useRef(terrenoReal);
  useEffect(() => { terrenoRealRef.current = terrenoReal; }, [terrenoReal]);

  const marcasExibidas = useMemo(() => (estadoCena?.marcas ?? []).map((m) => ({
    id: m.id, q: m.pontos[0]?.q ?? 0, r: m.pontos[0]?.r ?? 0,
    cor: COR_MARCA_HEX[m.cor] ?? "#00d4ff",
    sinal: m.sinal,
    texto: m.texto,
    privada: m.privada,
    podeApagar: ehNarrador || m.autorId === usuarioId,
  })).filter((m) => {
    const original = estadoCena?.marcas.find((o) => o.id === m.id);
    return !original?.privada || ehNarrador || original.autorId === usuarioId;
  }), [estadoCena, ehNarrador, usuarioId]);

  const tokenSelecionado = selecionadoId ? tokenPorId.get(selecionadoId) ?? null : null;
  // O HUD representa exclusivamente a seleção explícita. Sem seleção,
  // não há personagem principal, último token ou espaço reservado.
  const tokenDoHud = tokenSelecionado;

  /**
   * Personagem por trás do token selecionado — a DICA que o Chat do
   * painel usa pra "falar como esse personagem".
   *
   * Só é oferecida quando o token de fato tem `characterId` E a conta
   * pode controlá-lo (`podeControlar` vem do servidor, junto do
   * token). Ainda assim não autoriza nada sozinha: o painel só aceita
   * a identidade se ela constar na lista de personagens autorizados
   * (resolvida no servidor), e a Server Action de envio revalida o
   * personagem antes de gravar. O `nome` daqui é o do TOKEN, e serve
   * só como rótulo provisório — a autoria gravada usa o nome do
   * personagem lido do banco.
   */
  const personagemDoTokenSelecionado = useMemo(
    () =>
      tokenSelecionado?.characterId && tokenSelecionado.podeControlar
        ? { id: tokenSelecionado.characterId, nome: tokenSelecionado.nome }
        : null,
    [tokenSelecionado],
  );

  const encerrarCombate = useCallback(() => {
    const sceneId = estadoCenaRef.current?.cena.id;
    if (!sceneId) return;
    setTrilhaOcupada(true);
    // Guardado no clique: o aviso do encerramento pode chegar antes da resposta e já ter esvaziado a mesa.
    const rodadaFinal = trilhaRef.current?.rodada;
    void encerrarTrilhaAction({ campaignId, sceneId })
      .then((r) => {
        if (r.ok) {
          const a = atmosferaRef.current;
          if (rodadaFinal !== undefined && (a.nevoaDaCena?.rodadas != null || Object.values(a.efeitos).some((e) => e.rodadas !== null))) void gravarAtmosferaRef.current(pararPrazos(a, rodadaFinal));
          adotarTrilha(null);
          avisarCombateRef.current(false);
          return;
        }
        setErroAcao(r.erro ?? "Falha ao encerrar o combate.");
      })
      .finally(() => setTrilhaOcupada(false));
  }, [campaignId, adotarTrilha]);

  // `estadoPorToken` propriamente dito é declarado mais abaixo (perto
  // dos outros derivados de `estadoAreas`) — precisa de
  // `tokenOrigemAuraId`, que só existe depois de `estadoAreas`.

  // ── Seleção (único + shift-click múltiplo + caixa) ────────────────
  const onSelecionarToken = useCallback((id: string, aditivo: boolean) => {
    setObjetoSelecionadoId(null);
    if (!aditivo) {
      setSelecionadosIds(new Set([id]));
      setSelecionadoId(id);
      return;
    }
    const next = new Set(selecionadosIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelecionadosIds(next);
    setSelecionadoId(next.has(id) ? id : ([...next].at(-1) ?? null));
  }, [selecionadosIds]);
  // Lista estável (identidade só muda quando a SELEÇÃO muda) — o mapa
  // recebe array, não `Set`, porque um `Set` recriado a cada render
  // invalidaria memo e efeito de quem depende dele lá dentro.
  const idsSelecionadosLista = useMemo(() => [...selecionadosIds], [selecionadosIds]);
  const onSelecionarCaixa = useCallback((ids: string[], aditivo: boolean) => {
    if (ferramenta === "interagir" || selecionarAberto) setObjetoSelecionadoId(null);
    if (selecionarAberto) { setParedeSelecionadaIdBruto(null); setAberturaSelecionadaIdBruto(null); }
    setSelecionadoId(ids[ids.length - 1] ?? null);
    setSelecionadosIds((s) => (aditivo ? new Set([...s, ...ids]) : new Set(ids)));
  }, [ferramenta, selecionarAberto]);

  // ── Movimento ──────────────────────────────────────────────────
  const executarComando = useCallback((cmd: Comando) => {
    setHistorico((h) => registrarComando(h, cmd));
  }, []);
  executarComandoRef.current = executarComando;

  // ── Combate: comandos ──────────────────────────────────
  const podeMoverTokenRef = useRef<(id: string) => boolean>(() => false);
  const combate = useCombate({
    campaignId, sceneId: estadoCena?.cena.id ?? null, trilha, fila: filaCombate, narrador: ehNarrador, usuarioId, tokenPorId,
    carregada: !carregandoCena, podeComandar: (id) => podeMoverTokenRef.current(id), registrar: executarComando, onErro: setErroAcao,
  });
  const { fazer: fazerNoCombate } = combate;
  registrarMagiaForaRef.current = executarComando;
  const naJanelaDoCombate = async (pedido: () => Promise<string | null>) => {
    setTrilhaOcupada(true);
    const erro = await pedido().catch(() => "Falha de rede: o combate não mudou.").finally(() => setTrilhaOcupada(false));
    if (erro) setErroAcao(erro); else setFerramenta((atual) => (atual === "rodadas" ? "interagir" : atual));
  };

  // Constrói e registra UMA animação — usado tanto pro movimento
  // "de verdade" (rota completa, duração calculada pelo peso do
  // terreno) quanto pra retrações/reconciliações curtas (duração
  // explícita via `duracaoOverride`). Devolve o objeto construído pra
  // quem chama poder reusar a MESMA duração no evento de broadcast,
  // nunca recalculada duas vezes (risco de divergir).
  const iniciarMovimentoVisual = useCallback((params: {
    tokenId: string;
    rotaExpandida: Hex[];
    movementId: string;
    duracaoOverride?: number;
    // epoch ms de quando este movimento REALMENTE começou (do ponto de
    // vista do autor) — quem chama e TAMBÉM publica um broadcast pro
    // mesmo movimento (`onSoltarToken`) precisa passar o MESMO valor
    // usado nesse broadcast; nunca duas chamadas de `Date.now()`
    // separadas pro que devia ser um único instante (ver
    // `ProtecaoMovimentoVisual.iniciadoEm`). Omitido = `Date.now()`
    // (retrações/fallbacks locais, sem broadcast correspondente).
    iniciadoEmOrigem?: number;
    /** Onde o token estava NA MÃO ao ser solto (pixels do mundo): aqui ele só assenta, sem refazer a rota. */
    encaixeDe?: { x: number; y: number };
    /** Lugar exato dentro da célula de destino. */
    offsetDestino?: { q: number; r: number };
    /** Cena sem grade: o caminho desenhado, em pontos exatos. A rota de células só serve ao banco. */
    trajeto?: { q: number; r: number }[];
  }): MovimentoVisualToken & { duracaoMesa: number } => {
    const rota = params.trajeto ?? params.rotaExpandida;
    const pesos = params.trajeto ? pesosDoTrajeto(params.trajeto) : pesosDaRota(rota, terrenoRealRef.current);
    // Quem assiste sem ter visto o arrasto ao vivo anima a rota inteira:
    // a duração que vai pra mesa é sempre a da rota, mesmo quando aqui o
    // token só assenta.
    const duracaoMesa = params.duracaoOverride ?? calcularDuracao(pesos);
    const duracao = params.encaixeDe ? Math.min(DURACAO_ENCAIXE, duracaoMesa) : duracaoMesa;
    const iniciadoEmOrigem = params.iniciadoEmOrigem ?? Date.now();
    const mov: MovimentoVisualToken = {
      movementId: params.movementId,
      tokenId: params.tokenId,
      rota,
      pesos,
      inicio: performance.now(),
      duracao,
      origem: rota[0],
      destino: params.rotaExpandida[params.rotaExpandida.length - 1],
      offsetDestino: params.offsetDestino ?? { q: 0, r: 0 },
      ...(params.encaixeDe ? { de: params.encaixeDe } : {}),
    };
    // MESMA decisão usada pra broadcasts remotos (`receberMovimentoRemoto`)
    // — nunca ordem de chegada, sempre origem real do movimento
    // (`iniciadoEm`), e sempre contra `ultimosMovimentosRef` (nunca
    // `protecoesPosicaoRef`, que pode já ter sido encerrada por uma
    // confirmação — ver o comentário junto de `ultimosMovimentosRef`
    // acima). Pra um gesto local genuíno isto sempre resolve em
    // "aplicar" (o relógio local é monotônico) — mas passa pela MESMA
    // arbitragem em vez de uma substituição incondicional separada,
    // pra `movimentosVisuais`/proteção/identidade nunca poderem
    // divergir sobre qual é o movimento vigente.
    const ultimoConhecido = ultimosMovimentosRef.current.get(params.tokenId) ?? null;
    const decisao = decidirNovoMovimento(
      ultimoConhecido ? { movementId: ultimoConhecido.movementId, iniciadoEm: ultimoConhecido.iniciadoEm } : null,
      { movementId: params.movementId, iniciadoEm: iniciadoEmOrigem },
    );

    // Janela de "já sei animar isto" pro dedupe do eco do banco — ver
    // o `onToken` de `subscribeToVttScene` mais abaixo. Só atualizado
    // quando o movimento é de fato aceito (ou é uma redelivery do
    // MESMO movimento já conhecido) — um candidato REJEITADO por ser
    // mais antigo (`"ignorar"`) nunca pode sobrescrever isto com o
    // destino ERRADO: se sobrescrevesse, a confirmação LEGÍTIMA do
    // movimento vigente (que chegaria depois, com o destino certo)
    // deixaria de bater com o que este dedupe "acha" que já sabe,
    // disparando uma animação de fallback espúria e redundante.
    if (decisao !== "ignorar") {
      movimentosConhecidosRef.current.set(params.tokenId, { destino: mov.destino, offset: mov.offsetDestino, ateQuando: Date.now() + duracao + 1500 });
    }

    if (decisao === "aplicar") {
      const novo = new Map(movimentosVisuaisRef.current);
      novo.set(params.tokenId, mov);
      aplicarMovimentosVisuais(novo);
      const entrada = criarProtecaoMovimento({
        tokenId: params.tokenId, movementId: params.movementId, destino: mov.destino, offset: mov.offsetDestino,
        iniciadoEm: iniciadoEmOrigem, agora: Date.now(), janelaMs: duracao + JANELA_PROTECAO_POSICAO_MS,
      });
      // Proteção de `q/r`: sobrevive à conclusão da ANIMAÇÃO, mas é
      // encerrada assim que o destino é CONFIRMADO pelo banco. Última
      // identidade conhecida: sobrevive à própria CONFIRMAÇÃO, só
      // expira pela janela — é contra ela que a arbitragem acima
      // sempre compara.
      protecoesPosicaoRef.current.set(params.tokenId, entrada);
      ultimosMovimentosRef.current.set(params.tokenId, entrada);
      reagendarExpiracaoProtecao();
    }
    // "duplicata": o MESMO movimento já é o vigente — nunca reinicia o
    // relógio local da animação em voo. "ignorar": um candidato mais
    // ANTIGO que o vigente — não deveria acontecer pra um gesto local
    // de verdade (relógio monotônico), mas se acontecer, não regride
    // visualmente o token. Nos dois casos, `mov` ainda é devolvido —
    // quem chama (`onSoltarToken`) usa `mov.duracao` pra publicar o
    // broadcast independente do resultado da arbitragem local.
    return { ...mov, duracaoMesa };
  }, [aplicarMovimentosVisuais, reagendarExpiracaoProtecao]);

  const onAnimacaoConcluida = useCallback((tokenId: string, movementId: string, destino?: Hex) => {
    // Decisão tomada AQUI, lendo o espelho SÍNCRONO — nunca dentro do
    // updater de `setMovimentosVisuais` (ver comentário junto de
    // `movimentosVisuaisRef` acima: um updater funcional não tem
    // garantia de rodar antes da próxima instrução, e usar sua
    // execução pra alimentar uma variável local lida em seguida é uma
    // corrida real). Se já foi SUBSTITUÍDA por um movimento mais novo
    // (concorrência: chegou outro antes deste terminar) ou já removida
    // por outro motivo, o `movementId` não bate mais — ignora esta
    // conclusão por completo: nunca apaga a animação nova, nunca
    // patcheia a posição com um destino obsoleto.
    const atual = movimentosVisuaisRef.current.get(tokenId);
    if (!atual || atual.movementId !== movementId) return;

    // A posição DECLARATIVA (`token.q/r`, usada assim que
    // `movimentoVisual` some — ver `Token` em `MapaHex.tsx`) precisa já
    // refletir o destino desta animação ANTES dela sumir do mapa —
    // nunca esperar a confirmação separada do Realtime
    // (`onToken`/postgres_changes ou `recarregarTokensAutorizados`),
    // que corre num canal INDEPENDENTE do relógio local da animação e
    // pode legitimamente chegar DEPOIS dela terminar. Sem isto, quem
    // só OBSERVA o movimento de outra sessão (nunca aplica a posição
    // otimisticamente, ao contrário de quem inicia o gesto) via
    // `receberMovimentoRemoto` sofre um salto visível de volta pra
    // origem exatamente no instante em que a animação some — o token
    // fica "preso" ali até a confirmação atrasada finalmente chegar.
    // Patchear a posição ANTES de remover a animação (mesmo as duas
    // sendo batidas no mesmo commit React, já que não há `await` entre
    // elas) garante que nunca existe um frame em que `movimentoVisual`
    // já sumiu e `token.pos` ainda não reflete o destino.
    if (destino) {
      setEstadoCena((c) => (c ? { ...c, tokens: c.tokens.map((t) => (t.id === tokenId ? {
        ...t, q: destino.q, r: destino.r,
        ...(atual.offsetDestino ? { offsetQ: atual.offsetDestino.q, offsetR: atual.offsetDestino.r } : {}),
      } : t)) } : c));
    }
    const novo = new Map(movimentosVisuaisRef.current);
    novo.delete(tokenId);
    aplicarMovimentosVisuais(novo);
  }, [aplicarMovimentosVisuais]);
  useEffect(() => { onAnimacaoConcluidaRef.current = onAnimacaoConcluida; }, [onAnimacaoConcluida]);

  // ── Arrasto AO VIVO ─────────────────────────────────────────────
  // Enquanto alguém segura um token, a mesa recebe um aviso por hex
  // trocado e o token desliza atrás deles numa mola que acompanha o
  // ritmo dos avisos (arrasto lento não vira anda-e-para). É só
  // desenho: a posição continua vindo do movimento final.
  /** Taxa máxima de avisos do arrasto ao vivo. */
  const INTERVALO_ARRASTO_MS = 60;
  /** Mola curta de quem assiste ao assentar (soltou ou voltou). */
  const RESPOSTA_ASSENTAR_S = 0.24;
  const publicarArrastoRef = useRef<(e: EventoArrastoAoVivo) => void>(() => {});
  const envioArrastoRef = useRef<{ ultimo: number; pendente: ReturnType<typeof setTimeout> | null; ids: string[] | null }>({ ultimo: 0, pendente: null, ids: null });
  const aoArrastoAoVivo = useCallback((e: { tokenIds: string[]; lider: string; ponta: Hex; metros: number; direcao?: number } | { fim: "voltou" | "soltou" }) => {
    const env = envioArrastoRef.current;
    if (env.pendente) { clearTimeout(env.pendente); env.pendente = null; }
    if ("fim" in e) maoNaUltimaPosicao(e.fim);
    else {
      const daCena = estadoCenaRef.current?.tokens ?? [], lider = daCena.find((t) => t.id === e.lider), livre = !usaGradeRef.current;
      if (lider) {
        const dq = e.ponta.q - lider.q - (livre ? lider.offsetQ : 0), dr = e.ponta.r - lider.r - (livre ? lider.offsetR : 0);
        maoNaUltimaPosicao({ lugares: new Map(daCena.filter((t) => t.id === e.lider || e.tokenIds.includes(t.id))
          .map((t) => [t.id, paraMundo({ q: t.q + dq + (livre ? t.offsetQ : 0), r: t.r + dr + (livre ? t.offsetR : 0) })])) });
      }
    }
    const sceneId = estadoCenaRef.current?.cena.id;
    if (!sceneId) return;
    const base = { v: 1 as const, campaignId, sceneId, autorId: usuarioIdRef.current ?? "" };
    if ("fim" in e) {
      // "soltou": o movimento final já vai pela mesa (`token_move`).
      if (e.fim === "voltou" && env.ids) publicarArrastoRef.current({ ...base, tokenIds: env.ids, ponta: null, metros: 0, ts: Date.now() });
      env.ids = null; env.ultimo = 0;
      return;
    }
    // Token oculto nunca vai pro canal: ele é da campanha inteira.
    const tokens = estadoCenaRef.current?.tokens ?? [];
    const visivel = (id: string) => tokens.find((t) => t.id === id)?.visivel !== false;
    if (!visivel(e.lider)) return;
    const tokenIds = [e.lider, ...e.tokenIds.filter((id) => id !== e.lider && visivel(id))];
    const enviar = () => {
      env.ultimo = Date.now(); env.ids = tokenIds;
      publicarArrastoRef.current({ ...base, tokenIds, ponta: { q: e.ponta.q, r: e.ponta.r }, metros: e.metros, ...(e.direcao === undefined ? {} : { direcao: e.direcao }), ts: env.ultimo });
    };
    // Limite de taxa: um arrasto rápido troca de hex mais de dez vezes
    // por segundo. Nunca descarta o último: agenda o resto do intervalo.
    const desde = Date.now() - env.ultimo;
    if (desde >= INTERVALO_ARRASTO_MS) enviar();
    else env.pendente = setTimeout(() => { env.pendente = null; enviar(); }, INTERVALO_ARRASTO_MS - desde);
  }, [campaignId, maoNaUltimaPosicao]);

  // Quem assiste: um arrasto por pessoa, com a distância pra etiqueta.
  const [arrastosAlheios, setArrastosAlheios] = useState<Map<string, { lider: string; tokenIds: string[]; ponta: Hex; metros: number; recebidoEm: number }>>(new Map());
  const arrastosAlheiosRef = useRef(arrastosAlheios);
  const mudarArrastosAlheios = useCallback((f: (m: Map<string, { lider: string; tokenIds: string[]; ponta: Hex; metros: number; recebidoEm: number }>) => void) => {
    const novo = new Map(arrastosAlheiosRef.current);
    f(novo);
    arrastosAlheiosRef.current = novo;
    setArrastosAlheios(novo);
  }, []);
  /** O gesto daquela pessoa acabou: quem ainda está ao vivo volta pro lugar. */
  const encerrarArrastoAlheio = useCallback((autorId: string) => {
    const vivo = arrastosAlheiosRef.current.get(autorId);
    if (!vivo) return;
    mudarArrastosAlheios((m) => { m.delete(autorId); });
    const tokens = estadoCenaRef.current?.tokens ?? [];
    let novo: Map<string, MovimentoVisualToken> | null = null;
    for (const id of vivo.tokenIds) {
      const atual = (novo ?? movimentosVisuaisRef.current).get(id);
      const t = tokens.find((x) => x.id === id);
      if (!atual?.mola?.aoVivo || !t) continue;
      novo ??= new Map(movimentosVisuaisRef.current);
      const lugar = { q: t.q + t.offsetQ, r: t.r + t.offsetR };
      novo.set(id, { ...atual, movementId: `${atual.movementId}:volta`, rota: [lugar], pesos: [], destino: { q: t.q, r: t.r }, offsetDestino: { q: t.offsetQ, r: t.offsetR }, mola: { resposta: RESPOSTA_ASSENTAR_S }, direcao: undefined });
    }
    if (novo) aplicarMovimentosVisuais(novo);
  }, [aplicarMovimentosVisuais, mudarArrastosAlheios]);
  const receberArrastoRemoto = useCallback((e: EventoArrastoAoVivo) => {
    if (e.autorId === usuarioIdRef.current) return;
    if (e.sceneId !== estadoCenaRef.current?.cena.id) return;
    if (!e.ponta) { encerrarArrastoAlheio(e.autorId); return; }
    const tokens = estadoCenaRef.current?.tokens ?? [];
    const lider = tokens.find((t) => t.id === e.tokenIds[0]);
    if (!lider) return;
    const anterior = arrastosAlheiosRef.current.get(e.autorId);
    const agora = performance.now();
    // O passo da mola acompanha o intervalo entre avisos.
    const intervalo = anterior ? (agora - anterior.recebidoEm) / 1000 : 0.12;
    const resposta = Math.max(0.2, Math.min(0.9, intervalo * 2.4));
    // Com grade a ponta é uma célula e todos assentam no centro; sem grade é
    // o ponto exato da mão, e a distância entre os tokens é a de verdade.
    const comGrade = usaGradeRef.current;
    const dq = e.ponta.q - lider.q - (comGrade ? 0 : lider.offsetQ), dr = e.ponta.r - lider.r - (comGrade ? 0 : lider.offsetR);
    const novo = new Map(movimentosVisuaisRef.current);
    const ids: string[] = [];
    for (const id of e.tokenIds) {
      const t = tokens.find((x) => x.id === id);
      if (!t) continue;
      // Um movimento de verdade ainda em andamento tem a palavra.
      const atual = novo.get(id);
      if (atual && !atual.mola?.aoVivo) continue;
      const lugar = { q: t.q + t.offsetQ, r: t.r + t.offsetR };
      const alvo = comGrade ? { q: t.q + dq, r: t.r + dr } : { q: lugar.q + dq, r: lugar.r + dr };
      novo.set(id, {
        movementId: `vivo:${e.autorId}:${id}`, tokenId: id, rota: [lugar, alvo], pesos: [1],
        inicio: agora, duracao: 0, origem: lugar, destino: alvo, mola: { resposta, aoVivo: true }, direcao: e.direcao,
      });
      ids.push(id);
    }
    if (ids.length === 0) return;
    aplicarMovimentosVisuais(novo);
    mudarArrastosAlheios((m) => { m.set(e.autorId, { lider: lider.id, tokenIds: ids, ponta: e.ponta!, metros: e.metros, recebidoEm: agora }); });
  }, [aplicarMovimentosVisuais, encerrarArrastoAlheio, mudarArrastosAlheios]);

  // Rede de segurança: sem aviso há algum tempo (aba fechada no meio do
  // gesto, rede caiu, o movimento final se perdeu), o token volta pro
  // lugar em vez de ficar parado no meio do caminho na tela dos outros.
  useEffect(() => {
    if (arrastosAlheios.size === 0) return;
    const timer = setInterval(() => {
      const limite = performance.now() - ARRASTO_VALIDADE_MS;
      for (const [autorId, a] of arrastosAlheiosRef.current) if (a.recebidoEm < limite) encerrarArrastoAlheio(autorId);
    }, 1000);
    return () => clearInterval(timer);
  }, [arrastosAlheios.size, encerrarArrastoAlheio]);
  const arrastosAlheiosParaMapa = useMemo(
    () => [...arrastosAlheios.values()].map(({ lider, ponta, metros }) => ({ lider, ponta, metros })),
    [arrastosAlheios],
  );

  // Recebido de OUTRO cliente via broadcast — nunca do próprio autor
  // (o canal não usa `self: true`); a checagem de `autorId` abaixo é
  // só defesa extra, documentada como tal.
  /** `desde`: a revisão de antes do gesto. Um aviso atrasado, dela para trás, não confirma nada. */
  const olharPrevistoRef = useRef(new Map<string, { direcao: number; desde: number }>());
  const receberMovimentoRemoto = useCallback((e: EventoMovimentoToken) => {
    if (e.autorId && e.autorId === usuarioIdRef.current) return;
    const rota = e.rota.map((p) => ({ q: p.q, r: p.r }));
    if (rota.length < 2) return;
    const destino = rota[rota.length - 1];
    const { offset, trajeto } = lugarExatoDoMovimento(e);

    // A ordem que decide se este broadcast SUBSTITUI o que já é
    // conhecido pra este token é a ORIGEM real do movimento
    // (`e.iniciadoEm`, quando o AUTOR o começou), NUNCA a ordem em que
    // os broadcasts chegam neste cliente — a rede pode entregar fora de
    // ordem tanto quanto o Postgres. Comparado sempre contra
    // `ultimosMovimentosRef`, nunca `protecoesPosicaoRef` — essa pode
    // já ter sido encerrada por uma CONFIRMAÇÃO de destino (`onToken`),
    // e se a arbitragem comparasse contra ela, um broadcast atrasado e
    // mais antigo chegando DEPOIS da confirmação encontraria "nada
    // vigente" e seria aceito por engano. Um candidato mais ANTIGO que
    // o vigente (`"ignorar"`) é descartado por completo: nunca reinicia
    // a animação, nunca toca a proteção de posição.
    const ultimoConhecido = ultimosMovimentosRef.current.get(e.tokenId) ?? null;
    const decisao = decidirNovoMovimento(
      ultimoConhecido ? { movementId: ultimoConhecido.movementId, iniciadoEm: ultimoConhecido.iniciadoEm } : null,
      { movementId: e.movementId, iniciadoEm: e.iniciadoEm },
    );

    // Dedupe de fallback (`onToken`, "já sei animar isto") — só
    // atualizado quando este broadcast é de fato aceito (ou é a MESMA
    // redelivery já conhecida). Um broadcast REJEITADO por ser mais
    // antigo nunca pode sobrescrever isto com o destino ERRADO: faria
    // a confirmação LEGÍTIMA do movimento vigente (que chega depois,
    // com o destino certo) deixar de bater com o que este dedupe "acha"
    // que já sabe, disparando um fallback espúrio e redundante.
    if (decisao !== "ignorar") {
      movimentosConhecidosRef.current.set(e.tokenId, { destino, offset, ateQuando: e.iniciadoEm + e.duracao + 1500 });
    }
    if (decisao !== "aplicar") return;

    // Compensa o atraso de rede entre o autor iniciar e este cliente
    // receber: começa a própria animação "adiantada" no relógio local,
    // pra terminar no MESMO instante real que o autor — nunca perfeito
    // quadro a quadro, mas dentro da folga normal de latência.
    const atrasoRede = Math.max(0, Date.now() - e.iniciadoEm);
    const novo = new Map(movimentosVisuaisRef.current);
    // Já vinha deslizando ao vivo atrás da mão de quem moveu: não refaz o
    // caminho desde a origem, só assenta de onde está.
    const vinhaAoVivo = !!novo.get(e.tokenId)?.mola?.aoVivo;
    novo.set(e.tokenId, {
      movementId: e.movementId,
      tokenId: e.tokenId,
      rota: trajeto ?? rota,
      pesos: trajeto ? pesosDoTrajeto(trajeto) : pesosDaRota(rota, terrenoRealRef.current),
      inicio: performance.now() - atrasoRede,
      duracao: e.duracao,
      origem: (trajeto ?? rota)[0],
      destino,
      ...(offset ? { offsetDestino: offset } : {}),
      ...(vinhaAoVivo ? { mola: { resposta: RESPOSTA_ASSENTAR_S } } : {}),
    });
    aplicarMovimentosVisuais(novo);
    if (vinhaAoVivo) encerrarArrastoAlheio(e.autorId);
    // O banco grava o lugar primeiro e o olhar depois: até lá, vale o aviso.
    const olha = direcaoDaRede(e.direcao);
    if (olha === undefined) olharPrevistoRef.current.delete(e.tokenId);
    else {
      const previsto = { direcao: olha, desde: typeof e.revisionEsperada === "number" ? e.revisionEsperada : 0 };
      olharPrevistoRef.current.set(e.tokenId, previsto);
      setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === e.tokenId ? { ...t, direcao: olha } : t) } : c);
      // Não veio: o movimento foi recusado, ou o olhar não gravou.
      setTimeout(() => { if (olharPrevistoRef.current.get(e.tokenId) === previsto) { olharPrevistoRef.current.delete(e.tokenId); recarregarTokensRef.current(); } }, 4000);
    }
    const entrada = criarProtecaoMovimento({
      tokenId: e.tokenId, movementId: e.movementId, destino, offset,
      iniciadoEm: e.iniciadoEm, agora: Date.now(), janelaMs: e.duracao + JANELA_PROTECAO_POSICAO_MS,
    });
    protecoesPosicaoRef.current.set(e.tokenId, entrada);
    ultimosMovimentosRef.current.set(e.tokenId, entrada);
    reagendarExpiracaoProtecao();
  }, [aplicarMovimentosVisuais, reagendarExpiracaoProtecao, encerrarArrastoAlheio]);

  // Dados 3D da mesa: o overlay liga o `receber`; o canal abaixo, o `publicar`.
  const canalDeDados = useMemo<CanalDeDados>(() => ({ campaignId, publicar: () => {}, receber: () => {} }), [campaignId]);
  /**
   * O combate chega pelo servidor (`onTrilha`), que às vezes atrasa ou perde o aviso. Quem mudou
   * também avisa direto as outras telas; se em seguida o servidor não contou nada, a tela relê.
   */
  const canalDaTroca = useMemo<CanalDaTroca>(() => ({ avisar: () => avisarCombateRef.current(true), conferir: () => {}, lancou: (golpes) => lancouRef.current(golpes), lancaram: () => {} }), []);
  const canalDoDado = useMemo<{ enviar: (r: RecadoDoDado) => void; receber: (r: RecadoDoDado) => void }>(() => ({ enviar: (r) => recadoDoDadoRef.current(r), receber: () => {} }), []);
  const conferencias = useRef(new Set<ReturnType<typeof setTimeout>>());
  const conferirCombate = useCallback((e: AvisoDoCombate) => {
    if (e.lancou) { canalDaTroca.lancaram(e.lancou); return; }
    if (e.dado) { if (estadoCenaRef.current?.cena.id === e.sceneId) canalDoDado.receber(e.dado); return; }
    const desde = Date.now() - 1000;
    // O ataque já está gravado quando o aviso sai: não há o que esperar.
    if (e.troca && estadoCenaRef.current?.cena.id === e.sceneId) canalDaTroca.conferir();
    const t = setTimeout(() => {
      conferencias.current.delete(t);
      if (estadoCenaRef.current?.cena.id !== e.sceneId) return;
      // Só o relógio não basta: duas mudanças em menos de 1 s, e a primeira passaria pela segunda.
      if (trilhaChegouRef.current < desde || (e.revisao ?? 0) > filaCombate.revisao()) void filaCombate.conferir();
    }, 700);
    conferencias.current.add(t);
  }, [filaCombate, canalDaTroca, canalDoDado]);
  useEffect(() => { const c = conferencias.current; return () => { for (const t of c) clearTimeout(t); c.clear(); }; }, []);
  useEffect(() => {
    const { publicar, publicarCombate, publicarDados, publicarArrasto, unsubscribe } = subscribeToVttTokenMovement({
      onCombate: conferirCombate,
      onConectado: () => { if (estadoCenaRef.current) void filaCombate.conferir(); },
      campaignId, onMovimento: receberMovimentoRemoto, onDados: (bruto) => canalDeDados.receber(bruto), onArrasto: receberArrastoRemoto,
    });
    publicarMovimentoRef.current = publicar;
    publicarArrastoRef.current = publicarArrasto;
    canalDeDados.publicar = publicarDados;
    lancouRef.current = (lancou) => { const sceneId = estadoCenaRef.current?.cena.id; if (sceneId) publicarCombate({ sceneId, troca: false, lancou }); };
    recadoDoDadoRef.current = (dado) => { const sceneId = estadoCenaRef.current?.cena.id; if (sceneId) publicarCombate({ sceneId, troca: false, dado }); };
    avisarCombateRef.current = (troca) => {
      const sceneId = estadoCenaRef.current?.cena.id;
      if (!sceneId) return;
      publicarCombate({ sceneId, troca, ...(troca ? {} : { revisao: filaCombate.revisao() }) });
      // Um ataque gasta PA no servidor: quem atacou também confere.
      if (troca) conferirCombate({ sceneId, troca: false });
    };
    return () => {
      unsubscribe();
      publicarMovimentoRef.current = () => {};
      publicarArrastoRef.current = () => {};
      canalDeDados.publicar = () => {};
      avisarCombateRef.current = lancouRef.current = recadoDoDadoRef.current = () => {};
    };
  }, [campaignId, receberMovimentoRemoto, receberArrastoRemoto, canalDeDados, conferirCombate, filaCombate]);

  /**
   * Aplica uma linha de ÁREA no estado local. Idempotente por REVISÃO:
   * uma revisão IGUAL OU MENOR que a já conhecida é descartada — é o
   * que impede (a) o eco Realtime da própria escrita duplicar a área e
   * (b) um evento antigo, atrasado na rede, reverter uma edição mais
   * nova. Só o array `areas` é tocado: tokens, terreno e marcas da
   * cena ficam exatamente como estavam.
   */
  const mesclarAreaNoEstado = useCallback((area: NonNullable<EstadoCenaVtt>["areas"][number]) => {
    setEstadoCena((c) => {
      if (!c || area.sceneId !== c.cena.id) return c;
      const atual = c.areas.find((a) => a.id === area.id);
      if (atual && atual.revision >= area.revision) return c;
      return { ...c, areas: atual ? c.areas.map((a) => (a.id === area.id ? area : a)) : [...c.areas, area] };
    });
  }, []);

  const removerAreaDoEstado = useCallback((id: string) => {
    setEstadoCena((c) => {
      if (!c || !c.areas.some((a) => a.id === id)) return c;
      return { ...c, areas: c.areas.filter((a) => a.id !== id) };
    });
    // Exclusão (local ou remota) precisa encerrar seleção e edição
    // relacionadas — nunca deixar o painel editando algo que não existe.
    setAreaSelecionadaId((sel) => (sel === id ? null : sel));
    setEstadoAreas((e) => (e.fase === "editando" && e.areaId === id ? AREAS_OCIOSA : e));
  }, []);

  // ── Realtime — aplica a linha patchada direto no estado local ────
  // Precisa vir DEPOIS de `iniciarMovimentoVisual` (usa a função no
  // corpo do `onToken` abaixo, e por isso também na dependência do
  // efeito) — diferente de uma referência só dentro do CORPO de um
  // callback (que ficaria em paz mesmo declarada antes, já que efeitos
  // só rodam depois que a função do componente inteira já executou), a
  // ARRAY DE DEPENDÊNCIAS do `useEffect` é avaliada NA HORA, então
  // colocar `iniciarMovimentoVisual` nela antes da própria declaração
  // seria "usar antes de inicializar" de verdade, em tempo de
  // execução — não só um lint.
  useEffect(() => {
    if (!estadoCena) return;
    const sceneId = estadoCena.cena.id;
    let ativo = true;
    let lendoObjetos = false;
    let objetosMudaram = false;
    let timerObjetos: ReturnType<typeof setTimeout> | undefined;
    function agendarLeituraObjetos() {
      objetosMudaram = true;
      if (!ativo || lendoObjetos || timerObjetos !== undefined) return;
      // Uma peça longa dispara um evento por célula, todos da mesma transação.
      timerObjetos = setTimeout(async () => {
        timerObjetos = undefined;
        lendoObjetos = true;
        objetosMudaram = false;
        const versao = ultimaGravacaoObjetos.current;
        try {
          const r = await lerObjetosCenaAction({ campaignId, sceneId });
          if (ativo && r.ok && r.dados) {
            const objetos = r.dados.objetos;
            if (versao === ultimaGravacaoObjetos.current) {
              setEstadoCena(c => c?.cena.id === sceneId ? { ...c, objetos } : c);
            } else {
              objetosMudaram = true;
            }
          }
        } catch { /* Uma nova invalidação repete a leitura. */ }
        finally {
          lendoObjetos = false;
          if (ativo && objetosMudaram) agendarLeituraObjetos();
        }
      }, 40);
    }
    // A primeira conexão confere a cena de entrada. As seguintes são VOLTA
    // de queda (notebook que dormiu, rede que caiu): o que mudou no meio
    // não é reenviado, então a cena é relida.
    let jaConectou = false;
    const unsubscribe = subscribeToVttScene({
      campaignId, sceneId,
      onStatusChange: (status) => {
        if (status !== "conectado") return;
        if (jaConectou) relerCenaNaVoltaRef.current(sceneId);
        else conferirCenaInicialRef.current(sceneId);
        jaConectou = true;
      },
      // Devolve a MESMA referência (`c`) quando o evento não muda nada
      // de verdade — não só estilo, uma garantia real: um delete/update
      // que ecoa uma escrita que o próprio cliente já aplicou de forma
      // otimista (ver `onSoltarToken`/`apagarMarca`) vira um no-op de
      // verdade, e o React pula o re-render em vez de processar duas
      // atualizações quase simultâneas (otimista local + eco do
      // Realtime) — foi exatamente essa sobreposição, pega num browser
      // check real, que produzia o aviso "setState de um componente
      // enquanto outro renderiza" ao apagar uma marcação.
      // Medições permanentes: insert/delete só (régua é imutável).
      // Mesmo cuidado de idempotência das marcações — o eco da própria
      // escrita não pode duplicar a linha que já foi aplicada de forma
      // otimista, e um delete de algo que já saiu devolve a MESMA
      // referência pra o React pular o re-render.
      onMedicao: (e) => {
        setEstadoCena((c) => {
          if (!c) return c;
          if (e.tipo === "delete") {
            if (!c.medicoes.some((m) => m.id === e.id)) return c;
            return { ...c, medicoes: c.medicoes.filter((m) => m.id !== e.id) };
          }
          if (c.medicoes.some((m) => m.id === e.medicao.id)) return c;
          return { ...c, medicoes: [...c.medicoes, e.medicao] };
        });
      },
      onToken: (e) => {
        if (e.tipo === "delete") {
          protecoesPosicaoRef.current = limparProtecaoToken(protecoesPosicaoRef.current, e.id);
          ultimosMovimentosRef.current = limparProtecaoToken(ultimosMovimentosRef.current, e.id);
          reagendarExpiracaoProtecao();
          setEstadoCena((c) => {
            if (!c) return c;
            if (!c.tokens.some((t) => t.id === e.id)) return c;
            return { ...c, tokens: c.tokens.filter((t) => t.id !== e.id) };
          });
          return;
        }

        // Calculado ANTES do updater de `setEstadoCena` — nunca chamar
        // `setMovimentosVisuais` (via `iniciarMovimentoVisual`) de
        // DENTRO de outro updater: mesmo anti-padrão de "setState
        // aninhado" já evitado no resto deste arquivo, e a causa
        // original do aviso "setState de um componente enquanto outro
        // renderiza" que o comentário acima já documenta.
        const anterior = estadoCenaRef.current?.tokens.find((t) => t.id === e.token.id);
        const jaAplicado = !!anterior && anterior.revision >= e.token.revision;

        // Reconciliação de POSIÇÃO — separada da reconciliação de
        // REVISÃO (que segue monotônica, abaixo, intocada): protege
        // `q/r` contra um evento intermediário/atrasado de um
        // movimento já SUPERADO por outro mais novo (ver
        // `_dominio/reconciliacaoPosicao.ts`). Igual à decisão de
        // `onAnimacaoConcluida`: calculada ANTES de qualquer `setState`,
        // nunca dentro de um updater.
        //
        // Roda SEMPRE que existe uma proteção — inclusive quando
        // `jaAplicado` (o eco da própria escrita, revisão já refletida
        // localmente). Um eco que confirma exatamente o destino
        // protegido precisa limpar a proteção MESMO sem reescrever a
        // linha (que já está correta); sem isto, a proteção ficaria
        // presa no mapa esperando um evento que já chegou, só que na
        // forma de eco. O que `jaAplicado` continua controlando é só a
        // ESCRITA da linha em si (nunca reescreve com uma revisão
        // atrasada) — housekeeping da proteção é uma decisão
        // independente disso.
        let tokenParaAplicar = e.token;
        const protecao = protecoesPosicaoRef.current.get(e.token.id) ?? null;
        if (protecao) {
          const decisao = reconciliarPosicaoOnToken({
            protecao, eventoTokenId: e.token.id,
            eventoPosicao: { q: e.token.q, r: e.token.r }, eventoOffset: { q: e.token.offsetQ, r: e.token.offsetR }, agora: Date.now(),
          });
          if (decisao.limparProtecao) {
            // Só `protecoesPosicaoRef` — NUNCA `ultimosMovimentosRef`
            // aqui. O destino foi CONFIRMADO (ou a proteção expirou),
            // então não há mais `q/r` intermediário a proteger — mas a
            // IDENTIDADE deste movimento continua sendo a mais nova
            // conhecida até sua própria janela expirar, exatamente pra
            // que um broadcast atrasado e mais antigo, chegando DEPOIS
            // desta confirmação, ainda seja rejeitado por
            // `decidirNovoMovimento` (ver comentário junto de
            // `ultimosMovimentosRef` acima).
            protecoesPosicaoRef.current = limparProtecaoToken(protecoesPosicaoRef.current, e.token.id);
            reagendarExpiracaoProtecao();
          }
          const lugarExato = decisao.offset ?? { q: e.token.offsetQ, r: e.token.offsetR };
          if (!jaAplicado && (decisao.posicao.q !== e.token.q || decisao.posicao.r !== e.token.r
            || !mesmoOffset(lugarExato, { q: e.token.offsetQ, r: e.token.offsetR }))) {
            tokenParaAplicar = { ...e.token, q: decisao.posicao.q, r: decisao.posicao.r, offsetQ: lugarExato.q, offsetR: lugarExato.r };
          }
        }
        // Só relevante pra decidir se o fallback abaixo dispara — nunca
        // quando `jaAplicado` (a linha nem é reescrita nesse caso, ver
        // guard dentro do updater abaixo).
        const posicaoPreservada = !jaAplicado && tokenParaAplicar !== e.token;

        const previsto = olharPrevistoRef.current.get(e.token.id);
        if (previsto && previsto.direcao === e.token.direcao && e.token.revision > previsto.desde) olharPrevistoRef.current.delete(e.token.id);
        const esperaOlhar = !!previsto && previsto.direcao !== e.token.direcao;
        setEstadoCena((c) => {
          if (!c) return c;
          const atual = c.tokens.find((t) => t.id === e.token.id);
          if (atual && atual.revision >= e.token.revision) return c;
          const existe = !!atual;
          // Entre andar e virar, o banco ainda guarda o olhar de antes.
          const novo = atual && (esperaOlhar || filaDoToken.pendente(e.token.id)) ? { ...tokenParaAplicar, direcao: atual.direcao } : tokenParaAplicar;
          return { ...c, tokens: existe ? c.tokens.map((t) => (t.id === e.token.id ? novo : t)) : [...c.tokens, novo] };
        });

        // Eco de uma escrita que ESTE cliente já processou (autor da
        // ação, revisão já aplicada otimisticamente) — nunca reanima.
        if (jaAplicado) return;

        // Posição preservada pela proteção: este evento NUNCA representa
        // um movimento de verdade pra animar — a posição que ele trouxe
        // é exatamente a que acabamos de descartar. Nem o dedupe de eco
        // nem o fallback abaixo fazem sentido pra ele.
        if (posicaoPreservada) return;

        // "Já sabemos animar isto" — fomos o autor local OU recebemos
        // o broadcast pra este exato destino, dentro da janela. Sem
        // isso, o eco do banco reiniciaria/duplicaria a animação que
        // já está rolando (item 9 da validação: "o eco Realtime da
        // própria ação não reinicia a animação" — e o mesmo vale pro
        // eco de um broadcast já recebido).
        const destino = { q: e.token.q, r: e.token.r };
        const conhecido = movimentosConhecidosRef.current.get(e.token.id);
        const dentroDaJanela = !!conhecido && Date.now() < conhecido.ateQuando && conhecido.destino.q === destino.q && conhecido.destino.r === destino.r
          && mesmoOffset(conhecido.offset, { q: e.token.offsetQ, r: e.token.offsetR });
        if (dentroDaJanela) return;

        // Sem broadcast recebido pra este movimento — fallback: reta
        // curta se o deslocamento for pequeno, snap discreto (sem
        // animação nenhuma, a posição nova simplesmente aparece) se
        // for grande demais pra uma reta "de até 180ms" fazer sentido
        // como leitura de movimento, ou se não há posição ANTERIOR
        // conhecida (token novo pra este cliente).
        if (!anterior) return;
        const origem = { q: anterior.q, r: anterior.r };
        const deExato = { q: anterior.q + anterior.offsetQ, r: anterior.r + anterior.offsetR };
        const ateExato = { q: destino.q + e.token.offsetQ, r: destino.r + e.token.offsetR };
        const distancia = distanciaMetros(deExato, ateExato);
        if (distancia < 0.01 || distancia > DISTANCIA_MAXIMA_FALLBACK_RETO) return;

        iniciarMovimentoVisual({
          tokenId: e.token.id,
          rotaExpandida: [origem, destino],
          trajeto: [deExato, ateExato],
          offsetDestino: { q: e.token.offsetQ, r: e.token.offsetR },
          movementId: `fallback:${e.token.id}:${e.token.revision}`,
          duracaoOverride: DURACAO_FALLBACK_SEM_BROADCAST,
        });
      },
      onTerreno: (e) => setEstadoCena((c) => {
        if (!c) return c;
        if (e.tipo === "delete") {
          if (!c.terreno.some((t) => t.q === e.q && t.r === e.r)) return c;
          return { ...c, terreno: c.terreno.filter((t) => !(t.q === e.q && t.r === e.r)) };
        }
        const atual = c.terreno.find((t) => t.q === e.celula.q && t.r === e.celula.r);
        if (atual && atual.tipo === e.celula.tipo) return c;
        return { ...c, terreno: atual ? c.terreno.map((t) => (t.q === e.celula.q && t.r === e.celula.r ? e.celula : t)) : [...c.terreno, e.celula] };
      }),
      onMarca: (e) => setEstadoCena((c) => {
        if (!c) return c;
        if (e.tipo === "delete") {
          if (!c.marcas.some((m) => m.id === e.id)) return c;
          return { ...c, marcas: c.marcas.filter((m) => m.id !== e.id) };
        }
        if (c.marcas.some((m) => m.id === e.marca.id)) return c;
        return { ...c, marcas: [...c.marcas, e.marca] };
      }),
      // ÁREAS: `mesclarAreaNoEstado` já é idempotente por revisão (eco
      // do próprio autor não duplica, evento atrasado não reverte), e
      // `removerAreaDoEstado` também encerra seleção/edição da área
      // apagada remotamente. Nenhum dos dois toca tokens, terreno ou
      // marcas — atualizar áreas nunca sobrescreve o resto da cena.
      onArea: (e) => {
        if (e.tipo === "delete") { removerAreaDoEstado(e.id); return; }
        mesclarAreaNoEstado(e.area);
      },
      // Objeto vive em duas tabelas, então o Realtime só avisa "mudou" e
      // a lista consistente vem de uma releitura. Uma releitura tardia de
      // OUTRA cena nunca pode sobrescrever a atual — daí a checagem de
      // `sceneId` ao aplicar.
      // RODADAS: iniciar/avançar/encerrar chegam pra mesa inteira.
      // `adotarTrilha` valida o payload com o MESMO validador da
      // leitura persistida — nunca confia na forma só porque veio do
      // canal. O eco da própria escrita é inofensivo: o estado é
      // completo (não incremental), então reaplicar é idempotente.
      onTrilha: (e) => {
        trilhaChegouRef.current = Date.now();
        if (e.tipo === "encerrada") { adotarTrilha(null); return; }
        adotarTrilha({ estado: e.estado, revision: e.revision });
      },
      // A releitura das imagens é a mesma tanto pra colocação que mudou
      // quanto pra camada que foi escondida: nos dois casos o que este
      // cliente pode VER mudou, e só o servidor sabe o novo recorte.
      onImagensInvalidadas: () => { void imagensRecarregarRef.current(); },
      onObjetosInvalidados: agendarLeituraObjetos,
    });
    return () => {
      ativo = false;
      clearTimeout(timerObjetos);
      unsubscribe();
      // Nenhuma proteção de posição NEM identidade de movimento de UMA
      // cena faz sentido depois que este efeito troca de cena (`sceneId`
      // mudou) ou desmonta — sem isto, uma entrada órfã ficaria presa
      // num tokenId que talvez nem exista mais na cena nova. Cancela o
      // timer de expiração junto — nada a expirar em mapas que acabaram
      // de ser esvaziados.
      protecoesPosicaoRef.current = limparTodasAsProtecoes();
      ultimosMovimentosRef.current = limparTodasAsProtecoes();
      if (timerExpiracaoProtecaoRef.current !== null) {
        clearTimeout(timerExpiracaoProtecaoRef.current);
        timerExpiracaoProtecaoRef.current = null;
      }
    };
  }, [campaignId, estadoCena?.cena.id, iniciarMovimentoVisual, reagendarExpiracaoProtecao, mesclarAreaNoEstado, removerAreaDoEstado, adotarTrilha]);

  /**
   * Uma escrita de token, na fila dele. Revisão recusada quer dizer que algo
   * mudou no token (PV, retrato, um evento que não chegou): relê e tenta mais
   * UMA vez, se `aindaCabe` disser que o pedido continua fazendo sentido.
   */
  const escreverToken = useCallback(async <R extends { ok: boolean; erro?: string; dados?: { revision: number } }>(
    tokenId: string, chamar: (revisao: number) => Promise<R>, aindaCabe: (t: NonNullable<EstadoCenaVtt>["tokens"][number]) => boolean = () => true,
  ): Promise<R> => {
    const daTela = estadoCenaRef.current?.tokens.find((t) => t.id === tokenId)?.revision ?? 0;
    let r = await chamar(filaDoToken.revisao(tokenId, daTela));
    if (!r.ok && r.erro?.includes("desatualizada")) {
      const cena = estadoCenaRef.current?.cena.id, t = cena ? (await lerTokensDaCenaAction(cena)).dados?.tokens.find((x) => x.id === tokenId) : undefined;
      if (t && aindaCabe(t)) r = await chamar(t.revision);
    }
    if (r.ok && r.dados) filaDoToken.confirmarRevisao(tokenId, r.dados.revision);
    return r;
  }, [filaDoToken]);

  /**
   * O token pode mudar de lugar ENTRE pegar e soltar (outra janela moveu,
   * uma releitura chegou): o arrasto parte de onde ele está agora, nunca
   * da célula em que foi pego.
   */
  const barreirasRef = useRef(paredesCena.barreiras);
  barreirasRef.current = paredesCena.barreiras;
  const rotaDeAgora = useCallback((tokenId: string, pontos: Hex[], lugar?: Hex | null): Hex[] => {
    const cena = estadoCenaRef.current;
    const t = lugar ?? cena?.tokens.find((x) => x.id === tokenId);
    if (!cena || !t) return pontos;
    return rotaDaPosicaoAtual(pontos, { q: t.q, r: t.r }, {
      terreno: terrenoRealRef.current, largura: cena.cena.largura, altura: cena.cena.altura, barreiras: barreirasRef.current,
    });
  }, []);

  /**
   * A rota de células que o banco exige por baixo de um movimento sem grade,
   * desviando de quem não está em `juntos`. `null` = cercado.
   */
  const rotaLivreDeAgora = useCallback((tokenId: string, pontos: Hex[], juntos: readonly string[], lugar?: Hex | null): Hex[] | null => {
    const tokens = estadoCenaRef.current?.tokens ?? [];
    const t = tokens.find((x) => x.id === tokenId);
    const de = lugar ?? t;
    if (!t || !de || (de.q === pontos[0].q && de.r === pontos[0].r)) return pontos;
    const pegadaDe = (x: typeof t) => pegadaEfetiva({ categoria: x.tamanho, orientacao: x.orientacao, pegadaPersonalizada: x.pegadaPersonalizada });
    const ocupados = new Set(tokens.filter((x) => !juntos.includes(x.id)).flatMap((x) => projetarPegada({ q: x.q, r: x.r }, pegadaDe(x)).map(hexKey)));
    return rotaLogica({ q: de.q, r: de.r }, pontos[pontos.length - 1], pegadaDe(t), ocupados);
  }, []);

  /** Quem anda chega olhando para onde andou: o rumo dos últimos 2 metros. */
  const olharAoChegar = useCallback((pontos: readonly { q: number; r: number }[]) =>
    direcaoDoCaminho(pontos.map((h) => hexParaPixel(h, TAM)), 2 * METRO * TAM, !usaGradeRef.current) ?? undefined, []);

  /** Vira junto de outro gesto (atacar): sem item próprio no desfazer e, se for recusado, só não vira. */
  const virarPara = useCallback((tokenId: string, alvo: { q: number; r: number }) => {
    const t = tokenPorId.get(tokenId);
    if (!t) return;
    const de = hexParaPixel(corpoDe(t).centro, TAM), ate = hexParaPixel(alvo, TAM), dx = ate.x - de.x, dy = ate.y - de.y;
    const desde = estadoCenaRef.current?.tokens.find((x) => x.id === tokenId)?.direcao ?? t.direcao, para = direcaoDoVetor(dx, dy, !usaGradeRef.current);
    if (Math.hypot(dx, dy) < 1 || para === desde) return;
    orientacaoPedidaRef.current.delete(tokenId);
    const olhar = (direcao: number, revision = 0) => setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((x) => x.id === tokenId ? { ...x, direcao, revision: Math.max(x.revision, revision) } : x) } : c);
    olhar(para);
    void filaDoToken.enfileirar([tokenId], () => escreverToken(tokenId, (revisionEsperada) => apontarTokenAction({ campaignId, tokenId, direcao: para, revisionEsperada })))
      .then((r) => (r.ok && r.dados ? olhar(r.dados.direcao, r.dados.revision) : olhar(desde)), () => olhar(desde));
  }, [campaignId, escreverToken, filaDoToken, tokenPorId]);

  /**
   * Monta — sem disparar nada — o movimento de UM token: a rota
   * expandida, a inversa, e o par executar/desfazer que tanto o gesto
   * quanto o histórico usam.
   *
   * Existe separado de `onSoltarToken` por causa do arrasto em GRUPO:
   * mover N tokens é N movimentos independentes no servidor (cada um
   * com revisão e animação próprias) mas UMA operação pra quem fez o
   * gesto — um item de desfazer, não N. Isso só é possível se dá pra
   * PREPARAR cada movimento e decidir depois como agrupá-los.
   *
   * `null` = nada a fazer (token ainda carregando, ou soltou onde
   * pegou); quem chama simplesmente ignora esse.
   */
  const prepararMovimentoDeToken = useCallback((tokenId: string, rota: ReturnType<typeof montarRota>, offset?: { q: number; r: number }, trajeto?: { q: number; r: number }[], /** Andou por conta própria: chega olhando para a frente. */ vira = false): { rotulo: string; executar: (encaixeDe?: { x: number; y: number }) => Promise<boolean>; desfazer: () => Promise<void> } | null => {
    const token = tokenPorId.get(tokenId);
    if (!token) { setErroAcao("Este token ainda não terminou de carregar — tente de novo em um instante."); return null; }
    // Regra consultiva: `!rota.valida` significa "atravessa terreno
    // bloqueado" (destaque visual já mostrado durante o arrasto, ver
    // `MapaHex.tsx`), nunca mais um motivo pra recusar a confirmação —
    // habilidades/voo/teleporte/decisão do narrador podem ignorar uma
    // restrição normal. Destino ocupado por OUTRO token continua sendo
    // uma regra separada, aplicada no PATHFINDING (nunca chega a
    // existir uma rota exibida terminando lá) e revalidada no servidor.

    // Soltar exatamente onde pegou não é movimento nenhum: mesma
    // célula E mesmo deslocamento sub-célula. Sem esta guarda um
    // arrasto que ia e voltava — ou um clique que passou de raspão do
    // limiar — gravava no servidor, queimava uma revisão (fazendo a
    // PRÓXIMA escrita concorrente ser recusada) e ainda entrava no
    // histórico como um "movimento" que não moveu nada. Mesma regra que
    // a rotação já aplicava ao soltar na orientação em que já estava.
    const daqui = trajeto ? rotaLivreDeAgora(tokenId, rota.pontos, [tokenId]) : rotaDeAgora(tokenId, expandirRota(rota.pontos));
    if (!daqui) { setErroAcao("Não há espaço livre até lá."); return null; }
    const destino = daqui[daqui.length - 1];
    const offsetIgual = (offset?.q ?? 0) === token.offset.q && (offset?.r ?? 0) === token.offset.r;
    if (daqui.length < 2 || (destino.q === daqui[0].q && destino.r === daqui[0].r && offsetIgual)) return null;

    // Rota EXPANDIDA célula-a-célula, adjacente — a MESMA lista, sem
    // recálculo nenhum, tanto pra animar quanto pro `p_rota` de
    // `move_vtt_token` dentro de `moverEAnimar`. `rota.pontos` (o
    // rastro bruto do arrasto) não tem garantia de continuidade: um
    // evento de ponteiro rápido pode saltar células, e a migration
    // 0069 exige adjacência hexagonal exata entre células consecutivas
    // no servidor.
    const rotaExpandida = daqui;
    // Cópia da rota INTEIRA, revertida — nunca um salto direto
    // origem↔destino. Precisa percorrer as MESMAS células, na ordem
    // inversa, pelo mesmo motivo.
    const rotaExpandidaInvertida = [...rotaExpandida].reverse();

    // Desfazer devolve o token ao lugar EXATO de onde ele saiu, e refazer
    // ao lugar exato em que foi solto.
    async function moverEAnimar(pontos: Hex[], offsetDoGesto?: { q: number; r: number }, caminho?: { q: number; r: number }[], encaixeDe?: { x: number; y: number }, olhar?: number): Promise<boolean> {
      const movementId = crypto.randomUUID();
      const atual = estadoCenaRef.current?.tokens.find((t) => t.id === tokenId);
      const olharAntes = atual?.direcao ?? token!.direcao, direcao = olhar === olharAntes ? undefined : olhar;
      const virado = direcao === undefined ? {} : { direcao };
      const revision = atual?.revision ?? token!.revision;
      const sceneId = estadoCenaRef.current?.cena.id;
      const origemGesto = pontos[0];
      const offsetAntes = { q: atual?.offsetQ ?? 0, r: atual?.offsetR ?? 0 };
      // ROTA VELHA, TOKEN JÁ SAIU DALI — recusa ANTES de animar.
      //
      // Desfazer/refazer replayam uma rota GRAVADA. Se o token mudou de
      // lugar nesse meio-tempo (outra pessoa moveu, um movimento em
      // grupo pela metade, um passo que o servidor recusou), a origem
      // gravada não é mais a posição atual: o servidor recusa com "A
      // rota precisa começar na posição atual do token", e — porque
      // tudo aqui é otimista — o token ANIMAVA até o destino antes de
      // ser puxado de volta. Na mesa isso aparece como token se
      // mexendo sozinho e uma mensagem de erro que não explica nada.
      //
      // Checar aqui não é duplicar a regra do servidor: é não encenar
      // localmente um movimento que já se sabe que será recusado. O
      // servidor continua sendo a autoridade.
      if (atual && origemGesto && (atual.q !== origemGesto.q || atual.r !== origemGesto.r)) {
        setErroAcao(`${token!.nome} saiu do lugar desde então — desfazer/refazer não se aplica mais a este movimento.`);
        return false;
      }
      const destinoGesto = pontos[pontos.length - 1];

      // UM `Date.now()` só, pro mesmo movimento — a proteção de posição
      // local e o broadcast publicado pra outros clientes precisam
      // representar EXATAMENTE o mesmo `iniciadoEm`; duas chamadas
      // separadas podem divergir por alguns ms, o suficiente pra quebrar
      // o desempate de `decidirNovoMovimento` entre o eco deste
      // broadcast (recebido por OUTRO cliente) e qualquer coisa que
      // aconteça com este token nesse ínterim.
      const iniciadoEmOrigem = Date.now();
      const mov = iniciarMovimentoVisual({ tokenId, rotaExpandida: pontos, movementId, iniciadoEmOrigem, encaixeDe, offsetDestino: offsetDoGesto, trajeto: caminho });
      // Token oculto não vai pro canal: ele é da campanha inteira, e a
      // rota diria ao navegador do jogador por onde o token andou. As
      // outras telas do narrador recebem a posição pelo banco.
      if (sceneId && atual?.visivel !== false) {
        publicarMovimentoRef.current({
          movementId, campaignId, sceneId, tokenId,
          rota: pontos.map((h) => ({ q: h.q, r: h.r })),
          offset: offsetDoGesto ?? { q: 0, r: 0 }, trajeto: caminho, ...virado,
          revisionEsperada: revision, autorId: usuarioId ?? "",
          iniciadoEm: iniciadoEmOrigem, duracao: mov.duracaoMesa,
        });
      }

      // Otimista: aplica local antes da resposta do servidor — mas a
      // posição VISUAL continua sob controle da animação (ver
      // `Token`/`useAnimacaoToken`: o `transform` declarativo fica em
      // paz enquanto `movimentoVisual` existir), então isto nunca faz
      // o token saltar pro destino antes da animação terminar.
      setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId
        ? { ...t, q: destinoGesto.q, r: destinoGesto.r, offsetQ: offsetDoGesto?.q ?? 0, offsetR: offsetDoGesto?.r ?? 0, ...virado }
        : t) } : c);
      if (direcao !== undefined) orientacaoPedidaRef.current.delete(tokenId);

      gestoVigenteRef.current.set(tokenId, movementId);
      const r = await filaDoToken.enfileirar([tokenId], async () => {
        // O movimento anterior da fila pode ter sido recusado: parte de onde
        // o banco deixou o token, com o mesmo destino.
        const saida = filaDoToken.lugar(tokenId) ?? origemGesto;
        const rotaEnviada = caminho ? rotaLivreDeAgora(tokenId, pontos, [tokenId], saida) : rotaDeAgora(tokenId, pontos, saida);
        if (!rotaEnviada) return { ok: false as const, dados: undefined, erro: "Não há espaço livre até lá.", origem: saida };
        if (rotaEnviada.length < 2) {
          return rotaEnviada[0].q === destinoGesto.q && rotaEnviada[0].r === destinoGesto.r
            ? { ok: true as const, dados: undefined, erro: undefined }
            : { ok: false as const, dados: undefined, erro: "Há uma parede no caminho.", origem: rotaEnviada[0] };
        }
        const resposta = await escreverToken(
          tokenId,
          (revisionEsperada) => moverTokenAction({ campaignId, tokenId, rota: rotaEnviada, revisionEsperada, offset: offsetDoGesto, direcao }),
          (t) => t.q === rotaEnviada[0].q && t.r === rotaEnviada[0].r,
        );
        filaDoToken.confirmarLugar(tokenId, resposta.ok ? destinoGesto : rotaEnviada[0]);
        return { ...resposta, origem: rotaEnviada[0] };
      });
      const aindaVale = gestoVigenteRef.current.get(tokenId) === movementId;
      if (r.ok && r.dados) {
        // Posição e revisão juntas: uma releitura no meio da escrita pode ter
        // devolvido a origem. Só não toca se já há um movimento mais novo.
        setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId && t.revision <= r.dados!.revision
          ? { ...t, ...(aindaVale ? { q: destinoGesto.q, r: destinoGesto.r, offsetQ: offsetDoGesto?.q ?? 0, offsetR: offsetDoGesto?.r ?? 0, ...(direcao === undefined ? {} : { direcao: r.dados!.direcao ?? olharAntes }) } : {}), revision: r.dados!.revision }
          : t) } : c);
        setErroAcao(null);
      } else if (!r.ok && aindaVale) {
        // Recusado: reverte a posição LÓGICA pra origem deste gesto, e
        // troca a animação em andamento por uma retração curta até lá
        // — `useAnimacaoToken` detecta a troca de `movementId` em
        // pleno voo e desliza a partir de onde o token visualmente
        // estava, não de onde a rota nova "deveria" começar.
        const volta = ("origem" in r && r.origem) || origemGesto;
        const offsetVolta = volta.q === origemGesto.q && volta.r === origemGesto.r ? offsetAntes : { q: 0, r: 0 };
        setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId ? { ...t, q: volta.q, r: volta.r, offsetQ: offsetVolta.q, offsetR: offsetVolta.r, ...(direcao === undefined ? {} : { direcao: olharAntes }) } : t) } : c);
        iniciarMovimentoVisual({
          tokenId,
          rotaExpandida: [destinoGesto, volta],
          trajeto: [
            { q: destinoGesto.q + (offsetDoGesto?.q ?? 0), r: destinoGesto.r + (offsetDoGesto?.r ?? 0) },
            { q: volta.q + offsetVolta.q, r: volta.r + offsetVolta.r },
          ],
          offsetDestino: offsetVolta,
          movementId: `${movementId}:retreat`,
          duracaoOverride: DURACAO_RECONCILIACAO,
        });
        setErroAcao(r.erro ?? "Movimento recusado.");
        // Posição desatualizada nesta tela (um movimento que não chegou):
        // relê os tokens para o próximo gesto partir do lugar certo.
        if (/posição atual|desatualizada/.test(r.erro ?? "")) recarregarTokensRef.current();
      }
      return r.ok;
    }

    const chega = vira ? olharAoChegar(trajeto ?? rotaExpandida) : undefined, saiu = chega === undefined ? undefined : token.direcao;
    return {
      rotulo: `mover ${token.nome}`,
      // `encaixeDe` só no gesto: refazer pelo histórico anima a rota.
      executar: (encaixeDe?: { x: number; y: number }) => moverEAnimar(rotaExpandida, offset, trajeto, encaixeDe, chega),
      desfazer: () => moverEAnimar(rotaExpandidaInvertida, { ...token.offset }, trajeto && [...trajeto].reverse(), undefined, saiu).then(() => {}),
    };
  }, [campaignId, escreverToken, filaDoToken, iniciarMovimentoVisual, olharAoChegar, rotaDeAgora, rotaLivreDeAgora, tokenPorId, usuarioId]);

  /** Manada: este deslocamento vai contra o impulso de quem anda. */
  const contraManada = useCallback((tokenId: string, destino: { q: number; r: number } | undefined, offset?: { q: number; r: number }): { impulso?: string } => {
    const manada = manadaEm(trilhaRef.current?.efeitos ?? [], tokenId), t = tokenPorId.get(tokenId), fonte = manada?.quem ? tokenPorId.get(manada.quem) : null;
    if (!manada || !t || !fonte || !destino) return {};
    return contraOImpulso(manada, corpoDe(t).centro, { q: destino.q + (offset?.q ?? 0), r: destino.r + (offset?.r ?? 0) }, corpoDe(fonte).centro) ? { impulso: manada.id } : {};
  }, [tokenPorId]);
  const onSoltarToken = useCallback((tokenId: string, rota: ReturnType<typeof montarRota>, offset?: { q: number; r: number }, encaixe?: { x: number; y: number }, trajeto?: { q: number; r: number }[], forma?: FormaDeMover) => {
    const mov = prepararMovimentoDeToken(tokenId, rota, offset, trajeto, true);
    if (!mov) return;
    // No combate, andar gasta PA junto. Recusado, os PA voltam.
    const metros = forma === "manobrar" || forma === "saltar" || forma === "magia" ? rota.distanciaTotal : rota.custoTotal;
    const gasto = fazerNoCombate({ t: "mover", id: tokenId, metros, forma, ...contraManada(tokenId, rota.pontos[rota.pontos.length - 1], offset) });
    // Dispara na hora — otimista, sem esperar o servidor.
    void mov.executar(encaixe).then((ok) => { if (!ok) void gasto?.desfazer(); });
    executarComando({
      rotulo: mov.rotulo, autorId: usuarioId ?? "",
      executar: async () => { void gasto?.executar(); await mov.executar(); },
      desfazer: async () => { void gasto?.desfazer(); await mov.desfazer(); },
    });
  }, [contraManada, executarComando, fazerNoCombate, prepararMovimentoDeToken, usuarioId]);

  /**
   * Arrasto em GRUPO (`MapaHex` → `onSoltarTokens`): uma rota por
   * token, todas com a mesma forma.
   *
   * UMA chamada, não N. Chamadas separadas não podiam funcionar: cada
   * uma valida colisão contra a posição PERSISTIDA das outras, que
   * ainda não saíram do lugar — numa formação andando na própria
   * direção, a rota de quem vem atrás atravessa a célula de quem vai
   * na frente e o servidor recusa ("Posição indisponível"). Era o
   * sintoma visto na mesa: um token ia, o outro começava a ir e era
   * puxado de volta. `move_vtt_tokens` (migration 0126) trata o lote
   * como uma operação só — os membros não são obstáculo entre si
   * durante o percurso, e ou todos se movem ou nenhum.
   */
  const moverGrupoEAnimar = useCallback(async (movimentos: { tokenId: string; pontos: Hex[]; offset?: { q: number; r: number }; trajeto?: { q: number; r: number }[]; encaixe?: { x: number; y: number }; olhar?: number }[]): Promise<boolean> => {
    const sceneId = estadoCenaRef.current?.cena.id;
    // UM instante pro gesto inteiro: proteção local e broadcast de
    // TODOS os membros precisam do mesmo `iniciadoEm` — o grupo se move
    // junto, então não pode haver dois relógios dentro dele.
    const iniciadoEmOrigem = Date.now();
    const preparados = movimentos.map((m) => {
      const atual = estadoCenaRef.current?.tokens.find((t) => t.id === m.tokenId);
      return { ...m, atual, direcao: m.olhar === atual?.direcao ? undefined : m.olhar, revision: atual?.revision ?? 0, movementId: crypto.randomUUID() };
    });

    // Mesma recusa antecipada do movimento único (ver `moverEAnimar`):
    // se QUALQUER membro já não está na origem gravada, nada é animado
    // nem enviado. No grupo isso importa em dobro — a RPC é tudo-ou-
    // nada, então um membro fora do lugar condena o lote inteiro, e
    // animar N tokens pra depois puxar todos de volta é o pior
    // resultado possível.
    const fora = preparados.find((m) => m.atual && m.pontos[0] && (m.atual.q !== m.pontos[0].q || m.atual.r !== m.pontos[0].r));
    if (fora || preparados.some((m) => !m.atual)) {
      setErroAcao("Algum token do grupo saiu do lugar desde então — desfazer/refazer não se aplica mais a este movimento.");
      return false;
    }

    for (const m of preparados) {
      const mov = iniciarMovimentoVisual({ tokenId: m.tokenId, rotaExpandida: m.pontos, movementId: m.movementId, iniciadoEmOrigem, encaixeDe: m.encaixe, offsetDestino: m.offset, trajeto: m.trajeto });
      // Mesmo filtro do movimento único: token oculto não vai pro canal.
      if (sceneId && m.atual?.visivel !== false) {
        publicarMovimentoRef.current({
          movementId: m.movementId, campaignId, sceneId, tokenId: m.tokenId,
          rota: m.pontos.map((h) => ({ q: h.q, r: h.r })),
          offset: m.offset ?? { q: 0, r: 0 }, trajeto: m.trajeto, ...(m.direcao === undefined ? {} : { direcao: m.direcao }),
          revisionEsperada: m.revision, autorId: usuarioId ?? "",
          iniciadoEm: iniciadoEmOrigem, duracao: mov.duracaoMesa,
        });
      }
    }

    // Otimista pro grupo inteiro numa atualização só — nunca N
    // atualizações de estado que renderizariam o grupo meio movido.
    const destinos = new Map(preparados.map((m) => [m.tokenId, { ...m.pontos[m.pontos.length - 1], offset: m.offset, olha: m.direcao === undefined ? {} : { direcao: m.direcao } }]));
    setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => {
      const d = destinos.get(t.id);
      return d ? { ...t, q: d.q, r: d.r, offsetQ: d.offset?.q ?? 0, offsetR: d.offset?.r ?? 0, ...d.olha } : t;
    }) } : c);

    for (const m of preparados) { gestoVigenteRef.current.set(m.tokenId, m.movementId); if (m.direcao !== undefined) orientacaoPedidaRef.current.delete(m.tokenId); }
    const r = await filaDoToken.enfileirar(preparados.map((m) => m.tokenId), async () => {
      const resposta = await moverTokensAction({
        campaignId,
        movimentos: preparados.map((m) => ({ tokenId: m.tokenId, rota: m.pontos, offset: m.offset, direcao: m.direcao, revisionEsperada: filaDoToken.revisao(m.tokenId, m.revision) })),
      });
      if (resposta.ok) for (const x of resposta.dados?.revisoes ?? []) filaDoToken.confirmarRevisao(x.id, x.revision);
      for (const m of preparados) filaDoToken.confirmarLugar(m.tokenId, resposta.ok ? m.pontos[m.pontos.length - 1] : m.pontos[0]);
      return resposta;
    });

    if (r.ok && r.dados) {
      const revisoes = new Map(r.dados.revisoes.map((x) => [x.id, x]));
      const viraram = new Map(preparados.flatMap((m) => (m.direcao === undefined ? [] : [[m.tokenId, m.atual!.direcao]])));
      setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => {
        const x = revisoes.get(t.id);
        return x === undefined ? t : { ...t, revision: x.revision, ...(viraram.has(t.id) ? { direcao: x.direcao ?? viraram.get(t.id)! } : {}) };
      }) } : c);
      setErroAcao(null);
      return true;
    }

    // Recusado: o servidor é tudo-ou-nada, então a reversão também é —
    // o grupo inteiro volta pra origem deste gesto, cada um retraindo
    // de onde estava visualmente (mesma mecânica do movimento único).
    const origens = new Map(preparados.map((m) => [m.tokenId, { ...m.pontos[0], offsetQ: m.atual!.offsetQ, offsetR: m.atual!.offsetR, direcao: m.atual!.direcao }]));
    setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => {
      const o = origens.get(t.id);
      return o ? { ...t, ...o } : t;
    }) } : c);
    for (const m of preparados) {
      iniciarMovimentoVisual({
        tokenId: m.tokenId,
        rotaExpandida: [m.pontos[m.pontos.length - 1], m.pontos[0]],
        trajeto: [
          { q: m.pontos[m.pontos.length - 1].q + (m.offset?.q ?? 0), r: m.pontos[m.pontos.length - 1].r + (m.offset?.r ?? 0) },
          { q: m.pontos[0].q + m.atual!.offsetQ, r: m.pontos[0].r + m.atual!.offsetR },
        ],
        offsetDestino: { q: m.atual!.offsetQ, r: m.atual!.offsetR },
        movementId: `${m.movementId}:retreat`,
        duracaoOverride: DURACAO_RECONCILIACAO,
      });
    }
    setErroAcao(r.erro ?? "Movimento do grupo recusado.");
    return false;
  }, [campaignId, filaDoToken, iniciarMovimentoVisual, usuarioId]);

  const onSoltarTokens = useCallback((movimentos: { tokenId: string; rota: ReturnType<typeof montarRota>; offset?: { q: number; r: number }; trajeto?: { q: number; r: number }[]; encaixe?: { x: number; y: number } }[]) => {
    // Mesma guarda do movimento único, aplicada membro a membro: quem
    // soltou exatamente onde pegou não entra no lote (não gasta revisão
    // nem entra no histórico). Sobrando um só, o caminho é o de sempre.
    const uteis = movimentos.filter((m) => {
      const token = tokenPorId.get(m.tokenId);
      const destino = m.rota.pontos[m.rota.pontos.length - 1];
      return !!token && !!destino && (!!m.trajeto || !(destino.q === token.pos.q && destino.r === token.pos.r));
    });
    if (uteis.length === 0) return;
    if (uteis.length === 1) { onSoltarToken(uteis[0].tokenId, uteis[0].rota, uteis[0].offset, uteis[0].encaixe, uteis[0].trajeto); return; }

    const juntos = uteis.map((m) => m.tokenId);
    const pontos = uteis.map((m) => ({
      tokenId: m.tokenId, offset: m.offset, trajeto: m.trajeto,
      pontos: (m.trajeto ? rotaLivreDeAgora(m.tokenId, m.rota.pontos, juntos) : rotaDeAgora(m.tokenId, expandirRota(m.rota.pontos))) ?? [],
    })).filter((m) => m.pontos.length > 1).map((m) => ({ ...m, olhar: olharAoChegar(m.trajeto ?? m.pontos) }));
    if (pontos.length === 0) return;
    const invertidos = pontos.map((m) => ({
      tokenId: m.tokenId, pontos: [...m.pontos].reverse(),
      offset: { ...tokenPorId.get(m.tokenId)!.offset }, trajeto: m.trajeto && [...m.trajeto].reverse(),
      olhar: m.olhar === undefined ? undefined : tokenPorId.get(m.tokenId)!.direcao,
    }));
    const encaixes = new Map(uteis.map((m) => [m.tokenId, m.encaixe]));

    const gastos = uteis.flatMap((m) => fazerNoCombate({ t: "mover", id: m.tokenId, metros: m.rota.custoTotal, ...contraManada(m.tokenId, m.rota.pontos[m.rota.pontos.length - 1], m.offset) }) ?? []);
    const devolver = () => { for (const g of [...gastos].reverse()) void g.desfazer(); };
    void moverGrupoEAnimar(pontos.map((m) => ({ ...m, encaixe: encaixes.get(m.tokenId) }))).then((ok) => { if (!ok) devolver(); });
    executarComando({
      rotulo: `mover ${pontos.length} tokens`,
      autorId: usuarioId ?? "",
      executar: async () => { for (const g of gastos) void g.executar(); await moverGrupoEAnimar(pontos); },
      desfazer: async () => { devolver(); await moverGrupoEAnimar(invertidos); },
    });
  }, [contraManada, executarComando, fazerNoCombate, moverGrupoEAnimar, olharAoChegar, onSoltarToken, rotaDeAgora, rotaLivreDeAgora, tokenPorId, usuarioId]);

  // ── Rotação ────────────────────────────────────────────────────
  // A orientação NUNCA muda durante um deslocamento (preserva o
  // pathfinding/animação já aprovados) — é uma ação própria, curta,
  // sem custo de movimento nesta fase (o capítulo atual não define
  // isso). O SERVIDOR (`rotacionar_vtt_token`, migration 0071)
  // recalcula a pegada na orientação nova e revalida limites/
  // bloqueio/colisão — o otimista aqui é só UX, nunca a decisão final.
  // Rotação pra uma orientação ABSOLUTA — ponto único que de fato fala
  // com o servidor, reaproveitado pelo clique de 60° (`onRotacionarToken`,
  // abaixo) E pela alça de arrastar no mapa (`onRotacaoAlcaSolta`, mais
  // abaixo): mesma RPC canônica, mesma proteção por revisão, mesmo
  // guard contra um segundo gesto no mesmo token enquanto o primeiro
  // ainda está em voo, mesmo registro de undo/redo como UMA operação.
  // Nunca decide sozinho se DEVE girar (simetria, autorização) — quem
  // chama já filtrou isso antes.
  /**
   * Orientação contra a qual comparar e a partir da qual dar um passo:
   * a última PEDIDA enquanto o desenho ainda não a alcançou, senão a
   * desenhada. A entrada é descartada assim que o desenho a alcança —
   * é o que impede a base de ficar presa num valor antigo se outra
   * sessão girar o mesmo token.
   */
  const orientacaoBase = useCallback((tokenId: string, orientacaoDesenhada: number) => {
    const pedida = orientacaoPedidaRef.current.get(tokenId);
    if (!pedida) return orientacaoDesenhada;
    // Ainda mostrando o ponto de partida: o pedido continua sendo a
    // base. Qualquer outra coisa (chegou, ou mudou por fora) encerra.
    if (pedida.de === orientacaoDesenhada) return pedida.para;
    orientacaoPedidaRef.current.delete(tokenId);
    return orientacaoDesenhada;
  }, []);

  const aplicarRotacaoAbsoluta = useCallback((tokenId: string, novaOrientacao: number) => {
    const token = tokenPorId.get(tokenId);
    if (!token) { setErroAcao("Este token ainda não terminou de carregar — tente de novo em um instante."); return; }

    // Uma rotação deste MESMO token ainda em voo: nunca duas chamadas
    // concorrentes disputando qual revisão "esperada" é a certa. Mas
    // "não concorrer" não é "perder o pedido": guarda a orientação
    // desejada e ela é aplicada assim que a chamada atual devolver
    // (bloco `.finally` de `aplicar`). O ARRASTO da alça continua sendo
    // um gesto só — ele chama isto uma vez, ao soltar.
    if (rotacoesPendentesRef.current.has(tokenId)) {
      rotacaoEnfileiradaRef.current.set(tokenId, novaOrientacao);
      const anterior = orientacaoPedidaRef.current.get(tokenId);
      orientacaoPedidaRef.current.set(tokenId, { de: anterior?.de ?? token.direcao, para: novaOrientacao });
      return;
    }

    // UMA base pra tudo: a comparação, o `desde` que a RPC envia e o
    // par executar/desfazer do histórico. Usar a orientação DESENHADA
    // em qualquer um deles enquanto o eco do banco não chegou faz a
    // chamada partir de um ponto que já não é o atual — a RPC é
    // recusada por concorrência, e o undo volta pro lugar errado.
    const orientacaoAtual = orientacaoBase(tokenId, token.direcao);
    // Orientação igual à que já foi pedida: nunca chama RPC à toa (vale
    // tanto pro clique de 60° quanto pra alça, soltar onde já estava).
    if (novaOrientacao === orientacaoAtual) return;
    orientacaoPedidaRef.current.set(tokenId, { de: orientacaoAtual, para: novaOrientacao });

    async function aplicar(desde: number, para: number): Promise<boolean> {
      if (rotacoesPendentesRef.current.has(tokenId)) return false;
      rotacoesPendentesRef.current.add(tokenId);
      try {
        setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId ? { ...t, direcao: para } : t) } : c);
        const r = await filaDoToken.enfileirar([tokenId], () => escreverToken(tokenId,
          (revisionEsperada) => apontarTokenAction({ campaignId, tokenId, direcao: para, revisionEsperada })));
        if (r.ok && r.dados) {
          setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId ? { ...t, direcao: r.dados!.direcao, revision: Math.max(t.revision, r.dados!.revision) } : t) } : c);
          setErroAcao(null);
          return true;
        }
        // Recusado: reverte a orientação otimista pra onde ESTA chamada
        // específica começou — nunca um valor fixo, senão desfazer/
        // refazer reverteria pro lugar errado quando a chamada falha.
        setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id === tokenId ? { ...t, direcao: desde } : t) } : c);
        // Recusa: o desenho já voltou pra `desde`, que é a verdade —
        // manter uma base "pedida" aqui só faria o próximo passo sair
        // de um lugar que o servidor negou.
        orientacaoPedidaRef.current.delete(tokenId);
        setErroAcao(r.erro ?? "Rotação recusada.");
        return false;
      } finally {
        rotacoesPendentesRef.current.delete(tokenId);
      }
    }

    /** Aplica o que chegou durante a chamada — nunca mais de um passo por vez. */
    function escoarFila() {
      const proxima = rotacaoEnfileiradaRef.current.get(tokenId);
      // A entrada de `orientacaoPedidaRef` NÃO é apagada aqui de
      // propósito: a RPC ter voltado não quer dizer que o desenho já
      // mostra a orientação nova (o eco do banco ainda leva um tempo).
      // Quem apaga é `orientacaoBase`, quando os dois coincidem.
      if (proxima === undefined) return;
      rotacaoEnfileiradaRef.current.delete(tokenId);
      aplicarRotacaoAbsolutaRef.current?.(tokenId, proxima);
    }

    // Só entra no histórico de undo/redo se o servidor CONFIRMAR a
    // rotação — uma tentativa recusada (célula bloqueada, fora do
    // mapa, revisão desatualizada) não pode virar um passo de undo que
    // "desfaria" uma mudança que nunca aconteceu.
    aplicar(orientacaoAtual, novaOrientacao).then((sucesso) => {
      if (sucesso) {
        executarComando({
          rotulo: `virar ${token.nome}`,
          autorId: usuarioId ?? "",
          executar: () => aplicar(orientacaoAtual, novaOrientacao).then(() => {}),
          desfazer: () => aplicar(novaOrientacao, orientacaoAtual).then(() => {}),
        });
      } else {
        // Recusado: o que estava na fila foi pedido a partir de um
        // estado que não existe mais — descarta em vez de girar pra um
        // lugar que ninguém pediu de fato.
        rotacaoEnfileiradaRef.current.delete(tokenId);
      }
      escoarFila();
    }).catch(() => {
      // Exceção (rede caída, por exemplo): sem isto a fila ficaria
      // presa e o token pararia de aceitar rotação até o reload —
      // `escoarFila` só roda no caminho de sucesso do `.then`.
      rotacaoEnfileiradaRef.current.delete(tokenId);
      orientacaoPedidaRef.current.delete(tokenId);
      setErroAcao("Falha de rede: a direção não foi salva.");
    });
  }, [campaignId, escreverToken, executarComando, filaDoToken, orientacaoBase, tokenPorId, usuarioId]);

  // `aplicarRotacaoAbsoluta` precisa se rechamar (pra escoar a fila) sem
  // se listar como dependência de si mesma — a ref é o jeito de fechar
  // esse ciclo sem recriar o callback a cada render.
  const aplicarRotacaoAbsolutaRef = useRef<typeof aplicarRotacaoAbsoluta | null>(null);
  aplicarRotacaoAbsolutaRef.current = aplicarRotacaoAbsoluta;

  // Clique de 60° (menu contextual/HUD) — calcula a orientação alvo a
  // partir da direção relativa e delega inteiramente pra cima. Todo
  // token gira, mesmo com pegada simétrica — só muda pra qual direção
  // ele está "olhando", nunca as células ocupadas.
  const onRotacionarToken = useCallback((tokenId: string, direcao: 1 | -1) => {
    const token = tokenPorId.get(tokenId);
    if (!token) { setErroAcao("Este token ainda não terminou de carregar — tente de novo em um instante."); return; }
    // Base = a última orientação PEDIDA, se houver uma em voo/na fila.
    // Segurar E gira seis vezes e volta ao início, em vez de girar uma
    // vez só porque as outras cinco partiram todas da mesma base velha.
    const novaOrientacao = normalizarDirecao(orientacaoBase(tokenId, token.direcao) + direcao);
    aplicarRotacaoAbsoluta(tokenId, novaOrientacao);
  }, [tokenPorId, orientacaoBase, aplicarRotacaoAbsoluta]);

  /**
   * GIRAR A FORMA — a pegada, não o olhar.
   *
   * Um passo de 60° na `orientacao`, pela RPC que VALIDA
   * (`rotacionar_vtt_token`): mudar a forma muda as células ocupadas e
   * pode esbarrar em terreno ou noutro token. É por isso que ela ficou
   * fora da alça e virou ação de menu — ali a recusa é uma resposta
   * legítima, e não uma surpresa no meio de um gesto contínuo.
   */
  const girarFormaDoToken = useCallback(async (tokenId: string) => {
    const token = estadoCenaRef.current?.tokens.find((t) => t.id === tokenId);
    if (!token) return;
    const nova = (token.orientacao + 1) % 6;
    const r = await filaDoToken.enfileirar([tokenId], () => escreverToken(tokenId,
      (revisionEsperada) => rotacionarTokenAction({ campaignId, tokenId, orientacao: nova, revisionEsperada })));
    if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "A forma não cabe girada nesta posição."); return; }
    setEstadoCena((c) => (c ? {
      ...c,
      tokens: c.tokens.map((t) => (t.id === tokenId ? { ...t, orientacao: nova, revision: Math.max(t.revision, r.dados!.revision) } : t)),
    } : c));
    setErroAcao(null);
  }, [campaignId, escreverToken, filaDoToken]);

  // Alça de rotação arrastada no mapa (`MapaHex`, gesto local com
  // `setPointerCapture`) — solta numa orientação ABSOLUTA já validada
  // localmente (borda/bloqueio/colisão); aqui só resta chamar a MESMA
  // função que o clique de 60° usa. Nunca decide validade de novo —
  // `MapaHex` só chama isto quando a prévia já estava verde.
  const onRotacaoAlcaSolta = useCallback((tokenId: string, novaOrientacao: number) => {
    aplicarRotacaoAbsoluta(tokenId, novaOrientacao);
  }, [aplicarRotacaoAbsoluta]);

  // ── Gerenciamento de tokens (criar/editar/redimensionar/duplicar/
  // remover/ocultar/travar) — narrador-only, RPCs próprias (migration
  // 0073). Aplica localmente o token que a RPC devolve (nunca espera
  // o eco do Realtime pra sentir "aconteceu"), com a MESMA proteção de
  // revisão que o resto do arquivo já usa contra escrita fora de
  // ordem/duplicada.
  const mesclarTokenNoEstado = useCallback((token: NonNullable<EstadoCenaVtt>["tokens"][number]) => {
    setEstadoCena((c) => {
      if (!c) return c;
      const atual = c.tokens.find((t) => t.id === token.id);
      if (atual) {
        if (atual.revision >= token.revision) return c;
        return { ...c, tokens: c.tokens.map((t) => (t.id === token.id ? token : t)) };
      }
      return { ...c, tokens: [...c.tokens, token] };
    });
  }, []);

  const [menuContextual, setMenuContextual] = useState<{ clientX: number; clientY: number; tokenId: string | null; objetoId?: string; hex: Hex; /** O cartão já abre em Editar. */ editar?: boolean } | null>(null);
  /**
   * O Console (ficha) aberto POR CIMA da mesa, sem navegar. `null` fora
   * da casca da campanha — aí "Abrir ficha" cai no link direto pra
   * `/ficha`, que continua existindo.
   */
  const consoleDaMesa = useConsoleDaMesa();
  const fichaCompacta = useFichaCompacta();
  const definirAlvosNoMapa = consoleDaMesa?.definirAlvosNoMapa;
  const fecharAcaoToken = consoleDaMesa?.fecharAcaoToken;
  useEffect(() => () => { fecharAcaoToken?.(); definirAlvosNoMapa?.([]); }, [estadoCena?.cena.id, fecharAcaoToken, definirAlvosNoMapa]);
  // Em texto pelo mesmo motivo da visibilidade, logo abaixo.
  const chaveMeusAlvos = JSON.stringify(meusAlvos);
  useEffect(() => { definirAlvosNoMapa?.(JSON.parse(chaveMeusAlvos) as typeof meusAlvos); }, [definirAlvosNoMapa, chaveMeusAlvos]);
  // A ficha sugere na rolagem a visibilidade do token do personagem. A
  // chave em texto evita redesenhar a ficha a cada passo de token no mapa.
  const definirVisibilidadeNoMapa = consoleDaMesa?.definirVisibilidadeNoMapa;
  const visibilidadeDosMeus = JSON.stringify(tokensApresentacao.flatMap((t): VisibilidadeNoMapa[] =>
    t.characterId && t.podeControlar ? [{ tokenId: t.id, characterId: t.characterId, marcas: t.visibilidade ?? [] }] : []));
  useEffect(() => { definirVisibilidadeNoMapa?.(JSON.parse(visibilidadeDosMeus) as VisibilidadeNoMapa[]); }, [definirVisibilidadeNoMapa, visibilidadeDosMeus]);
  useEffect(() => () => definirVisibilidadeNoMapa?.([]), [definirVisibilidadeNoMapa]);
  useEffect(() => { setRadialTokenId(null); }, [estadoCena?.cena.id]);
  const [pedidoDeAtaque, setPedidoDeAtaque] = useState({ n: 0, arma: "" }), [pedidoDeTela, setPedidoDeTela] = useState<{ n: number; faz: "conjurar" | "item" | "acoes" | "ponto" | "ficha"; ponto?: PontoDaProva & { ancora: { x: number; y: number } }; pedido?: PedidoDaFicha }>({ n: 0, faz: "conjurar" });
  const filaDeItens = useRef<Promise<void>>(Promise.resolve());
  /** Atacar, Conjurar, Usar item e Ações usam as telas do combate, com ou sem ele. `false`: não é a vez deste token. */
  const agirNaMesaRef = useRef<(tokenId: string, categoria: CategoriaAcaoToken | "acoes", arma?: string) => boolean>(() => false);
  /** O que se escolheu na ficha, para o token do personagem fazer. */
  const daFichaRef = useRef<{ pode: (tokenId: string, x: PedidoDaFicha) => boolean; fazer: (tokenId: string, x: PedidoDaFicha) => void }>({ pode: () => false, fazer: () => {} });
  const abrirRadial = useCallback((id: string) => {
    const t = tokenPorId.get(id);
    if (!t?.characterId || !t.podeControlar || !consoleDaMesa) return;
    fecharCartaoObjeto();
    setMenuContextual(null);
    consoleDaMesa.aquecer();
    setRadialTokenId(id);
  }, [tokenPorId, consoleDaMesa, fecharCartaoObjeto]);
  const escolherAcaoToken = (categoria: CategoriaAcaoToken) => {
    const t = radialTokenId ? tokenPorId.get(radialTokenId) : null;
    if (t?.characterId && t.podeControlar && !agirNaMesaRef.current(t.id, categoria)) consoleDaMesa?.abrirAcaoToken(t.characterId, { tokenId: t.id, categoria });
    fecharRadial();
  };
  const abrirAbaAcoesDoToken = () => {
    const t = radialTokenId ? tokenPorId.get(radialTokenId) : null;
    if (t?.characterId && t.podeControlar && !agirNaMesaRef.current(t.id, "acoes")) consoleDaMesa?.abrir(t.characterId, "acoes");
    fecharRadial();
  };
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[aria-modal="true"]') || elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const tecla = e.key.toLowerCase();
      const categoria = ({ q: "atacar", w: "conjurar", e: "item" } as const)[tecla as "q" | "w" | "e"];
      if (tecla !== "a" && tecla !== "r" && !categoria) return;

      let tokenId = selecionadoId;
      // SEM SELEÇÃO: se o jogador EDITA um único personagem e ele tem
      // token nesta cena, não há dúvida de quem age — abre as ações dele.
      // Com dois ou mais, adivinhar seria pior que não fazer nada.
      if (!tokenId) {
        if (ehNarrador || controlledCharacterIds.length !== 1) return;
        const doPersonagem = [...tokenPorId.values()].filter((t) => t.characterId === controlledCharacterIds[0] && t.podeControlar);
        if (doPersonagem.length !== 1) return;
        tokenId = doPersonagem[0].id;
      }

      const token = tokenPorId.get(tokenId);
      if (!token?.characterId || !token.podeControlar || !consoleDaMesa) return;
      e.preventDefault();
      if (tecla === "a") { abrirRadial(tokenId); return; }
      if (tecla === "r") { fecharCartaoObjeto(); setMenuContextual(null); fecharRadial(); if (!agirNaMesaRef.current(token.id, "acoes")) consoleDaMesa.abrir(token.characterId, "acoes"); return; }
      fecharCartaoObjeto();
      setMenuContextual(null);
      fecharRadial();
      if (categoria && agirNaMesaRef.current(token.id, categoria)) return;
      consoleDaMesa.aquecer();
      consoleDaMesa.abrirAcaoToken(token.characterId, { tokenId: token.id, categoria });
    };
    window.addEventListener("keydown", ouvir);
    return () => window.removeEventListener("keydown", ouvir);
  }, [abrirRadial, selecionadoId, ehNarrador, controlledCharacterIds, tokenPorId, consoleDaMesa, fecharCartaoObjeto, fecharRadial]);
  // As ações da ficha precisam saber qual token é do personagem.
  useEffect(() => {
    if (!consoleDaMesa) return;
    const tokenDe = (characterId: string) => {
      const dele = [...tokenPorId.values()].filter((t) => t.characterId === characterId && t.podeControlar);
      return dele.length === 1 ? dele[0].id : null;
    };
    consoleDaMesa.registrarAcoesNoMapa({
      pode: (characterId, pedido) => { const id = tokenDe(characterId); return !!id && daFichaRef.current.pode(id, pedido); },
      fazer: (characterId, pedido) => {
        const id = tokenDe(characterId);
        if (!id) return;
        // Em combate age quem está selecionado: primeiro seleciona, depois faz.
        setSelecionadoId(id);
        requestAnimationFrame(() => daFichaRef.current.fazer(id, pedido));
      },
    });
    return () => consoleDaMesa.registrarAcoesNoMapa(null);
  }, [consoleDaMesa, tokenPorId]);
  const fluxoTokenRef = useRef(fluxoToken);
  useEffect(() => { fluxoTokenRef.current = fluxoToken; }, [fluxoToken]);
  const [confirmandoRemocao, setConfirmandoRemocao] = useState<TokenApresentacao | null>(null);
  /** Remoção em LOTE (TOK-04) — separada da única para o texto poder dizer quantos. */
  const [confirmandoRemocaoLote, setConfirmandoRemocaoLote] = useState<TokenApresentacao[] | null>(null);

  useEffect(() => {
    if (!ehNarrador) return;
    lerDaMesa(campaignId, "personagens")
      .then((r) => { if (r.ok && r.dados) setPersonagensNarrador(r.dados); })
      .catch(() => { /* lista vazia: o formulário segue utilizável sem vínculo de ficha */ });
  }, [ehNarrador, campaignId]);

  function valoresPadraoNovoToken(): ValoresFormularioToken {
    // Nome nasce VAZIO — placeholder no campo, nunca "Novo token"
    // preenchido (sigla acompanha: `sugerirSigla("")` também é vazia).
    // `q`/`r`/`orientacao` são placeholders inertes aqui: a âncora e a
    // orientação REAIS de um token novo só nascem na fase de
    // posicionamento (`fluxoToken.fase === "posicionando"`), nunca
    // deste objeto — ver `_shell/GerenciadorToken.tsx`.
    return {
      nome: "", sigla: "", lado: "pn", vertente: "nenhuma",
      tamanho: "medio", orientacao: 0, q: 0, r: 0,
      characterId: null, visivel: true, bloqueado: false, retratoUrl: null, retratoArquivo: null,
      pvAtual: null, pvMax: null,
      peAtual: null, peMax: null, manaAtual: null, manaMax: null,
      condicoes: [],
    };
  }
  function valoresDeToken(t: TokenApresentacao): ValoresFormularioToken {
    return {
      nome: t.nome, sigla: t.sigla, lado: t.lado, vertente: t.vertente,
      tamanho: t.tamanho, orientacao: t.orientacao, q: t.pos.q, r: t.pos.r,
      characterId: t.characterId, visivel: t.visivel, bloqueado: t.bloqueado,
      // Só endereço de verdade: em arquivo e avatar herdado, `t.retrato` é
      // um link assinado que expira e não pode ser gravado no token.
      retratoUrl: t.origemRetrato === "endereco" ? t.retrato : null,
      retratoArquivo: null,
      pvAtual: t.pv, pvMax: t.pvMax,
      peAtual: t.pe, peMax: t.peMax, manaAtual: t.mana, manaMax: t.manaMax,
      condicoes: [...t.condicoes],
    };
  }

  /** Fecha as janelas de botão — parte da regra de UMA JANELA POR VEZ. */
  const fecharJanelasDeBotao = useCallback(() => {
    setPainelCamadasAberto(false);
    setPainelCenasAberto(false);
  }, []);

  const abrirCriarToken = useCallback(() => {
    fecharJanelasDeBotao();
    setFluxoToken({ fase: "escolhendo" });
  }, [fecharJanelasDeBotao]);
  /**
   * "Adicionar à cena" / soltar um personagem do diretório no mapa —
   * entra no fluxo CANÔNICO de criação de token já na fase de
   * POSICIONAMENTO, com o rascunho preenchido a partir do documento
   * (nome, sigla, `characterId`, lado derivado do tipo) e a âncora do
   * ponto onde foi solto (quando houver).
   *
   * Nada aqui persiste nada: quem chama a RPC continua sendo
   * `confirmarPosicionamento`, com a MESMA validação de
   * pegada/terreno/ocupação, o mesmo fantasma, o mesmo Q/E pra girar e
   * a mesma mensagem de erro. Não existe um segundo caminho de
   * persistência de token — e o documento do diretório não é movido
   * nem substituído: o token é uma instância da cena vinculada a ele.
   */
  /**
   * Quem está sendo arrastado do painel, enquanto o arrasto dura.
   *
   * É REF e não estado: só o `dragover` lê, e ele já dispara dezenas de
   * vezes por segundo — um `setState` por quadro do gesto rerenderizaria
   * a mesa inteira pra não mudar nada na tela.
   */
  const personagemArrastadoRef = useRef<PersonagemArrastado | null>(null);

  const iniciarTokenDePersonagem = useCallback((p: PersonagemArrastado, ancora: Hex | null = null) => {
    if (!estadoCena || !ehNarrador) return;
    setFerramenta("interagir");
    setFluxoToken({ fase: "posicionando", rascunho: naCamadaAtual(rascunhoDePersonagem(p)), ancora, orientacao: 0 });
  }, [estadoCena, ehNarrador]);


  // Células ocupadas por OUTROS tokens (nunca o que está sendo editado
  // ou posicionado) — usado pelo fantasma de posicionamento, pela
  // revalidação de redimensionar (modo editar) e pela busca de posição
  // livre da duplicação.
  const ocupadosExcluindo = useCallback((idExcluir: string | null): Set<string> => {
    const s = new Set<string>();
    for (const t of tokensApresentacao) {
      if (t.id === idExcluir) continue;
      const pegada = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
      for (const c of projetarPegada(t.pos, pegada)) s.add(hexKey(c));
    }
    return s;
  }, [tokensApresentacao]);

  /** Cena sem grade: cabe um token neste ponto exato? Devolve também como o banco registra o lugar. */
  const lugarLivre = useCallback((exato: PontoAxial, pegada: ReturnType<typeof pegadaEfetiva>, reservados: Iterable<Reserva> = []) => {
    const corpo = corpoDoToken(exato, pegada);
    const cena = estadoCena?.cena;
    const fora = [...reservados], ocupados = new Set([...ocupadosExcluindo(null), ...fora.flatMap((x) => x.celulas)]);
    const cabe = !!cena && dentroDoMapa(celulaDe(exato), cena.largura, cena.altura)
      && !pegadaBloqueada(terrenoReal, [celulaDe(corpo.centro)])
      && !tokensApresentacao.some((t) => corposSobrepostos(corpo, corpoDe(t))) && !fora.some((x) => corposSobrepostos(corpo, x.corpo));
    const lugar = cabe ? ancorar(exato, pegada, ocupados) : null;
    const rota = lugar && rotaLogica(lugar.ancora, lugar.ancora, pegada, ocupados);
    return { corpo, pouso: lugar && rota ? { ...lugar, rota } : null };
  }, [estadoCena?.cena, ocupadosExcluindo, terrenoReal, tokensApresentacao]);

  // Referência ESTÁVEL entre renders (nunca um `Set` novo por chamada
  // inline em JSX/useMemo — loop de update infinito já visto nesta
  // base de código antes). Editar exclui o próprio token; criar/
  // posicionar não exclui ninguém (`null` — o token ainda não existe).
  const idTokenEmEdicao = fluxoToken?.fase === "configurando" && fluxoToken.modo === "editar" ? fluxoToken.tokenId : null;
  const ocupadosPorOutros = useMemo(
    () => ocupadosExcluindo(idTokenEmEdicao),
    [ocupadosExcluindo, idTokenEmEdicao],
  );

  /** Reflete na cena o retrato que o servidor acabou de gravar. */
  const aplicarRetratoSalvo = useCallback((tokenId: string, dados: unknown): string | null => {
    const salvo = dados as { revision?: number; retrato_image_id?: string | null } | null;
    if (!salvo || typeof salvo.revision !== "number") return null;
    const revision = salvo.revision;
    const novoId = salvo.retrato_image_id ?? null;
    filaDoToken.confirmarRevisao(tokenId, revision);
    setEstadoCena((c) => (c ? {
      ...c,
      tokens: c.tokens.map((tk) => (tk.id === tokenId ? {
        ...tk, revision: Math.max(tk.revision, revision), retratoImageId: novoId,
        retratoUrl: novoId ? null : tk.retratoUrl, retratoEfetivoId: novoId ?? tk.retratoEfetivoId,
      } : tk)),
    } : c));
    return novoId;
  }, [filaDoToken]);

  /**
   * ENVIA O RETRATO de um token que já existe: reservar pela intenção,
   * `PUT` na capability, finalizar. Devolve o id da imagem ligada ao
   * token; lança se o retrato não foi trocado.
   */
  const enviarRetratoDoToken = useCallback(async (tokenId: string, revision: number, imagem: ImagemPreparada): Promise<string | null> => {
    const reserva = await reservarUploadAction(campaignId, imagem.sha256, "retrato", tokenId);
    if (!reserva.ok || !reserva.dados) throw new Error(reserva.erro ?? "Não foi possível preparar o envio.");
    const { reutilizado, assetId, uploadUrl, reservaId } = reserva.dados;
    if (!reutilizado) await enviarParaUrlAssinada(uploadUrl!, imagem.blob);

    // Conteúdo repetido já está lá: liga direto, sem subir de novo.
    const fim = await filaDoToken.enfileirar([tokenId], () => {
      const atual = filaDoToken.revisao(tokenId, revision);
      return reutilizado
        ? definirRetratoImagemAction(campaignId, tokenId, assetId, atual)
        : finalizarUploadRetratoAction(campaignId, reservaId!, imagem.sha256, tokenId, atual);
    });
    if (!fim.ok) throw new Error(fim.erro ?? "Não foi possível concluir o envio.");
    const imageId = aplicarRetratoSalvo(tokenId, fim.dados);

    if (imagem.inteira) {
      const r = await guardarImagemInteiraAction(campaignId, imagem.sha256, { tokenId }, dadosDaInteira(imagem.inteira))
        .catch(() => ({ ok: false, erro: undefined }));
      if (!r.ok) setErroAcao(`O retrato foi salvo só com o recorte: ${r.erro ?? "a imagem inteira não subiu."}`);
    }
    return imageId;
  }, [campaignId, filaDoToken, aplicarRetratoSalvo]);

  // ── Editar (modo "editar" — nunca reposiciona/rotaciona; ver
  // cabeçalho de `_shell/GerenciadorToken.tsx`) ─────────────────────
  const editarToken = useCallback(async (tokenId: string, original: ValoresFormularioToken, valores: ValoresFormularioToken): Promise<{ ok: boolean; erro?: string; token?: NonNullable<EstadoCenaVtt>["tokens"][number] }> => {
    if (!estadoCena) return { ok: false, erro: "Cena ainda não carregou." };

    // UMA chamada — `edit_vtt_token` (migration 0076) aplica campos de
    // identidade/estado E tamanho (quando mudou) na MESMA transação no
    // servidor: nunca deixa metade da edição salva se o tamanho novo
    // não couber (colisão/borda/bloqueio). Orientação nunca muda por
    // aqui — sem UI pra isso — o servidor revalida a pegada nova
    // contra a orientação/âncora JÁ PERSISTIDAS, não recebe nenhuma
    // das duas como parâmetro.
    const tokenAtual = tokenPorId.get(tokenId);
    if (!tokenAtual) return { ok: false, erro: "Token não encontrado." };

    async function aplicarEdicao(v: ValoresFormularioToken): Promise<{ ok: boolean; erro?: string; token?: NonNullable<EstadoCenaVtt>["tokens"][number] }> {
      const r = await filaDoToken.enfileirar([tokenId], () => editarTokenAction({
        campaignId, tokenId, nome: v.nome, sigla: v.sigla, lado: v.lado, vertente: v.vertente,
        characterId: v.characterId, retratoUrl: v.retratoUrl,
        pvAtual: v.pvAtual, pvMax: v.pvMax,
        peAtual: v.peAtual, peMax: v.peMax,
        manaAtual: v.manaAtual, manaMax: v.manaMax,
        condicoes: v.condicoes, tamanho: v.tamanho,
        revisionEsperada: filaDoToken.revisao(tokenId, estadoCenaRef.current?.tokens.find((t) => t.id === tokenId)?.revision ?? tokenAtual!.revision),
      }));
      if (!r.ok || !r.dados) return { ok: false, erro: r.erro };
      filaDoToken.confirmarRevisao(tokenId, r.dados.token.revision);
      mesclarTokenNoEstado(r.dados.token);
      return { ok: true, token: r.dados.token };
    }

    const resultado = await aplicarEdicao(valores);
    if (!resultado.ok || !resultado.token) return { ok: false, erro: resultado.erro };

    // A imagem sobe depois dos campos; o id novo fica para o refazer.
    const imagemAnterior = tokenAtual.retratoImageId;
    let imagemNova: string | null = null;
    let erroImagem: string | null = null;
    if (valores.retratoArquivo) {
      try {
        imagemNova = await enviarRetratoDoToken(tokenId, resultado.token.revision, valores.retratoArquivo);
      } catch (e) {
        erroImagem = `A imagem não subiu${e instanceof Error ? `: ${e.message}` : "."} O resto foi salvo.`;
      }
    }
    async function ligarImagem(imageId: string | null): Promise<void> {
      const r = await filaDoToken.enfileirar([tokenId], () => definirRetratoImagemAction(
        campaignId, tokenId, imageId, filaDoToken.revisao(tokenId, tokenAtual!.revision),
      ));
      if (!r.ok) throw new Error(r.erro ?? "Não foi possível trocar o retrato.");
      aplicarRetratoSalvo(tokenId, r.dados);
    }

    // `.catch()` aqui — não porque undo/redo precise de retry (a UI
    // não oferece isso pra esta ação), mas porque sem ele uma rejeição
    // de rede durante um `Ctrl+Z`/`Ctrl+Shift+Z` vira uma promise
    // rejeitada sem ninguém escutando: nenhum erro aparece, e o
    // usuário nunca sabe que o desfazer/refazer não teve efeito real
    // no servidor. Mesmo aviso que qualquer outra ação recusada já usa.
    executarComando({
      rotulo: `editar ${valores.nome}`,
      autorId: usuarioId ?? "",
      executar: () => aplicarEdicao(valores).then((r) => (r.ok && imagemNova ? ligarImagem(imagemNova) : undefined)).catch((e: unknown) => setErroAcao(e instanceof Error ? `Falha de rede ao refazer: ${e.message}` : "Falha de rede ao refazer a edição.")),
      // O retrato volta antes: a edição seguinte relê o token inteiro.
      desfazer: () => (imagemNova ? ligarImagem(imagemAnterior) : Promise.resolve()).then(() => aplicarEdicao(original)).then(() => {}).catch((e: unknown) => setErroAcao(e instanceof Error ? `Falha de rede ao desfazer: ${e.message}` : "Falha de rede ao desfazer a edição.")),
    });
    if (erroImagem) return { ok: false, erro: erroImagem, token: resultado.token };
    if (valores.retratoArquivo) URL.revokeObjectURL(valores.retratoArquivo.previewUrl);
    return { ok: true, token: resultado.token };
  }, [campaignId, estadoCena, filaDoToken, tokenPorId, mesclarTokenNoEstado, executarComando, usuarioId, enviarRetratoDoToken, aplicarRetratoSalvo]);
  const confirmarEdicaoToken = useCallback((valores: ValoresFormularioToken): Promise<{ ok: boolean; erro?: string }> => (
    !fluxoToken || fluxoToken.fase !== "configurando" || fluxoToken.modo !== "editar"
      ? Promise.resolve({ ok: false, erro: "Nada pra confirmar." })
      : editarToken(fluxoToken.tokenId, fluxoToken.valoresIniciais, valores)
  ), [fluxoToken, editarToken]);

  type TokenDaCena = NonNullable<EstadoCenaVtt>["tokens"][number];
  /** O último que o servidor devolveu: a tela ainda pode não ter redesenhado. */
  const tokenLido = useRef(new Map<string, TokenDaCena>());
  const filaDeEdicoes = useRef<Promise<unknown>>(Promise.resolve());
  const editarTokenRef = useRef(editarToken);
  editarTokenRef.current = editarToken;
  /** Muda só o que veio, uma edição por vez e sempre sobre o token mais novo. Devolve o que o servidor recusou. */
  const editarCampos = (tokenId: string, e: EdicaoDoToken & { retratoArquivo?: ImagemPreparada }): Promise<string | null> => {
    const cheio = (max: number | null | undefined, velho: number | null, atual: number | null) => (max === undefined ? atual : max === null ? null : velho === null || atual === null ? max : Math.min(atual, max));
    const fazer = async (): Promise<string | null> => {
      await filaDeCondicoes.current;
      for (let vez = 0; ; vez++) {
        const naTela = estadoCenaRef.current?.tokens.find((t) => t.id === tokenId), lido = tokenLido.current.get(tokenId);
        const t = lido && (!naTela || lido.revision > naTela.revision) ? lido : naTela;
        if (!t) return "Token não encontrado.";
        const antes = valoresDeToken(tokenApresentacaoDe(t, {}));
        const r = await editarTokenRef.current(tokenId, antes, {
          ...antes, ...e, retratoArquivo: e.retratoArquivo ?? null, ...(e.nome !== undefined ? { sigla: sugerirSigla(e.nome) } : {}),
          pvAtual: cheio(e.pvMax, antes.pvMax, antes.pvAtual), peAtual: cheio(e.peMax, antes.peMax, antes.peAtual), manaAtual: cheio(e.manaMax, antes.manaMax, antes.manaAtual),
        });
        if (r.token) tokenLido.current.set(tokenId, r.token);
        if (r.ok) return null;
        // Mudou no servidor no meio do caminho: relê e tenta mais uma vez. Se não mudou, a recusa é de verdade.
        const cena = estadoCenaRef.current?.cena.id, lidos = vez || r.token || !cena ? null : await lerTokensDaCenaAction(cena), novo = lidos?.dados?.tokens.find((x) => x.id === tokenId);
        if (!novo || novo.revision <= t.revision) return r.erro ?? "Mudança recusada.";
        tokenLido.current.set(tokenId, novo);
        filaDoToken.confirmarRevisao(tokenId, novo.revision);
        mesclarTokenNoEstado(novo);
      }
    };
    const feito = filaDeEdicoes.current.then(fazer).catch(() => "Falha de rede: a mudança não foi salva.");
    filaDeEdicoes.current = feito;
    return feito;
  };

  // ── Fechamento do formulário de configurar (`GerenciadorToken`,
  // fase "configurando") — PONTO ÚNICO, chamado por X/Cancelar/
  // backdrop/Esc, sempre através do mesmo `onFechar` passado pro
  // componente (nunca um `setFluxoToken(null)` duplicado inline em
  // outro lugar). Propriedades exigidas, todas já verdadeiras por
  // CONSTRUÇÃO, não por acaso:
  //  - idempotente: `setFluxoToken(null)` chamado duas vezes (ex.:
  //    duplo clique no X) não tem efeito extra na segunda vez;
  //  - nunca depende de rede: a fase "configurando" nunca chama RPC
  //    nenhuma pra fechar (só "Continuar para posicionar", que é uma
  //    transição DIFERENTE, tratada por `iniciarPosicionamento`);
  //  - limpa todo estado transitório do formulário: `valores`/`erro`/
  //    `enviando`/`enviandoRef`/`siglaEditadaManualmente` vivem
  //    inteiramente DENTRO de `GerenciadorToken`, que DESMONTA por
  //    completo assim que `fluxoToken.fase` deixa de ser
  //    "configurando" (render condicional, sem key preservada) — o
  //    React descarta esse estado sozinho, não há nada pra "limpar"
  //    manualmente aqui;
  //  - devolve foco com segurança: o próprio `GerenciadorToken` já
  //    restaura foco no cleanup do seu efeito de montagem, que roda
  //    garantidamente ao desmontar (`.focus()` num nó desconectado é
  //    no-op inofensivo, nunca lança);
  //  - nunca reabre por conta própria: nenhum efeito em lugar nenhum
  //    deste arquivo escreve `fluxoToken` de volta pra "configurando"
  //    sozinho — as duas ÚNICAS transições PARA "configurando" são
  //    `abrirCriarToken`/`abrirEditarToken` (ação explícita do
  //    usuário) e `voltarParaEditarToken` (idem, botão "Voltar para
  //    editar"), nunca um efeito reativo a outra coisa.
  const fecharGerenciador = useCallback(() => { setFluxoToken(null); }, []);

  // ── Posicionamento de token novo (fluxo de criação em duas etapas)
  // ──────────────────────────────────────────────────────────────
  // A fase "configurando" só entrega um RASCUNHO validado (nunca uma
  // RPC) — a âncora/orientação reais nascem aqui, a partir do primeiro
  // hover sobre o mapa: o narrador pode abrir "Adicionar token" e só
  // decidir onde depois, sem nenhuma posição herdada do clique que
  // abriu o menu contextual.
  const iniciarPosicionamento = useCallback((rascunho: ValoresFormularioToken) => {
    setFluxoToken((f) => {
      const ancoraPreservada = f?.fase === "configurando" && f.modo === "criar" ? f.ancoraPreservada : null;
      const orientacaoPreservada = f?.fase === "configurando" && f.modo === "criar" ? f.orientacaoPreservada : 0;
      return { fase: "posicionando", rascunho, ancora: ancoraPreservada, orientacao: orientacaoPreservada };
    });
  }, []);

  // "Voltar para editar" — reabre o formulário com os dados do
  // rascunho preservados, e lembra a âncora/orientação já escolhidas
  // (se houver) pra devolver ao continuar de novo. "Continuar retorna
  // ao posicionamento" (pedido explícito) — nunca reseta o progresso.
  const voltarParaEditarToken = useCallback(() => {
    setFluxoToken((f) => {
      if (!f || (f.fase !== "posicionando" && f.fase !== "erro")) return f;
      return { fase: "configurando", modo: "criar", valoresIniciais: f.rascunho, ancoraPreservada: f.ancora, orientacaoPreservada: f.orientacao };
    });
  }, []);

  // Esc durante o posicionamento: cancela por completo — descarta o
  // rascunho, nunca chama RPC, nunca cria/remove linha nenhuma.
  const cancelarPosicionamento = useCallback(() => setFluxoToken(null), []);

  // ── Troca de ferramenta — ÚNICO ponto que escreve `ferramenta`
  // (exceto o retorno pra "interagir" no sucesso de `confirmarPosicionamento`,
  // que já está desligando `fluxoToken` no mesmo instante). Lê o
  // fluxo via REF (nunca o `fluxoToken` capturado no closure) porque
  // os atalhos de teclado/clique podem disparar entre um render e o
  // próximo:
  //  - "enviando": bloqueada — uma RPC de criação já está em voo, não
  //    dá pra trocar de ferramenta silenciosamente por baixo dela.
  //  - "posicionando"/"erro": cancela primeiro (descarta o rascunho,
  //    nunca chama RPC) e SÓ ENTÃO troca — exceto se a ferramenta
  //    pedida já é a ativa (nada a cancelar).
  //  - "configurando" em modo criar: fecha a janela antes da troca.
  const trocarFerramenta = useCallback((nova: FerramentaId) => {
    const f = fluxoTokenRef.current;
    const fase = f && (f.fase === "posicionando" || f.fase === "enviando" || f.fase === "erro") ? f.fase : null;
    const decisao = decidirTrocaFerramenta(fase, nova, ferramenta);
    if (decisao === "bloqueada") return;
    if (decisao === "cancelar-e-trocar") cancelarPosicionamento();
    if ((f?.fase === "configurando" && f.modo === "criar") || f?.fase === "escolhendo" || f?.fase === "nomeando") fecharGerenciador();
    // Trocar de ferramenta descarta a seleção e o rascunho do objeto.
    if (nova !== "objetos") {
      setObjetoSelecionadoId(null);
      setRascunhoEdicaoObjeto(null);
      setDeltaPdObjeto("");
    }
    // Seleção de imagem é ponteiro local, como a de objeto: sair da
    // ferramenta desmarca, senão as alças de escala continuariam
    // desenhadas sob uma ferramenta que não as opera.
    if (nova !== "imagens" && !(nova === "interagir" && editandoImagensRef.current)) imgs.setSelecionadaId(null);
    // UMA JANELA POR VEZ: entre ferramentas isso já era automático (a
    // janela é a ferramenta ativa), mas Camadas e o Catálogo são
    // janelas de BOTÃO e ficavam abertas por cima. Abrir uma
    // ferramenta fecha as duas.
    setPainelCamadasAberto(false);
    setPainelCenasAberto(false);
    setFerramenta(nova);
  }, [ferramenta, cancelarPosicionamento, fecharGerenciador]);

  const alternarCriarToken = useCallback(() => {
    const fluxo = fluxoTokenRef.current;
    if (!estadoCenaRef.current || fluxo?.fase === "enviando") return;
    if (fluxo?.fase === "escolhendo") { fecharGerenciador(); return; }
    trocarFerramenta("interagir");
    abrirCriarToken();
  }, [abrirCriarToken, fecharGerenciador, trocarFerramenta]);

  const moverPosicionamento = useCallback((hex: Hex) => {
    setFluxoToken((f) => (f && (f.fase === "posicionando" || f.fase === "erro") ? { ...f, ancora: hex } : f));
  }, []);

  /**
   * Conversor TELA → HEX exposto por `MapaHex` (ver a prop
   * `onConversorHexDaTela`). O arrasto HTML5 do painel dispara
   * `dragover`/`drop` no CONTÊINER do mapa, fora do `<svg>`, então não
   * dá pra ler o hex pelos handlers de ponteiro de lá — e refazer a
   * conta de câmera aqui duplicaria a matemática que já existe.
   */
  const conversorHexRef = useRef<((clientX: number, clientY: number) => Hex | null) | null>(null);
  const guardarConversorHex = useCallback((fn: ((clientX: number, clientY: number) => Hex | null) | null) => {
    conversorHexRef.current = fn;
  }, []);
  const [arrastandoPersonagem, setArrastandoPersonagem] = useState(false);
  /** Handouts no mapa (Organizador, fase 7): o narrador arrasta da lista e vira pino. */
  const pinosHandout = usePinosDeHandout(campaignId, estadoCena?.cena.id ?? null);
  const relerPinosHandout = pinosHandout.reler;
  /* "Colocar no mapa" no Organizador: a janela fecha e o narrador escolhe
     o ponto com o mouse (ColocarHandout); o pino nasce escondido e o menu
     dele já abre. */
  const [colocandoHandout, setColocandoHandout] = useState<{ entryId: string; titulo: string } | null>(null);
  useEffect(() => {
    if (!ehNarrador) return;
    const por = (e: Event) => {
      if (!estadoCena?.cena.id) { setErroAcao("Abra uma cena para colocar o handout no mapa."); return; }
      setColocandoHandout((e as CustomEvent<{ entryId: string; titulo: string }>).detail);
    };
    window.addEventListener(EVENTO_POR_NO_MAPA, por);
    return () => window.removeEventListener(EVENTO_POR_NO_MAPA, por);
  }, [ehNarrador, estadoCena?.cena.id]);
  const colocarHandoutEm = useCallback((hex: Hex) => {
    const alvo = colocandoHandout, cenaId = estadoCena?.cena.id;
    setColocandoHandout(null);
    if (!alvo || !cenaId) return;
    void porPino(campaignId, alvo.entryId, cenaId, hex.q, hex.r).then(async (r) => {
      if (!r.ok) { setErroAcao(r.error); return; }
      await relerPinosHandout();
      selecionarPino(r.data);
    });
  }, [colocandoHandout, estadoCena?.cena.id, campaignId, relerPinosHandout]);
  const cancelarColocarHandout = useCallback(() => setColocandoHandout(null), []);
  // Pino de handout fica em qualquer ponto do mapa, fora da grade.
  const paraHex = useCallback((x: number, y: number) => conversorPontoRef.current?.(x, y) ?? null, []);

  const aoArrastarSobreMapa = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(MIME_HANDOUT)) {
      if (!ehNarrador) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      return;
    }
    // Jogador também solta aqui: o painel só deixa ele arrastar os
    // personagens que controla, e `create_vtt_token` confere de novo.
    if (!e.dataTransfer.types.includes(MIME_PERSONAGEM_ARRASTADO)) return;
    // `preventDefault` é o que faz o navegador aceitar o drop; sem ele
    // o `onDrop` nunca dispara.
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setArrastandoPersonagem(true);
    const hex = conversorHexRef.current?.(e.clientX, e.clientY) ?? null;
    if (!hex) return;
    /* A PRÉVIA COMEÇA AQUI, não no clique. Enquanto o arrasto passa
       por cima do mapa, o token já aparece na célula sob o ponteiro —
       com a cor, o tamanho e a validação de sempre. Antes isto só
       movia um fantasma que ainda não existia: a fase de posicionar
       começava ao SOLTAR, e durante o arrasto o mapa não dizia nada
       sobre o que ia acontecer nem onde.

       A carga vem do painel por prop (`personagemArrastadoRef`): no
       `dragover` o navegador não deixa ler o `dataTransfer`, só os
       tipos. */
    const arrastado = personagemArrastadoRef.current;
    if (!fluxoTokenRef.current && arrastado) {
      setFerramenta("interagir");
      setFluxoToken({ fase: "posicionando", rascunho: naCamadaAtual(rascunhoDePersonagem(arrastado)), ancora: hex, orientacao: 0 });
      return;
    }
    moverPosicionamento(hex);
  }, [moverPosicionamento, ehNarrador]);

  /**
   * ENVIA O RETRATO de um token recém-criado. Não bloqueia nem desfaz
   * nada: se o envio falhar, o token continua no mapa com a sigla e o
   * aviso conta o que aconteceu.
   */
  const enviarRetratoDoRascunho = useCallback(async (tokenId: string, revision: number, imagem: ImagemPreparada) => {
    try {
      await enviarRetratoDoToken(tokenId, revision, imagem);
    } catch (e) {
      setErroAcao(e instanceof Error
        ? `O token foi criado, mas a imagem não subiu: ${e.message}`
        : "O token foi criado, mas a imagem não subiu.");
    } finally {
      URL.revokeObjectURL(imagem.previewUrl);
    }
  }, [enviarRetratoDoToken]);

  /** Cabe aqui? `null` = não. Sem grade, devolve também o ponto exato. */
  const lugarParaCriar = useCallback((v: ValoresFormularioToken, hex: Hex, orientacao: number) => {
    if (!estadoCena) return null;
    if (!usaGrade) { const { pouso } = lugarLivre(hex, pegadaEfetiva({ categoria: v.tamanho, orientacao, pegadaPersonalizada: null })); return pouso && { pouso }; }
    return validarPosicaoToken({
      tamanho: v.tamanho, orientacao, ancora: hex, largura: estadoCena.cena.largura, altura: estadoCena.cena.altura, terreno: terrenoReal, ocupadosPorOutros: ocupadosExcluindo(null),
    }).valida ? { pouso: null } : null;
  }, [estadoCena, usaGrade, lugarLivre, terrenoReal, ocupadosExcluindo]);
  /** Nasce olhando para o lado que a forma aponta. */
  const paraCriar = useCallback((sceneId: string, v: ValoresFormularioToken, hex: Hex, orientacao: number, pouso: ReturnType<typeof lugarLivre>["pouso"]) => ({
    campaignId, sceneId, nome: v.nome, sigla: v.sigla, lado: v.lado, vertente: v.vertente, tamanho: v.tamanho, orientacao, direcao: orientacao, pegadaPersonalizada: null,
    q: pouso?.ancora.q ?? hex.q, r: pouso?.ancora.r ?? hex.r, pouso: pouso ? { rota: pouso.rota, offset: pouso.offset } : undefined,
    characterId: v.characterId, visivel: v.visivel, bloqueado: v.bloqueado, retratoUrl: v.retratoUrl,
    pvAtual: v.pvAtual, pvMax: v.pvMax, peAtual: v.peAtual, peMax: v.peMax, manaAtual: v.manaAtual, manaMax: v.manaMax, condicoes: v.condicoes,
  }), [campaignId]);

  /**
   * CRIA O TOKEN numa âncora — a única porta pra `create_vtt_token`.
   *
   * Recebe o rascunho em vez de lê-lo do estado porque quem solta um
   * personagem no mapa cria NA HORA, sem passar pela fase de
   * posicionamento: naquele instante o rascunho ainda não foi pro
   * estado, e esperar um render pra ler de volta o que já se tem em
   * mãos seria inventar uma ida e volta.
   */
  const criarTokenEm = useCallback((rascunho: ValoresFormularioToken, hex: Hex, orientacao: number) => {
    const f = { rascunho, orientacao };
    if (!estadoCena) return;
    if (confirmandoPosicaoRef.current) return;

    // Posição inválida — nunca chama a RPC.
    const lugar = lugarParaCriar(rascunho, hex, orientacao);
    if (!lugar) return;

    confirmandoPosicaoRef.current = true;
    setFluxoToken({ fase: "enviando", rascunho: f.rascunho, ancora: hex, orientacao: f.orientacao });

    criarTokenAction(paraCriar(estadoCena.cena.id, rascunho, hex, orientacao, lugar.pouso)).then((r) => {
      confirmandoPosicaoRef.current = false;
      if (!r.ok || !r.dados) {
        // Falha: preserva rascunho/posição/orientação, mantém o modo
        // ativo, mostra o erro, permite tentar de novo — nunca volta
        // ao formulário nem descarta nada sozinho.
        setFluxoToken({ fase: "erro", rascunho: f.rascunho, ancora: hex, orientacao: f.orientacao, mensagem: r.erro ?? "Criação recusada pelo servidor." });
        return;
      }
      mesclarTokenNoEstado(r.dados.token);
      // O RETRATO SOBE DEPOIS, porque só agora existe um id pra ligá-lo.
      // Falhar aqui não desfaz o token: ele nasceu, está no mapa, e o
      // que faltou é a cara — que se troca pelo menu quando quiser.
      if (f.rascunho.retratoArquivo) {
        void enviarRetratoDoRascunho(r.dados.token.id, r.dados.token.revision, f.rascunho.retratoArquivo);
      }
      // Criação NÃO entra em undo/redo: `create_vtt_token` sempre gera
      // um id NOVO — um "redo" depois de desfazer via remoção criaria
      // outro token com OUTRO id, quebrando qualquer coisa que tenha
      // se referido ao original nesse meio-tempo (seleção, trilha).
      // Reversão "segura" no sentido que o pedido exige não existe
      // aqui — documentado, não fingido.
      setSelecionadoId(r.dados.token.id);
      setFerramenta("interagir");
      setFluxoToken(null);
    }).catch((e: unknown) => {
      // CAUSA RAIZ do "modal às vezes não fecha": uma Server Action que
      // REJEITA (queda de rede, servidor fora do ar no instante exato
      // do clique — reproduzido de verdade abortando a requisição via
      // Playwright) nunca chegava aqui antes, porque só havia `.then()`
      // sem `.catch()`. `fluxoToken` ficava travado em "enviando" pra
      // sempre: os botões da barra flutuante desabilitam nessa fase, e
      // o listener de Esc nem chega a ser registrado pra "enviando"
      // (só existe pra "posicionando"/"erro") — nenhuma tecla, nenhum
      // clique, nada tirava o usuário dali sem recarregar a página.
      // Tratar a rejeição exatamente como um `{ok:false}` normal —
      // mesma fase "erro", mesmo rascunho preservado, mesmos botões
      // voltam a funcionar — fecha esse buraco.
      confirmandoPosicaoRef.current = false;
      setFluxoToken({ fase: "erro", rascunho: f.rascunho, ancora: hex, orientacao: f.orientacao, mensagem: e instanceof Error ? `Falha de rede: ${e.message}` : "Falha de rede ao criar o token. Tente novamente." });
    });
  }, [estadoCena, lugarParaCriar, paraCriar, mesclarTokenNoEstado, enviarRetratoDoRascunho]);

  const aoSoltarNoMapa = useCallback((e: React.DragEvent) => {
    setArrastandoPersonagem(false);
    const handoutId = e.dataTransfer.getData(MIME_HANDOUT);
    if (handoutId) {
      e.preventDefault();
      const cenaId = estadoCena?.cena.id;
      const hexPino = conversorPontoRef.current?.(e.clientX, e.clientY) ?? null;
      if (!ehNarrador || !cenaId || !hexPino) return;
      void porPino(campaignId, handoutId, cenaId, hexPino.q, hexPino.r).then((r) => {
        if (!r.ok) setErroAcao(r.error);
        void relerPinosHandout();
      });
      return;
    }
    const bruto = e.dataTransfer.getData(MIME_PERSONAGEM_ARRASTADO);
    const personagem = bruto ? desserializarPersonagemArrastado(bruto) : null;
    if (!personagem) return;
    e.preventDefault();
    const hex = conversorHexRef.current?.(e.clientX, e.clientY) ?? null;
    /* SOLTOU, ESTÁ POSTO. O arrasto JÁ é a escolha do lugar: o cursor
       muda ao entrar no mapa, o fantasma segue o ponteiro e o hex sob
       ele é o destino. Pedir um clique depois disso era perguntar de
       novo o que a pessoa acabou de responder — e a fase de girar,
       ali, valia pra um token médio que não tem lado nenhum pra onde
       olhar.

       Sem hex (soltou fora da grade) cai no fluxo de sempre: o
       fantasma aparece e o clique escolhe. */
    if (hex) {
      setFerramenta("interagir");
      criarTokenEm(naCamadaAtual(rascunhoDePersonagem(personagem)), hex, 0);
      return;
    }
    iniciarTokenDePersonagem(personagem, hex);
  }, [iniciarTokenDePersonagem, criarTokenEm, ehNarrador, estadoCena?.cena.id, campaignId, relerPinosHandout]);

  const girarPosicionamento = useCallback((direcao: 1 | -1) => {
    setFluxoToken((f) => {
      if (!f || (f.fase !== "posicionando" && f.fase !== "erro")) return f;
      // Todo token tem orientação — mesmo pegada simétrica só muda pra
      // qual direção o token olha, nunca as células ocupadas. Nunca
      // gatear isto por "a forma muda ao girar" (`tamanhoTemOrientacaoVariavel`
      // responde uma pergunta diferente: se a pegada é simétrica, não
      // se o token PODE girar).
      return { ...f, orientacao: ((f.orientacao + direcao) % 6 + 6) % 6 };
    });
  }, []);

  // Guarda contra duplo clique — a SEGUNDA chamada, disparada antes do
  // primeiro `setFluxoToken({fase:"enviando",...})` sequer commitar,
  // precisa ser descartada; a checagem de fase sozinha não bastaria
  // porque as duas chamadas podem rodar no MESMO evento de clique
  // duplo, antes de qualquer re-render.
  const confirmandoPosicaoRef = useRef(false);

  const confirmarPosicionamento = useCallback((hex: Hex) => {
    const f = fluxoTokenRef.current;
    if (!f || (f.fase !== "posicionando" && f.fase !== "erro")) return;
    if (f.fase === "posicionando" && f.novo) {
      if (lugarParaCriar(f.rascunho, hex, f.orientacao)) setFluxoToken({ fase: "nomeando", rascunho: f.rascunho, ancora: hex, orientacao: f.orientacao });
      return;
    }
    criarTokenEm(f.rascunho, hex, f.orientacao);
  }, [criarTokenEm, lugarParaCriar]);

  // Esc cancela; Q/E gira (só quando a pegada é assimétrica) — ativo
  // só durante "posicionando"/"erro" (nunca durante "enviando": uma
  // requisição já em voo não é cancelada por Esc, e não há orientação
  // pra girar antes dela responder). Dependência em `fluxoToken?.fase`
  // (primitivo), não no objeto inteiro — a âncora muda a cada hover, e
  // reassinar o listener a cada movimento do mouse seria desperdício.
  useEffect(() => {
    if (fluxoToken?.fase !== "posicionando" && fluxoToken?.fase !== "erro") return;
    function aoTeclar(e: KeyboardEvent) {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (e.key === "Escape") { e.preventDefault(); cancelarPosicionamento(); return; }
      const tecla = e.key.toLowerCase();
      if (tecla === "q") { girarPosicionamento(-1); return; }
      if (tecla === "e") { girarPosicionamento(1); return; }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [fluxoToken?.fase, cancelarPosicionamento, girarPosicionamento]);

  /**
   * O QUE O FANTASMA MOSTRA enquanto a célula não foi escolhida.
   *
   * A precedência é a mesma de `vtt_token_imagem_efetiva`, que é quem
   * manda depois que o token existe: endereço externo vence a herança,
   * e sem endereço vale o avatar da ficha vinculada. Repetir a ordem
   * aqui é o preço de o fantasma não existir no banco — ele é um
   * rascunho, não tem projeção pra consultar.
   *
   * Sem isto, escolher a célula era feito olhando uma sigla: a decisão
   * de ONDE colocar o token era tomada sem a informação que diz QUEM
   * ele é, e o rosto só aparecia depois de criado.
   */
  const imagemDoFantasma =
    (fluxoToken && "rascunho" in fluxoToken ? fluxoToken.rascunho.retratoUrl : null)
    ?? (avatarDoRascunho ? imgs.urls[avatarDoRascunho] ?? null : null);

  // Fantasma pro mapa (`MapaHex.posicionamentoToken`) — recomputado a
  // cada mudança de âncora/orientação/terreno, nunca calculado dentro
  // de `MapaHex` (que só desenha o que o domínio já decidiu).
  const posicionamentoTokenProp = useMemo(() => {
    if (!fluxoToken || (fluxoToken.fase !== "posicionando" && fluxoToken.fase !== "nomeando" && fluxoToken.fase !== "enviando" && fluxoToken.fase !== "erro") || !estadoCena) return null;
    // Todo token tem orientação e pode girar durante o posicionamento —
    // mesmo pegada simétrica, que só muda pra qual direção o fantasma
    // aponta, nunca as células ocupadas.
    const podeGirar = true;
    if (!fluxoToken.ancora) {
      return { ativo: true, ancora: null, celulas: [], valida: false, orientacao: fluxoToken.orientacao, podeGirar, sigla: fluxoToken.rascunho.sigla, imagemUrl: imagemDoFantasma };
    }
    if (!usaGrade) {
      const { corpo, pouso } = lugarLivre(fluxoToken.ancora, pegadaEfetiva({ categoria: fluxoToken.rascunho.tamanho, orientacao: fluxoToken.orientacao, pegadaPersonalizada: null }));
      return {
        ativo: true, ancora: fluxoToken.ancora, celulas: [], corpo, valida: !!pouso, orientacao: fluxoToken.orientacao, podeGirar,
        sigla: fluxoToken.rascunho.sigla, imagemUrl: imagemDoFantasma,
      };
    }
    const v = validarPosicaoToken({
      tamanho: fluxoToken.rascunho.tamanho, orientacao: fluxoToken.orientacao, ancora: fluxoToken.ancora,
      largura: estadoCena.cena.largura, altura: estadoCena.cena.altura, terreno: terrenoReal, ocupadosPorOutros,
    });
    return {
      ativo: true, ancora: fluxoToken.ancora, celulas: v.celulas, valida: v.valida, orientacao: fluxoToken.orientacao, podeGirar,
      sigla: fluxoToken.rascunho.sigla, imagemUrl: imagemDoFantasma,
    };
  }, [fluxoToken, estadoCena, terrenoReal, ocupadosPorOutros, imagemDoFantasma, usaGrade, lugarLivre]);

  /**
   * TOK-01 — "Criar ficha" de um token avulso. Um fluxo só, chamado pelo
   * menu contextual e pelo editor do token: a RPC cria o PN e vincula na
   * mesma transação, então não existe ficha órfã nem token meio
   * vinculado. A lista de fichas do narrador é relida para o seletor do
   * editor já mostrar a nova.
   */
  const criarFichaDoTokenHandler = useCallback(async (
    tokenId: string,
  ): Promise<{ ok: true; characterId: string } | { ok: false; erro: string }> => {
    const t = estadoCenaRef.current?.tokens.find((x) => x.id === tokenId);
    if (!t) return { ok: false, erro: "Token não encontrado." };
    if (t.characterId) return { ok: false, erro: "Este token já tem uma ficha vinculada." };
    const r = await filaDoToken.enfileirar([tokenId], () => escreverToken(tokenId,
      (revisionEsperada) => criarFichaDoTokenAction({ campaignId, tokenId, revisionEsperada })));
    if (!r.ok || !r.dados) {
      const erro = r.erro ?? "Não foi possível criar a ficha.";
      setErroAcao(erro);
      return { ok: false, erro };
    }
    const { characterId, nome, revision } = r.dados;
    setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((x) => x.id === tokenId ? { ...x, characterId, revision } : x) } : c);
    setFluxoToken((f) => f && f.fase === "configurando" && f.modo === "editar" && f.tokenId === tokenId
      ? { ...f, valoresIniciais: { ...f.valoresIniciais, characterId } }
      : f);
    setErroAcao(null);
    setAvisoPalco(`Ficha "${nome}" criada como PN e vinculada ao token. Complete-a na aba Personagens.`);
    listarPersonagensAction(campaignId)
      .then((l) => { if (l.ok && l.dados) setPersonagensNarrador(l.dados); })
      .catch(() => { /* o vínculo já existe; a lista se acerta na próxima leitura */ });
    return { ok: true, characterId };
  }, [campaignId]);

  // ── Ocultar/revelar e travar/destravar — `set_vtt_token_flags`
  // (narrador-only). Entram em undo/redo (reversão exata: flag volta
  // ao valor de antes, sempre revalidado pelo servidor).
  /** Os dois sinais vão juntos ao servidor: um segundo clique parte do que já foi pedido. */
  const flagsEmCurso = useRef(new Map<string, { visivel: boolean; bloqueado: boolean }>());
  const definirFlagsHandler = useCallback((
    tokenId: string,
    campo: "visivel" | "bloqueado",
    /**
     * Valor ALVO. Omitido, alterna — que é o gesto de um token só.
     * Aplicado a VÁRIOS, alternar é errado: numa seleção mista, metade
     * iria para o lado oposto da outra e o resultado dependeria do
     * estado anterior de cada um, não do que foi pedido.
     */
    alvo?: boolean,
  ): Promise<boolean> => {
    const t = tokenPorId.get(tokenId);
    if (!t) return Promise.resolve(false);
    const pintar = (x: { visivel: boolean; bloqueado: boolean; revision?: number }) => setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((y) => y.id === tokenId ? { ...y, ...x } : y) } : c);
    async function aplicar(visivel: boolean, bloqueado: boolean, volta?: { visivel: boolean; bloqueado: boolean }): Promise<boolean> {
      const pedido = { visivel, bloqueado };
      flagsEmCurso.current.set(tokenId, pedido);
      pintar(pedido);
      const r = await filaDoToken.enfileirar([tokenId], () => definirFlagsTokenAction({ campaignId, tokenId, visivel, bloqueado })).catch(() => ({ ok: false as const, erro: "Falha de rede: a mudança não foi salva.", dados: undefined }));
      const ultimo = flagsEmCurso.current.get(tokenId) === pedido;
      if (ultimo) flagsEmCurso.current.delete(tokenId);
      if (!r.ok) { if (ultimo && volta) pintar(volta); setErroAcao(r.erro ?? "Alteração recusada."); return false; }
      if (ultimo) pintar({ ...pedido, revision: r.dados!.revision });
      setErroAcao(null);
      return true;
    }
    const antes = flagsEmCurso.current.get(tokenId) ?? { visivel: t.visivel, bloqueado: t.bloqueado };
    const depois = { ...antes, [campo]: alvo ?? !antes[campo] };
    if (depois[campo] === antes[campo]) return Promise.resolve(true); // já está como se quer
    // Devolve a promessa: quem aplica a VÁRIOS tokens precisa esperar
    // um terminar antes do próximo, senão as chamadas partem todas do
    // mesmo instantâneo e só a última sobrevive no estado.
    return aplicar(depois.visivel, depois.bloqueado, antes).then((sucesso) => {
      if (!sucesso) return false;
      executarComando({
        rotulo: `${campo === "visivel" ? (depois.visivel ? "revelar" : "ocultar") : (depois.bloqueado ? "travar" : "destravar")} ${t.nome}`,
        autorId: usuarioId ?? "",
        executar: () => aplicar(depois.visivel, depois.bloqueado).then(() => {}),
        desfazer: () => aplicar(antes.visivel, antes.bloqueado).then(() => {}),
      });
      return true;
    });
  }, [campaignId, tokenPorId, executarComando, usuarioId]);

  /**
   * Flags em LOTE (TOK-04). Fala com o servidor direto, em vez de
   * reusar `definirFlagsHandler`.
   *
   * Aquele é feito para um token: alterna, registra um comando de
   * desfazer por token e resolve depois disso. Encadeado numa seleção,
   * a segunda chamada ficava pendente sem nunca resolver — o lote
   * parava no primeiro, silenciosamente. Aqui o estado ALVO é
   * explícito, o resultado de cada token é observável, e quem falha é
   * nomeado.
   */
  const aplicarFlagsLote = useCallback(async (
    alvo: TokenApresentacao,
    campos: { visivel?: boolean; bloqueado?: boolean },
  ): Promise<boolean> => {
    const visivel = campos.visivel ?? alvo.visivel;
    const bloqueado = campos.bloqueado ?? alvo.bloqueado;
    if (visivel === alvo.visivel && bloqueado === alvo.bloqueado) return true;
    const r = await definirFlagsTokenAction({ campaignId, tokenId: alvo.id, visivel, bloqueado });
    if (!r.ok) return false;
    setEstadoCena((c) => c
      ? { ...c, tokens: c.tokens.map((x) => x.id === alvo.id ? { ...x, visivel, bloqueado, revision: r.dados!.revision } : x) }
      : c);
    return true;
  }, [campaignId]);

  // ── Visibilidade marcada no token (menu do botão direito).
  // Grava o conjunto final de cada token, então repetir ou desfazer dá
  // sempre no mesmo lugar. Passa pela fila do token para dois cliques
  // seguidos chegarem na ordem.
  const aplicarVisibilidade = useCallback(async (marcas: Record<string, MarcaVisibilidade[]>): Promise<boolean> => {
    const cena = estadoCenaRef.current;
    if (!cena) return false;
    const sceneId = cena.cena.id;
    const antes = Object.fromEntries(cena.tokens.filter((t) => t.id in marcas).map((t) => [t.id, t.visibilidade]));
    const pintar = (valores: Record<string, MarcaVisibilidade[] | null>) => setEstadoCena((c) => c && c.cena.id === sceneId
      ? { ...c, tokens: c.tokens.map((t) => t.id in valores ? { ...t, visibilidade: valores[t.id] } : t) } : c);
    pintar(marcas);
    const r = await filaDoToken.enfileirar(Object.keys(marcas), () => definirVisibilidadeTokensAction({ campaignId, sceneId, marcas }))
      .catch(() => ({ ok: false as const, erro: undefined }));
    if (!r.ok) { pintar(antes); setErroAcao(r.erro ?? "Não foi possível marcar a visibilidade."); return false; }
    setErroAcao(null);
    return true;
  }, [campaignId, filaDoToken]);

  // ── Barra de PV de um PN para os jogadores: só o tamanho, sem número.
  const aplicarPvAosJogadores = useCallback(async (valores: Record<string, boolean>): Promise<boolean> => {
    const pintar = (v: Record<string, boolean | null>) => setEstadoCena((c) => c ? { ...c, tokens: c.tokens.map((t) => t.id in v ? { ...t, pvPublico: v[t.id] } : t) } : c);
    const ids = Object.keys(valores), antes = Object.fromEntries((estadoCenaRef.current?.tokens ?? []).filter((t) => t.id in valores).map((t) => [t.id, t.pvPublico]));
    pintar(valores);
    const rs = await Promise.all(ids.map((id) => filaDoToken.enfileirar([id], () => setSelectedTokenHudVisibilityAction({ campaignId, tokenId: id, resource: "pv", public: valores[id] }))
      .catch(() => ({ ok: false as const, error: undefined }))));
    const falhas = ids.filter((_, i) => !rs[i].ok);
    if (falhas.length) { pintar(Object.fromEntries(falhas.map((id) => [id, antes[id]]))); setErroAcao("Não foi possível mudar quem vê os PV."); return false; }
    setErroAcao(null);
    recarregarTokensRef.current();
    return true;
  }, [campaignId, filaDoToken]);
  const alternarPvAosJogadores = useCallback((alvos: readonly { id: string; nome: string; pvPublico: boolean | null }[]) => {
    const ligar = !alvos.every((t) => t.pvPublico === true);
    const antes = Object.fromEntries(alvos.map((t) => [t.id, t.pvPublico === true])), depois = Object.fromEntries(alvos.map((t) => [t.id, ligar]));
    void aplicarPvAosJogadores(depois).then((ok) => {
      if (!ok) return;
      executarComando({
        rotulo: `${ligar ? "mostrar" : "esconder"} PV · ${alvos.length === 1 ? alvos[0].nome : `${alvos.length} tokens`}`,
        autorId: usuarioId ?? "",
        executar: () => aplicarPvAosJogadores(depois).then(() => {}),
        desfazer: () => aplicarPvAosJogadores(antes).then(() => {}),
      });
    });
  }, [aplicarPvAosJogadores, executarComando, usuarioId]);

  const alternarVisibilidade = useCallback((ids: readonly string[], marca: MarcaVisibilidade) => {
    const alvos = (estadoCenaRef.current?.tokens ?? []).filter((t) => ids.includes(t.id) && t.visibilidade);
    if (!alvos.length) return;
    const ligar = !alvos.every((t) => t.visibilidade!.includes(marca));
    const antes = Object.fromEntries(alvos.map((t) => [t.id, t.visibilidade!]));
    const depois = Object.fromEntries(alvos.map((t) => [t.id, comMarca(t.visibilidade!, marca, ligar)]));
    void aplicarVisibilidade(depois).then((ok) => {
      if (!ok) return;
      executarComando({
        rotulo: `${ligar ? "marcar" : "tirar"} ${NOME_VISIBILIDADE[marca].toLowerCase()} · ${alvos.length === 1 ? alvos[0].nome : `${alvos.length} tokens`}`,
        autorId: usuarioId ?? "",
        executar: () => aplicarVisibilidade(depois).then(() => {}),
        desfazer: () => aplicarVisibilidade(antes).then(() => {}),
      });
    });
  }, [aplicarVisibilidade, executarComando, usuarioId]);

  // Limpa TODA referência solta a um token que deixou de existir pra
  // este cliente (removido de verdade, OU ocultado — pro jogador as
  // duas situações são indistinguíveis: o token simplesmente não está
  // mais na lista autorizada). Usado tanto pela remoção direta quanto
  // pela reconciliação de `recarregarTokensAutorizados` abaixo. Cada
  // `setX` aqui é uma chamada de updater PURA e INDEPENDENTE — nenhuma
  // delas roda de dentro do updater de outra (em particular, nunca de
  // dentro do updater de `setEstadoCena`).
  const limparReferenciasToken = useCallback((tokenId: string) => {
    setSelecionadoId((id) => (id === tokenId ? null : id));
    setSelecionadosIds((s) => { if (!s.has(tokenId)) return s; const novo = new Set(s); novo.delete(tokenId); return novo; });
    setHoverId((id) => (id === tokenId ? null : id));
    if (movimentosVisuaisRef.current.has(tokenId)) {
      const novo = new Map(movimentosVisuaisRef.current);
      novo.delete(tokenId);
      aplicarMovimentosVisuais(novo);
    }
    // Token removido ou que perdeu autorização (RLS) pra este cliente —
    // nenhuma proteção de posição NEM identidade de movimento faz
    // sentido apontando pra um token que não existe mais aqui.
    protecoesPosicaoRef.current = limparProtecaoToken(protecoesPosicaoRef.current, tokenId);
    ultimosMovimentosRef.current = limparProtecaoToken(ultimosMovimentosRef.current, tokenId);
    reagendarExpiracaoProtecao();
    // Menu contextual/edição/confirmação de remoção abertos PARA este
    // token específico — um token que deixou de ser autorizado não
    // pode deixar nenhum desses flutuando apontando pra ele.
    setMenuContextual((mc) => (mc && mc.tokenId === tokenId ? null : mc));
    // Fechamento FORÇADO por evento externo (o token deixou de existir
    // pra este cliente) — deliberadamente NÃO passa por
    // `fecharGerenciador`, que é o contrato do usuário fechando por
    // conta própria (X/Cancelar/backdrop/Esc). Aqui o próprio dado que
    // o formulário editava sumiu; `setFluxoToken(null)` direto é
    // correto e suficiente (o componente desmonta e limpa seu próprio
    // estado do mesmo jeito).
    setFluxoToken((f) => (f && f.fase === "configurando" && f.modo === "editar" && f.tokenId === tokenId ? null : f));
    setConfirmandoRemocao((cr) => (cr && cr.id === tokenId ? null : cr));
  }, [aplicarMovimentosVisuais, reagendarExpiracaoProtecao]);

  // ── Remover — DURA, sem undo (não finge reversão que não existe).
  // Limpa seleção/HUD/hover/animação pendente do token removido —
  // nunca deixa referência solta apontando pra um id que não existe
  // mais.
  const removerTokenHandler = useCallback(async (tokenId: string) => {
    const r = await removerTokenAction({ campaignId, tokenId });
    if (!r.ok) { setErroAcao(r.erro ?? "Remoção recusada pelo servidor."); return; }
    setEstadoCena((c) => c ? { ...c, tokens: c.tokens.filter((t) => t.id !== tokenId) } : c);
    limparReferenciasToken(tokenId);
    setErroAcao(null);
    const luz = semToken(atmosferaRef.current.luz, tokenId);
    if (ehNarrador && luz !== atmosferaRef.current.luz) void gravarLuz(luz);
  }, [campaignId, limparReferenciasToken, ehNarrador, gravarLuz]);

  // ── Copiar, colar e duplicar ──────────────────────────────────
  const reservas = useRef(new Map<symbol, Reserva>());
  const nomesNaCena = () => [...(estadoCenaRef.current?.tokens ?? []).map((t) => t.nome), ...[...reservas.current.values()].map((x) => x.nome)];
  /** O lugar livre mais perto de um ponto: ele mesmo ou em volta. */
  const lugarPerto = (ponto: PontoAxial, pegada: ReturnType<typeof pegadaEfetiva>) => {
    const cena = estadoCena?.cena, fora = [...reservas.current.values()];
    if (!cena) return null;
    const em = (ancora: Hex) => ({ ancora, celulas: projetarPegada(ancora, pegada).map(hexKey), corpo: corpoDoToken(ancora, pegada) });
    if (usaGrade) {
      const ocupados = new Set([...ocupadosExcluindo(null), ...fora.flatMap((x) => x.celulas)]), meio = celulaDe(ponto);
      const livre = hexNoRaio(meio, RAIO_DA_COLAGEM).sort((a, b) => hexDistancia(a, meio) - hexDistancia(b, meio)).find((c) => {
        const celulas = projetarPegada(c, pegada);
        return celulas.every((k) => dentroDoMapa(k, cena.largura, cena.altura) && !ocupados.has(hexKey(k))) && !pegadaBloqueada(terrenoReal, celulas);
      });
      return livre ? { ...em(livre), pouso: null } : null;
    }
    const m = axialParaMundo(ponto, 1);
    for (let d = 0; d <= RAIO_DA_COLAGEM; d += 0.5) for (let i = 0; i < (d ? 12 : 1); i++) {
      const a = (Math.PI / 6) * i, exato = arredondar(mundoParaAxial(m.x + Math.cos(a) * d * Math.sqrt(3), m.y + Math.sin(a) * d * Math.sqrt(3), 1));
      const { corpo, pouso } = lugarLivre(exato, pegada, fora);
      if (pouso) return { ...em(pouso.ancora), corpo, pouso };
    }
    return null;
  };
  /** Põe as cópias com tudo que os originais tinham. Sem destino, cada uma o mais perto possível de onde estava. */
  const porCopias = async (copias: readonly CopiaDeToken[], destino: PontoAxial | null): Promise<string[]> => {
    const cena = estadoCenaRef.current;
    if (!cena || !copias.length) return [];
    const sceneId = cena.cena.id, passo = destino ? passoDaColagem(copias, destino, usaGrade) : { q: 0, r: 0 };
    const jaNaCena = new Set(cena.tokens.map((t) => t.characterId)), minhas: symbol[] = [], semLugar: string[] = [];
    const pedidos = copias.flatMap((c) => {
      const lugar = lugarPerto({ q: c.ponto.q + passo.q, r: c.ponto.r + passo.r }, pegadaEfetiva({ categoria: c.tamanho, orientacao: c.orientacao, pegadaPersonalizada: c.pegadaPersonalizada }));
      if (!lugar) { semLugar.push(c.nome); return []; }
      // Uma ficha, um token por cena: onde ele já está, a cópia é só a aparência.
      const characterId = jaNaCena.has(c.characterId) ? null : c.characterId;
      if (characterId) jaNaCena.add(characterId);
      const nome = characterId ? c.nome : nomeLivre(c.nome, nomesNaCena()), eu = Symbol(nome);
      reservas.current.set(eu, { nome, celulas: lugar.celulas, corpo: lugar.corpo });
      minhas.push(eu);
      return [{ copia: c, token: {
        nome, sigla: nome === c.nome ? c.sigla : sugerirSigla(nome), lado: c.lado, vertente: c.vertente, tamanho: c.tamanho, orientacao: c.orientacao, direcao: Math.round(c.direcao) % 6, olhar: c.direcao,
        pegadaPersonalizada: c.pegadaPersonalizada, q: lugar.ancora.q, r: lugar.ancora.r, pouso: lugar.pouso ? { rota: lugar.pouso.rota, offset: lugar.pouso.offset } : undefined, characterId, visivel: c.visivel && !camadaNarradorRef.current, bloqueado: c.bloqueado,
        retratoUrl: c.retratoUrl, retratoImageId: c.retratoImageId ?? (!characterId && !c.retratoUrl ? c.retratoEfetivoId : null), pvPublico: c.pvPublico === true, visibilidade: c.visibilidade ?? null,
        pvAtual: c.pvAtual, pvMax: c.pvMax, peAtual: c.peAtual, peMax: c.peMax, manaAtual: c.manaAtual, manaMax: c.manaMax, condicoes: c.condicoes,
      } }];
    });
    try {
      if (!pedidos.length) { setErroAcao("Sem espaço livre aí."); return []; }
      const r = await colarTokensAction({ campaignId, sceneId, tokens: pedidos.map((p) => p.token) }).catch(() => ({ ok: false as const, erro: "Falha de rede: nada foi colado.", dados: undefined }));
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Os tokens não foram colados."); return []; }
      const { tokens, recusas } = r.dados, avisos = [...recusas, ...(semLugar.length ? [`Sem espaço livre para ${semLugar.join(", ")}.`] : [])];
      setErroAcao(avisos.length ? avisos.join(" ") : null);
      if (estadoCenaRef.current?.cena.id === sceneId) {
        let a = atmosferaRef.current;
        tokens.forEach((t, i) => { if (t) { mesclarTokenNoEstado(t); a = comSentidosDaCopia(a, pedidos[i].copia, t.id); } });
        if (a !== atmosferaRef.current && !await gravarAtmosferaRef.current(a)) setErroAcao("A luz e os sentidos não foram junto.");
      }
      return tokens.flatMap((t) => (t ? [t.id] : []));
    } finally { minhas.forEach((k) => reservas.current.delete(k)); }
  };
  const copiasDe = (ids: readonly string[]) => ids.flatMap((id) => { const t = estadoCenaRef.current?.tokens.find((x) => x.id === id); return t ? [copiaDoToken(t, atmosferaRef.current)] : []; });
  const colarCopias = async (copias: readonly CopiaDeToken[], destino: PontoAxial | null, verbo: string) => {
    const sceneId = estadoCenaRef.current?.cena.id;
    let vivos = await porCopias(copias, destino), guardadas = copias;
    if (!vivos.length) return;
    setObjetoSelecionadoId(null);
    setSelecionadosIds(new Set(vivos));
    setSelecionadoId(vivos[vivos.length - 1]);
    const outraCena = () => { const outra = estadoCenaRef.current?.cena.id !== sceneId; if (outra) setErroAcao("Volte à cena em que os tokens foram colados."); return outra; };
    executarComando({
      rotulo: `${verbo} · ${copias.length === 1 ? copias[0].nome : `${copias.length} tokens`}`, autorId: usuarioId ?? "",
      // Guarda como estão agora: refazer devolve também o que mudou neles depois de colados.
      desfazer: async () => { if (outraCena()) return; guardadas = copiarRef.current.copiasDe(vivos); await Promise.all(vivos.map((id) => copiarRef.current.remover(id))); vivos = []; },
      executar: async () => { if (!outraCena()) vivos = await copiarRef.current.porCopias(guardadas, null); },
    });
  };
  /** O que está copiado. O texto é o que foi para a área de transferência: se ela mudou, não é mais isto que se cola. */
  const copiados = useRef<{ texto: string; copias: CopiaDeToken[] } | null>(null);
  const copiarTokens = (ids: readonly string[]): string => {
    const copias = copiasDe(ids), texto = copias.map((c) => c.nome).join(", ");
    copiados.current = { texto, copias };
    setAvisoPalco(copias.length === 1 ? `Copiado: ${texto}` : `${copias.length} tokens copiados`);
    return texto;
  };
  const copiarPeloMenu = (ids: readonly string[]) => { void navigator.clipboard?.writeText(copiarTokens(ids)).catch(() => undefined); };
  const colarEm = (destino: PontoAxial | null) => { if (copiados.current) void colarCopias(copiados.current.copias, destino, "colar"); };
  const duplicarTokens = (ids: readonly string[]) => void colarCopias(copiasDe(ids), null, "duplicar");
  /** O cartão aberto diz de quem é; sem ele, a seleção. */
  const paraCopiar = (): string[] => {
    const doMenu = menuContextual?.tokenId;
    if (doMenu && !selecionadosIds.has(doMenu)) return [doMenu];
    return (ferramenta === "interagir" ? [...selecionadosIds] : []).filter((id) => tokenPorId.has(id));
  };
  const copiarRef = useRef({ copiasDe, porCopias, remover: removerTokenHandler, copiarTokens, colarEm, paraCopiar });
  copiarRef.current = { copiasDe, porCopias, remover: removerTokenHandler, copiarTokens, colarEm, paraCopiar };

  // ── Invalidação sanitizada (migration 0075) — sincroniza CRUD e
  // ocultar/revelar entre sessões sem depender de `postgres_changes`
  // sobre uma linha que a RLS ocultou do destinatário (ver comentário
  // em `vttRealtime.ts::subscribeToVttTokensChanged`). O evento em si
  // não carrega NENHUM dado de token — só dispara esta releitura, que
  // passa pela MESMA RLS que qualquer outra leitura de cena.
  //
  // Lê SÓ os tokens, e só eles mudam: cena, terreno e marcas da tela ficam
  // como estão, então o que outra sessão pintou nesse meio-tempo não se perde.
  const montadoRef = useRef(true);
  useEffect(() => { montadoRef.current = true; return () => { montadoRef.current = false; }; }, []);

  const lerTokensAgora = async () => {
    const pedida = estadoCenaRef.current;
    if (!pedida) return;
    const sceneId = pedida.cena.id, noPedido = new Set(pedida.tokens.map((t) => t.id));
    const r = await lerTokensDaCenaAction(sceneId);
    // Desmontou, falhou (fica o último estado conhecido) ou a cena trocou enquanto a leitura vinha.
    if (!montadoRef.current || !r.ok || !r.dados || estadoCenaRef.current?.cena.id !== sceneId) return;
    const { tokens } = r.dados;
    // Quem acabou de virar aqui continua olhando para onde a tela já mostra, até o servidor alcançar.
    const olhando = (naTela: readonly TokenVtt[]) => tokens.map((novo) => { const atual = olharPrevistoRef.current.has(novo.id) ? naTela.find((t) => t.id === novo.id) : null; return atual ? { ...novo, direcao: atual.direcao } : novo; });
    setEstadoCena((c) => (c?.cena.id === sceneId ? { ...c, tokens: encaixarRelidos(c.tokens, olhando(c.tokens), noPedido, filaDoToken.pendente).tokens } : c));
    for (const id of encaixarRelidos(estadoCenaRef.current.tokens, tokens, noPedido, filaDoToken.pendente).removidos) limparReferenciasToken(id);
  };
  const lerTokensAgoraRef = useRef(lerTokensAgora);
  lerTokensAgoraRef.current = lerTokensAgora;
  /** Avisos seguidos viram uma leitura; a promessa termina quando ela entra na tela. */
  const [avisosDeTokens] = useState(() => juntarAvisos(() => lerTokensAgoraRef.current()));
  useEffect(() => () => avisosDeTokens.cancelar(), [avisosDeTokens]);
  const recarregarTokensAutorizados = avisosDeTokens.avisar;
  recarregarTokensRef.current = recarregarTokensAutorizados;

  /**
   * A cena de entrada foi lida antes de o JavaScript da mesa chegar, e o
   * tempo real não guarda o que passou até a assinatura. Assim que o
   * canal conecta, ela é relida UMA vez. Se nada mudou aqui desde então,
   * a releitura substitui tudo; se já houve evento ou gesto, entram só os
   * tokens e o combate, que sabem se mesclar por revisão.
   */
  const conferirCenaInicial = useCallback((sceneId: string) => {
    const entrada = conferirCenaRef.current;
    if (!entrada || entrada.cena.id !== sceneId) return;
    conferirCenaRef.current = null;
    lerDaMesa(campaignId, "cena", sceneId).then((r) => {
      if (!montadoRef.current || !r.ok || !r.dados || estadoCenaRef.current?.cena.id !== sceneId) return;
      const lida = r.dados;
      if (estadoCenaRef.current !== entrada) { recarregarTokensAutorizados(); void filaCombate.conferir(); return; }
      // `inicial` fica o da entrada: trocar as URLs assinadas baixaria o mapa de novo.
      setEstadoCena((c) => (c === entrada ? { ...lida, inicial: entrada.inicial } : c));
      adotarTrilha(lida.trilha ?? null);
    }).catch(() => { /* fica a cena de entrada; os eventos seguem chegando */ });
  }, [campaignId, recarregarTokensAutorizados, adotarTrilha, filaCombate]);
  conferirCenaInicialRef.current = conferirCenaInicial;
  // Volta de queda: a mesma conferência da entrada, partindo do que está na tela agora.
  relerCenaNaVoltaRef.current = (sceneId: string) => {
    const atual = estadoCenaRef.current;
    if (!atual || atual.cena.id !== sceneId) return;
    conferirCenaRef.current = atual;
    conferirCenaInicial(sceneId);
  };

  useEffect(() => {
    const sceneId = estadoCena?.cena.id;
    if (!sceneId) return;
    return subscribeToVttTokensChanged({
      campaignId,
      sceneId,
      onChanged: () => {
        recarregarTokensAutorizados();
      },
    });
  }, [campaignId, estadoCena?.cena.id, recarregarTokensAutorizados]);

  // Caça Persistente: a marca vem do banco, e o banco só sabe de quem é o
  // Sangrando depois que o combate grava. Quando a presa muda, relê.
  const minhasPresas = ehNarrador ? "" : (trilha?.participantes ?? [])
    .filter((p) => p.estado.cond.sangrando && estadoCena?.tokens.some((t) => t.id === p.estado.condDe.sangrando && t.podeControlar)).map((p) => p.id).join();
  const presasLidas = useRef(minhasPresas);
  useEffect(() => {
    if (presasLidas.current === minhasPresas) return;
    presasLidas.current = minhasPresas;
    recarregarTokensAutorizados();
  }, [minhasPresas, recarregarTokensAutorizados]);

  /**
   * Releitura sanitizada de ÁREAS — mesmo mecanismo (e mesmo motivo)
   * da releitura de tokens: quando o narrador OCULTA uma área que um
   * jogador via, a linha nova deixa de satisfazer a RLS daquele
   * assinante e o `postgres_changes` nunca entrega o UPDATE. O canal de
   * invalidação (migration 0081) avisa "a lista autorizada de áreas
   * mudou" e a releitura reconcilia — inclusive o caso de a área ter
   * SUMIDO da lista, que nenhum evento de tabela cobriria.
   *
   * Substitui SÓ `areas` (e a autorização explícita, que vem na mesma
   * leitura): tokens, terreno e marcas do estado atual ficam intocados.
   */
  const areasReadSeqRef = useRef(0);
  const recarregarAreasAutorizadas = useCallback(() => {
    const sceneIdAssinado = estadoCenaRef.current?.cena.id;
    if (!sceneIdAssinado) return;
    const campaignIdNaHora = campaignId;
    const meuSeq = ++areasReadSeqRef.current;
    void lerCenaAtiva(campaignId).then((r) => {
      if (!montadoRef.current) return;
      if (meuSeq !== areasReadSeqRef.current) return;
      if (campaignId !== campaignIdNaHora) return;
      if (!r.ok || !r.dados) return;
      if (r.dados.cena.id !== sceneIdAssinado) return;
      if (estadoCenaRef.current?.cena.id !== sceneIdAssinado) return;

      const areasNovas = r.dados.areas;
      const idsDepois = new Set(areasNovas.map((a) => a.id));
      const sumiram = (estadoCenaRef.current?.areas ?? []).filter((a) => !idsDepois.has(a.id)).map((a) => a.id);

      setEstadoCena((c) => (c && c.cena.id === sceneIdAssinado ? { ...c, areas: areasNovas } : c));

      // Uma área que saiu da lista autorizada não pode continuar
      // selecionada nem em edição — passo separado, nunca de dentro do
      // updater de `setEstadoCena`.
      for (const id of sumiram) {
        setAreaSelecionadaId((sel) => (sel === id ? null : sel));
        setEstadoAreas((e) => (e.fase === "editando" && e.areaId === id ? AREAS_OCIOSA : e));
      }
    });
  }, [campaignId]);

  useEffect(() => {
    const sceneId = estadoCena?.cena.id;
    if (!sceneId) return;
    return subscribeToVttAreasChanged({ campaignId, sceneId, onChanged: () => recarregarAreasAutorizadas() });
  }, [campaignId, estadoCena?.cena.id, recarregarAreasAutorizadas]);

  // ══════════════════════════════════════════════════════════════
  // ÁREAS DE EFEITO
  //
  // O que vive aqui: o ESTADO da ferramenta (uma máquina de estados
  // explícita, `_ferramentas/areasEstado.ts`), a resolução das áreas
  // persistidas em geometria + células + tokens afetados (`_dominio/
  // areaEfeito.ts`) e as chamadas de persistência. Nenhuma regra de
  // geometria é calculada neste arquivo — ele só combina domínio,
  // estado e servidor.
  //
  // Nada aqui aplica dano, cura, condição, vantagem, teste,
  // salvamento, bloqueio de movimento ou bloqueio de ataque. Nem a
  // Parede: ela é registrada e desenhada, e só.
  // ══════════════════════════════════════════════════════════════
  // ── Preferências LOCAIS da ferramenta (nunca dado de cena) ───────
  // Snap angular ligado, snap em token desligado, posição/recolhimento
  // da janela e seção Aparência. Mesmo mecanismo de `PainelCamadas`:
  // `localStorage` por usuário e campanha, leitura tolerante.
  const [prefsAreas, setPrefsAreas] = useState<PreferenciasAreas>(PREFERENCIAS_AREAS_PADRAO);
  const prefsAreasCarregadasRef = useRef(false);

  const [configAreas, setConfigAreas] = useState<ConfigAreas>(CONFIG_AREAS_PADRAO);

  const atualizarPrefsAreas = useCallback((patch: Partial<PreferenciasAreas>) => {
    setPrefsAreas((atual) => {
      const novo = { ...atual, ...patch };
      salvarPreferenciasAreas(chavePreferenciasAreas(usuarioIdRef.current, campaignId), novo);
      return novo;
    });
  }, [campaignId]);

  /**
   * Referência da barra de ferramentas real — a posição inicial de
   * QUALQUER janela de ferramenta é medida a partir dela
   * (`ancoraPadraoJanela`, em `_ferramentas/janelasPreferencias.ts`).
   * O ref existe pra que a barra seja um elemento identificável no
   * DOM; a medição em si é feita lá, por seletor, pra que a janela não
   * precise receber ref nenhum por prop.
   */
  const ferramentasRef = useRef<HTMLElement | null>(null);
  const botaoMontarRef = useRef<HTMLButtonElement>(null);
  /** Fileira do narrador acima da barra: aberta ou recolhida, lembrada neste navegador. */
  const [narradorAberta, setNarradorAberta] = useState(false);
  useEffect(() => {
    try { setNarradorAberta(window.localStorage.getItem(CHAVE_FERRAMENTAS_NARRADOR) === "aberta"); } catch { /* sem storage: começa recolhida */ }
  }, []);
  const alternarNarradorAberta = () => {
    // Com uma faixa no lugar da fileira, o chevron larga a ferramenta e traz a fileira de volta.
    const nova = faixaAcima || !narradorAberta;
    if (faixaAcima) trocarFerramenta("interagir");
    posicionarDicaFerramenta(null);
    setNarradorAberta(nova);
    try { window.localStorage.setItem(CHAVE_FERRAMENTAS_NARRADOR, nova ? "aberta" : "recolhida"); } catch { /* sem storage: vale até recarregar */ }
  };
  useEffect(() => {
    const barra = ferramentasRef.current;
    const mesa = barra?.closest<HTMLElement>(".rv-mesa");
    if (!mesa || !barra) return;
    const consoleMinimizado = mesa.querySelector<HTMLElement>(".rv-rodape-console");
    const posicionarConsole = () => {
      const dock = consoleMinimizado?.getBoundingClientRect();
      const faixa = barra.getBoundingClientRect();
      const cruzaBarra = dock && dock.width > 0 && dock.left < faixa.right + 8 && dock.right > faixa.left - 8;
      const baseConsole = cruzaBarra ? Math.max(18, mesa.getBoundingClientRect().bottom - faixa.top + 8) : 18;
      mesa.style.setProperty("--rv-console-base", `${baseConsole}px`);
    };
    const relayout = () => {
      const base = mesa.getBoundingClientRect();
      const relogio = mesa.querySelector<HTMLElement>(".rv-palco > .rv-tempo-chip");
      const setaRelogio = relogio?.querySelector<SVGElement>(".rv-tempo-chip-seta");
      const painel = mesa.querySelector<HTMLElement>('.rv-painel[data-aberto="true"]');
      const faixa = barra.getBoundingClientRect();
      const ultimaPecaHorario = setaRelogio?.getBoundingClientRect();
      // O botão usa max-content + flex-wrap: sua caixa pode continuar
      // depois da seta visível. O vão deve partir da seta, não da caixa.
      const esquerda = ultimaPecaHorario && ultimaPecaHorario.bottom > faixa.top && ultimaPecaHorario.top < faixa.bottom
        ? ultimaPecaHorario.right - base.left + 12 : 12;
      const direita = painel ? painel.getBoundingClientRect().left - base.left - 12 : base.width - 12;
      const larguraDisponivel = Math.max(48, direita - esquerda);
      mesa.style.setProperty("--rv-ferr-largura", `${larguraDisponivel}px`);
      // Primeiro aplica o limite de largura, depois mede a barra como
      // ela realmente aparece. A largura rolável (scrollWidth) inclui
      // botões fora da janela e deslocaria o centro indevidamente.
      const larguraVisivel = barra.getBoundingClientRect().width;
      const centroDisponivel = (direita + 12) / 2;
      const centroMinimo = esquerda + larguraVisivel / 2;
      const centroMaximo = direita - larguraVisivel / 2;
      const centro = Math.max(centroMinimo, Math.min(centroDisponivel, centroMaximo));
      mesa.style.setProperty("--rv-ferr-centro", `${centro}px`);
      posicionarConsole();
    };
    const observador = new ResizeObserver(relayout);
    const elementos = [mesa, barra, mesa.querySelector(".rv-palco > .rv-tempo-chip"), mesa.querySelector(".rv-painel")];
    elementos.forEach((elemento) => { if (elemento) observador.observe(elemento); });
    const observadorConsole = new ResizeObserver(posicionarConsole);
    if (consoleMinimizado) observadorConsole.observe(consoleMinimizado);
    const painel = mesa.querySelector(".rv-painel");
    const mudancas = new MutationObserver(relayout);
    if (painel) mudancas.observe(painel, { attributes: true, attributeFilter: ["data-aberto", "style"] });
    relayout();
    return () => { observador.disconnect(); observadorConsole.disconnect(); mudancas.disconnect(); };
  }, [carregandoCena, estadoCena?.cena.id]);
  const dicaFerramentaRef = useRef<HTMLDivElement | null>(null);
  /* A dica vive fora do contêiner rolável. O chanfro dos botões recorta
     filhos posicionados e fazia a largura de scroll crescer sem fim. */
  /* O botão SOBE 2px no hover (`translateY(-2px)`). Medir com ele já
     levantado fazia o balão pular: o `pointerover` dispara de novo a
     cada filho (o SVG do ícone) e a segunda medida vinha 2px acima da
     primeira, que pegou o botão ainda parado. Desconta-se a elevação
     atual do transform, então a âncora é sempre a posição de repouso. */
  const retanguloEmRepouso = (el: Element) => {
    const r = el.getBoundingClientRect();
    const subida = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
    return { left: r.left, width: r.width, top: r.top - subida, bottom: r.bottom - subida };
  };
  const posicionarDicaFerramenta = (alvo: HTMLElement | null) => {
    // Aberta a fileira do narrador, o balão do chevron cairia em cima dela.
    const botao = alvo?.closest('.rv-ferr-btn:not(.rv-ferr-chevron[aria-expanded="true"])'), dica = dicaFerramentaRef.current;
    if (!dica) return;
    if (!botao) { if (!dica.dataset.lado) ESPERA_DICA_FERR.fechar(() => { dica.hidden = true; }); return; }
    // Espera na primeira dica; aquecida, a do vizinho abre na hora (`@/components/ui/dicaQuente`).
    ESPERA_DICA_FERR.abrir(botao, () => {
      const r = retanguloEmRepouso(botao);
      delete dica.dataset.lado;
      dica.textContent = botao.getAttribute("aria-label") ?? "";
      dica.style.left = `${r.left + r.width / 2}px`;
      dica.style.top = `${r.top - 8}px`;
      dica.hidden = false;
    });
  };

  /* Abas do painel: o mesmo balão da barra de ferramentas, embaixo da aba
     (a faixa fica no topo da tela). O chanfro recorta a `.rv-dica` de dentro. */
  useEffect(() => {
    const mostrar = (alvo: EventTarget | null) => {
      const dica = dicaFerramentaRef.current;
      if (!dica) return;
      const aba = (alvo as HTMLElement | null)?.closest?.(".rv-aba");
      if (!aba) { if (dica.dataset.lado === "baixo") ESPERA_DICA_FERR.fechar(() => { dica.hidden = true; delete dica.dataset.lado; }); return; }
      ESPERA_DICA_FERR.abrir(aba, () => {
      const r = retanguloEmRepouso(aba);
      dica.textContent = aba.classList.contains("rv-aba--recolher") ? "Recolher"
        : aba.classList.contains("rv-aba--expandir") ? "Expandir"
        : aba.querySelector(".rv-dica")?.textContent ?? aba.getAttribute("aria-label") ?? "";
      dica.dataset.lado = "baixo";
      dica.hidden = false;
      // Encostada na borda da tela, a dica não pode passar dela.
      const meia = dica.offsetWidth / 2;
      dica.style.left = `${Math.min(window.innerWidth - meia - 8, Math.max(meia + 8, r.left + r.width / 2))}px`;
      dica.style.top = `${r.bottom + 8}px`;
      dica.hidden = false;
      });
    };
    // Só o mouse abre (foco não); clicar esconde.
    const sobre = (e: Event) => mostrar(e.target);
    const fora = () => { const d = dicaFerramentaRef.current; if (d) ESPERA_DICA_FERR.fechar(() => { d.hidden = true; delete d.dataset.lado; }); };
    document.addEventListener("pointerover", sobre);
    document.addEventListener("pointerdown", fora);
    return () => { document.removeEventListener("pointerover", sobre); document.removeEventListener("pointerdown", fora); };
  }, []);

  const prefsAreasRef = useRef(prefsAreas);
  useEffect(() => { prefsAreasRef.current = prefsAreas; }, [prefsAreas]);

  // Carrega a preferência UMA vez, quando o usuário já é conhecido, e
  // semeia `configAreas` com o que ela diz sobre snap.
  useEffect(() => {
    if (prefsAreasCarregadasRef.current || !usuarioId) return;
    prefsAreasCarregadasRef.current = true;
    const carregada = carregarPreferenciasAreas(chavePreferenciasAreas(usuarioId, campaignId));
    setPrefsAreas(carregada);
    setConfigAreas((c) => ({
      ...c, snapDirecao: carregada.snapDirecao, snapOrigemToken: carregada.snapOrigemToken, snapOrigemCelula: carregada.snapOrigemCelula,
    }));
  }, [usuarioId, campaignId]);
  const [estadoAreas, setEstadoAreas] = useState<EstadoAreas>(AREAS_OCIOSA);
  const [areaSelecionadaId, setAreaSelecionadaId] = useState<string | null>(null);
  const [erroAreas, setErroAreas] = useState<string | null>(null);
  const estadoAreasRef = useRef(estadoAreas);
  useEffect(() => { estadoAreasRef.current = estadoAreas; }, [estadoAreas]);

  // Fumaça e névoa das áreas: o que está escolhido e a gravação.
  const efeitos = useEfeitosDasAreas({
    atmosfera, rodada: trilha?.rodada ?? null,
    mudar: useCallback((mudanca) => gravarAtmosferaRef.current(mudanca(atmosferaRef.current)), []),
    idsDasAreas: useCallback(() => new Set((estadoCenaRef.current?.areas ?? []).map((a) => a.id)), []),
    aoFalhar: useCallback(() => setErroAcao("Não foi possível salvar a fumaça ou a névoa."), []),
  });
  const { guardarArea: guardarEfeito, esquecerArea: esquecerEfeito, abrirArea: abrirEfeito, recomecar: recomecarEfeito, largar: largarEfeitos, fecharCena: fecharNevoaDaCena } = efeitos;
  const comEfeito = efeitos.escolhido !== null;
  /** Fumaça e névoa se desenham com o mesmo gesto das áreas: a ferramenta Ambiente só liga o efeito. */
  const desenhandoEfeito = ferramenta === "ambiente" && efeitos.pincel !== null;
  const modoDeArea = ferramenta === "areas" ? "area" : ferramenta === "ambiente" && comEfeito ? "efeito" : null;

  const ajustarConfigAreas = useCallback((patch: Partial<ConfigAreas>) => {
    setConfigAreas((c) => ({ ...c, ...patch }));
    // A largura da Faixa altera a prévia e a área aberta para edição.
    if (patch.larguraFaixaM !== undefined) {
      setEstadoAreas((estado) => {
        const params = paramsDaFase(estado);
        if (params?.tipo === "faixa" && patch.larguraFaixaM !== undefined)
          return alterarParametros(estado, { ...params, larguraM: patch.larguraFaixaM });
        return estado;
      });
    }
    // As duas opções de snap são PREFERÊNCIA — persistem entre sessões.
    // O resto de `ConfigAreas` (cor, opacidade, rótulo…) vira dado
    // canônico da área ao persistir, então não entra aqui.
    const prefsTocadas: Partial<PreferenciasAreas> = {};
    if (patch.snapDirecao !== undefined) prefsTocadas.snapDirecao = patch.snapDirecao;
    if (patch.snapOrigemToken !== undefined) prefsTocadas.snapOrigemToken = patch.snapOrigemToken;
    if (patch.snapOrigemCelula !== undefined) prefsTocadas.snapOrigemCelula = patch.snapOrigemCelula;
    if (Object.keys(prefsTocadas).length > 0) atualizarPrefsAreas(prefsTocadas);
  }, [atualizarPrefsAreas]);

  /**
   * A ORIGEM LÓGICA atual de um token — a mesma que alcance e efeitos
   * já usam no resto do VTT (âncora + `origemMecanica` da pegada
   * efetiva). É o centro da AURA, recalculado a cada render a partir
   * do token: por isso a aura acompanha movimento, rotação, mudança de
   * tamanho e troca de pegada sem nunca ser regravada nem duplicada.
   */
  const origemLogicaDoToken = useCallback((tokenId: string): PontoAxial | null => {
    const t = tokenPorId.get(tokenId);
    if (!t) return null;
    if (!usaGrade) return corpoDe(t).centro;
    const pegada = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
    return origemDeAura(t.pos, origemMecanica(pegada));
  }, [tokenPorId, usaGrade]);

  /** Pegada ABSOLUTA de cada token — entrada da regra dos 50% da pegada; reaproveitada, nunca recalculada por área. */
  const tokensParaArea = useMemo(
    () => tokensApresentacao.map((t) => ({
      id: t.id,
      celulas: projetarPegada(t.pos, pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada })),
    })),
    [tokensApresentacao],
  );
  /** Quem uma área pega na cena sem grade: metade do círculo do token, no lugar exato. */
  const corposNaRegiao = useCallback(
    (regiao: RegiaoArea) => usaGrade ? undefined : tokensApresentacao.map(corpoDe).filter((c) => corpoNaArea(c, regiao, TAM)),
    [usaGrade, tokensApresentacao],
  );
  const pegadaPorToken = useMemo(() => new Map(tokensParaArea.map((t) => [t.id, t.celulas])), [tokensParaArea]);

  const ctxArea = useMemo(
    () => ({ tamanhoCelula: TAM, largura: estadoCena?.cena.largura ?? 20, altura: estadoCena?.cena.altura ?? 20 }),
    [estadoCena?.cena.largura, estadoCena?.cena.altura],
  );

  interface AreaResolvida {
    id: string;
    tipo: TipoArea;
    params: ParametrosArea;
    regiao: RegiaoArea;
    corSlug: ReturnType<typeof corValida>;
    opacidade: number;
    rotulo: string | null;
    visivel: boolean;
    criadorId: string;
    revision: number;
    celulas: Hex[];
    pegadasAfetadas: Hex[][];
    corposAfetados?: Corpo[];
  }

  /**
   * Áreas PERSISTIDAS resolvidas. Memoizada por (áreas, tokens,
   * dimensões da cena): mover/girar/redimensionar um token muda
   * `tokensParaArea` e força a reavaliação — que é exatamente a regra
   * "os tokens afetados devem ser recalculados quando o token se move".
   * Nenhuma lista de atingidos é persistida em lugar nenhum.
   */
  const areasResolvidas = useMemo<AreaResolvida[]>(() => {
    const brutas = estadoCena?.areas ?? [];
    const out: AreaResolvida[] = [];
    for (const a of brutas) {
      const origemAura = a.tipo === "aura" && a.tokenId ? origemLogicaDoToken(a.tokenId) : null;
      const params = parametrosDaAreaPersistida({ ...a, modoLinha: a.modoLinha }, origemAura);
      if (!params) continue; // estado inválido CONTROLADO (aura sem token visível, linha incompleta)
      const regiao = regiaoDaArea(params, TAM);
      if (!regiao) continue;
      const r = resolverArea({ regiao, ctx: ctxArea, tokens: tokensParaArea });
      out.push({
        id: a.id, tipo: a.tipo, params, regiao,
        corSlug: corValida(a.cor), opacidade: a.opacidade, rotulo: a.rotulo, visivel: a.visivel,
        criadorId: a.criadorId, revision: a.revision,
        celulas: r.celulas,
        pegadasAfetadas: usaGrade ? r.tokens.filter((t) => t.afetado).map((t) => [...(pegadaPorToken.get(t.id) ?? [])]) : [],
        corposAfetados: corposNaRegiao(regiao),
      });
    }
    return out;
  }, [estadoCena?.areas, origemLogicaDoToken, ctxArea, tokensParaArea, pegadaPorToken, usaGrade, corposNaRegiao]);

  const areaPorId = useMemo(() => new Map(areasResolvidas.map((a) => [a.id, a])), [areasResolvidas]);

  /**
   * Parâmetros da área que está sendo construída/editada AGORA. Em
   * "pontos", o vértice sob o cursor entra como prévia da próxima
   * aresta — sem nunca virar um ponto de verdade.
   */
  const paramsAreaCorrente = useMemo<ParametrosArea | null>(() => {
    if (estadoAreas.fase === "pontos") {
      const pontos = estadoAreas.cursor ? [...estadoAreas.pontos, estadoAreas.cursor] : estadoAreas.pontos;
      if (pontos.length < 2) return null;
      return estadoAreas.tipo === "parede"
        ? { tipo: "parede", pontos, alturaM: configAreas.alturaParedeM }
        : { tipo: "personalizada", pontos };
    }
    return paramsDaFase(estadoAreas);
  }, [estadoAreas, configAreas.alturaParedeM]);

  const previaResolvida = useMemo(() => {
    if (!paramsAreaCorrente) return null;
    const regiao = regiaoDaArea(paramsAreaCorrente, TAM);
    if (!regiao) return null;
    const r = resolverArea({ regiao, ctx: ctxArea, tokens: tokensParaArea });
    return {
      regiao,
      celulas: r.celulas,
      pegadasAfetadas: usaGrade ? r.tokens.filter((t) => t.afetado).map((t) => [...(pegadaPorToken.get(t.id) ?? [])]) : [],
      corposAfetados: corposNaRegiao(regiao),
    };
  }, [paramsAreaCorrente, ctxArea, tokensParaArea, pegadaPorToken, usaGrade, corposNaRegiao]);

  const idAreaEmEdicao = estadoAreas.fase === "editando" ? estadoAreas.areaId : null;

  // ── Fumaça e névoa no mapa ───────────────────────────────────────
  const rascunhoDeEfeito = useMemo(
    () => efeitos.escolhido && paramsAreaCorrente && !efeitos.cena
      ? { id: idAreaEmEdicao ?? "rascunho", params: paramsAreaCorrente, efeito: efeitos.escolhido, visivel: configAreas.visivel } : null,
    [efeitos.escolhido, efeitos.cena, paramsAreaCorrente, idAreaEmEdicao, configAreas.visivel],
  );
  const atmosferaNaTela = useMemo(
    () => efeitos.cena ? { nevoaDaCena: { visivel: efeitos.cena.visivel, rodadas: null, desde: null } } : atmosfera,
    [efeitos.cena, atmosfera],
  );
  const veContornos = ehNarrador && !vistaDeJogador;
  const { nevoa: nevoaNoMapa, vista: vistaNaNevoa, recorte: recorteNaNevoa, rascunhoNoAr } = useNevoaNoMapa({
    ar, cenaId: estadoCena?.cena.id, rascunho: rascunhoDeEfeito, emEdicao: idAreaEmEdicao, fontes: vistaDeJogador ? fontesNoMundo : null,
    narrador: veContornos, segmentos: segmentosVisao, caixa: caixaCena, tam: TAM, atmosfera: atmosferaNaTela,
  });
  const climaComVista = useMemo(() => climaNoMapaHex && { ...climaNoMapaHex, vista: vistaNaNevoa }, [climaNoMapaHex, vistaNaNevoa]);
  const naNevoa = useMemo(
    () => tokensVistos && (tokensVistos.parciais.size || tokensVistos.sumidos.size) ? { ...tokensVistos, recorte: recorteNaNevoa ?? [] } : null,
    [tokensVistos, recorteNaNevoa],
  );
  const contornoOpaco = useMemo(
    () => veContornos && bordasOpacas.length ? bordasOpacas.map(({ a, b }) => `M${a.x * TAM} ${a.y * TAM}L${b.x * TAM} ${b.y * TAM}`).join("") : null,
    [veContornos, bordasOpacas],
  );
  const noArPorId = useMemo(() => new Map(ar.noAr.map((a) => [a.id, contornoNaTela(a.nuvem.partes)])), [ar.noAr]);
  const rascunhoContorno = useMemo(() => rascunhoNoAr ? contornoNaTela(rascunhoNoAr.nuvem.partes) : undefined, [rascunhoNoAr]);

  /** O que o mapa desenha: persistidas (menos a que está em edição, substituída pela versão ao vivo) + a prévia local. */
  const areasDesenhaveis = useMemo<AreaDesenhavel[]>(() => {
    const out: AreaDesenhavel[] = [];
    for (const a of areasResolvidas) {
      if (a.id === idAreaEmEdicao) continue;
      const fumaca = noArPorId.get(a.id);
      if (fumaca) {
        // Fumaça e névoa têm desenho próprio; o contorno é só para o narrador.
        if (veContornos) out.push({
          id: a.id, tipo: a.tipo, regiao: a.regiao, cor: "#d6e8f0", opacidade: 0, rotulo: null, noAr: fumaca,
          estado: areaSelecionadaId === a.id ? "selecionada" : a.visivel ? "persistida" : "oculta", celulasAfetadas: [], pegadasAfetadas: [],
        });
        continue;
      }
      const estado: EstadoVisualArea = !a.visivel ? "oculta" : areaSelecionadaId === a.id ? "selecionada" : "persistida";
      out.push({
        id: a.id, tipo: a.tipo, regiao: a.regiao, cor: HEX_COR_AREA[a.corSlug], opacidade: a.opacidade,
        rotulo: a.rotulo, estado, celulasAfetadas: a.celulas, pegadasAfetadas: a.pegadasAfetadas, corposAfetados: a.corposAfetados,
      });
    }
    if (previaResolvida && paramsAreaCorrente) {
      const estado: EstadoVisualArea =
        estadoAreas.fase === "editando" ? "editando" : estadoAreas.fase === "erro" ? "erro" : "previa";
      out.push({
        id: idAreaEmEdicao ?? "rv-area-previa",
        tipo: paramsAreaCorrente.tipo,
        regiao: previaResolvida.regiao,
        cor: HEX_COR_AREA[configAreas.cor],
        opacidade: configAreas.opacidade,
        rotulo: rascunhoContorno === undefined ? configAreas.rotulo.trim() || null : null,
        estado,
        noAr: rascunhoContorno,
        celulasAfetadas: rascunhoContorno === undefined ? previaResolvida.celulas : [],
        pegadasAfetadas: rascunhoContorno === undefined ? previaResolvida.pegadasAfetadas : [],
        corposAfetados: rascunhoContorno === undefined ? previaResolvida.corposAfetados : undefined,
      });
    }
    return out;
  }, [areasResolvidas, areaSelecionadaId, idAreaEmEdicao, previaResolvida, paramsAreaCorrente, estadoAreas.fase, configAreas.cor, configAreas.opacidade, configAreas.rotulo, noArPorId, veContornos, rascunhoContorno]);

  const alcasAreas = useMemo<AlcaArea[]>(() => {
    // Também na área recém-desenhada (antes de "Manter na mesa"): dá pra
    // mover e ajustar o rascunho com as mesmas alças da área já criada.
    if (estadoAreas.fase !== "editando" && estadoAreas.fase !== "concluida_local") return [];
    return alcasDeParametros(estadoAreas.params, TAM);
  }, [estadoAreas]);

  const contornosSelecionaveis = useMemo(
    () => (estadoAreas.fase === "ociosa" && modoDeArea !== "efeito"
      ? areasResolvidas.filter((a) => !noArPorId.has(a.id)).map((a) => ({
          id: a.id, regiao: a.regiao,
          // Alvo de clique generoso (nunca o miolo, só a borda): 14px
          // do mundo cobre mouse e toque sem transformar a área inteira
          // num botão que impediria criar outra por cima.
          larguraTraco: a.regiao.forma === "corredor" ? a.regiao.largura + 14 : 14,
        }))
      : []),
    [estadoAreas.fase, modoDeArea, areasResolvidas, noArPorId],
  );

  // ── Snap da origem em token ─────────────────────────────────────
  /**
   * Tokens elegíveis pro snap de origem, já com a ORIGEM MECÂNICA
   * calculada (nunca a âncora sozinha, nunca o centro da sprite).
   *
   * `elegivel` exclui token OCULTO: a lista que chega aqui já passou
   * pela RLS (então "token de outra cena" ou "não autorizado" nem
   * existe), mas o narrador VÊ os ocultos — e ancorar uma área num
   * token que os jogadores não enxergam é exatamente o tipo de
   * surpresa silenciosa que a ferramenta não deve produzir.
   */
  const tokensParaSnap = useMemo<TokenParaSnap[]>(
    () => tokensApresentacao.map((t) => ({
      id: t.id,
      origem: !usaGrade ? corpoDe(t).centro
        : origemDeAura(t.pos, origemMecanica(pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }))),
      elegivel: t.visivel,
    })),
    [tokensApresentacao, usaGrade],
  );

  /** Token que o snap capturaria se o gesto começasse agora — só pra realçar. */
  const [candidatoSnapId, setCandidatoSnapId] = useState<string | null>(null);

  /**
   * Área cujo CONTORNO recebeu o `pointerdown` deste gesto. Se o gesto
   * terminar sem virar arraste, é uma SELEÇÃO; se virar arraste, é uma
   * área NOVA por cima da antiga (regra "outras áreas não impedem a
   * criação"). Ref, não estado: muda no meio do gesto e não deve
   * provocar render.
   */
  const candidatoSelecaoRef = useRef<string | null>(null);

  // ── Gestos ──────────────────────────────────────────────────────
  const areaPressionar = useCallback((ponto: PontoAxial, px: { x: number; y: number }, ev: { altKey: boolean; metaKey: boolean; pointerId: number }) => {
    if (areaOcupada(estadoAreasRef.current)) return;
    setErroAreas(null);
    const precisaoLivre = precisaoLivreDoEvento(ev);
    const gesto = gestoDoTipo(configAreas.tipo);

    // AURA: o gesto começa num TOKEN, nunca num ponto solto. Se o
    // clique não pegou token, o estado continua esperando um.
    if (gesto === "token") {
      // Token JÁ escolhido, raio pendente (fluxo "em duas etapas"): um
      // novo `pointerdown` — em QUALQUER ponto do mapa, não só sobre o
      // token — começa o gesto que define o raio, usando a origem já
      // fixada. Nunca reprocura token nenhum aqui.
      const atual = estadoAreasRef.current;
      if (atual.fase === "definindo_raio_da_aura") {
        setEstadoAreas(escolherTokenDaAura({
          config: configAreas, tokenId: atual.tokenId, origem: atual.origem,
          pointerId: ev.pointerId, px, precisaoLivre,
        }));
        return;
      }
      const capturado = resolverSnapToken({ ponto, tokens: tokensParaSnap, ligado: true, tamanhoCelula: TAM });
      if (!capturado.tokenId) { setEstadoAreas(comecarEscolhaDeTokenDaAura()); return; }
      setConfigAreas((c) => ({ ...c, tokenAuraId: capturado.tokenId }));
      setEstadoAreas(escolherTokenDaAura({
        config: configAreas, tokenId: capturado.tokenId, origem: capturado.origem,
        pointerId: ev.pointerId, px, precisaoLivre,
      }));
      return;
    }

    if (gesto === "pontos") { setEstadoAreas((e) => adicionarPonto(e, configAreas, ponto)); return; }

    // Demais formas: as duas opções de snap de origem são OPCIONAIS e
    // INDEPENDENTES — token perto tem prioridade; sem token, cai pro
    // centro da célula quando ligado; sem nenhum dos dois, o ponto
    // livre exatamente como clicado (nunca falha a criação).
    const capturado = resolverOrigemArea({
      ponto, tokens: tokensParaSnap, snapToken: configAreas.snapOrigemToken, snapCelula: configAreas.snapOrigemCelula && usaGradeRef.current, tamanhoCelula: TAM,
    });
    setEstadoAreas(pressionarAreas({
      config: configAreas,
      origemBruta: ponto,
      origemEfetiva: capturado.origem,
      tokenCapturado: capturado.tokenId,
      pointerId: ev.pointerId,
      px,
      precisaoLivre,
    }));
  }, [configAreas, tokensParaSnap]);

  const areaMover = useCallback((ponto: PontoAxial, px: { x: number; y: number }, ev: { altKey: boolean; metaKey: boolean }) => {
    // O modificador é lido do EVENTO ATUAL — nunca de um listener
    // global que possa ficar preso depois de um `blur`/`Alt+Tab`.
    const precisaoLivre = precisaoLivreDoEvento(ev);
    setEstadoAreas((e) => moverAreas(e, configAreas, ponto, px, TAM, precisaoLivre));
    // Realce do candidato só faz sentido FORA de um gesto em curso.
    if (!emAndamento(estadoAreasRef.current) && configAreas.snapOrigemToken && gestoDoTipo(configAreas.tipo) !== "token") {
      setCandidatoSnapId(candidatoAoSnap({ ponto, tokens: tokensParaSnap, ligado: true, tamanhoCelula: TAM }));
    } else if (estadoAreasRef.current.fase === "escolhendo_token_da_aura") {
      setCandidatoSnapId(candidatoAoSnap({ ponto, tokens: tokensParaSnap, ligado: true, tamanhoCelula: TAM }));
    } else if (candidatoSnapId !== null) {
      setCandidatoSnapId(null);
    }
  }, [configAreas, tokensParaSnap, candidatoSnapId]);

  const areaSoltar = useCallback(() => {
    // Gesto que começou sobre o contorno de uma área e NAO virou
    // arraste = selecao daquela area. Virou arraste = area nova.
    const candidato = candidatoSelecaoRef.current;
    candidatoSelecaoRef.current = null;
    if (candidato && estadoAreasRef.current.fase === "pressionada") {
      setAreaSelecionadaId(candidato);
      setEstadoAreas(AREAS_OCIOSA);
      return;
    }
    // Clique-e-solta sem arrastar (Aura) já vira `definindo_raio_da_aura`
    // dentro da própria `soltarAreas` — nunca um raio predefinido.
    setEstadoAreas((e) => soltarAreas(e));
  }, []);

  const areaCancelarGesto = useCallback(() => {
    setEstadoAreas((e) => (e.fase === "pressionada" || e.fase === "arrastando" ? AREAS_OCIOSA : e));
  }, []);

  const areaAlcaMover = useCallback((id: string, ponto: PontoAxial, precisaoLivre = false) => {
    setEstadoAreas((e) => (e.fase === "editando" || e.fase === "concluida_local" ? { ...e, params: aplicarAlca(e.params, id, ponto, TAM, configAreas, precisaoLivre) } : e));
  }, [configAreas]);

  // ── Persistência ────────────────────────────────────────────────
  /**
   * Trava de reentrância do "Manter na mesa" — ref, não estado: os
   * botões flutuante e do painel chamam o MESMO `manterAreaNaMesa`, e
   * `persistindo` só desabilita os dois depois de um re-render, que não
   * é síncrono com o clique. Um duplo-clique real (ou os dois botões
   * quase juntos) cai AQUI antes de qualquer `await`, então nunca chega
   * a disparar duas `criarAreaAction`/`atualizarAreaAction` em voo.
   */
  const manterEmVooRef = useRef(false);

  /**
   * "Sessão expirada" nem sempre é uma sessão morta de verdade: o
   * cookie pode ter sido rotacionado por OUTRA requisição concorrente
   * (o próprio `src/middleware.ts`, ou o agendamento do
   * `CampaignRealtimeProvider`) bem no instante em que esta ação leu o
   * cookie antigo — a mesma corrida que `refreshAccessToken()` já sabe
   * desambiguar (ver `tests/e2e/check-refresh-token-dedup.ts`). Por
   * isso, ANTES de aceitar "sessão expirada" como definitivo, tenta
   * renovar pela rotina CANÔNICA do projeto — nunca uma segunda lógica
   * de refresh paralela — e só desiste se ela mesma confirmar que
   * precisa de login.
   */
  async function tentarComRenovacaoDeSessao<T extends { ok: boolean; erro?: string; dados?: unknown }>(
    chamar: () => Promise<T>,
  ): Promise<T> {
    const primeira = await chamar();
    if (primeira.ok || primeira.erro !== "Sessão expirada.") return primeira;
    const renovacao = await refreshAccessToken();
    if (!renovacao.ok) return primeira;
    // Renovação confirmada: repete a MESMA operação, no máximo uma vez.
    return chamar();
  }

  const manterAreaNaMesa = useCallback(async () => {
    if (manterEmVooRef.current) return;
    const cena = estadoCenaRef.current;
    const atual = estadoAreasRef.current;
    const params = paramsDaFase(atual);
    if (!cena || !params) return;
    const veredito = validarParametros(params);
    if (!veredito.ok) { setErroAreas(veredito.motivo ?? "Geometria inválida."); return; }

    manterEmVooRef.current = true;
    setEstadoAreas((e) => comecarPersistencia(e));
    setErroAreas(null);
    const campos = camposDeParametros(params);
    const comum = {
      ...campos,
      cor: configAreas.cor,
      opacidade: configAreas.opacidade,
      rotulo: configAreas.rotulo.trim() || null,
      visivel: configAreas.visivel,
    };

    const editando = atual.fase === "editando" || (atual.fase === "erro" && atual.areaId);
    const areaId = atual.fase === "editando" ? atual.areaId : atual.fase === "erro" ? atual.areaId : null;
    const revisionEsperada = atual.fase === "editando" ? atual.revision : areaId ? (areaPorId.get(areaId)?.revision ?? 1) : 1;

    let r;
    try {
      r = await tentarComRenovacaoDeSessao(() => (
        editando && areaId
          ? atualizarAreaAction({ campaignId, areaId, revisionEsperada, ...comum })
          : criarAreaAction({ campaignId, sceneId: cena.cena.id, tipo: params.tipo, ...comum })
      ));
    } finally {
      manterEmVooRef.current = false;
    }

    if (!r.ok || !r.dados) {
      // A sessão foi tentada renovar e mesmo assim não passou: a
      // prévia local NÃO é perdida — o usuário pode logar de novo e
      // tentar "Manter" outra vez sem redesenhar nada.
      const mensagem = r.erro === "Sessão expirada."
        ? "Sua sessão não pôde ser renovada. Faça login novamente e tente salvar de novo."
        : (r.erro ?? "Falha ao salvar a área.");
      setEstadoAreas((e) => falharPersistencia(e, mensagem));
      setErroAreas(mensagem);
      return;
    }
    // O eco do Realtime também chega — `mesclarAreaNoEstado` é
    // idempotente por REVISÃO, então aplicar aqui e receber o eco
    // depois não duplica nem reverte nada.
    mesclarAreaNoEstado(r.dados.area);
    setEstadoAreas(concluirPersistencia());
    if (ehNarrador) guardarEfeito(r.dados.area.id);
    setAreaSelecionadaId(comEfeito ? null : r.dados.area.id);
  }, [campaignId, configAreas, areaPorId, ehNarrador, guardarEfeito, comEfeito]);

  const descartarArea = useCallback(() => {
    setErroAreas(null);
    setEstadoAreas((e) => cancelarAreas(e));
  }, []);

  const concluirPontosArea = useCallback(() => {
    setEstadoAreas((e) => concluirPontos(e, configAreas));
  }, [configAreas]);

  const desfazerPontoArea = useCallback(() => {
    setEstadoAreas((e) => removerUltimoPonto(e));
  }, []);

  const editarArea = useCallback((id: string) => {
    const a = areaPorId.get(id);
    if (!a) return;
    setAreaSelecionadaId(id);
    setErroAreas(null);
    // O painel passa a refletir a área escolhida — cor, opacidade,
    // rótulo e visibilidade dela, não os últimos valores digitados.
    setConfigAreas((c) => ({
      ...c, tipo: a.tipo, cor: a.corSlug, opacidade: a.opacidade,
      rotulo: a.rotulo ?? "", visivel: a.visivel,
      ...(a.params.tipo === "faixa" ? { larguraFaixaM: a.params.larguraM } : {}),
      ...(a.params.tipo === "aura" ? { raioAuraM: a.params.raioM, tokenAuraId: a.params.tokenId } : {}),
    }));
    abrirEfeito(id);
    setEstadoAreas(comecarEdicao(id, a.revision, a.params));
  }, [areaPorId, abrirEfeito]);

  /**
   * Atalho de edição rápida — o botão que aparece direto no mapa,
   * junto da geometria. Faz o mesmo que o ícone da lista
   * (`editarArea`), mas SEM trocar de ferramenta nem tocar no painel:
   * as alças, a régua e os botões Salvar/Cancelar já são independentes
   * de `ferramenta === "areas"` (ver `areasAlcas`/`onAreaAlcaMover` em
   * `MapaHex`), então editar pelo atalho do mapa funciona de qualquer
   * ferramenta — inclusive Interagir — sem abrir/mudar a janela lateral.
   */
  const editarAreaRapido = useCallback((id: string) => {
    editarArea(id);
  }, [editarArea]);

  const cancelarEdicaoArea = useCallback(() => {
    // `Esc` durante edição restaura a ÚLTIMA VERSÃO CONFIRMADA e sai —
    // nunca deixa o mapa mostrando uma edição abandonada.
    setEstadoAreas((e) => (e.fase === "editando" ? AREAS_OCIOSA : cancelarAreas(e)));
    setErroAreas(null);
    if (comEfeito) setAreaSelecionadaId(null);
  }, [comEfeito]);

  const excluirAreaHandler = useCallback(async (id: string) => {
    const r = await removerAreaAction({ campaignId, areaId: id });
    if (!r.ok) { setErroAreas(r.erro ?? "Falha ao remover."); return; }
    removerAreaDoEstado(id);
    if (ehNarrador) esquecerEfeito(id);
  }, [campaignId, ehNarrador, esquecerEfeito]);

  // Trocar de ferramenta cancela criação incompleta e limpa a prévia —
  // nunca deixa uma geometria órfã desenhada por baixo de outra
  // ferramenta. Uma RPC em voo não é interrompida (o resultado dela
  // ainda vai chegar e mesclar), só a prévia local some. Fica a edição
  // que acabou de abrir no próprio modo: a etiqueta da fumaça troca
  // para Ambiente e já abre o ajuste.
  useEffect(() => {
    setEstadoAreas((e) => (e.fase === "ociosa" || (modoDeArea && e.fase === "editando" && (e.areaId in atmosferaRef.current.efeitos) === (modoDeArea === "efeito")) ? e : AREAS_OCIOSA));
    if (modoDeArea === "area") return;
    setAreaSelecionadaId(null);
    setCandidatoSnapId(null);
    setHoverAreaId(null);
  }, [ferramenta, modoDeArea]);
  // Fumaça e controles abertos não passam para outra ferramenta nem para outra cena.
  const largarAmbiente = useCallback(() => { largarEfeitos(); setPainelAmbiente(null); }, [largarEfeitos]);
  useEffect(() => { if (ferramenta !== "ambiente") largarAmbiente(); }, [ferramenta, largarAmbiente]);
  useEffect(() => largarAmbiente(), [estadoCena?.cena.id, largarAmbiente]);

  /**
   * Escolher o tipo AURA já coloca a ferramenta esperando um token —
   * o fluxo principal é pelo mapa, não pelo seletor. Sair da Aura
   * limpa esse estado.
   */
  useEffect(() => {
    if (!modoDeArea) return;
    setEstadoAreas((e) => {
      if (configAreas.tipo === "aura") return e.fase === "ociosa" ? comecarEscolhaDeTokenDaAura() : e;
      return e.fase === "escolhendo_token_da_aura" || e.fase === "definindo_raio_da_aura" ? AREAS_OCIOSA : e;
    });
  }, [configAreas.tipo, modoDeArea]);

  // Desenhar larga o ajuste da cena inteira; ao terminar, a próxima fumaça volta ao padrão.
  const semAreaAberta = estadoAreas.fase === "ociosa";
  useEffect(() => {
    if (!semAreaAberta) { fecharNevoaDaCena(); return; }
    if (recomecarEfeito()) setConfigAreas((c) => (c.visivel ? c : { ...c, visivel: true }));
  }, [semAreaAberta, fecharNevoaDaCena, recomecarEfeito]);

  // Troca de cena limpa prévia, seleção e referências — o mesmo
  // princípio das proteções de posição de token.
  useEffect(() => {
    setEstadoAreas(AREAS_OCIOSA);
    setAreaSelecionadaId(null);
    setErroAreas(null);
    setHoverAreaId(null);
    setSelecionadoId(null);
    setSelecionadosIds(new Set());
  }, [estadoCena?.cena.id]);

  // `Esc` com a ferramenta ativa: cancela criação incompleta OU
  // restaura a última versão confirmada de uma edição. Respeita campo
  // editável (Esc digitado num input do painel não pode apagar a
  // geometria por baixo).
  //
  // Também ativo EDITANDO com qualquer outra ferramenta: o atalho do
  // lápis no mapa entra em edição sem trocar pra "Áreas" (de
  // propósito — é o que evita abrir a janela lateral), e sem esta
  // segunda condição uma edição começada pelo Interagir ficaria sem
  // Esc e sem Delete, já que o efeito nem chegava a ser registrado.
  useEffect(() => {
    if (!modoDeArea && estadoAreas.fase !== "editando") return;
    function aoTeclar(e: KeyboardEvent) {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (e.key === "Escape") {
        const atualAgora = estadoAreasRef.current;
        if (!areaEmAndamento(atualAgora) && areaSelecionadaId === null) return;
        // Nada desenhado ainda: quem larga a ferramenta é o atalho geral.
        if (modoDeArea && areaSelecionadaId === null && atualAgora.fase === "escolhendo_token_da_aura") return;
        e.preventDefault();
        // AURA tem regra própria: depois de escolher o token (mas
        // antes de concluir), Esc volta pra ESCOLHA DE TOKEN em vez de
        // cancelar tudo — o passo já dado não se perde.
        const ehFluxoAura = configAreas.tipo === "aura"
          && (atualAgora.fase === "escolhendo_token_da_aura"
            || atualAgora.fase === "definindo_raio_da_aura"
            || ((atualAgora.fase === "pressionada" || atualAgora.fase === "arrastando") && atualAgora.gesto.tokenCapturado !== null)
            || (atualAgora.fase === "concluida_local" && atualAgora.params.tipo === "aura"));
        if (ehFluxoAura) {
          setEstadoAreas((atual) => escapeNaAura(atual));
          setErroAreas(null);
          return;
        }
        setEstadoAreas((atual) => (atual.fase === "editando" ? AREAS_OCIOSA : cancelarAreas(atual)));
        setAreaSelecionadaId(null);
        setErroAreas(null);
        return;
      }
      if (e.key === "Backspace" && estadoAreasRef.current.fase === "pontos") {
        e.preventDefault();
        setEstadoAreas((atual) => removerUltimoPonto(atual));
        return;
      }
      // Área SELECIONADA + Delete/Backspace exclui. Vale parada
      // (`ociosa`) E editando por alças (`editando`): editar uma área
      // e decidir apagá-la é um caminho normal, e ali a tecla não tem
      // outro significado — só as fases de CRIAÇÃO ficam de fora
      // (`pontos` já usa Backspace pra desfazer ponto, tratado acima;
      // as demais são gesto em andamento, onde Esc é quem cancela).
      // `removerAreaDoEstado` encerra a edição junto, então não sobra
      // painel editando algo que não existe mais. Só quem tem
      // autorização de verdade; o servidor (`pode_editar_vtt_area`)
      // continua sendo quem decide.
      const faseAgora = estadoAreasRef.current;
      const idParaExcluir = faseAgora.fase === "editando" ? faseAgora.areaId
        : faseAgora.fase === "ociosa" ? areaSelecionadaId
        : null;
      if ((e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && idParaExcluir) {
        const area = areaPorId.get(idParaExcluir);
        if (area && (ehNarrador || area.criadorId === usuarioId)) {
          e.preventDefault();
          void excluirAreaHandler(idParaExcluir);
        }
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [modoDeArea, estadoAreas.fase, areaSelecionadaId, configAreas.tipo, areaPorId, ehNarrador, usuarioId, excluirAreaHandler]);

  /**
   * Remover imagem PELO HISTÓRICO — os dois caminhos (lixeira do painel
   * e Delete no mapa) passam por aqui, porque os dois têm o mesmo
   * arrependimento.
   *
   * O desfazer RECRIA a colocação (ver `restaurar`): a linha some do
   * banco de verdade, e o que volta é uma linha nova com a mesma
   * geometria e um id NOVO. Por isso o comando guarda o id numa caixa
   * mutável em vez de fechar sobre ele — senão o refazer tentaria
   * remover uma linha que não existe mais e falharia calado.
   */
  const removerImagem = useCallback((img: ImagemCena) => {
    if (!usuarioId) return;
    const alvo = { id: img.id };
    const instantaneo = img;
    const cmd: Comando = {
      rotulo: "Remover imagem da cena",
      autorId: usuarioId,
      executar: async () => { await imgs.removerPorId(alvo.id); },
      desfazer: async () => {
        const novoId = await imgs.restaurar(instantaneo);
        if (novoId) alvo.id = novoId;
      },
    };
    void cmd.executar();
    executarComando(cmd);
  }, [imgs, usuarioId, executarComando]);

  /**
   * "Usar no retrato" da aba Imagens: o arquivo vira o retrato do token
   * selecionado (só oferecido quando a conta controla esse token). Mesma
   * RPC do editor de retrato, e a mesma aplicação imediata da resposta.
   */
  const usarNoRetrato = useCallback(async (img: ImagemBiblioteca) => {
    const t = tokenSelecionado;
    if (!t) return;
    const r = await definirRetratoImagemAction(campaignId, t.id, img.id, t.revision);
    const d = r.dados as Record<string, unknown> | undefined;
    if (!r.ok || !d || typeof d.revision !== "number") {
      if (!r.ok) setErroAcao(r.erro ?? "Não foi possível trocar o retrato.");
      return;
    }
    const revision = d.revision;
    setEstadoCena((c) => (c ? {
      ...c,
      tokens: c.tokens.map((tk) => (tk.id === t.id ? {
        ...tk, revision, retratoImageId: img.id, retratoUrl: null, retratoEfetivoId: img.id,
      } : tk)),
    } : c));
  }, [campaignId, tokenSelecionado]);

  /**
   * AJUSTAR MAPA À IMAGEM — a grade passa a ter o tamanho da imagem.
   *
   * A conta é a de `gradeParaMapa` (a mesma da criação de cena a partir
   * de um mapa), com 1 m por coluna: a imagem já está em metros. Depois
   * a imagem é centrada na caixa nova (`caixaDaGrade`), e todo token
   * que ficaria fora é trazido pra borda mais próxima — encolher nunca
   * deixa ninguém fora do mapa por causa deste botão.
   *
   * Um comando só no histórico: Desfazer volta o tamanho, a imagem e os
   * tokens, nessa ordem (os tokens só cabem de volta na grade antiga).
   */
  const ajustarMapaAImagem = useCallback(async (img: ImagemCena): Promise<string | null> => {
    const estado = estadoCenaRef.current;
    if (!estado || !usuarioId) return null;
    const cena = estado.cena;
    const giro = ((Math.round(img.rotacaoGraus) % 180) + 180) % 180;
    const deitada = giro > 45 && giro < 135;
    const larguraM = deitada ? alturaEfetivaM(img) : img.larguraM;
    const alturaM = deitada ? img.larguraM : alturaEfetivaM(img);
    const { largura, altura } = gradeParaMapa(larguraM, alturaM, 1);
    const caixa = caixaDaGrade(largura, altura);

    const prender = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    const dentro = (q: number, r: number) => {
      if (r < 0 || r >= altura) return false;
      const qMin = -Math.floor(r / 2);
      return q >= qMin && q < qMin + largura;
    };
    const paraDentro = (q: number, r: number): Hex => {
      const rr = prender(r, 0, altura - 1);
      const qMin = -Math.floor(rr / 2);
      return { q: prender(q, qMin, qMin + largura - 1), r: rr };
    };
    const trazidos = estado.tokens
      .filter((t) => !dentro(t.q, t.r))
      .map((t) => ({ tokenId: t.id, de: { q: t.q, r: t.r } as Hex, para: paraDentro(t.q, t.r) }));

    const mesmoTamanho = largura === cena.largura && altura === cena.altura;
    const mesmoCentro = Math.abs(img.centroQ - caixa.centroQ) < 1e-3 && Math.abs(img.centroR - caixa.centroR) < 1e-3;
    if (mesmoTamanho && mesmoCentro && trazidos.length === 0) return "O mapa já tem o tamanho desta imagem";

    const antes = { largura: cena.largura, altura: cena.altura, centroQ: img.centroQ, centroR: img.centroR };
    const salvarTamanho = async (l: number, a: number) => {
      const c = estadoCenaRef.current?.cena;
      if (!c) return false;
      if (c.largura === l && c.altura === a) return true;
      const r = await salvarConfigCenaAction({
        campaignId, sceneId: c.id, nome: c.nome, local: c.local, resumo: c.resumo,
        largura: l, altura: a, revisionEsperada: c.revision,
      });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Não foi possível mudar o tamanho do mapa."); return false; }
      const nova = r.dados.cena;
      setEstadoCena((e) => (e && e.cena.id === nova.id ? { ...e, cena: nova } : e));
      return true;
    };

    const cmd: Comando = {
      rotulo: "Ajustar mapa à imagem",
      autorId: usuarioId,
      executar: async () => {
        if (!(await salvarTamanho(largura, altura))) return;
        if (!mesmoCentro) await imgs.mover(img.id, caixa.centroQ, caixa.centroR);
        if (trazidos.length) await moverGrupoEAnimar(trazidos.map((t) => ({ tokenId: t.tokenId, pontos: expandirRota([t.de, t.para]) })));
      },
      desfazer: async () => {
        if (!(await salvarTamanho(antes.largura, antes.altura))) return;
        if (!mesmoCentro) await imgs.mover(img.id, antes.centroQ, antes.centroR);
        if (trazidos.length) await moverGrupoEAnimar(trazidos.map((t) => ({ tokenId: t.tokenId, pontos: expandirRota([t.para, t.de]) })));
      },
    };
    await cmd.executar();
    executarComando(cmd);
    const n = trazidos.length;
    return `Mapa ajustado à imagem · ${antes.largura}\u00a0×\u00a0${antes.altura}\u00a0→\u00a0${largura}\u00a0×\u00a0${altura}`
      + (n ? ` · ${n} ${n === 1 ? "token trazido" : "tokens trazidos"} pra dentro` : "");
  }, [campaignId, imgs, usuarioId, executarComando, moverGrupoEAnimar]);

  /**
   * Imagem SELECIONADA + Delete/Backspace tira ela da cena.
   *
   * Sem confirmar, de propósito: é a mesma escrita do botão de lixeira
   * do painel (`onRemover`), e tirar da CENA não apaga o arquivo — ele
   * continua na biblioteca da campanha e volta em dois cliques. Quem
   * confirma é a exclusão da BIBLIOTECA, que essa sim é definitiva.
   *
   * Travada não sai: travar que ainda deixasse apagar não seria travar
   * — é a mesma regra que o botão do painel já aplica (`disabled`).
   */
  useEffect(() => {
    if (!editandoImagens || !imgs.selecionadaId) return;
    function aoTeclar(e: KeyboardEvent) {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.ctrlKey || e.metaKey) return;
      // Backspace num campo do painel é "apagar caractere", nunca
      // "apagar imagem".
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      const img = imgs.imagens.find((i) => i.id === imgs.selecionadaId);
      if (!img || img.travado) return;
      e.preventDefault();
      removerImagem(img);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [editandoImagens, imgs, removerImagem]);

  /**
   * Token que deve receber o destaque de "origem da Aura" agora —
   * `null` na esmagadora maioria do tempo. Pura função de
   * `estadoAreas` (`tokenOrigemDaAura`, `areasEstado.ts`): nunca um
   * estado paralelo que possa dessincronizar de cancelar/confirmar/
   * trocar de token/trocar de ferramenta/trocar de cena — todos esses
   * já mudam `estadoAreas` (ou o resetam) por caminhos que já existem.
   */
  const tokenOrigemAuraId = useMemo(() => tokenOrigemDaAura(estadoAreas), [estadoAreas]);

  /**
   * Clique no RETRATO da trilha de turnos: seleciona o personagem e
   * centraliza o mapa nele. NUNCA inicia ativação — isso é exclusivo
   * do botão "Agir" do slot, e separar as duas coisas é o que permite
   * consultar um personagem sem gastar a vez dele.
   *
   * Usa a origem lógica do token — a mesma que alcance/áreas já usam, então
   * o alvo é o centro real da pegada, não a âncora de um token grande.
   */
  const focarToken = useCallback((id: string) => {
    onSelecionarToken(id, false);
    const origem = origemLogicaDoToken(id);
    if (!origem) return;
    centralizarCameraEmPonto(axialParaMundo(origem, TAM));
  }, [onSelecionarToken, origemLogicaDoToken, centralizarCameraEmPonto]);

  const estadoPorToken = useCallback((t: TokenApresentacao): EstadoVisualToken => {
    const p = trilha?.participantes.find((x) => x.id === t.id);
    return {
      selecionado: selecionadosIds.has(t.id), sobCursor: false, alvo: false, origemDeAura: t.id === tokenOrigemAuraId,
      turnoAtual: !!p?.aberto, podeAgir: false, jaAgiu: !!p?.encerrou && !p.aberto, fragmentado: false, riscado: !!p && estaRiscado(p.estado),
    };
  }, [trilha, selecionadosIds, tokenOrigemAuraId]);

  /**
   * GUIA VISUAL do gesto — derivada do MESMO `GestoArea` que a
   * geometria usa, então a linha nunca aponta pra um lugar diferente
   * do que vai ser criado. Só existe durante `arrastando`.
   */
  const guiaAreaAtual = useMemo<GuiaGesto | null>(() => {
    const g = gestoVisivel(estadoAreas);
    if (!g) return null;
    const params = paramsDaFase(estadoAreas);
    const m = formatarMetros;
    let texto = m(g.dimensaoArredondada);
    if (params) {
      switch (params.tipo) {
        case "faixa": texto = `${m(params.comprimentoM)} × ${m(params.larguraM)}`; break;
        case "cone": texto = `${m(params.alcanceM)} · ${Math.round(params.direcaoGraus)}°`; break;
        case "cubo": texto = `lado ${m(params.ladoM)}`; break;
        case "linha": texto = `${m(params.comprimentoM)}`; break;
        default: break;
      }
    }
    return { origem: g.origemEfetiva, destino: g.cursorEfetivo, texto, tokenCapturado: g.tokenCapturado !== null };
  }, [estadoAreas]);

  /** Origem mecânica do token candidato ao snap — só o realce, antes do gesto. */
  const candidatoSnapPonto = useMemo<PontoAxial | null>(() => {
    if (!candidatoSnapId) return null;
    return tokensParaSnap.find((t) => t.id === candidatoSnapId)?.origem ?? null;
  }, [candidatoSnapId, tokensParaSnap]);

  /**
   * Âncora (mundo) dos botões contextuais — um ponto LÓGICO da forma,
   * fora do preenchimento quando há espaço: borda do disco, destino da
   * linha/faixa/cone, último ponto da parede, canto final do cubo,
   * último vértice da personalizada.
   */
  const ancoraAcoesArea = useMemo<{ x: number; y: number } | null>(() => {
    // MESMO comportamento de criar: os botões contextuais e a régua de
    // medida também aparecem editando uma área já persistida — nunca
    // um caminho à parte com regra própria.
    if (
      estadoAreas.fase !== "concluida_local" && estadoAreas.fase !== "persistindo"
      && estadoAreas.fase !== "erro" && estadoAreas.fase !== "editando"
    ) return null;
    const params = paramsDaFase(estadoAreas);
    if (!params) return null;
    const regiao = regiaoDaArea(params, TAM);
    if (!regiao) return null;
    return ancoraDaRegiao(regiao);
  }, [estadoAreas]);

  /**
   * MUNDO → TELA pros botões que flutuam sobre o mapa (ações de área,
   * edição rápida). Calculado AQUI, a partir do zoom/pan que este
   * componente já guarda — antes o mapa devolvia a conversão por
   * `setState` num efeito a cada quadro de pan, e num arrasto longo essa
   * cadeia de updates dentro de efeito estourava o "Maximum update
   * depth exceeded" (apontando pro `setPan`). O CTM do svg não depende
   * de pan/zoom (eles moram no `<g>` de dentro), então ler o DOM na hora
   * da chamada é seguro.
   */
  const mundoParaTela = useMemo(() => {
    const z = zoom, pa = pan;
    return (mundo: { x: number; y: number }): { x: number; y: number } | null => {
      const svg = document.querySelector<SVGSVGElement>(".rv-palco svg.rv-mapa");
      const ctm = svg?.getScreenCTM();
      if (!svg || !ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = mundo.x * z + pa.x;
      pt.y = mundo.y * z + pa.y;
      const tela = pt.matrixTransform(ctm);
      return { x: tela.x, y: tela.y };
    };
  }, [zoom, pan]);
  const rodadaAgora = trilha?.rodada ?? null;
  const etiquetasDosEfeitos = useMemo<EtiquetaDeEfeito[]>(() => {
    if (!veContornos || (ferramenta !== "ambiente" && ferramenta !== "interagir" && ferramenta !== "rodadas") || cobrindoSalas || estadoAreas.fase === "pressionada" || estadoAreas.fase === "arrastando" || estadoAreas.fase === "pontos") return [];
    const out: EtiquetaDeEfeito[] = [];
    for (const a of ar.noAr) {
      if (a.id === idAreaEmEdicao) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity;
      for (const p of a.nuvem.partes.flat()) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); }
      const em = Number.isFinite(minY) ? mundoParaTela({ x: (minX + maxX) / 2 * TAM, y: minY * TAM }) : null;
      out.push({ id: a.id, tipo: a.efeito.tipo, faltam: rodadasQueFaltam(a.efeito, rodadaAgora), visivel: !a.escondida, em: em && { x: em.x, y: em.y + 30 } });
    }
    const n = atmosfera.nevoaDaCena;
    if (n && !efeitos.cena) out.push({ id: CENA_INTEIRA, tipo: "nevoa", faltam: rodadasQueFaltam(n, rodadaAgora), visivel: n.visivel, em: "alto" });
    return out;
  }, [veContornos, ferramenta, cobrindoSalas, estadoAreas.fase, ar.noAr, idAreaEmEdicao, mundoParaTela, rodadaAgora, atmosfera.nevoaDaCena, efeitos.cena]);
  const ancoraAcoesTela = useMemo(
    () => (ancoraAcoesArea ? mundoParaTela(ancoraAcoesArea) : null),
    [ancoraAcoesArea, mundoParaTela],
  );

  // ── Edição rápida de área persistida, direto no mapa ─────────────
  // Geometria real (hover), independente da ferramenta ativa — o
  // efeito em `MapaHex.tsx` só reage com "areas"/"interagir" e limpa
  // sozinho fora delas.
  const [hoverAreaId, setHoverAreaId] = useState<string | null>(null);

  const areasParaHover = useMemo(
    // Fumaça e névoa não têm lápis: a etiqueta delas já abre o ajuste.
    () => areasResolvidas.filter((a) => a.visivel && !noArPorId.has(a.id)).map((a) => ({ id: a.id, regiao: a.regiao })),
    [areasResolvidas, noArPorId],
  );

  // Editando (alças ativas) esconde TODOS os lápis, sem exceção — a
  // oferta de "editar" não faz sentido enquanto já está editando, e é
  // o próprio Salvar/Cancelar que ocupa aquele papel de decisão.
  const estaEditando = estadoAreas.fase === "editando";
  const ferramentaCompativelComEdicaoRapida = ferramenta === "areas" || ferramenta === "interagir";
  const podeEditarArea = useCallback(
    (a: { id: string; criadorId: string | null }) => !noArPorId.has(a.id) && (ehNarrador || a.criadorId === usuarioId),
    [ehNarrador, usuarioId, noArPorId],
  );

  /**
   * Conjunto de áreas que precisam de um lápis AGORA, sem depender de
   * "qual delas venceu" — seleção e hover são candidatas INDEPENDENTES;
   * se apontarem pra mesma área, o Set já deduplica pelo id sozinho.
   */
  const idsDesejadosAgora = useMemo(() => {
    const s = new Set<string>();
    if (!ferramentaCompativelComEdicaoRapida || estaEditando) return s;
    if (areaSelecionadaId) {
      const a = areaPorId.get(areaSelecionadaId);
      if (a && podeEditarArea(a)) s.add(areaSelecionadaId);
    }
    if (estadoAreas.fase === "ociosa" && hoverAreaId) {
      const a = areaPorId.get(hoverAreaId);
      if (a && podeEditarArea(a)) s.add(hoverAreaId);
    }
    return s;
  }, [ferramentaCompativelComEdicaoRapida, estaEditando, areaSelecionadaId, hoverAreaId, estadoAreas.fase, areaPorId, podeEditarArea]);

  /**
   * Ids REALMENTE exibidos — superconjunto de `idsDesejadosAgora` que
   * também mantém vivo, por um atraso curto, qualquer id que acabou de
   * deixar de ser desejado (dá tempo do ponteiro atravessar da área até
   * o próprio botão dela). O atraso e o timer são POR ID: um timer
   * criado pra A nunca esconde B, e cada um cancela sozinho quando a
   * área volta a ser candidata, quando o próprio botão ganha hover/foco,
   * quando a ferramenta muda ou quando o componente desmonta.
   */
  const [idsExibidosEdicaoRapida, setIdsExibidosEdicaoRapida] = useState<ReadonlySet<string>>(new Set());
  const [idBotaoComHover, setIdBotaoComHover] = useState<string | null>(null);
  const [idBotaoComFoco, setIdBotaoComFoco] = useState<string | null>(null);
  const timersOcultarPorIdRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    if (!ferramentaCompativelComEdicaoRapida || estaEditando) {
      // Troca de ferramenta ou início de edição: nada sobrevive nem por
      // um instante — todo timer pendente é descartado imediatamente.
      for (const t of timersOcultarPorIdRef.current.values()) clearTimeout(t);
      timersOcultarPorIdRef.current.clear();
      setIdsExibidosEdicaoRapida((atual) => (atual.size === 0 ? atual : new Set()));
      return;
    }
    setIdsExibidosEdicaoRapida((atual) => {
      let mudou = false;
      const novo = new Set(atual);
      // VIVOS = quem não pode sumir agora, por qualquer fonte. O
      // ponteiro/foco sobre o PRÓPRIO botão conta: é o que permite
      // atravessar da área até ele. Antes, o timer agendado na saída da
      // área só era cancelado para `idsDesejadosAgora` — chegar no botão
      // não cancelava nada, e ele sumia com o cursor em cima. Hover e
      // foco só MANTÊM vivo o que já está na tela (nunca ressuscitam um
      // id cuja área saiu), por isso o filtro por `atual`.
      const vivos = new Set(idsDesejadosAgora);
      if (idBotaoComHover && atual.has(idBotaoComHover)) vivos.add(idBotaoComHover);
      if (idBotaoComFoco && atual.has(idBotaoComFoco)) vivos.add(idBotaoComFoco);

      for (const id of vivos) {
        const t = timersOcultarPorIdRef.current.get(id);
        if (t) { clearTimeout(t); timersOcultarPorIdRef.current.delete(id); }
      }
      for (const id of idsDesejadosAgora) {
        if (!novo.has(id)) { novo.add(id); mudou = true; }
      }
      for (const id of atual) {
        if (vivos.has(id) || timersOcultarPorIdRef.current.has(id)) continue;
        const t = setTimeout(() => {
          timersOcultarPorIdRef.current.delete(id);
          setIdsExibidosEdicaoRapida((s) => {
            if (!s.has(id)) return s;
            const n = new Set(s); n.delete(id); return n;
          });
        }, 180);
        timersOcultarPorIdRef.current.set(id, t);
      }
      return mudou ? novo : atual;
    });
  }, [idsDesejadosAgora, ferramentaCompativelComEdicaoRapida, estaEditando, idBotaoComHover, idBotaoComFoco]);

  // Limpa todo timer pendente se o componente desmontar no meio da espera.
  useEffect(() => () => {
    for (const t of timersOcultarPorIdRef.current.values()) clearTimeout(t);
    timersOcultarPorIdRef.current.clear();
  }, []);

  /** Âncoras MUNDO de cada botão realmente exibido — convertidas pra TELA logo abaixo, uma por área, cada uma com a sua posição. */
  const ancorasEdicaoRapidaMundo = useMemo(() => {
    const lista: { id: string; ponto: { x: number; y: number } }[] = [];
    for (const id of idsExibidosEdicaoRapida) {
      const a = areaPorId.get(id);
      if (!a) continue;
      lista.push({ id, ponto: ancoraDaRegiao(a.regiao) });
    }
    return lista;
  }, [idsExibidosEdicaoRapida, areaPorId]);

  const ancorasEdicaoRapidaTela = useMemo(() => {
    return ancorasEdicaoRapidaMundo.flatMap((a) => {
      const ponto = mundoParaTela(a.ponto);
      return ponto ? [{ id: a.id, ponto }] : [];
    });
  }, [ancorasEdicaoRapidaMundo, mundoParaTela]);

  // Ordem de prioridade fixa pro desempate de posição — a selecionada
  // primeiro, resto por id (determinístico, nunca depende do ponteiro).
  const ordemPrioridadeEdicaoRapida = useMemo(
    () => (areaSelecionadaId ? [areaSelecionadaId] : []),
    [areaSelecionadaId],
  );
  const posicoesEdicaoRapida = usePosicoesEdicaoRapida(ancorasEdicaoRapidaTela, ordemPrioridadeEdicaoRapida);

  // ── Camadas do mapa — estado DA CENA (migration 0093).
  //
  // Já foi preferência local por usuário+cena, o que invertia o sentido
  // da ferramenta: o narrador escondia Objetos e escondia só da própria
  // tela. Agora ele ajusta e vale pra mesa — a escrita é narrador-only
  // no servidor e chega aos outros por Realtime.
  //
  // O que continua igual: nenhuma REGRA muda. Pathfinding, colisão e
  // custo de terreno seguem enxergando a camada escondida; esconder é
  // sobre o que se desenha.
  const botaoCamadasRef = useRef<HTMLButtonElement>(null);
  const [painelCamadasAberto, setPainelCamadasAberto] = useState(false);
  // Ordem de empilhamento do conteúdo da cena: preferência local de cada pessoa.
  const [ordemCamadas, definirOrdemCamadas] = useOrdemCamadas(usuarioId, campaignId);
  const [erroCamadas, setErroCamadas] = useState<string | null>(null);
  // Fonte de verdade SÍNCRONA pro valor "atual" — nunca o `camadas`
  // capturado no CLOSURE de um `useCallback`. Duas alternâncias na
  // mesma rajada (clique programático rápido, StrictMode, duplo-clique
  // humano) leriam o MESMO valor velho pelo closure e a segunda
  // sobrescreveria a primeira.
  // (`camadasRef`, declarado junto de `camadas` lá em cima.)
  // A revisão da cena que a última escrita conhece. A RPC recusa quem
  // manda revisão velha, e cada ajuste incrementa: sem guardar a que
  // voltou, o SEGUNDO clique seguido seria sempre recusado.
  const revisaoCenaRef = useRef(0);
  /**
   * Escrita de camadas SERIALIZADA. Cada ajuste incrementa a revisão da
   * cena, e a RPC recusa quem manda uma revisão velha — então disparar
   * uma chamada por clique numa rajada faz TODAS menos a primeira serem
   * recusadas, e a cena guarda um estado que não é o que está na tela.
   * `emVoo` deixa passar uma de cada vez; `desejado` é sempre o estado
   * FINAL que a pessoa pediu, e é ele que a próxima escrita leva — não
   * a fila inteira de passos intermediários, que ninguém quer ver.
   */
  const escritaCamadasEmVooRef = useRef(false);
  const camadasDesejadasRef = useRef<EstadoCamadas | null>(null);
  /** Último estado que o SERVIDOR confirmou — o único destino honesto de um rollback. */
  const camadasConfirmadasRef = useRef<EstadoCamadas>(CAMADAS_PADRAO);
  /** Quantas escritas o servidor recusou: diz a quem pegou carona se a dela passou. */
  const recusasDeCamadasRef = useRef(0);

  /** O que o servidor mandou vira o que vale; igual ao que já está, nada muda de identidade. */
  const adotarAtmosfera = useCallback((bruto: unknown) => {
    const lida = atmosferaDeJson(bruto);
    atmosferaConfirmadaRef.current = lida;
    if (JSON.stringify(lida) === JSON.stringify(atmosferaRef.current)) return;
    atmosferaRef.current = lida;
    setAtmosfera(lida);
  }, []);

  useEffect(() => {
    if (!estadoCena) return;
    const lido = camadasDeJson(estadoCena.cena.camadas);
    camadasRef.current = lido;
    camadasConfirmadasRef.current = lido;
    revisaoCenaRef.current = estadoCena.cena.revision;
    setCamadas(lido);
    adotarAtmosfera(estadoCena.cena.camadas);
  }, [estadoCena?.cena.id, estadoCena?.cena.camadas, estadoCena?.cena.revision]);

  // Chegou de outro participante (ou de outra aba minha).
  useEffect(() => {
    if (!estadoCena) return;
    return subscribeToCamadasDaCena({
      campaignId,
      sceneId: estadoCena.cena.id,
      onCamadas: ({ camadas: bruto, revision }) => {
        const lido = camadasDeJson(bruto);
        camadasConfirmadasRef.current = lido;
        revisaoCenaRef.current = revision;
        // Um ajuste MEU ainda em voo é mais novo que este eco — adotar
        // o eco aqui faria o botão que a pessoa acabou de clicar voltar
        // sozinho por um instante.
        const luzAntes = atmosferaConfirmadaRef.current.luz, lida = atmosferaDeJson(bruto);
        atmosferaConfirmadaRef.current = lida;
        if (escritaCamadasEmVooRef.current || camadasDesejadasRef.current) {
          // A luz que um jogador acabou de usar entra no que vou gravar, senão a minha escrita a desfaria.
          atmosferaRef.current = { ...atmosferaRef.current, luz: levarDosJogadores(atmosferaRef.current.luz, luzAntes, lida.luz) };
          return;
        }
        adotarAtmosfera(bruto);
        camadasRef.current = lido;
        setCamadas(lido);
      },
    });
  }, [campaignId, estadoCena?.cena.id]);

  /**
   * A ÚNICA função que escreve camadas.
   *
   * Aplica na hora (a mesa responde ao clique) e grava; se o servidor
   * recusar, volta ao que ele diz que vale — nunca deixa a tela
   * mostrando um ajuste que não aconteceu.
   */
  const aplicarCamadas = useCallback(async (novo: EstadoCamadas) => {
    if (!estadoCena) return;
    const sceneId = estadoCena.cena.id;
    camadasRef.current = novo;
    setCamadas(novo);
    setErroCamadas(null);
    // Sempre registra o desejo. Se já existe uma escrita em voo, é ela
    // que vai levar este valor — nunca duas concorrentes com a mesma
    // revisão, que é o que fazia a segunda em diante ser recusada.
    camadasDesejadasRef.current = novo;
    if (escritaCamadasEmVooRef.current) return;

    escritaCamadasEmVooRef.current = true;
    try {
      while (camadasDesejadasRef.current) {
        const alvo = camadasDesejadasRef.current;
        camadasDesejadasRef.current = null;
        let r;
        try {
          r = await definirCamadasCenaAction({
            campaignId, sceneId,
            camadas: { ...alvo, atmosfera: atmosferaRef.current },
            revisionEsperada: revisaoCenaRef.current,
          });
        } catch {
          r = { ok: false as const, erro: "Falha de rede ao ajustar as camadas." };
        }
        if (r.ok && r.dados) {
          revisaoCenaRef.current = r.dados.revision;
          const confirmado = camadasDeJson(r.dados.camadas);
          camadasConfirmadasRef.current = confirmado;
          // Só adota o confirmado se ninguém pediu outra coisa enquanto
          // esta chamada estava em voo — senão o clique mais novo
          // piscaria de volta pro estado anterior.
          atmosferaConfirmadaRef.current = atmosferaDeJson(r.dados.camadas);
          if (!camadasDesejadasRef.current) { camadasRef.current = confirmado; setCamadas(confirmado); adotarAtmosfera(r.dados.camadas); }
          continue;
        }
        // Recusado: a tela volta pro último estado que o SERVIDOR
        // confirmou, e a rajada inteira é descartada — insistir com os
        // passos seguintes só empilharia recusas.
        recusasDeCamadasRef.current += 1;
        camadasDesejadasRef.current = null;
        camadasRef.current = camadasConfirmadasRef.current;
        setCamadas(camadasConfirmadasRef.current);
        atmosferaRef.current = atmosferaConfirmadaRef.current;
        setAtmosfera(atmosferaConfirmadaRef.current);
        setErroCamadas(r.erro ?? "Não foi possível ajustar as camadas.");
      }
    } finally {
      escritaCamadasEmVooRef.current = false;
    }
  }, [campaignId, estadoCena?.cena.id, adotarAtmosfera]);
  /** Grava clima e fumaça sem tocar nas camadas. `false` quando o servidor recusou. */
  gravarAtmosferaRef.current = async (nova) => {
    const recusas = recusasDeCamadasRef.current;
    atmosferaRef.current = nova;
    setAtmosfera(nova);
    await aplicarCamadas(camadasRef.current);
    // Entrou na carona de uma escrita que já corria: espera ela levar este valor.
    while (escritaCamadasEmVooRef.current) await new Promise((pronto) => window.setTimeout(pronto, 60));
    return recusasDeCamadasRef.current === recusas;
  };

  const alternarVisivelCamada = useCallback((id: keyof EstadoCamadas) => {
    const atual = camadasRef.current;
    void aplicarCamadas({ ...atual, [id]: { ...atual[id], visivel: !atual[id].visivel } });
  }, [aplicarCamadas]);
  const alternarBloqueioCamada = useCallback((id: keyof EstadoCamadas) => {
    const atual = camadasRef.current;
    void aplicarCamadas({ ...atual, [id]: { ...atual[id], bloqueada: !atual[id].bloqueada } });
  }, [aplicarCamadas]);
  const restaurarCamadasPadrao = useCallback(() => { void aplicarCamadas(CAMADAS_PADRAO); }, [aplicarCamadas]);

  // Desenhos e textos compartilham a camada, mas nunca o estado dos sinais de Marcar.
  const anotacoesCena = useAnotacoesDaCena(campaignId, estadoCena?.cena.id ?? null);
  useEffect(() => { setParedeSelecionadaId(null); setAberturaSelecionadaId(null); }, [estadoCena?.cena.id, ferramenta, setParedeSelecionadaId, setAberturaSelecionadaId]);
  const paredeSelecionada = paredesCena.paredes.find((p) => p.id === paredeSelecionadaId) ?? null;
  const aberturaSelecionada = paredesCena.aberturas.find((a) => a.id === aberturaSelecionadaId) ?? null;

  type DadosAbertura = Pick<AberturaParede, "tipo" | "segmento" | "t" | "larguraM" | "estado">;
  const dadosDaAbertura = (a: AberturaParede): DadosAbertura => ({ tipo: a.tipo, segmento: a.segmento, t: a.t, larguraM: a.larguraM, estado: a.estado });

  /** Toda escrita de parede entra no histórico: desfazer tira, refazer põe de volta. */
  const criarParedeComHistorico = useCallback(async (pontos: PontoAxial[], tipo: TipoTraco) => {
    const r = await paredesCena.criar(pontos, tipo);
    if (!r.ok || !usuarioId) return;
    const atual = { id: r.dados.id };
    executarComando({
      rotulo: tipo === "grade" ? "Traçar grade" : "Traçar parede",
      autorId: usuarioId,
      desfazer: async () => {
        const linha = paredesCena.paredesRef.current.find((p) => p.id === atual.id);
        if (linha) await paredesCena.remover(linha.id, linha.revision);
      },
      executar: async () => {
        const novo = await paredesCena.criar(pontos, tipo);
        if (novo.ok) atual.id = novo.dados.id;
      },
    });
  }, [paredesCena.criar, paredesCena.remover, paredesCena.paredesRef, executarComando, usuarioId]);

  /** Tirar a parede leva os vãos dela junto; desfazer devolve os dois. */
  const removerParedeComHistorico = useCallback(async (id: string) => {
    const linha = paredesCena.paredesRef.current.find((p) => p.id === id);
    if (!linha) return;
    const vaos = paredesCena.aberturasRef.current.filter((a) => a.paredeId === id).map(dadosDaAbertura);
    const r = await paredesCena.remover(linha.id, linha.revision);
    if (!r.ok || !usuarioId) return;
    setParedeSelecionadaId(null);
    const dados = { tipo: linha.tipo, pontos: linha.pontos, bloqueia: linha.bloqueiaMovimento };
    const atual = { id: linha.id };
    executarComando({
      rotulo: linha.tipo === "grade" ? "Tirar grade" : "Tirar parede",
      autorId: usuarioId,
      executar: async () => {
        const l = paredesCena.paredesRef.current.find((p) => p.id === atual.id);
        if (l) await paredesCena.remover(l.id, l.revision);
      },
      desfazer: async () => {
        const novo = await paredesCena.criar(dados.pontos, dados.tipo, dados.bloqueia);
        if (!novo.ok) return;
        atual.id = novo.dados.id;
        for (const v of vaos) await paredesCena.criarAbertura({ paredeId: novo.dados.id, ...v });
      },
    });
  }, [paredesCena.criar, paredesCena.remover, paredesCena.criarAbertura, paredesCena.paredesRef, paredesCena.aberturasRef, executarComando, usuarioId, setParedeSelecionadaId]);

  /** Unir: a ponta solta da fresta da vez vai até onde devia encostar. Desfaz devolvendo os pontos. */
  const unirFrestaComHistorico = useCallback(async () => {
    const f = frestas[frestaDaVez];
    const linha = f && paredesCena.paredesRef.current.find((p) => p.id === f.paredeId);
    if (!f || !linha) return;
    const antes = linha.pontos;
    const depois = unirFresta(linha, f);
    const r = await paredesCena.atualizar(linha.id, linha.revision, { pontos: depois });
    if (!r.ok || !usuarioId) return;
    const aplicar = async (pontos: PontoAxial[]) => {
      const l = paredesCena.paredesRef.current.find((p) => p.id === linha.id);
      if (l) await paredesCena.atualizar(l.id, l.revision, { pontos });
    };
    executarComando({
      rotulo: "Unir fresta",
      autorId: usuarioId,
      executar: () => aplicar(depois),
      desfazer: () => aplicar(antes),
    });
  }, [frestas, frestaDaVez, paredesCena.atualizar, paredesCena.paredesRef, executarComando, usuarioId]);

  /** Quina ou corpo arrastado no mapa. Desfazer devolve os pontos de antes. */
  const editarPontosParedeComHistorico = useCallback(async (id: string, pontos: PontoAxial[]) => {
    const linha = paredesCena.paredesRef.current.find((p) => p.id === id);
    if (!linha) return;
    const antes = linha.pontos;
    const r = await paredesCena.atualizar(linha.id, linha.revision, { pontos });
    if (!r.ok || !usuarioId) return;
    const aplicar = async (pts: PontoAxial[]) => {
      const l = paredesCena.paredesRef.current.find((p) => p.id === id);
      if (l) await paredesCena.atualizar(l.id, l.revision, { pontos: pts });
    };
    executarComando({
      rotulo: linha.tipo === "grade" ? "Ajustar grade" : "Ajustar parede",
      autorId: usuarioId,
      executar: () => aplicar(pontos),
      desfazer: () => aplicar(antes),
    });
  }, [paredesCena.atualizar, paredesCena.paredesRef, executarComando, usuarioId]);

  const bloqueioParedeComHistorico = useCallback(async (id: string, bloqueia: boolean) => {
    const linha = paredesCena.paredesRef.current.find((p) => p.id === id);
    if (!linha) return;
    const r = await paredesCena.atualizar(linha.id, linha.revision, { bloqueiaMovimento: bloqueia });
    if (!r.ok || !usuarioId) return;
    const aplicar = async (v: boolean) => {
      const l = paredesCena.paredesRef.current.find((p) => p.id === id);
      if (l) await paredesCena.atualizar(l.id, l.revision, { bloqueiaMovimento: v });
    };
    executarComando({
      rotulo: bloqueia ? "Parede bloqueia passagem" : "Parede deixa passar",
      autorId: usuarioId,
      executar: () => aplicar(bloqueia),
      desfazer: () => aplicar(!bloqueia),
    });
  }, [paredesCena.atualizar, paredesCena.paredesRef, executarComando, usuarioId]);

  // ── Vãos (porta, janela): mesmo histórico ─────────────────────────────
  const criarAberturaComHistorico = useCallback(async (paredeId: string, dados: DadosAbertura) => {
    const r = await paredesCena.criarAbertura({ paredeId, ...dados });
    if (!r.ok) return;
    setAberturaSelecionadaId(r.dados.id);
    if (!usuarioId) return;
    const atual = { id: r.dados.id };
    executarComando({
      rotulo: dados.tipo === "porta" ? "Abrir porta na parede" : "Abrir janela na parede",
      autorId: usuarioId,
      desfazer: async () => {
        const a = paredesCena.aberturasRef.current.find((x) => x.id === atual.id);
        if (a) await paredesCena.removerAbertura(a.id, a.revision);
      },
      executar: async () => {
        const novo = await paredesCena.criarAbertura({ paredeId, ...dados });
        if (novo.ok) atual.id = novo.dados.id;
      },
    });
  }, [paredesCena.criarAbertura, paredesCena.removerAbertura, paredesCena.aberturasRef, executarComando, usuarioId, setAberturaSelecionadaId]);

  const removerAberturaComHistorico = useCallback(async (id: string) => {
    const a = paredesCena.aberturasRef.current.find((x) => x.id === id);
    if (!a) return;
    const r = await paredesCena.removerAbertura(a.id, a.revision);
    if (!r.ok || !usuarioId) return;
    setAberturaSelecionadaId(null);
    const dados = dadosDaAbertura(a);
    const atual = { id: a.id };
    executarComando({
      rotulo: a.tipo === "porta" ? "Tirar porta" : "Tirar janela",
      autorId: usuarioId,
      executar: async () => {
        const x = paredesCena.aberturasRef.current.find((y) => y.id === atual.id);
        if (x) await paredesCena.removerAbertura(x.id, x.revision);
      },
      desfazer: async () => {
        const novo = await paredesCena.criarAbertura({ paredeId: a.paredeId, ...dados });
        if (novo.ok) atual.id = novo.dados.id;
      },
    });
  }, [paredesCena.criarAbertura, paredesCena.removerAbertura, paredesCena.aberturasRef, executarComando, usuarioId, setAberturaSelecionadaId]);

  const editarAberturaComHistorico = useCallback(async (id: string, patch: { t?: number; larguraM?: number; estado?: EstadoPorta }) => {
    const a = paredesCena.aberturasRef.current.find((x) => x.id === id);
    if (!a) return;
    const antes = { ...(patch.t !== undefined ? { t: a.t } : {}), ...(patch.larguraM !== undefined ? { larguraM: a.larguraM } : {}), ...(patch.estado !== undefined && a.estado ? { estado: a.estado } : {}) };
    const r = await paredesCena.atualizarAbertura(a.id, a.revision, patch);
    if (!r.ok || !usuarioId) return;
    const aplicar = async (valor: typeof patch) => {
      const x = paredesCena.aberturasRef.current.find((y) => y.id === id);
      if (x) await paredesCena.atualizarAbertura(x.id, x.revision, valor);
    };
    executarComando({
      rotulo: patch.estado ? "Estado da porta" : "Ajustar vão",
      autorId: usuarioId,
      executar: () => aplicar(patch),
      desfazer: () => aplicar(antes),
    });
  }, [paredesCena.atualizarAbertura, paredesCena.aberturasRef, executarComando, usuarioId]);

  /** Largura pelo passo da fita: cabe no trecho e o centro recua para dentro. */
  const larguraDaAberturaSelecionada = useCallback((m: number) => {
    const a = aberturaSelecionada;
    const w = a && paredesCena.paredesRef.current.find((p) => p.id === a.paredeId);
    if (!a || !w) return;
    const l = comprimentoTrecho(w, a.segmento);
    const larguraM = Math.min(m, l);
    const meia = larguraM / 2 / l;
    void editarAberturaComHistorico(a.id, { larguraM, t: Math.max(meia, Math.min(1 - meia, a.t)) });
  }, [aberturaSelecionada, paredesCena.paredesRef, editarAberturaComHistorico]);

  // Seleção de Estrutura: Esc solta (antes de fechar o Montar); Delete tira.
  useEffect(() => {
    if (!paredeSelecionadaId && !aberturaSelecionadaId) return;
    const ouvir = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]') || elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (e.key === "Escape") { setParedeSelecionadaId(null); setAberturaSelecionadaId(null); }
      else if (e.key === "Delete" || e.key === "Backspace") {
        if (aberturaSelecionadaId) void removerAberturaComHistorico(aberturaSelecionadaId);
        else if (paredeSelecionadaId) void removerParedeComHistorico(paredeSelecionadaId);
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", ouvir, true);
    return () => window.removeEventListener("keydown", ouvir, true);
  }, [paredeSelecionadaId, aberturaSelecionadaId, removerParedeComHistorico, removerAberturaComHistorico, setParedeSelecionadaId, setAberturaSelecionadaId]);
  const marcadores = useMarcadoresDaCampanha(campaignId);
  const [anotacaoSelecionadaId, setAnotacaoSelecionadaId] = useState<string | null>(null);
  const [pontoTextoPendente, setPontoTextoPendente] = useState<PontoAxial | null>(null);
  const [textoRascunho, setTextoRascunho] = useState("");
  const [corAnotacao, setCorAnotacao] = useState<CorAnotacao>("ciano");
  const [anotacaoPrivada, setAnotacaoPrivada] = useState(false);
  const [seletorCorAberto, setSeletorCorAberto] = useState(false);
  const [corRascunho, setCorRascunho] = useState<string>(CORES_ANOTACAO.ciano);
  const [espessuraAnotacao, setEspessuraAnotacao] = useState(2);
  const [tamanhoTexto, setTamanhoTexto] = useState(16);
  const textoAnotacaoRef = useRef<HTMLTextAreaElement | null>(null);
  const anotacaoSelecionada = anotacoesCena.anotacoes.find((a) => a.id === anotacaoSelecionadaId
    && ((ferramenta === "desenhar" && a.tipo === "desenho") || (ferramenta === "texto" && a.tipo === "texto"))) ?? null;
  useEffect(() => { setAnotacaoSelecionadaId(null); setPontoTextoPendente(null); }, [estadoCena?.cena.id]);
  useEffect(() => { setAnotacaoSelecionadaId(null); setPontoTextoPendente(null); setSeletorCorAberto(false); }, [ferramenta]);

  const criarAnotacaoComHistorico = useCallback(async (dados: { tipo: "desenho" | "texto"; pontos: PontoAxial[]; texto: string | null; cor: CorAnotacao; espessura: number; tamanho: number; privada: boolean }) => {
    const r = await anotacoesCena.criar(dados);
    if (!r.ok || !usuarioId) return r;
    const atual = { id: r.dados.id, revision: r.dados.revision };
    executarComando({
      rotulo: dados.tipo === "desenho" ? "Desenhar" : "Inserir texto",
      autorId: usuarioId,
      desfazer: async () => {
        const linha = anotacoesCena.anotacoesRef.current.find((a) => a.id === atual.id);
        if (!linha || JSON.stringify(linha.pontos) !== JSON.stringify(dados.pontos)
          || linha.texto !== dados.texto || linha.cor !== dados.cor
          || linha.espessura !== dados.espessura || linha.tamanho !== dados.tamanho || linha.privada !== dados.privada) {
          setErroAcao("A anotação mudou desde a criação. Selecione-a antes de remover."); return;
        }
        await anotacoesCena.remover(atual.id, linha.revision);
      },
      executar: async () => {
        const novo = await anotacoesCena.criar(dados);
        if (novo.ok) { atual.id = novo.dados.id; atual.revision = novo.dados.revision; }
      },
    });
    setPontoTextoPendente(null);
    setTextoRascunho("");
  }, [anotacoesCena.criar, anotacoesCena.remover, anotacoesCena.anotacoesRef, executarComando, usuarioId]);

  const atualizarAnotacaoComHistorico = useCallback(async (original: AnotacaoCena, patch: { pontos?: PontoAxial[]; texto?: string; cor?: CorAnotacao; espessura?: number; tamanho?: number; privada?: boolean }) => {
    const r = await anotacoesCena.atualizar(original.id, original.revision, patch);
    if (!r.ok || !usuarioId) return r;
    const inverso: typeof patch = {};
    if (patch.pontos !== undefined) inverso.pontos = original.pontos;
    if (patch.texto !== undefined) inverso.texto = original.texto ?? "";
    if (patch.cor !== undefined) inverso.cor = original.cor;
    if (patch.espessura !== undefined) inverso.espessura = original.espessura;
    if (patch.tamanho !== undefined) inverso.tamanho = original.tamanho;
    if (patch.privada !== undefined) inverso.privada = original.privada;
    const aplicarSeAtual = async (esperado: typeof patch, mudanca: typeof patch) => {
      const atual = anotacoesCena.anotacoesRef.current.find((a) => a.id === original.id);
      if (!atual || Object.entries(esperado).some(([chave, valor]) => JSON.stringify(atual[chave as keyof AnotacaoCena]) !== JSON.stringify(valor))) {
        setErroAcao("A anotação mudou desde esta ação. Selecione-a novamente antes de desfazer.");
        return;
      }
      await anotacoesCena.atualizar(original.id, atual.revision, mudanca);
    };
    executarComando({
      rotulo: original.tipo === "texto" ? "Editar texto" : "Editar desenho", autorId: usuarioId,
      desfazer: async () => aplicarSeAtual(patch, inverso),
      executar: async () => aplicarSeAtual(inverso, patch),
    });
    return r;
  }, [anotacoesCena.atualizar, anotacoesCena.anotacoesRef, executarComando, usuarioId]);

  const removerAnotacaoComHistorico = useCallback(async (original: AnotacaoCena) => {
    const r = await anotacoesCena.remover(original.id, original.revision);
    if (!r.ok || !usuarioId) return;
    const atual = { id: original.id, revision: original.revision };
    const dados = { tipo: original.tipo, pontos: original.pontos, texto: original.texto, cor: original.cor, espessura: original.espessura, tamanho: original.tamanho, privada: original.privada };
    executarComando({
      rotulo: "Remover anotação", autorId: usuarioId,
      executar: async () => { await anotacoesCena.remover(atual.id, atual.revision); },
      desfazer: async () => { const novo = await anotacoesCena.criar(dados); if (novo.ok) { atual.id = novo.dados.id; atual.revision = novo.dados.revision; } },
    });
    setAnotacaoSelecionadaId(null);
  }, [anotacoesCena.criar, anotacoesCena.remover, executarComando, usuarioId]);

  const criarTraco = useCallback((pontos: PontoAxial[]) => {
    if (camadas.anotacoes.bloqueada || !camadas.anotacoes.visivel) return;
    const simplificado = limitarTraco(pontos);
    if (simplificado.length < 2) return;
    void criarAnotacaoComHistorico({ tipo: "desenho", pontos: simplificado, texto: null, cor: corAnotacao, espessura: espessuraAnotacao, tamanho: 16, privada: anotacaoPrivada });
  }, [camadas.anotacoes, corAnotacao, espessuraAnotacao, anotacaoPrivada, criarAnotacaoComHistorico]);
  const inserirTexto = useCallback((ponto: PontoAxial) => {
    if (camadas.anotacoes.bloqueada || !camadas.anotacoes.visivel) return;
    setAnotacaoSelecionadaId(null);
    setPontoTextoPendente(ponto);
    setTextoRascunho("");
    requestAnimationFrame(() => textoAnotacaoRef.current?.focus());
  }, [camadas.anotacoes]);
  const salvarTexto = useCallback(() => {
    const texto = textoRascunho.trim();
    if (!texto) return;
    if (pontoTextoPendente) {
      setPontoTextoPendente(null);
      setTextoRascunho("");
      void criarAnotacaoComHistorico({ tipo: "texto", pontos: [pontoTextoPendente], texto, cor: corAnotacao, espessura: 2, tamanho: tamanhoTexto, privada: anotacaoPrivada });
    }
  }, [textoRascunho, pontoTextoPendente, corAnotacao, tamanhoTexto, anotacaoPrivada, criarAnotacaoComHistorico]);
  const moverAnotacao = useCallback((id: string, pontos: PontoAxial[]) => {
    const a = anotacoesCena.anotacoesRef.current.find((item) => item.id === id);
    if (a && (ehNarrador || a.autorId === usuarioId)) void atualizarAnotacaoComHistorico(a, { pontos });
  }, [anotacoesCena.anotacoesRef, ehNarrador, usuarioId, atualizarAnotacaoComHistorico]);
  const podeEditarAnotacao = useCallback((a: AnotacaoCena) => ehNarrador || a.autorId === usuarioId, [ehNarrador, usuarioId]);
  useEffect(() => {
    if (!anotacaoSelecionada || (ferramenta !== "desenhar" && ferramenta !== "texto")) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      if ((e.key !== "Delete" && e.key !== "Backspace") || elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      if (camadas.anotacoes.bloqueada || (!ehNarrador && anotacaoSelecionada.autorId !== usuarioId)) return;
      e.preventDefault(); void removerAnotacaoComHistorico(anotacaoSelecionada);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [anotacaoSelecionada, ferramenta, camadas.anotacoes.bloqueada, ehNarrador, usuarioId, removerAnotacaoComHistorico]);

  // ── CONFIGURAÇÕES DA CENA ────────────────────────────────────────
  // A janela própria saiu junto com o botão do trilho: os parâmetros de
  // QUALQUER cena — inclusive a aberta — se editam pelo cartão dela no
  // catálogo, que já fazia tudo o que ela fazia e mais (cor, opacidade
  // e tamanho de célula). A escrita continua em `set_vtt_scene_config`
  // (migration 0097): narrador-only e revisão conferida no servidor.
  const [painelCenasAberto, setPainelCenasAberto] = useState(false);
  /**
   * Abrir/fechar o catálogo de cenas — DOIS gatilhos, um caminho só: o
   * botão da barra de ferramentas e o chip "Cena ativa" no rodapé do
   * palco. Duplicar a sequência (fechar as outras janelas, voltar pra
   * Interagir) em dois lugares é como elas divergem.
   */
  const alternarCatalogoCenas = useCallback(() => {
    // A ORDEM É A REGRA, e ela não é arbitrária: `trocarFerramenta`
    // termina com `setPainelCenasAberto(false)` (uma janela por vez), e
    // quem fala por último ganha. Abrir o catálogo TEM que ser a última
    // linha.
    //
    // Foi exatamente isso que eu quebrei ao extrair esta função: pus o
    // `trocarFerramenta` DENTRO do updater de `setPainelCenasAberto`,
    // então o `false` dele era enfileirado DEPOIS do `true` que o
    // updater devolvia — e o catálogo nunca abria, nem pelo chip nem
    // pelo botão da barra. Nada de efeito colateral dentro de updater,
    // que é o que esta base de código repete em todo lugar.
    const abrir = !painelCenasAberto;
    if (abrir) trocarFerramenta("interagir");
    setPainelCamadasAberto(false);
    setPainelCenasAberto(abrir);
  }, [painelCenasAberto, trocarFerramenta]);

  /**
   * Camadas, pelo botão OU pelo atalho C — uma porta só, pra que as
   * duas façam exatamente a mesma coisa.
   *
   * Ordem importa: `trocarFerramenta` também fecha as janelas de botão,
   * então ele vem ANTES — senão o `false` dele chegaria depois e a
   * janela nunca abriria. E nada de efeito colateral dentro do updater
   * de `setState`: o de `setPainelCenasAberto` foi o que quebrou antes
   * (ver o critério 19 de `test-vtt-controlador.ts`).
   */
  const alternarCamadas = useCallback(() => {
    const abrir = !painelCamadasAberto;
    if (abrir) trocarFerramenta("interagir");
    setPainelCenasAberto(false);
    setPainelCamadasAberto(abrir);
  }, [painelCamadasAberto, trocarFerramenta]);
  /** Tamanho em EDIÇÃO — só pra contar o que ficaria fora da grade. */
  const [tamanhoEmEdicao, setTamanhoEmEdicao] = useState<{ largura: number; altura: number } | null>(null);

  /**
   * Quantas peças ficariam fora da grade com o tamanho em edição.
   *
   * Encolher NÃO apaga nada — o aviso existe pra pessoa saber o que vai
   * sumir de vista antes de salvar, não pra impedir. Conta tokens e
   * células de objeto, que são o que ocupa posição no mapa.
   */
  const pecasForaDaGrade = useMemo(() => {
    if (!estadoCena || !tamanhoEmEdicao) return 0;
    const { largura, altura } = tamanhoEmEdicao;
    const dentro = (q: number, r: number) => {
      if (r < 0 || r >= altura) return false;
      const qMin = -Math.floor(r / 2);
      return q >= qMin && q < qMin + largura;
    };
    const tokensFora = estadoCena.tokens.filter((t) => !dentro(t.q, t.r)).length;
    const objetosFora = estadoCena.objetos.filter((o) => o.celulas.some((cel) => !dentro(cel.q, cel.r))).length;
    return tokensFora + objetosFora;
  }, [estadoCena, tamanhoEmEdicao]);

  /* A ESCRITA da config saiu daqui junto com a janela: quem salva
     nome, local, resumo, tamanho, cor, opacidade e célula é o catálogo
     (`salvarParametros`, em `_cenas/GerenciadorCenas.tsx`), pela mesma
     RPC `set_vtt_scene_config` e com a mesma revisão otimista. O que
     restou deste lado é só a PRÉVIA: o tamanho em edição chega pelo
     `onMudarTamanho` do catálogo e alimenta a contagem acima. */

  // ── Ping — efêmero: nunca persistido, nunca entra em undo/redo, nunca
  // cria marca. `autorId` de cada evento vem do SERVIDOR (`vtt_ping` RPC
  // → `realtime.send`, nunca do payload que um client poderia forjar).
  // Uma entrada por autor (um novo ping substitui o anterior do mesmo
  // usuário); some sozinho depois de ~2s via `setTimeout` local — nunca
  // fica esperando outro evento pra desaparecer.
  const PING_EXIBICAO_MS = 2000;
  const [pingsAtivos, setPingsAtivos] = useState<Map<string, { id: string; q: number; r: number; autorId: string; narrador: boolean }>>(new Map());
  const pingsTimeoutRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  /**
   * Recentraliza o PAN local no hex dado, zoom intacto — mesma fórmula
   * de `focarToken`/`localizarArea`. Usada por "Ping de foco" nos DOIS
   * lados do gesto: quem RECEBE (eco do Realtime, `onPing` abaixo) e
   * quem ENVIA — este último de forma OTIMISTA, direto no clique,
   * porque esperar o ping voltar pelo servidor pra mover a PRÓPRIA
   * câmera de quem acabou de pedir isso tornava o gesto perceptível
   * como "não fez nada" (o round-trip do Realtime é da ordem de
   * segundo(s), e a pessoa que clicou já está olhando pro lugar certo
   * — não faz sentido ela esperar).
   */
  const centralizarCameraEmHex = useCallback((h: Hex) => {
    centralizarCameraEmPonto(hexParaPixel(h, TAM));
  }, [centralizarCameraEmPonto]);

  /**
   * Trocar de cena recentra a câmera no meio da grade nova.
   *
   * Sem isto, o pan da cena anterior é herdado: uma cena 60×40 seguida
   * de uma 20×16 abre com a câmera apontada para fora do mapa, e a
   * pessoa chega num vazio preto sem entender que a cena carregou. Vale
   * para o narrador trocando pelo catálogo (fase 2) e para o jogador
   * sendo levado pelo palco (fase 3) — o mesmo problema nos dois.
   *
   * O pan vive em unidades do VIEWBOX (ver `panParaCentralizar`), não
   * em pixels de tela — a conta antiga usava a largura do palco e
   * abria a mesa deslocada, com o canto superior esquerdo em destaque.
   */
  const cenaIdCamera = estadoCena?.cena.id;
  const larguraCamera = estadoCena?.cena.largura;
  const alturaCamera = estadoCena?.cena.altura;
  useLayoutEffect(() => {
    if (carregandoCena || !cenaIdCamera || !larguraCamera || !alturaCamera) return;
    // O palco já está montado, mas ainda não foi pintado. Aplica de uma
    // vez zoom e pan final, sem mostrar o centro provisório da grade.
    const centro = centroDaGrade(larguraCamera, alturaCamera, TAM);
    const novoPan = panParaCentralizar(centro, ZOOM_ENTRADA, larguraCamera, alturaCamera, TAM);
    const svg = document.querySelector<SVGSVGElement>(".rv-palco svg.rv-mapa");
    const deslocamento = svg ? deslocamentoCentroVisivel(svg) : null;
    if (deslocamento !== null) novoPan.x += deslocamento;
    deslocamentoCentroVisivelRef.current = deslocamento;
    marcarZoomPan(ZOOM_ENTRADA, novoPan);
    setZoom(ZOOM_ENTRADA);
    setPan(novoPan);
    // Só ao montar a cena — não a cada ajuste de tamanho pela janela
    // de Configurações, que puxaria a câmera no meio da digitação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cenaIdCamera, carregandoCena, marcarZoomPan]);

  /**
   * Centraliza a câmera num token, a pedido do painel.
   *
   * É a ÚNICA coisa que o painel pode fazer com a cena, e só a partir
   * de um controle explicitamente rotulado ("Centralizar a câmera no
   * alvo", no card do ataque). Não seleciona, não move, não abre nada:
   * só o pan, pela MESMA fórmula de `centralizarCameraEmHex` que o
   * "Ping de foco" já usa — nenhuma segunda conta de câmera.
   */
  const focarTokenPeloPainel = useCallback((tokenId: string) => {
    const token = tokenPorId.get(tokenId);
    if (!token) return;
    centralizarCameraEmHex(token.pos);
  }, [tokenPorId, centralizarCameraEmHex]);

  /** Token de um personagem na cena aberta — o "Localizar" da janela Participantes. */
  const tokenDoPersonagem = useCallback(
    (characterId: string) => tokensApresentacao.find((t) => t.characterId === characterId)?.id ?? null,
    [tokensApresentacao],
  );


  useEffect(() => {
    const sceneId = estadoCena?.cena.id;
    if (!sceneId) return;
    const unsubscribe = subscribeToVttPing({
      campaignId, sceneId,
      onPing: (e) => {
        setPingsAtivos((m) => { const novo = new Map(m); novo.set(e.autorId, { id: e.id, q: e.q, r: e.r, autorId: e.autorId, narrador: e.narrador }); return novo; });
        const timers = pingsTimeoutRef.current;
        const anterior = timers.get(e.autorId);
        if (anterior) clearTimeout(anterior);
        timers.set(e.autorId, setTimeout(() => {
          setPingsAtivos((m) => { if (!m.has(e.autorId)) return m; const novo = new Map(m); novo.delete(e.autorId); return novo; });
          timers.delete(e.autorId);
        }, PING_EXIBICAO_MS));

        // "Ping de foco" — recentraliza a câmera de QUEM RECEBE. Pro
        // AUTOR isto é redundante (ele já recentralizou de forma
        // otimista em `onPingCelula`, abaixo) mas inofensivo — o eco
        // chega com o MESMO hex, então reaplicar é um no-op visual.
        if (e.foco) centralizarCameraEmHex({ q: e.q, r: e.r });
      },
    });
    return () => {
      unsubscribe();
      for (const t of pingsTimeoutRef.current.values()) clearTimeout(t);
      pingsTimeoutRef.current.clear();
    };
  }, [campaignId, estadoCena?.cena.id, centralizarCameraEmHex]);

  // Na vista de jogador, ping fora do que se vê agora fica por cima do
  // escuro; o do narrador vira ruído — ondas sem o ponto.
  const pingsExibidos = useMemo(() => [...pingsAtivos.values()].map((p) => {
    const escuro = !!pingsNoEscuro && !pingsNoEscuro.has(hexKey(celulaDe(p)));
    return {
      id: p.id, q: p.q, r: p.r, cor: p.autorId === usuarioId ? "#00d4ff" : "#f5a200", proprio: p.autorId === usuarioId,
      escuro, ruido: escuro && p.narrador,
    };
  }), [pingsAtivos, usuarioId, pingsNoEscuro]);

  const onPingCelula = useCallback((h: Hex, foco = false) => {
    if (!estadoCena) return;
    // Otimista: quem PEDIU o foco não espera o servidor pra ver a
    // própria câmera se mover — só as OUTRAS sessões dependem do
    // Realtime (`onPing`, acima).
    if (foco) centralizarCameraEmHex(h);
    enviarPingAction({ campaignId, sceneId: estadoCena.cena.id, q: h.q, r: h.r, foco }).then((r) => {
      if (!r.ok) setErroAcao(r.erro ?? "Ping recusado pelo servidor.");
    }).catch(() => setErroAcao("Falha de rede: o ping não chegou à mesa."));
  }, [campaignId, estadoCena, centralizarCameraEmHex]);

  // ── Menu contextual — abre no clique direito (`MapaHex` já decide
  // pan-vs-menu pelo limiar de arrasto e devolve o hex + id do token,
  // se houver, sob o cursor). Monta os itens conforme quem clicou:
  // narrador vê tudo; jogador com controle vê só o que pode fazer;
  // ninguém vê opção que não pode executar (a autorização de verdade é
  // sempre do servidor — isto é só não OFERECER o que vai ser recusado).
  const fecharMenuContextual = useCallback(() => setMenuContextual(null), []);
  /** No combate o botão direito abre as ações; `false` = o menu de sempre. */
  const abrirMenuDoCombateRef = useRef<(info: NonNullable<typeof menuContextual>) => boolean>(() => false);
  const onAbrirMenuContextual = useCallback((info: { clientX: number; clientY: number; tokenId: string | null; objetoId?: string; hex: Hex }) => {
    // Nunca durante o posicionamento de um token novo — evita abrir
    // "Adicionar token" recursivamente ou editar outro token no meio
    // da escolha de posição (fora do escopo de "não deve iniciar
    // acidentalmente" da seção 17, mesmo espírito).
    if (fluxoToken && fluxoToken.fase !== "configurando" && fluxoToken.fase !== "escolhendo") return;
    // Aquece o Console assim que o menu ABRE, não quando o item é
    // clicado: é o que faz a ficha abrir instantânea, e é o mesmo que
    // `AbrirFicha` faz no hover dos outros quatro pontos de entrada.
    const t = info.tokenId ? tokenPorId.get(info.tokenId) : null;
    if (t?.characterId && t.podeControlar) { consoleDaMesa?.aquecer(); relerLanternas(); }
    if (abrirMenuDoCombateRef.current(info)) return;
    if (t && !temCartao(t, ehNarrador)) return;
    setMenuContextual(info);
  }, [fluxoToken, ehNarrador, tokenPorId, consoleDaMesa, relerLanternas]);

  function abrirFichaDoPersonagem(characterId: string) {
    if (consoleDaMesa) { consoleDaMesa.abrir(characterId); return; }
    // Fora da casca da campanha não há Console por cima — sobra o link
    // direto, que é o que `AbrirFicha` também faz nesse caso.
    window.location.href = `/ficha?campaignId=${campaignId}&characterId=${characterId}`;
  }

  /** O jogador muda uma luz que é dele: aparece na hora, e volta se o servidor recusar. Devolve o erro. */
  async function mudarMinhaLuz(mudar: (l: LuzDaCena) => LuzDaCena, gravar: () => ReturnType<typeof usarLanternaAction>): Promise<string | null> {
    const sceneId = estadoCena?.cena.id, a = atmosferaRef.current, nova = { ...a, luz: mudar(a.luz) };
    atmosferaRef.current = nova;
    setAtmosfera(nova);
    const r = await gravar().catch(() => ({ ok: false as const, erro: "Falha de rede: a luz não mudou." }));
    if (estadoCenaRef.current?.cena.id !== sceneId) return null;
    if (r.ok) {
      if (r.dados.revision < revisaoCenaRef.current) return null;
      revisaoCenaRef.current = r.dados.revision;
      adotarAtmosfera(r.dados.camadas);
      return null;
    }
    atmosferaRef.current = atmosferaConfirmadaRef.current;
    setAtmosfera(atmosferaConfirmadaRef.current);
    return r.erro;
  }
  async function usarMinhaLanterna(tokenId: string, qual: Lanterna, ligada: boolean) {
    const erro = await mudarMinhaLuz((l) => { const fora = l[qual].filter((id) => id !== tokenId); return { ...l, [qual]: ligada ? [...fora, tokenId] : fora }; },
      () => usarLanternaAction({ campaignId, tokenId, qual, ligada }));
    if (erro) setErroAcao(erro);
  }

  /** Põe ou tira da lista, com volta no desfazer. */
  const alternarNaAtmosfera = useCallback((campo: "opacos" | "veFumaca", ids: readonly string[], ligar: boolean, rotulo: string) => {
    const aplicar = async (por: boolean) => {
      const a = atmosferaRef.current, existem = new Set((campo === "opacos" ? estadoCenaRef.current?.objetos : estadoCenaRef.current?.tokens)?.map((x) => x.id));
      const fora = a[campo].filter((id) => !ids.includes(id) && existem.has(id));
      if (!await gravarAtmosferaRef.current({ ...a, [campo]: por ? [...fora, ...ids] : fora })) setErroAcao("Não foi possível salvar.");
    };
    void aplicar(ligar);
    executarComando({ rotulo, autorId: usuarioId ?? "", executar: () => aplicar(ligar), desfazer: () => aplicar(!ligar) });
  }, [executarComando, usuarioId]);

  function itensMenuContextual(): ItemMenuContextual[] {
    if (!menuContextual) return [];
    const { tokenId, objetoId, hex } = menuContextual;
    if (objetoId) {
      const obj = estadoCena?.objetos.find((o) => o.id === objetoId);
      if (!obj) return [];
      const itens: ItemMenuContextual[] = [];
      if (obj.preset === "porta" || obj.preset === "janela") {
        const aberta = !obj.bloqueiaMovimento;
        itens.push({ id: "abertura", rotulo: aberta ? "Fechar" : "Abrir", icone: <DoorOpen size={14} />,
          desabilitado: !!obj.trancada && !aberta, onSelecionar: () => void interagirAbertura(obj.id, aberta ? "fechar" : "abrir") });
        if (ehNarrador) {
          itens.push({ id: "fechadura", rotulo: obj.trancada ? "Destrancar abertura" : "Trancar abertura",
            icone: obj.trancada ? <Unlock size={14} /> : <Lock size={14} />,
            onSelecionar: () => void interagirAbertura(obj.id, obj.trancada ? "destrancar" : "trancar") });
        }
      }
      if (ehNarrador) {
        itens.push(
          { id: "editar-objeto", rotulo: "Editar objeto", icone: <Pencil size={14} />, desabilitado: salvandoEdicaoObjeto,
            onSelecionar: () => {
              // Só a janela: nenhuma peça na mão, e fechar volta para Interagir.
              armarPeca({ tipo: "selecionar" });
              selecionarObjetoNoMapa(obj.id);
              iniciarEdicaoObjetoSelecionado(obj.id);
              objetoAbertoPeloMenu.current = true;
            } },
          { id: "opaco-objeto", rotulo: "Bloqueia a visão", icone: <EyeOff size={14} />, marcado: atmosfera.opacos.includes(obj.id),
            onSelecionar: () => { const ligar = !atmosferaRef.current.opacos.includes(obj.id); alternarNaAtmosfera("opacos", [obj.id], ligar, `${ligar ? "bloquear" : "liberar"} a visão · ${obj.nome}`); } },
          { id: "travar-objeto", rotulo: obj.travado ? "Destravar objeto" : "Travar objeto", icone: obj.travado ? <Unlock size={14} /> : <Lock size={14} />,
            desabilitado: salvandoEdicaoObjeto, onSelecionar: () => alternarTravamentoObjetoSelecionado(obj.id) },
          { id: "remover-objeto", rotulo: "Remover", icone: <Trash2 size={14} />, perigoso: true, separadorAntes: true,
            desabilitado: obj.travado || excluindoObjeto, dica: obj.travado ? "Objeto travado." : undefined,
            onSelecionar: () => void excluirObjeto(obj.id) },
        );
      }
      if (itens.length) return itens;
    }
    if (!tokenId) {
      // Menu do MAPA VAZIO — estilo Roll20: pings, atalho pra Marcar,
      // Colar (placeholder pra uma ferramenta futura de recortar/
      // colar — ainda não existe nada pra colar, por isso nasce
      // desabilitado) e undo/redo, que já existiam na barra mas
      // ganham o mesmo atalho aqui por serem o par mais comum de ação
      // "acabei de errar" bem onde o clique aconteceu. "Adicionar
      // token" (narrador) continua no topo — é o item mais antigo
      // deste menu, mantido na mesma posição.
      const itens: ItemMenuContextual[] = [];
      if (ehNarrador) {
        itens.push({ id: "adicionar", rotulo: "Adicionar token", icone: <UserPlus size={14} />, onSelecionar: () => abrirCriarToken() });
      }
      itens.push(
        { id: "ping", rotulo: "Ping", icone: <Radio size={14} />, separadorAntes: ehNarrador, onSelecionar: () => onPingCelula(hex) },
        {
          id: "ping-foco", rotulo: "Ping de foco", icone: <Focus size={14} />,
          onSelecionar: () => onPingCelula(hex, true),
        },
        ...(jogadorMarca ? [{ id: "marcar", rotulo: "Marcar", icone: <MapPin size={14} />, separadorAntes: true, onSelecionar: () => marcarCelula(hex) }] : []),
        ...(ehNarrador ? [{
          id: "colar", rotulo: "Colar", icone: <ClipboardPaste size={14} />, atalho: teclasDe("V"), desabilitado: !copiados.current, dica: copiados.current ? undefined : "Nenhum token copiado.",
          onSelecionar: () => colarEm(paraHex(menuContextual.clientX, menuContextual.clientY) ?? hex),
        }] : []),
        { id: "desfazer", rotulo: "Desfazer", icone: <Undo2 size={14} />, separadorAntes: true, desabilitado: historico.desfazer.length === 0, onSelecionar: () => desfazer() },
        { id: "refazer", rotulo: "Refazer", icone: <Redo2 size={14} />, desabilitado: historico.refazer.length === 0, onSelecionar: () => refazer() },
      );
      return itens;
    }
    const t = tokenPorId.get(tokenId);
    if (!t) return [];

    /* SELEÇÃO MÚLTIPLA (TOK-04). Clicar com o direito sobre um token
       que faz parte de uma seleção opera o CONJUNTO — clicar num item
       selecionado e ver o menu de um só era o engano mais provável.

       As ações são as mesmas de um token, aplicadas a cada um: um menu
       de lote que inventasse semântica própria (girar a formação,
       bloquear "de outro jeito") faria o mesmo verbo significar duas
       coisas conforme quantos tokens estivessem marcados.

       Em particular VIRAR gira cada token no próprio eixo, não a
       formação: virar é só o olhar e nunca move célula (0135); girar a
       formação MOVERIA tokens de célula, o que é operação de movimento,
       com colisão e autorização próprias.

       Não é atômico no servidor — são N chamadas. Por isso o erro é
       relatado por token, e não como um "falhou" genérico que deixaria
       o narrador sem saber quais passaram. */
    const itensVisibilidade = (alvos: TokenApresentacao[], sufixo = ""): ItemMenuContextual[] =>
      alvos.some((a) => a.visibilidade) ? MARCAS_VISIBILIDADE.map((marca) => ({
        id: `visibilidade-${marca}`, rotulo: `${NOME_VISIBILIDADE[marca]}${sufixo}`, icone: <IconeVisibilidade marca={marca} size={14} />,
        marcado: alvos.every((a) => a.visibilidade?.includes(marca)),
        onSelecionar: () => alternarVisibilidade(alvos.map((a) => a.id), marca),
      })) : [];
    const itensPv = (todos: TokenApresentacao[]): ItemMenuContextual[] => {
      const alvos = ehNarrador ? todos.filter((a) => a.lado !== "pj") : [];
      return alvos.length ? [{
        id: "pv-aos-jogadores", rotulo: `Mostrar PV aos jogadores${todos.length > 1 ? ` (${alvos.length})` : ""}`, icone: <HeartPulse size={14} />,
        marcado: alvos.every((a) => a.pvPublico === true), onSelecionar: () => alternarPvAosJogadores(alvos),
      }] : [];
    };
    const itemVeFumaca = (alvos: TokenApresentacao[], sufixo = ""): ItemMenuContextual => {
      const ids = alvos.map((a) => a.id), todos = (lista: readonly string[]) => ids.every((id) => lista.includes(id));
      return {
        id: "ve-na-fumaca", rotulo: `Enxerga na fumaça e na névoa${sufixo}`, icone: <ScanEye size={14} />, marcado: todos(atmosfera.veFumaca),
        onSelecionar: () => { const ligar = !todos(atmosferaRef.current.veFumaca); alternarNaAtmosfera("veFumaca", ids, ligar, `${ligar ? "enxergar" : "não enxergar"} na fumaça · ${alvos.length === 1 ? alvos[0].nome : `${alvos.length} tokens`}`); },
      };
    };
    // A lanterna aparece em qualquer cena para quem a carrega; acesa, aparece sempre, para poder apagar.
    // "Vê no escuro" é do narrador e só interessa numa cena em que a luz importa.
    const itensDaLuz = (todos: TokenApresentacao[]): ItemMenuContextual[] => ([
      ["runica", "Lanterna rúnica", "10 m", <Lightbulb key="i" size={14} />], ["tatica", "Lanterna tática", "15 m", <Flashlight key="i" size={14} />], ["veNoEscuro", "Vê no escuro", undefined, <Eye key="i" size={14} />],
    ] as const).flatMap(([campo, nome, detalhe, icone]) => {
      const alvos = campo === "veNoEscuro" ? (ehNarrador && luzCena.montada ? todos : [])
        : todos.filter((a) => (a.characterId && lanternas[a.characterId]?.[campo]) || atmosfera.luz[campo].includes(a.id));
      if (!alvos.length) return [];
      const ids = alvos.map((a) => a.id), ligado = ids.every((id) => atmosfera.luz[campo].includes(id));
      return {
        id: `luz-${campo}`, rotulo: `${nome}${todos.length > 1 ? ` (${alvos.length})` : ""}`, detalhe, icone, marcado: ligado,
        onSelecionar: () => !ehNarrador && campo !== "veNoEscuro" ? void usarMinhaLanterna(ids[0], campo, !ligado) : luzCena.mexer((l) => ({ ...l, [campo]: [...l[campo].filter((id) => !ids.includes(id) && tokenPorId.has(id)), ...(ligado ? [] : ids)] }), `${nome.toLowerCase()} · ${alvos.length === 1 ? alvos[0].nome : `${alvos.length} tokens`}`),
      };
    });
    const doLote = ehNarrador && selecionadosIds.has(tokenId) && selecionadosIds.size > 1;
    if (doLote) {
      const alvos = [...selecionadosIds].map((id) => tokenPorId.get(id)).filter((x): x is TokenApresentacao => !!x);
      const n = alvos.length;
      const todosOcultos = alvos.every((a) => !a.visivel);
      const todosBloqueados = alvos.every((a) => a.bloqueado);
      const emLote = async (rotulo: string, fn: (t: TokenApresentacao) => Promise<boolean | void> | void) => {
        /* EM PARALELO, e isso é consequência de uma decisão anterior:
           cada ação do lote pede um estado ABSOLUTO ("fique oculto"),
           não uma alternância ("inverta"). Com valor absoluto a ordem
           deixa de importar, e duas chamadas para o mesmo token dariam
           o mesmo resultado.

           Sequencial foi tentado e não serve: encadeadas, a segunda
           chamada ficava pendente sem nunca resolver e o lote parava no
           primeiro token, em silêncio. `allSettled` também garante que
           uma recusa não interrompa as outras — quem falhou é nomeado
           no fim, e o resto foi aplicado. */
        const falhas: string[] = [];
        const resultados = await Promise.allSettled(alvos.map((alvo) => fn(alvo)));
        resultados.forEach((r, i) => {
          if (r.status === "rejected" || r.value === false) falhas.push(alvos[i].nome);
        });
        // Nomes, não contagem: "falhou em 2 de 7" não diz quais ficaram
        // para trás, e é justamente isso que precisa ser refeito à mão.
        if (falhas.length) {
          setErroAcao(`${rotulo}: recusado em ${falhas.length} de ${n} — ${falhas.join(", ")}.`);
        }
      };
      const itensLote: ItemMenuContextual[] = [
        ...itensVisibilidade(alvos, ` (${n})`),
        itemVeFumaca(alvos, ` (${n})`),
        ...itensPv(alvos),
        ...itensDaLuz(alvos),
      ];
      if (ehNarrador) {
        itensLote.push(
          { id: "lote-copiar", rotulo: `Copiar (${n})`, icone: <Copy size={14} />, atalho: teclasDe("C"), separadorAntes: true, onSelecionar: () => copiarPeloMenu(alvos.map((a) => a.id)) },
          { id: "lote-duplicar", rotulo: `Duplicar (${n})`, icone: <CopyPlus size={14} />, onSelecionar: () => duplicarTokens(alvos.map((a) => a.id)) },
          /* O rótulo diz o que VAI acontecer, não o estado atual: com
             a seleção misturada, "Ocultar" some com todos em vez de
             inverter cada um — inverter faria o resultado depender do
             estado anterior de cada token, não do que foi pedido. */
          { id: "lote-ocultar", rotulo: `${todosOcultos ? "Mover para a camada de tokens" : "Mover para a camada do narrador"} (${n})`,
            icone: todosOcultos ? <Eye size={14} /> : <EyeOff size={14} />, separadorAntes: true,
            onSelecionar: () => void emLote("Visibilidade", (a) => aplicarFlagsLote(a, { visivel: todosOcultos })) },
          { id: "lote-bloquear", rotulo: `${todosBloqueados ? "Desbloquear" : "Bloquear"} (${n})`,
            icone: todosBloqueados ? <Unlock size={14} /> : <Lock size={14} />,
            onSelecionar: () => void emLote("Bloqueio", (a) => aplicarFlagsLote(a, { bloqueado: !todosBloqueados })) },
          { id: "lote-remover", rotulo: `Remover (${n})`, icone: <Trash2 size={14} />, perigoso: true, separadorAntes: true,
            onSelecionar: () => setConfirmandoRemocaoLote(alvos) },
        );
      }
      return itensLote;
    }

    // Um token só tem o cartão dele, do narrador e do jogador.
    return [];
  }

  // Cada célula responde durante o arrasto. Guardamos o valor original
  // na primeira passagem para desfazer a pincelada inteira de uma vez.
  const pintarCelulaTerreno = useCallback((hex: Hex) => {
    if (!ehNarrador || ferramenta !== "terreno" || !estadoCena) return;
    const { id: sceneId, largura, altura } = estadoCena.cena;
    if (!dentroDoMapa(hex, largura, altura)) return;

    const chave = hexKey(hex);
    const tipoAntes = terrenoPintado.get(chave) ?? null;
    if (tipoAntes === modoTerreno || gestoTerrenoRef.current?.has(chave)) return;

    if (!gestoTerrenoRef.current) gestoTerrenoRef.current = new Map();
    gestoTerrenoRef.current.set(chave, { hex, tipoAntes });

    pintarTerrenoAction({ campaignId, sceneId, celulas: [{ q: hex.q, r: hex.r }], tipo: modoTerreno }).then((r) => {
      if (!r.ok) { setErroAcao(r.erro ?? "Terreno recusado."); return; }
      setErroAcao(null);
      setEstadoCena((c) => {
        if (!c || c.cena.id !== sceneId) return c;
        const terreno = c.terreno.filter((x) => hexKey(x) !== chave);
        if (modoTerreno !== null) terreno.push({ q: hex.q, r: hex.r, tipo: modoTerreno });
        return { ...c, terreno };
      });
    }).catch(() => setErroAcao("Falha de rede: o terreno não foi salvo."));
  }, [campaignId, ehNarrador, estadoCena, ferramenta, modoTerreno, terrenoPintado]);

  // Fecha o gesto de pincel no `pointerup` GLOBAL (não só na célula —
  // soltar fora da grade também encerra) e registra UM comando de
  // desfazer pro gesto inteiro. `desfazer` restaura CADA célula ao seu
  // próprio valor de antes (podem ser vários tipos diferentes
  // misturados numa pincelada só sobre terreno variado), agrupando por
  // valor pra minimizar chamadas; `executar` (redo) reaplica o mesmo
  // tipo final a todas de uma vez, igual ao gesto original.
  useEffect(() => {
    // Lê tudo via REF (nunca `estadoCena`/`usuarioId`/`modoTerreno`
    // direto): o array de dependências deste efeito fica só
    // `[campaignId, executarComando]`, então o listener global de
    // `pointerup` praticamente nunca precisa ser reinscrito (só ao
    // trocar de campanha) — antes disparava a quase toda atualização
    // de cena (qualquer evento realtime de OUTRO jogador).
    function finalizarPincelTerreno() {
      const gesto = gestoTerrenoRef.current;
      gestoTerrenoRef.current = null;
      const cena = estadoCenaRef.current;
      if (!gesto || gesto.size === 0 || !cena) return;
      const entradas = Array.from(gesto.values());
      const tipoFinal = modoTerrenoRef.current;
      const sceneId = cena.cena.id;

      async function aplicarUniforme(t: TipoTerreno | null) {
        const celulas = entradas.map((e) => ({ q: e.hex.q, r: e.hex.r }));
        const r = await pintarTerrenoAction({ campaignId, sceneId, celulas, tipo: t });
        if (!r.ok) { setErroAcao(r.erro ?? "Terreno recusado."); return; }
        setErroAcao(null);
        setEstadoCena((c) => {
          if (!c) return c;
          const chaves = new Set(celulas.map((p) => hexKey(p)));
          const sem = c.terreno.filter((x) => !chaves.has(hexKey({ q: x.q, r: x.r })));
          return { ...c, terreno: t === null ? sem : [...sem, ...celulas.map((p) => ({ ...p, tipo: t }))] };
        });
      }

      async function restaurarMisto() {
        const porTipo = new Map<string, Hex[]>();
        for (const e of entradas) {
          const chave = e.tipoAntes ?? "null";
          if (!porTipo.has(chave)) porTipo.set(chave, []);
          porTipo.get(chave)!.push(e.hex);
        }
        // Grupos operam em células DISJUNTAS (cada célula pertence a um
        // só grupo) — sem dependência de ordem entre eles, então rodam
        // em paralelo. Se um grupo falhar, os OUTROS ainda restauram
        // (mais correto pro undo do que parar tudo no primeiro erro).
        const resultados = await Promise.all(
          Array.from(porTipo, ([chave, hexes]) => {
            const t = chave === "null" ? null : (chave as TipoTerreno);
            return pintarTerrenoAction({ campaignId, sceneId, celulas: hexes.map((h) => ({ q: h.q, r: h.r })), tipo: t });
          }),
        );
        const falha = resultados.find((r) => !r.ok);
        if (falha) { setErroAcao(falha.erro ?? "Terreno recusado."); return; }
        setErroAcao(null);
        setEstadoCena((c) => {
          if (!c) return c;
          const chaves = new Set(entradas.map((e) => hexKey(e.hex)));
          const sem = c.terreno.filter((x) => !chaves.has(hexKey({ q: x.q, r: x.r })));
          const restauradas = entradas
            .filter((e) => e.tipoAntes !== null)
            .map((e) => ({ q: e.hex.q, r: e.hex.r, tipo: e.tipoAntes as TipoTerreno }));
          return { ...c, terreno: [...sem, ...restauradas] };
        });
      }

      executarComando({
        rotulo: `pincel de terreno (${entradas.length} célula${entradas.length > 1 ? "s" : ""})`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => aplicarUniforme(tipoFinal),
        desfazer: () => restaurarMisto(),
      });
    }
    // Só o botão principal solto encerra o gesto — sem isso, largar um
    // botão secundário (ou um pointerup de um pointer não-relacionado)
    // no meio do arrasto fechava o gesto na hora errada, cortando uma
    // pincelada contínua em dois comandos de desfazer.
    function aoSoltarOuCancelar(e: PointerEvent) {
      if (e.type === "pointerup" && e.button !== 0) return;
      finalizarPincelTerreno();
    }
    window.addEventListener("pointerup", aoSoltarOuCancelar);
    window.addEventListener("pointercancel", aoSoltarOuCancelar);
    return () => {
      window.removeEventListener("pointerup", aoSoltarOuCancelar);
      window.removeEventListener("pointercancel", aoSoltarOuCancelar);
      // Descarrega qualquer gesto ainda pendente (componente desmontou
      // ou o efeito reinscreveu no meio de um arrasto) — sem isto, a
      // pintura já persistida no servidor ficava fora do undo pra
      // sempre, e a PRÓXIMA pincelada herdava o ref órfão por engano.
      finalizarPincelTerreno();
    };
  }, [campaignId, executarComando]);

  // ── Medir ──────────────────────────────────────────────────────
  // O GESTO inteiro (pressionar/arrastar/soltar, Q/Backspace/Enter/Esc,
  // linha, marcadores, rótulos, validação de bloqueio) vive dentro de
  // `MapaHex` — mesmo padrão da prévia de rota do movimento de token.
  // Aqui fica só o que é de fora do gesto: o MODO (efêmero ou
  // persistido) e a persistência em si. O resumo que o painel mostra
  // chega pronto por `onMedicaoMudou`; nunca há uma segunda máquina de
  // estados de régua deste lado.
  const [modoMedicao, setModoMedicao] = useState<ModoMedicao>(MODO_MEDICAO_PADRAO);
  const [resumoMedicao, setResumoMedicao] = useState<
    { trechos: number[]; metros: number; custo: number; atravessaBloqueio: boolean; dobras: number; pontos: Hex[] } | null
  >(null);
  const [limpandoMedicoes, setLimpandoMedicoes] = useState(false);

  // `modoMedicaoRef` pelo mesmo motivo de `modoTerrenoRef`: o callback
  // de conclusão é passado a `MapaHex` e não pode se reinscrever a
  // cada troca de modo — lê o valor corrente na hora de gravar.
  const modoMedicaoRef = useRef<ModoMedicao>(MODO_MEDICAO_PADRAO);
  useEffect(() => { modoMedicaoRef.current = modoMedicao; }, [modoMedicao]);

  const medicoes = useMemo(() => estadoCena?.medicoes ?? [], [estadoCena?.medicoes]);
  // `podeApagar` espelha a policy `vtt_measurements_delete` (0087) —
  // é o que decide se a régua vira alvo de clique. Autorização de
  // verdade continua na RLS; isto só evita oferecer uma ação que o
  // servidor recusaria.
  const medicoesParaMapa = useMemo(
    () => medicoes.map((m) => ({
      id: m.id, pontos: m.pontos, autorId: m.autorId, privada: m.privada,
      podeApagar: ehNarrador || m.autorId === usuarioId,
    })),
    [medicoes, ehNarrador, usuarioId],
  );
  // Quantas o usuário PODE apagar — o narrador limpa tudo, o jogador
  // só as suas. Espelha a policy `vtt_measurements_delete` (0087) pra
  // dizer no botão o que de fato vai acontecer; a autorização de
  // verdade continua sendo a RLS, nunca esta conta.
  const medicoesQuePodeLimpar = useMemo(
    () => (ehNarrador ? medicoes.length : medicoes.filter((m) => m.autorId === usuarioId).length),
    [medicoes, ehNarrador, usuarioId],
  );

  // ── Régua AO VIVO (visibilidade "pra mesa") ─────────────────────
  // Broadcast puro: nada é gravado, e o que os outros veem existe só
  // enquanto o gesto existe. O canal é publicado direto pelo cliente
  // (migration 0128) porque isto é uma dezena de eventos por segundo —
  // passar por RPC, como o ping faz, seria um round-trip por quadro.
  const [reguasAoVivo, setReguasAoVivo] = useState<Map<string, { autorNome: string; pontos: Hex[]; ts: number }>>(new Map());
  const publicarReguaRef = useRef<(e: EventoRegua) => void>(() => {});
  // Limite de TAXA: a mão gera movimento a cada quadro, e a mesa não
  // ganha nada com 60 réguas por segundo. 80ms mantém a linha colada
  // no cursor de quem assiste e corta ~80% do tráfego.
  const INTERVALO_REGUA_MS = 80;
  const ultimoEnvioReguaRef = useRef(0);
  const envioReguaPendenteRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sceneId = estadoCena?.cena.id;
    if (!sceneId) return;
    const canal = subscribeToVttRegua({
      campaignId, sceneId,
      onRegua: (e) => {
        // O próprio eco volta pelo canal — quem mede já vê a própria
        // régua desenhada pelo gesto local, então desenhar o eco por
        // cima seria a mesma linha duas vezes.
        if (e.autorId === usuarioIdRef.current) return;
        setReguasAoVivo((m) => {
          const novo = new Map(m);
          // Lista vazia = fim do gesto daquela pessoa.
          if (e.pontos.length < 2) novo.delete(e.autorId);
          else novo.set(e.autorId, { autorNome: e.autorNome, pontos: e.pontos, ts: Date.now() });
          return novo;
        });
      },
    });
    publicarReguaRef.current = canal.publicar;
    return () => {
      publicarReguaRef.current = () => {};
      canal.unsubscribe();
    };
  }, [campaignId, estadoCena?.cena.id]);

  // Rede de segurança contra régua órfã: se o "fim" se perder (aba
  // fechada no meio da medição, queda de rede), a linha daquela pessoa
  // ficaria congelada no mapa de todo mundo pra sempre. Varre por
  // idade, nunca por confiança de que o evento final chegou.
  useEffect(() => {
    if (reguasAoVivo.size === 0) return;
    const timer = setInterval(() => {
      const limite = Date.now() - REGUA_VALIDADE_MS;
      setReguasAoVivo((m) => {
        let mudou = false;
        const novo = new Map(m);
        for (const [id, r] of novo) if (r.ts < limite) { novo.delete(id); mudou = true; }
        return mudou ? novo : m;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [reguasAoVivo.size]);

  /**
   * Chega a cada mudança da régua local (`MapaHex` → `onMedicaoMudou`).
   * Guarda o resumo pro painel e, quando a visibilidade é "pra mesa",
   * transmite os pontos.
   *
   * A transmissão acontece nas DUAS durações: em "permanente + pra
   * mesa" a mesa acompanha o traçado e depois a régua salva aparece no
   * lugar, sem um salto de "não tinha nada" pra "apareceu pronta".
   */
  const aoMedicaoMudou = useCallback((resumo: { trechos: number[]; metros: number; custo: number; atravessaBloqueio: boolean; dobras: number; pontos: Hex[] } | null) => {
    setResumoMedicao(resumo);

    const sceneId = estadoCenaRef.current?.cena.id;
    if (!sceneId) return;
    const pontos = resumo?.pontos ?? [];
    const paraMesa = modoMedicaoRef.current.visibilidade === "mesa";

    // O FIM é sempre transmitido na hora e sem limite de taxa: atrasar
    // "acabou" deixa a régua alheia pendurada na tela dos outros; e
    // quando a visibilidade é privada, o fim é o único evento que sai
    // daqui — e só se algo já tiver sido transmitido antes (trocar pra
    // privada no meio do gesto precisa apagar o que a mesa já viu).
    const enviar = (agora: number) => {
      ultimoEnvioReguaRef.current = agora;
      publicarReguaRef.current({
        v: 1, campaignId, sceneId,
        autorId: usuarioIdRef.current ?? "",
        // O protocolo já carrega o nome; o VTT ainda não tem o nome de
        // exibição do usuário à mão (só o id), então vai vazio e a
        // etiqueta mostra só a distância. Ligar isto depois é preencher
        // este campo, nada mais.
        autorNome: "",
        pontos: pontos.map((h) => ({ q: h.q, r: h.r })),
        ts: agora,
      });
    };

    if (envioReguaPendenteRef.current) {
      clearTimeout(envioReguaPendenteRef.current);
      envioReguaPendenteRef.current = null;
    }
    if (pontos.length < 2) {
      if (ultimoEnvioReguaRef.current > 0) { enviar(Date.now()); ultimoEnvioReguaRef.current = 0; }
      return;
    }
    if (!paraMesa) return;

    const agora = Date.now();
    const desdeUltimo = agora - ultimoEnvioReguaRef.current;
    if (desdeUltimo >= INTERVALO_REGUA_MS) { enviar(agora); return; }
    // Nunca DESCARTA o último movimento: agenda o resto do intervalo.
    // Sem isto, parar o cursor logo depois de um envio deixaria a
    // régua dos outros parada num ponto que já não é o atual.
    envioReguaPendenteRef.current = setTimeout(() => {
      envioReguaPendenteRef.current = null;
      enviar(Date.now());
    }, INTERVALO_REGUA_MS - desdeUltimo);
  }, [campaignId]);

  // Lista estável pro mapa — o `Map` de estado é a estrutura certa pra
  // indexar por autor, mas recriá-lo em array a cada render faria o
  // `MapaHex` remontar a camada à toa.
  const reguasAoVivoParaMapa = useMemo(
    () => [...reguasAoVivo.entries()].map(([autorId, r]) => ({ autorId, autorNome: r.autorNome, pontos: r.pontos })),
    [reguasAoVivo],
  );

  const persistirMedicao = useCallback((pontos: Hex[]) => {
    if (modoMedicaoRef.current.duracao !== "permanente") return;
    const sceneId = estadoCenaRef.current?.cena.id;
    if (!sceneId) return;
    const pontosNormalizados = pontos.map((p) => ({ q: p.q, r: p.r }));

    // Otimista de VERDADE: aparece ANTES do round-trip, não dentro do
    // `.then()`. A régua conclui e começa a salvar no instante em que
    // o botão solta (ou o Enter confirma a dobra) — sem isto, o único
    // feedback era o servidor responder, e num round-trip lento (~1s
    // é comum em dev) a régua ficava sumida da tela por um segundo
    // inteiro depois de "pronta", parecendo que nada tinha acontecido
    // até aparecer de repente — inclusive depois de um Esc que o
    // usuário apertou nesse intervalo, dando a impressão de que foi o
    // Esc que "aplicou" a medição (não foi: o Esc não fez nada, só
    // coincidiu de cair na janela de espera do servidor).
    const idTemporario = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setEstadoCena((c) => (c && c.cena.id === sceneId ? {
      ...c,
      medicoes: [...c.medicoes, {
        id: idTemporario, autorId: usuarioIdRef.current ?? "",
        pontos: pontosNormalizados, cor: "ciano" as const, rotulo: null,
        privada: modoMedicaoRef.current.visibilidade === "privada",
        criadaEm: new Date().toISOString(),
      }],
    } : c));

    criarMedicaoAction({
      campaignId, sceneId, pontos: pontosNormalizados,
      privada: modoMedicaoRef.current.visibilidade === "privada",
    }).then((r) => {
      if (!r.ok) {
        setErroAcao(r.erro ?? "Não foi possível salvar a medição.");
        // Rollback: tira só o placeholder, nunca uma linha real que
        // por acaso tenha chegado nesse meio-tempo (nunca deveria, mas
        // filtrar por id é mais seguro que assumir).
        setEstadoCena((c) => (c && c.cena.id === sceneId ? { ...c, medicoes: c.medicoes.filter((m) => m.id !== idTemporario) } : c));
        return;
      }
      // Troca o placeholder pelo registro real (id de verdade). Se o
      // eco do Realtime já tiver chegado primeiro (corrida rara), o
      // `id` real já está na lista — só remove o placeholder duplicado.
      setEstadoCena((c) => {
        if (!c || c.cena.id !== sceneId) return c;
        const semPlaceholder = c.medicoes.filter((m) => m.id !== idTemporario);
        if (semPlaceholder.some((m) => m.id === r.dados!.id)) return { ...c, medicoes: semPlaceholder };
        return {
          ...c,
          medicoes: [...semPlaceholder, {
            id: r.dados!.id, autorId: usuarioIdRef.current ?? "",
            pontos: pontosNormalizados, cor: "ciano" as const, rotulo: null,
            privada: modoMedicaoRef.current.visibilidade === "privada",
            criadaEm: new Date().toISOString(),
          }],
        };
      });
    }).catch(() => {
      // Queda de rede: a régua otimista TEM que sair da tela, senão
      // fica uma medição fantasma que ninguém mais na mesa enxerga.
      // Mesmo rollback do caminho de recusa.
      setErroAcao("Falha de rede: a medição não foi salva.");
      setEstadoCena((c) => (c && c.cena.id === sceneId ? { ...c, medicoes: c.medicoes.filter((m) => m.id !== idTemporario) } : c));
    });
  }, [campaignId]);

  const apagarMedicao = useCallback((id: string) => {
    apagarMedicaoAction({ campaignId, medicaoId: id }).then((r) => {
      if (!r.ok) { setErroAcao(r.erro ?? "Não foi possível apagar a medição."); return; }
      setEstadoCena((c) => (c ? { ...c, medicoes: c.medicoes.filter((m) => m.id !== id) } : c));
    }).catch(() => setErroAcao("Falha de rede: a medição continua no mapa."));
  }, [campaignId]);

  const limparMedicoes = useCallback(() => {
    const sceneId = estadoCenaRef.current?.cena.id;
    if (!sceneId) return;
    setLimpandoMedicoes(true);
    limparMedicoesAction({ campaignId, sceneId }).then((r) => {
      setLimpandoMedicoes(false);
      if (!r.ok) { setErroAcao(r.erro ?? "Não foi possível limpar as medições."); return; }
      // Remove só o que a RLS de fato apagou: as do próprio usuário
      // (ou todas, se narrador). Limpar a lista inteira no cliente
      // faria as réguas alheias sumirem da tela de um jogador sem
      // terem sumido do banco — voltariam no próximo reload.
      setEstadoCena((c) => {
        if (!c || c.cena.id !== sceneId) return c;
        const meuId = usuarioIdRef.current;
        return { ...c, medicoes: ehNarrador ? [] : c.medicoes.filter((m) => m.autorId !== meuId) };
      });
    }).catch(() => {
      // Sem isto o botão ficava preso em "Limpando…" pra sempre numa
      // queda de rede — o mesmo desligar que o caminho de recusa faz.
      setLimpandoMedicoes(false);
      setErroAcao("Falha de rede: as medições não foram limpas.");
    });
  }, [campaignId, ehNarrador]);

  // ── Marcar (ping persistido, apagar por autor/narrador) ──────────
  const apagarMarca = useCallback((id: string) => {
    apagarMarcaAction({ campaignId, marcaId: id }).then((r) => {
      if (r.ok) setEstadoCena((c) => c ? { ...c, marcas: c.marcas.filter((m) => m.id !== id) } : c);
      else setErroAcao(r.erro ?? "Falha ao apagar marcação.");
    }).catch(() => setErroAcao("Falha de rede: a marcação continua no mapa."));
  }, [campaignId]);

  /**
   * Cria (ou apaga, se já houver uma marca sua/do narrador ali) uma
   * marcação NA CÉLULA — a ação de verdade por trás da ferramenta
   * Marcar. Extraída de `onClicarCelula` pra ser chamável DIRETO,
   * sem exigir que a ferramenta esteja ativa: o item "Marcar" do menu
   * contextual do mapa precisa MARCAR ao ser clicado, não só trocar a
   * ferramenta ativa e esperar um segundo clique.
   */
  // ── MARCAR: escolhas da ferramenta ───────────────────────────────
  // `vtt_marks` já guardava cor, texto e privacidade; o produto gravava
  // tudo fixo porque não havia onde escolher. A janela (`PainelMarcar`)
  // é esse lugar. Estado LOCAL: é preferência de quem está marcando
  // agora, não estado da mesa.
  const [sinalMarca, setSinalMarca] = useState<SinalMarcaUi>("alvo");
  const [duracaoMarca, setDuracaoMarca] = useState<DuracaoMarcaUi>("persistente");
  const [corMarca, setCorMarca] = useState<CorMarcaUi>("ciano");
  const [textoMarca, setTextoMarca] = useState("");
  const [marcaPrivada, setMarcaPrivada] = useState(false);
  const [limpandoMarcas, setLimpandoMarcas] = useState(false);
  const previaMarca = useMemo(() => ({
    sinal: sinalMarca, cor: COR_MARCA_HEX[corMarca] ?? "#00d4ff", texto: textoMarca, privada: marcaPrivada,
  }), [sinalMarca, corMarca, textoMarca, marcaPrivada]);
  const escolhasMarcaRef = useRef({ cor: corMarca, texto: textoMarca, privada: marcaPrivada, sinal: sinalMarca, duracao: duracaoMarca });
  useEffect(() => {
    escolhasMarcaRef.current = { cor: corMarca, texto: textoMarca, privada: marcaPrivada, sinal: sinalMarca, duracao: duracaoMarca };
  }, [corMarca, textoMarca, marcaPrivada, sinalMarca, duracaoMarca]);

  /** Minhas marcações (ou todas, se narrador) — o que "Limpar" alcança. */
  const marcasQuePossoApagar = useMemo(
    () => (estadoCena?.marcas ?? []).filter((m) => ehNarrador || m.autorId === usuarioId),
    [estadoCena, ehNarrador, usuarioId],
  );

  const limparMinhasMarcas = useCallback(async () => {
    const alvos = marcasQuePossoApagar.map((m) => m.id);
    if (alvos.length === 0) return;
    setLimpandoMarcas(true);
    try {
      // Uma a uma, e não uma RPC de lote: a ação de apagar já existe,
      // já é autorizada por marca, e um lote novo só pra isto seria
      // uma segunda porta de escrita pra mesma regra.
      for (const id of alvos) await apagarMarca(id);
    } finally {
      setLimpandoMarcas(false);
    }
  }, [marcasQuePossoApagar, apagarMarca]);

  const marcarCelula = useCallback((h: Hex) => {
    if (!estadoCena) return;
    // Clicar numa célula que já tem uma marca SUA (ou do narrador, se
    // for narrador) apaga em vez de empilhar outra por cima — o alvo
    // de clique da célula inteira é maior e mais confiável do que o
    // ping de 10px sozinho (ver `onClicarMarca`, que continua
    // existindo como atalho direto no próprio marcador).
    // Sem grade o alvo é a própria marca: a meio metro dela.
    const existente = estadoCena.marcas.find((m) => m.pontos[0] && (usaGrade ? hexIguais(m.pontos[0], h) : distanciaMetros(m.pontos[0], h) < 0.5));
    if (existente && (ehNarrador || existente.autorId === usuarioId)) { apagarMarca(existente.id); return; }
    if (existente) return; // marca de outra pessoa: nem cria em cima, nem apaga
    // Lê do ref, não do closure: a cor/rótulo podem ter mudado no
    // painel entre um render e o clique.
    const escolhas = escolhasMarcaRef.current;
    criarMarcaAction({
      campaignId, sceneId: estadoCena.cena.id, tipo: "texto", pontos: [{ q: h.q, r: h.r }],
      cor: escolhas.cor, texto: escolhas.texto.trim() || undefined,
      espessura: 2, opacidade: 1, privada: escolhas.privada,
      sinal: escolhas.sinal, duracao: escolhas.duracao,
      // A rodada de NASCIMENTO é o que faz "esta rodada" vencer. Fora
      // de combate vai `null`, e aí só "persistente" faz sentido.
      rodadaCriada: trilhaRef.current?.rodada ?? null,
    }).then((r) => { if (!r.ok) setErroAcao(r.erro ?? "Marcação recusada."); });
  }, [campaignId, estadoCena, ehNarrador, usuarioId, apagarMarca, usaGrade]);

  const onClicarCelula = useCallback((h: Hex) => {
    if (ferramenta === "marcar") marcarCelula(h);
  }, [ferramenta, marcarCelula]);

  const onClicarMarca = useCallback((id: string) => { apagarMarca(id); }, [apagarMarca]);


  // ── IMAGENS: os três gestos de entrada ─────────────────────────────
  //
  // Colar, arrastar do sistema e escolher pelo painel. Os três param no
  // MESMO lugar — `prepararArquivo`, que decodifica em memória e abre a
  // confirmação — porque um segundo caminho de upload seria um segundo
  // conjunto de regras para manter de acordo com o primeiro.
  //
  // Só narrador: fundo e tile são montagem de mesa. O retrato de token,
  // que o jogador troca, entra por outra porta (o HUD do token), com
  // outra intenção e outra autorização no servidor.

  /**
   * Onde a imagem cai. O ponteiro manda quando esteve sobre o mapa; se
   * não esteve, o centro da cena.
   *
   * A regra é FIXA e documentada de propósito: colar "onde o mouse
   * estava" é o que a mesa espera, mas um ponteiro que nunca entrou no
   * mapa (a pessoa colou logo depois de alternar de aba) não tem
   * posição nenhuma — e cair em (0,0), o canto, seria pior que cair no
   * meio.
   */
  const ancoraParaImagem = useCallback((): PontoAxial => {
    const p = ancoraPonteiroRef.current;
    if (p) return p;
    return {
      q: ((estadoCena?.cena.largura ?? 1) - 1) / 2,
      r: ((estadoCena?.cena.altura ?? 1) - 1) / 2,
    };
  }, [estadoCena?.cena.largura, estadoCena?.cena.altura]);

  /* Escolher, colar e soltar abrem o mesmo modal de envio; a âncora
     fica guardada desde o gesto (o ponto do drop, o ponteiro no colar). */
  const [envioCena, setEnvioCena] = useState<{ arquivo?: File; ancora: PontoAxial } | null>(null);
  const escolherArquivoDeImagem = useCallback(() => {
    setEnvioCena({ ancora: ancoraParaImagem() });
  }, [ancoraParaImagem]);

  // Colar. O guarda de foco é o ponto crítico: sem ele, colar um texto
  // no chat ou um nome no campo de token seria interceptado pelo mapa —
  // o tipo de captura global que faz uma interface parecer enfeitiçada.
  useEffect(() => {
    if (!ehNarrador) return;
    function aoColar(e: ClipboardEvent) {
      if (elementoEhEditavel(document.activeElement as HTMLElement | null)) return;
      const arquivo = Array.from(e.clipboardData?.items ?? [])
        .find((i) => i.kind === "file" && i.type.startsWith("image/"))
        ?.getAsFile();
      if (!arquivo) return;
      e.preventDefault();
      setEnvioCena({ arquivo, ancora: ancoraParaImagem() });
    }
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  }, [ehNarrador, ancoraParaImagem]);

  // Copiar e colar TOKENS. Fora de campo de texto e de janela aberta; texto
  // marcado na tela continua sendo copiado como texto.
  useEffect(() => {
    if (!ehNarrador) return;
    let mouse: { x: number; y: number } | null = null;
    const livre = () => !elementoEhEditavel(document.activeElement as HTMLElement | null) && !document.querySelector('[aria-modal="true"]');
    /** Embaixo do mouse; fora do mapa, no meio do que se vê. Com uma janela na frente (a gaveta de Cenas), lugar nenhum. */
    const destino = () => {
      const palco = document.querySelector(".rv-palco")?.getBoundingClientRect();
      if (mouse && document.elementFromPoint(mouse.x, mouse.y)?.closest("svg.rv-mapa")) return paraHex(mouse.x, mouse.y);
      if (!palco) return null;
      const meio = { x: palco.left + palco.width / 2, y: palco.top + palco.height / 2 };
      return document.elementFromPoint(meio.x, meio.y)?.closest('[role="dialog"]:not([data-testid="combate-cartao"])') ? undefined : paraHex(meio.x, meio.y);
    };
    const mover = (e: PointerEvent) => { mouse = { x: e.clientX, y: e.clientY }; };
    const copiar = (e: ClipboardEvent) => {
      if (!livre() || window.getSelection()?.toString().trim()) return;
      const ids = copiarRef.current.paraCopiar();
      if (!ids.length || !e.clipboardData) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", copiarRef.current.copiarTokens(ids));
    };
    const colar = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !livre() || !copiados.current || e.clipboardData?.getData("text/plain") !== copiados.current.texto) return;
      if (fluxoTokenRef.current && fluxoTokenRef.current.fase !== "escolhendo") return;
      e.preventDefault();
      const onde = destino();
      if (onde === undefined) return;
      setMenuContextual(null);
      copiarRef.current.colarEm(onde);
    };
    /** Tecla presa não enche o mapa. */
    const presa = (e: KeyboardEvent) => { if (e.repeat && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v" && livre()) e.preventDefault(); };
    window.addEventListener("pointermove", mover, { passive: true });
    window.addEventListener("copy", copiar);
    window.addEventListener("paste", colar);
    window.addEventListener("keydown", presa);
    return () => { window.removeEventListener("pointermove", mover); window.removeEventListener("copy", copiar); window.removeEventListener("paste", colar); window.removeEventListener("keydown", presa); };
  }, [ehNarrador, paraHex]);

  // Soltar um arquivo do sistema. `dragover` precisa do `preventDefault`
  // para o `drop` chegar — sem ele o navegador abre a imagem numa aba e
  // o VTT some da tela.
  useEffect(() => {
    if (!ehNarrador) return;
    const alvo = palcoRef.current;
    if (!alvo) return;

    function temArquivo(e: DragEvent): boolean {
      return Array.from(e.dataTransfer?.types ?? []).includes("Files");
    }
    function aoArrastar(e: DragEvent) {
      if (!temArquivo(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      setArrastandoArquivo(true);
    }
    function aoSair(e: DragEvent) {
      // `dragleave` dispara ao cruzar qualquer borda interna; só o que
      // sai do palco de verdade apaga o realce.
      if (e.relatedTarget && alvo!.contains(e.relatedTarget as Node)) return;
      setArrastandoArquivo(false);
    }
    function aoSoltar(e: DragEvent) {
      if (!temArquivo(e)) return;
      e.preventDefault();
      setArrastandoArquivo(false);
      const arquivo = Array.from(e.dataTransfer?.files ?? [])
        .find((f) => f.type.startsWith("image/"));
      if (!arquivo) return;
      // A âncora vem do ponto do DROP, não do ponteiro guardado: o
      // navegador não emite `pointermove` durante um arraste de
      // arquivo, então `ancoraPonteiroRef` estaria parado onde o mouse
      // esteve pela última vez antes do arraste começar.
      const p = pontoAxialDoEvento(e.clientX, e.clientY);
      setEnvioCena({ arquivo, ancora: p ?? ancoraParaImagem() });
    }

    alvo.addEventListener("dragover", aoArrastar);
    alvo.addEventListener("dragleave", aoSair);
    alvo.addEventListener("drop", aoSoltar);
    return () => {
      alvo.removeEventListener("dragover", aoArrastar);
      alvo.removeEventListener("dragleave", aoSair);
      alvo.removeEventListener("drop", aoSoltar);
    };
  }, [ehNarrador, ancoraParaImagem, pontoAxialDoEvento]);

  const objetoAbertoPeloMenu = useRef(false);
  const selecionarObjetoNoMapa = useCallback((id: string) => {
    objetoAbertoPeloMenu.current = false;
    setRascunhoEdicaoObjeto(null);
    setDeltaPdObjeto("");
    setObjetoSelecionadoId(id);
    // Uma coisa por vez: Delete apaga o que está selecionado.
    setParedeSelecionadaIdBruto(null);
    setAberturaSelecionadaIdBruto(null);
    setSelecionadosIds(new Set());
    setSelecionadoId(null);
  }, []);

  // Desfazer uma remoção recria o objeto com id NOVO. Os comandos mais
  // antigos do histórico guardam o id de antes e chegam nele por aqui.
  const objetosRecriados = useRef(new Map<string, string>());
  const idDoHistorico = useCallback((id: string) => {
    let atual = id;
    while (objetosRecriados.current.has(atual)) atual = objetosRecriados.current.get(atual)!;
    return atual;
  }, []);
  const objetoDoHistorico = useCallback((id: string) => {
    const atual = idDoHistorico(id);
    return estadoCenaRef.current?.objetos.find((o) => o.id === atual);
  }, [idDoHistorico]);

  const excluirObjeto = async (id: string) => {
    const original = estadoCenaRef.current?.objetos.find((o) => o.id === id);
    if (!original || excluindoObjeto) return;
    if (original.travado) { setErroAcao("Este objeto está travado."); return; }

    async function remover(): Promise<boolean> {
      const atual = objetoDoHistorico(id);
      if (!atual) return false;
      // Some na hora; volta se o servidor recusar.
      const sumir = () => setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.filter((o) => o.id !== atual.id) } : c));
      const voltar = () => setEstadoCena((c) => (c?.cena.id === atual.sceneId && !c.objetos.some((o) => o.id === atual.id) ? { ...c, objetos: [...c.objetos, atual] } : c));
      ultimaGravacaoObjetos.current++;
      sumir();
      setObjetoSelecionadoId((s) => (s === atual.id ? null : s));
      try {
        const r = await removerObjetoAction({ campaignId, objectId: atual.id });
        if (!r.ok) { voltar(); setErroAcao(r.erro ?? "Falha ao remover objeto."); return false; }
      } catch {
        voltar(); setErroAcao("Falha de rede: o objeto não foi removido."); return false;
      }
      ultimaGravacaoObjetos.current++;
      setErroAcao(null);
      sumir();
      return true;
    }
    async function recriar(o: ObjetoVtt) {
      const r = await criarObjetoAction({
        campaignId, sceneId: o.sceneId, nome: o.nome, preset: o.preset, deslocamento: o.deslocamento, celulas: o.celulas,
        bloqueiaMovimento: o.bloqueiaMovimento, terrenoProjetado: o.terrenoProjetado, grauCobertura: o.grauCobertura,
        categoria: o.categoria, pd: o.pd, pdMax: o.pdMax, visivel: o.visivel,
      });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Falha ao devolver o objeto."); return; }
      let novo = r.dados.objeto;
      // A criação não recebe giro nem tranca: entram em seguida.
      if (o.rotacao) {
        const g = await moverObjetoAction({ campaignId, objectId: novo.id, revisionEsperada: novo.revision, celulas: o.celulas, deslocamento: o.deslocamento ?? { q: 0, r: 0 }, rotacao: o.rotacao });
        if (g.ok && g.dados) novo = g.dados.objeto; else setErroAcao(g.erro ?? "O objeto voltou sem o giro.");
      }
      if (o.trancada) {
        const t = await interagirAberturaAction(novo.id, novo.revision, "trancar");
        if (t.ok && t.dados) novo = { ...novo, ...t.dados }; else setErroAcao(t.erro ?? "O objeto voltou destrancado.");
      }
      ultimaGravacaoObjetos.current++;
      objetosRecriados.current.set(idDoHistorico(id), novo.id);
      setEstadoCena((c) => (c?.cena.id === o.sceneId ? { ...c, objetos: [...c.objetos.filter((x) => x.id !== novo.id), novo] } : c));
    }

    setExcluindoObjeto(true);
    try {
      if (!(await remover())) return;
      executarComando({
        rotulo: `remover ${original.nome}`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => remover().then(() => {}),
        desfazer: () => recriar(original),
      });
    } finally { setExcluindoObjeto(false); }
  };
  const excluirObjetoRef = useRef(excluirObjeto);
  excluirObjetoRef.current = excluirObjeto;

  // Payload completo de `atualizarObjetoAction` a partir do objeto
  // ATUAL, só trocando o(s) campo(s) que a ação realmente quer mudar —
  // `update_vtt_object` substitui TODOS os campos de uma vez (não é um
  // PATCH parcial no servidor), então nunca dá pra mandar só o campo
  // que mudou; isto evita reescrever os outros 8 campos à mão em cada
  // chamador (um 10º campo editável no futuro só precisa entrar aqui).
  function payloadDeObjeto(
    obj: ObjetoVtt,
    overrides: Partial<Omit<AtualizarObjetoParams, "campaignId" | "objectId" | "revisionEsperada">>,
  ) {
    return {
      nome: obj.nome, bloqueiaMovimento: obj.bloqueiaMovimento, terrenoProjetado: obj.terrenoProjetado,
      grauCobertura: obj.grauCobertura, categoria: obj.categoria, pd: obj.pd, pdMax: obj.pdMax,
      visivel: obj.visivel, travado: obj.travado, ...overrides,
    };
  }

  // Objetos entram no MESMO histórico de undo/redo que token/terreno
  // (`executarComando`) — aplica na hora, só registra o `Comando` se o
  // servidor confirmou, e lê a revisão SEMPRE fresca via
  // `estadoCenaRef.current` a cada tentativa (inclusive dentro de
  // `executar`/`desfazer`), nunca uma revisão fixa capturada uma vez —
  // mesmo padrão de `onRotacionarToken`/`confirmarEdicaoToken`.
  const confirmarMoverObjeto = useCallback(async (id: string, celulasDepois: Hex[], deslocamentoDepois: PontoAxial, rotacao: number) => {
    if (!estadoCena || movendoObjeto) return;
    const obj = estadoCena.objetos.find((o) => o.id === id);
    if (!obj || obj.travado) return;
    const objectId = obj.id;
    const nome = obj.nome;
    const celulasAntes = obj.celulas.map(c => ({ ...c }));

    const deslocamentoAntes = obj.deslocamento ?? { q: 0, r: 0 };

    async function aplicar(celulas: Hex[], deslocamento: PontoAxial, rotacao: number): Promise<boolean> {
      const atual = objetoDoHistorico(objectId);
      if (!atual) return false;
      const r = await moverObjetoAction({ campaignId, objectId: atual.id, revisionEsperada: atual.revision, celulas, deslocamento, rotacao });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Movimento de objeto recusado."); return false; }
      ultimaGravacaoObjetos.current++;
      setErroAcao(null);
      setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.map((o) => (o.id === atual.id ? r.dados!.objeto : o)) } : c));
      return true;
    }

    setMovendoObjeto(true);
    setDestinoObjeto({ id: objectId, celulas: celulasDepois, deslocamento: deslocamentoDepois, rotacao });
    try {
      const sucesso = await aplicar(celulasDepois, deslocamentoDepois, rotacao);
      if (!sucesso) return;
      executarComando({
        rotulo: `${rotacao === (obj.rotacao ?? 0) ? "mover" : "girar"} ${nome}`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => aplicar(celulasDepois, deslocamentoDepois, rotacao).then(() => {}),
        desfazer: () => aplicar(celulasAntes, deslocamentoAntes, obj.rotacao ?? 0).then(() => {}),
      });
    } catch {
      setErroAcao("Falha ao mover o objeto.");
    } finally {
      setMovendoObjeto(false);
      setDestinoObjeto(null);
    }
  }, [campaignId, estadoCena, movendoObjeto, executarComando]);

  // ── Editar: formulário inline no submenu — campos NÃO-geométricos
  // (nome, bloqueio, terreno projetado, cobertura, PD, visibilidade,
  // travado). `update_vtt_object` substitui TUDO de uma vez, então o
  // rascunho nasce com os valores ATUAIS (nunca em branco).
  const iniciarEdicaoObjetoSelecionado = useCallback((id = objetoSelecionadoId) => {
    if (!id || !estadoCena) return;
    const obj = estadoCena.objetos.find((o) => o.id === id);
    if (!obj) return;
    setRascunhoEdicaoObjeto({
      nome: obj.nome, bloqueiaMovimento: obj.bloqueiaMovimento, terrenoProjetado: obj.terrenoProjetado,
      grauCobertura: obj.grauCobertura, categoria: obj.categoria, pd: obj.pd, pdMax: obj.pdMax,
      visivel: obj.visivel, travado: obj.travado,
    });
    setOpacoEmEdicao(atmosferaRef.current.opacos.includes(id));
  }, [objetoSelecionadoId, estadoCena]);

  const cancelarEdicaoObjeto = useCallback(() => setRascunhoEdicaoObjeto(null), []);

  const salvarEdicaoObjeto = useCallback(() => {
    if (!objetoSelecionadoId || !rascunhoEdicaoObjeto || !estadoCena || salvandoEdicaoObjeto) return;
    const obj = estadoCena.objetos.find((o) => o.id === objetoSelecionadoId);
    if (!obj) return;
    const objectId = obj.id;
    const nome = obj.nome;
    const original = payloadDeObjeto(obj, {});
    const novo = { ...rascunhoEdicaoObjeto };
    if (opacoEmEdicao !== atmosferaRef.current.opacos.includes(objectId)) alternarNaAtmosfera("opacos", [objectId], opacoEmEdicao, `${opacoEmEdicao ? "bloquear" : "liberar"} a visão · ${nome}`);

    async function aplicar(campos: typeof original): Promise<boolean> {
      const atual = objetoDoHistorico(objectId);
      if (!atual) return false;
      const r = await atualizarObjetoAction({ campaignId, objectId: atual.id, revisionEsperada: atual.revision, ...campos });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Edição de objeto recusada."); return false; }
      setErroAcao(null);
      setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.map((o) => (o.id === atual.id ? r.dados!.objeto : o)) } : c));
      return true;
    }

    setSalvandoEdicaoObjeto(true);
    aplicar(novo).then((sucesso) => {
      setSalvandoEdicaoObjeto(false);
      if (!sucesso) return;
      setRascunhoEdicaoObjeto(null);
      executarComando({
        rotulo: `editar ${nome}`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => aplicar(novo).then(() => {}),
        desfazer: () => aplicar(original).then(() => {}),
      });
    });
  }, [campaignId, estadoCena, objetoSelecionadoId, rascunhoEdicaoObjeto, salvandoEdicaoObjeto, executarComando, opacoEmEdicao, alternarNaAtmosfera]);

  // Alterna só `travado` (cinto de segurança) sem abrir o formulário
  // inteiro — mesmos valores atuais do objeto, um campo só muda.
  const alternarTravamentoObjetoSelecionado = useCallback((id = objetoSelecionadoId) => {
    if (!id || !estadoCena || salvandoEdicaoObjeto) return;
    const obj = estadoCena.objetos.find((o) => o.id === id);
    if (!obj) return;
    const objectId = obj.id;
    const nome = obj.nome;
    const travadoAntes = obj.travado;

    async function aplicar(travado: boolean): Promise<boolean> {
      const atual = objetoDoHistorico(objectId);
      if (!atual) return false;
      const r = await atualizarObjetoAction({ campaignId, objectId: atual.id, revisionEsperada: atual.revision, ...payloadDeObjeto(atual, { travado }) });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Falha ao travar/destravar objeto."); return false; }
      setErroAcao(null);
      setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.map((o) => (o.id === atual.id ? r.dados!.objeto : o)) } : c));
      return true;
    }

    setSalvandoEdicaoObjeto(true);
    aplicar(!travadoAntes).then((sucesso) => {
      setSalvandoEdicaoObjeto(false);
      if (!sucesso) return;
      executarComando({
        rotulo: travadoAntes ? `destravar ${nome}` : `travar ${nome}`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => aplicar(!travadoAntes).then(() => {}),
        desfazer: () => aplicar(travadoAntes).then(() => {}),
      });
    });
  }, [campaignId, estadoCena, objetoSelecionadoId, salvandoEdicaoObjeto, executarComando]);

  // ── PD: dano (`sinal: -1`) ou reparo (`sinal: 1`) sobre o objeto
  // selecionado — `damage_vtt_object` clampa entre 0 e PD máximo
  // sozinho no servidor; aqui só manda a MAGNITUDE com o sinal certo.
  // Chegar a 0 PD não remove nem transforma nada (D8) — vira só um
  // indicador "Destruído" no painel, ver `virarEntulhoObjetoSelecionado`.
  /** Dano (negativo) ou reparo (positivo) num objeto, com desfazer. Devolve o que de fato mudou. */
  const mudarPdObjeto = useCallback(async (objectId: string, deltaNominal: number): Promise<number | null> => {
    const nome = objetoDoHistorico(objectId)?.nome ?? "objeto";

    // O servidor clampa entre 0 e o PD máximo — se o dano/reparo bater
    // no teto, o delta NOMINAL não é o que de fato aconteceu. Desfazer/
    // refazer usam o delta EFETIVO (pdDepois − pdAntes), não o digitado,
    // senão um dano de 10 num objeto com só 3 PD (clampado em −3) viraria
    // um "desfazer" de +10 — reparando 7 PD que nunca existiram.
    async function aplicar(delta: number): Promise<number | null> {
      const atual = objetoDoHistorico(objectId);
      if (!atual || atual.pd === null) return null;
      const pdAntes = atual.pd;
      const r = await danificarObjetoAction({ campaignId, objectId: atual.id, revisionEsperada: atual.revision, delta });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Dano/reparo recusado."); return null; }
      setErroAcao(null);
      setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.map((o) => (o.id === atual.id ? r.dados!.objeto : o)) } : c));
      return r.dados.objeto.pd !== null ? r.dados.objeto.pd - pdAntes : delta;
    }

    const deltaEfetivo = await aplicar(deltaNominal);
    if (!deltaEfetivo) return deltaEfetivo;
    executarComando({
      rotulo: `${deltaNominal < 0 ? "dano em" : "reparo em"} ${nome} (${Math.abs(deltaNominal)})`,
      autorId: usuarioIdRef.current ?? "",
      executar: () => aplicar(deltaEfetivo).then(() => {}),
      desfazer: () => aplicar(-deltaEfetivo).then(() => {}),
    });
    return deltaEfetivo;
  }, [campaignId, objetoDoHistorico, executarComando]);

  const aplicarDanoObjetoSelecionado = useCallback((sinal: 1 | -1) => {
    if (!objetoSelecionadoId || aplicandoDanoObjeto) return;
    const magnitude = Math.abs(Math.trunc(Number(deltaPdObjeto)));
    if (!magnitude) return;
    setAplicandoDanoObjeto(true);
    void mudarPdObjeto(objetoSelecionadoId, sinal * magnitude).then((delta) => {
      setAplicandoDanoObjeto(false);
      if (delta !== null) setDeltaPdObjeto("");
    });
  }, [objetoSelecionadoId, deltaPdObjeto, aplicandoDanoObjeto, mudarPdObjeto]);

  // "Virar entulho" (0 PD) é só um ATALHO pro que "Editar" já permite
  // campo a campo: desliga bloqueio de movimento e projeta terreno
  // difícil, igual ao preset `entulho` — o narrador quem decide se usa
  // (D8, nunca automático). Não muda a aparência (preset é imutável
  // depois de criado); é o comportamento mecânico que vira entulho.
  const virarEntulhoObjetoSelecionado = useCallback(() => {
    if (!objetoSelecionadoId || !estadoCena || salvandoEdicaoObjeto) return;
    const obj = estadoCena.objetos.find((o) => o.id === objetoSelecionadoId);
    if (!obj) return;
    const objectId = obj.id;
    const nome = obj.nome;
    const antes = { bloqueiaMovimento: obj.bloqueiaMovimento, terrenoProjetado: obj.terrenoProjetado };
    const depois = { bloqueiaMovimento: false, terrenoProjetado: "dificil" as const };

    async function aplicar(campos: typeof antes): Promise<boolean> {
      const atual = objetoDoHistorico(objectId);
      if (!atual) return false;
      const r = await atualizarObjetoAction({ campaignId, objectId: atual.id, revisionEsperada: atual.revision, ...payloadDeObjeto(atual, campos) });
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Falha ao virar entulho."); return false; }
      setErroAcao(null);
      setEstadoCena((c) => (c ? { ...c, objetos: c.objetos.map((o) => (o.id === atual.id ? r.dados!.objeto : o)) } : c));
      return true;
    }

    setSalvandoEdicaoObjeto(true);
    aplicar(depois).then((sucesso) => {
      setSalvandoEdicaoObjeto(false);
      if (!sucesso) return;
      executarComando({
        rotulo: `virar entulho ${nome}`,
        autorId: usuarioIdRef.current ?? "",
        executar: () => aplicar(depois).then(() => {}),
        desfazer: () => aplicar(antes).then(() => {}),
      });
    });
  }, [campaignId, estadoCena, objetoSelecionadoId, salvandoEdicaoObjeto, executarComando]);

  const colocarObjeto = useCallback((celulas: Hex[], deslocamento?: PontoAxial) => {
    if (!estadoCena || celulas.length === 0) return;
    const sceneId = estadoCena.cena.id;
    // O PD ajustado na janela sobrescreve o do preset (o objeto nasce inteiro: pd = pdMax).
    const base = valoresIniciaisDoPreset(presetObjeto);
    const ajuste = ajusteDoGesto;
    const v = ajuste ? { ...base, categoria: ajuste.categoria, pd: ajuste.pd, pdMax: ajuste.pd } : base;
    return criarObjetoAction({
      campaignId, sceneId, nome: v.nome, preset: presetObjeto, deslocamento,
      celulas: celulas.map(c => ({ ...c })),
      bloqueiaMovimento: ajuste?.aberta ? false : v.bloqueiaMovimento, terrenoProjetado: v.terrenoProjetado,
      grauCobertura: v.grauCobertura, categoria: v.categoria, pd: v.pd, pdMax: v.pdMax,
      visivel: true,
    }).then((r) => {
      if (estadoCenaRef.current?.cena.id !== sceneId) return;
      if (!r.ok || !r.dados) { setErroAcao(r.erro ?? "Criação de objeto recusada."); return; }
      setErroAcao(null);
      ultimaGravacaoObjetos.current++;
      const objeto = r.dados.objeto;
      setEstadoCena(c => c?.cena.id === sceneId && !c.objetos.some(o => o.id === objeto.id)
        ? { ...c, objetos: [...c.objetos, objeto] } : c);
    }).catch(() => {
      if (estadoCenaRef.current?.cena.id === sceneId) setErroAcao("Falha ao criar o objeto.");
    });
  }, [ajusteDoGesto, campaignId, estadoCena, presetObjeto]);

  const interacoesEmCurso = useRef(new Set<string>());
  const interagirAbertura = async (id: string, acao: AcaoAbertura) => {
    const obj = estadoCenaRef.current?.objetos.find(o => o.id === id);
    if (!obj || interacoesEmCurso.current.has(id)) return;
    interacoesEmCurso.current.add(id);
    try {
      const r = await interagirAberturaAction(id, obj.revision, acao);
      const patch = r.dados;
      if (!r.ok || !patch) { setErroAcao(r.erro ?? "Interação recusada."); return; }
      setErroAcao(null);
      setEstadoCena(c => c && ({ ...c, objetos: c.objetos.map(o =>
        o.id === id && o.revision <= patch.revision ? { ...o, ...patch } : o) }));
    } catch { setErroAcao("Falha ao interagir com o objeto."); }
    finally { interacoesEmCurso.current.delete(id); }
  };

  const podeMoverToken = useCallback((tokenId: string) => {
    if (ehNarrador) return true;
    const token = tokenPorId.get(tokenId);
    // Controle de verdade é `character_controllers` — nunca só "tem
    // characterId" (um token vinculado não dá controle a QUALQUER
    // jogador). Isto é só um palpite otimista pra decidir se o arrasto
    // INICIA — a autorização real é `can_move_vtt_token` (migration
    // 0065), que recusa no banco mesmo que esta função deixe passar.
    return token?.podeControlar === true
      || (!!token?.characterId && controlledCharacterIds.includes(token.characterId));
  }, [ehNarrador, tokenPorId, controlledCharacterIds]);

  /**
   * Arrastar no mapa e comandar em combate. `podeMoverToken` continua
   * dizendo de quem é o token; isto acrescenta o que a campanha combinou:
   * mesa pausada sem o narrador, e andar depois de encerrar o turno.
   */
  const podeAgirComToken = useCallback((tokenId: string) => podeMoverToken(tokenId) && !mesaPausada, [podeMoverToken, mesaPausada]);
  const podeArrastarToken = useCallback((tokenId: string) => {
    if (!podeAgirComToken(tokenId)) return false;
    if (ehNarrador || ajustesDaMesa.moverForaDoTurno) return true;
    const p = trilha?.participantes.find((x) => x.id === tokenId);
    return !p || !encerrouTurno(p);
  }, [podeAgirComToken, ehNarrador, ajustesDaMesa.moverForaDoTurno, trilha]);

  /** Usa a porta no jogo. O desfazer passa por aqui também, com as mesmas regras de quem pede. */
  const usarPorta = async (id: string, estado: EstadoPorta): Promise<{ ok: boolean; erro?: string }> => {
    // Longe demais se sabe aqui, sem a porta fechar e reabrir na tela.
    const porta = portasCena.find((p) => p.abertura.id === id);
    const lugares = (estadoCenaRef.current?.tokens ?? []).filter((t) => podeMoverToken(t.id)).map((t) => ({ q: t.q + t.offsetQ, r: t.r + t.offsetR }));
    if (mesaPausada) return { ok: false, erro: "Mesa pausada. O narrador está fora." };
    if (!ehNarrador && porta && !portaAoAlcance(porta, lugares)) return { ok: false, erro: "A porta está fora do alcance." };
    // O servidor mede pela posição gravada: o movimento em curso termina antes.
    await filaDoToken.assentar();
    return paredesCena.usarPorta(id, estado);
  };
  const usarPortaRef = useRef(usarPorta);
  usarPortaRef.current = usarPorta;

  const usarPortaComHistorico = useCallback(async (id: string, estado: EstadoPorta) => {
    const estadoAtual = () => {
      const a = paredesCena.aberturasRef.current.find((x) => x.id === id);
      return a ? a.estado ?? "fechada" : null;
    };
    const antes = estadoAtual();
    const r = await usarPortaRef.current(id, estado);
    if (!r.ok || !usuarioId || antes === null || antes === estado) return r;
    const aplicar = async (valor: EstadoPorta) => {
      const atual = estadoAtual();
      if (atual === null || atual === valor) return;
      const x = await usarPortaRef.current(id, valor);
      setErroAcao(x.ok ? null : x.erro ?? "A porta não mudou.");
    };
    executarComando({
      rotulo: "Usar porta",
      autorId: usuarioId,
      executar: () => aplicar(estado),
      desfazer: () => aplicar(antes),
    });
    return r;
  }, [paredesCena.aberturasRef, executarComando, usuarioId]);

  // ── Desafio de Acesso ──────────────────────────────────────────
  const operadoresDaPorta = useMemo(() => (verComo ? [verComo] : (estadoCena?.tokens ?? []).filter((t) => podeMoverToken(t.id)))
    .map((t) => ({ id: t.id, sigla: t.sigla || t.nome.slice(0, 3).toUpperCase(), q: t.q + t.offsetQ, r: t.r + t.offsetR })),
  [verComo, estadoCena?.tokens, podeMoverToken]);
  /** O personagem de quem joga: é por ele que a tela sente o golpe, os PV críticos e o Colapso. O narrador não tem um. */
  const meuNaTela = useMemo(() => {
    if (ehNarrador) return null;
    const meus = operadoresDaPorta.filter((o) => { const t = tokenPorId.get(o.id); return !!t?.characterId && t.podeControlar; });
    return meus.find((o) => o.id === selecionadoId) ?? meus[0] ?? null;
  }, [ehNarrador, operadoresDaPorta, tokenPorId, selecionadoId]);

  // ── Interruptor na porta ───────────────────────────────────────
  const { planta: plantaLuz, salas: salasLuz, escolha: escolhaLuz, salaEscolhida: salaDaLuz } = luzCena;
  const interruptores = useMemo(() => {
    if (ehNarrador && !vistaDeJogador) {
      const salas = escolhaLuz?.tipo === "todas" ? salasLuz.map((_, i) => i) : salaDaLuz ? [salasLuz.indexOf(salaDaLuz)] : [];
      return ferramenta === "luz" && salas.length ? interruptoresDaLuz(atmosfera.luz, plantaLuz, { salas }) : undefined;
    }
    return interruptoresDaLuz(atmosfera.luz, plantaLuz, { tokens: operadoresDaPorta.map((t) => ({ id: t.id, centro: paraMundo(t) })) });
  }, [ehNarrador, vistaDeJogador, escolhaLuz, salasLuz, salaDaLuz, ferramenta, atmosfera.luz, plantaLuz, operadoresDaPorta]);
  /** Devolve o aviso para mostrar na porta, ou nada quando a luz mudou. */
  const usarInterruptorDaPorta = async (portaId: string): Promise<string | null> => {
    const i = interruptores?.get(portaId), sala = i && salasLuz[i.sala];
    if (!i || !sala) return null;
    if (!atmosferaRef.current.luz.energia) return "Sem energia";
    const ligar = !i.ligada;
    if (ehNarrador) { luzCena.mexer((l) => usarInterruptor(l, sala, ligar), "luz da sala"); return null; }
    if (!i.token) return null;
    const tokenId = i.token, ponto = pontoDaSala(atmosferaRef.current.luz, sala);
    const usar = (para: boolean) => mudarMinhaLuz((l) => usarInterruptor(l, sala, para), async () => {
      // O servidor mede pela posição gravada: o movimento em curso termina antes.
      await filaDoToken.assentar();
      return usarInterruptorAction({ campaignId, portaId, tokenId, ponto, ligar: para });
    });
    const erro = await usar(ligar);
    if (erro) return erro.includes("alcance") ? "Fora de alcance" : erro.includes("energia") ? "Sem energia" : ligar ? "Não acendeu" : "Não apagou";
    const repetir = async (para: boolean) => { const e = await usar(para); if (e) setErroAcao(e); };
    executarComando({ rotulo: ligar ? "Acender a luz" : "Apagar a luz", autorId: usuarioId ?? "", executar: () => repetir(ligar), desfazer: () => repetir(!ligar) });
    return null;
  };
  const testarNoPontoRef = useRef<(tokenId: string, ponto: PontoDaProva & { ancora: { x: number; y: number } }) => void>(() => {});
  const bancoDePontos = usePontosDaCena(campaignId, estadoCena?.cena.id ?? null, ehNarrador && !vistaDeJogador, setErroAcao);
  const acesso = useAcessoNaMesa({
    campaignId, sceneId: estadoCena?.cena.id ?? null, narrador: ehNarrador && !vistaDeJogador,
    pontos: bancoDePontos.pontos, onArrombar: (tokenId, alvo) => testarNoPontoRef.current(tokenId, alvo),
    portas: portasMostradas, paredes: paredesCena, operadores: operadoresDaPorta, preferido: selecionadoId,
    naTela: (centro) => mundoParaTela(axialParaMundo(centro, TAM)), assentar: () => filaDoToken.assentar(),
    marcadores, usarPorta: usarPortaComHistorico, onErro: setErroAcao,
  });

  const pontosNaMesa = usePontosNaMesa({
    campaignId, sceneId: estadoCena?.cena.id ?? null, banco: bancoDePontos, desafios: acesso.desafios,
    onDesafio: acesso.abrirNarrador, onAcessar: acesso.acessar, onColocado: () => setFerramenta("interagir"), narrador: ehNarrador && !vistaDeJogador, colocando: ferramenta === "pontos",
    operadores: operadoresDaPorta, preferido: selecionadoId, paraHex,
    naTela: (centro) => mundoParaTela(axialParaMundo(centro, TAM)), onErro: setErroAcao,
    onTestar: (tokenId, ponto) => testarNoPontoRef.current(tokenId, ponto),
  });

  // ── Trama ──────────────────────────────────────────────────────
  const meusTokens = useMemo(() => operadoresDaPorta.map((t) => t.id), [operadoresDaPorta]);
  /** Um terminal pode estar encostado na parede: basta ver um dos lados dele. */
  const veLugarNoMapa = useCallback((p: { q: number; r: number }) => {
    if (!soVistos) return true;
    const m = paraMundo(p), f = METRO * .3;
    return soVistos([{ lados: [m, { x: m.x + f, y: m.y }, { x: m.x - f, y: m.y }, { x: m.x, y: m.y + f }, { x: m.x, y: m.y - f }] }]).length > 0;
  }, [soVistos]);
  const metrosDoToken = (id: string, p: { q: number; r: number }) => {
    const t = estadoCena?.tokens.find((x) => x.id === id);
    return t ? metrosAteOPonto(t, pegadaDoBruto(t), p, usaGrade) : Infinity;
  };
  const abrirMenuPor = (botao: HTMLElement) => { disparadorMenuRef.current = botao; setMenuMesa((a) => (a ? null : posicaoAoLadoDe(botao))); };
  const escolhaDoDado = useEscolhaDoDado({ campaignId, sceneId: estadoCena?.cena.id ?? null, narrador: ehNarrador, tokens: tokensApresentacao, rodada: rodadaAgora ?? 0, podeComandar: podeAgirComToken, onErro: setErroAcao, canal: canalDoDado });
  const tramaNaMesa = useTramaNaMesa({
    escolhaDoDado,
    campaignId, sceneId: estadoCena?.cena.id ?? null, dono: ehNarrador, narrador: ehNarrador && !vistaDeJogador,
    versao: paredesCena.versaoTrama, versaoVolta: paredesCena.versaoVolta, rodada: rodadaAgora, tokens: tokensApresentacao, portas: portasCena,
    paredes: paredesCena.paredes, aberturas: paredesCena.aberturas, luz: atmosfera.luz, mexerLuz: luzCena.mexer,
    naTela: (p) => mundoParaTela(axialParaMundo(p, TAM)), paraHex, usarPorta: (id, estado) => usarPortaRef.current(id, estado), onErro: setErroAcao,
    meus: meusTokens, selecionado: selecionadoId, veLugar: veLugarNoMapa, metrosAte: metrosDoToken,
    assentar: () => filaDoToken.assentar(), abrirMenu: abrirMenuPor, voltarANarrar: () => setVerComoId(null),
    segmentos: segmentosVisao, tam: TAM, aoOlhar: setOlharDaTrama,
  });
  const alternarTrama = tramaNaMesa.alternar;

  // ── Combate: quem age, o menu e o custo do arrasto ─────────
  const [alvoDoMenu, setAlvoDoMenu] = useState<AlvoDoMenu | null>(null);
  const [ferramentasNoTurno, setFerramentasNoTurno] = useState(false);
  podeMoverTokenRef.current = podeAgirComToken;
  /** Sem combate: quem escolheu algo no anel e ainda não o fez. */
  const [agindoFora, setAgindoFora] = useState<{ id: string; faz: "atacar" | "conjurar" | "item" | "acoes" | "alvo" } | null>(null);
  useEffect(() => { setAgindoFora(null); }, [trilha === null, estadoCena?.cena.id]);
  const semCombate = useMemo(() => ({ ...cenaSemCombate(tokensApresentacao.map((t) => ({ id: t.id, nome: t.nome, lado: t.lado, estado: espelhar(ESTADO_LIMPO, espelhoDoToken(t.condicoes), t.lado === "pj", 0).estado })), magiasFora.efeitos, magiasFora.corpos), liberacaoAutomatica: !ajustesDaMesa.liberarUmAUm }), [tokensApresentacao, magiasFora.efeitos, magiasFora.corpos, ajustesDaMesa.liberarUmAUm]);
  const emAcao = (() => {
    if (!trilha) return (agindoFora && podeMoverToken(agindoFora.id) && semCombate.participantes.find((x) => x.id === agindoFora.id)) || null;
    const do_ = (id: string | null) => trilha.participantes.find((x) => x.id === id && tokenPorId.has(x.id) && podeMoverToken(x.id)) ?? null;
    return do_(selecionadoId) ?? (ehNarrador ? null : trilha.participantes.find((x) => tokenPorId.has(x.id) && podeMoverToken(x.id)) ?? null);
  })();
  const barraDoTurno = trilha !== null && emAcao !== null;
  const naMiraId = emAcao && alvoDoMenu?.tokenId && (tokenPorId.get(alvoDoMenu.tokenId)?.lado === "pj") !== (emAcao.lado === "pj") ? alvoDoMenu.tokenId : null;
  const estadoNoMapa = useCallback((t: TokenApresentacao): EstadoVisualToken => ({ ...estadoPorToken(t), naMira: t.id === naMiraId }), [estadoPorToken, naMiraId]);
  agirNaMesaRef.current = (id, faz, arma = "") => {
    if (!trilha && podeMoverToken(id)) setAgindoFora({ id, faz });
    else if (emAcao?.id !== id) {
      // Em combate, atacar e usar item são só de quem está nele.
      if (faz !== "atacar" && faz !== "item") return false;
      setErroAcao(`${tokenPorId.get(id)?.nome ?? "Este token"} não está no combate.`);
      return true;
    }
    if (faz === "atacar") setPedidoDeAtaque((x) => ({ n: x.n + 1, arma })); else setPedidoDeTela((x) => ({ n: x.n + 1, faz }));
    return true;
  };
  daFichaRef.current = {
    // Fora do combate que está em curso, só atacar e usar item respondem, com o aviso de sempre: o resto fica com a ficha.
    pode: (id, x) => podeAgirComToken(id) && (!trilha ? valeSemTurno(x) : trilha.participantes.some((q) => q.id === id) || (x.faz === "opcao" && !x.chave.startsWith("magia:"))),
    fazer: (id, x) => {
      if (!trilha) setAgindoFora({ id, faz: x.faz === "opcao" ? (x.chave.startsWith("magia:") ? "conjurar" : x.chave.startsWith("item:") ? "item" : "atacar") : x.faz === "prova" && x.acao !== "escapar" ? "alvo" : "acoes" });
      else if (emAcao?.id !== id) { setErroAcao(`${tokenPorId.get(id)?.nome ?? "Este token"} não está no combate.`); return; }
      setPedidoDeTela((a) => ({ n: a.n + 1, faz: "ficha", pedido: x }));
    },
  };
  /** Investigar ou Arrombar num Ponto de Interesse: abre o teste de Perícia de quem age, ao lado do ponto. */
  testarNoPontoRef.current = (tokenId, ponto) => {
    if (!trilha && podeMoverToken(tokenId)) setAgindoFora({ id: tokenId, faz: "acoes" });
    else if (emAcao?.id !== tokenId) { setErroAcao(`${tokenPorId.get(tokenId)?.nome ?? "Este token"} não está agindo agora.`); return; }
    setPedidoDeTela((x) => ({ n: x.n + 1, faz: "ponto", ponto }));
  };
  // Botão direito de novo no mesmo lugar abre o menu de sempre (ficha, camada, apagar).
  const cartaoFechadoRef = useRef<{ alvo: AlvoDoMenu; em: number } | null>(null);
  const trocarAlvoDoMenu = useCallback((a: AlvoDoMenu | null, direito = false) => setAlvoDoMenu((atual) => {
    cartaoFechadoRef.current = !a && atual && direito ? { alvo: atual, em: performance.now() } : null;
    return a;
  }), []);
  /** Sem combate, o token do jogador que age contra quem ele clicou: o selecionado ou, se só tem um na cena, ele. O narrador fica com o cartão do token. */
  const meusNaCena = ehNarrador ? [] : tokensApresentacao.filter((t) => t.characterId && podeMoverToken(t.id)).map((t) => t.id);
  const meuAgente = selecionadoId && meusNaCena.includes(selecionadoId) ? selecionadoId : meusNaCena.length === 1 ? meusNaCena[0] : null;
  /** Quem aparece na barra de ferramentas: o personagem do jogador ou o token que o narrador selecionou. */
  const naBarra = (() => {
    const id = ehNarrador ? (selecionadosIds.size > 1 ? null : selecionadoId) : meuAgente, t = id ? tokenPorId.get(id) : null;
    return !barraDoTurno && t?.characterId && t.podeControlar ? { ...t, characterId: t.characterId } : null;
  })();
  const quemAtacaFora = (id: string | null) => { const alvo = id ? tokenPorId.get(id) : null; return alvo && alvo.lado !== "pj" && !podeMoverToken(alvo.id) ? meuAgente : null; };
  abrirMenuDoCombateRef.current = (info) => {
    const lote = selecionadosIds.size > 1 && !!info.tokenId && selecionadosIds.has(info.tokenId);
    if (info.objetoId || lote) return false;
    const atacante = trilha ? null : quemAtacaFora(info.tokenId);
    if (trilha ? !emAcao : !atacante) return false;
    const corpo = info.tokenId ? lugarDoToken(info.tokenId) : null;
    const ponto = corpo?.centro ?? (usaGrade ? info.hex : paraHex(info.clientX, info.clientY) ?? info.hex);
    const antes = cartaoFechadoRef.current;
    if (antes && performance.now() - antes.em < 700 && antes.alvo.tokenId === info.tokenId
      && Math.hypot(antes.alvo.toque.x - info.clientX, antes.alvo.toque.y - info.clientY) < 8) return false;
    setMenuContextual(null);
    if (atacante) setAgindoFora({ id: atacante, faz: "alvo" });
    setAlvoDoMenu({ toque: { x: info.clientX, y: info.clientY }, tokenId: info.tokenId, ponto, tela: (info.tokenId || usaGrade ? mundoParaTela(axialParaMundo(ponto, TAM)) : null) ?? { x: info.clientX, y: info.clientY } });
    return true;
  };
  const lugarDoToken = (id: string) => { const t = tokenPorId.get(id); return t ? corpoDe(t) : null; };
  /** Onde o token está na janela: em combate, os dados na mão giram em volta dele. */
  const ondeNaTela = (id: string) => {
    const t = tokenPorId.get(id);
    if (!t) return null;
    const { centro, raio } = corpoDe(t), c = mundoParaTela(axialParaMundo(centro, TAM)), b = mundoParaTela(axialParaMundo({ q: centro.q + raio, r: centro.r }, TAM));
    return c && b ? { x: c.x, y: c.y, raio: Math.hypot(b.x - c.x, b.y - c.y), ...(t.visivel === false ? { oculto: true } : {}) } : null;
  };
  // ── Cartão do token (um só) ─────────────────────
  const tokenDoCartao = menuContextual?.tokenId && !(ehNarrador && selecionadosIds.size > 1 && selecionadosIds.has(menuContextual.tokenId)) ? tokenPorId.get(menuContextual.tokenId) ?? null : null;
  /** O narrador, em todos; o jogador, no que é dele. */
  const mandaNoCartao = !!tokenDoCartao && (ehNarrador || (!!tokenDoCartao.characterId && podeMoverToken(tokenDoCartao.id)));
  const recursosDoCartao = useRecursosDoToken(campaignId, mandaNoCartao ? tokenDoCartao.id : null, tokenDoCartao?.revision ?? 0, setErroAcao);
  const [retratoDoToken, setRetratoDoToken] = useState<{ id: string; enviando: boolean; erro: string | null } | null>(null);
  /** Marcadas aqui e ainda não gravadas. */
  const [condicoesPedidas, setCondicoesPedidas] = useState<{ tokenId: string; niveis: Partial<Record<CondicaoSlug, number>> } | null>(null);
  // Em combate, quem age já tem o canto dele na mesa.
  const doCanto = tokenNoCanto && !(trilha && tokenNoCanto === emAcao?.id) ? tokenPorId.get(tokenNoCanto) ?? null : null;
  const recursosDoCanto = useRecursosDoToken(campaignId, doCanto?.id ?? null, `${doCanto?.revision ?? 0}:${doCanto?.pv ?? ""}:${trilha?.rodada ?? 0}`, setErroAcao, true);
  /** Enquanto a leitura não volta, o retrato já troca, com os PV que o mapa mostra. */
  const cantoNoCombate = trilha && doCanto ? {
    token: doCanto, mudar: recursosDoCanto.mudar,
    dados: recursosDoCanto.dados ?? { tokenId: doCanto.id, sceneId: estadoCena?.cena.id ?? "", campaignId, name: doCanto.nome, initials: doCanto.sigla, imageUrl: doCanto.retrato ?? null, canControl: false, tokenRevision: doCanto.revision ?? 0,
      resources: doCanto.pv !== null && doCanto.pvMax ? { pv: { atual: doCanto.pv, max: doCanto.pvMax } } : {} } satisfies SelectedTokenHudData,
  } : null;
  const condicoesDe = (t: TokenApresentacao | null, dados: SelectedTokenHudData | null): Partial<Record<CondicaoSlug, number>> => {
    if (!t) return {};
    const c = t.characterId ? dados?.character : null;
    const base = c ? Object.fromEntries((c.condicoes_ativas ?? []).filter((x) => x.ativa !== false).map((x) => [x.conditionId ?? x.id, Math.max(1, Math.trunc(x.nivel ?? 1))])) : Object.fromEntries(t.condicoes.map((x) => [x, 1]));
    return { ...base, ...(condicoesPedidas?.tokenId === t.id ? condicoesPedidas.niveis : {}) };
  };
  const condicoesDoCartao = condicoesDe(tokenDoCartao, recursosDoCartao.dados);
  const filaDeCondicoes = useRef<Promise<void>>(Promise.resolve());
  const pedidosDeCondicao = useRef(0);
  const mudarCondicaoDoToken = (tokenId: string, slug: CondicaoSlug, nivel: number) => {
    const sceneId = estadoCena?.cena.id;
    if (!sceneId) return;
    setCondicoesPedidas((c) => ({ tokenId, niveis: { ...(c?.tokenId === tokenId ? c.niveis : {}), [slug]: nivel } }));
    pedidosDeCondicao.current++;
    const p = { campaignId, sceneId, tokenId, slug, por: nivel > 0, nivel: nivel || null }, lutando = trilha?.participantes.some((x) => x.id === tokenId);
    filaDeCondicoes.current = filaDeCondicoes.current.then(async () => {
      if (lutando) await combate.pelaFicha((onde) => condicaoAction({ ...p, ...onde }));
      else {
        const r = await condicaoSemCombateAction(p).catch(() => ({ ok: false as const, erro: "Falha de rede: a condição não mudou." }));
        if (!r.ok) setErroAcao(r.erro);
      }
      if (--pedidosDeCondicao.current) return;
      await Promise.all([recarregarTokensRef.current(), recursosDoCartao.reler(), recursosDoCanto.reler()]);
      // Outra pode ter sido pedida durante a leitura: a última é que limpa.
      if (!pedidosDeCondicao.current) setCondicoesPedidas(null);
    });
  };
  const gruposDoCartao = (t: TokenApresentacao): { nome: string; chaves: ChaveDoToken[] }[] => {
    if (!ehNarrador) {
      const chaves = ([["runica", "Lanterna rúnica", Lightbulb], ["tatica", "Lanterna tática", Flashlight]] as const).flatMap(([campo, nome, icone]) => {
        const ligada = atmosfera.luz[campo].includes(t.id), tem = !!t.characterId && !!lanternas[t.characterId]?.[campo];
        return mandaNoCartao && (tem || ligada) ? [{ id: campo, nome, icone, ligada, onMudar: () => void usarMinhaLanterna(t.id, campo, !ligada) }] : [];
      });
      return chaves.length ? [{ nome: "Luz", chaves }] : [];
    }
    const naLuz = (campo: "runica" | "tatica" | "veNoEscuro", nome: string, icone: ChaveDoToken["icone"]): ChaveDoToken => {
      const ligada = atmosfera.luz[campo].includes(t.id);
      return { id: campo, nome, icone, ligada, onMudar: () => luzCena.mexer((l) => ({ ...l, [campo]: [...l[campo].filter((id) => id !== t.id && tokenPorId.has(id)), ...(ligada ? [] : [t.id])] }), `${nome.toLowerCase()} · ${t.nome}`) };
    };
    const tem = t.characterId ? lanternas[t.characterId] : undefined;
    const dele = ([["runica", "Lanterna rúnica"], ["tatica", "Lanterna tática"]] as const).filter(([c]) => tem?.[c] || (c === "tatica" && atmosfera.luz.tatica.includes(t.id)));
    const veFumaca = atmosfera.veFumaca.includes(t.id);
    return [
      { nome: "Na mesa", chaves: [
        { id: "visivel", nome: "Visível aos jogadores", icone: Eye, ligada: t.visivel, onMudar: () => void definirFlagsHandler(t.id, "visivel") },
        ...(t.lado === "pj" ? [] : [{ id: "pv", nome: "PV à vista", icone: HeartPulse, ligada: t.pvPublico === true, onMudar: () => alternarPvAosJogadores([t]) }]),
        { id: "bloqueado", nome: "Travado no lugar", icone: Lock, ligada: t.bloqueado, onMudar: () => void definirFlagsHandler(t.id, "bloqueado") },
      ] },
      ...(t.visibilidade ? [{ nome: "Onde está", chaves: MARCAS_VISIBILIDADE.map((m) => ({ id: m, nome: NOME_VISIBILIDADE[m], icone: ICONE_VISIBILIDADE[m], ligada: t.visibilidade!.includes(m), onMudar: () => alternarVisibilidade([t.id], m) })) }] : []),
      { nome: "Sentidos", chaves: [
        naLuz("veNoEscuro", "Vê no escuro", MoonStar),
        { id: "fumaca", nome: "Enxerga na fumaça e na névoa", icone: ScanEye, ligada: veFumaca, onMudar: () => alternarNaAtmosfera("veFumaca", [t.id], !veFumaca, `${veFumaca ? "não enxergar" : "enxergar"} na fumaça · ${t.nome}`) },
        ...(dele.length ? dele : [["runica", "Lanterna"] as const]).map(([c, nome]) => naLuz(c, nome, Flashlight)),
      ] },
    ];
  };
  /** Da lista de tokens: escolhe, traz para a vista se estiver fora dela e abre em Editar. */
  const editarPelaLista = (id: string) => {
    const t = tokenPorId.get(id), em = ondeNaTela(id), palco = document.querySelector(".rv-palco")?.getBoundingClientRect();
    if (!t) return;
    setFluxoToken(null);
    const painel = document.elementFromPoint(em?.x ?? -1, em?.y ?? -1);
    if (!em || !palco || em.x < palco.left + 60 || em.x > palco.right - 60 || em.y < palco.top + 60 || em.y > palco.bottom - 60 || !palcoRef.current?.contains(painel)) focarToken(id); else onSelecionarToken(id, false);
    setMenuContextual({ clientX: em?.x ?? 0, clientY: em?.y ?? 0, tokenId: id, hex: t.pos, editar: true });
  };
  const planejarNoCombate = (id: string, destino: PontoAxial) => {
    const t = tokenPorId.get(id), cena = estadoCena?.cena;
    if (!t || !cena) return null;
    return planejarCaminho({
      tokenId: id, celula: t.pos, exato: corpoDe(t).centro, pegada: pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada }),
      destino, usaGrade, ocupados: ocupadosExcluindo(id), alheios: tokensApresentacao.filter((x) => x.id !== id).map(corpoDe),
      terreno: terrenoReal, largura: cena.largura, altura: cena.altura,
      barreiras: paredesCena.barreiras, trechos: paredesCena.trechos, janelas: paredesCena.janelas,
    });
  };
  /** Quanto custa arrastar até ali; `null` = fora do combate, a etiqueta é a de sempre. */
  const custoDoArrasto = useCallback((id: string, metros: number) => {
    const p = trilha && trilha.modo !== "tregua" ? trilha.participantes.find((x) => x.id === id) : null;
    if (!p) return null;
    const c = custoDeMover(p, metros);
    return { ...c, id, falta: c.pa > paDaProximaAcao(trilha!, p) };
  }, [trilha]);

  // ── Undo/redo ──────────────────────────────────────────────────
  // `comando.desfazer()`/`executar()` são efeitos colaterais reais
  // (chamam Server Actions, que chamam `setEstadoCena`/`setErroAcao`) —
  // NUNCA dentro do updater funcional de `setHistorico`. Um updater
  // pode ser invocado mais de uma vez pelo React (StrictMode, renders
  // concorrentes descartados), então rodar o efeito lá dentro arrisca
  // disparar o movimento/pintura duas vezes E gera exatamente o aviso
  // "setState de um componente enquanto outro está renderizando". Lê o
  // histórico atual via ref (sempre sincronizado, ver acima), decide
  // fora do updater, e só ENTÃO chama o efeito — já fora de qualquer
  // fase de render.
  const desfazer = useCallback(() => {
    if (!usuarioId) return;
    const r = prepararUndo(historicoRef.current, usuarioId, ehNarrador);
    setHistorico(r.historico);
    if (r.comando) r.comando.desfazer();
  }, [usuarioId, ehNarrador]);
  const refazer = useCallback(() => {
    if (!usuarioId) return;
    const r = prepararRedo(historicoRef.current, usuarioId, ehNarrador);
    setHistorico(r.historico);
    if (r.comando) r.comando.executar();
  }, [usuarioId, ehNarrador]);

  /**
   * Atalho 1: volta ao enquadramento com que a cena abre (`ZOOM_ENTRADA`,
   * mapa inteiro centralizado) — a mesma conta do efeito de entrada.
   */
  const enquadrarMapa = useCallback(() => {
    const cena = estadoCenaRef.current?.cena;
    if (!cena) return;
    const novoPan = panParaCentralizar(centroDaGrade(cena.largura, cena.altura, TAM), ZOOM_ENTRADA, cena.largura, cena.altura, TAM);
    // O painel cobre a direita do palco. A barra de ferramentas fica no
    // rodapé e não delimita a largura visível do mapa.
    const svg = document.querySelector<SVGSVGElement>(".rv-palco svg.rv-mapa");
    const deslocamento = svg ? deslocamentoCentroVisivel(svg) : null;
    if (deslocamento !== null) novoPan.x += deslocamento;
    deslocamentoCentroVisivelRef.current = deslocamento;
    marcarZoomPan(ZOOM_ENTRADA, novoPan);
    setZoom(ZOOM_ENTRADA);
    setPan(novoPan);
  }, [marcarZoomPan]);

  // O painel pode abrir ou mudar de largura depois do enquadramento
  // inicial. Acompanha apenas a mudança do centro visível: mantém o zoom
  // e qualquer pan que a pessoa tenha feito desde então.
  useEffect(() => {
    if (carregandoCena || !cenaIdCamera) return;
    const svg = document.querySelector<SVGSVGElement>(".rv-palco svg.rv-mapa");
    const painel = svg?.closest<HTMLElement>(".rv-mesa")?.querySelector<HTMLElement>(":scope > .rv-painel");
    if (!svg || !painel) return;
    let quadro = 0;
    let quadroRevelar = 0;
    let assinaturaAnterior = "";
    let quadrosEstaveis = 0;
    let revelado = false;
    let desmontou = false;
    let imagens: "falta" | "esperando" | "prontas" = "falta";
    const verificarEnquadramento = () => {
      quadroRevelar = 0;
      if (revelado || imagens === "esperando" || !usuarioResolvido || painel.dataset.hidratado !== "true") return;
      const grupo = svg.querySelector<SVGGElement>("[data-camera-grupo]");
      const { zoom: zoomAtual, pan: panAtual } = zoomPanRef.current;
      const transformEsperado = `translate(${panAtual.x} ${panAtual.y}) scale(${zoomAtual})`;
      const palco = svg.getBoundingClientRect();
      const lateral = painel.getBoundingClientRect();
      const assinatura = [palco.left, palco.top, palco.width, palco.height, lateral.left, lateral.width, painel.dataset.aberto, grupo?.getAttribute("transform")].join("|");
      quadrosEstaveis = assinatura === assinaturaAnterior && grupo?.getAttribute("transform") === transformEsperado
        ? quadrosEstaveis + 1 : 0;
      assinaturaAnterior = assinatura;
      if (quadrosEstaveis >= 2 && imagens === "falta") {
        // Volta a conferir depois: o painel pode ter mudado de largura na espera.
        imagens = "esperando";
        void imagensDoMapaProntas(svg).then(() => {
          imagens = "prontas";
          if (!desmontou && !quadroRevelar) quadroRevelar = requestAnimationFrame(verificarEnquadramento);
        });
      } else if (quadrosEstaveis >= 2) {
        revelado = true;
        setCenaVisivelId(cenaIdCamera);
      } else {
        quadroRevelar = requestAnimationFrame(verificarEnquadramento);
      }
    };
    const atualizar = () => {
      quadro = 0;
      const deslocamento = deslocamentoCentroVisivel(svg);
      if (deslocamento === null) return;
      const deslocamentoAnterior = deslocamentoCentroVisivelRef.current;
      if (deslocamentoAnterior !== null && deslocamento !== deslocamentoAnterior) {
        const { zoom: zoomAtual, pan: panAtual } = zoomPanRef.current;
        const novoPan = { ...panAtual, x: panAtual.x + deslocamento - deslocamentoAnterior };
        marcarZoomPan(zoomAtual, novoPan);
        setPan(novoPan);
      }
      deslocamentoCentroVisivelRef.current = deslocamento;
      // Mantém a cortina até o transform do SVG refletir o estado real
      // da câmera e o layout permanecer estável por quadros consecutivos.
      if (!revelado && !quadroRevelar && usuarioResolvido && painel.dataset.hidratado === "true")
        quadroRevelar = requestAnimationFrame(verificarEnquadramento);
    };
    const agendar = () => { if (!quadro) quadro = requestAnimationFrame(atualizar); };
    const observador = new ResizeObserver(agendar);
    observador.observe(svg);
    observador.observe(painel);
    const mudancas = new MutationObserver(agendar);
    mudancas.observe(painel, { attributes: true, attributeFilter: ["data-aberto", "data-drawer", "data-hidratado", "style"] });
    agendar();
    return () => { desmontou = true; if (quadro) cancelAnimationFrame(quadro); if (quadroRevelar) cancelAnimationFrame(quadroRevelar); observador.disconnect(); mudancas.disconnect(); };
  }, [cenaIdCamera, carregandoCena, usuarioResolvido, marcarZoomPan]);

  /** Terminar a linha de luz que está sendo traçada: vira um foco. */
  const concluirLinhaDeLuz = useCallback(() => {
    const e = luzCena.escolha;
    if (e?.tipo !== "colocar" || e.pontos.length < 2) return false;
    const id = idDeFoco();
    luzCena.rascunho.por(null);
    luzCena.mexer((l) => porFoco(l, { ...e.modelo, id, pontos: e.pontos }), "novo foco de luz");
    luzCena.setEscolha({ tipo: "foco", id });
    return true;
  }, [luzCena]);
  // Esc larga por partes (o traço já feito fica); Enter termina a linha; Delete tira o último ponto ou o foco.
  const teclarLuzRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  teclarLuzRef.current = (e) => {
    const { escolha, setEscolha, mexer } = luzCena, el = document.activeElement;
    if (!escolha || (elementoEhEditavel(el as HTMLElement | null) && !(el instanceof HTMLInputElement && (el.type === "range" || el.type === "checkbox")))) return false;
    if (e.key === "Enter") return escolha.tipo === "colocar" && !(el instanceof HTMLButtonElement) && concluirLinhaDeLuz();
    if (e.key === "Escape") { if (!concluirLinhaDeLuz()) setEscolha(null); return true; }
    if (e.key !== "Delete" && e.key !== "Backspace") return false;
    if (escolha.tipo === "colocar" && escolha.pontos.length) { setEscolha({ ...escolha, pontos: escolha.pontos.slice(0, -1) }); return true; }
    if (escolha.tipo !== "foco") return false;
    mexer((l) => ({ ...l, focos: l.focos.filter((f) => f.id !== escolha.id) }), "remover o foco");
    return true;
  };

  // ── Atalhos globais ────────────────────────────────────────────
  useEffect(() => {
    function ouvir(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "Escape" && document.querySelector('.rv-token-actions, .rv-mao > *')) return;
      if (ferramenta === "luz" && teclarLuzRef.current(e)) { e.preventDefault(); return; }
      const acao = interpretarAtalho(
        { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, alvoEhEditavel: elementoEhEditavel(document.activeElement as HTMLElement | null) },
        ferramentasDisponiveis,
      );
      if (!acao) return;
      if (acao.tipo === "ferramenta") trocarFerramenta(acao.id);
      else if (acao.tipo === "cancelar") {
        if (ferramenta === "terreno" || (ferramenta === "objetos" && objetoSelecionadoId === null)) {
          trocarFerramenta("interagir");
          return;
        }
        // Ambiente fecha por partes: o que está aberto, a fumaça escolhida, a ferramenta.
        if (ferramenta === "ambiente") {
          const { fase } = estadoAreasRef.current;
          if (fase !== "ociosa" && fase !== "escolhendo_token_da_aura") return;
          if (painelAmbiente) setPainelAmbiente(null);
          else if (desenhandoEfeito) largarAmbiente();
          else trocarFerramenta("interagir");
          return;
        }
        if (ferramenta === "luz" || ferramenta === "pontos") { trocarFerramenta("interagir"); return; }
        // Áreas: o primeiro Esc cancela o desenho ou a seleção; sem nada em andamento, fecha a faixa.
        if (ferramenta === "areas") {
          const { fase } = estadoAreasRef.current;
          if (areaSelecionadaId === null && (fase === "ociosa" || fase === "escolhendo_token_da_aura")) trocarFerramenta("interagir");
          return;
        }
        // A medição em andamento é cancelada pelo listener do MapaHex.
        setSelecionadosIds(new Set());
        setSelecionadoId(null);
        if (ferramenta === "interagir") setObjetoSelecionadoId(null);
      }
      else if (acao.tipo === "apagar" && ehNarrador && objetoSelecionadoId && (ferramenta === "interagir" || ferramenta === "objetos")) {
        e.preventDefault();
        if (!e.repeat) void excluirObjetoRef.current(objetoSelecionadoId);
      }
      else if (acao.tipo === "apagar" && ehNarrador && ferramenta === "interagir") {
        const ids = selecionadosIds.size ? [...selecionadosIds] : selecionadoId ? [selecionadoId] : [];
        const alvos = ids.map((id) => tokenPorId.get(id)).filter((t): t is TokenApresentacao => Boolean(t));
        if (alvos.length) {
          e.preventDefault();
          if (alvos.length > 1) setConfirmandoRemocaoLote(alvos);
          else setConfirmandoRemocao(alvos[0]);
        }
      }
      else if (acao.tipo === "undo") desfazer();
      else if (acao.tipo === "redo") refazer();
      // Estes controles são do NARRADOR — mesma regra dos botões, que não
      // aparecem pro jogador. O servidor recusa de qualquer jeito; isto
      // é só o teclado concordando com a tela.
      else if (acao.tipo === "adicionar-token") { if (ehNarrador) alternarCriarToken(); }
      else if (acao.tipo === "camadas") { if (ehNarrador) alternarCamadas(); }
      else if (acao.tipo === "camada-narrador") { if (ehNarrador) alternarCamadaNarrador(); }
      else if (acao.tipo === "trama") { if (ehNarrador) alternarTrama(); }
      else if (acao.tipo === "enquadrar") enquadrarMapa();
    }
    window.addEventListener("keydown", ouvir);
    return () => window.removeEventListener("keydown", ouvir);
  }, [ferramentasDisponiveis, desfazer, refazer, trocarFerramenta, ehNarrador, ferramenta, areaSelecionadaId, painelAmbiente, desenhandoEfeito, largarAmbiente, objetoSelecionadoId, selecionadosIds, selecionadoId, tokenPorId, alternarCriarToken, alternarCamadas, alternarCamadaNarrador, alternarTrama, enquadrarMapa]);

  // Ferramenta ativa some da barra (ex.: papel mudou) — nunca fica presa numa ferramenta invisível. Passa por `trocarFerramenta` como qualquer outra troca — nunca um `setFerramenta` divergente.
  useEffect(() => { if (!ferramentasDisponiveis.includes(ferramenta)) trocarFerramenta("interagir"); }, [ferramentasDisponiveis, ferramenta, trocarFerramenta]);

  // O Esc das confirmações de remoção vem da pilha de camadas
  // (`CamadaModal`, lá embaixo): fecha a confirmação sem cancelar mais
  // nada desta tela.

  const clampZoom = useCallback((z: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z)), []);

  // Zoom pela roda — ancorado no cursor: o ponto do MUNDO que estava
  // sob o cursor continua projetando no mesmo pixel de tela depois da
  // mudança de escala (resolve `pan` junto com `zoom`, não só um dos
  // dois). `deltaNormalizado` já chega resolvido por `MapaHex`
  // (deltaMode + a diferença mouse/trackpad); aqui só o clamp de
  // segurança contra um evento isolado enorme, a escala exponencial e
  // os limites de zoom.
  const onWheelZoom = useCallback((deltaNormalizado: number, pontoMundo: { x: number; y: number }) => {
    const deltaLimitado = Math.max(-MAX_DELTA_WHEEL_NORMALIZADO, Math.min(MAX_DELTA_WHEEL_NORMALIZADO, deltaNormalizado));
    const { zoom: zAtual, pan: panAtual } = zoomPanRef.current;
    const novoZoom = clampZoom(zAtual * Math.exp(-deltaLimitado * SENSIBILIDADE_ZOOM));
    if (novoZoom === zAtual) return;
    const svgX = pontoMundo.x * zAtual + panAtual.x;
    const svgY = pontoMundo.y * zAtual + panAtual.y;
    const novoPan = { x: svgX - pontoMundo.x * novoZoom, y: svgY - pontoMundo.y * novoZoom };
    // Grava no ref JÁ, síncrono — antes de qualquer `setState`. É o que
    // faz a PRÓXIMA chamada desta mesma rajada (que pode acontecer
    // antes de React sequer processar esta) enxergar o zoom/pan
    // atualizados, em vez do valor com que o componente renderizou por
    // último.
    marcarZoomPan(novoZoom, novoPan);
    setZoom(novoZoom);
    setPan(novoPan);
  }, [clampZoom, marcarZoomPan]);

  /**
   * Pan por arrasto (botão direito). Precisa ser ESTÁVEL: era criada
   * inline na prop (`onPan={(dx, dy) => ...}`), uma função NOVA a cada
   * render de `VttClient` — e é dependência do efeito de arrasto em
   * `MapaHex` (junto com `pontoMundo`, que já muda a cada tick de pan).
   * Duas dependências instáveis na mesma listener de `window` durante
   * um arrasto contínuo é o que deixa esse efeito re-inscrevendo a
   * cada frame; estabilizar esta reduz a reinscrição pela metade.
   */
  const onPanMapa = useCallback((dx: number, dy: number) => {
    // Mesma razão do zoom da roda: o arrasto também chega em rajada, e
    // partir do ref (e não do updater funcional) mantém ref e estado
    // contando a MESMA história durante o gesto inteiro.
    const { zoom: z, pan: p } = zoomPanRef.current;
    const novo = { x: p.x + dx, y: p.y + dy };
    marcarZoomPan(z, novo);
    setPan(novo);
  }, [marcarZoomPan]);

  // A cortina de entrada mora fora daqui (`EntradaNaMesa.tsx`): a mesa só
  // diz quando pode ser vista, e ela não remonta no meio da carga.
  const temCortina = useAvisarCortina(!carregandoCena && (erroCena !== null || cenaVisivelId === cenaIdCamera));

  if (carregandoCena && temCortina) return <div className="rv-mesa rv-mesa--carregando" />;
  if (carregandoCena) {
    /* O mesmo componente de carga do resto do produto (`BootPanel`),
       usando aqui a variante terminal exclusiva da campanha. A mesa
       mostrava um círculo girando com legenda, uma segunda linguagem de
       espera sem relação com a casca em que aparecia.
       `mo-scope` no palco porque as escalas `--mo-*` são declaradas por
       escopo, nunca em `:root`. */
    return (
      <div className="rv-mesa rv-mesa--carregando">
        <div className="mo-boot-stage mo-boot-stage--campaign mo-scope">
          <BootPanel label="Carregando cena" variante="campaign-terminal" />
        </div>
      </div>
    );
  }
  if (erroCena) {
    // O erro NÃO usa o painel de carga: ele não é espera, é desfecho.
    return <div className="rv-mesa rv-mesa--carregando"><span className="rv-mesa-erro">{erroCena}</span></div>;
  }

  const ferramentasDeTodos = ferramentasNaBarra.filter((id) =>
    !["texto", "terreno", "objetos", "imagens", "marcadores", "rodadas", "ambiente", "luz", "pontos"].includes(id));
  const ferramentasDoNarrador = (["marcadores"] as FerramentaId[])
    .filter((id) => ferramentasDisponiveis.includes(id));
  // MONTAR: um botão só para Terreno e Objetos. As duas continuam sendo
  // as ferramentas que o mapa entende; a gaveta escolhe entre elas.
  const montarAtivo = ehNarrador && (ferramenta === "terreno" || ferramenta === "objetos");
  const pecaMontar: PecaMontar = ferramenta === "terreno"
    ? { tipo: "terreno", modo: modoTerreno }
    : conferirAberto ? { tipo: "conferir" }
    : selecionarAberto ? { tipo: "selecionar" }
      : estruturaArmada ?? { tipo: "objeto", preset: presetObjeto };
  const objetoAberto = ehNarrador && ferramenta === "objetos" && !!estadoCena?.objetos.some((o) => o.id === objetoSelecionadoId);
  const conferindo = montarAtivo && ferramenta === "objetos" && conferirAberto;
  const selecionando = montarAtivo && ferramenta === "objetos" && selecionarAberto;
  const estruturaNoMapa: PecaEstrutura | null = !(montarAtivo && ferramenta === "objetos" && estruturaArmada) ? null
    : estruturaArmada.tipo === "traco" ? estruturaArmada
      : { tipo: "abertura", abertura: estruturaArmada.abertura, larguraM: larguraVao };
  const armarPeca = (peca: PecaMontar) => {
    ultimaPecaMontar.current[categoriaDaPeca(peca)] = peca;
    setConferirAberto(peca.tipo === "conferir");
    setSelecionarAberto(peca.tipo === "selecionar");
    setParedeSelecionadaIdBruto(null);
    setAberturaSelecionadaIdBruto(null);
    if (peca.tipo === "conferir" || peca.tipo === "selecionar") {
      setEstruturaArmada(null);
      setObjetoSelecionadoId(null);
      if (ferramenta !== "objetos") trocarFerramenta("objetos");
      return;
    }
    if (peca.tipo === "traco" || peca.tipo === "abertura") {
      setEstruturaArmada(peca);
      setObjetoSelecionadoId(null);
      if (ferramenta !== "objetos") trocarFerramenta("objetos");
      return;
    }
    setEstruturaArmada(null);
    if (peca.tipo === "terreno") {
      setModoTerreno(peca.modo);
      if (ferramenta !== "terreno") trocarFerramenta("terreno");
      return;
    }
    setPresetObjeto(peca.preset);
    // A peça nasce com os valores do preset; ajuste fino é depois de criada.
    setAjusteDoGesto(undefined);
    if (ferramenta !== "objetos") trocarFerramenta("objetos");
  };
  const escolherCategoriaMontar = (c: CategoriaMontar) =>
    armarPeca(ultimaPecaMontar.current[c] ?? primeiraPeca(c));
  const iconeCompacto = (arquivo: string) => {
    const mascara = `url(/vtt/trilha-compacta/${arquivo}.svg)`;
    return <span className="rv-ferr-icone-design" aria-hidden="true" style={{ maskImage: mascara, WebkitMaskImage: mascara }} />;
  };
  /** Ferramentas de todos que abrem uma faixa ou janela logo acima da barra: enquanto estão em uso, ela toma o lugar da fileira do narrador. As do narrador abrem por cima da própria fileira ou no meio do mapa. */
  const faixaAcima = ["dados", "areas", "medir", "marcar", "desenhar", "texto"].includes(ferramenta);
  const fileiraVisivel = narradorAberta && !faixaAcima;
  const criandoToken = fluxoToken?.fase === "escolhendo" || fluxoToken?.fase === "nomeando" || (fluxoToken?.fase === "posicionando" && !!fluxoToken.novo);
  /** Com a fileira recolhida, o chevron acende se algo dela está ligado. */
  const narradorEmUso = montarAtivo || ferramenta === "ambiente" || ferramenta === "luz" || ferramenta === "pontos" || ferramenta === "rodadas" || ferramentasDoNarrador.includes(ferramenta)
    || painelCamadasAberto || camadaNarrador || tramaNaMesa.aberta || criandoToken;
  const botaoDeFerramenta = (id: FerramentaId) => {
    const Icone = ICONE_FERRAMENTA[id];
    const anotarAtivo = id === "desenhar" && (ferramenta === "desenhar" || ferramenta === "texto");
    const rotulo = id === "desenhar" ? "Anotar" : ROTULO_FERRAMENTA[id];
    const travada = !ferramentasDisponiveis.includes(id);
    return (
      <button key={id}
        type="button" className="rv-ferr-btn" data-janela-id={id} aria-pressed={anotarAtivo || ferramenta === id}
        // Travada pela pausa: fica no lugar e não responde. `aria-disabled`
        // e não `disabled`, para a dica continuar abrindo.
        aria-disabled={travada || undefined} data-travada={travada || undefined}
        // Rodadas em andamento deixam o ícone ACESO mesmo com
        // outra ferramenta ativa: é estado da mesa, não da
        // ferramenta — e é o que responde "tem combate rolando?"
        // sem abrir nada.
        data-ativo={id === "rodadas" && trilha !== null}
        aria-label={id === "rodadas" && trilha
          ? `${rotulo} (${ATALHO_FERRAMENTA[id]}) — rodada ${trilha.rodada} em andamento`
          : `${rotulo} (${ATALHO_FERRAMENTA[id]})`}
        // Clicar de novo na ferramenta ativa FECHA ela: volta a Interagir,
        // que é o "nenhuma ferramenta" do trilho.
        onClick={() => { if (!travada) trocarFerramenta((anotarAtivo || ferramenta === id) && id !== "interagir" ? "interagir" : id); }}>
        {id === "ambiente"
          ? <svg width={17} height={17} viewBox="0 0 100 100" fill="currentColor" fillRule="evenodd" aria-hidden="true">
              <path d="m60 5.625v7.1641c0 1.3789 1.1211 2.5 2.5 2.5s2.5-1.1211 2.5-2.5v-7.1641c0-1.3789-1.1211-2.5-2.5-2.5s-2.5 1.1211-2.5 2.5z" />
              <path d="m80.176 11.91-5.0664 5.0664c-0.97656 0.97656-0.97656 2.5625 0 3.5352 0.97656 0.97656 2.5625 0.97656 3.5352 0l5.0664-5.0664c0.97656-0.97266 0.97656-2.5586 0-3.5352-0.97266-0.97656-2.5586-0.97656-3.5352 0z" />
              <path d="m90 30.625h-7.1641c-1.3789 0-2.5 1.1211-2.5 2.5s1.1211 2.5 2.5 2.5h7.1641c1.3789 0 2.5-1.1211 2.5-2.5s-1.1211-2.5-2.5-2.5z" />
              <path d="m55.426 23.34c-0.51172-0.58594-0.72266-1.3711-0.56641-2.125 0.15625-0.76172 0.65234-1.3984 1.3516-1.7344 1.918-0.86719 4.0508-1.3555 6.2891-1.3555 8.2812 0 15 6.7188 15 15 0 1.7266-0.28906 3.3828-0.82812 4.9297-0.42188 1.1602-1.6367 1.8359-2.8477 1.5742-0.82812-0.16406-1.6953-0.25391-2.5742-0.25391h-5.5156c-2.4688 0-4.5703-1.8047-4.9375-4.25-0.67188-4.4453-2.6016-8.4805-5.3711-11.785z" />
              <path d="m32.5 69.375c-13.801 0-25-11.199-25-25s11.199-25 25-25c12.086 0 22.18 8.5938 24.5 20v0.003906c0.58984 2.9062 3.1445 4.9961 6.1133 4.9961h4.3867c6.9062 0 12.5 5.5938 12.5 12.5s-5.5938 12.5-12.5 12.5z" />
              <path d="m65 76.875v7.5c0 1.3789 1.1211 2.5 2.5 2.5s2.5-1.1211 2.5-2.5v-7.5c0-1.3789-1.1211-2.5-2.5-2.5s-2.5 1.1211-2.5 2.5z" />
              <path d="m45 76.875v7.5c0 1.3789 1.1211 2.5 2.5 2.5s2.5-1.1211 2.5-2.5v-7.5c0-1.3789-1.1211-2.5-2.5-2.5s-2.5 1.1211-2.5 2.5z" />
              <path d="m55 76.875v17.5c0 1.3789 1.1211 2.5 2.5 2.5s2.5-1.1211 2.5-2.5v-17.5c0-1.3789-1.1211-2.5-2.5-2.5s-2.5 1.1211-2.5 2.5z" />
            </svg>
          : id === "luz"
            ? <svg width={17} height={17} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
                <path d="m47 11v13h6v-13zm-22.469 9.2812-4.2188 4.25 9.1875 9.1875 4.25-4.25-2.125-2.0938zm50.938 0-7.0938 7.0938-2.125 2.0938 4.25 4.25 9.1875-9.1875zm-25.469 9.7188c-11.047 0-20 8.9531-20 20s8.9531 20 20 20 20-8.9531 20-20-8.9531-20-20-20zm-39 17v6h13v-6zm65 0v6h13v-6zm-46.5 19.25-9.1875 9.1875 4.2188 4.25 2.125-2.125 4.9688-4.9375 2.125-2.125zm41 0-4.25 4.25 2.125 2.125 4.9688 4.9375 2.125 2.125 4.2188-4.25zm-23.5 9.75v13h6v-13z" />
              </svg>
          : ICONES_TRILHA_COMPACTA.has(id)
            ? iconeCompacto(id)
            : <Icone size={17} strokeWidth={1.6} aria-hidden="true" />}
        <span className="rv-ferr-tecla" aria-hidden="true">{ATALHO_FERRAMENTA[id]}</span>
        <span className="rv-dica">
          {rotulo}
          {id === "rodadas" && trilha ? ` · rodada ${trilha.rodada}` : ""}
          <kbd>{ATALHO_FERRAMENTA[id]}</kbd>
        </span>
      </button>
    );
  };

  /** Ajuste da fumaça ou da névoa, na ferramenta Ambiente. */
  const areaDecidindo = estadoAreas.fase === "concluida_local" || estadoAreas.fase === "editando" || estadoAreas.fase === "persistindo" || estadoAreas.fase === "erro";
  const barraDoEfeito = !ehNarrador ? null : efeitos.cena ? (
    <BarraDoEfeito cenaInteira efeito={efeitos.cena.efeito} medida={null} visivel={efeitos.cena.visivel} editando={!efeitos.cena.novo} persistindo={false}
      onEfeito={(efeito) => efeitos.setCena((c) => c && { ...c, efeito })} onMedida={() => {}}
      onVisivel={(visivel) => efeitos.setCena((c) => c && { ...c, visivel })}
      onExcluir={efeitos.tirarDaCena} onCancelar={efeitos.fecharCena} onManter={efeitos.guardarCena} />
  ) : efeitos.escolhido && areaDecidindo && paramsAreaCorrente ? (
    <BarraDoEfeito efeito={efeitos.escolhido} medida={medidaDaArea(paramsAreaCorrente)} visivel={configAreas.visivel}
      editando={idAreaEmEdicao !== null} persistindo={estadoAreas.fase === "persistindo"}
      onEfeito={(e) => efeitos.ajustar(e, idAreaEmEdicao !== null)}
      onMedida={(passo) => setEstadoAreas((e) => { const p = paramsDaFase(e); return p ? alterarParametros(e, andarMedida(p, passo)) : e; })}
      onVisivel={(visivel) => ajustarConfigAreas({ visivel })}
      onExcluir={idAreaEmEdicao ? () => { void excluirAreaHandler(idAreaEmEdicao); } : undefined}
      onCancelar={idAreaEmEdicao ? cancelarEdicaoArea : descartarArea} onManter={() => { void manterAreaNaMesa(); }} />
  ) : null;
  const abrirNoAmbiente = (painel: PainelDoAmbiente | null) => {
    if (painel) efeitos.largar();
    setPainelAmbiente(painel);
  };
  const escolherPincel = (tipo: TipoEfeito | null) => {
    setPainelAmbiente(null);
    setErroAreas(null);
    setEstadoAreas(AREAS_OCIOSA);
    efeitos.escolher(tipo);
    ajustarConfigAreas({ visivel: true, rotulo: "" });
  };
  const abrirPelaEtiqueta = (id: string) => {
    if (ferramenta !== "ambiente") trocarFerramenta("ambiente");
    setPainelAmbiente(null);
    if (id === CENA_INTEIRA) { efeitos.largar(); setEstadoAreas(AREAS_OCIOSA); efeitos.abrirCena(); }
    else editarArea(id);
  };
  const faixaDeAreas = (
    <PainelAreas
      config={configAreas}
      semGrade={!usaGrade}
      onConfig={ajustarConfigAreas}
      estado={estadoAreas}
      onDescartar={descartarArea}
      onConcluirPontos={concluirPontosArea}
      onDesfazerPonto={desfazerPontoArea}
      motivoNaoConclui={estadoAreas.fase === "pontos" ? (podeConcluirPontos(estadoAreas).motivo ?? null) : null}
      erro={erroAreas}
      efeito={ferramenta === "ambiente" ? { onCenaInteira: efeitos.pincel === "nevoa" ? efeitos.abrirCena : undefined } : undefined}
    />
  );

  return (
    // `ProvedorMesaDados` subiu pra `CampaignShell`: o Console também
    // rola na mesa, e ele é janela da casca, não do VTT. Aqui fica só
    // o PALCO (`MesaDadosOverlay`, mais abaixo), que é o que desenha.
    <ProvedorJanelasFerramenta campaignId={campaignId} usuarioId={usuarioId}>
    {/* As janelas da mesa (Personagens, Bando, Compêndio, Participantes,
        Jogadores e convites) são abertas do painel, do menu da mesa e do
        Console. O estado mora em `CampaignShell` (ProvedorJanelasDaMesa),
        acima dos três. */}
    <div
      className="rv-mesa"
      data-em-combate={trilha ? "" : undefined}
      data-barra-do-turno={barraDoTurno ? (ferramentasNoTurno && !faixaAcima ? "aberta" : "fechada") : undefined}
      data-enquadrando={cenaVisivelId !== cenaIdCamera}
      /* A aparência da GRADE é da cena (0122) e chega ao SVG por
         variável: `.rv-celula` é desenhada por `MapaHex` num loop de
         centenas de nós, e mandar cor e opacidade em cada `<path>`
         seria repetir o mesmo par milhares de vezes por render. */
      style={{
        "--rv-grade-cor": estadoCena?.cena.gradeCor === "#96bed7" ? "#00d4ff" : estadoCena?.cena.gradeCor ?? undefined,
        "--rv-grade-opacidade": estadoCena?.cena.gradeOpacidade ?? undefined,
      } as React.CSSProperties}
    >
      {/* ═══ ESQUERDA — quatro seções, divididas por PAPEL ═══ */}
      <aside ref={ferramentasRef} className="rv-ferramentas" aria-label="Ferramentas do mapa"
        onPointerOver={(e) => posicionarDicaFerramenta(e.target as HTMLElement)}
        onPointerLeave={() => posicionarDicaFerramenta(null)}>
        {/* Do narrador: uma fileira por cima, que o chevron abre e recolhe.
            Recolhida ela continua no lugar, sem altura: as janelas abertas
            pelo teclado ainda se apoiam no botão de cada uma. */}
        {ehNarrador && (
          <div className="rv-ferr-linha rv-ferr-linha--narrador" id="rv-ferramentas-narrador" role="group" aria-label="Ferramentas do narrador"
            data-recolhida={!fileiraVisivel || undefined}>
            {botaoDeFerramenta("rodadas")}
            <button type="button" className="rv-ferr-btn" data-janela-id="token" aria-label="Adicionar token (N)"
              aria-pressed={criandoToken} onClick={alternarCriarToken}>
              {iconeCompacto("adicionar-token-v2")}
              <span className="rv-ferr-tecla" aria-hidden="true">N</span>
              <span className="rv-dica">Adicionar token<kbd>N</kbd></span>
            </button>
            {/* Camadas é decisão de quem conduz a cena: o narrador dita
                o que está no mapa e o que dá pra mexer.

                `data-tipo="janela"`: este botão ABRE UMA JANELA, não
                troca a ferramenta do ponteiro. Compartilha
                `aria-pressed` com as ferramentas (os dois são
                alternáveis), então sem esta marca a única forma de
                distinguir seria pelo rótulo. */}
            <button
              ref={botaoCamadasRef} type="button" className="rv-ferr-btn" data-tipo="janela" data-janela-id="camadas"
              aria-pressed={painelCamadasAberto} aria-label="Camadas do mapa (C)"
              onClick={alternarCamadas}
            >
              {iconeCompacto("camadas-mapa")}
              <span className="rv-ferr-tecla" aria-hidden="true">C</span>
              <span className="rv-dica">Camadas do mapa<kbd>C</kbd></span>
            </button>
            {ferramentasDisponiveis.includes("objetos") && (
              <button
                ref={botaoMontarRef} type="button" className="rv-ferr-btn" data-janela-id="montar"
                aria-pressed={montarAtivo} aria-label="Construir (O)" data-testid="vtt-montar"
                onClick={() => trocarFerramenta(montarAtivo ? "interagir" : "objetos")}
              >
                <svg width={17} height={17} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
                  <path d="m7.1445 45.094h29.332v21.578h-29.332z" />
                  <path d="m7.1445 71.223h18.371v21.578h-18.371z" />
                  <path d="m74.484 71.223h18.371v21.578h-18.371z" />
                  <path d="m29.738 71.223h39.805v21.578h-39.805z" />
                  <path d="m68.93 52.203 10.188-10.617c1.043-1.0625 1.6133-2.5 1.5859-3.9844-0.027344-1.4883-0.64844-2.9023-1.7266-3.9258l-1.9258-1.8555-9.6133 9.9648-2.3867-2.2812 12.398-12.887 2.2109-2.2773h0.003906c1.3281 0.96484 3.1602 0.8125 4.3125-0.35938l7.2617-7.5508c2.0625-2.1758 2-5.6016-0.14062-7.6992-1.0391-1.0039-2.4336-1.5586-3.8789-1.5312-1.4453 0.027343-2.8203 0.63281-3.8203 1.6758l-7.2656 7.5547c-1.207 1.2227-1.2539 3.1719-0.10937 4.4531l-4.9531 5.168-4.418-4.2383c-1.0742-1.043-2.5234-1.6055-4.0156-1.5625-1.4961 0.039062-2.9141 0.67969-3.9297 1.7734l-10 10.652c-5.4141 5.5938-3.1367 23.555-3.1367 23.555s18 1.5664 23.359-4.0273zm16.395-40.656c0.82031-0.82031 2.1367-0.85156 2.9922-0.070313 0.82422 0.82031 0.83984 2.1484 0.039063 2.9922-0.38672 0.39844-0.91797 0.625-1.4727 0.63281-0.55469 0.003907-1.0898-0.21094-1.4883-0.59766-0.82031-0.80469-0.85156-2.1172-0.070312-2.957zm-31.145 34.422h0.003906c0.69922 0 1.3672 0.27734 1.8633 0.76953 0.49609 0.49609 0.77344 1.1641 0.76953 1.8672 0.007813 1.4609-1.1719 2.6562-2.6328 2.668-1.4727-0.011719-2.6602-1.1992-2.6719-2.668 0.011719-1.4648 1.207-2.6445 2.6719-2.6367z" />
                  <path d="m48.586 63.215c0 3.5391-5.3086 3.5391-5.3086 0 0-3.5391 5.3086-3.5391 5.3086 0" />
                  <path d="m62.051 63.215c0 3.5391-5.3086 3.5391-5.3086 0 0-3.5391 5.3086-3.5391 5.3086 0" />
                </svg>
                <span className="rv-ferr-tecla" aria-hidden="true">O</span>
                <span className="rv-dica">Construir<kbd>O</kbd></span>
              </button>
            )}
            {ferramentasDisponiveis.includes("ambiente") && botaoDeFerramenta("ambiente")}
            {ferramentasDisponiveis.includes("luz") && botaoDeFerramenta("luz")}
            {ferramentasDisponiveis.includes("pontos") && botaoDeFerramenta("pontos")}
            <button
              type="button" className="rv-ferr-btn" data-tipo="janela" data-testid="vtt-trama"
              aria-pressed={tramaNaMesa.aberta} aria-label="Trama (H)" onClick={alternarTrama}
            >
              <svg width={17} height={17} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">
                <path d="m41.668 66.668h16.668v16.668h-16.668z" />
                <path d="m41.668 16.668h16.668v16.668h-16.668z" />
                <path d="m66.668 66.668h16.668v16.668h-16.668z" />
                <path d="m16.668 66.668h16.668v16.668h-16.668z" />
                <path d="m47.918 37.5h4.168v10.418h-4.168z" />
                <path d="m47.918 50h4.168v12.5h-4.168z" />
                <path d="m77.082 62.5h-4.1641v-10.418h-45.836v10.418h-4.1641v-14.582h54.164z" />
              </svg>
              <span className="rv-ferr-tecla" aria-hidden="true">H</span>
              <span className="rv-dica">Trama<kbd>H</kbd></span>
            </button>
            {ferramentasDoNarrador.map(botaoDeFerramenta)}
            {/* Camada do narrador (TOK-03): um MODO, não uma janela nem
                uma ferramenta de ponteiro — dá para selecionar, arrastar
                da aba Personagens e criar com N normalmente; só muda que
                o que nasce enquanto ela está ligada fica oculto. */}
            <button
              type="button" className="rv-ferr-btn" data-tipo="modo" data-testid="vtt-camada-narrador"
              aria-pressed={camadaNarrador}
              aria-label={camadaNarrador ? "Camada do narrador ligada (G)" : "Camada do narrador (G)"}
              onClick={alternarCamadaNarrador}
            >
              {iconeCompacto(camadaNarrador ? "camada-narrador-oculta" : "camada-narrador-visivel")}
              <span className="rv-ferr-tecla" aria-hidden="true">G</span>
              <span className="rv-dica">{camadaNarrador ? "Camada do narrador (ligada)" : "Camada do narrador"}<kbd>G</kbd></span>
            </button>
          </div>
        )}
        <div className="rv-ferr-linha">
        {/* 1. A MESA. Ainda sem função definida — o lugar dela é este,
               longe das ferramentas, porque o que ela vai fazer (sair
               pra "Minhas campanhas", voltar pro início) não age sobre
               o mapa. */}
        <div className="rv-menu-cena">
          <button
            ref={botaoMenuMesaRef}
            type="button" className="rv-ferr-btn rv-ferr-menu" data-janela-id="menu"
            aria-label="Menu da mesa" aria-haspopup="menu" aria-expanded={menuMesa !== null}
            data-testid="vtt-menu-mesa-btn"
            onClick={() => {
              if (!menuMesa && fluxoToken?.fase === "escolhendo") fecharGerenciador();
              disparadorMenuRef.current = botaoMenuMesaRef.current;
              setMenuMesa((a) => (a ? null : posicaoAoLadoDe(botaoMenuMesaRef.current)));
            }}
          >
            <Menu size={17} />
            <span className="rv-dica">Menu da mesa</span>
          </button>
        </div>
        <span className="rv-ferr-sep" />

        {/* Ferramentas comuns na sequência original da barra. */}
        {ferramentasDeTodos.map(botaoDeFerramenta)}

        {ehNarrador && (
          <>
            <span className="rv-ferr-sep" />
            <button type="button" className="rv-ferr-btn rv-ferr-chevron" data-testid="vtt-ferramentas-narrador"
              aria-expanded={fileiraVisivel} aria-controls="rv-ferramentas-narrador"
              aria-label={fileiraVisivel ? "Recolher ferramentas do narrador" : "Ferramentas do narrador"}
              data-em-uso={!fileiraVisivel && narradorEmUso || undefined} onClick={alternarNarradorAberta}>
              <ChevronRight size={17} strokeWidth={3} aria-hidden="true" />
              <span className="rv-dica">Ferramentas do narrador</span>
            </button>
          </>
        )}
        {naBarra && (
          <div className="cbt rv-ferr-quem" data-solto={ehNarrador || undefined}>
            <span className="rv-ferr-sep" />
            <RetratoDaFicha token={naBarra} lado={naBarra.lado === "pj" ? "pj" : "pn"} nome={naBarra.nome} testid="vtt-barra-ficha"
              onAbrir={() => { fecharMenuContextual(); abrirFichaDoPersonagem(naBarra.characterId); }} onAquecer={consoleDaMesa ? () => consoleDaMesa.aquecer() : undefined} />
          </div>
        )}
        </div>

        {/* CENAS e CONFIGURAÇÕES DA CENA saíram daqui. Nenhuma das duas
            é uma ferramenta do ponteiro, e as duas já tinham porta
            própria mais perto de onde se usa: o catálogo abre pelo chip
            da cena ativa no rodapé do palco, e os parâmetros de cada
            cena abrem pelo "Configurar" do cartão dela, dentro do
            catálogo. O trilho volta a ser só o que age sobre o mapa. */}
      </aside>
      {menuMesa && <MenuDaMesa posicao={menuMesa} onFechar={() => setMenuMesa(null)} disparadorRef={disparadorMenuRef} />}
      <div ref={dicaFerramentaRef} className="rv-ferr-tooltip" hidden aria-hidden="true" />

      {/* ═══ PALCO — mapa em tela cheia, tudo flutua por cima ═══ */}
      <main className="rv-palco" ref={palcoRef} data-arrastando-arquivo={arrastandoArquivo || undefined}
        data-planta={conferindo && plantaLigada ? "true" : undefined}>
        {radialTokenId && tokenPorId.get(radialTokenId)?.podeControlar && <AcoesRapidasToken tokenId={radialTokenId} nome={tokenPorId.get(radialTokenId)!.nome} onEscolher={escolherAcaoToken} onAbrirAcoes={abrirAbaAcoesDoToken} onFechar={fecharRadial} />}
        {targets.erro && <div className="rv-target-status" role="status">{targets.erro}</div>}
        {/* O contêiner do mapa é quem recebe o arrasto vindo do painel
            (`dragover`/`drop` não chegam dentro do `<svg>`). Só reage
            ao MIME do diretório de personagens — arrastar qualquer
            outra coisa por cima do mapa continua inerte, e o gesto
            nunca vira pan nem seleção (o HTML5 drag não emite
            `pointerdown`). */}
        <div
          className="rv-mapa-camada"
          data-arrastando-personagem={arrastandoPersonagem ? "true" : undefined}
          onDragOver={aoArrastarSobreMapa}
          /* SAIU DO MAPA sem soltar: a prévia vai junto. Deixá-la
             acesa prenderia a mesa numa fase de posicionamento que
             ninguém pediu — o arrasto continua vivo e pode terminar
             numa pasta do painel, que é outro destino legítimo. */
          onDragLeave={() => {
            setArrastandoPersonagem(false);
            if (personagemArrastadoRef.current && fluxoTokenRef.current?.fase === "posicionando") setFluxoToken(null);
          }}
          onDrop={aoSoltarNoMapa}
        >
          <MapaHex
            cena={cenaExibida} zoom={zoom} pan={pan}
            selecionadoId={selecionadoId} hoverId={hoverId} alvoIds={targets.todos}
            onAlternarAlvo={targets.alternar}
            estadoPorToken={estadoNoMapa}
            ancoraPonteiroRef={ancoraPonteiroRef}
            conversorPontoRef={conversorPontoRef}
            imagensCena={imgs.imagens}
            urlsImagens={imgs.urls}
            imagemSelecionadaId={imgs.selecionadaId}
            onSelecionarImagem={imgs.setSelecionadaId}
            onMoverImagem={(id, q, r) => { void imgs.mover(id, q, r); }}
            onEscalarImagem={(id, larguraM, centro) => { void imgs.escalar(id, larguraM, centro); }}
            onRotacionarImagem={(id, graus) => { void imgs.rotacionar(id, graus); }}
            celulasRealce={[]}
            tipoRealce={null}
            onSelecionarToken={onSelecionarToken} onHoverToken={aoHoverToken}
            onAtivarCartaoToken={(id) => {
              // Na Luz, o token que carrega um foco abre os ajustes dele.
              const foco = ferramenta === "luz" ? atmosfera.luz.focos.find((f) => f.token === id) : null;
              if (foco) luzCena.setEscolha({ tipo: "foco", id: foco.id }); else setTokenNoCanto(id);
            }}
            onFecharCartaoToken={fecharCartaoObjeto}
            terrenoReal={terrenoReal}
            terrenoPintado={terrenoPintado}
            objetoSelecionadoId={objetoSelecionadoId}
            ferramenta={desenhandoEfeito ? "areas" : ferramentaDoMapa === "ambiente" || ferramentaDoMapa === "luz" || ferramentaDoMapa === "pontos" ? "interagir" : ferramentaDoMapa}
            podeMoverToken={podeArrastarToken}
            onSoltarToken={onSoltarToken}
            onSoltarTokens={onSoltarTokens}
            custoDoArrasto={custoDoArrasto}
            onArrastoAoVivo={aoArrastoAoVivo}
            arrastosAlheios={arrastosAlheiosParaMapa}
            onPressCelula={pintarCelulaTerreno}
            onEntrarCelulaPintando={pintarCelulaTerreno}
            onClicarCelula={onClicarCelula}
            onSelecionarCaixa={onSelecionarCaixa}
            onSelecionarObjeto={selecionarObjetoNoMapa}
            onAtivarCartaoObjeto={aoAtivarCartaoObjeto}
            onInteragirAbertura={(id, aberta) => void interagirAbertura(id, aberta ? "fechar" : "abrir")}
            encaixarObjetosNaGrade={encaixarObjetosNaGrade}
            onMoverObjeto={ehNarrador && !movendoObjeto ? confirmarMoverObjeto : undefined}
            presetColocacao={ehNarrador && !selecionando ? presetObjeto : undefined}
            onColocarObjeto={(celulas, deslocamento) => {
              setObjetoSelecionadoId(null);
              setRascunhoEdicaoObjeto(null);
              return colocarObjeto(celulas, deslocamento);
            }}
            aberturaNaColocacao={ajusteDoGesto?.aberta}
            onMedicaoMudou={aoMedicaoMudou}
            modoMedicao={modoMedicao}
            onMedicaoConcluida={persistirMedicao}
            medicoesPermanentes={medicoesParaMapa}
            onApagarMedicao={apagarMedicao}
            reguasAoVivo={reguasAoVivoParaMapa}
            previaPincelRaio={ferramenta === "terreno" && ehNarrador ? 0 : null}
            marcas={marcasExibidas}
            onClicarMarca={onClicarMarca}
            previaMarca={previaMarca}
            paredes={montarAtivo ? {
              paredes: paredesCena.paredes, aberturas: paredesCena.aberturas, peca: estruturaNoMapa,
              modo: modoTraco, ima: imaParede,
              selecionadaId: paredeSelecionadaId, aberturaSelecionadaId,
              selecionavel: selecionando,
              onEditarPontos: editarPontosParedeComHistorico,
              onCriar: (pontos) => { void criarParedeComHistorico(pontos, estruturaNoMapa?.tipo === "traco" ? estruturaNoMapa.traco : "parede"); },
              onSelecionar: (id) => { setObjetoSelecionadoId(null); setParedeSelecionadaId(id); },
              onCriarAbertura: ({ paredeId, ...lugar }) => {
                if (estruturaNoMapa?.tipo !== "abertura") return;
                const tipo = estruturaNoMapa.abertura;
                void criarAberturaComHistorico(paredeId, { tipo, ...lugar, estado: tipo === "porta" ? "fechada" : null });
              },
              onSelecionarAbertura: (id) => { setObjetoSelecionadoId(null); setAberturaSelecionadaId(id); },
              onAjustarAbertura: (id, patch) => { void editarAberturaComHistorico(id, patch); },
            } : null}
            // Com a Luz aberta, o narrador vê o escuro da luz, não a sombra de quem enxerga.
            visao={fontesCalculo && (vistaDeJogador || ferramenta !== "luz") ? {
              cenaId: estadoCena?.cena.id, fontes: [
                ...fontesCalculo.map((t) => ({ id: t.id, viagem: null, ...lugarNaVisao(t), noEscuro: veNoEscuro.includes(t.id) })),
                ...camerasVistas.map((c) => ({ id: `camera:${c.id}`, viagem: null, ...c.p, cone: { dir: c.dir, abertura: CONE_CAMERA, alcance: ALCANCE_CAMERA_M * METRO } })),
              ],
              segmentos: segmentosVisao, opaco: vistaDeJogador, explorado: paredesCena.explorado,
            } : null}
            quemVe={cenaDeQuemVe ? { cena: cenaDeQuemVe, tokens: tokensDeQuemVe, apontado: apontadoNoMenu } : null}
            ultimaPosicao={ultimaPosicaoNoMapa}
            ataques={{ pintor: ataquesNoMapa, recorte: recorteNaNevoa }}
            tokensAcimaDoEscuro={tokensAcimaDoEscuro}
            tokensNaTrama={tramaNaMesa.emSessao}
            luz={luzCena.montada && !aguardandoVisao ? {
              luz: luzCena, segmentos: segmentosVisao, comVisao: vistaDeJogador, segueMao: ehNarrador,
              escuro: visaoAtiva && !vistaDeJogador && ferramenta !== "luz" ? 0.55 : 0.7,
              controles: ferramenta === "luz" && ehNarrador ? { tokens: tokensParaLuz } : null,
            } : null}
            clima={climaComVista}
            nevoa={nevoaNoMapa}
            naNevoa={naNevoa}
            contornoOpaco={contornoOpaco}
            salas={cobrindoSalas ? { salas: climaCena.salas, cobertas: climaCena.cobertas, onAlternar: climaCena.alternarSala } : null}
            aliados={aliadosVisao?.length ? {
              lista: aliadosVisao,
              onIr: (id) => {
                const a = aliadosVisao.find((x) => x.id === id);
                if (a) centralizarCameraEmPonto(axialParaMundo(a.pos, TAM));
              },
            } : null}
            paredesJogo={!montarAtivo && paredesCena.paredesVisiveis && paredesCena.paredes.length ? {
              paredes: paredesCena.visaoLigada ? paredesCena.paredes : paredesCena.paredes.filter((w) => w.bloqueiaMovimento),
              aberturas: paredesCena.aberturas,
            } : null}
            portas={!montarAtivo ? {
              portas: portasMostradas, narrador: ehNarrador && !vistaDeJogador,
              desafios: acesso.desafios, onAcessar: acesso.acessar,
              interruptores, onInterruptor: usarInterruptorDaPorta,
              onUsar: usarPortaComHistorico,
              onMenu: (id, x, y) => { acesso.dispensar(id); setMenuPorta({ id, x, y }); },
            } : null}
            conferir={montarAtivo ? {
              paredes: paredesCena.paredes, aberturas: paredesCena.aberturas,
              frestas, frestaAtual: frestaDaVez, ativo: conferindo,
              olho: conferindo && olhoLigado ? olhoTeste : null,
              olhoArmado: conferindo && olhoLigado && !olhoTeste,
              onOlho: setOlhoTeste, onFresta: setFrestaAtual,
            } : null}
            barreirasParedes={paredesCena.barreiras}
            trechosParedes={paredesCena.trechos}
            passagensPorJanela={paredesCena.janelas}
            podeAtravessarParede={ehNarrador}
            anotacoes={anotacoesCena.anotacoes}
            anotacoesSceneId={estadoCena?.cena.id}
            anotacaoSelecionadaId={anotacaoSelecionadaId}
            onSelecionarAnotacao={setAnotacaoSelecionadaId}
            podeEditarAnotacao={podeEditarAnotacao}
            onCriarTraco={criarTraco}
            corTracoAtual={hexDaAnotacao(corAnotacao)}
            espessuraTracoAtual={espessuraAnotacao}
            onInserirTexto={inserirTexto}
            editorTexto={ferramenta === "texto" && pontoTextoPendente
              ? { ponto: pontoTextoPendente, valor: textoRascunho,
                  cor: hexDaAnotacao(corAnotacao), tamanho: tamanhoTexto,
                  podeEditar: !camadas.anotacoes.bloqueada }
              : null}
            textoEditorRef={textoAnotacaoRef}
            onTextoEditorMudou={setTextoRascunho}
            onSalvarTextoEditor={salvarTexto}
            onCancelarTextoEditor={() => { setPontoTextoPendente(null); setAnotacaoSelecionadaId(null); }}
            onMoverAnotacao={moverAnotacao}
            onPan={onPanMapa}
            onWheelZoom={onWheelZoom}
            movimentosVisuais={movimentosVisuais}
            onAnimacaoConcluida={onAnimacaoConcluida}
            pingsExibidos={pingsExibidos}
            onPingCelula={onPingCelula}
            onMenuContextual={onAbrirMenuContextual}
            posicionamentoToken={posicionamentoTokenProp}
            onMoverPosicionamento={moverPosicionamento}
            onConfirmarPosicionamento={confirmarPosicionamento}
            camadas={camadas}
            ordemCamadas={ordemCamadas}
          verCamadasOcultas={ehNarrador}
            idsSelecionados={idsSelecionadosLista}
            onRotacaoAlcaSolta={onRotacaoAlcaSolta}
            onRotacaoAlcaPasso={onRotacionarToken}
            areas={areasDesenhaveis}
            areasGuia={guiaAreaAtual}
            areasCandidatoSnap={candidatoSnapPonto}
            areasEscolhendoToken={estadoAreas.fase === "escolhendo_token_da_aura"}
            onConversorHexDaTela={guardarConversorHex}
            areasParaHover={areasParaHover}
            onHoverAreaEditavel={setHoverAreaId}
            areasInteracao={ferramenta === "areas" || desenhandoEfeito ? {
              ativa: true,
              contornosSelecionaveis,
              onPressionar: areaPressionar,
              onMover: areaMover,
              onSoltar: areaSoltar,
              onCancelarGesto: areaCancelarGesto,
              onSelecionar: setAreaSelecionadaId,
              onCandidatoSelecao: (id: string) => { candidatoSelecaoRef.current = id; },
            } : null}
            areasAlcas={alcasAreas}
            onAreaAlcaMover={areaAlcaMover}
            onAreaAlcaSoltar={() => {}}
            onAreaAlcaCancelar={() => {}}
          />
        </div>

        {meuNaTela && (
          <DanoNaTela key={meuNaTela.id} campaignId={campaignId} tokenId={meuNaTela.id} revisao={`${tokenPorId.get(meuNaTela.id)?.revision ?? 0}:${tokenPorId.get(meuNaTela.id)?.pv ?? ""}:${trilha?.rodada ?? 0}`}
            centro={() => mundoParaTela(axialParaMundo(meuNaTela, TAM))}
            deOndeVeio={() => {
              const por = trilha?.participantes.find((x) => x.id === meuNaTela.id)?.estado.ferido?.por, t = por ? estadoCena?.tokens.find((x) => x.id === por) : null;
              return t ? mundoParaTela(axialParaMundo({ q: t.q + t.offsetQ, r: t.r + t.offsetR }, TAM)) : null;
            }} />
        )}

        {(ferramenta === "desenhar" || ferramenta === "texto") && (
          // Apresentação em `_shell/BarrasContextuais`; estado e regras de
          // permissão continuam aqui, resolvidos antes de descer.
          <BarraAnotar modo={ferramenta} onModo={trocarFerramenta} aoFechar={() => trocarFerramenta("interagir")}
            bloqueada={camadas.anotacoes.bloqueada} oculta={!camadas.anotacoes.visivel}
            temSelecao={anotacaoSelecionada !== null}
            podeEditarSelecao={anotacaoSelecionada === null || ehNarrador || anotacaoSelecionada.autorId === usuarioId}
            podeMudarPrivacidade={anotacaoSelecionada === null || anotacaoSelecionada.autorId === usuarioId}
            cor={anotacaoSelecionada?.cor ?? corAnotacao}
            onEscolherCor={(cor) => {
              setSeletorCorAberto(false);
              setCorAnotacao(cor);
              if (anotacaoSelecionada && (ehNarrador || anotacaoSelecionada.autorId === usuarioId)) void atualizarAnotacaoComHistorico(anotacaoSelecionada, { cor });
            }}
            seletorCorAberto={seletorCorAberto}
            onAlternarSeletorCor={() => {
              setCorRascunho(hexDaAnotacao(anotacaoSelecionada?.cor ?? corAnotacao));
              setSeletorCorAberto((aberto) => !aberto);
            }}
            corRascunho={corRascunho} onCorRascunho={setCorRascunho}
            onAplicarCorRascunho={() => {
              if (!corRascunho.startsWith("#") || !corAnotacaoValida(corRascunho)) return;
              const cor = corRascunho.toLowerCase() as CorAnotacao;
              setCorAnotacao(cor);
              setSeletorCorAberto(false);
              if (anotacaoSelecionada && (ehNarrador || anotacaoSelecionada.autorId === usuarioId)) void atualizarAnotacaoComHistorico(anotacaoSelecionada, { cor });
            }}
            medida={ferramenta === "desenhar"
              ? (anotacaoSelecionada?.tipo === "desenho" ? anotacaoSelecionada.espessura : espessuraAnotacao)
              : (anotacaoSelecionada?.tipo === "texto" ? anotacaoSelecionada.tamanho : tamanhoTexto)}
            onMedida={(n) => {
              if (ferramenta === "desenhar") {
                setEspessuraAnotacao(n);
                if (anotacaoSelecionada?.tipo === "desenho") void atualizarAnotacaoComHistorico(anotacaoSelecionada, { espessura: n });
              } else {
                setTamanhoTexto(n);
                if (anotacaoSelecionada?.tipo === "texto") void atualizarAnotacaoComHistorico(anotacaoSelecionada, { tamanho: n });
              }
            }}
            privada={anotacaoSelecionada?.privada ?? anotacaoPrivada}
            onPrivada={(privada) => {
              setAnotacaoPrivada(privada);
              if (anotacaoSelecionada && anotacaoSelecionada.privada !== privada)
                void atualizarAnotacaoComHistorico(anotacaoSelecionada, { privada });
            }}
            editandoTexto={ferramenta === "texto" && (pontoTextoPendente !== null || anotacaoSelecionada?.tipo === "texto")}
            podeEditarTexto={!camadas.anotacoes.bloqueada && (pontoTextoPendente !== null || anotacaoSelecionada === null || ehNarrador || anotacaoSelecionada.autorId === usuarioId)}
            textoRascunho={textoRascunho} onTextoRascunho={setTextoRascunho} textoRef={textoAnotacaoRef}
            onSalvarTexto={salvarTexto}
            onCancelarTexto={() => { setPontoTextoPendente(null); setAnotacaoSelecionadaId(null); }}
            onRemover={() => { if (anotacaoSelecionada) void removerAnotacaoComHistorico(anotacaoSelecionada); }}
            erro={anotacoesCena.erro} />
        )}

        {/* A cena, na peça do relógio, logo acima dele — ver "Pilha de
            contexto" em `tema-forja.css`. */}
          <div className="rv-contexto">
            {estadoCena && <span className="rv-contexto-modo" data-combate={!!trilha}>◆ {trilha ? "COMBATE" : "EXPLORAÇÃO"}</span>}
            {estadoCena && (ehNarrador ? (
              <div className="rv-contexto-linha">
              <button type="button" className="rv-tempo-chip rv-contexto-cena" data-janela-id="cenas"
                onClick={alternarCatalogoCenas}
                aria-haspopup="dialog" aria-expanded={painelCenasAberto}
                aria-label={`Cena ativa: ${estadoCena.cena.nome}${estadoCena.cena.mostrarNome ? "" : " (nome oculto para os jogadores)"}. Trocar de cena`}
                data-testid="cena-chip">
                <MapPin size={15} aria-hidden="true" />
                <span className="rv-tempo-chip-data">Cena</span>
                <span className="rv-tempo-chip-separador" aria-hidden="true" />
                <strong className="rv-contexto-cena__nome">{estadoCena.cena.nome}</strong>
                {!estadoCena.cena.mostrarNome && (
                  <EyeOff size={13} className="rv-contexto-cena__oculto" aria-hidden="true" />
                )}
                <ChevronDown size={14} className="rv-tempo-chip-seta" aria-hidden="true" />
              </button>
              {/* Visão por cena: o narrador liga onde quer que paredes e portas escondam o caminho. */}
              <button type="button" className="botao botao--neutro botao--m botao--sobre" aria-pressed={paredesCena.visaoLigada}
                ref={setChipVisao} aria-haspopup="menu" aria-expanded={menuVisaoAberto}
                aria-label={paredesCena.visaoLigada ? "Visão ligada nesta cena" : "Visão desligada nesta cena"}
                onClick={() => setMenuVisaoAberto((v) => !v)}
                data-testid="visao-chip">
                {paredesCena.visaoLigada ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
                Visão
              </button>
              <MenuAncorado ancora={chipVisao} aberto={menuVisaoAberto} onFechar={() => { setMenuVisaoAberto(false); setApontadoNoMenu(null); }}
                rotulo="Visão da cena" testId="visao-menu"
                itens={[
                  {
                    id: "ligar", rotulo: paredesCena.visaoLigada ? "Desligar a visão" : "Ligar a visão",
                    icone: paredesCena.visaoLigada ? <EyeOff size={14} /> : <Eye size={14} />,
                    dica: paredesCena.visaoLigada ? "Os jogadores voltam a ver o mapa inteiro." : "Cada jogador vê só o que os próprios personagens enxergam.",
                    onSelecionar: () => { setVerComoId(null); void paredesCena.definirVisao(!paredesCena.visaoLigada); },
                  },
                  // Ver como só existe com a visão ligada.
                  ...(paredesCena.visaoLigada ? [
                    { id: "quem-ve", rotulo: "Quem vê quem", icone: <ScanEye size={14} />, ligado: quemVeLigado, onSelecionar: alternarQuemVe,
                      dica: "Passe o mouse num inimigo para ver quem o enxerga, ou num personagem para ver o que ele enxerga. Só você vê." },
                    { id: "ultima-posicao", rotulo: "Última posição", icone: <Footprints size={14} />, ligado: atmosfera.ultimaPosicao, onSelecionar: alternarUltimaPosicao,
                      dica: "Quando um inimigo sai de vista, os jogadores veem uma marca onde ele foi visto pela última vez." },
                    { id: "tudo", rotulo: "Narrador", grupoAntes: "Ver como", selecionado: !verComoId, onSelecionar: () => setVerComoId(null) },
                    ...(estadoCena.tokens ?? []).filter((t) => t.lado === "pj").map((t) => ({
                      id: t.id, rotulo: t.nome, selecionado: verComoId === t.id, onSelecionar: () => setVerComoId(t.id),
                      onApontar: (dentro: boolean) => setApontadoNoMenu(dentro ? t.id : null),
                    })),
                    ...(paredesCena.explorado.size ? [{
                      id: "esquecer", rotulo: "Esquecer o explorado", grupoAntes: "Explorado",
                      icone: <RotateCcw size={14} />, onSelecionar: () => { void paredesCena.esquecerExplorado(); },
                      dica: `O que os jogadores já exploraram volta a ficar escuro${atmosfera.ultimaPosicao ? ", e as marcas de última posição somem" : ""}. Não dá para desfazer.`,
                    }] : []),
                  ] : []),
                  // Mapa já desenhado na imagem: os traços só mecanizam, sem aparecer.
                  ...(paredesCena.paredes.length ? [
                    {
                      id: "paredes-vista", rotulo: "À vista", grupoAntes: "Paredes no jogo", selecionado: paredesCena.paredesVisiveis,
                      onSelecionar: () => { void paredesCena.definirParedesVisiveis(true); },
                    },
                    {
                      id: "paredes-invisiveis", rotulo: "Invisíveis", selecionado: !paredesCena.paredesVisiveis,
                      onSelecionar: () => { void paredesCena.definirParedesVisiveis(false); },
                    },
                  ] : []),
                ]} />
              </div>
            ) : estadoCena.cena.mostrarNome && estadoCena.cena.nome && (
              /* Nome escondido: o servidor nem o manda (20261006220000),
                 então o jogador não tem chip para ver. */
              <p className="rv-tempo-chip rv-contexto-cena" data-estatico="true" data-testid="cena-chip">
                <MapPin size={15} aria-hidden="true" />
                <span className="rv-tempo-chip-data">Cena</span>
                <span className="rv-tempo-chip-separador" aria-hidden="true" />
                <strong className="rv-contexto-cena__nome">{estadoCena.cena.nome}</strong>
              </p>
            ))}
          </div>
        {verComo && (
          <button type="button" className="rv-vendo-como" onClick={() => setVerComoId(null)} data-testid="vendo-como">
            <Eye size={14} aria-hidden="true" />Vendo como <b>{verComo.nome}</b>
            <span className="rv-vendo-como__ap">· <kbd>Esc</kbd> volta</span>
          </button>
        )}
        {/* O relógio fica FORA de `.rv-contexto`: ela é posicionada, e
            a janela de Tempo e clima (absoluta, ancorada no palco) ficava
            presa à altura da pilha. */}
        <TempoDaCampanha campaignId={campaignId} ehNarrador={ehNarrador} />

        {/* Uma janela por vez: com um objeto aberto, a gaveta dá lugar à janela dele. */}
        {montarAtivo && !objetoAberto && (
          <GavetaMontar
            peca={pecaMontar}
            parede={{
              modo: modoTraco, onModo: setModoTraco, ima: imaParede, onIma: setImaParede,
              selecionada: paredeSelecionada,
              onBloqueia: (v) => { if (paredeSelecionada) void bloqueioParedeComHistorico(paredeSelecionada.id, v); },
              onRemover: () => { if (paredeSelecionada) void removerParedeComHistorico(paredeSelecionada.id); },
              largura: larguraVao, onLargura: setLarguraVao,
              aberturaSelecionada,
              onEstado: (estado) => { if (aberturaSelecionada) void editarAberturaComHistorico(aberturaSelecionada.id, { estado }); },
              onLarguraSelecionada: larguraDaAberturaSelecionada,
              onRemoverAbertura: () => { if (aberturaSelecionada) void removerAberturaComHistorico(aberturaSelecionada.id); },
            }}
            objeto={{
              pd: ajusteDoGesto ? ajusteDoGesto.pd : PRESETS_OBJETO[presetObjeto].pd,
              categoria: ajusteDoGesto ? ajusteDoGesto.categoria : PRESETS_OBJETO[presetObjeto].categoria,
              // De volta ao PD do preset, a categoria também é a dele.
              onPd: (pd) => setAjusteDoGesto(pd === PRESETS_OBJETO[presetObjeto].pd ? undefined : { pd, categoria: categoriaDoPd(pd) }),
              encaixar: encaixarObjetosNaGrade, onEncaixar: usaGrade ? setEncaixarObjetosNaGrade : undefined,
            }}
            conferir={{
              frestas, atual: frestaDaVez, onAtual: (i) => {
                setFrestaAtual(i);
                const f = frestas[i];
                if (f) centralizarCameraEmPonto(axialParaMundo({ q: (f.de.q + f.para.q) / 2, r: (f.de.r + f.para.r) / 2 }, TAM));
              },
              onIr: () => {
                const f = frestas[frestaDaVez];
                if (f) centralizarCameraEmPonto(axialParaMundo({ q: (f.de.q + f.para.q) / 2, r: (f.de.r + f.para.r) / 2 }, TAM));
              },
              onUnir: () => { void unirFrestaComHistorico(); },
              nomeDaParede: paredesCena.paredes.find((w) => w.id === frestas[frestaDaVez]?.paredeId)?.tipo === "grade" ? "Grade" : "Parede",
              planta: plantaLigada, onPlanta: () => setPlantaLigada((v) => !v),
              olho: olhoLigado, onOlho: () => { setOlhoLigado((v) => !v); setOlhoTeste(null); },
            }}
            onPeca={armarPeca}
            onCategoria={escolherCategoriaMontar}
            ancora={botaoMontarRef}
          />
        )}
        {objetoAberto && (
          <PainelObjetos
            presetObjeto={presetObjeto}
            onPresetObjeto={setPresetObjeto}
            encaixarNaGrade={encaixarObjetosNaGrade}
            onEncaixarNaGrade={usaGrade ? setEncaixarObjetosNaGrade : undefined}
            onAjusteDoGesto={setAjusteDoGesto}
            onFechadura={() => {
              const obj = estadoCena?.objetos.find(o => o.id === objetoSelecionadoId);
              if (obj) void interagirAbertura(obj.id, obj.trancada ? "destrancar" : "trancar");
            }}
            objetoSelecionado={estadoCena?.objetos.find((o) => o.id === objetoSelecionadoId) ?? null}
            onDesmarcar={() => setObjetoSelecionadoId(null)}
            rascunho={rascunhoEdicaoObjeto}
            onRascunho={(patch) => setRascunhoEdicaoObjeto((r) => (r ? patch(r) : r))}
            opaco={opacoEmEdicao} onOpaco={setOpacoEmEdicao}
            salvandoEdicao={salvandoEdicaoObjeto}
            onIniciarEdicao={() => iniciarEdicaoObjetoSelecionado()}
            onSalvarEdicao={salvarEdicaoObjeto}
            onCancelarEdicao={cancelarEdicaoObjeto}
            onAlternarTravamento={() => alternarTravamentoObjetoSelecionado()}
            deltaPd={deltaPdObjeto}
            onDeltaPd={setDeltaPdObjeto}
            aplicandoDano={aplicandoDanoObjeto}
            onAplicarDano={aplicarDanoObjetoSelecionado}
            onVirarEntulho={virarEntulhoObjetoSelecionado}
            excluindo={excluindoObjeto}
            onExcluir={() => { if (objetoSelecionadoId) void excluirObjeto(objetoSelecionadoId); }}
            onFechar={() => {
              if (objetoAbertoPeloMenu.current) trocarFerramenta("interagir");
              else { cancelarEdicaoObjeto(); setObjetoSelecionadoId(null); }
            }}
          />
        )}
        {envioCena && (
          <EnvioImagem
            titulo="IMAGEM NA CENA"
            canal="UPLOAD://CENA"
            forma="livre"
            arquivoInicial={envioCena.arquivo ?? null}
            erro={imgs.erro}
            rotuloUsar="COLOCAR NA CENA"
            onUsar={(arquivo) => imgs.prepararArquivo(arquivo, envioCena.ancora)}
            fechar={() => setEnvioCena(null)}
          />
        )}
        {/* Realce de "pode soltar aqui". Um alvo de drop invisível é um
            alvo que ninguém encontra. */}
        {arrastandoArquivo && (
          <div className="rv-arrastando-imagem" aria-hidden>
            <div className="rv-arrastando-imagem-caixa">
              <ImageUp size={28} />
              <span className="rv-arrastando-imagem-titulo">Solte para colocar na cena</span>
              <span className="rv-arrastando-imagem-sub">PNG, JPEG ou WebP</span>
            </div>
          </div>
        )}
        {imgs.pendente && (
          <ColocarImagem
            preparada={imgs.pendente.preparada}
            larguraCena={estadoCena?.cena.largura ?? 0}
            jaTemFundo={imgs.jaTemFundo}
            ocupado={imgs.ocupado}
            erro={imgs.erro}
            onConfirmar={(papel) => { void imgs.confirmarColocacao(papel); }}
            onCancelar={imgs.cancelarPendente}
          />
        )}
        {ferramenta === "medir" && (
          <BarraMedir
            modo={modoMedicao}
            onModo={setModoMedicao}
            resumo={resumoMedicao}
            dobras={resumoMedicao?.dobras ?? 0}
            permanentesNaCena={medicoes.length}
            permanentesQuePodeLimpar={medicoesQuePodeLimpar}
            limpando={limpandoMedicoes}
            onLimpar={limparMedicoes}
            onFechar={() => trocarFerramenta("interagir")}
          />
        )}
        {ferramenta === "dados" && (
          <PainelDados onFechar={() => trocarFerramenta("interagir")} campaignId={campaignId} personagemSugerido={personagemDoTokenSelecionado} />
        )}
        {ferramenta === "marcar" && (
          <BarraMarcar
            sinal={sinalMarca} onSinal={setSinalMarca}
            duracao={duracaoMarca} onDuracao={setDuracaoMarca}
            emCombate={trilha !== null}
            cor={corMarca} onCor={setCorMarca}
            texto={textoMarca} onTexto={setTextoMarca}
            privada={marcaPrivada} onPrivada={setMarcaPrivada}
            naCena={estadoCena?.marcas.length ?? 0}
            quePodeLimpar={marcasQuePossoApagar.length}
            limpando={limpandoMarcas}
            onLimpar={() => void limparMinhasMarcas()}
            ehNarrador={ehNarrador}
            onFechar={() => trocarFerramenta("interagir")}
          />
        )}
        {ferramenta === "areas" && faixaDeAreas}
        {ferramenta === "ambiente" && ehNarrador && (
          <FerramentaAmbiente clima={atmosfera.clima} aberto={painelAmbiente} pincel={efeitos.pincel} temSalas={climaCena.salas.length > 0}
            aoMudar={mudarClima} aoAbrir={abrirNoAmbiente} aoPincel={escolherPincel}>
            {barraDoEfeito ? (
              <div className="rv-area-compacta rv-area-compacta--efeito">
                {barraDoEfeito}
                {erroAreas && <p className="rv-area-compacta__erro" role="alert">{erroAreas}</p>}
              </div>
            ) : desenhandoEfeito && faixaDeAreas}
          </FerramentaAmbiente>
        )}
        {ferramenta === "luz" && ehNarrador && (
          <FerramentaLuz luz={luzCena} nomeDoToken={(id) => tokenPorId.get(id)?.nome ?? "token"} aoConcluirLinha={concluirLinhaDeLuz} />
        )}
        <EtiquetasDosEfeitos etiquetas={etiquetasDosEfeitos}
          onAbrir={abrirPelaEtiqueta}
          onTirar={(id) => { if (id === CENA_INTEIRA) efeitos.tirarDaCena(); else void excluirAreaHandler(id); }} />

        {/* Botões CONTEXTUAIS ao lado da própria geometria — o caminho
            principal de confirmar/descartar. MESMO comportamento
            editando uma área persistida: rótulos viram Salvar/
            Cancelar, e `onDescartar` usa `cancelarEdicaoArea` (sai da
            edição de vez), nunca `descartarArea` (que, em "editando",
            só restaura os últimos valores confirmados e continua
            editando — certo pro Esc no meio de um arrasto, errado pro
            botão "Cancelar"). Os atalhos de teclado continuam
            disponíveis durante a edição. */}
        {estadoCena ? (
          <PinosDeHandout campaignId={campaignId} sceneId={estadoCena.cena.id} pinos={pinosHandout.pinos} ehNarrador={ehNarrador}
            mundoParaTela={mundoParaTela} paraHex={paraHex} onMudou={() => void relerPinosHandout()} onErro={setErroAcao} />
        ) : null}
        {colocandoHandout && estadoCena ? (
          <ColocarHandout titulo={colocandoHandout.titulo} paraHex={paraHex} mundoParaTela={mundoParaTela}
            onColocar={colocarHandoutEm} onCancelar={cancelarColocarHandout} />
        ) : null}
        <HandoutsNaMesa campaignId={campaignId} ehNarrador={ehNarrador} />
        {(ferramenta === "areas" || estadoAreas.fase === "editando") && !barraDoEfeito && (
          <AcoesAreaFlutuantes
            ancoraTela={ancoraAcoesTela}
            onManter={() => { void manterAreaNaMesa(); }}
            onDescartar={estadoAreas.fase === "editando" ? cancelarEdicaoArea : descartarArea}
            persistindo={estadoAreas.fase === "persistindo"}
            erro={estadoAreas.fase === "erro" ? estadoAreas.mensagem : null}
            editando={estadoAreas.fase === "editando"}
            medida={paramsAreaCorrente ? reguaDosParametros(paramsAreaCorrente, TAM) : null}
            // Mesma autorização do Delete no teclado — o servidor
            // (`pode_editar_vtt_area`) continua sendo quem decide.
            onExcluir={(() => {
              if (estadoAreas.fase !== "editando") return undefined;
              const id = estadoAreas.areaId;
              const area = areaPorId.get(id);
              if (!area || !(ehNarrador || area.criadorId === usuarioId)) return undefined;
              return () => { void excluirAreaHandler(id); };
            })()}
          />
        )}

        {/* Atalho de edição rápida — direto no mapa, junto de CADA área
            candidata (seleção e hover são independentes: uma área
            selecionada e outra em hover mostram DOIS lápis, cada um na
            própria âncora). Só renderiza pra quem PODE editar — a
            ausência do botão É a própria política de visibilidade. */}
        {[...idsExibidosEdicaoRapida].map((id) => (
          <BotaoEdicaoRapidaArea
            key={id}
            posTela={posicoesEdicaoRapida.get(id) ?? null}
            areaId={id}
            onEditar={() => editarAreaRapido(id)}
            onInteragir={(ativo) => setIdBotaoComHover((cur) => (ativo ? id : (cur === id ? null : cur)))}
            onFoco={(ativo) => setIdBotaoComFoco((cur) => (ativo ? id : (cur === id ? null : cur)))}
          />
        ))}

        {/* TODO AVISO DA MESA sai aqui: no topo e por cima de tudo. A
            ordem é a da urgência: o que impede de jogar vem primeiro.
            As classes `rv-erro-acao` e o testid `aviso-palco` ficam
            porque os testes procuram por eles. */}
        <AvisosNoTopo>
          <AvisoSincronizacao />
          {mesaPausada && <AvisoDePausa />}
          {erroAcao && <Aviso tom="erro" className="rv-erro-acao" onFechar={() => setErroAcao(null)}>{erroAcao}</Aviso>}
          {/* A mesa mudou de cena sob os pés de quem está jogando: não
              é erro, é a narração acontecendo. */}
          {avisoPalco && <Aviso testId="aviso-palco" onFechar={() => setAvisoPalco(null)}>{avisoPalco}</Aviso>}
        </AvisosNoTopo>

        {/* Marcadores da campanha: a faixa desce para a base quando o
            HUD de rodadas ocupa o topo. */}
        <FaixaMarcadores
          marcadores={marcadores.marcadores}
          ehNarrador={ehNarrador}
          emCombate={trilha !== null}
          onAjustar={marcadores.ajustar}
          onRemover={marcadores.remover}
          removido={marcadores.removido}
          onDesfazerRemocao={marcadores.desfazerRemocao}
        />
        {ferramenta === "marcadores" && ehNarrador && (
          <PainelMarcadores
            onCriar={marcadores.criar}
            onFechar={() => trocarFerramenta("interagir")}
          />
        )}

        {estadoCena && (
          <MesaDeCombate key={trilha ? "combate" : "livre"} aquecer={radialTokenId ?? meuAgente}
            verRetrato={(id) => (tokenPorId.get(id)?.retrato ? () => setVendoRetratoDe(id) : undefined)} faz={agindoFora?.faz} onParar={() => setAgindoFora(null)}
            onComecar={(ids) => void naJanelaDoCombate(() => combate.comecar(ids, null, { defesaAutomatica: true, liberacaoAutomatica: !ajustesDaMesa.liberarUmAUm }))}
            canal={canalDaTroca} escolhaDoDado={escolhaDoDado} campaignId={campaignId} sceneId={estadoCena?.cena.id ?? null} podeComandar={podeAgirComToken} pedidoDeAtaque={pedidoDeAtaque} pedidoDeTela={pedidoDeTela} marcado={targets.meus.length === 1 ? targets.meus[0] : null} trilha={trilha ?? semCombate} narrador={ehNarrador} tokenPorId={tokenPorId} emAcao={emAcao} noCanto={cantoNoCombate}
            alvo={alvoDoMenu} onAlvo={trocarAlvoDoMenu} buscarCatalogos={buscarCatalogos}
            ferramentas={ferramentasNoTurno || faixaAcima}
            // Com uma faixa aberta a fileira fica escondida: o botão larga a ferramenta e fecha tudo.
            onFerramentas={() => { if (faixaAcima) trocarFerramenta("interagir"); setFerramentasNoTurno(!(ferramentasNoTurno || faixaAcima)); }} onMenu={abrirMenuPor}
            comandar={(c) => { if (trilha) combate.comandar(c); else if (ehDeEfeito(c) || valeSemCombate(c)) magiasFora.comandar(c); }} pelaFicha={combate.pelaFicha} voltarPara={combate.voltarPara}
            onUsarItem={(id, o, alvoId) => {
              const dono = tokenPorId.get(id)?.characterId;
              if (!dono || !consoleDaMesa) return;
              // Um de cada vez: a ficha só atende um pedido por vez.
              filaDeItens.current = filaDeItens.current.then(() => new Promise<void>((pronto) => {
                const fim = setTimeout(pronto, 30000);
                consoleDaMesa.abrirAcaoToken(dono, { tokenId: id, categoria: "item", opcaoId: o.opcaoId, semPa: !trilha, direto: { alvoId: alvoId === id ? null : alvoId, aoTerminar: (erro) => { clearTimeout(fim); if (erro) setErroAcao(erro); pronto(); } } });
              }));
            }}
            onUsar={(id, o, alvoId) => {
              const t = tokenPorId.get(id);
              if (alvoId && !targets.meus.includes(alvoId)) void targets.alternar(alvoId);
              if (t?.characterId) consoleDaMesa?.abrirAcaoToken(t.characterId, { tokenId: id, categoria: o.categoria, opcaoId: o.opcaoId, semPa: !trilha });
            }}
            onAbrirFicha={abrirFichaDoPersonagem} onAquecerFicha={() => consoleDaMesa?.aquecer()}
            onFocar={focarToken} onMenuDoToken={(id, clientX, clientY) => { const t = tokenPorId.get(id); if (t && temCartao(t, ehNarrador)) setMenuContextual({ clientX, clientY, tokenId: id, hex: t.pos }); }} onErro={setErroAcao}
            naTela={(p) => mundoParaTela(axialParaMundo(p, TAM))} paraPonto={paraHex} lugarDe={lugarDoToken} metrosAte={metrosDoToken} virarPara={virarPara}
            planejar={planejarNoCombate} mover={(id, c, forma) => onSoltarToken(id, c.rota, c.offset, undefined, c.trajeto, forma)}
            empurrar={(id, c) => {
              const mov = prepararMovimentoDeToken(id, c.rota, c.offset, c.trajeto);
              if (!mov) return;
              void mov.executar();
              executarComando({ rotulo: mov.rotulo, autorId: usuarioId ?? "", executar: async () => { await mov.executar(); }, desfazer: mov.desfazer });
            }}
            trocarDeLugar={(a, b) => {
              const [x, y] = [a, b].map((id) => estadoCenaRef.current?.tokens.find((t) => t.id === id));
              if (!x || !y) return;
              const ida = [[x, y], [y, x]].map(([de, ate]) => ({ tokenId: de.id, pontos: expandirRota([{ q: de.q, r: de.r }, { q: ate.q, r: ate.r }]), offset: { q: ate.offsetQ, r: ate.offsetR }, trajeto: [{ q: de.q + de.offsetQ, r: de.r + de.offsetR }, { q: ate.q + ate.offsetQ, r: ate.r + ate.offsetR }] }));
              const volta = ida.map((m, i) => ({ tokenId: m.tokenId, pontos: [...m.pontos].reverse(), offset: ida[1 - i].offset, trajeto: [...m.trajeto].reverse() }));
              void moverGrupoEAnimar(ida);
              executarComando({ rotulo: "trocar de lugar", autorId: usuarioId ?? "", executar: async () => { await moverGrupoEAnimar(ida); }, desfazer: async () => { await moverGrupoEAnimar(volta); } });
            }}
            objetos={objetosDoCombate} segmentos={segmentosVisao} segmentosDoAr={segmentosDoAr} portas={portasCena} usarPorta={(id, estado) => { void usarPorta(id, estado).then((r) => { if (!r.ok) setErroAcao(r.erro ?? "A porta não mudou."); }); }}
            dispositivos={tramaNaMesa.dispositivos} onAviso={setAvisoPalco} ataques={ataquesNoMapa} corpos={corposDoCombate} />
        )}

        {/* ── Token: recursos no canto, cartão e criação ── */}
        {!trilha && doCanto && recursosDoCanto.dados && (
          <div className="cbt cbt-mesa" data-junto-do-cartao="">
            <CartaoDeRecursos sente={!ehNarrador && doCanto.podeControlar} token={doCanto} dados={recursosDoCanto.dados} etiquetas={etiquetasDe(doCanto.id, semCombate.participantes.find((x) => x.id === doCanto.id)?.estado ?? ESTADO_LIMPO, 0, (id) => tokenPorId.get(id)?.nome ?? null)} onTirarEtiqueta={(e) => { if (e.tira && valeSemCombate(e.tira)) magiasFora.comandar(e.tira); }} efeitos={emQuem(magiasFora.efeitos, doCanto.id)} rodada={0} onEncerrar={(e) => magiasFora.comandar({ t: "tirarEfeito", efeitoId: e.id })} onSegmento={() => {}} onTirarFerimento={() => {}}
              corpo={{ ...ESTADO_LIMPO, cond: condicoesDe(doCanto, recursosDoCanto.dados) as Record<string, number> }} onMudar={recursosDoCanto.mudar} onAquecerFicha={consoleDaMesa ? () => consoleDaMesa.aquecer() : undefined}
              onAbrirFicha={doCanto.characterId && doCanto.podeControlar ? () => { fecharMenuContextual(); abrirFichaDoPersonagem(doCanto.characterId!); } : undefined} />
          </div>
        )}
        <div className="cbt cbt-frente">
          {tokenDoCartao && (() => {
            const t = tokenDoCartao, em = ondeNaTela(t.id) ?? { x: menuContextual!.clientX, y: menuContextual!.clientY, raio: 20 }, { characterId } = t;
            return (
              <CartaoDoToken key={`${t.id}${menuContextual!.editar ? "-editar" : ""}`} token={t} ancora={em} folga={em.raio} telaInicial={menuContextual!.editar ? "editar" : "menu"} grupos={gruposDoCartao(t)}
                condicoes={condicoesDoCartao} onCondicao={mandaNoCartao ? (slug, nivel) => mudarCondicaoDoToken(t.id, slug, nivel) : undefined}
                onRetrato={mandaNoCartao ? () => setRetratoDoToken({ id: t.id, enviando: false, erro: null }) : undefined} onVerRetrato={t.retrato ? () => setVendoRetratoDe(t.id) : undefined}
                onAbrirFicha={characterId && t.podeControlar ? () => abrirFichaDoPersonagem(characterId) : undefined}
                onAcoesRapidas={characterId && t.podeControlar && consoleDaMesa ? () => abrirRadial(t.id) : undefined}
                onAbrirNoCanto={characterId && t.podeControlar && consoleDaMesa && !fichaCompacta ? () => consoleDaMesa.abrir(characterId, undefined, true) : undefined}
                narrador={ehNarrador ? {
                  onEditar: (e) => editarCampos(t.id, e), onGirarForma: t.pegadaPersonalizada !== null || tamanhoTemOrientacaoVariavel(t.tamanho) ? () => void girarFormaDoToken(t.id) : undefined,
                  onCriarFicha: characterId ? undefined : () => void criarFichaDoTokenHandler(t.id), onCopiar: () => copiarPeloMenu([t.id]), teclasDeCopiar: teclasDe("C").join(" "),
                  onDuplicar: characterId ? undefined : () => duplicarTokens([t.id]), onRemover: () => setConfirmandoRemocao(t),
                } : undefined} onFechar={fecharMenuContextual} />
            );
          })()}
          {fluxoToken?.fase === "escolhendo" && (
            <ListaDeTokens botao='[data-janela-id="token"]' tokens={tokensApresentacao} onFechar={fecharGerenciador} onEditar={editarPelaLista}
              onNovo={() => { setSelecionadoId(null); setFluxoToken({ fase: "posicionando", novo: true, rascunho: naCamadaAtual(valoresPadraoNovoToken()), ancora: null, orientacao: 0 }); }} />
          )}
          {(fluxoToken?.fase === "posicionando" || fluxoToken?.fase === "nomeando") && fluxoToken.ancora && !arrastandoPersonagem && (() => {
            const { centro, raio } = corpoDoToken(fluxoToken.ancora, pegadaEfetiva({ categoria: fluxoToken.rascunho.tamanho, orientacao: fluxoToken.orientacao, pegadaPersonalizada: null }));
            const em = mundoParaTela(axialParaMundo(centro, TAM)), borda = mundoParaTela(axialParaMundo({ q: centro.q + raio, r: centro.r }, TAM));
            if (!em || !borda) return null;
            const r = Math.hypot(borda.x - em.x, borda.y - em.y), f = fluxoToken;
            return f.fase === "nomeando"
              ? <NomeNoMapa em={em} raio={r} onCancelar={fecharGerenciador} onConfirmar={(escrito) => { const nome = nomeLivre(escrito, nomesNaCena()); criarTokenEm({ ...f.rascunho, nome, sigla: sugerirSigla(nome) }, f.ancora, f.orientacao); }} />
              : <DicaDoLugar em={em} raio={r} nome={f.novo ? "Novo" : f.rascunho.nome} fim="Esc cancela" />;
          })()}
        </div>
        {retratoDoToken && tokenPorId.has(retratoDoToken.id) && (
          <EnvioImagem titulo="RETRATO DO TOKEN" canal="UPLOAD://RETRATO" forma="circulo" atual={tokenPorId.get(retratoDoToken.id)!.retrato} erro={retratoDoToken.erro} enviando={retratoDoToken.enviando} rotuloUsar="USAR NO TOKEN"
            onUsar={async (arquivo, recorte) => {
              const { id } = retratoDoToken;
              if (!recorte) return false;
              setRetratoDoToken({ id, enviando: true, erro: null });
              const erro = await prepararRetrato(arquivo, recorte).then((retratoArquivo) => (ehNarrador ? editarCampos(id, { retratoArquivo }) : enviarRetratoDoToken(id, tokenPorId.get(id)?.revision ?? 0, retratoArquivo).then(() => null))).catch((e: unknown) => (e instanceof Error ? e.message : "A imagem não subiu."));
              setRetratoDoToken((r) => (r?.id !== id ? r : erro ? { id, enviando: false, erro } : null));
              return !erro;
            }}
            fechar={() => setRetratoDoToken(null)} />
        )}

        {ferramenta === "rodadas" && ehNarrador && (
          <JanelaDoCombate tokens={tokensApresentacao} trilha={trilha} ocupado={trilhaOcupada}
            onComecar={(ids, surpreende, chaves) => void naJanelaDoCombate(() => combate.comecar(ids, surpreende, chaves))}
            onElenco={(id, entra) => combate.mudarElenco(entra ? { entram: [id] } : { saem: [id] })}
            onTregua={(ligar) => combate.comandar({ t: ligar ? "tregua" : "retomar" })}
            onChave={(qual, ligada) => combate.comandar({ t: "chave", qual, ligada })}
            onEncerrar={encerrarCombate} onFechar={() => trocarFerramenta("interagir")} />
        )}

        {vendoRetratoDe && (() => {
          const t = tokenPorId.get(vendoRetratoDe);
          if (!t?.retrato) return null;
          return (
            <VisualizadorImagem
              itens={[{ chave: t.id, nome: t.nome, det: "", src: retratoInteiro === undefined ? null : retratoInteiro ?? t.retrato, selo: "Retrato", cor: "#00d4ff" }]}
              chave={t.id}
              onTrocar={() => {}}
              onFechar={() => setVendoRetratoDe(null)}
              acoes={null}
            />
          );
        })()}

        {(() => {
          const o = cartaoObjeto && estadoCena?.objetos.find((x) => x.id === cartaoObjeto.id);
          return o && o.pd !== null && o.pdMax !== null ? (
            <CartaoObjeto
              key={o.id} nome={o.nome} pd={o.pd} pdMax={o.pdMax}
              podeEditar={ehNarrador} ancora={cartaoObjeto.ancora}
              onMudarPd={(delta) => mudarPdObjeto(o.id, delta)}
            />
          ) : null;
        })()}

        {!montarAtivo && acesso.camada}
        {!montarAtivo && pontosNaMesa.camada}
        {!montarAtivo && tramaNaMesa.camada}
        {/* Por cima do combate e da Trama: quem testa escolhe o dado antes de a ação valer. */}
        {escolhaDoDado.pergunta && <div className="cbt cbt-mesa cbt-escolha"><FaixaDoDado escolha={escolhaDoDado} pergunta={escolhaDoDado.pergunta} /></div>}

        {/* CATÁLOGO. `versaoExterna` é a revisão da cena ABERTA: quando
            ela muda, foi `set_vtt_scene_config` (renomear pela janela de
            Configurações, ou camadas) — e o cartão dela no catálogo
            acabou de ficar velho. Os movimentos de token não passam por
            ali, então isto não relê a cada gesto do mapa. */}
        {painelCenasAberto && ehNarrador && (
          <GerenciadorCenas
            campaignId={campaignId}
            cenaVistaId={estadoCena?.cena.id ?? null}
            palcoRevision={cenaApresentadaRef.current?.revision ?? null}
            cenaApresentadaId={cenaApresentadaRef.current?.sceneId ?? null}
            onCenaSaiuDeUso={aoCenaSairDeUso}
            // Duas origens de "o catálogo envelheceu": a config da cena
            // aberta (renomear/camadas) e o palco tendo andado. Somadas
            // num número só porque a reação é a mesma — reler.
            versaoExterna={(estadoCena?.cena.revision ?? 0) + versaoPalco}
            cenaVistaRevision={estadoCena?.cena.revision}
            versaoPalco={versaoPalco}
            onAbrir={abrirCena}
            /* O AVISO DE ENCOLHER veio da janela "Configurações da
               Cena", que saiu. Ele só existe pra cena ABERTA: contar
               peças fora da grade exige os tokens e objetos dela, e o
               cliente não carrega os das outras. `onMudarTamanho` é o
               que alimenta essa contagem — não mexe no mapa. */
            foraDaGrade={pecasForaDaGrade}
            onMudarTamanho={(largura, altura) => setTamanhoEmEdicao({ largura, altura })}
            /* A cena aberta muda de tamanho/grade SEM reler: a gaveta
               entrega a linha que a RPC devolveu, e o mapa redesenha no
               mesmo quadro. Reabrir não serviria — `trocarParaCena` sai
               na hora quando o id já é o que está aberto. */
            onCenaConfigurada={(cena) => setEstadoCena((e) => (
              e && e.cena.id === cena.id ? { ...e, cena } : e
            ))}
            onFechar={() => { setPainelCenasAberto(false); setTamanhoEmEdicao(null); }}
          />
        )}

        {/* Camadas é uma JANELA do palco, como as ferramentas — e
            precisa estar dentro dele: `ancoraPadraoJanela` devolve
            coordenadas RELATIVAS a `.rv-palco` (é onde `.rv-flutuante`
            se posiciona). Renderizada fora, a mesma conta punha a
            janela por cima da barra de ferramentas. */}
        <PainelCamadas
          aberto={painelCamadasAberto && ehNarrador} camadas={camadas}
          ordem={ordemCamadas} onReordenar={definirOrdemCamadas}
          onAlternarVisivel={alternarVisivelCamada} onAlternarBloqueio={alternarBloqueioCamada}
          erro={erroCamadas}
          onRestaurarPadrao={restaurarCamadasPadrao} onFechar={() => setPainelCamadasAberto(false)}
          botaoRef={botaoCamadasRef}
        />

        {/* Os dados caem AQUI — sobre o palco inteiro, não numa janela.
            `.rv-palco` já é `position: relative; overflow: hidden`, o
            recorte natural pro overlay: nunca vaza por cima da barra de
            ferramentas nem do painel lateral. */}
        <MesaDadosOverlay zoomMapa={zoom} canal={canalDeDados} onde={ondeNaTela} />
      </main>

      {/* ═══ DIREITA — painel da sessão (Chat/Personagens/Participantes/
           Bando/Compêndio). A moldura e as cinco abas vivem em
           `_painel/`; aqui só entra o que é do MAPA: a identidade do
           token selecionado (autoria do Chat) e o início do fluxo
           canônico de criação de token a partir de um personagem. ═══ */}
      <PainelVtt
        campaignId={campaignId}
        usuarioId={usuarioId}
        ehNarrador={ehNarrador}
        personagemDoTokenSelecionado={personagemDoTokenSelecionado}
        onAdicionarPersonagemACena={iniciarTokenDePersonagem}
        onAbrirCena={abrirCena}
        onArrastarPersonagem={(p) => {
          personagemArrastadoRef.current = p;
          // Fim do arrasto sem drop no mapa (soltou no painel, ou
          // cancelou com Esc): a prévia que o `dragover` acendeu não
          // pode ficar para trás.
          if (!p && fluxoTokenRef.current?.fase === "posicionando") setFluxoToken(null);
        }}
        onFocarToken={focarTokenPeloPainel}
        tokenDoPersonagem={tokenDoPersonagem}
        onAbaVisivel={setAbaPainel}
        abertoRef={painelAbertoRef}
        imagens={{
          biblioteca: imgs.biblioteca,
          carregando: imgs.carregandoBiblioteca,
          onCarregar: imgs.carregarBiblioteca,
          imagensCena: ehNarrador ? imgs.imagens : [],
          urls: imgs.urls,
          selecionadaCenaId: imgs.selecionadaId,
          onSelecionarCena: imgs.setSelecionadaId,
          ocupado: imgs.ocupado,
          erro: imgs.erro,
          onEnviarArquivo: (arquivo) => setEnvioCena({ arquivo, ancora: ancoraParaImagem() }),
          onAjustarMapa: ajustarMapaAImagem,
          onDesfazer: desfazer,
          onAjustar: (img, ajuste) => { void imgs.ajustar(img, ajuste); },
          onRemoverDaCena: removerImagem,
          onColocar: (img, papel) => {
            const centro = {
              q: Math.round((estadoCena?.cena.largura ?? 1) / 2) - 1,
              r: Math.round((estadoCena?.cena.altura ?? 1) / 2) - 1,
            };
            void imgs.colocarDaBiblioteca(img, papel, centro);
          },
          onExcluir: imgs.excluirDaBiblioteca,
          onUsarNoRetrato: tokenSelecionado?.podeControlar ? usarNoRetrato : null,
        }}
      />

      {!temCortina && cenaVisivelId !== cenaIdCamera && (
        <div className="rv-mesa-enquadramento mo-scope">
          <div className="mo-boot-stage mo-boot-stage--campaign" role="status" aria-label="Preparando mapa"><BootPanel label="Preparando mapa" variante="campaign-terminal" /></div>
        </div>
      )}

      <MenuContextual
        posicao={menuPorta ? { x: menuPorta.x, y: menuPorta.y } : null}
        alvo={(() => {
          const e = paredesCena.aberturas.find((a) => a.id === menuPorta?.id)?.estado;
          return e === "aberta" ? "Aberta" : e === "trancada" ? "Trancada" : e === "secreta" ? "Secreta" : "Fechada";
        })()}
        onFechar={() => setMenuPorta(null)}
        itens={(() => {
          const ab = paredesCena.aberturas.find((a) => a.id === menuPorta?.id);
          if (!ab) return [];
          const por = (estado: EstadoPorta) => () => { setMenuPorta(null); void usarPortaComHistorico(ab.id, estado).then((r) => { if (!r.ok) setErroAcao(r.erro ?? "A porta não mudou."); }); };
          const e = ab.estado ?? "fechada";
          return [
            e === "aberta"
              ? { id: "fechar", rotulo: "Fechar", icone: <DoorClosed size={14} />, onSelecionar: por("fechada") }
              : { id: "abrir", rotulo: "Abrir", icone: <DoorOpen size={14} />, onSelecionar: por("aberta") },
            e === "trancada"
              ? { id: "destrancar", rotulo: "Destrancar", icone: <Unlock size={14} />, onSelecionar: por("fechada"), separadorAntes: true }
              : { id: "trancar", rotulo: "Trancar", icone: <Lock size={14} />, onSelecionar: por("trancada"), separadorAntes: true },
            { id: "desafio", rotulo: "Desafio de Acesso", icone: <LockKeyhole size={14} />, onSelecionar: () => { setMenuPorta(null); acesso.abrirNarrador(ab.id); } },
            e === "secreta"
              // Revelada, a porta com desafio aparece trancada: destrancada, o desafio não valeria.
              ? { id: "revelar", rotulo: "Revelar aos jogadores", icone: <Eye size={14} />, onSelecionar: por(acesso.desafios.get(ab.id)?.superado === false ? "trancada" : "fechada") }
              : { id: "esconder", rotulo: "Esconder dos jogadores", icone: <EyeOff size={14} />, onSelecionar: por("secreta") },
          ];
        })()}
      />

      <MenuContextual
        posicao={menuContextual && !tokenDoCartao ? { x: menuContextual.clientX, y: menuContextual.clientY } : null}
        itens={itensMenuContextual()}
        onFechar={fecharMenuContextual}
        /* O cabeçalho diz QUAL token ou objeto; célula vazia não tem cabeçalho. */
        alvo={menuContextual
          ? (menuContextual.tokenId ? tokenPorId.get(menuContextual.tokenId)?.nome
            : estadoCena?.objetos.find((o) => o.id === menuContextual.objetoId)?.nome)
          : undefined}
      />

      {estadoCena && fluxoToken?.fase === "configurando" && (
        <GerenciadorToken
          aberto modo={fluxoToken.modo} valoresIniciais={fluxoToken.valoresIniciais}
          personagens={personagensNarrador}
          largura={estadoCena.cena.largura} altura={estadoCena.cena.altura} terrenoReal={terrenoReal}
          ocupadosPorOutros={ocupadosPorOutros}
          retratoAtual={(() => {
            const t = idTokenEmEdicao ? tokenPorId.get(idTokenEmEdicao) : null;
            return t && t.origemRetrato !== "endereco" ? t.retrato : null;
          })()}
          onConfirmarEdicao={confirmarEdicaoToken}
          onContinuarParaPosicionar={iniciarPosicionamento}
          onFechar={fecharGerenciador}
          onCriarFicha={fluxoToken.modo === "editar" && ehNarrador ? () => criarFichaDoTokenHandler(fluxoToken.tokenId) : undefined}
        />
      )}

      {/* A FAIXA DE POSICIONAMENTO SAIU. Ela narrava o gesto — "clique
          para confirmar, Esc para cancelar, Q/E para girar" — enquanto
          o mapa já mostrava o token na célula sob o ponteiro. A prévia
          É a instrução: ela diz o que vai ser posto e onde, que é tudo
          o que a frase dizia em palavras.

          Esc continua cancelando (o listener é global, nunca foi da
          faixa) e o clique continua confirmando no caminho do
          formulário. */}
      {/* O ERRO FICA. Ele não narra gesto nenhum: diz que o servidor
          recusou a criação, e sem ele a falha seria um token que
          simplesmente não aparece. */}
      {fluxoToken?.fase === "erro" && (
        <div className="rv-escolha-posicao" role="status" aria-live="polite" data-fase="erro">
          <span role="alert">{fluxoToken.mensagem} Escolha outra posição ou tente de novo.</span>
          <div className="rv-escolha-posicao-acoes">
            <button type="button" className="botao botao--neutro botao--ghost botao--m" onClick={voltarParaEditarToken}>Voltar para editar</button>
            <button type="button" className="botao botao--neutro botao--ghost botao--m" onClick={cancelarPosicionamento}>Cancelar (Esc)</button>
          </div>
        </div>
      )}

      {confirmandoRemocaoLote && (
        <div className="rv-modal-fundo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setConfirmandoRemocaoLote(null); }}>
          <CamadaModal fechar={() => setConfirmandoRemocaoLote(null)} className="rv-modal rv-modal--confirmar" role="alertdialog" aria-modal="true"
            aria-label={`Remover ${confirmandoRemocaoLote.length} tokens`} data-testid="vtt-confirmar-remocao-lote">
            <header className="rv-modal-cab">
              <h2>Remover {confirmandoRemocaoLote.length} tokens</h2>
              <button type="button" className="rv-modal-fechar" aria-label="Fechar" onClick={() => setConfirmandoRemocaoLote(null)}>×</button>
            </header>
            <div className="rv-modal-corpo">
              {/* Nomear quem sai: "remover 7 tokens" não deixa conferir
                  se a seleção é a que se pensava. */}
              <p>Remover da cena? Esta ação não pode ser desfeita.</p>
              <p className="rv-modal-lista">{confirmandoRemocaoLote.map((x) => x.nome).join(", ")}</p>
            </div>
            <footer className="rv-modal-rodape">
              <button type="button" className="botao botao--neutro botao--ghost botao--m" onClick={() => setConfirmandoRemocaoLote(null)}>Cancelar</button>
              <button type="button" className="botao botao--vermelho botao--outline botao--m" data-testid="vtt-confirmar-remocao-lote-ok"
                onClick={() => {
                  const ts = confirmandoRemocaoLote;
                  setConfirmandoRemocaoLote(null);
                  // Uma de cada vez: disparadas juntas, as remoções não
                  // surtiam efeito (ver a nota de ocultar/bloquear acima).
                  void (async () => { for (const x of ts) await removerTokenHandler(x.id); })();
                }}>
                Remover
              </button>
            </footer>
          </CamadaModal>
        </div>
      )}
      {confirmandoRemocao && (
        <div className="rv-modal-fundo" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setConfirmandoRemocao(null); }}>
          <CamadaModal fechar={() => setConfirmandoRemocao(null)} className="rv-modal rv-modal--confirmar" role="alertdialog" aria-modal="true" aria-label={`Remover ${confirmandoRemocao.nome}`}>
            <header className="rv-modal-cab">
              <h2>Remover token</h2>
              <button type="button" className="rv-modal-fechar" aria-label="Fechar" onClick={() => setConfirmandoRemocao(null)}>×</button>
            </header>
            <div className="rv-modal-corpo">
              <p>Remover <strong>{confirmandoRemocao.nome}</strong> da cena? Esta ação não pode ser desfeita.</p>
            </div>
            <footer className="rv-modal-rodape">
              <button type="button" className="botao botao--neutro botao--ghost botao--m" onClick={() => setConfirmandoRemocao(null)}>Cancelar</button>
              <button type="button" className="botao botao--vermelho botao--outline botao--m" onClick={() => { const t = confirmandoRemocao; setConfirmandoRemocao(null); removerTokenHandler(t.id); }}>
                Remover
              </button>
            </footer>
          </CamadaModal>
        </div>
      )}
    </div>
    </ProvedorJanelasFerramenta>
  );
}
