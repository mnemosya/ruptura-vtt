"use client";

/**
 * Personagens — DIRETÓRIO de documentos persistentes (estilo Actors
 * Directory do Foundry), nunca a lista de tokens da cena.
 *
 * O que entra na LINHA: `characters` da campanha que a conta pode ver
 * (narrador: os da campanha; jogador: os que controla — as MESMAS
 * consultas e permissões de sempre, ver `acoes/personagensPainel.ts`).
 * A linha continua deliberadamente pobre — nada de PV, condição, turno
 * ou "está na cena" nela. Um token criado a partir de um personagem é
 * uma INSTÂNCIA da cena; o documento continua aqui, intocado.
 *
 * Arrastar uma linha para o mapa inicia o fluxo CANÔNICO de criação de
 * token (`GerenciadorToken`/`criarTokenAction`, via
 * `onSoltarPersonagemNoMapa` em `VttClient.tsx`) — com fantasma,
 * validação de pegada/terreno/ocupação, giro por Q/E e mensagem de
 * erro. Não existe um segundo caminho de persistência de token.
 *
 * NENHUMA NAVEGAÇÃO. Clicar num personagem abre o Console DENTRO do
 * VTT (`janelas/ConsoleNoVtt.tsx`); "Configurar acesso" abre a janela
 * interna de acesso. O `useRouter` que existia aqui saiu: ele trocava
 * a URL, remontava a árvore e levava junto mapa, câmera e seleção.
 *
 * O hover/foco de uma linha AQUECE o Console (`precarregarConsole`) E
 * busca um RESUMO leve (`lerResumoPersonagemAction` — atributos,
 * PV/PE/Mana, condições ativas) pro dossiê da direita. O dossiê só
 * aparece na JANELA INTERNA larga (`@container pnaba`, ver
 * `painel.css`): na coluna estreita da mesa ele fica oculto de
 * propósito — hover não é gesto em touch, e a lista de pastas continua
 * sendo o conteúdo principal ali. O clique continua abrindo o Console
 * diretamente, em qualquer largura — o dossiê é pré-visualização, não
 * substitui a ficha completa.
 */

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  Copy,
  CopyPlus,
  FolderPlus,
  FolderOpen,
  Folder,
  KeyRound,
  MapPin,
  Minimize2,
  Pencil,
  Search,
  Trash2,
  Undo2,
  UserPlus,
  UserRound,
  Hammer,
} from "lucide-react";
import { MenuContextual, type ItemMenuContextual } from "../shell/MenuContextual";
import { BotaoAba, BuscaDiretorio, CabecalhoGrupo, LinhaDiretorio, RodapeAcoes } from "./Diretorio";
import { EsqueletoLista, EstadoCarregando, EstadoErro, EstadoVazio } from "./Estados";
import { BotaoTecnico, SecaoDossie } from "./ui/primitivas";
import { PedidosEntrada } from "./PedidosEntrada";
import {
  MIME_PASTA_ARRASTADA,
  MIME_PERSONAGEM_ARRASTADO,
  contarEntradas,
  montarArvore,
  serializarPersonagemArrastado,
  siglaDoNome,
  type NoDiretorio,
  type Ordenacao,
  type PersonagemArrastado,
} from "./personagensModelo";
import { lerDaMesa } from "../leituras/lerDaMesa";
import {
  arquivarPersonagemPainelAction,
  devolverPersonagemAoJogadorAction,
  criarPastaAction,
  criarPersonagemPainelAction,
  criarMeuPersonagemAction,
  trazerPersonagemAction,
  duplicarPersonagemPainelAction,
  moverPersonagemParaPastaAction,
  removerPastaAction,
  renomearPastaAction,
  reordenarPastasAction,
  reordenarPersonagensAction,
  renomearPersonagemPainelAction,
  restaurarPersonagemPainelAction,
  type DiretorioPersonagens,
  type EntradaDiretorio,
  type ResumoPersonagem,
} from "./acoes/personagensPainel";
import { adiantarAvatar, conhecerAvatar } from "@/features/ficha/console/avatarEmMemoria";
import { lembrarClasse } from "@/features/ficha/console/classeEmMemoria";
import { useRolagemVelada } from "../shell/useRolagemVelada";
import { useJanelasDaMesa } from "../shell/JanelasDaMesa";
import { useAjustesDaMesa } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { comecarLeitura, dadosDoEstado, falharLeitura, type EstadoAba } from "./tipos";
import { avisar } from "@/components/ui/avisos";
import type { ResultadoPainel } from "./acoes/comum";
import { DialogoConfirmar, DialogoTexto } from "./ui/Dialogo";
import { JanelaTrazerPersonagem } from "./JanelaTrazerPersonagem";


/** Lista mais velha que isto é relida ao abrir a aba — com a antiga na tela enquanto a nova vem. */
const VALIDADE_LISTA_MS = 60 * 1000;

/** Por rota, e não por Server Action: ver `api/campaigns/[campaignId]/personagens`. */
async function buscarDiretorio(campaignId: string, comArquivados: boolean): Promise<ResultadoPainel<DiretorioPersonagens>> {
  try {
    const r = await fetch(`/api/campaigns/${campaignId}/personagens${comArquivados ? "?arquivados=1" : ""}`);
    if (!r.ok) return { ok: false, erro: "Falha ao carregar o diretório." };
    return (await r.json()) as ResultadoPainel<DiretorioPersonagens>;
  } catch {
    return { ok: false, erro: "Falha de rede ao carregar o diretório." };
  }
}

/**
 * A "imagem de arrasto" vazia — 1×1 transparente.
 *
 * Criada uma vez e no MÓDULO porque `setDragImage` exige um elemento já
 * carregado no instante do `dragstart`: um `<img>` criado ali na hora
 * ainda não decodificou, e o navegador cai de volta na miniatura
 * padrão. Fora do navegador (SSR) não existe `Image`, daí a guarda.
 */
const IMAGEM_ARRASTO_VAZIA = (() => {
  if (typeof window === "undefined") return undefined as unknown as HTMLImageElement;
  const img = new Image();
  img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  return img;
})();

