"use client";

/**
 * O CATÁLOGO DE CENAS — a janela do narrador.
 *
 * A Fase 1 pôs no banco tudo que esta janela consome (`list_vtt_scenes`,
 * `create_vtt_scene`, `reorder_vtt_scenes`, `set_vtt_scene_config`) e
 * separou a cena apresentada da cena existente. Aqui essa separação
 * vira gesto: clicar num cartão ABRE a cena pra quem prepara, e a mesa
 * não se move.
 *
 * Listar, criar, renomear, abrir e reordenar (fase 2); apresentar
 * (fase 3). Duplicar, arquivar, excluir e miniatura são da 4.
 *
 * ABRIR e APRESENTAR são gestos separados e é essa separação que a
 * janela inteira existe pra oferecer: o primeiro move só quem prepara,
 * o segundo move a mesa. Por isso apresentar tem botão próprio em vez
 * de ser o que acontece ao clicar num cartão.
 *
 * Criar é um formulário DENTRO da janela, não um diálogo por cima.
 * A janela já é uma superfície flutuante; empilhar um modal sobre ela
 * obrigaria a resolver foco, empilhamento e fechamento em cascata pra
 * um formulário de um campo só. Quando criar ganhar tamanho de grade,
 * pasta e cena-modelo (Fase 5), aí o diálogo se paga.
 *
 * Esta janela é do NARRADOR. Não há verificação de papel aqui porque
 * ela não é a garantia: `list_vtt_scenes` não conta ao jogador que
 * existem outras cenas, e as RPCs de escrita recusam quem não é dono.
 * Quem decide montar é o `VttClient`, e o servidor não depende disso.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Archive, Check, ChevronDown, Clapperboard, FilePlus2, Folder, FolderOpen, FolderPlus, ImagePlus, Loader2, MoreVertical, Search, Undo2, UserRound, X } from "lucide-react";
import { Plus } from "@/components/icons/icons";
import { ALTURA_MENU_CENA, CartaoCena, ItensMenuCena, type EdicaoCartaoCena } from "./CartaoCena";
import { ListaRolavel } from "./ListaRolavel";
import { MenuPasta, posicaoAbaixoDe, posicaoNoCursor, type PosicaoMenu } from "./MenuPasta";
import { MenuContextual, type ItemMenuContextual } from "../shell/MenuContextual";
import { MiniCartaoCena } from "./MiniCartaoCena";
import { MIME_JOGADOR, TrilhoJogadores } from "./TrilhoJogadores";
import { ParametrosCena, type ValoresParametros } from "./ParametrosCena";
import {
  apresentarCenaAction, arquivarCenaAction, criarCenaAction, criarPastaAction,
  definirCamadasCenaAction, duplicarCenaAction, excluirCenaAction, excluirPastaAction, listarCenasAction,
  arquivarPastaAction, desarquivarPastaAction, listarPastasAction, listarPosicoesJogadoresAction, moverCenaParaPastaAction, moverPastaAction,
  moverJogadoresAction, reagruparJogadoresAction, renomearPastaAction,
  reordenarCenasAction, restaurarCenaAction, salvarConfigCenaAction,
} from "../acoes/sceneActions";
import {
  enderecosImagensAction, cancelarUploadAction, criarImagemCenaAction,
  finalizarUploadCenaAction, reservarUploadAction,
} from "@/lib/vtt/imageActions";
import {
  type ImagemPreparada, ImagemRecusadaError,
  enviarParaUrlAssinada, prepararImagem,
} from "@/lib/vtt/imagePreparation";
import { NovaCena, type ValoresNovaCena } from "./NovaCena";
import { EnvioImagem } from "@/features/ficha/console/EnvioImagem";
import { caixaDaGrade } from "@/lib/vtt/imagemCena";
import { GavetaCasca } from "./GavetaCasca";
import { atmosferaDeJson } from "../dominio/atmosfera";
import { camadasDeJson } from "../shell/PainelCamadas";
import { LinhaPasta } from "./LinhaPasta";
import { ehEnter } from "@/components/ui/teclado";
import type {
  CartaoCena as DadosCartaoCena, CenaVtt, ModoDuplicacao, PastaCena, PosicaoJogador,
} from "@/lib/vtt/sceneStorage";

/**
 * O arrasto de PASTA. Tipo próprio, separado do de cena e do de
 * jogador: durante o `dragover` o navegador só deixa ler os TIPOS, e é
 * por eles que o alvo decide se aceita — sem um tipo só pra pasta, a
 * lista não teria como distinguir o que está chegando.
 */
const MIME_PASTA_CENA = "ruptura/vtt-pasta-cena";

export interface PropsGerenciadorCenas {
  campaignId: string;
  /** A cena que o narrador está olhando — dela sai o selo "Você está aqui". */
  cenaVistaId: string | null;
  /** Trocar de cena é do `VttClient`: é ele que carrega e reassina. */
  onAbrir: (sceneId: string) => void;
  onFechar: () => void;
  /**
   * A revisão do palco conhecida pelo cliente, mandada a
   * `present_vtt_scene` para que um clique decidido sobre um palco que
   * já andou seja recusado em vez de aplicado por cima.
   */
  palcoRevision?: number | null;
  /**
   * A cena ABERTA pelo narrador acabou de ser arquivada ou excluída.
   * Quem decide pra onde levá-lo é o `VttClient`: só ele sabe qual cena
   * carregar e como reassinar o Realtime.
   */
  onCenaSaiuDeUso?: (sceneId: string) => void;
  /** A cena onde a MESA está — destino de quem é devolvido ao grupo. */
  cenaApresentadaId?: string | null;
  /**
   * Quantas peças ficariam fora da grade com o tamanho em edição, e o
   * aviso do tamanho que alimenta essa conta. Só o `VttClient` sabe contar,
   * e só da cena ABERTA — por isso os dois passam adiante apenas quando
   * é ela que está sendo configurada (ver o uso de `ParametrosCena`).
   */
  foraDaGrade?: number;
  onMudarTamanho?: (largura: number, altura: number) => void;
  /**
   * Muda quando algo fora daqui alterou uma cena (renomear pela janela
   * de Configurações, por exemplo). Releitura em vez de espelhar o
   * estado do pai: o catálogo tem campos que o `VttClient` não carrega.
   */
  versaoExterna?: number;
  /** A revisão da cena aberta — o freio contra reler o próprio eco. */
  cenaVistaRevision?: number;
  /**
   * Muda quando o PALCO andou. Separado da revisão de propósito: o
   * palco andar não mexe na revisão de cena nenhuma, então o freio do
   * eco não pode valer aqui — foi assim que a primeira versão deste
   * freio fez o selo "Jogadores aqui" parar de aparecer.
   */
  versaoPalco?: number;
  /**
   * A configuração de uma cena foi gravada AQUI — o caminho de volta.
   *
   * Sem ele, mudar o tamanho ou a grade da cena aberta não aparecia no
   * mapa: quem desenha lê o `estadoCena` do `VttClient`, e ele não sabe
   * do que acontece na gaveta. A primeira tentativa foi mandar reabrir
   * a cena, e ela não funcionou nem devia — `trocarParaCena` sai na
   * hora quando o id já é o aberto (é o que impede clicar no cartão da
   * cena atual de recarregar o mapa inteiro).
   *
   * Então em vez de RELER, o gerenciador entrega o que a RPC já
   * devolveu. Custa zero ida ao servidor e aparece no mesmo quadro.
   */
  onCenaConfigurada?: (cena: CenaVtt) => void;
}

export function GerenciadorCenas(p: PropsGerenciadorCenas) {
  const [cenas, setCenas] = useState<DadosCartaoCena[] | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  /**
   * Recado que não é erro — hoje, só um: a cena que a cascata POUPOU
   * por estar apresentada. Separado de `erro` porque nada falhou; o que
   * houve foi uma exceção deliberada que precisa ser dita.
   */
  const [aviso, setAviso] = useState<string | null>(null);
  /** Escritas em voo, por cena — trava só o cartão afetado. */
  const [ocupadas, setOcupadas] = useState<Record<string, true>>({});
  const [errosPorCena, setErrosPorCena] = useState<Record<string, string>>({});
  /** A folha "Nova cena" está aberta — com mapa anexado ou sem. */
  const [criando, setCriando] = useState(false);
  const [salvandoNova, setSalvandoNova] = useState(false);
  /** O erro da CRIAÇÃO mora na folha, não na lista atrás dela. */
  const [erroNova, setErroNova] = useState<string | null>(null);

  /**
   * As miniaturas, por id de asset.
   *
   * `list_vtt_scenes` devolve o ID da imagem (a escolhida a dedo ou,
   * na falta, o fundo da cena — 0111), nunca uma URL: quem emite URL
   * assinada é o servidor, depois de conferir se ESTA pessoa pode ver
   * AQUELE arquivo. Um mapa separado do catálogo porque as duas coisas
   * vencem em ritmos diferentes — a listagem é estável, a assinatura
   * expira em 5 minutos.
   */
  const [miniaturas, setMiniaturas] = useState<Record<string, string>>({});

  /** Onde cada jogador está (0118). Vazio para quem não é narrador. */
  const [jogadores, setJogadores] = useState<PosicaoJogador[]>([]);
  const [reagrupando, setReagrupando] = useState(false);
  const [cenaReagrupandoId, setCenaReagrupandoId] = useState<string | null>(null);
  const reagrupandoRef = useRef(false);
  /**
   * Quais pastas estão com a lista aberta no trilho. `"__todas__"` é a
   * linha do topo, que não é pasta nenhuma mas se comporta como uma.
   *
   * Estado LOCAL e efêmero de propósito: é um gesto de olhar, não uma
   * preferência — reabrir a gaveta começa com tudo recolhido, que é o
   * estado em que ela cabe inteira na tela.
   */
  const [expandidas, setExpandidas] = useState<ReadonlySet<string>>(new Set());
  const alternarExpansao = useCallback((chave: string) => {
    setExpandidas((atual) => {
      const novo = new Set(atual);
      if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
      return novo;
    });
  }, []);

  /** As pastas da campanha, com caminho e nível montados pelo banco (0117). */
  const [pastas, setPastas] = useState<PastaCena[]>([]);
  /** Onde o narrador está navegando. `null` = raiz. */
  const [pastaAtual, setPastaAtual] = useState<string | null>(null);
  /**
   * O MENU DA PASTA ABERTA — o mesmo do botão direito na linha do
   * trilho, disponível também aqui dentro. Quem já está dentro da pasta
   * decidindo o que fazer com o conjunto não deveria ter que voltar ao
   * trilho, achar a linha e clicar nela de novo.
   *
   * `renomeandoAberta` e `excluindoAberta` são os dois gestos que
   * pedem mais do que um clique — o campo de nome e a confirmação
   * aparecem na própria trilha.
   */
  const [menuAberta, setMenuAberta] = useState<PosicaoMenu | null>(null);
  const [menuMini, setMenuMini] = useState<{ id: string; x: number; y: number } | null>(null);
  const gatilhoMini = useRef<HTMLElement | null>(null);
  const menuMiniRef = useRef<HTMLDivElement>(null);
  const [edicaoMini, setEdicaoMini] = useState<{ id: string; modo: EdicaoCartaoCena } | null>(null);
  const [menuSubpasta, setMenuSubpasta] = useState<{ id: string; posicao: PosicaoMenu } | null>(null);
  const [menuJogador, setMenuJogador] = useState<{ id: string; x: number; y: number } | null>(null);
  const gatilhoJogador = useRef<HTMLElement | null>(null);
  const [movendoJogador, setMovendoJogador] = useState<string | null>(null);
  const movimentoJogadorRef = useRef(false);
  const [avisoMovimentoJogador, setAvisoMovimentoJogador] = useState<{ texto: string; erro?: boolean } | null>(null);
  const botaoMenuPastaRef = useRef<HTMLButtonElement | null>(null);
  const [renomeandoAberta, setRenomeandoAberta] = useState<string | null>(null);
  const [excluindoAberta, setExcluindoAberta] = useState(false);
  const [confirmaExclusaoAberta, setConfirmaExclusaoAberta] = useState("");
  const [criandoPasta, setCriandoPasta] = useState(false);
  const [nomePastaNova, setNomePastaNova] = useState("");
  const campoPastaRef = useRef<HTMLInputElement | null>(null);
  /** A pasta sob o arrasto agora — o realce que evita soltar no escuro. */
  const [pastaAlvo, setPastaAlvo] = useState<string | null>(null);
  /**
   * A PASTA em trânsito. Arrasto diferente do de cena e por isso com
   * estado próprio: soltar uma pasta sobre outra REANINHA (muda o pai),
   * soltar uma cena move a cena. O alvo (`pastaAlvo`) é o mesmo, porque
   * o que ele responde — "é aqui que vai parar" — também é.
   */
  const [pastaArrastada, setPastaArrastada] = useState<string | null>(null);
  /**
   * ONDE a pasta nova vai nascer. `null` = raiz, que é o que o botão do
   * cabeçalho sempre manda: "nova pasta" ali não deveria depender de
   * qual pasta o narrador abriu por último. Subpasta só pelo botão de
   * dentro da linha, que manda o id dela.
   */
  const [paiDaPastaNova, setPaiDaPastaNova] = useState<string | null>(null);
  /**
   * A busca ACHATA a hierarquia de propósito: procurar é justamente o
   * gesto de quem não sabe em que pasta a cena está, e responder
   * "nenhum resultado nesta pasta" seria responder a pergunta errada.
   */
  const [busca, setBusca] = useState("");

  /** A aba de arquivo. Filtro de apresentação, não outra consulta. */
  const [verArquivo, setVerArquivo] = useState(false);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);
  /** O jogador em arrasto, e o ladrilho sob ele. Gesto DIFERENTE do de cena. */
  const [arrastandoJogador, setArrastandoJogador] = useState<string | null>(null);
  const [alvoJogadorId, setAlvoJogadorId] = useState<string | null>(null);
  /** A cena cujos parâmetros estão abertos na folha da gaveta. */
  const [configurandoId, setConfigurandoId] = useState<string | null>(null);
  /** O mapa escolhido, decodificado em memória e ainda não enviado. */
  const [mapaPendente, setMapaPendente] = useState<{ preparada: ImagemPreparada; nome: string } | null>(null);
  /** Modal de envio do mapa; o erro de leitura aparece nele. */
  const [envioMapa, setEnvioMapa] = useState(false);
  const [erroMapa, setErroMapa] = useState<string | null>(null);
  /**
   * O menu do "Nova cena". As duas origens de uma cena — do zero e a
   * partir de um mapa — eram dois botões de peso desigual: um rotulado
   * e primário, outro um ícone sem nome ao lado. Quem nunca tinha
   * clicado no ícone não sabia que a segunda opção existia. Uma escolha
   * só, com as duas saídas nomeadas, é o que o gesto sempre foi.
   */
  const [menuNovaAberto, setMenuNovaAberto] = useState(false);
  const menuNovaRef = useRef<HTMLSpanElement | null>(null);
  const [alvoId, setAlvoId] = useState<string | null>(null);

  /**
   * A lista corrente, sempre fresca.
   *
   * Dois cliques rápidos na seta acontecem no MESMO render: o segundo
   * leria `cenas` do fechamento do primeiro — a lista de antes — e
   * mandaria ao servidor uma ordem que desfaz a anterior. O ref é lido
   * no instante do gesto.
   */
  const cenasRef = useRef<DadosCartaoCena[] | null>(null);
  useEffect(() => { cenasRef.current = cenas; }, [cenas]);

  /**
   * Reordenar é SERIALIZADO, não concorrente.
   *
   * `reorder_vtt_scenes` reescreve o bloco inteiro. Duas chamadas em
   * voo ao mesmo tempo chegam em ordem que ninguém controla, e a que
   * chegar por último vence no banco — podendo ser a mais VELHA. A tela
   * mostraria uma ordem e o catálogo teria outra, sem erro nenhum pra
   * denunciar.
   *
   * A fila resolve sem bloquear o gesto: cada reordenação entra atrás
   * da anterior e o otimismo continua respondendo no frame do clique.
   *
   * NOTA HONESTA: não foi possível reproduzir o atropelamento com a
   * fila desligada — o Next aparentemente já serializa Server Actions
   * do mesmo cliente, e três rodadas do check convergiram mesmo sem
   * ela. A fila fica porque essa serialização é detalhe de
   * implementação do framework, não contrato: o dia em que duas
   * chamadas saírem juntas, a mais VELHA pode vencer no banco e nada
   * denunciaria. Aqui a garantia é nossa e está escrita.
   */
  const filaOrdemRef = useRef<Promise<void>>(Promise.resolve());
  const pendentesOrdemRef = useRef(0);
  /**
   * Uma reordenação que FALHA invalida as que foram enfileiradas em
   * cima dela: elas descrevem posições de uma lista que o servidor
   * recusou. Quem tem época velha desiste, e a releitura do catálogo
   * passa a ser a única verdade.
   */
  const epocaOrdemRef = useRef(0);
  const [reordenando, setReordenando] = useState(false);

  /**
   * Toda releitura carrega o número da sua geração. Uma resposta que
   * chega depois de outra releitura ter começado é DESCARTADA — sem
   * isso, uma listagem lenta sobrescreveria o resultado de uma recente
   * e o catálogo voltaria no tempo. É o mesmo cuidado que o `VttClient`
   * toma com a carga de cena.
   */
  const geracaoRef = useRef(0);

  const recarregar = useCallback(async () => {
    const geracao = ++geracaoRef.current;
    setCarregando(true);
    try {
      // SEMPRE com as arquivadas: a aba de arquivo é um filtro de
      // apresentação, não outra consulta. Buscar de novo a cada troca
      // de aba faria o número do botão ("Arquivo (3)") depender de uma
      // carga que só acontece depois de clicar nele.
      // Cenas e pastas na MESMA leva: são as duas metades de uma lista
      // só, e carregá-las em momentos diferentes deixaria um frame com
      // cenas órfãs de pastas que ainda não chegaram.
      const [r, rp, rj] = await Promise.all([
        listarCenasAction(p.campaignId, true),
        listarPastasAction(p.campaignId),
        listarPosicoesJogadoresAction(p.campaignId),
      ]);
      if (geracao !== geracaoRef.current) return;
      if (!r.ok || !r.dados) {
        setErro(r.erro ?? "Falha ao listar as cenas.");
      } else {
        setCenas([...r.dados.cenas].sort((a, b) => a.ordem - b.ordem));
        setPastas(rp.ok && rp.dados ? rp.dados.pastas : []);
        setJogadores(rj.ok && rj.dados ? rj.dados.jogadores : []);
        setErro(null);
      }
    } catch (e) {
      if (geracao !== geracaoRef.current) return;
      setErro(e instanceof Error ? e.message : "Falha inesperada ao listar as cenas.");
    } finally {
      if (geracao === geracaoRef.current) setCarregando(false);
    }
  }, [p.campaignId]);

  /**
   * O eco da própria escrita NÃO relê o catálogo.
   *
   * `versaoExterna` sobe quando a cena aberta muda de revisão — e ela
   * muda quando ESTA janela grava, porque o `VttClient` adota a linha
   * que a gaveta devolveu. Sem este freio, salvar o tamanho disparava
   * uma releitura completa (cenas + pastas + jogadores + assinaturas):
   * sete idas ao servidor e dois segundos e meio para uma escrita que
   * custa quatrocentos milissegundos.
   *
   * O freio é preciso, não um sinalizador: se a lista que já está na
   * tela contém a revisão que chegou, não há o que reler. Qualquer
   * mudança vinda de FORA traz uma revisão que a lista não tem, e a
   * releitura acontece como antes.
   */
  const palcoVistoRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const primeira = palcoVistoRef.current === undefined;
    const palcoAndou = !primeira && palcoVistoRef.current !== p.versaoPalco;
    palcoVistoRef.current = p.versaoPalco;
    if (!primeira && !palcoAndou && p.cenaVistaId) {
      const nossa = (cenasRef.current ?? []).find((c) => c.id === p.cenaVistaId);
      if (nossa && nossa.revision === p.cenaVistaRevision) return;
    }
    void recarregar();
  }, [recarregar, p.versaoExterna, p.versaoPalco, p.cenaVistaId, p.cenaVistaRevision]);

  useEffect(() => { if (criandoPasta) campoPastaRef.current?.focus(); }, [criandoPasta]);

  /**
   * A pasta aberta sumiu (excluída aqui ou noutra aba) — volta pra
   * raiz. Ficar apontando pra ela mostraria uma lista vazia sem que
   * nada explicasse que o lugar deixou de existir.
   */
  useEffect(() => {
    if (pastaAtual && !pastas.some((f) => f.id === pastaAtual)) setPastaAtual(null);
  }, [pastas, pastaAtual]);

  /**
   * Assina as miniaturas que ainda não têm URL.
   *
   * Só as que faltam: a assinatura é uma ida ao servidor por leva, e
   * repedir as que já estão na mão a cada releitura do catálogo faria
   * renomear uma cena recarregar todas as imagens.
   *
   * Um id que volta de fora da resposta some em silêncio (a ação
   * devolve só os autorizados, de propósito) — e aí o cartão mostra a
   * inicial, que é o que ele já fazia antes de existir miniatura.
   */
  const idsMiniatura = (cenas ?? [])
    .map((c) => c.miniaturaImageId)
    .filter((id): id is string => id !== null)
    .join(",");
  useEffect(() => {
    const ids = idsMiniatura.length > 0 ? idsMiniatura.split(",") : [];
    const faltando = ids.filter((id) => !(id in miniaturas));
    if (faltando.length === 0) return;
    let cancelado = false;
    void enderecosImagensAction(p.campaignId, faltando)
      .then((r) => {
        if (cancelado || !r.ok || !r.dados) return;
        setMiniaturas((m) => ({ ...m, ...r.dados }));
      })
      .catch(() => { /* sem miniatura o cartão cai na inicial */ });
    return () => { cancelado = true; };
    // `miniaturas` de propósito FORA das dependências: ele é escrito
    // por este mesmo efeito, e incluí-lo faria o efeito se disparar em
    // resposta à própria escrita.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsMiniatura, p.campaignId]);

  function marcarOcupada(id: string, ligado: boolean) {
    setOcupadas((o) => {
      if (ligado) return { ...o, [id]: true };
      const { [id]: _fora, ...resto } = o;
      return resto;
    });
  }

  function anotarErro(id: string, mensagem: string | null) {
    setErrosPorCena((e) => {
      if (mensagem === null) {
        const { [id]: _fora, ...resto } = e;
        return resto;
      }
      return { ...e, [id]: mensagem };
    });
  }

  /**
   * CRIA A CENA — com mapa ou sem, pelo mesmo caminho.
   *
   * A ordem importa quando há mapa: a cena primeiro, porque é o
   * `sceneId` dela que a colocação da imagem precisa. Se a segunda
   * metade falhar, o que sobra é uma cena vazia do tamanho certo —
   * recuperável, e melhor do que uma imagem órfã consumindo quota sem
   * cena nenhuma.
   *
   * A imagem entra como FUNDO com `larguraM` igual à largura da cena em
   * células: 1 célula = 1 metro, então cobrir a cena inteira é
   * literalmente esse número.
   */
  async function criar(v: ValoresNovaCena) {
    if (salvandoNova) return;
    const mapa = mapaPendente;
    setSalvandoNova(true);
    setErroNova(null);
    let reservaId: string | null = null;
    try {
      const nova = await criarCenaAction({
        campaignId: p.campaignId,
        nome: v.nome,
        local: v.local,
        resumo: v.resumo,
        largura: v.largura,
        altura: v.altura,
        celulaPx: v.celulaPx,
        gradeCor: v.gradeCor,
        gradeOpacidade: v.gradeOpacidade,
      });
      if (!nova.ok || !nova.dados) throw new Error(nova.erro ?? "Não foi possível criar a cena.");
      const cena = nova.dados.cena;

      if (mapa) {
        /* A CAIXA DA GRADE, não `largura × altura`.
           A conta antiga tratava a grade como um retângulo de tantos
           metros por tantos: punha o centro em ((largura−1)/2,
           (altura−1)/2) e a largura em `largura` metros. Nenhum dos
           três está certo num mapa de hexágonos — as fileiras ímpares
           deslocam meio hexágono, uma fileira avança 87% de um metro, e
           `x = √3·tam·(q + r/2)` faz o `r` do centro empurrar o `q`. O
           fundo nascia deslocado pra direita (o erro crescia com a
           altura da cena) e 15% mais alto que a grade.

           `alturaM` vai EXPLÍCITA: derivada da proporção do arquivo ela
           ignoraria a geometria de novo. O esticão que sobra é o
           arredondamento pra células inteiras — o mesmo que a folha
           anuncia no "sobram N px". */
        const caixa = caixaDaGrade(v.largura, v.altura);
        const colocacao = {
          sceneId: cena.id,
          papel: "fundo" as const,
          centroQ: caixa.centroQ,
          centroR: caixa.centroR,
          larguraM: caixa.larguraM,
          alturaM: caixa.alturaM,
        };

        const reserva = await reservarUploadAction(p.campaignId, mapa.preparada.sha256, "fundo");
        if (!reserva.ok || !reserva.dados) throw new Error(reserva.erro ?? "Não foi possível preparar o envio.");
        reservaId = reserva.dados.reservaId;

        if (reserva.dados.reutilizado) {
          // Mapa que já está na campanha: só um uso novo do mesmo asset.
          const r = await criarImagemCenaAction(p.campaignId, reserva.dados.assetId, colocacao);
          if (!r.ok) throw new Error(r.erro ?? "Não foi possível colocar o mapa.");
        } else {
          if (!reserva.dados.uploadUrl || !reserva.dados.reservaId) {
            throw new Error("O servidor não devolveu um destino de envio.");
          }
          await enviarParaUrlAssinada(reserva.dados.uploadUrl, mapa.preparada.blob);
          const r = await finalizarUploadCenaAction(
            p.campaignId, reserva.dados.reservaId, mapa.preparada.sha256, colocacao,
          );
          if (!r.ok) throw new Error(r.erro ?? "Não foi possível concluir o envio.");
        }
      }

      fecharNova();
      if (mapa) {
        // Com mapa há estado NOVO no servidor que o catálogo não viu (a
        // imagem colocada, a miniatura): a releitura é o que traz.
        await recarregar();
      } else {
        // A cena nasce no FIM do catálogo e NÃO é aberta: criar e abrir
        // são gestos separados, como criar e apresentar. O narrador que
        // quiser entrar clica no cartão.
        setCenas((c) => [...(c ?? []), cena]);
      }
      setErro(null);
    } catch (e) {
      // Reserva viva sem uso é quota presa até vencer. Devolvê-la é
      // cortesia, não correção: a coleta recolhe de qualquer jeito.
      if (reservaId) void cancelarUploadAction(p.campaignId, reservaId).catch(() => {});
      // Uma Server Action que REJEITA (em vez de devolver `{ok:false}`)
      // deixaria a folha muda: o botão volta do "criando" e nada
      // explica por que a cena não apareceu. Coberto por critério.
      setErroNova(e instanceof Error ? e.message : "Falha inesperada ao criar a cena.");
    } finally {
      setSalvandoNova(false);
    }
  }
  async function renomear(cena: DadosCartaoCena, nome: string) {
    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      const r = await salvarConfigCenaAction({
        campaignId: p.campaignId,
        sceneId: cena.id,
        nome,
        // Renomear mexe SÓ no nome: os outros campos vão como estão
        // porque `set_vtt_scene_config` grava a configuração inteira.
        // Mandar vazio apagaria local e resumo sem ninguém ter pedido.
        local: cena.local,
        resumo: cena.resumo,
        largura: cena.largura,
        altura: cena.altura,
        revisionEsperada: cena.revision,
      });
      if (!r.ok || !r.dados) {
        // Revisão velha é o caso comum aqui (a cena mudou noutra aba, ou
        // pela janela de Configurações). Reler devolve a revisão nova e
        // o nome atual, e a pessoa tenta de novo sabendo o que havia.
        anotarErro(cena.id, r.erro ?? "Não foi possível renomear a cena.");
        void recarregar();
        return;
      }
      const gravada = r.dados.cena;
      p.onCenaConfigurada?.(gravada);
      setCenas((c) => (c ?? []).map((x) => (
        x.id === cena.id
          ? { ...x, nome: gravada.nome, local: gravada.local, resumo: gravada.resumo, revision: gravada.revision }
          : x
      )));
    } catch (e) {
      anotarErro(cena.id, e instanceof Error ? e.message : "Falha inesperada ao renomear.");
    } finally {
      marcarOcupada(cena.id, false);
    }
  }

  /**
   * Mandar UM jogador para uma cena, pelo arrasto.
   *
   * Soltar na cena da MESA é o gesto de devolvê-lo ao grupo: a RPC
   * (0118) apaga a atribuição em vez de gravá-la, e é ela quem decide
   * isso — a diferença entre "está aqui porque mandei" e "está aqui
   * porque a mesa está" não pode ser inventada no cliente.
   */
  async function mandarJogador(userId: string, cena: DadosCartaoCena, peloMenu = false) {
    setArrastandoJogador(null);
    if (movimentoJogadorRef.current || ocupadas[cena.id] || reagrupandoRef.current || cenaReagrupandoId) {
      if (peloMenu) setAvisoMovimentoJogador({ texto: "Aguarde a movimentação em andamento.", erro: true });
      return;
    }
    movimentoJogadorRef.current = true;
    const nome = jogadores.find((j) => j.userId === userId)?.nome ?? "Jogador";
    if (peloMenu) setAvisoMovimentoJogador({ texto: `Movendo ${nome}…` });
    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      const r = await moverJogadoresAction({ campaignId: p.campaignId, userIds: [userId], sceneId: cena.id });
      if (!r.ok) throw new Error(r.erro ?? "Não foi possível mover o jogador.");
      await recarregar();
      if (peloMenu) setAvisoMovimentoJogador({ texto: `${nome} foi para ${cena.nome}.` });
    } catch (e) {
      const texto = e instanceof Error ? e.message : "Falha ao mover o jogador.";
      if (peloMenu) setAvisoMovimentoJogador({ texto, erro: true });
      else anotarErro(cena.id, texto);
    } finally {
      marcarOcupada(cena.id, false);
      movimentoJogadorRef.current = false;
    }
  }

  /**
  /**
   * Escolher o arquivo: decodifica e reduz SEM enviar nada. É isto que
   * faz "Cancelar" não deixar resíduo — nenhuma cena criada, nenhuma
   * reserva de quota, nada no Storage para a coleta recolher.
   *
   * Anexar um mapa também ABRE a folha: é por aqui que se entra pelo
   * menu "A partir de um mapa", onde o seletor de arquivo vem primeiro
   * e a folha nasce já com a imagem dentro.
   */
  async function escolherMapa(arquivo: File): Promise<boolean> {
    setErroNova(null);
    setErroMapa(null);
    try {
      const preparada = await prepararImagem(arquivo);
      setMapaPendente((anterior) => {
        if (anterior) URL.revokeObjectURL(anterior.preparada.previewUrl);
        return { preparada, nome: arquivo.name.replace(/\.[^.]+$/, "") };
      });
      setCriando(true);
      return true;
    } catch (e) {
      // A folha NÃO fecha nem abre por um arquivo recusado: trocar o
      // mapa por um arquivo ruim não pode descartar o que já foi
      // digitado, e recusar antes de abrir não deve abrir nada. O erro
      // fica no modal, que segue aberto para outra escolha.
      setErroMapa(e instanceof ImagemRecusadaError ? e.message : "Não foi possível ler esta imagem.");
      return false;
    }
  }

  /** Tira o mapa e deixa a folha aberta — a cena volta a ser do zero. */
  function removerMapa() {
    setMapaPendente((m) => {
      if (m) URL.revokeObjectURL(m.preparada.previewUrl);
      return null;
    });
    setErroNova(null);
  }

  /** Fecha a folha inteira, devolvendo o `object URL` do preview. */
  function fecharNova() {
    removerMapa();
    setCriando(false);
    setErroNova(null);
  }

  /** Os parâmetros da cena, gravados pela folha — a mesma RPC do renomear. */
  async function salvarParametros(cena: DadosCartaoCena, v: ValoresParametros) {
    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      const r = await salvarConfigCenaAction({
        campaignId: p.campaignId,
        sceneId: cena.id,
        nome: v.nome,
        local: v.local,
        resumo: v.resumo,
        largura: v.largura,
        altura: v.altura,
        gradeCor: v.gradeCor,
        gradeOpacidade: v.gradeOpacidade,
        celulaPx: v.celulaPx,
        mostrarNome: v.mostrarNome,
        revisionEsperada: cena.revision,
      });
      if (!r.ok || !r.dados) {
        anotarErro(cena.id, r.erro ?? "Não foi possível salvar os parâmetros.");
        void recarregar();
        return;
      }
      let g = r.dados.cena;
      // A grade ligada/desligada é uma CAMADA da cena, com RPC própria.
      // Vai depois da config, sobre as camadas e a revisão que ela devolveu.
      let usarGrade = cena.usarGrade;
      let erroGrade: string | null = null;
      if (v.usarGrade !== cena.usarGrade) {
        const camadas = camadasDeJson(g.camadas);
        const rc = await definirCamadasCenaAction({
          campaignId: p.campaignId,
          sceneId: cena.id,
          // O clima e as fumaças da cena moram junto das camadas: sem isto, sumiriam.
          camadas: { ...camadas, grade: { ...camadas.grade, visivel: v.usarGrade }, atmosfera: atmosferaDeJson(g.camadas) },
          revisionEsperada: g.revision,
        }).catch(() => null);
        if (rc?.ok && rc.dados) {
          g = { ...g, camadas: rc.dados.camadas, revision: rc.dados.revision };
          usarGrade = v.usarGrade;
        } else {
          erroGrade = rc?.erro ?? "Não foi possível ajustar a grade.";
        }
      }
      setCenas((c) => (c ?? []).map((x) => (
        x.id === cena.id
          ? {
              ...x, nome: g.nome, local: g.local, resumo: g.resumo,
              largura: g.largura, altura: g.altura,
              gradeCor: g.gradeCor, gradeOpacidade: g.gradeOpacidade, celulaPx: g.celulaPx,
              mostrarNome: g.mostrarNome, usarGrade, revision: g.revision,
            }
          : x
      )));
      if (erroGrade) anotarErro(cena.id, erroGrade);
      else setConfigurandoId(null);
      // O mapa desenha a partir do `estadoCena` do `VttClient`: entregar
      // a linha que a RPC devolveu é o que faz a grade nova aparecer
      // sem uma segunda leitura.
      p.onCenaConfigurada?.(g);
    } catch (e) {
      anotarErro(cena.id, e instanceof Error ? e.message : "Falha ao salvar os parâmetros.");
    } finally {
      marcarOcupada(cena.id, false);
    }
  }

  /**
   * Leva a MESA para uma cena — o único gesto daqui que muda o que os
   * jogadores veem.
   *
   * Manda a revisão que este cliente conhece. Se o palco andou desde
   * então (a outra aba do mesmo narrador, um co-narrador),
   * `present_vtt_scene` recusa em vez de aplicar por cima de uma
   * decisão tomada sobre estado velho — e aí a releitura mostra onde a
   * mesa realmente está.
   *
   * Não relê o catálogo no sucesso: o evento de palco chega pelo
   * Realtime e move o selo sozinho. Reler aqui seria uma segunda fonte
   * para o mesmo fato, e a corrida entre as duas é justamente o tipo de
   * divergência que essa fase existe pra não ter.
   */
  async function apresentar(cena: DadosCartaoCena) {
    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      const r = await apresentarCenaAction({
        campaignId: p.campaignId,
        sceneId: cena.id,
        revisionEsperada: p.palcoRevision ?? null,
      });
      if (!r.ok) {
        anotarErro(cena.id, r.erro ?? "Não foi possível apresentar a cena.");
        void recarregar();
      }
    } catch (e) {
      anotarErro(cena.id, e instanceof Error ? e.message : "Falha inesperada ao apresentar.");
    } finally {
      marcarOcupada(cena.id, false);
    }
  }

  /**
   * As três escritas de ciclo de vida (0116).
   *
   * Todas relêem o catálogo no fim, e nenhuma é otimista: duplicar cria
   * uma cena cujo conteúdo só o servidor conhece, arquivar muda em qual
   * aba a cena aparece, e excluir some com ela. Adivinhar qualquer um
   * desses no cliente seria desenhar um catálogo que talvez não exista.
   */
  async function comCena(cena: DadosCartaoCena, escrita: () => Promise<{ ok: boolean; erro?: string }>, falha: string) {
    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      const r = await escrita();
      if (!r.ok) { anotarErro(cena.id, r.erro ?? falha); return false; }
      await recarregar();
      return true;
    } catch (e) {
      anotarErro(cena.id, e instanceof Error ? e.message : falha);
      return false;
    } finally {
      marcarOcupada(cena.id, false);
    }
  }

  async function duplicar(cena: DadosCartaoCena, modo: ModoDuplicacao) {
    await comCena(cena,
      () => duplicarCenaAction({ campaignId: p.campaignId, sceneId: cena.id, modo }),
      "Falha ao duplicar a cena.");
  }

  async function arquivar(cena: DadosCartaoCena) {
    const ok = await comCena(cena,
      () => arquivarCenaAction({ campaignId: p.campaignId, sceneId: cena.id }),
      "Falha ao arquivar a cena.");
    // Arquivar a cena ABERTA deixaria o narrador numa cena congelada,
    // com as ferramentas todas respondendo "restaure antes de editar"
    // sem que nada na tela dissesse o porquê. Quem sabe pra onde levá-lo
    // é o `VttClient` — daqui só sai o aviso de que a cena saiu de uso.
    if (ok && cena.id === p.cenaVistaId) p.onCenaSaiuDeUso?.(cena.id);
  }

  async function restaurar(cena: DadosCartaoCena) {
    await comCena(cena,
      () => restaurarCenaAction({ campaignId: p.campaignId, sceneId: cena.id }),
      "Falha ao restaurar a cena.");
  }

  async function excluir(cena: DadosCartaoCena) {
    const ok = await comCena(cena,
      () => excluirCenaAction({ campaignId: p.campaignId, sceneId: cena.id }),
      "Falha ao excluir a cena.");
    if (ok && cena.id === p.cenaVistaId) p.onCenaSaiuDeUso?.(cena.id);
  }

  // ── Pastas ─────────────────────────────────────────────────────────
  async function criarPastaNova() {
    const nome = nomePastaNova.trim();
    if (nome.length === 0) return;
    try {
      // O PAI É EXPLÍCITO, nunca "onde eu estava": quem quer subpasta
      // pede pelo botão de dentro da pasta, e o de cima cria na raiz.
      const r = await criarPastaAction({ campaignId: p.campaignId, nome, parentId: paiDaPastaNova });
      if (!r.ok) { setErro(r.erro ?? "Falha ao criar a pasta."); return; }
      setNomePastaNova("");
      setCriandoPasta(false);
      setPaiDaPastaNova(null);
      // A pasta nova nasce DENTRO de outra: abre a de cima, senão ela
      // aparece fechada e parece que nada aconteceu.
      if (paiDaPastaNova) setExpandidas((e) => new Set(e).add(paiDaPastaNova));
      setErro(null);
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha inesperada ao criar a pasta.");
    }
  }

  async function renomearPastaPor(pasta: PastaCena, nome: string) {
    marcarOcupada(pasta.id, true);
    anotarErro(pasta.id, null);
    try {
      const r = await renomearPastaAction({ campaignId: p.campaignId, folderId: pasta.id, nome });
      if (!r.ok) { anotarErro(pasta.id, r.erro ?? "Não foi possível renomear a pasta."); return; }
      await recarregar();
    } finally {
      marcarOcupada(pasta.id, false);
    }
  }

  async function moverJogadoresPara(cena: DadosCartaoCena, userIds: string[]) {
    // Desmarcar todo mundo significa "ninguém aqui" — e a forma de
    // dizer isso ao servidor é mandar os removidos de volta ao palco,
    // não mandar uma lista vazia (que a RPC recusa, e com razão: lista
    // vazia é quase sempre engano).
    const aqui = new Set(jogadores.filter((j) => j.sceneId === cena.id).map((j) => j.userId));
    const paraCa = userIds.filter((id) => !aqui.has(id));
    const paraFora = [...aqui].filter((id) => !userIds.includes(id));
    const palco = p.cenaApresentadaId ?? null;

    marcarOcupada(cena.id, true);
    anotarErro(cena.id, null);
    try {
      if (paraCa.length > 0) {
        const r = await moverJogadoresAction({ campaignId: p.campaignId, userIds: paraCa, sceneId: cena.id });
        if (!r.ok) { anotarErro(cena.id, r.erro ?? "Não foi possível mover os jogadores."); return; }
      }
      if (paraFora.length > 0 && palco) {
        const r = await moverJogadoresAction({ campaignId: p.campaignId, userIds: paraFora, sceneId: palco });
        if (!r.ok) { anotarErro(cena.id, r.erro ?? "Não foi possível devolver os jogadores."); return; }
      }
      await recarregar();
    } catch (e) {
      anotarErro(cena.id, e instanceof Error ? e.message : "Falha inesperada ao mover jogadores.");
    } finally {
      marcarOcupada(cena.id, false);
    }
  }

  async function reagrupar() {
    if (reagrupandoRef.current) return;
    reagrupandoRef.current = true;
    setReagrupando(true);
    try {
      const r = await reagruparJogadoresAction({ campaignId: p.campaignId });
      if (!r.ok) { setErro(r.erro ?? "Falha ao reagrupar a mesa."); return; }
      setErro(null);
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha inesperada ao reagrupar.");
    } finally {
      reagrupandoRef.current = false;
      setReagrupando(false);
    }
  }

  async function reagruparNaCena(cena: DadosCartaoCena) {
    setCenaReagrupandoId(cena.id);
    try {
      await moverJogadoresPara(cena, jogadores.map((j) => j.userId));
    } finally {
      setCenaReagrupandoId(null);
    }
  }

  async function excluirPastaPor(pasta: PastaCena, nomeConfirmacao: string) {
    marcarOcupada(pasta.id, true);
    anotarErro(pasta.id, null);
    try {
      const r = await excluirPastaAction({ campaignId: p.campaignId, folderId: pasta.id, nomeConfirmacao });
      if (!r.ok) { anotarErro(pasta.id, r.erro ?? "Não foi possível excluir a pasta."); return; }
      // A cena APRESENTADA sobrevive à cascata e sobe um nível (0129).
      // Isso precisa ser DITO: quem apagou "Ato I" e vê uma cena dele
      // reaparecer na raiz merece saber que não foi engano.
      if (r.dados?.preservada) {
        setAviso(`"${r.dados.preservada}" não foi apagada: a mesa está nela. Ela subiu um nível.`);
      }
      await recarregar();
    } finally {
      marcarOcupada(pasta.id, false);
    }
  }

  async function arquivarPastaPor(pasta: PastaCena) {
    marcarOcupada(pasta.id, true);
    anotarErro(pasta.id, null);
    try {
      const r = await arquivarPastaAction({ campaignId: p.campaignId, folderId: pasta.id });
      if (!r.ok) { anotarErro(pasta.id, r.erro ?? "Não foi possível arquivar a pasta."); return; }
      // Mesma regra da exclusão (0129/0130): a cena APRESENTADA não vai
      // junto, porque arquivar a cena em uso deixaria a mesa numa cena
      // congelada. Se ficou pra trás, isso tem que ser dito.
      if (r.dados?.preservada) {
        setAviso(`"${r.dados.preservada}" continua no catálogo: a mesa está nela.`);
      }
      // Estar DENTRO da pasta que acabou de sair do catálogo deixaria a
      // grade apontando pra um lugar que já não é navegável.
      if (pastaAtual === pasta.id) setPastaAtual(pasta.parentId);
      await recarregar();
    } finally {
      marcarOcupada(pasta.id, false);
    }
  }

  async function desarquivarPastaPor(pasta: PastaCena) {
    marcarOcupada(pasta.id, true);
    anotarErro(pasta.id, null);
    try {
      const r = await desarquivarPastaAction({ campaignId: p.campaignId, folderId: pasta.id });
      if (!r.ok) { anotarErro(pasta.id, r.erro ?? "Não foi possível devolver a pasta."); return; }
      await recarregar();
    } finally {
      marcarOcupada(pasta.id, false);
    }
  }

  /**
   * Quantas cenas e subpastas vão junto com esta pasta — o número que a
   * confirmação mostra. Calculado aqui, com os dados que a gaveta já
   * tem, e não pedido ao servidor: é informação pra DECIDIR, e ela
   * precisa aparecer antes de qualquer chamada.
   */
  function pesoDaPasta(pastaId: string): { cenas: number; subpastas: number } {
    const dentro = new Set<string>([pastaId]);
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const f of pastas) {
        if (f.parentId && dentro.has(f.parentId) && !dentro.has(f.id)) { dentro.add(f.id); mudou = true; }
      }
    }
    return {
      cenas: todas.filter((c) => c.pastaId && dentro.has(c.pastaId)).length,
      subpastas: dentro.size - 1,
    };
  }

  /**
   * A DESCENDÊNCIA de uma pasta, ela inclusa. Serve pro arrasto: soltar
   * uma pasta dentro da própria descendência é o ciclo que a 0117
   * recusa no banco — e recusa certo, mas deixar o alvo acender pra
   * depois responder erro é ensinar pela negativa.
   */
  function descendencia(pastaId: string): ReadonlySet<string> {
    const dentro = new Set<string>([pastaId]);
    let mudou = true;
    while (mudou) {
      mudou = false;
      for (const f of pastas) {
        if (f.parentId && dentro.has(f.parentId) && !dentro.has(f.id)) { dentro.add(f.id); mudou = true; }
      }
    }
    return dentro;
  }

  /** Este arrasto de pasta pode terminar aqui? */
  function podeSoltarPastaEm(destino: string | null): boolean {
    const id = pastaArrastada;
    if (!id) return false;
    const origem = pastas.find((f) => f.id === id);
    if (!origem || origem.parentId === destino) return false;
    return destino === null || !descendencia(id).has(destino);
  }

  /**
   * REANINHAR uma pasta: pra dentro de outra, ou pra fora (raiz, pelo
   * "Todas" e pela trilha). A profundidade e o ciclo são regra de
   * servidor (0117) — aqui só não se oferece o que ele recusaria.
   */
  async function moverPasta(folderId: string, destino: string | null) {
    setPastaAlvo(null);
    setPastaArrastada(null);
    if (!podeSoltarPastaEmDado(folderId, destino)) return;
    marcarOcupada(folderId, true);
    anotarErro(folderId, null);
    try {
      const r = await moverPastaAction({ campaignId: p.campaignId, folderId, novoParentId: destino });
      if (!r.ok) { anotarErro(folderId, r.erro ?? "Não foi possível mover a pasta."); return; }
      if (destino) setExpandidas((e) => new Set(e).add(destino));
      await recarregar();
    } finally {
      marcarOcupada(folderId, false);
    }
  }

  /** Mesma regra de `podeSoltarPastaEm`, mas para um id explícito — o
      estado já foi limpo quando o `drop` chega. */
  function podeSoltarPastaEmDado(folderId: string, destino: string | null): boolean {
    const origem = pastas.find((f) => f.id === folderId);
    if (!origem || origem.parentId === destino) return false;
    return destino === null || !descendencia(folderId).has(destino);
  }

  /**
   * Arrastar uma cena para uma pasta (ou para o breadcrumb, que é a
   * forma de tirá-la de onde está).
   */
  async function moverCena(sceneId: string, destino: string | null) {
    setPastaAlvo(null);
    setArrastandoId(null);
    const cena = (cenasRef.current ?? []).find((c) => c.id === sceneId);
    if (!cena || cena.pastaId === destino) return;
    marcarOcupada(sceneId, true);
    anotarErro(sceneId, null);
    try {
      const r = await moverCenaParaPastaAction({ campaignId: p.campaignId, sceneId, folderId: destino });
      if (!r.ok) { anotarErro(sceneId, r.erro ?? "Não foi possível mover a cena."); return; }
      await recarregar();
    } finally {
      marcarOcupada(sceneId, false);
    }
  }

  /**
   * Reordena otimista e confirma no servidor, uma de cada vez.
   *
   * Otimista porque arrastar precisa responder no frame do gesto.
   * Enfileirada porque `reorder_vtt_scenes` reescreve o bloco inteiro e
   * duas em voo se atropelariam no banco.
   *
   * Quando o servidor recusa, a reconciliação é uma RELEITURA, não a
   * lista de antes: com fila, "antes" é ambíguo (qual das enfileiradas?)
   * e restaurar um instantâneo qualquer deixaria uma ordem que nunca
   * existiu nem no cliente nem no banco. O catálogo do servidor é a
   * única resposta que não inventa nada.
   */
  function aplicarOrdem(nova: DadosCartaoCena[]) {
    const epoca = epocaOrdemRef.current;
    const ids = nova.map((c) => c.id);
    setCenas(nova.map((c, i) => ({ ...c, ordem: i })));
    setErro(null);

    pendentesOrdemRef.current++;
    setReordenando(true);
    filaOrdemRef.current = filaOrdemRef.current
      .then(async () => {
        if (epoca !== epocaOrdemRef.current) return; // a fila foi invalidada por uma falha anterior
        const r = await reordenarCenasAction({ campaignId: p.campaignId, sceneIds: ids })
          .catch((e) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Falha ao reordenar." }));
        if (!r.ok) {
          epocaOrdemRef.current++;
          setErro(r.erro ?? "Falha ao reordenar as cenas.");
          await recarregar();
        }
      })
      .finally(() => {
        pendentesOrdemRef.current--;
        if (pendentesOrdemRef.current === 0) setReordenando(false);
      });
  }

  function mover(id: string, direcao: -1 | 1) {
    const lista = cenasRef.current ?? [];
    const de = lista.findIndex((c) => c.id === id);
    const para = de + direcao;
    if (de < 0 || para < 0 || para >= lista.length) return;
    const nova = [...lista];
    [nova[de], nova[para]] = [nova[para], nova[de]];
    aplicarOrdem(nova);
  }

  function soltarSobre(alvo: string) {
    const lista = cenasRef.current ?? [];
    const origem = arrastandoId;
    setArrastandoId(null);
    setAlvoId(null);
    if (!origem || origem === alvo) return;
    const de = lista.findIndex((c) => c.id === origem);
    const para = lista.findIndex((c) => c.id === alvo);
    if (de < 0 || para < 0) return;
    const nova = [...lista];
    const [movida] = nova.splice(de, 1);
    nova.splice(para, 0, movida);
    aplicarOrdem(nova);
  }

  const todas = cenas ?? [];
  const arquivadas = todas.filter((c) => c.arquivadaEm !== null);
  /**
   * Pastas ARQUIVADAS (0130). Elas saem do trilho do catálogo e vão
   * pra aba Arquivo com as cenas dentro — a lista de lá deixou de ser
   * plana justamente pra não desmanchar o conjunto que foi arquivado
   * junto.
   */
  const pastasArquivadas = (pastas ?? []).filter((f) => f.arquivadaEm !== null);
  const pastasAtivas = (pastas ?? []).filter((f) => f.arquivadaEm === null);
  const idsPastasArquivadas = new Set(pastasArquivadas.map((f) => f.id));
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const buscando = termo.length > 0;

  /**
   * A lista, em três recortes que NÃO se combinam:
   *
   *   · busca — achata tudo, ignora pasta E arquivo. Quem procura quer
   *     encontrar, e lembrar de conferir duas abas é trabalho do
   *     programa, não de quem usa;
   *   · arquivo — as arquivadas, em qualquer pasta. Arquivar é sobre
   *     estar em uso, não sobre onde está guardado;
   *   · catálogo — as em uso da pasta ABERTA.
   */
  const lista = buscando
    ? todas.filter((c) =>
        c.nome.toLocaleLowerCase("pt-BR").includes(termo)
        || (c.local ?? "").toLocaleLowerCase("pt-BR").includes(termo))
    : verArquivo
      // Sob uma pasta arquivada, a cena aparece DENTRO dela (logo
      // abaixo) — não também solta na grade. Repetir a mesma cena nos
      // dois lugares faria a aba Arquivo mentir na contagem.
      ? arquivadas.filter((c) => c.id === edicaoMini?.id || !(c.pastaId && idsPastasArquivadas.has(c.pastaId)))
      // `null` deixou de significar "as da raiz" e passou a significar
      // TODAS: a pergunta que se faz ao abrir o catálogo é "que cenas
      // eu tenho?", e responder com um subconjunto que depende de onde
      // a pessoa estava obrigava a entrar em cada pasta pra ter
      // certeza. Pasta é filtro, não esconderijo.
      : pastaAtual === null
        ? todas.filter((c) => c.arquivadaEm === null)
        : todas.filter((c) => c.arquivadaEm === null && c.pastaId === pastaAtual);

  /** As subpastas da pasta aberta. Somem na busca e no arquivo. */
  const subpastas = (buscando || verArquivo)
    ? []
    : pastas.filter((f) => f.parentId === pastaAtual).sort((a, b) => a.ordem - b.ordem);

  const pastaPorId = new Map(pastas.map((f) => [f.id, f]));
  const subpastaMenu = menuSubpasta ? pastaPorId.get(menuSubpasta.id) : null;
  const cenaMini = menuMini ? todas.find((c) => c.id === menuMini.id) : null;
  const jogadorMenu = menuJogador ? jogadores.find((j) => j.userId === menuJogador.id) : null;
  const destinoMesa = todas.find((c) => c.id === p.cenaApresentadaId && c.arquivadaEm === null);
  const cenasParaMover = todas.filter((c) => c.arquivadaEm === null);
  const jogadorMovendo = jogadores.find((j) => j.userId === movendoJogador);
  const itensMenuJogador: ItemMenuContextual[] = jogadorMenu ? [
    { id: "mover", rotulo: "Mover para…", icone: <FolderOpen size={14} />, desabilitado: !cenasParaMover.some((c) => c.id !== jogadorMenu.sceneId),
      onSelecionar: () => setMovendoJogador(jogadorMenu.userId) },
    { id: "voltar", rotulo: "Voltar para a cena da mesa", icone: <Undo2 size={14} />, desabilitado: !destinoMesa || jogadorMenu.sceneId === destinoMesa.id,
      onSelecionar: () => { if (destinoMesa) void mandarJogador(jogadorMenu.userId, destinoMesa, true); } },
    { id: "perfil", rotulo: "Abrir perfil", icone: <UserRound size={14} />, onSelecionar: () => window.open(`/perfil?userId=${encodeURIComponent(jogadorMenu.userId)}`, "_blank", "noopener,noreferrer") },
  ] : [];

  function editarCenaDaMiniatura(cena: DadosCartaoCena, modo: EdicaoCartaoCena) {
    setBusca("");
    setPastaAtual(cena.pastaId && !idsPastasArquivadas.has(cena.pastaId) ? cena.pastaId : null);
    setVerArquivo(cena.arquivadaEm !== null);
    setEdicaoMini({ id: cena.id, modo });
  }
  const cenasPorPasta = new Map<string, number>();
  for (const c of todas) {
    if (c.arquivadaEm !== null || !c.pastaId) continue;
    cenasPorPasta.set(c.pastaId, (cenasPorPasta.get(c.pastaId) ?? 0) + 1);
  }

  /**
   * Os mini-cartões de uma pasta (ou de "Todas", com `pastaId`
   * indefinido = sem filtro). Uma função só pros dois casos: a linha do
   * topo e as pastas mostram a MESMA lista, com a mesma aparência e o
   * mesmo clique — o que muda é o filtro.
   */
  /**
   * UM RAMO DA ÁRVORE. As subpastas moram DENTRO da caixa da pasta-mãe,
   * no mesmo lugar em que os mini-cartões de cena moram — porque é onde
   * elas estão de verdade. Antes eram irmãs na mesma lista, "dentro"
   * dito só por um recuo de 14px: recuo é uma promessa que a caixa não
   * cumpria, e uma subpasta lia como pasta de raiz mal alinhada.
   */
  function ramoDePasta(f: PastaCena): React.ReactNode {
    const filhas = pastasAtivas.filter((x) => x.parentId === f.id);
    const cenasDaPasta = cenasPorPasta.get(f.id) ?? 0;
    return (
      <LinhaPasta
        key={f.id}
        pasta={f}
        aberta={pastaAtual === f.id && !verArquivo}
        quantidade={cenasDaPasta}
        subpastas={filhas.length}
        expandida={expandidas.has(f.id)}
        onAlternarExpansao={() => alternarExpansao(f.id)}
        cenas={<>
          {filhas.length > 0 && (
            <ul className="rv-pasta-subpastas">{filhas.map(ramoDePasta)}</ul>
          )}
          {listaDeCenas(f.id)}
        </>}
        ocupada={ocupadas[f.id] === true}
        erro={errosPorCena[f.id] ?? null}
        onAbrir={() => { setVerArquivo(false); setPastaAtual(f.id); }}
        onRenomear={(nome) => void renomearPastaPor(f, nome)}
        onExcluir={(nomeConfirmacao) => void excluirPastaPor(f, nomeConfirmacao)}
        onArquivar={() => void arquivarPastaPor(f)}
        peso={pesoDaPasta(f.id)}
        arrastavel
        arrastando={pastaArrastada === f.id}
        onDragStart={(e) => {
          // SÓ ESTA CAIXA. `dragstart` borbulha, e dentro da pasta há
          // outras coisas que se arrastam — um mini-cartão de cena, uma
          // subpasta. Sem a checagem, pegar uma delas anunciava a pasta
          // de fora como a coisa em trânsito.
          if (e.target !== e.currentTarget) return;
          e.stopPropagation();
          setPastaArrastada(f.id);
          e.dataTransfer.setData(MIME_PASTA_CENA, f.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => { setPastaArrastada(null); setPastaAlvo(null); }}
        alvoDeArrasto={pastaAlvo === f.id && (arrastandoId !== null || pastaArrastada !== null)}
        onDragOver={(e) => {
          if (!arrastandoId && !podeSoltarPastaEm(f.id)) return;
          // PARA AQUI. Sem isto o `dragover` sobe até a pasta-mãe, e o
          // realce acendia nas duas — ou só na de fora, que é a errada.
          e.stopPropagation();
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setPastaAlvo(f.id);
        }}
        onDragLeave={(e) => {
          // Só quando o cursor sai DA CAIXA. Entrar num filho dispara
          // `dragleave` no pai, e limpar ali fazia o realce piscar.
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setPastaAlvo((a) => (a === f.id ? null : a));
        }}
        onDrop={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (pastaArrastada) { void moverPasta(pastaArrastada, f.id); return; }
          if (arrastandoId) void moverCena(arrastandoId, f.id);
        }}
      />
    );
  }

  function listaDeCenas(pastaId: string | null | undefined) {
    return miniCartoes(todas.filter((c) => c.arquivadaEm === null && (pastaId === undefined || c.pastaId === pastaId)));
  }

  /**
   * O mesmo, para a aba Arquivo: as cenas ARQUIVADAS de uma pasta
   * arquivada. Mesma aparência de propósito — quem devolve a pasta
   * precisa reconhecer, aqui, o conjunto que arquivou lá.
   */
  function listaDeCenasArquivadas(pastaId: string) {
    return miniCartoes(arquivadas.filter((c) => c.pastaId === pastaId));
  }

  function miniCartoes(cenas: DadosCartaoCena[]) {
    if (cenas.length === 0) return null;
    return (
      <ListaRolavel className="rv-pasta-cenas" data-testid="pasta-cenas">
        {cenas.map((c) => (
          <MiniCartaoCena
            key={c.id}
            nome={c.nome}
            miniaturaUrl={c.miniaturaImageId ? miniaturas[c.miniaturaImageId] ?? null : null}
            vista={c.id === p.cenaVistaId}
            jogadoresAqui={jogadores.filter((j) => j.sceneId === c.id)}
            totalJogadores={jogadores.length}
            ocupada={ocupadas[c.id] === true}
            onAbrir={() => p.onAbrir(c.id)}
            menuAberto={menuMini?.id === c.id}
            onMenu={(x, y, gatilho, alternar) => {
              gatilhoMini.current = gatilho;
              setMenuMini((atual) => alternar && atual?.id === c.id ? null : { id: c.id, x, y });
            }}
            arrastavel={!verArquivo}
            arrastando={arrastandoId === c.id}
            onArrastarInicio={(e) => {
              setArrastandoId(c.id);
              e.dataTransfer.effectAllowed = "move";
              // Firefox não inicia arrasto sem carga.
              e.dataTransfer.setData("text/plain", c.id);
            }}
            onArrastarFim={() => { setArrastandoId(null); setPastaAlvo(null); }}
          />
        ))}
      </ListaRolavel>
    );
  }

  useEffect(() => {
    if (!menuMini) return;
    menuMiniRef.current?.focus({ preventScroll: true });
    const fora = (event: PointerEvent) => {
      const alvo = event.target as Node;
      if (!menuMiniRef.current?.contains(alvo) && !gatilhoMini.current?.contains(alvo)) setMenuMini(null);
    };
    const escapar = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuMini(null);
      gatilhoMini.current?.focus();
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", escapar);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", escapar);
    };
  }, [menuMini]);

  /** As duas saídas que quem abre um menu espera: clicar fora e Escape. */
  useEffect(() => {
    if (!menuNovaAberto) return;
    const foraDaqui = (e: MouseEvent) => {
      if (!menuNovaRef.current?.contains(e.target as Node)) setMenuNovaAberto(false);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuNovaAberto(false); };
    document.addEventListener("mousedown", foraDaqui);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", foraDaqui);
      document.removeEventListener("keydown", escape);
    };
  }, [menuNovaAberto]);

  /** A pasta aberta, quando há uma — o alvo do menu da área de conteúdo. */
  const pastaAberta = pastaAtual !== null ? pastaPorId.get(pastaAtual) ?? null : null;

  /** A corrente do breadcrumb, da raiz até a pasta aberta. */
  const trilha: PastaCena[] = [];
  for (let id = pastaAtual; id !== null; ) {
    const f = pastaPorId.get(id);
    if (!f) break;
    trilha.unshift(f);
    id = f.parentId;
  }

  /** Quem foi MANDADO para algum lugar — só esses precisam de reagrupar. */
  const separados = jogadores.filter((j) => j.atribuido);

  const vazio = !carregando && !erro && lista.length === 0 && subpastas.length === 0
    && !(verArquivo && pastasArquivadas.length > 0);

  /** O nome da cena de um jogador, para o trilho da direita. */
  const nomeDaCena = (sceneId: string | null) =>
    sceneId ? todas.find((c) => c.id === sceneId)?.nome ?? null : null;

  const emEdicao = todas.find((c) => c.id === configurandoId) ?? null;

  /* PORTAL para o `body`: a gaveta é do TOPO DA TELA, e montada onde
     estava (dentro do palco) ela herdava a largura do palco — parava
     antes do painel lateral, exatamente onde uma gaveta não pode
     parar. Um ancestral com `filter`/`transform` também vira bloco
     recipiente de `position: fixed`, e o palco tem os dois. */
  return createPortal(
    <GavetaCasca
      modo={
        carregando && cenas === null ? "Carregando o catálogo"
          // A fila não trava o gesto, mas também não é invisível: a
          // ordem na tela ainda não é a ordem confirmada.
          : reordenando ? "Salvando a ordem…"
          : verArquivo ? `Arquivo — ${arquivadas.length === 1 ? "1 cena" : `${arquivadas.length} cenas`}`
          : lista.length === 1 ? "1 cena"
          : `${lista.length} cenas`
      }
      busca={busca}
      onBusca={setBusca}
      onFechar={p.onFechar}
      acoes={<>
        {/* Criar some na aba de arquivo: uma cena nova nasce em uso, e
            oferecer "Nova cena" ali prometeria criar algo arquivado,
            que não existe. */}
        {!verArquivo && (
          <>
            <span className="rv-gav-menu-casca" ref={menuNovaRef}>
              <button
                type="button" className="botao botao--laranja botao--tonal botao--p" data-testid="cena-nova"
                aria-haspopup="menu" aria-expanded={menuNovaAberto}
                disabled={criando}
                onClick={() => setMenuNovaAberto((a) => !a)}
              >
                <Plus size={15} aria-hidden="true" /> Nova cena
                <ChevronDown size={13} aria-hidden="true" className="rv-btn-chevron" />
              </button>
              {menuNovaAberto && (
                <span className="rv-cena-menu rv-gav-menu" role="menu" data-testid="cena-nova-menu">
                  <button
                    type="button" role="menuitem" className="rv-cena-menu-item"
                    data-testid="cena-nova-do-zero"
                    onClick={() => { setMenuNovaAberto(false); setCriando(true); }}
                  >
                    <FilePlus2 size={14} aria-hidden="true" /> Do zero
                  </button>
                  <button
                    type="button" role="menuitem" className="rv-cena-menu-item"
                    data-testid="cena-de-mapa-abrir"
                    onClick={() => { setMenuNovaAberto(false); setErroMapa(null); setEnvioMapa(true); }}
                  >
                    <ImagePlus size={14} aria-hidden="true" /> A partir de um mapa
                  </button>
                </span>
              )}
            </span>
            <button
              type="button" className="botao botao--neutro botao--p botao--icone" data-testid="pasta-nova"
              aria-label="Nova pasta"
              // Sem trava de nível: este botão cria SEMPRE na raiz, e a
              // raiz nunca está cheia. O quarto nível (0117) é problema
              // do botão de dentro da pasta, que é quem aninha.
              disabled={criandoPasta}
              onClick={() => { setPaiDaPastaNova(null); setCriandoPasta(true); }}
            >
              <FolderPlus size={15} aria-hidden="true" />
              {/* A dica diz ONDE a pasta vai nascer: com o trilho à
                  esquerda, a pasta selecionada é o destino, e sem isso
                  "Nova pasta" não conta a metade que importa. */}
              {/* A dica diz ONDE — e aqui o onde é sempre o mesmo. */}
              <span className="rv-dica rv-dica--abaixo">Nova pasta no catálogo</span>
            </button>
          </>
        )}
        {/* SEMPRE VISÍVEL, mesmo com o arquivo vazio. Ele só aparecia
            depois que algo já tinha sido arquivado — o que funcionava
            enquanto arquivar era ação do CARTÃO (descobre-se lá, o
            botão aparece depois). Com pasta também arquivando, isso
            escondia a saída justamente de quem está decidindo entre
            arquivar e apagar. Desabilitado quando não há nada: a
            função fica visível sem prometer uma lista vazia. */}
        {(
          <button
            type="button" className="botao botao--neutro botao--p" data-tipo="arquivo"
            aria-pressed={verArquivo}
            data-testid="cenas-ver-arquivo"
            disabled={arquivadas.length === 0 && pastasArquivadas.length === 0 && !verArquivo}
            title={arquivadas.length === 0 && pastasArquivadas.length === 0 ? "Nada arquivado ainda" : undefined}
            onClick={() => setVerArquivo((v) => !v)}
          >
            {verArquivo
              ? <><Undo2 size={14} aria-hidden="true" /> Voltar</>
              : <><Archive size={14} aria-hidden="true" /> Arquivo ({arquivadas.length + pastasArquivadas.length})</>}
          </button>
        )}
      </>}
      linhaNova={criandoPasta ? <>
          {criandoPasta && (
            <div className="rv-cena-nova">
              <input
                ref={campoPastaRef}
                className="rv-cena-campo"
                value={nomePastaNova}
                maxLength={80}
                placeholder={paiDaPastaNova
                  ? `Nome da pasta dentro de ${pastas.find((f) => f.id === paiDaPastaNova)?.nome ?? ""}`
                  : "Nome da pasta"}
                aria-label="Nome da nova pasta"
                data-testid="pasta-nova-nome"
                onChange={(e) => setNomePastaNova(e.target.value)}
                onKeyDown={(e) => {
                  if (ehEnter(e)) { e.preventDefault(); void criarPastaNova(); }
                  if (e.key === "Escape") { e.preventDefault(); setCriandoPasta(false); setNomePastaNova(""); setPaiDaPastaNova(null); }
                }}
              />
              <button
                type="button" className="botao botao--laranja botao--tonal botao--p" data-testid="pasta-nova-confirmar"
                disabled={nomePastaNova.trim().length === 0} onClick={() => void criarPastaNova()}
              >Criar pasta</button>
              <button type="button" className="botao botao--neutro botao--ghost botao--p" onClick={() => { setCriandoPasta(false); setNomePastaNova(""); setPaiDaPastaNova(null); }}>
                Cancelar
              </button>
            </div>
          )}
        </> : undefined}
      trilho={/* TRILHO DE PASTAS — a árvore inteira, sempre visível. Antes as
            pastas moravam MISTURADAS às cenas na mesma lista, e a única
            forma de saber que existia uma "Ato II" era entrar na "Ato
            I" e voltar. Pasta é caminho, cena é destino: são duas
            colunas, não uma lista de coisas equivalentes. */
        !buscando ? (
          <nav
            className="rv-gav-trilho" aria-label="Pastas do catálogo" data-testid="cenas-trilho"
            /* A ÁREA VAZIA DO TRILHO É A RAIZ. Ela era só o fundo atrás
               dos cartões, e tirar algo de uma pasta exigia acertar o
               cartão "Todas" ou um degrau de 9,5px na trilha — alvos
               que ninguém tenta. "Fora da pasta" é o vazio à volta
               dela, e é onde a mão vai. Mesma ideia da área da lista em
               Personagens, que acende inteira como container de raiz. */
            data-alvo-raiz={pastaAlvo === "__raiz__" && (arrastandoId !== null || pastaArrastada !== null) ? "" : undefined}
            onDragOver={(e) => {
              // O que já tem dono não sobe: cada cartão do trilho é um
              // destino próprio, e sem isto o vazio roubaria todos.
              if ((e.target as HTMLElement).closest(".rv-pasta-linha")) return;
              if (!arrastandoId && !podeSoltarPastaEm(null)) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              setPastaAlvo("__raiz__");
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
              setPastaAlvo((a) => (a === "__raiz__" ? null : a));
            }}
            onDrop={(e) => {
              if ((e.target as HTMLElement).closest(".rv-pasta-linha")) return;
              e.preventDefault();
              if (pastaArrastada) { void moverPasta(pastaArrastada, null); return; }
              if (arrastandoId) void moverCena(arrastandoId, null);
            }}
          >
            {/* "TODAS" não é uma pasta, mas é a mesma COISA pra quem
                olha: um caminho com uma contagem e uma lista dentro.
                Por isso usa a casca da linha de pasta (`rv-pasta-linha`)
                em vez de um botão de estilo próprio — o que muda é não
                ter renomear/excluir, porque não há o que renomear nem
                excluir. */}
            <ul className="rv-gav-pastas">
              <li
                className="rv-pasta-linha" data-raiz=""
                data-aberta={pastaAtual === null && !verArquivo ? "" : undefined}
                data-alvo={pastaAlvo === "__raiz__" || undefined}
                onDragOver={(e) => {
                  // "Todas" é a SAÍDA: é aqui que se solta o que se quer
                  // tirar de dentro de alguma pasta — cena ou pasta.
                  if (!arrastandoId && !podeSoltarPastaEm(null)) return;
                  e.preventDefault();
                  setPastaAlvo("__raiz__");
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                  setPastaAlvo((a) => (a === "__raiz__" ? null : a));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (pastaArrastada) { void moverPasta(pastaArrastada, null); return; }
                  if (arrastandoId) void moverCena(arrastandoId, null);
                }}
              >
                <span className="rv-pasta-cabeca">
                  <span className="rv-pasta-icone" aria-hidden="true"><Clapperboard size={15} /></span>
                  <button
                    type="button" className="rv-pasta-nome"
                    aria-current={pastaAtual === null && !verArquivo ? "page" : undefined}
                    data-testid="trilho-raiz"
                    onClick={() => { setVerArquivo(false); setPastaAtual(null); }}
                  >
                    <span className="rv-pasta-nome-txt">Todas</span>
                  </button>
                  <button
                    type="button" className="rv-pasta-expandir"
                    data-testid="trilho-raiz-expandir"
                    aria-expanded={expandidas.has("__todas__")}
                    aria-label={expandidas.has("__todas__") ? "Recolher todas as cenas" : "Ver todas as cenas"}
                    disabled={todas.filter((c) => c.arquivadaEm === null).length === 0}
                    onClick={() => alternarExpansao("__todas__")}
                  >
                    <span className="rv-pasta-contagem">
                      {todas.filter((c) => c.arquivadaEm === null).length}
                    </span>
                    <ChevronDown size={13} aria-hidden="true" />
                  </button>
                </span>
                {expandidas.has("__todas__") && listaDeCenas(undefined)}
              </li>
            </ul>

            {pastasAtivas.some((f) => f.parentId === null) && (
              <ul className="rv-gav-pastas">
                {pastasAtivas.filter((f) => f.parentId === null).map(ramoDePasta)}
              </ul>
            )}
          </nav>
        ) : undefined}
      conteudo={<div
        className="rv-gav-area"
        /* A ÁREA DA PASTA ABERTA É A PRÓPRIA PASTA. Arrastar uma cena
           de "Todas" pra dentro da pasta que está aberta não tinha onde
           terminar: o destino estava na tela inteira à frente, e o
           único alvo era a linha dela no trilho, do outro lado.
           O vazio entre os cartões é o lugar mais óbvio pra soltar, e
           agora é ele mesmo. */
        data-alvo={pastaAlvo === "__area__" ? "" : undefined}
        onDragOver={(e) => {
          if ((e.target as HTMLElement).closest(".rv-cena-ladrilho, .rv-subpasta-cartao, .rv-pasta-degrau")) return;
          if (!arrastandoId && !podeSoltarPastaEm(pastaAtual)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          setPastaAlvo("__area__");
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setPastaAlvo((a) => (a === "__area__" ? null : a));
        }}
        onDrop={(e) => {
          if ((e.target as HTMLElement).closest(".rv-cena-ladrilho, .rv-subpasta-cartao, .rv-pasta-degrau")) return;
          e.preventDefault();
          if (pastaArrastada) { void moverPasta(pastaArrastada, pastaAtual); return; }
          if (arrastandoId) void moverCena(arrastandoId, pastaAtual);
        }}
        /* A ÁREA INTEIRA da pasta aberta é alvo do botão direito, não
           só a trilha: dentro de uma pasta, "esta pasta" é o lugar onde
           se está — inclusive o vazio entre os cartões. */
        onContextMenu={(e) => {
          if (!pastaAberta || verArquivo || e.defaultPrevented ||
              (e.target instanceof Element && e.target.closest("input,textarea,select,button,[role=menu]"))) return;
          e.preventDefault();
          setMenuAberta(posicaoNoCursor(e));
        }}
      >
          {/* A trilha do caminho continua existindo mesmo com o trilho
              ao lado, e não por redundância: ela é o ALVO DE SOLTURA
              que tira uma cena da pasta. Sem ela, "mover pra fora"
              precisaria de um menu com a árvore inteira dentro. */}
          {!buscando && (
            <nav
              className="rv-pasta-caminho"
              aria-label="Caminho da pasta aberta"
              data-testid="cenas-trilha"
              /* A trilha só se anuncia como saída quando há o que sair
                 — fora do arrasto ela volta a ser só o caminho. */
              data-recebendo={arrastandoId !== null || pastaArrastada !== null ? "" : undefined}
            >
              <button type="button" className="rv-pasta-degrau"
                aria-current={pastaAtual === null ? "page" : undefined}
                data-testid="trilha-raiz"
                onClick={() => setPastaAtual(null)}
                onDragOver={(e) => {
                  if (!arrastandoId && !podeSoltarPastaEm(null)) return;
                  e.preventDefault(); setPastaAlvo("__raiz__");
                }}
                onDragLeave={() => setPastaAlvo(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (pastaArrastada) { void moverPasta(pastaArrastada, null); return; }
                  if (arrastandoId) void moverCena(arrastandoId, null);
                }}
                data-alvo={pastaAlvo === "__raiz__" || undefined}
              >Todas</button>
              {trilha.map((f, i) => (
                <span key={f.id} className="rv-pasta-degrau-casca">
                  <span className="rv-pasta-sep" aria-hidden="true">/</span>
                  <button
                    type="button" className="rv-pasta-degrau"
                    aria-current={i === trilha.length - 1 ? "page" : undefined}
                    data-alvo={pastaAlvo === f.id || undefined}
                    onClick={() => { setEdicaoMini(null); setPastaAtual(f.id); }}
                    onDragOver={(e) => {
                      if (!arrastandoId && !podeSoltarPastaEm(f.id)) return;
                      e.preventDefault(); setPastaAlvo(f.id);
                    }}
                    onDragLeave={() => setPastaAlvo(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (pastaArrastada) { void moverPasta(pastaArrastada, f.id); return; }
                      if (arrastandoId) void moverCena(arrastandoId, f.id);
                    }}
                  >{f.nome}</button>
                </span>
              ))}

              {/* AS AÇÕES DA PASTA ABERTA, VISÍVEIS. O botão direito
                  continua funcionando em toda a área, mas não pode ser
                  a ÚNICA porta: gesto escondido é gesto que só existe
                  pra quem já sabe que ele existe. Aqui, ao lado do nome
                  da pasta em que se está, ele é o lugar óbvio. */}
              {/* NOVA PASTA AQUI DENTRO — o único caminho pra subpasta:
                  o botão de cima do catálogo cria sempre na raiz.
                  Vem antes do ⋮ porque é ação, e o ⋮ é o resto; os dois
                  encostados na direita, longe da trilha, que é
                  navegação. */}
              {pastaAberta && !verArquivo && (
                <button
                  type="button" className="rv-cena-mini-btn rv-pasta-acao-dentro"
                  data-testid="pasta-nova-dentro"
                  aria-label={`Nova pasta dentro de "${pastaAberta.nome}"`}
                  disabled={pastaAberta.nivel >= 4 || criandoPasta}
                  title={pastaAberta.nivel >= 4 ? "As pastas vão até quatro níveis" : undefined}
                  onClick={() => { setPaiDaPastaNova(pastaAberta.id); setNomePastaNova(""); setCriandoPasta(true); }}
                >
                  <FolderPlus size={15} aria-hidden />
                </button>
              )}
              {pastaAberta && !verArquivo && (
                <button
                  type="button" className="rv-cena-mini-btn"
                  ref={botaoMenuPastaRef}
                  aria-label={`Ações da pasta "${pastaAberta.nome}"`}
                  aria-haspopup="menu" aria-expanded={menuAberta !== null}
                  data-testid="pasta-aberta-menu-btn"
                  onClick={() => setMenuAberta(
                    (a) => (a ? null : posicaoAbaixoDe(botaoMenuPastaRef.current)),
                  )}
                >
                  <MoreVertical size={15} aria-hidden />
                </button>
              )}
            </nav>
          )}

          {/* RENOMEAR de dentro da pasta: o campo aparece embaixo da
              trilha, e não no último degrau dela — degrau é botão de
              navegação, e trocá-lo por um input mexeria na largura da
              linha inteira a cada tecla. */}
          {renomeandoAberta !== null && pastaAberta && (
            <span className="rv-cena-editar" data-testid="pasta-aberta-renomear">
              <input
                className="rv-cena-campo"
                autoFocus
                value={renomeandoAberta}
                maxLength={80}
                aria-label={`Novo nome da pasta "${pastaAberta.nome}"`}
                onChange={(e) => setRenomeandoAberta(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); setRenomeandoAberta(null); }
                  if (ehEnter(e)) {
                    e.preventDefault();
                    const limpo = renomeandoAberta.trim();
                    setRenomeandoAberta(null);
                    if (limpo && limpo !== pastaAberta.nome) void renomearPastaPor(pastaAberta, limpo);
                  }
                }}
              />
              <button
                type="button" className="rv-cena-mini-btn" aria-label="Confirmar nome"
                onClick={() => {
                  const limpo = renomeandoAberta.trim();
                  setRenomeandoAberta(null);
                  if (limpo && limpo !== pastaAberta.nome) void renomearPastaPor(pastaAberta, limpo);
                }}
              ><Check size={15} aria-hidden /></button>
              <button
                type="button" className="rv-cena-mini-btn" aria-label="Cancelar"
                onClick={() => setRenomeandoAberta(null)}
              ><X size={15} aria-hidden /></button>
            </span>
          )}

          {/* EXCLUIR de dentro: a MESMA cerimônia da linha do trilho —
              digitar o nome. O preço não pode depender de por onde se
              chegou ao gesto. */}
          {excluindoAberta && pastaAberta && (
            <span className="rv-pasta-confirma" data-testid="pasta-aberta-excluir">
              <span className="rv-pasta-aviso" data-perigo="true">
                {(() => {
                  const peso = pesoDaPasta(pastaAberta.id);
                  const partes = [peso.cenas === 1 ? "1 cena" : `${peso.cenas} cenas`];
                  if (peso.subpastas > 0) partes.push(peso.subpastas === 1 ? "1 subpasta" : `${peso.subpastas} subpastas`);
                  return peso.cenas === 0 && peso.subpastas === 0
                    ? "Esta pasta está vazia. Digite o nome dela para confirmar."
                    : `Apagar esta pasta APAGA ${partes.join(" e ")}. Digite o nome da pasta para confirmar.`;
                })()}
              </span>
              <input
                className="rv-cena-campo"
                autoFocus
                value={confirmaExclusaoAberta}
                placeholder={pastaAberta.nome}
                aria-label={`Digite "${pastaAberta.nome}" para confirmar a exclusão`}
                data-testid="pasta-aberta-excluir-campo"
                onChange={(e) => setConfirmaExclusaoAberta(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); setExcluindoAberta(false); setConfirmaExclusaoAberta(""); }
                }}
              />
              <span className="rv-pasta-confirma-acoes">
                <button
                  type="button" className="botao botao--vermelho botao--outline botao--p"
                  data-testid="pasta-aberta-excluir-confirmar"
                  disabled={confirmaExclusaoAberta.trim() !== pastaAberta.nome}
                  onClick={() => {
                    const nome = confirmaExclusaoAberta.trim();
                    setExcluindoAberta(false);
                    setConfirmaExclusaoAberta("");
                    // Some a pasta que estava aberta: continuar "dentro"
                    // de uma pasta que não existe mais deixaria a grade
                    // vazia sem explicação.
                    setPastaAtual(pastaAberta.parentId);
                    void excluirPastaPor(pastaAberta, nome);
                  }}
                >Excluir</button>
                <button
                  type="button" className="botao botao--neutro botao--ghost botao--p"
                  onClick={() => { setExcluindoAberta(false); setConfirmaExclusaoAberta(""); }}
                >Cancelar</button>
              </span>
            </span>
          )}

          {buscando && (
            <p className="rv-cena-estado" data-testid="cenas-busca-modo">
              {lista.length === 0
                ? `Nada encontrado para “${busca.trim()}”.`
                : `${lista.length === 1 ? "1 cena" : `${lista.length} cenas`} em todas as pastas.`}
            </p>
          )}

          {/* CARREGANDO — só na PRIMEIRA carga. Uma releitura (depois de
              renomear, por exemplo) não pode apagar a lista da tela: o
              catálogo piscaria a cada escrita. */}
          {carregando && cenas === null && (
            <p className="rv-cena-estado" data-testid="cenas-carregando">
              <Loader2 size={14} className="rv-girando" aria-hidden="true" /> Carregando as cenas…
            </p>
          )}

          {aviso && (
            <p className="rv-cena-estado" data-tipo="aviso" role="status" data-testid="cenas-aviso">
              <AlertTriangle size={14} aria-hidden="true" /> {aviso}
              <button type="button" className="botao botao--neutro botao--ghost botao--p" onClick={() => setAviso(null)}>Entendi</button>
            </p>
          )}

          {erro && (
            <p className="rv-cena-estado" data-tipo="erro" role="alert" data-testid="cenas-erro">
              <AlertTriangle size={14} aria-hidden="true" /> {erro}
              <button type="button" className="botao botao--neutro botao--ghost botao--p" onClick={() => void recarregar()}>Tentar de novo</button>
            </p>
          )}

          {vazio && (
            <p className="rv-cena-estado" data-testid="cenas-vazio">
              {verArquivo
                ? "Nada arquivado. Arquivar tira a cena do catálogo sem apagá-la."
                : pastaAtual !== null
                  ? "Pasta vazia. Arraste uma cena para cá, ou crie uma."
                  : "Nenhuma cena ainda. Crie a primeira para começar a preparar."}
            </p>
          )}

          {/* As pastas arquivadas, com as cenas DELAS dentro. A aba
              Arquivo deixou de ser uma lista plana porque arquivar uma
              pasta arquiva um CONJUNTO: desmanchá-lo aqui obrigaria a
              remontar à mão o que se quisesse devolver. */}
          {verArquivo && pastasArquivadas.length > 0 && (
            <ul className="rv-gav-pastas" data-testid="cenas-pastas-arquivadas">
              {pastasArquivadas.map((f) => (
                <LinhaPasta
                  key={f.id}
                  pasta={f}
                  aberta={false}
                  arquivada
                  quantidade={arquivadas.filter((c) => c.pastaId === f.id).length}
                  expandida={expandidas.has(f.id)}
                  onAlternarExpansao={() => alternarExpansao(f.id)}
                  cenas={listaDeCenasArquivadas(f.id)}
                  ocupada={ocupadas[f.id] === true}
                  erro={errosPorCena[f.id] ?? null}
                  // Arquivada, a pasta não é caminho: não há pra onde
                  // navegar enquanto ela estiver fora do catálogo.
                  onAbrir={() => alternarExpansao(f.id)}
                  onRenomear={(nome) => void renomearPastaPor(f, nome)}
                  onDesarquivar={() => void desarquivarPastaPor(f)}
                  onExcluir={(nomeConfirmacao) => void excluirPastaPor(f, nomeConfirmacao)}
                  peso={pesoDaPasta(f.id)}
                  alvoDeArrasto={false}
                  onDragOver={() => {}}
                  onDragLeave={() => {}}
                  onDrop={() => {}}
                />
              ))}
            </ul>
          )}

          {/* AS SUBPASTAS DA PASTA ABERTA, na grade, ANTES das cenas.
              Elas existiam só no trilho da esquerda: entrar numa pasta
              mostrava as cenas dela e nada mais, e uma pasta que só tem
              subpastas aparecia VAZIA — inclusive com o texto "Pasta
              vazia" por cima de um conjunto que estava lá.
              Pastas primeiro porque é assim que se lê um diretório: o
              que leva a outro lugar antes do que é destino. */}
          {!buscando && !verArquivo && pastaAtual !== null && subpastas.length > 0 && (
            <ul className="rv-subpasta-grade" data-testid="cenas-subpastas">
              {subpastas.map((f) => (
                <li
                  key={f.id}
                  className="rv-subpasta-cartao"
                  data-alvo={pastaAlvo === f.id && (arrastandoId !== null || pastaArrastada !== null) ? "" : undefined}
                  data-arrastando={pastaArrastada === f.id ? "" : undefined}
                  data-testid="subpasta-cartao"
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setMenuSubpasta({ id: f.id, posicao: posicaoNoCursor(event) });
                  }}
                  draggable
                  onDragStart={(e) => {
                    if (e.target !== e.currentTarget) return;
                    setPastaArrastada(f.id);
                    e.dataTransfer.setData(MIME_PASTA_CENA, f.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => { setPastaArrastada(null); setPastaAlvo(null); }}
                  onDragOver={(e) => {
                    if (!arrastandoId && !podeSoltarPastaEm(f.id)) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setPastaAlvo(f.id);
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                    setPastaAlvo((a) => (a === f.id ? null : a));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (pastaArrastada) { void moverPasta(pastaArrastada, f.id); return; }
                    if (arrastandoId) void moverCena(arrastandoId, f.id);
                  }}
                >
                  <button
                    type="button" className="rv-subpasta-btn"
                    data-testid="subpasta-abrir"
                    disabled={ocupadas[f.id] === true}
                    onClick={() => setPastaAtual(f.id)}
                  >
                    <span className="rv-subpasta-icone" aria-hidden="true">
                      {pastaAlvo === f.id && (arrastandoId || pastaArrastada) ? <FolderOpen size={17} /> : <Folder size={17} />}
                    </span>
                    <span className="rv-subpasta-nome">{f.nome}</span>
                    <span className="rv-subpasta-contagem">
                      {(() => {
                        const c = cenasPorPasta.get(f.id) ?? 0;
                        const sub = pastasAtivas.filter((x) => x.parentId === f.id).length;
                        const partes: string[] = [];
                        if (c > 0) partes.push(c === 1 ? "1 cena" : `${c} cenas`);
                        if (sub > 0) partes.push(sub === 1 ? "1 pasta" : `${sub} pastas`);
                        return partes.length === 0 ? "vazia" : partes.join(" · ");
                      })()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {lista.length > 0 && (
            <ul className="rv-cena-grade" data-testid="cenas-lista">
              {lista.map((c, i) => (
                <CartaoCena
                  key={c.id}
                  cena={c}
                  vista={c.id === p.cenaVistaId}
                  edicaoSolicitada={edicaoMini?.id === c.id ? edicaoMini : undefined}
                  onConcluirEdicaoSolicitada={() => setEdicaoMini(null)}
                  ocupada={ocupadas[c.id] === true}
                  erro={errosPorCena[c.id] ?? null}
                  onAbrir={() => p.onAbrir(c.id)}
                  onRenomear={(nome) => void renomear(c, nome)}
                  onConfigurar={() => setConfigurandoId(c.id)}
                  miniaturaUrl={c.miniaturaImageId ? miniaturas[c.miniaturaImageId] ?? null : null}
                  jogadoresAqui={jogadores.filter((j) => j.sceneId === c.id)}
                  todosJogadores={jogadores}
                  onMoverJogadores={(ids) => void moverJogadoresPara(c, ids)}
                  reagrupando={cenaReagrupandoId === c.id}
                  onReagruparAqui={() => void reagruparNaCena(c)}
                  onApresentar={() => void apresentar(c)}
                  onDuplicar={(modo) => void duplicar(c, modo)}
                  onArquivar={() => void arquivar(c)}
                  onRestaurar={() => void restaurar(c)}
                  onExcluir={() => void excluir(c)}
                  onMover={(d) => mover(c.id, d)}
                  // Reordenar só faz sentido numa lista que TEM ordem. Na
                  // busca a lista é achatada entre pastas: "subir" ali
                  // significaria trocar a posição de duas cenas que nem
                  // moram no mesmo lugar.
                  podeSubir={!buscando && i > 0}
                  podeDescer={!buscando && i < lista.length - 1}
                  // Na busca o ladrilho diz ONDE a cena mora — sem isso, o
                  // resultado é um nome solto e a pessoa continua sem
                  // saber onde procurar da próxima vez.
                  caminhoPasta={(buscando || pastaAtual === null) && c.pastaId
                    ? pastaPorId.get(c.pastaId)?.caminho ?? null
                    : null}
                  alvoDeJogador={alvoJogadorId === c.id}
                  arrasto={{
                    arrastando: arrastandoId === c.id,
                    alvo: alvoId === c.id && arrastandoId !== c.id,
                    onDragStart: (e) => {
                      setArrastandoId(c.id);
                      e.dataTransfer.effectAllowed = "move";
                      // Firefox não inicia arrasto sem payload.
                      e.dataTransfer.setData("text/plain", c.id);
                    },
                    onDragOver: (e) => {
                      e.preventDefault();
                      /* Um JOGADOR pairando não é o mesmo gesto que uma
                         cena pairando: um manda gente pra cá, o outro
                         reordena. O alvo desenhado tem que dizer qual.

                         `types` e não `getData`: durante o `dragover` o
                         navegador esconde o CONTEÚDO do arrasto (é o que
                         impede uma página de ler o que você arrasta só
                         por você passar por cima dela) e expõe só a
                         lista de tipos. O estado local é a rede de
                         segurança para navegadores que normalizam o
                         tipo. */
                      const ehJogador =
                        e.dataTransfer.types.includes(MIME_JOGADOR) || arrastandoJogador !== null;
                      if (ehJogador) setAlvoJogadorId(c.id);
                      else setAlvoId(c.id);
                    },
                    onDragLeave: () => {
                      setAlvoJogadorId((a) => (a === c.id ? null : a));
                    },
                    onDrop: (e) => {
                      e.preventDefault();
                      const jogador = e.dataTransfer.getData(MIME_JOGADOR) || arrastandoJogador;
                      setAlvoJogadorId(null);
                      if (jogador) { void mandarJogador(jogador, c); return; }
                      soltarSobre(c.id);
                    },
                    onDragEnd: () => { setArrastandoId(null); setAlvoId(null); setAlvoJogadorId(null); },
                  }}
                />
              ))}
            </ul>
          )}

          {/* O MENU DA PASTA ABERTA — os mesmos itens do botão direito
              na linha do trilho, menos "Abrir" e "Ver as cenas", que
              não têm o que fazer de dentro dela. */}
          {menuAberta && pastaAberta && (
            <MenuPasta
              posicao={menuAberta} dentro ocupada={ocupadas[pastaAberta.id] === true}
              testId="pasta-aberta-menu"
              disparadorRef={botaoMenuPastaRef}
              onFechar={() => setMenuAberta(null)}
              onRenomear={() => setRenomeandoAberta(pastaAberta.nome)}
              onExcluir={() => setExcluindoAberta(true)}
              onArquivar={() => void arquivarPastaPor(pastaAberta)}
            />
          )}
        </div>}
      jogadores={<TrilhoJogadores
          jogadores={jogadores}
          nomeDaCena={nomeDaCena}
          separados={separados.length}
          reagrupando={reagrupando}
          onReagrupar={() => void reagrupar()}
          avisoMovimento={avisoMovimentoJogador}
          jogadorComMenu={menuJogador?.id}
          onMenuJogador={(id, x, y, gatilho, alternar) => {
            gatilhoJogador.current = gatilho;
            setMenuJogador((atual) => alternar && atual?.id === id ? null : { id, x, y });
          }}
          escolhaDeCena={jogadorMovendo ? {
            jogador: jogadorMovendo,
            destinos: cenasParaMover.filter((c) => c.id !== jogadorMovendo.sceneId && !ocupadas[c.id]).map((c) => ({
              id: c.id, nome: [c.pastaId ? pastaPorId.get(c.pastaId)?.caminho : null, c.nome].filter(Boolean).join(" / "),
            })),
            onCancelar: () => setMovendoJogador(null),
            onEscolher: (id) => {
              const cena = cenasParaMover.find((c) => c.id === id);
              if (cena) void mandarJogador(jogadorMovendo.userId, cena, true);
              setMovendoJogador(null);
            },
          } : undefined}
          arrastandoId={arrastandoJogador}
          onArrastarInicio={setArrastandoJogador}
          onArrastarFim={() => { setArrastandoJogador(null); setAlvoJogadorId(null); }}
        />}
      folha={<>
        <MenuContextual posicao={jogadorMenu ? menuJogador : null} itens={itensMenuJogador}
          onFechar={() => setMenuJogador(null)} gatilhoRef={gatilhoJogador} />

        {menuMini && cenaMini && (
          <div ref={menuMiniRef} className="rv-cena-menu" role="menu" tabIndex={-1}
            aria-label={`Ações de ${cenaMini.nome}`}
            style={{
              left: Math.max(8, Math.min(menuMini.x, window.innerWidth - 184)),
              top: Math.max(8, Math.min(menuMini.y, window.innerHeight - ALTURA_MENU_CENA - 8)),
            }}>
            <ItensMenuCena cena={cenaMini}
              quantidadeAqui={jogadores.filter((j) => j.sceneId === cenaMini.id).length} totalJogadores={jogadores.length}
              podeSubir={lista.findIndex((c) => c.id === cenaMini.id) > 0 && !buscando}
              podeDescer={!buscando && lista.some((c, i) => c.id === cenaMini.id && i < lista.length - 1)}
              onMover={(direcao) => mover(cenaMini.id, direcao)} onConfigurar={() => setConfigurandoId(cenaMini.id)}
              onReagruparAqui={() => void reagruparNaCena(cenaMini)}
              onRestaurar={() => void restaurar(cenaMini)} onArquivar={() => void arquivar(cenaMini)}
              onEditar={(modo) => editarCenaDaMiniatura(cenaMini, modo)} onFechar={() => setMenuMini(null)}
            />
          </div>
        )}

        {menuSubpasta && subpastaMenu && (
          <MenuPasta posicao={menuSubpasta.posicao} ocupada={ocupadas[subpastaMenu.id] === true}
            onFechar={() => setMenuSubpasta(null)}
            onAbrir={() => setPastaAtual(subpastaMenu.id)}
            onRenomear={() => {
              setPastaAtual(subpastaMenu.id);
              setExcluindoAberta(false);
              setRenomeandoAberta(subpastaMenu.nome);
            }}
            onExcluir={() => {
              setPastaAtual(subpastaMenu.id);
              setRenomeandoAberta(null);
              setConfirmaExclusaoAberta("");
              setExcluindoAberta(true);
            }}
            onArquivar={() => void arquivarPastaPor(subpastaMenu)}
          />
        )}
        {criando && (
          <NovaCena
            mapa={mapaPendente}
            ocupado={salvandoNova}
            erro={erroNova}
            onEscolherMapa={() => { setErroMapa(null); setEnvioMapa(true); }}
            onRemoverMapa={removerMapa}
            onCriar={(v) => void criar(v)}
            onCancelar={fecharNova}
          />
        )}

        {envioMapa && (
          <EnvioImagem
            titulo="MAPA DA CENA"
            canal="UPLOAD://MAPA"
            forma="livre"
            atual={mapaPendente?.preparada.previewUrl ?? null}
            erro={erroMapa}
            rotuloUsar="USAR COMO MAPA"
            onUsar={(arquivo) => escolherMapa(arquivo)}
            onRemover={mapaPendente ? () => { removerMapa(); return true; } : undefined}
            fechar={() => { setEnvioMapa(false); setErroMapa(null); }}
          />
        )}

        {/* Um arquivo recusado ANTES de a folha abrir — o caminho "A
            partir de um mapa", onde o seletor vem primeiro — não teria
            onde aparecer: a folha não chegou a existir. */}
        {erroNova && !criando && (
          <p className="rv-gav-erro-flutuante" role="alert">{erroNova}</p>
        )}

        {emEdicao && !criando && (
          <ParametrosCena
            cena={emEdicao}
            ocupada={ocupadas[emEdicao.id] === true}
            erro={errosPorCena[emEdicao.id] ?? null}
            foraDaGrade={emEdicao.id === p.cenaVistaId ? p.foraDaGrade : undefined}
            onMudarTamanho={emEdicao.id === p.cenaVistaId ? p.onMudarTamanho : undefined}
            onSalvar={(v) => void salvarParametros(emEdicao, v)}
            onFechar={() => setConfigurandoId(null)}
          />
        )}
      </>}
    />,
    document.body,
  );
}