export function PersonagensTab({
  campaignId,
  revisao = 0,
  visivel,
  ehNarrador,
  onAdicionarACena,
  onArrastarPersonagem,
  onAbrirConsole,
  onAbrirNoCanto,
  onConfigurarAcesso,
  onPrecarregarConsole,
  onAbrirJanela,
  fixtureVisual,
}: {
  campaignId: string;
  /** Sinal de criação/conclusão para reler o diretório sem recarregar a página. */
  revisao?: number;
  visivel: boolean;
  ehNarrador: boolean;
  /** Abre o Console do Personagem numa janela interna — nunca navega. */
  onAbrirConsole: (characterId: string) => void;
  onAbrirNoCanto?: (characterId: string) => void;
  /** Abre a janela interna de acesso (conceder/remover controle). */
  onConfigurarAcesso: (characterId: string) => void;
  /** Aquecimento no hover/foco. */
  onPrecarregarConsole: () => void;
  /** Cria um token vinculado a este personagem pelo fluxo canônico (posicionamento no mapa). */
  onAdicionarACena: (p: PersonagemArrastado) => void;
  /**
   * Avisa o MAPA de quem está sendo arrastado (e `null` ao terminar).
   * Durante o `dragover` o navegador não deixa ler o `dataTransfer` —
   * só os tipos —, então a prévia do token no mapa depende de a carga
   * chegar por este caminho.
   */
  onArrastarPersonagem?: (p: PersonagemArrastado | null) => void;
  /** Abre Personagens completo em JANELA INTERNA. `undefined` quando ESTA instância já é a janela. */
  onAbrirJanela?: () => void;
  /**
   * Dados prontos, só para a galeria visual em `/dev/estilos` — nunca
   * usado pela mesa real: sem ele, a única forma de ver esta aba fora de
   * uma campanha seria o estado de erro.
   */
  fixtureVisual?: DiretorioPersonagens;
}) {
  const [estado, setEstado] = useState<EstadoAba<DiretorioPersonagens>>({ fase: "ocioso" });
  const [consulta, setConsulta] = useState("");
  // A ordem é sempre a manual (arrastar); sem ela, a de criação.
  const [ordenacao, setOrdenacao] = useState<Ordenacao>("manual");
  const [incluirArquivados, setIncluirArquivados] = useState(false);
  /* O degradê nas pontas da lista — a coluna é alta e a rolagem passa
     despercebida sem ele. Ver `useRolagemVelada`. */
  const veuDaLista = useRolagemVelada<HTMLDivElement>();
  /** Pasta sendo arrastada, e a irmã sob o cursor. */
  const [pastaArrastada, setPastaArrastada] = useState<string | null>(null);
  const [pastaSobre, setPastaSobre] = useState<string | null>(null);
  /**
   * O CONTAINER sob o cursor durante um arrasto — `"__raiz__"` ou o id
   * da pasta.
   *
   * O realce é do container, e não do cartão sob o cursor, porque é ele
   * que responde a pergunta do gesto: "onde isto vai parar?". Acender
   * um personagem específico dizia outra coisa, e uma coisa que não
   * existe — que o arrastado entraria DENTRO daquele personagem.
   */
  const [containerSobre, setContainerSobre] = useState<string | null>(null);
  /**
   * A PRÉVIA QUE ACOMPANHA O CURSOR dentro do painel.
   *
   * O arrasto desliga a miniatura do navegador (`setDragImage` com um
   * gif 1×1) porque sobre o MAPA ela ficava colada no cursor em cima da
   * prévia do token — duas imagens do mesmo gesto. Só que
   * `setDragImage` vale pro arrasto inteiro e não pode ser trocado no
   * meio, então desligá-la pro mapa apagou também a de DENTRO da lista,
   * onde ela era a única coisa dizendo o que estava sendo levado.
   *
   * Esta é a mesma imagem, desenhada por nós: aparece enquanto o cursor
   * está no painel e some quando ele sai — que é exatamente onde a
   * prévia do mapa assume.
   */
  const [cartaoArrastado, setCartaoArrastado] = useState<(PersonagemArrastado & { avatarUrl?: string | null }) | null>(null);
  const [posicaoArrasto, setPosicaoArrasto] = useState<{ x: number; y: number } | null>(null);

  /**
   * ONDE ESTÁ O CURSOR durante o arrasto.
   *
   * `dragover` no DOCUMENTO, e não `drag` no elemento: o `drag` do
   * arrastado devolve coordenadas zeradas em alguns navegadores no fim
   * do gesto, e não diz nada sobre o que está POR BAIXO. O
   * `dragover` diz as duas coisas — e é ele que revela quando o cursor
   * saiu do painel e entrou no mapa, que é o momento de a prévia daqui
   * sair de cena e a de lá assumir.
   */
  useEffect(() => {
    if (!cartaoArrastado) return;
    const mover = (e: DragEvent) => {
      const alvo = e.target as HTMLElement | null;
      const noPainel = Boolean(alvo?.closest?.(".rv-painel"));
      setPosicaoArrasto(noPainel ? { x: e.clientX, y: e.clientY } : null);
    };
    const encerrar = () => { setCartaoArrastado(null); setPosicaoArrasto(null); };
    document.addEventListener("dragover", mover);
    document.addEventListener("drop", encerrar);
    document.addEventListener("dragend", encerrar);
    return () => {
      document.removeEventListener("dragover", mover);
      document.removeEventListener("drop", encerrar);
      document.removeEventListener("dragend", encerrar);
    };
  }, [cartaoArrastado]);
  /**
   * O cartão ANTES do qual o arrastado vai entrar.
   *
   * O container responde "onde vai parar"; isto responde "em que
   * lugar da fila". Sem os dois, soltar no meio de uma lista de quinze
   * era uma aposta — dava pra saber que ia pra raiz, não em que linha.
   * Vale igual dentro da pasta e fora dela, porque a fila é a mesma
   * ideia nos dois lugares.
   */
  const [linhaAlvo, setLinhaAlvo] = useState<string | null>(null);
  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; itens: ItemMenuContextual[] } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /**
   * Pedidos de texto e confirmações vivem em ESTADO, não em
   * `window.prompt`/`window.confirm`: os nativos são popup do sistema
   * operacional e bloqueiam a thread (congelando mapa e Realtime).
   */
  const [pedido, setPedido] = useState<{
    titulo: string;
    rotulo: string;
    valorInicial?: string;
    marcacao?: { rotulo: string };
    onConfirmar: (valor: string, marcado: boolean) => void;
  } | null>(null);
  const [confirmacao, setConfirmacao] = useState<{ titulo: string; mensagem: string; rotulo: string; onConfirmar: () => void } | null>(null);
  const [trazendo, setTrazendo] = useState(false);
  /** Só a leitura mais nova escreve: por rota, as respostas podem chegar fora de ordem. */
  const leituraRef = useRef(0);
  const emVooRef = useRef(false);
  /** Quando a lista na tela chegou; 0 = nunca, falhou ou mudou desde então. */
  const lidaEmRef = useRef(0);

  // ── Prévia do dossiê (só aparece na janela larga; ver `painel.css`) ──
  // Cache DA SESSÃO por personagem: o que já veio aparece na hora, e o
  // servidor é consultado de novo por trás. Sem a segunda parte, PV e
  // condições ficavam parados no valor do primeiro hover a sessão toda.
  const [previaId, setPreviaId] = useState<string | null>(null);
  const [previaEstado, setPreviaEstado] = useState<EstadoAba<ResumoPersonagem>>({ fase: "ocioso" });
  const previaCacheRef = useRef(new Map<string, ResumoPersonagem>());
  const previaSeqRef = useRef(0);

  const previsualizar = useCallback((characterId: string) => {
    setPreviaId(characterId);
    const emCache = previaCacheRef.current.get(characterId);
    const seq = ++previaSeqRef.current;
    if (emCache) setPreviaEstado({ fase: "pronto", dados: emCache });
    else setPreviaEstado((e) => comecarLeitura(e));
    // Pela rota: como action, passar o mouse na lista atrasava a ficha clicada.
    lerDaMesa(campaignId, "resumo", characterId)
      .then((r) => {
        // Hover andou pra outro personagem antes desta resposta chegar —
        // uma prévia mais lenta nunca pode sobrescrever a mais recente.
        if (seq !== previaSeqRef.current) return;
        if (r.ok && r.dados) {
          previaCacheRef.current.set(characterId, r.dados);
          setPreviaEstado({ fase: "pronto", dados: r.dados });
        } else if (!emCache) {
          // Com resumo guardado na tela, uma conferência que falha não o troca por erro.
          setPreviaEstado((e) => falharLeitura(e, r.erro ?? "Falha ao carregar o resumo."));
        }
      })
      .catch(() => {
        if (seq !== previaSeqRef.current || emCache) return;
        setPreviaEstado((e) => falharLeitura(e, "Falha ao carregar o resumo."));
      });
  }, [campaignId]);

  const encerrarPrevisualizacao = useCallback(() => {
    /* Invalida também uma resposta ainda em voo: sair do cartão não
       pode deixar uma leitura lenta reacender a prévia que acabou. */
    previaSeqRef.current += 1;
    setPreviaId(null);
    setPreviaEstado({ fase: "ocioso" });
  }, []);

  const previaAtual = dadosDoEstado(previaEstado);

  const carregar = useCallback(
    async (comArquivados: boolean) => {
      if (fixtureVisual) { setEstado({ fase: "pronto", dados: fixtureVisual }); return; }
      setEstado((e) => comecarLeitura(e));
      const leitura = ++leituraRef.current;
      emVooRef.current = true;
      const r = await buscarDiretorio(campaignId, comArquivados);
      if (leitura !== leituraRef.current) return;
      emVooRef.current = false;
      lidaEmRef.current = r.ok ? Date.now() : 0;
      for (const p of r.dados?.entradas ?? []) {
        if (p.classe !== undefined) lembrarClasse(p.characterId, p.classe);
        conhecerAvatar(p.characterId, p.avatarImageId, p.avatarUrl);
      }
      setEstado((e) => (r.ok && r.dados ? { fase: "pronto", dados: r.dados } : falharLeitura(e, r.erro ?? "Falha ao carregar o diretório.")));
    },
    [campaignId, fixtureVisual],
  );

  // Adiantada: a lista (e os retratos dela) já vem quando a mesa abre,
  // para a aba aparecer pronta no primeiro clique.
  useEffect(() => {
    if (!emVooRef.current && !lidaEmRef.current) void carregar(false);
  }, [carregar]);

  useEffect(() => {
    if (!visivel || emVooRef.current || Date.now() - lidaEmRef.current < VALIDADE_LISTA_MS) return;
    void carregar(incluirArquivados);
  }, [visivel, carregar, incluirArquivados]);

  useEffect(() => {
    if (!visivel) return;
    function aoFocar() {
      void carregar(incluirArquivados);
    }
    window.addEventListener("focus", aoFocar);
    return () => window.removeEventListener("focus", aoFocar);
  }, [visivel, carregar, incluirArquivados]);

  // Mudou com a aba fechada: só marca como velha, e ela relê ao abrir.
  const revisaoAnteriorRef = useRef(revisao);
  useEffect(() => {
    if (revisaoAnteriorRef.current === revisao) return;
    revisaoAnteriorRef.current = revisao;
    if (visivel) void carregar(incluirArquivados);
    else { leituraRef.current++; emVooRef.current = false; lidaEmRef.current = 0; }
  }, [revisao, visivel, carregar, incluirArquivados]);

  const dados = dadosDoEstado(estado);
  const arvore = useMemo<NoDiretorio | null>(
    () =>
      dados
        ? montarArvore({ pastas: dados.pastas, entradas: dados.entradas, consulta, ordenacao, incluirArquivados })
        : null,
    [dados, consulta, ordenacao, incluirArquivados],
  );


  const podeAdministrar = !!dados?.podeAdministrar && ehNarrador;
  // Configurações da mesa: o jogador cria e traz personagem só se a campanha deixar.
  const { ajustes } = useAjustesDaMesa();
  const podeCriar = ehNarrador || ajustes.quemCria === "todos";
  const podeTrazer = ehNarrador || ajustes.aceitaTrazidos;
  const podeCriarPersonagem = (podeAdministrar || !ehNarrador) && (podeCriar || podeTrazer);
  const janelas = useJanelasDaMesa();



  /**
   * Devolve o resultado em vez de engoli-lo: quem cria precisa do id
   * para mostrar o que acabou de criar — sem isso o personagem novo
   * caía na lista e o narrador tinha de procurá-lo.
   */
  async function executar<T>(acao: () => Promise<{ ok: boolean; erro?: string; dados?: T }>) {
    setOcupado(true);
    try {
      const r = await acao();
      if (!r.ok) {
        // Recusa não é falha de leitura: a lista continua na tela e a frase sai no topo.
        avisar(r.erro ?? "A operação foi recusada.");
        return null;
      }
      await carregar(incluirArquivados);
      return r.dados ?? null;
    } finally {
      setOcupado(false);
    }
  }

  function abrirAssistente() {
    janelas.abrir("novo-personagem");
  }

  function pedirPersonagemEmBranco() {
    setPedido({
      titulo: "Novo personagem",
      rotulo: "Nome",
      marcacao: podeAdministrar ? { rotulo: "É um PN (personagem do narrador)" } : undefined,
      onConfirmar: async (nome, ehPn) => {
        const criado = await executar(() =>
          podeAdministrar
            ? criarPersonagemPainelAction(campaignId, nome, ehPn ? "pn" : "jogador")
            : criarMeuPersonagemAction(campaignId, nome),
        );
        if (criado?.id) setPreviaId(criado.id);
      },
    });
  }

  /** "Trazer existente": a janela devolve o erro para mostrar no próprio rodapé. */
  async function trazerPersonagem(characterId: string): Promise<string | null> {
    const r = await trazerPersonagemAction(campaignId, characterId);
    if (!r.ok) return r.erro ?? "Falha ao trazer o personagem.";
    await carregar(incluirArquivados);
    if (r.dados?.id) setPreviaId(r.dados.id);
    return null;
  }

  function menuDaEntrada(e: React.MouseEvent, entrada: EntradaDiretorio) {
    e.preventDefault();
    e.stopPropagation();
    const itens: ItemMenuContextual[] = [
      { id: "abrir", rotulo: "Abrir ficha", icone: <UserRound size={14} />, onSelecionar: () => onAbrirConsole(entrada.characterId) },
    ];
    if (onAbrirNoCanto) {
      itens.push({ id: "abrir-no-canto", rotulo: "Abrir no canto", icone: <Minimize2 size={14} />, onSelecionar: () => onAbrirNoCanto(entrada.characterId) });
    }
    if (podeAdministrar && !entrada.arquivado) {
      itens.push(
        {
          id: "cena",
          rotulo: "Adicionar à cena",
          icone: <MapPin size={14} />,
          separadorAntes: true,
          onSelecionar: () =>
            onAdicionarACena({
              characterId: entrada.characterId,
              nome: entrada.nome,
              sigla: siglaDoNome(entrada.nome),
              tipo: entrada.tipo,
            }),
        },
        {
          id: "renomear",
          rotulo: "Renomear",
          icone: <Pencil size={14} />,
          separadorAntes: true,
          onSelecionar: () =>
            setPedido({
              titulo: "Renomear personagem",
              rotulo: "Novo nome",
              valorInicial: entrada.nome,
              onConfirmar: (novo) => {
                if (novo === entrada.nome) return;
                executar(() => renomearPersonagemPainelAction(campaignId, entrada.characterId, novo));
              },
            }),
        },
        {
          id: "duplicar",
          rotulo: "Duplicar",
          icone: <Copy size={14} />,
          onSelecionar: () => executar(() => duplicarPersonagemPainelAction(campaignId, entrada.characterId)),
        },
        {
          id: "raiz",
          rotulo: "Mover para a raiz",
          icone: <FolderOpen size={14} />,
          desabilitado: entrada.pastaId === null,
          dica: entrada.pastaId === null ? "Já está na raiz do diretório." : undefined,
          onSelecionar: () => executar(() => moverPersonagemParaPastaAction(campaignId, entrada.characterId, null)),
        },
        {
          id: "acesso",
          rotulo: "Permissões",
          icone: <KeyRound size={14} />,
          separadorAntes: true,
          dica: "Abre a janela de acesso — conceder ou remover controle, sem sair da Mesa.",
          onSelecionar: () => onConfigurarAcesso(entrada.characterId),
        },
        ...(entrada.tipo === "jogador"
          ? [{
              id: "devolver",
              rotulo: "Devolver ao jogador",
              icone: <Undo2 size={14} />,
              separadorAntes: true,
              dica: "Tira o personagem da campanha. Ele volta para a lista \"Sem campanha\" do jogador.",
              onSelecionar: () =>
                setConfirmacao({
                  titulo: "Devolver ao jogador",
                  mensagem: `Tirar "${entrada.nome}" da campanha? Ele volta para a página Personagens do jogador, que pode enviá-lo de novo depois.`,
                  rotulo: "Devolver",
                  onConfirmar: () => executar(() => devolverPersonagemAoJogadorAction(campaignId, entrada.characterId)),
                }),
            } satisfies ItemMenuContextual]
          : []),
        {
          id: "arquivar",
          rotulo: "Arquivar",
          icone: <Archive size={14} />,
          perigoso: true,
          separadorAntes: true,
          onSelecionar: () =>
            setConfirmacao({
              titulo: "Arquivar personagem",
              mensagem: `Arquivar "${entrada.nome}"? Ele sai do diretório normal, mas nada é apagado — dá para restaurar pelo filtro de arquivados.`,
              rotulo: "Arquivar",
              onConfirmar: () => executar(() => arquivarPersonagemPainelAction(campaignId, entrada.characterId)),
            }),
        },
      );
    }
    if (podeAdministrar && entrada.arquivado) {
      itens.push({
        id: "restaurar",
        rotulo: "Restaurar",
        icone: <ArchiveRestore size={14} />,
        separadorAntes: true,
        onSelecionar: () => executar(() => restaurarPersonagemPainelAction(campaignId, entrada.characterId)),
      });
    }
    setMenu({ x: e.clientX, y: e.clientY, itens });
  }

  function menuDaPasta(e: React.MouseEvent, pastaId: string, nome: string) {
    if (!podeAdministrar) return;
    e.preventDefault();
    e.stopPropagation();
    setMenu({
      x: e.clientX,
      y: e.clientY,
      itens: [
        {
          id: "renomear",
          rotulo: "Renomear pasta",
          icone: <Pencil size={14} />,
          onSelecionar: () =>
            setPedido({
              titulo: "Renomear pasta",
              rotulo: "Novo nome",
              valorInicial: nome,
              onConfirmar: (novo) => {
                if (novo === nome) return;
                executar(() => renomearPastaAction(campaignId, pastaId, novo));
              },
            }),
        },
        {
          id: "subpasta",
          rotulo: "Nova subpasta",
          icone: <FolderPlus size={14} />,
          onSelecionar: () =>
            setPedido({
              titulo: "Nova subpasta",
              rotulo: "Nome da subpasta",
              onConfirmar: (nomeNovo) => executar(() => criarPastaAction(campaignId, nomeNovo, pastaId)),
            }),
        },
        {
          id: "remover",
          rotulo: "Remover pasta",
          icone: <Trash2 size={14} />,
          perigoso: true,
          separadorAntes: true,
          dica: "Os personagens voltam para a raiz — nenhum é apagado.",
          onSelecionar: () =>
            setConfirmacao({
              titulo: "Remover pasta",
              mensagem: `Remover a pasta "${nome}"? Os personagens dela voltam para a raiz — nenhum é apagado.`,
              rotulo: "Remover pasta",
              onConfirmar: () => executar(() => removerPastaAction(campaignId, pastaId)),
            }),
        },
      ],
    });
  }

  function alternarPasta(id: string) {
    setRecolhidas((s) => {
      const proximo = new Set(s);
      if (proximo.has(id)) proximo.delete(id);
      else proximo.add(id);
      return proximo;
    });
  }

  /**
   * A SEQUÊNCIA COMBINADA de um nó: pastas e personagens numa fila só,
   * ordenados pela `posicao` que cada um guarda.
   *
   * Antes as pastas eram desenhadas DEPOIS de todas as entradas, como
   * dois blocos. Isso não é uma escolha de layout, é uma limitação que
   * vazava pro gesto: a pasta ficava presa no fim da lista e arrastá-la
   * pra cima era impossível — não havia posição acima dos cartões pra
   * ela ocupar.
   *
   * Os dois `posicao` vivem em tabelas diferentes
   * (`campaign_character_folders` e `campaign_character_placements`) e
   * não conhecem um ao outro. O que os junta é serem escritos SEMPRE
   * com o índice da fila combinada — quem reordena grava os dois lados,
   * então a fila que a tela mostra é a fila que o banco guarda. Empate
   * resolve com a pasta antes, por ser container.
   *
   * Só vale na ordem MANUAL: em A–Z o alfabeto manda e pastas voltam a
   * vir primeiro, que é o agrupamento que se espera de uma lista
   * alfabética.
   */
  type ItemDoNo =
    | { tipo: "pasta"; posicao: number; pasta: NoDiretorio }
    | { tipo: "entrada"; posicao: number; entrada: EntradaDiretorio };

  function filhosDoNo(no: NoDiretorio): ItemDoNo[] {
    const pastas: ItemDoNo[] = no.subpastas.map((sub) => ({
      tipo: "pasta" as const, posicao: sub.pasta?.posicao ?? 0, pasta: sub,
    }));
    const entradas: ItemDoNo[] = no.entradas.map((e) => ({
      tipo: "entrada" as const, posicao: e.posicao ?? 0, entrada: e,
    }));
    if (ordenacao !== "manual") return [...pastas, ...entradas];
    return [...pastas, ...entradas].sort((a, b) =>
      a.posicao !== b.posicao ? a.posicao - b.posicao : (a.tipo === "pasta" ? -1 : 1),
    );
  }

  /**
   * Grava a fila combinada: cada item recebe o índice dela, pastas por
   * uma ação e personagens por outra. Duas escritas, uma ordem só.
   */
  async function gravarFila(no: NoDiretorio, fila: ItemDoNo[]) {
    const pastaDoNo = no.pasta?.id ?? null;
    const pastas: { pastaId: string; posicao: number }[] = [];
    const entradas: { characterId: string; pastaId: string | null; posicao: number }[] = [];
    fila.forEach((item, i) => {
      if (item.tipo === "pasta") {
        if (item.pasta.pasta) pastas.push({ pastaId: item.pasta.pasta.id, posicao: i });
      } else {
        entradas.push({ characterId: item.entrada.characterId, pastaId: pastaDoNo, posicao: i });
      }
    });
    // Arrastar É a declaração de que a ordem passa a ser sua. Sem isto o
    // gesto era mudo: a ordem ia pro banco e a lista continuava em A–Z.
    setOrdenacao("manual");
    await executar(async () => {
      const r = await reordenarPastasAction(campaignId, pastas);
      if (!r.ok) return r;
      return reordenarPersonagensAction(campaignId, entradas);
    });
  }

  /** O id de um item da fila, seja pasta ou personagem. */
  function idDoItem(i: ItemDoNo): string {
    return i.tipo === "pasta" ? i.pasta.pasta!.id : i.entrada.characterId;
  }

  /**
   * Move um item da fila pra posição de outro — o gesto único desta
   * lista, valendo igual pra pasta e pra personagem.
   *
   * Quando o arrastado NÃO está nesta fila, ele vem de outra pasta: aí
   * o movimento é de entrada, e ele entra na posição do alvo. Isso só
   * vale pra personagem; pasta muda de pai por outro caminho, e
   * reaninhar num arrasto que também reordena faria o mesmo gesto
   * significar duas coisas.
   */
  /**
   * De que lado do alvo a peça vai cair — só para DESENHAR o fio.
   * A decisão de verdade é do `moverNaFila`, no momento do drop; isto
   * aqui é a mesma conta feita antes, pra que o indicador não prometa
   * um lugar e a solta entregue outro.
   */
  function direcaoDaInsercao(no: NoDiretorio, idArrastado: string | null | undefined, idAlvo: string): "antes" | "depois" {
    if (!idArrastado) return "antes";
    const fila = filhosDoNo(no);
    const partida = fila.findIndex((i) => idDoItem(i) === idArrastado);
    const destino = fila.findIndex((i) => idDoItem(i) === idAlvo);
    return partida >= 0 && destino >= 0 && partida < destino ? "depois" : "antes";
  }

  function moverNaFila(no: NoDiretorio, idArrastado: string, idAlvo: string) {
    if (idArrastado === idAlvo) return;
    const fila = filhosDoNo(no);
    const destino = fila.findIndex((i) => idDoItem(i) === idAlvo);
    if (destino < 0) return;

    const partida = fila.findIndex((i) => idDoItem(i) === idArrastado);
    const origem = partida >= 0 ? fila[partida] : undefined;
    if (origem) {
      /**
       * DESCENDO, ENTRA DEPOIS DO ALVO.
       *
       * A regra era sempre "insere ANTES do alvo", e com ela DESCER UM
       * LUGAR era impossível: tirar o item e recolocá-lo antes do
       * vizinho de baixo devolve exatamente a mesma fila. Com dois
       * cartões o efeito era gritante — subir funcionava, descer não
       * fazia nada, e parecia que o de cima "não se deixava arrastar".
       *
       * Quem vem de CIMA, então, entra depois; quem vem de baixo
       * continua entrando antes. Nos dois casos a peça acaba do lado do
       * alvo por onde ela chegou, que é o que o gesto promete.
       */
      const sem = fila.filter((i) => idDoItem(i) !== idArrastado);
      const alvo = sem.findIndex((i) => idDoItem(i) === idAlvo);
      const descendo = partida < destino;
      sem.splice(descendo ? alvo + 1 : alvo, 0, origem);
      void gravarFila(no, sem);
      return;
    }

    const deFora = dados?.entradas.find((e) => e.characterId === idArrastado);
    if (!deFora) return;
    const comEle = [...fila];
    comEle.splice(destino, 0, { tipo: "entrada", posicao: destino, entrada: deFora });
    void gravarFila(no, comEle);
  }

  /**
   * Uma linha de personagem. Extraída do `map` porque a lista deixou
   * de ser um bloco só: pastas e personagens se intercalam, e cada
   * corrida de personagens vira uma `<ul>` própria.
   */
  function renderizarEntrada(entrada: EntradaDiretorio, no: NoDiretorio, nivel: number): React.ReactNode {
                const acento = entrada.tipo === "pn" ? "var(--rv-dg)" : "var(--rv-cy)";
                return (
                <LinhaDiretorio
                  key={entrada.characterId}
                  /* O ROSTO quando existe, a sigla quando não. A ficha
                     já tem avatar e a mesa já o mostra no token;
                     reconhecer o personagem por três letras era o
                     painel sendo o único lugar que não o usava. */
                  face={entrada.avatarUrl
                    ? <img className="rv-pn-face-img" src={entrada.avatarUrl} alt="" />
                    : (siglaDoNome(entrada.nome) || "?")}
                  nome={entrada.nome}
                  nivel={nivel}
                  acento={acento}
                  /* PJ e PN, sempre — os dois. Só o PN era marcado, e
                     isso fazia a ausência de etiqueta significar "é do
                     jogador": informação por omissão, que quem chega
                     depois não tem como ler. Com as duas à vista, a
                     coluna responde de quem é cada personagem. */
                  subtitulo={entrada.tipo === "pn" ? "PN" : "PJ"}
                  marca={
                    entrada.arquivado ? <span className="rv-pn-tag">arquivado</span> : undefined
                  }
                  onAbrir={() => onAbrirConsole(entrada.characterId)}
                  onAquecer={() => {
                    onPrecarregarConsole();
                    void adiantarAvatar(entrada.characterId);
                    previsualizar(entrada.characterId);
                  }}
                  onEsfriar={encerrarPrevisualizacao}
                  onMenuContextual={(e) => menuDaEntrada(e, entrada)}
                  // Jogador também arrasta — pro MAPA, criando o token do
                  // personagem dele. Soltar em pasta/cartão continua
                  // exigindo `podeAdministrar` nos destinos.
                  // Só quem EDITA o personagem arrasta pro mapa — quem
                  // só visualiza nem começa o gesto (o banco recusaria).
                  arrastavel={!entrada.arquivado && (podeAdministrar || (!ehNarrador && entrada.podeEditar === true))}
                  onArrastarInicio={(e) => {
                    const carga: PersonagemArrastado = {
                      characterId: entrada.characterId,
                      nome: entrada.nome,
                      sigla: siglaDoNome(entrada.nome),
                      tipo: entrada.tipo,
                    };
                    e.dataTransfer.setData(MIME_PERSONAGEM_ARRASTADO, serializarPersonagemArrastado(carga));
                    /* `copyMove`, e isto NÃO é detalhe: o mesmo arrasto
                       termina de duas formas — soltar no MAPA cria um
                       token (cópia, o personagem continua na lista) e
                       soltar numa PASTA ou noutro cartão move.

                       Com `effectAllowed = "copy"`, como estava, o
                       destino que pedia `dropEffect = "move"` formava um
                       par inválido e o navegador RECUSAVA o drop antes
                       de ele existir: o `onDrop` da pasta nunca
                       disparava, e arrastar pra dentro dela não fazia
                       nada. Quem escolhe o efeito é cada destino; a
                       origem só declara o que é permitido. */
                    e.dataTransfer.effectAllowed = "copyMove";
                    /* SEM A MINIATURA DO NAVEGADOR. Arrastando pro
                       mapa, o cartão semitransparente ficava colado no
                       cursor EM CIMA da prévia do token — duas imagens
                       do mesmo gesto, e a de cima era a que não
                       importa. Uma imagem 1×1 transparente é a forma
                       padrão de desligar isso; o cursor e a prévia no
                       mapa bastam pra dizer o que está sendo levado. */
                    e.dataTransfer.setDragImage(IMAGEM_ARRASTO_VAZIA, 0, 0);
                    /* QUEM está sendo arrastado, pra fora do painel. O
                       mapa precisa disso pra desenhar a prévia do token
                       enquanto o arrasto passa por cima dele: durante o
                       `dragover` o navegador não deixa LER o
                       `dataTransfer` (só os tipos), então a carga tem
                       que chegar por outro caminho. */
                    onArrastarPersonagem?.(carga);
                    // A prévia de dentro do painel nasce com o gesto.
                    // O ROSTO vai junto — só na prévia, não na carga
                    // que atravessa pro mapa: lá o token desenha o
                    // retrato por conta própria, a partir da ficha.
                    setCartaoArrastado({ ...carga, avatarUrl: entrada.avatarUrl ?? null });
                    setPosicaoArrasto({ x: e.clientX, y: e.clientY });
                  }}
                  onArrastarFim={() => {
                    setContainerSobre(null); setPastaSobre(null); setLinhaAlvo(null);
                    setCartaoArrastado(null); setPosicaoArrasto(null);
                    onArrastarPersonagem?.(null);
                  }}
                  onArrastarSaiu={() => { setContainerSobre(null); setLinhaAlvo(null); }}
                  onArrastarSobre={(e) => {
                    // Um personagem arrastado reordena a fila.
                    // A PASTA TAMBÉM ATRAVESSA. Sem isto ela ficava
                    // presa no fim da lista: os cartões recusavam o
                    // arrasto, e não havia posição acima deles pra ela
                    // ocupar.
                    if (podeAdministrar
                      && (e.dataTransfer.types.includes(MIME_PERSONAGEM_ARRASTADO)
                        || e.dataTransfer.types.includes(MIME_PASTA_ARRASTADA))) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setContainerSobre(no.pasta?.id ?? "__raiz__");
                      setLinhaAlvo(entrada.characterId);
                      return;
                    }
                  }}
                  onSoltar={(e) => {
                    setContainerSobre(null);
                    setLinhaAlvo(null);
                    const pastaVindo = e.dataTransfer.getData(MIME_PASTA_ARRASTADA);
                    if (pastaVindo && podeAdministrar) {
                      e.preventDefault();
                      setPastaArrastada(null);
                      moverNaFila(no, pastaVindo, entrada.characterId);
                      return;
                    }
                    const arrastado = e.dataTransfer.getData(MIME_PERSONAGEM_ARRASTADO);
                    if (arrastado && podeAdministrar) {
                      e.preventDefault();
                      try {
                        const carga = JSON.parse(arrastado) as { characterId?: string };
                        if (carga.characterId) moverNaFila(no, carga.characterId, entrada.characterId);
                      } catch { /* arrasto de outro tipo — ignorado */ }
                    }
                  }}
                  testId="painel-personagens-linha"
                  atributos={{
                    "data-character-id": entrada.characterId,
                    "data-tipo": entrada.tipo,
                    // A marca da linha vai por `atributos` em vez de
                    // virar prop nova: é decoração desta aba, e
                    // `LinhaDiretorio` serve outras três.
                    /* O fio marca o LADO por onde a peça entra — e
                       "antes" ou "depois" segue a mesma regra do
                       `moverNaFila`: quem desce entra depois do alvo. */
                    "data-insercao": linhaAlvo === entrada.characterId
                      ? (direcaoDaInsercao(no, cartaoArrastado?.characterId ?? pastaArrastada, entrada.characterId) === "depois" ? "depois" : "true")
                      : undefined,
                  }}
                />
    );
  }
  /**
   * `pai` é quem tem a FILA onde o cabeçalho deste nó vive: uma pasta
   * se ordena entre as irmãs, e as irmãs são filhas do pai. A raiz não
   * desenha cabeçalho, então lá ele nunca é usado.
   */
  function renderizarNo(no: NoDiretorio, nivel: number, pai?: NoDiretorio): React.ReactNode {
    const idPasta = no.pasta?.id ?? null;
    const recolhida = idPasta !== null && recolhidas.has(idPasta);
    return (
      <div key={idPasta ?? "__raiz__"} className="rv-pn-no">
        {no.pasta && (
          <CabecalhoGrupo
            rotulo={no.pasta.nome}
            contagem={contarEntradas(no)}
            aberto={!recolhida}
            nivel={nivel}
            glifo={recolhida ? <Folder size={13} /> : <FolderOpen size={13} />}
            onAlternar={() => alternarPasta(no.pasta!.id)}
            onMenuContextual={(e) => menuDaPasta(e, no.pasta!.id, no.pasta!.nome)}
            testId="painel-personagens-pasta"
            arrastavel={podeAdministrar}
            arrastando={pastaArrastada === no.pasta.id}
            alvoDeSolta={pastaSobre === no.pasta.id || containerSobre === no.pasta.id}
            onArrastarInicio={(e) => {
              setPastaArrastada(no.pasta!.id);
              e.dataTransfer.setData(MIME_PASTA_ARRASTADA, no.pasta!.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onArrastarFim={() => { setPastaArrastada(null); setPastaSobre(null); setContainerSobre(null); setLinhaAlvo(null); }}
            onArrastarSobre={(e) => {
              if (!podeAdministrar) return;
              if (!e.dataTransfer.types.includes(MIME_PASTA_ARRASTADA)
                && !e.dataTransfer.types.includes(MIME_PERSONAGEM_ARRASTADO)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setPastaSobre(no.pasta!.id);
            }}
            onSoltar={(e) => {
              if (!podeAdministrar) return;
              setPastaArrastada(null);
              setPastaSobre(null);
              const idPastaArrastada = e.dataTransfer.getData(MIME_PASTA_ARRASTADA);
              if (idPastaArrastada) {
                e.preventDefault();
                if (pai) moverNaFila(pai, idPastaArrastada, no.pasta!.id);
                return;
              }
              // Personagem solto NA PASTA continua significando "entra
              // nela" — é o gesto que já existia, e o cabeçalho é a
              // porta dela.
              const bruto = e.dataTransfer.getData(MIME_PERSONAGEM_ARRASTADO);
              if (!bruto) return;
              e.preventDefault();
              try {
                const c = JSON.parse(bruto) as { characterId?: string };
                if (c.characterId) executar(() => moverPersonagemParaPastaAction(campaignId, c.characterId!, no.pasta!.id));
              } catch { /* arrasto de outro tipo — ignorado */ }
            }}
          />
        )}
        {!recolhida && (
          <>
            {/* A FILA COMBINADA na tela. Corridas de personagens viram
                uma `<ul>` cada; a pasta que aparece no meio corta a
                lista e recomeça a próxima. É isto que dá à pasta uma
                posição ACIMA dos cartões pra ocupar. */}
            {(() => {
              const blocos: React.ReactNode[] = [];
              let corrida: EntradaDiretorio[] = [];
              const fecharCorrida = () => {
                if (corrida.length === 0) return;
                const desta = corrida;
                blocos.push(
                  <ul className="rv-pn-lista" key={`lista-${desta[0].characterId}`}>
                    {desta.map((e) => renderizarEntrada(e, no, nivel))}
                  </ul>,
                );
                corrida = [];
              };
              for (const item of filhosDoNo(no)) {
                if (item.tipo === "entrada") { corrida.push(item.entrada); continue; }
                fecharCorrida();
                blocos.push(renderizarNo(item.pasta, nivel + 1, no));
              }
              fecharCorrida();
              return blocos;
            })()}
          </>
        )}
      </div>
    );
  }

  const buscando = consulta.trim().length > 0;
  const IconeVazio = buscando ? Search : UserRound;
  const temPersonagens = dados?.entradas.some((entrada) => incluirArquivados || !entrada.arquivado);

  return (
    <div className="rv-pn-aba">
      {/* A PRÉVIA, colada no cursor. `fixed` e sem eventos: ela não pode
          entrar na conta de quem está sob o ponteiro, senão o próprio
          cartão viraria o alvo do arrasto. */}
      {cartaoArrastado && posicaoArrasto && (
        <div
          className="rv-pn-arrasto-previa"
          style={{ left: posicaoArrasto.x + 12, top: posicaoArrasto.y + 10 }}
          aria-hidden="true"
          data-testid="painel-personagens-previa-arrasto"
        >
          {/* O MESMO ROSTO DA LINHA. Com a sigla no lugar dele, a peça
              em trânsito não parecia a que saiu da lista — e numa lista
              de nomes parecidos ("Fixture Wizard Fase6 178889…") o
              retrato é justamente o que distingue um do outro. A sigla
              continua sendo o fallback, como na linha. */}
          <span className="rv-pn-arrasto-face" data-tipo={cartaoArrastado.tipo}>
            {cartaoArrastado.avatarUrl
              ? <img className="rv-pn-arrasto-face-img" src={cartaoArrastado.avatarUrl} alt="" />
              : cartaoArrastado.sigla}
          </span>
          <span className="rv-pn-arrasto-nome">{cartaoArrastado.nome}</span>
        </div>
      )}
      <div className="rv-pn-dossie">
        <div className="rv-pn-dossie-lista">
          {/* LINHA 1 — achar. A busca cresce, a ordenação fica no canto:
              as duas respondem "como eu chego no personagem certo", e
              separá-las em duas faixas gastava uma linha inteira num
              seletor de dois valores. */}
          <div className="rv-pn-linha-busca">
            <BuscaDiretorio
              valor={consulta}
              onMudar={setConsulta}
              rotulo="Buscar personagem por nome"
              placeholder="Buscar personagem…"
              testId="painel-personagens-busca"
            />
          </div>


          {podeAdministrar && (
            <PedidosEntrada campaignId={campaignId} visivel={visivel} onAceito={() => void carregar(incluirArquivados)} />
          )}

          <div
            {...veuDaLista.atributos}
            className="rv-pn-scroll rv-pn-scroll--pers"
            /* A RAIZ também é um container, e precisa acender como as
               pastas — é pra ela que o personagem volta quando sai de
               uma. Não tendo caixa própria, quem acende é a área. */
            data-alvo-raiz={containerSobre === "__raiz__" ? "true" : undefined}
            data-testid="painel-personagens-scroll"
          >
            {estado.fase === "carregando" && <EsqueletoLista rotulo="Carregando personagens" testId="painel-personagens-carregando" />}
            {estado.fase === "erro" && (
              <EstadoErro
                mensagem={estado.mensagem}
                onTentarDeNovo={() => carregar(incluirArquivados)}
                testId="painel-personagens-erro"
              />
            )}
            {arvore && contarEntradas(arvore) === 0 && estado.fase !== "carregando" && (
              <div className="rv-pn-personagens-vazio" data-testid="painel-personagens-vazio">
                <div className="rv-pn-personagens-vazio-texto" role="status">
                  <span className="rv-pn-personagens-vazio-icone" aria-hidden="true">
                    <IconeVazio size={22} strokeWidth={1.5} />
                  </span>
                  <strong>
                    {buscando ? "Nenhum resultado" : ehNarrador ? "Nenhum personagem na campanha" : "Sem personagens"}
                  </strong>
                  {buscando && <p>Tente buscar por outro nome.</p>}
                  {!buscando && !ehNarrador && <p>Quando você controlar um personagem nesta campanha, ele aparecerá aqui.</p>}
                </div>
                {!buscando && podeCriarPersonagem && (
                  <BotaoNovoPersonagem
                    abrirAbaixo
                    desabilitado={ocupado}
                    testId="painel-personagens-vazio-criar"
                    onAssistente={podeCriar ? abrirAssistente : undefined}
                    onEmBranco={podeCriar ? pedirPersonagemEmBranco : undefined}
                    onTrazer={podeTrazer ? () => setTrazendo(true) : undefined}
                  />
                )}
              </div>
            )}
            {arvore && renderizarNo(arvore, 0)}
          </div>

          {temPersonagens && podeCriarPersonagem && (
            <RodapeAcoes>
              <div className="rv-pn-filtros">
                <span className="rv-pn-filtros-acoes">
                  <BotaoNovoPersonagem
                    desabilitado={ocupado}
                    testId={ehNarrador ? "painel-personagens-criar" : "painel-personagens-criar-jogador"}
                    onAssistente={podeCriar ? abrirAssistente : undefined}
                    onEmBranco={podeCriar ? pedirPersonagemEmBranco : undefined}
                    onTrazer={podeTrazer ? () => setTrazendo(true) : undefined}
                  />
                  {podeAdministrar && (
                    <BotaoAba
                      desabilitado={ocupado}
                      testId="painel-personagens-nova-pasta"
                      onClick={() =>
                        setPedido({
                          titulo: "Nova pasta",
                          rotulo: "Nome da pasta",
                          onConfirmar: (nome) => executar(() => criarPastaAction(campaignId, nome, null)),
                        })
                      }
                    >
                      <FolderPlus size={13} /> Pasta
                    </BotaoAba>
                  )}
                </span>
              </div>
            </RodapeAcoes>
          )}
        </div>

        {/* Só aparece na janela larga (ver `painel.css`) — na coluna
            estreita da mesa fica sempre oculto de propósito. */}
        <div className="rv-pn-dossie-detalhe">
          {!previaId && (
            <div className="rv-pn-dossie-vazio">
              <UserRound size={22} aria-hidden="true" style={{ opacity: 0.4 }} />
              <strong>Passe o mouse num personagem</strong>
              <span>O resumo aparece aqui — o clique abre a ficha completa.</span>
            </div>
          )}
          {previaId && (
            <>
              {previaEstado.fase === "carregando" && !previaAtual && (
                <div className="rv-pn-scroll" data-testid="painel-personagens-previa"><EstadoCarregando /></div>
              )}
              {previaEstado.fase === "erro" && !previaAtual && (
                <div className="rv-pn-scroll" data-testid="painel-personagens-previa">
                  <EstadoErro mensagem={previaEstado.mensagem} testId="painel-personagens-previa-erro" />
                </div>
              )}
              {previaAtual && (
                <div
                  className="rv-fg-card"
                  data-testid="painel-personagens-previa"
                  style={{ "--fg-a": previaAtual.tipo === "pn" ? "var(--rv-dg)" : "var(--rv-cy)" } as React.CSSProperties}
                >
                  <div className="rv-fg-espinha">
                    <span className="rv-fg-espinha-topo">{siglaDoNome(previaAtual.nome) || "?"}</span>
                    <span className="rv-fg-espinha-rotulo">Ficha</span>
                    <span className="rv-fg-espinha-ponto" />
                  </div>
                  <div className="rv-fg-corpo">
                    <div className="rv-fg-cab">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h3 className="rv-pn-detalhe-titulo">{previaAtual.nome}</h3>
                        <div className="rv-pn-detalhe-sub"><i />{previaAtual.tipo === "pn" ? "PN" : "Jogador"}</div>
                      </div>
                      <span className="rv-fg-cab-selo">{previaAtual.tipo === "pn" ? "PN" : "PJ"}</span>
                    </div>

                    <div className="rv-fg-scroll">
                      <SecaoDossie n="01" titulo="Recursos">
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                          {(
                            [
                              ["PV", previaAtual.recursos.pv, "var(--rv-cy)"],
                              ["PE", previaAtual.recursos.pe, "var(--rv-am)"],
                              ["Mana", previaAtual.recursos.mana, "var(--rv-ar)"],
                            ] as const
                          ).map(([rotulo, r, cor]) => (
                            <div key={rotulo} className="rv-fg-stattile" style={{ "--fg-a": cor } as React.CSSProperties}>
                              <div className="rv-fg-stattile-inner">
                                <div className="rv-fg-stattile-rotulo">{rotulo}</div>
                                <div className="rv-fg-stattile-valor">{r.atual}<span className="rv-fg-stattile-sub"> / {r.max}</span></div>
                                <div style={{ marginTop: 6 }}>
                                  <div className="rv-fg-barra" style={{ "--fg-a": cor } as React.CSSProperties}>
                                    <i style={{ width: `${r.max > 0 ? Math.max(0, Math.min(1, r.atual / r.max)) * 100 : 0}%` }} />
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </SecaoDossie>

                      <SecaoDossie n="02" titulo="Atributos">
                        <div className="rv-fg-statgrid" style={{ "--rv-fg-cols": 3 } as React.CSSProperties}>
                          <div className="rv-fg-statcell"><b>{previaAtual.atributos.corpo}</b><span>Corpo</span></div>
                          <div className="rv-fg-statcell"><b>{previaAtual.atributos.mente}</b><span>Mente</span></div>
                          <div className="rv-fg-statcell"><b>{previaAtual.atributos.animo}</b><span>Ânimo</span></div>
                        </div>
                      </SecaoDossie>

                      <SecaoDossie n="03" titulo="Condições">
                        {previaAtual.condicoesAtivas.length === 0 ? (
                          <EstadoVazio>Sem condições ativas.</EstadoVazio>
                        ) : (
                          <div className="rv-fg-chips">
                            {previaAtual.condicoesAtivas.map((c, i) => (
                              <span key={i} className="rv-fg-chip" style={{ "--fg-a": "var(--rv-am)" } as React.CSSProperties}>{c}</span>
                            ))}
                          </div>
                        )}
                      </SecaoDossie>

                      <SecaoDossie n="04" titulo="Ficha">
                        <div className="rv-fg-statgrid" style={{ "--rv-fg-cols": 3 } as React.CSSProperties}>
                          <div className="rv-fg-statcell"><b>{previaAtual.contadores.ranking}</b><span>Ranking</span></div>
                          <div className="rv-fg-statcell"><b>{previaAtual.contadores.magias}</b><span>Magias</span></div>
                          <div className="rv-fg-statcell"><b>{previaAtual.contadores.itens}</b><span>Itens</span></div>
                        </div>
                      </SecaoDossie>

                      <BotaoTecnico primario onClick={() => onAbrirConsole(previaAtual.characterId)} testId="painel-personagens-previa-abrir-ficha">
                        Abrir ficha completa
                      </BotaoTecnico>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <MenuContextual
        posicao={menu ? { x: menu.x, y: menu.y } : null}
        itens={menu?.itens ?? []}
        onFechar={() => setMenu(null)}
      />

      <JanelaTrazerPersonagem
        aberto={trazendo}
        campaignId={campaignId}
        onFechar={() => setTrazendo(false)}
        onTrazer={trazerPersonagem}
      />

      <DialogoTexto
        aberto={pedido !== null}
        titulo={pedido?.titulo ?? ""}
        rotulo={pedido?.rotulo ?? ""}
        valorInicial={pedido?.valorInicial ?? ""}
        marcacao={pedido?.marcacao}
        onConfirmar={(valor, marcado) => {
          pedido?.onConfirmar(valor, marcado);
          setPedido(null);
        }}
        onCancelar={() => setPedido(null)}
        testId="painel-personagens-dialogo"
      />
      <DialogoConfirmar
        aberto={confirmacao !== null}
        titulo={confirmacao?.titulo ?? ""}
        mensagem={confirmacao?.mensagem ?? ""}
        rotuloConfirmar={confirmacao?.rotulo ?? "Confirmar"}
        onConfirmar={() => confirmacao?.onConfirmar()}
        onCancelar={() => setConfirmacao(null)}
        testId="painel-personagens-confirmar"
      />
    </div>
  );
}

/**
 * "Adicionar personagem ▾" — um botão só para os dois jeitos de criar (pelo
 * assistente ou em branco). A lista é a do seletor do VTT (`Select`, o
 * mesmo do A–Z ao lado): mesmas classes, mesma posição, mesmo teclado.
 */
function BotaoNovoPersonagem({
  abrirAbaixo = false,
  desabilitado,
  testId,
  onEmBranco,
  onAssistente,
  onTrazer,
}: {
  abrirAbaixo?: boolean;
  desabilitado?: boolean;
  testId?: string;
  /** "Trazer existente": copia um personagem da conta de outra campanha ou sem campanha. */
  onTrazer?: () => void;
  onEmBranco?: () => void;
  onAssistente?: () => void;
}) {
  const ancora = useRef<HTMLSpanElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const fechar = useCallback(() => setPos(null), []);
  const opcoes = [
    { id: "assistente", rotulo: "Forja de refratário", descricao: "Passo a passo da criação.", icone: <Hammer size={12} />, acao: onAssistente },
    { id: "em-branco", rotulo: "Em branco", descricao: "Só o nome; a ficha se preenche depois.", icone: <UserPlus size={12} />, acao: onEmBranco },
    // O divisor antes deste separa criar do zero de trazer um que já existe.
    { id: "trazer", rotulo: "Trazer existente", descricao: "Copia um personagem seu de outra campanha ou sem campanha.", icone: <CopyPlus size={12} />, acao: onTrazer, divisor: !!onAssistente },
  ].flatMap((o) => (o.acao ? [{ ...o, acao: o.acao }] : []));
  useEffect(() => {
    if (!pos) return;
    requestAnimationFrame(() => lista.current?.querySelector<HTMLButtonElement>("button")?.focus());
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node;
      if (!lista.current?.contains(alvo) && !ancora.current?.contains(alvo)) fechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const itens = Array.from(lista.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      const i = itens.indexOf(document.activeElement as HTMLButtonElement);
      itens[e.key === "ArrowDown" ? Math.min(itens.length - 1, i + 1) : Math.max(0, i - 1)]?.focus();
    };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => { window.removeEventListener("pointerdown", fora); window.removeEventListener("keydown", tecla, true); };
  }, [pos, fechar]);
  const abrir = () => {
    const r = ancora.current?.getBoundingClientRect();
    if (!r) return;
    setPos({
      left: r.left,
      minWidth: r.width,
      top: abrirAbaixo ? r.bottom + 6 : "auto",
      bottom: abrirAbaixo ? "auto" : window.innerHeight - r.top + 6,
    });
  };
  return (
    <>
      <span ref={ancora} style={{ display: "inline-flex" }}>
        <BotaoAba desabilitado={desabilitado} testId={testId} onClick={() => (pos ? fechar() : abrir())}>
          <UserPlus size={13} /> Adicionar personagem <ChevronDown size={12} aria-hidden="true" />
        </BotaoAba>
      </span>
      {pos && typeof document !== "undefined" && createPortal(
        <div ref={lista} className="rv-seletor-lista rv-pn-menu-novo" role="menu" aria-label="Novo personagem"
          style={pos} data-testid={testId ? `${testId}-menu` : undefined}>
          {opcoes.map((o) => (
            <Fragment key={o.id}>
              {"divisor" in o && o.divisor && <span className="rv-pn-menu-divisor" role="separator" />}
              <button type="button" role="menuitem" className="rv-seletor-opcao" data-com-descricao="true"
                onClick={() => { fechar(); o.acao(); }} data-testid={testId ? `${testId}-${o.id}` : undefined}>
                <span className="rv-seletor-icone" aria-hidden="true">{o.icone}</span>
                <span className="rv-seletor-texto">
                  <span className="rv-seletor-nome">{o.rotulo}</span>
                  <span className="rv-seletor-desc">{o.descricao}</span>
                </span>
              </button>
            </Fragment>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
