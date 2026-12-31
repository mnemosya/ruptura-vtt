"use client";

/**
 * Console do Personagem — janela + abas + aba Visão Geral montada.
 *
 * Este componente ORQUESTRA: decide o que abrir e delega as ações para
 * `api`, que é o conjunto de handlers que `CharacterSheetClient` já
 * implementa. Nenhuma regra de domínio vive aqui.
 *
 * Layout (trocado a pedido — Perícias e Equipamentos inverteram de
 * lugar): Perícias + Fixados + Condições ficam FIXOS na coluna central
 * (abaixo de Colapso/Recursos), fora do sistema de abas. O trilho de
 * abas foi COM Equipamentos para a coluna direita — trocar de aba
 * troca o conteúdo de lá; só "Equipamentos" mostra conteúdo de verdade
 * por enquanto, as demais abas seguem placeholder (spec §7).
 *
 * A janela mostra só a aba ativa; as colunas de identidade, vitais e
 * perícias vivem na aba especial "Personagem" (`renderPersonagem`).
 *
 * O estado do avatar (preview local — o projeto ainda não tem fluxo de
 * upload real, ver limitações) vive AQUI, não dentro de `AbaPersonagem`,
 * porque o console minimizado precisa mostrar a MESMA imagem.
 */

import { enviarAvatarPessoalAction, lerAvatarPessoalAction, removerAvatarPessoalAction } from "@/features/vtt/acoes/avatarPessoalActions";
import { useConsoleDaMesa } from "@/features/campanhas/sessao/ConsoleDaMesa";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Eye } from "lucide-react";
import {
  ImagemRecusadaError,
  enviarParaUrlAssinada,
  dadosDaInteira,
  prepararRetrato,
} from "@/lib/vtt/imagePreparation";
import {
  cancelarUploadAction,
  definirAvatarPersonagemAction,
  finalizarUploadAvatarAction,
  guardarImagemInteiraAction,
  reservarUploadAction,
} from "@/lib/vtt/imageActions";
import { adiantarAvatar, avatarGuardado, buscarAvatar, esquecerAvatar } from "./avatarEmMemoria";
import { JanelaRetratoToken } from "./JanelaRetratoToken";
import { estiloTokenDe } from "@/lib/vtt/estiloToken";
import { ConsoleWindow } from "./ConsoleWindow";
import { TrocarPersonagem } from "./TrocarPersonagem";
import { Scrollbar } from "./scrollbar";
import { DecoTop } from "./deco";
import { SEM_MESA, type NaMesa } from "./naMesa";
import { EquipmentPanel } from "./panels/EquipmentPanel";
import { InventarioPanel } from "./panels/InventarioPanel";
import { MagiasPanel } from "./panels/MagiasPanel";
import { IdentityPanel } from "./panels/IdentityPanel";
import { ClassPanel } from "./panels/ClassPanel";
import { RupturaPanel } from "./panels/RupturaPanel";
import { EscalposPanel } from "./panels/EscalposPanel";
import { AcoesPanel } from "./panels/AcoesPanel";
import { TabRail } from "./panels/TabRail";
import { MinimizedDockContent } from "./panels/MinimizedDockContent";
import { AvancoChip, CompletarCriacaoChip, DescansoChip, ModoChip, GravacaoChip } from "./panels/ModoEvolucao";
import { useJanelasDaMesa } from "@/features/vtt/shell/JanelasDaMesa";
import { useAjustesDaMesa } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { abaixoDoRanking } from "@/lib/campaign/ajustes";
import dynamic from "next/dynamic";
import { useAtalhoInicialConsole, useConsoleCloseOverride, useConsoleEmPagina, useSubstituirCarregamento } from "./ConsoleCloseContext";
import type { RankingV12 } from "@/lib/rulesetV12";
// A Forja de evolução (e o forja.css) só carregam quando alguém evolui.
const JanelaEvolucao = dynamic(() => import("@/features/vtt/painel/janelas/JanelaEvolucao").then((m) => m.JanelaEvolucao), { ssr: false });
import {
  BackpackPickerModal,
  ConfirmModal,
  type TipoDefesa,
} from "./panels/AuxModals";
import { itensCompativeisComSlot, projectBodySlots, type BodySlotId } from "./slots";
import { ABAS, type AbaId } from "./tabs";
import { LARGURA_INICIAL_MAX, ALTURA_INICIAL_FALLBACK } from "./geometry";
import { RetornoJanela } from "./panels/personagem/RetornoJanela";
import { DescansoJanela } from "./panels/personagem/DescansoJanela";
import { RankingJanela } from "./panels/personagem/RankingJanela";
import { SurtoJanela } from "./panels/personagem/SurtoJanela";
import { AbaPersonagem, type DescricaoDoTeste } from "./panels/personagem/AbaPersonagem";
import { RetratoInteiro } from "./panels/personagem/MenusDaAba";
import { JanelaFicha } from "./panels/personagem/JanelaFicha";
import type { TableLogVisibility } from "@/lib/table";
import { AdicionarCondicaoJanela, CondicaoDetalheJanela } from "./panels/personagem/CondicaoJanelas";
import { PainelRolagem, type PrefillRolagem } from "./panels/PainelRolagem";
import { descricaoDoDano } from "./panels/InventarioPanel";
import { ataqueCorpoACorpo } from "@/lib/character/attackWeapon";
import { AvisoRecarga, JanelaRecarga } from "./panels/JanelaRecarga";
import { JanelaBancada } from "./panels/JanelaBancada";
import type { Bancada } from "@/lib/character/supportLoadout";
import type { FonteRecarga } from "@/lib/character/reloadSources";
import type { ConsoleApi, ConsolePin } from "./types";
import { GlossarioDoConsole, TextoComRegras } from "./TextoComRegras";
import { ATRIBUTO_DO_COLAPSO, MAX_COLLAPSE_SEGMENTS, colapsoAtivo, condicaoDoColapso } from "@/lib/character/collapse";
import { escolhasDeMagia, faltamNaEscolha, pisoPeNegativo, type CharacterAttributes, type InventoryItemInstance, type ItemContent } from "@/lib/character";

/** A arma empunhada vira uma rolagem: perícia e dano de cada jeito de atacar. */
function prefillDeAtaque(instancia: InventoryItemInstance, modelo: ItemContent, corpo: number): PrefillRolagem {
  const ids = modelo.modosAtaque?.length ? modelo.modosAtaque.map((m) => m.id) : [undefined];
  const modos = ids.map((id) => {
    const aDistancia = !ataqueCorpoACorpo(modelo, id);
    const dano = descricaoDoDano(modelo, corpo, id);
    return {
      id: id ?? "unico",
      nome: id === "arremesso" ? "Arremesso" : "Corpo a corpo",
      periciaId: modelo.modosAtaque?.find((m) => m.id === id)?.pericia_teste ?? modelo.periciaAtaque ?? (aDistancia ? "pontaria" : "luta"),
      dano: dano && [dano.dado, dano.tipo?.replace(/\n/g, "")].filter(Boolean).join(" "),
      aDistancia,
    };
  });
  return { tipo: "ataque", acao: instancia.itemNome, periciaId: modos[0].periciaId, modos };
}

/** Estado do modal auxiliar aberto no momento (um por vez). */
type Aux =
  /** `direto`: rola sem abrir a janela; `vez` separa duas rolagens iguais seguidas. */
  | { tipo: "rolagem"; prefill: PrefillRolagem; direto?: { visibilidade: TableLogVisibility; vez: number } }
  | { tipo: "descricao"; descricao: DescricaoDoTeste }
  | { tipo: "retrato" }
  | { tipo: "surto" }
  | { tipo: "mochila"; slot: BodySlotId }
  | { tipo: "bancada"; instancia: InventoryItemInstance; bancada: Bancada }
  | { tipo: "recarga"; instancia: InventoryItemInstance; fontes: FonteRecarga[]; municao: { atual: number; max: number } }
  | { tipo: "condicao" }
  | { tipo: "condicao-detalhe"; id: string }
  | { tipo: "retorno-colapso"; recurso: "pv" | "pe"; valor: number; desfecho: "morte" | "coma" }
  | { tipo: "descanso" }
  | { tipo: "ranking" }
  | { tipo: "aviso"; titulo: string; mensagem: string }
  | { tipo: "avanco"; alvo: RankingV12 }
  | null;

/**
 * Onde a tela de uma aba se divide em blocos, pra quem não tem lista em
 * `BLOCOS_DA_ABA`: desce pelo primeiro filho enquanto houver um só, e
 * devolve os filhos do primeiro nível que tiver dois ou mais. Camadas
 * de fundo (absolutas) e o que não ocupa espaço ficam de fora.
 */
function blocosDaTela(raiz: HTMLElement): HTMLElement[] {
  let no = raiz;
  for (let nivel = 0; nivel < 8; nivel++) {
    const filhos = ([...no.children] as HTMLElement[]).filter((f) => {
      const r = f.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return false;
      const posicao = getComputedStyle(f).position;
      return posicao !== "absolute" && posicao !== "fixed";
    });
    if (filhos.length >= 2) return filhos.slice(0, 12);
    if (!filhos.length) break;
    no = filhos[0];
  }
  return no === raiz ? [] : [no];
}

/** Atraso de cada bloco na troca de aba: encolhe a cada um, e o grupo fecha em ~300ms. */
const ATRASOS_DA_TROCA = [0, 25, 45, 60, 70, 80];

/** Blocos que entram em sequência na troca de aba, nas abas em que a divisão automática não serve. */
const BLOCOS_DA_ABA: Partial<Record<AbaId, string>> = {
  personagem: ".rc-nric-card, .rc-npr-card, .rc-vitals, .rc-ncond-wrap, .rc-skills-wrap, .rc-pins",
  ruptura: ".rp-anel, .rp-hero-lado, .rp-trilho, .rp-escada",
  magias: ".rc-inv > .rc-fundo-modulo > div > div > *",
};

export function CharacterConsole({ aberto, onClose, api, abaInicial, comandoAberto }: { aberto: boolean; onClose: () => void; api: ConsoleApi; abaInicial?: AbaId; comandoAberto?: { familia: "a" | "m"; id: string } | null }) {
  const [aba, setAba] = useState<AbaId>(abaInicial ?? "personagem");
  // Pedido de aba com o Console já aberto (ex.: roda tática → Ações).
  useEffect(() => { if (abaInicial) setAba(abaInicial); }, [abaInicial]);
  /**
   * FOCO é o padrão de abertura: o Console abre na ficha do
   * personagem, não numa aba de gestão. Painel continua a um clique no
   * trilho, para quem quer as colunas fixas ao lado da aba ativa.
   */
  const [aux, setAux] = useState<Aux>(null);
  const consoleDaMesa = useConsoleDaMesa();
  /** Na mesa, com um token só na cena, agir pela ficha abre a tela do combate no mapa. */
  const quemAge = api.somenteLeitura ? null : api.mesa?.characterId ?? null;
  const naMesa = useMemo<NaMesa>(() => (!consoleDaMesa || !quemAge ? SEM_MESA : {
    pode: (x) => consoleDaMesa.podeAgir(quemAge, x), fazer: (x) => consoleDaMesa.agirCom(quemAge, x),
  }), [consoleDaMesa, quemAge]);
  const [avisoRecarga, setAvisoRecarga] = useState<{ ok: boolean; mensagem: string; desfazer?: () => void; seq: number } | null>(null);
  const fecharAvisoRecarga = useMemo(() => () => setAvisoRecarga(null), []);
  /**
   * Recarga: direta quando há uma fonte só; com mais de uma, abre a
   * janela de escolha.
   * Armas fora desse modelo (célula de energia, aljava) seguem o fluxo
   * antigo de `recarregar`.
   */
  function avisar(r: { ok: boolean; mensagem: string; desfazer?: () => void }) {
    // Recarga que deu certo não precisa de aviso; só a falha aparece.
    if (r.ok) return;
    setAvisoRecarga({ ...r, seq: Date.now() });
  }
  function iniciarRecarga(instancia: InventoryItemInstance) {
    // Cartucheira/aljava: "recarregar" é ABASTECER — abre a bancada.
    if (instancia.aljava) {
      const bancada = api.bancadaSuporte(instancia.id);
      if (bancada) { setAux({ tipo: "bancada", instancia, bancada }); return; }
    }
    // No combate, recarregar custa PA: é a mesa que faz.
    if (naMesa.fazer({ faz: "recarregar", armaId: instancia.id })) return;
    const info = api.fontesRecarga(instancia.id);
    if (!info) { api.recarregar(instancia.id); return; }
    if (info.cheia) { avisar({ ok: false, mensagem: "A arma já está cheia." }); return; }
    if (info.fontes.length === 0) { avisar({ ok: false, mensagem: "Sem munição compatível fora do abrigo." }); return; }
    const direta = info.fontes.length === 1 ? info.fontes[0] : null;
    if (direta) { avisar(api.recarregarDe(instancia.id, direta.id)); return; }
    const modelo = api.catalogo.get(instancia.itemSlug);
    setAux({ tipo: "recarga", instancia, fontes: info.fontes,
      municao: { atual: instancia.municaoAtual ?? 0, max: modelo?.municaoMax ?? 0 } });
  }
  /**
   * Personagem RUPTURA v1.2: o avanço de Ranking é o caminho da progressão;
   * o Modo Evolução continua ao lado, só para corrigir Atributos e Perícias
   * definidos na criação (o banco confere os limites do Ranking).
   */
  const rankingV12 = (() => {
    const c = api.character as unknown as { progressao?: { ranking?: string } };
    return typeof c.progressao?.ranking === "string" ? c.progressao.ranking : null;
  })();
  /** Criado só com o nome ("+ Personagem"): ainda falta passar pelo assistente v1.2. */
  const criacaoPendente = (api.character as unknown as { criacao_pendente?: boolean }).criacao_pendente === true;
  const classeId = (api.character as { progressao?: { classe_id?: string } }).progressao?.classe_id;
  const temClasse = !!classeId;
  const janelas = useJanelasDaMesa();
  const ajustesDaMesa = useAjustesDaMesa();
  /** Configurações da mesa: com "O narrador libera", o jogador só sobe até o ranking em que a campanha começa. */
  const podeSubirRanking = !ajustesDaMesa.naMesa || ajustesDaMesa.ehNarrador || ajustesDaMesa.ajustes.subidaDeRanking === "jogador"
    || abaixoDoRanking(rankingV12 ?? "F", ajustesDaMesa.rankingInicial);
  const emPagina = useConsoleEmPagina();
  const fecharConsole = useConsoleCloseOverride();
  /**
   * Na mesa, a Forja de evolução é uma janela da mesa: a ficha fecha e
   * reabre quando a Forja sai ou sela. Fora dela (Personagens), a ficha
   * abre a Forja por cima de si mesma.
   */
  const evoluir = (alvo: RankingV12) => {
    if (janelas.abrirEvolucao && api.mesa && fecharConsole) {
      janelas.abrirEvolucao({ characterId: api.mesa.characterId, alvo });
      fecharConsole();
    } else setAux({ tipo: "avanco", alvo });
  };
  // Clicado no topo enquanto a ficha carregava: abre uma vez só, e depois
  // de a janela de carregamento sair — as janelas auxiliares se centram
  // na primeira `.rc-window` da página, que até lá é a dela.
  const atalhoInicial = useAtalhoInicialConsole();
  const atalhoFeito = useRef(false);
  const trocandoJanela = !!useSubstituirCarregamento();
  const { definirModo } = api;
  useEffect(() => {
    if (!atalhoInicial || trocandoJanela || atalhoFeito.current) return;
    atalhoFeito.current = true;
    if (atalhoInicial === "ajustar") definirModo("evolucao");
    else setAux({ tipo: atalhoInicial });
  }, [atalhoInicial, trocandoJanela, definirModo]);
  const tabpanelRef = useRef<HTMLDivElement>(null);

  // TROCA DE ABA — um método só, pra todas, nos limites das skills do
  // Emil Kowalski (review-animations e
  // choreograph). Troca de aba é gesto de alta frequência, então:
  // - nada espera: o conteúdo novo entra no clique, sem saída do antigo
  //   segurando a troca;
  // - os BLOCOS da aba sobem em sequência, mas o grupo inteiro termina em
  //   ~300ms: 220ms cada, na curva de saída forte, com atrasos que
  //   ENCOLHEM (0, 25, 45, 60, 70, 80ms) em vez de um passo uniforme;
  // - o primeiro bloco anda mais (10px) que os seguintes (6px);
  // - é decoração: não bloqueia clique nem foco enquanto toca.
  // De onde vêm os blocos:
  // - Identidade e Ações: da própria folha de estilo, no mesmo ritmo;
  // - abas com lista em `BLOCOS_DA_ABA`: dali;
  // - o resto (Classe, que tem uma tela por classe, e Inventário):
  //   `blocosDaTela` desce pela aba até achar onde ela se divide;
  // - Equipamentos e Escalpos: coreografia própria (varredura, montagem)
  //   na PRIMEIRA visita desde que o Console montou; nas voltas,
  //   `data-revisita` a zera (console.css) e entram por blocos também.
  //   O atributo sai depois de 1,5s, mais que a entrada mais longa, pra
  //   nada do que já terminou recomeçar.
  // É Web Animations, e não CSS, porque os cartões de Personagem têm
  // animações de estado em CSS: uma `animation` de entrada na folha
  // recomeçaria toda vez que uma delas terminasse.
  const focoRef = useRef<HTMLDivElement>(null);
  const abasVisitadas = useRef(new Set<string>());
  const primeiraAba = useRef(true);
  useLayoutEffect(() => {
    const revisita = abasVisitadas.current.has(aba);
    abasVisitadas.current.add(aba);
    const el = focoRef.current;
    const primeira = primeiraAba.current;
    primeiraAba.current = false;
    if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const longa = !!el.querySelector(".hx-eq-motion, .hs-motion");
    el.toggleAttribute("data-revisita", revisita && longa);
    el.toggleAttribute("data-troca", !primeira);
    if (!primeira) t = setTimeout(() => { el.removeAttribute("data-revisita"); el.removeAttribute("data-troca"); }, 1500);
    // A primeira aba entra com a própria janela (`rc-in`); só as trocas animam aqui.
    const cascataPropria = !!el.querySelector(".hi-painel, .ha") || (longa && !revisita);
    if (!primeira && !cascataPropria && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const seletor = BLOCOS_DA_ABA[aba];
      const blocos = seletor ? [...el.querySelectorAll<HTMLElement>(seletor)] : blocosDaTela(el);
      // Ordem de leitura: de cima pra baixo, e da esquerda pra direita na mesma linha.
      const pos = new Map(blocos.map((b) => [b, b.getBoundingClientRect()]));
      blocos.sort((a, b) => Math.round((pos.get(a)!.top - pos.get(b)!.top) / 24) || pos.get(a)!.left - pos.get(b)!.left);
      blocos.forEach((b, n) => b.animate([{ opacity: 0, transform: `translateY(${n === 0 ? 10 : 6}px)` }, { opacity: 1, transform: "none" }],
        { duration: 220, delay: ATRASOS_DA_TROCA[Math.min(n, ATRASOS_DA_TROCA.length - 1)], easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" }));
    }
    return () => { if (t) clearTimeout(t); };
  }, [aba]);

  useEffect(() => {
    if (aba === "classe" && !temClasse) setAba("caracteristicas");
  }, [aba, temClasse]);

  function escolherAba(id: AbaId) {
    setAba(id);
  }

  /**
   * AVATAR. Até a 0104 isto era só `URL.createObjectURL(file)` — preview
   * em memória que morria ao fechar o console, porque não havia fluxo
   * de upload no projeto. Agora tem, e o avatar da ficha é a FONTE: o
   * token do personagem herda esta imagem quando não tem retrato
   * próprio (0105).
   *
   * O arquivo escolhido não sobe direto: passa pelo enquadramento
   * (`RecorteImagem`), porque o avatar é desenhado dentro de um
   * hexágono e foto retangular em hexágono corta rosto. O recorte
   * acontece ANTES do hash — o arquivo armazenado já é o que se vê.
   *
   * Ficha sem mesa (`api.mesa === null`) continua com preview local e
   * nada mais: o arquivo pertence à CAMPANHA (é dela a quota e o caminho
   * no Storage), e um rascunho pessoal não tem campanha a que pertencer.
   */
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => avatarGuardado(api.mesa?.characterId ?? null));
  const [avatarErro, setAvatarErro] = useState<string | null>(null);
  /** Modal de envio aberto; `arquivo` quando a imagem já veio solta no avatar. */
  const [envioAvatar, setEnvioAvatar] = useState<{ arquivo: File | null } | null>(null);
  const [avatarEnviando, setAvatarEnviando] = useState(false);
  const mesa = api.mesa;

  // A URL assinada do avatar já gravado. O id é coluna de `characters`
  // (não vem no payload do console), então quem resolve id → assinatura
  // é o servidor, numa ida só. O arquivo fica em memória
  // (`avatarEmMemoria`), então reabrir mostra a imagem na hora; a
  // consulta ao abrir e a cada 4 min só descobre se o avatar mudou.
  const campaignId = mesa?.campaignId ?? null;
  const characterId = mesa?.characterId ?? null;
  const soltoId = mesa ? null : api.personagemSoltoId ?? null;
  // Personagem solto: o avatar mora na conta do dono e sai por uma rota versionada.
  useEffect(() => {
    if (!aberto || !soltoId) return;
    let vivo = true;
    void lerAvatarPessoalAction(soltoId).then((r) => { if (vivo) setAvatarUrl(r.url ?? null); });
    return () => { vivo = false; };
  }, [aberto, soltoId]);
  useEffect(() => {
    if (!aberto || !campaignId || !characterId) return;
    let vivo = true;
    const buscar = () => {
      void buscarAvatar(campaignId, characterId).then((url) => {
        if (vivo && url !== undefined) setAvatarUrl(url);
      });
    };
    // O da lista entra já; a consulta abaixo só o troca se tiver mudado.
    void adiantarAvatar(characterId).then((url) => { if (vivo && url) setAvatarUrl(url); });
    buscar();
    const timer = setInterval(buscar, 4 * 60 * 1000);
    return () => { vivo = false; clearInterval(timer); };
  }, [aberto, campaignId, characterId]);

  function abrirEnvioAvatar(arquivo?: File) {
    setAvatarErro(null);
    setEnvioAvatar({ arquivo: arquivo ?? null });
  }

  /** Envio do recorte escolhido no modal. Devolve se deu certo (o modal só fecha então). */
  async function enviarAvatarRecortado(arquivo: File, recorte: { x: number; y: number; tamanho: number }): Promise<boolean> {
    if (!mesa && soltoId) {
      setAvatarEnviando(true);
      setAvatarErro(null);
      try {
        const preparada = await prepararRetrato(arquivo, recorte);
        const dados = new FormData();
        dados.set("arquivo", new File([preparada.blob], "avatar.webp", { type: "image/webp" }));
        if (preparada.inteira) dados.set("inteira", new File([preparada.inteira], "inteira.webp", { type: "image/webp" }));
        const r = await enviarAvatarPessoalAction(soltoId, dados);
        if (!r.ok) throw new Error(r.erro ?? "Não foi possível enviar a imagem.");
        setAvatarUrl(r.url ?? preparada.previewUrl);
        return true;
      } catch (e) {
        setAvatarErro(e instanceof Error ? e.message : "Não foi possível enviar a imagem.");
        return false;
      } finally {
        setAvatarEnviando(false);
      }
    }
    if (!mesa) {
      // Sem mesa não há onde guardar; a prévia local vale nesta sessão.
      try { setAvatarUrl((await prepararRetrato(arquivo, recorte)).previewUrl); return true; }
      catch (e) { setAvatarErro(e instanceof Error ? e.message : "Não foi possível processar a imagem."); return false; }
    }
    setAvatarEnviando(true);
    setAvatarErro(null);
    let reservaId: string | null = null;
    try {
      const preparada = await prepararRetrato(arquivo, recorte);
      const reserva = await reservarUploadAction(
        mesa.campaignId, preparada.sha256, "avatar", null, mesa.characterId,
      );
      if (!reserva.ok || !reserva.dados) throw new Error(reserva.erro ?? "Não foi possível preparar o envio.");
      reservaId = reserva.dados.reservaId;

      if (reserva.dados.reutilizado) {
        // Mesma cara já está na campanha: liga direto, sem subir de novo.
        const r = await definirAvatarPersonagemAction(mesa.campaignId, mesa.characterId, reserva.dados.assetId);
        if (!r.ok) throw new Error(r.erro ?? "Não foi possível definir o avatar.");
      } else {
        await enviarParaUrlAssinada(reserva.dados.uploadUrl!, preparada.blob);
        const r = await finalizarUploadAvatarAction(
          mesa.campaignId, reserva.dados.reservaId!, preparada.sha256, mesa.characterId,
        );
        if (!r.ok) throw new Error(r.erro ?? "Não foi possível concluir o envio.");
      }

      // Mostra o recorte local na hora; a próxima consulta do efeito
      // acima troca pelo arquivo gravado sem piscar.
      esquecerAvatar(mesa.characterId);
      setAvatarUrl(preparada.previewUrl);
      reservaId = null;
      if (preparada.inteira) {
        const r = await guardarImagemInteiraAction(
          mesa.campaignId, preparada.sha256, { characterId: mesa.characterId }, dadosDaInteira(preparada.inteira),
        );
        if (!r.ok) throw new Error(`O avatar foi salvo só com o recorte: ${r.erro ?? "a imagem inteira não subiu."}`);
      }
      return true;
    } catch (e) {
      // Reserva viva sem uso prende quota até vencer; devolver aqui é
      // cortesia (a coleta resolve de qualquer jeito).
      if (reservaId && mesa) void cancelarUploadAction(mesa.campaignId, reservaId).catch(() => {});
      setAvatarErro(e instanceof ImagemRecusadaError || e instanceof Error
        ? e.message : "Não foi possível enviar a imagem.");
      return false;
    } finally {
      setAvatarEnviando(false);
    }
  }

  /**
   * Tira o avatar do personagem. É o mesmo `set_character_avatar_image`
   * do envio, com `null` no lugar do id — a imagem em si continua na
   * biblioteca da campanha (pode estar em uso por outro personagem);
   * o que se desfaz aqui é só o vínculo.
   */
  async function removerAvatar(): Promise<boolean> {
    if (!mesa && soltoId) {
      if (avatarEnviando) return false;
      setAvatarEnviando(true);
      setAvatarErro(null);
      const r = await removerAvatarPessoalAction(soltoId).catch(() => ({ ok: false, erro: undefined }));
      setAvatarEnviando(false);
      if (!r.ok) { setAvatarErro(r.erro ?? "Não foi possível remover o avatar."); return false; }
      setAvatarUrl(null);
      return true;
    }
    if (!mesa) { setAvatarUrl(null); return true; }
    if (avatarEnviando) return false;
    setAvatarEnviando(true);
    setAvatarErro(null);
    try {
      const r = await definirAvatarPersonagemAction(mesa.campaignId, mesa.characterId, null);
      if (!r.ok) throw new Error(r.erro ?? "Não foi possível remover o avatar.");
      esquecerAvatar(mesa.characterId);
      setAvatarUrl(null);
      return true;
    } catch (e) {
      setAvatarErro(e instanceof Error ? e.message : "Não foi possível remover o avatar.");
      return false;
    } finally {
      setAvatarEnviando(false);
    }
  }

  /* Ponto laranja na aba Magias enquanto houver magia a escolher. */
  const magiasParaAprender = useMemo(
    () => !api.somenteLeitura && escolhasDeMagia(api.character, api.magias.spells).some((e) => faltamNaEscolha(e) > 0),
    [api.character, api.magias.spells, api.somenteLeitura],
  );
  const inventario = useMemo(() => api.character.inventario ?? [], [api.character.inventario]);
  const projecao = useMemo(
    () => projectBodySlots(inventario as InventoryItemInstance[], api.catalogo),
    [inventario, api.catalogo],
  );

  // Clicar num atributo ou numa perícia ABRE a ferramenta já
  // preenchida — não rola. Rolar é o botão: até apertá-lo dá pra
  // trocar a perícia, mexer no modificador e pôr uma CD.
  // Só leitura: quem visualiza não rola pelo personagem — a perícia e
  // o atributo continuam com hover e dica, só o clique não abre nada.
  function rolarAtributo(id: keyof CharacterAttributes) {
    if (api.somenteLeitura) return;
    setAux({ tipo: "rolagem", prefill: { tipo: "atributo", atributoId: id } });
  }
  function rolarPericia(id: string, atributoId?: keyof CharacterAttributes) {
    if (api.somenteLeitura) return;
    setAux({ tipo: "rolagem", prefill: { tipo: "pericia", periciaId: id, atributoId } });
  }
  const vezDaRolagem = useRef(0);
  /** Menu do botão direito: rola na hora, com quem vê já escolhido. */
  function rolarDireto(periciaId: string | null, atributoId: keyof CharacterAttributes, visibilidade: TableLogVisibility) {
    if (api.somenteLeitura) return;
    setAux({
      tipo: "rolagem",
      prefill: periciaId ? { tipo: "pericia", periciaId, atributoId } : { tipo: "atributo", atributoId },
      direto: { visibilidade, vez: ++vezDaRolagem.current },
    });
  }
  function rolarTesteDeColapso(recurso: "pv" | "pe") {
    const q = colapsoAtivo(api.character, recurso);
    if (q) setAux({ tipo: "rolagem", prefill: { tipo: "colapso", recurso, atributoId: ATRIBUTO_DO_COLAPSO[recurso], ultimo: q.segmentos >= MAX_COLLAPSE_SEGMENTS } });
  }
  function editarRecursoComConfirmacao(id: "pv" | "pe" | "mana", valor: number, temporario?: number) {
    const atual = api.character.recursos_atuais?.[id] ?? 0;
    const pisoPe = pisoPeNegativo(api.derivados.pe_max);
    const retornaDaMorte = id === "pv" && api.character.colapso?.desfecho === "morte" && atual <= 0 && valor >= 1;
    const retornaDoComa = id === "pe" && [api.character.colapso, api.character.colapso_simultaneo].some((q) => q?.desfecho === "coma") && atual <= pisoPe && valor >= pisoPe + 1;
    if (retornaDaMorte || retornaDoComa) {
      setAux({ tipo: "retorno-colapso", recurso: id, valor, desfecho: retornaDaMorte ? "morte" : "coma" });
      return;
    }
    api.editarRecurso(id, valor, temporario === undefined ? undefined : { temporario });
  }
  function onAdicionarCondicao() {
    setAux({ tipo: "condicao" });
  }
  function onDetalhesCondicao(id: string) {
    setAux({ tipo: "condicao-detalhe", id });
  }
  function onAbrirPin(p: ConsolePin) {
    setAux({ tipo: "aviso", titulo: p.nome, mensagem: `Abrir ${p.tipo} (${p.ref}) — fluxo definitivo pendente.` });
  }
  // Regra "AÇÕES DEFENSIVAS": Esquivar e Bloquear testam Reflexos,
  // Aparar testa Luta — todas perícias reais (`regras_personagem`,
  // atributo Corpo). "Resistir" não tem perícia fixa (o narrador
  // decide entre Vigor/Mobilidade conforme a situação), então abre um
  // segundo passo em vez de rolar direto.
  const PERICIA_DEFESA: Partial<Record<TipoDefesa, string>> = { esquivar: "reflexos", bloquear: "reflexos", aparar: "luta" };
  const NOME_DEFESA: Record<TipoDefesa, string> = { esquivar: "Esquivar", bloquear: "Bloquear", aparar: "Aparar", resistir: "Resistir" };
  function onEscolherDefesa(tipo: TipoDefesa, periciaResistir?: "vigor" | "mobilidade") {
    if (tipo === "resistir") {
      onEscolherResistir(periciaResistir ?? "vigor");
      return;
    }
    // Regra "Reação": rolar qualquer defesa gasta 1 Reação — sem
    // sobra, a defesa ainda acontece, só que com a penalidade
    // cumulativa da rodada já aplicada na própria rolagem. Quem gasta
    // é o painel, no instante do clique em "Rolar" (`prepararDefesa`):
    // abrir a ferramenta e desistir não pode consumir Reação.
    setAux({ tipo: "rolagem", prefill: { tipo: "defesa", periciaId: PERICIA_DEFESA[tipo]!, acao: NOME_DEFESA[tipo] } });
  }
  function onEscolherResistir(periciaId: "vigor" | "mobilidade") {
    setAux({ tipo: "rolagem", prefill: { tipo: "defesa", periciaId, acao: NOME_DEFESA.resistir } });
  }

  /** Conteúdo da aba de NAVEGAÇÃO ativa. */
  function renderConteudoAba() {
    return (
      <div className="rc-tabsarea-outer">
        <div className="rc-tabsarea-main">
          {/* Decoração fica FORA do `.rc-tabpanel`: ele rola por dentro
              (`overflow: auto`), e um filho absoluto em `top: 0` ali
              rolaria junto com o conteúdo. `.rc-tabsarea-main` já é
              `position: relative` (âncora das scrollbars) e o tabpanel
              é o primeiro filho, então `top: 0` daqui cai exatamente na
              borda de cima dele. A aba de Equipamentos tem a sua
              própria, no `.rc-eq-card-outer`. */}
          {aba !== "equipamentos" && aba !== "mochila" && aba !== "magias" && aba !== "escalpos" && aba !== "caracteristicas" && aba !== "classe" && aba !== "acoes" && aba !== "ruptura" && <DecoTop />}
          <div className="rc-tabpanel" role="tabpanel" ref={tabpanelRef}>
            {aba === "mochila" ? (
              <InventarioPanel api={api} naMesa={naMesa} onGerenciarSuporte={(id) => {
                const instancia = api.character.inventario?.find((i) => i.id === id);
                if (instancia?.aljava) iniciarRecarga(instancia);
              }} />
            ) : aba === "magias" ? (
              <MagiasPanel api={api} naMesa={naMesa} magiaInicial={comandoAberto?.familia === "m" ? comandoAberto.id : null} />
            ) : aba === "escalpos" ? (
              <EscalposPanel api={api} />
            ) : aba === "acoes" ? (
              <AcoesPanel
                api={api}
                naMesa={naMesa}
                onAbrirClasse={() => escolherAba("classe")}
                acaoInicial={comandoAberto?.familia === "a" ? comandoAberto.id : null}
                onRolar={(prefill) => { if (!api.somenteLeitura) setAux({ tipo: "rolagem", prefill }); }}
                onAtacar={(instanceId, custoPa) => {
                  if (api.somenteLeitura) return;
                  // Mesmo caminho do Atacar de Equipamentos: na mesa, alvo no mapa; fora, a janela de rolagem.
                  if (naMesa.fazer({ faz: "opcao", chave: `arma:${instanceId ?? "desarmado"}` })) return;
                  if (!instanceId) { setAux({ tipo: "rolagem", prefill: { tipo: "acao", periciaId: "luta", acao: "Atacar · desarmado", custoPa: custoPa ?? 0 } }); return; }
                  const slot = projecao.slots.find((s) => s.instance && s.instance.id === instanceId);
                  const modelo = slot?.instance ? api.catalogo.get(slot.instance.itemSlug) : undefined;
                  if (slot?.instance && modelo) setAux({ tipo: "rolagem", prefill: prefillDeAtaque(slot.instance, modelo, api.character.atributos.corpo ?? 0) });
                  else setAux({ tipo: "aviso", titulo: "Atacar", mensagem: "Empunhe uma arma em Equipamentos para atacar com ela." });
                }}
              />
            ) : aba === "caracteristicas" ? (
              <IdentityPanel api={api} avatarUrl={avatarUrl} onCompletar={criacaoPendente && api.mesa ? () => api.mesa && janelas.abrirCompletar({ characterId: api.mesa.characterId, nome: api.character.nome }) : undefined} onEvoluir={!criacaoPendente && api.mesa && podeSubirRanking ? evoluir : undefined} />
            ) : aba === "classe" ? (
              <ClassPanel api={api} />
            ) : aba === "ruptura" ? (
              <RupturaPanel api={api} />
            ) : aba === "equipamentos" ? (
              <EquipmentPanel
                slots={projecao.slots}
                api={api}
                naMesa={naMesa}
                onAbrirVazio={(slot) => setAux({ tipo: "mochila", slot })}
                onAbrirAtaque={(instancia, modelo) => {
                  // Na mesa, Atacar segue o fluxo do atalho (alvo no mapa → rolagem → chat);
                  // fora dela (ou sem token na cena), a janela de rolagem com a arma.
                  if (naMesa.fazer({ faz: "opcao", chave: `arma:${instancia.id}` })) return;
                  setAux({ tipo: "rolagem", prefill: prefillDeAtaque(instancia, modelo, api.character.atributos.corpo ?? 0) });
                }}
                onUsarItem={(instancia, modelo) =>
                  setAux({
                    tipo: "aviso",
                    titulo: instancia.itemNome,
                    mensagem: modelo?.descricao_curta ?? "A ação definitiva deste item entra no lugar deste aviso.",
                  })
                }
                onRecarregar={iniciarRecarga}
              />
            ) : (
              <div className="rc-tab-vazio">
                <span>{ABAS.find((a) => a.id === aba)?.label}</span>
                <span className="rc-vazio">Esta aba será implementada em outra etapa.</span>
              </div>
            )}
          </div>
          <Scrollbar targetRef={tabpanelRef} orientacao="vertical" />
          <Scrollbar targetRef={tabpanelRef} orientacao="horizontal" />
        </div>
      </div>
    );
  }

  /** Conteúdo da aba especial "Personagem" — identidade, vitais,
      estados e perícias lado a lado (`.rc-foco-personagem`). */
  function renderPersonagem() {
    return (
      <AbaPersonagem
        api={api}
        avatarUrl={avatarUrl}
        avatarErro={avatarErro}
        onFecharAvatarErro={() => setAvatarErro(null)}
        onAvatarAbrir={abrirEnvioAvatar}
        onAvatarRemover={() => { void removerAvatar(); }}
        avatarOcupado={avatarEnviando}
        onRolarAtributo={rolarAtributo}
        onRolarPericia={rolarPericia}
        onEscolherSurto={() => setAux({ tipo: "surto" })}
        onRolarDefesa={(tipo) => onEscolherDefesa(tipo ?? "esquivar")}
        onRolarDireto={rolarDireto}
        onVerDescricao={(descricao) => setAux({ tipo: "descricao", descricao })}
        onVerRetrato={() => setAux({ tipo: "retrato" })}
        onEditarRecurso={editarRecursoComConfirmacao}
        onTesteDeColapso={rolarTesteDeColapso}
        onAdicionarCondicao={onAdicionarCondicao}
        onDetalhesCondicao={onDetalhesCondicao}
        onAbrirPin={onAbrirPin}
      />
    );
  }

  return (
    <GlossarioDoConsole.Provider value={api.glossario}>
      <ConsoleWindow
        aberto={aberto}
        onClose={onClose}
        titulo="Console do Personagem"
        subtitulo={aba === "personagem" ? "Personagem" : ABAS.find((a) => a.id === aba)?.label}
        titlebarExtra={
          <>
            {api.somenteLeitura ? (
              <span className="rc-somente-leitura-chip" title="Você pode ver esta ficha, mas não alterá-la.">
                <Eye size={12} aria-hidden="true" /> Somente leitura
              </span>
            ) : (
              <GravacaoChip estado={api.gravacao.estado} erro={api.gravacao.erro} />
            )}
            {!api.somenteLeitura && criacaoPendente && api.mesa && (
              <CompletarCriacaoChip
                onAbrir={() => api.mesa && janelas.abrirCompletar({ characterId: api.mesa.characterId, nome: api.character.nome })}
              />
            )}
            {!api.somenteLeitura && !criacaoPendente && <DescansoChip character={api.character} derivados={api.derivados} onDescansar={api.descansar} onAbrir={() => setAux({ tipo: "descanso" })} />}
            {!api.somenteLeitura && !criacaoPendente && <ModoChip modo={api.modo} onAlternar={api.definirModo} v12={rankingV12 != null} />}
            {!api.somenteLeitura && !criacaoPendente && rankingV12 && api.mesa && podeSubirRanking && (
              <AvancoChip ranking={rankingV12} onEscolher={(alvo) => evoluir(alvo)} onAbrir={() => setAux({ tipo: "ranking" })} />
            )}
            {emPagina && api.mesa && (
              <TrocarPersonagem characterId={api.mesa.characterId} nome={api.character.nome} avatarUrl={avatarUrl} bloqueado={api.modo === "evolucao"} />
            )}
          </>
        }
        dockContent={<MinimizedDockContent api={api} avatarUrl={avatarUrl} onEditarRecurso={editarRecursoComConfirmacao} />}
        tablist={<TabRail aba={aba} onChangeAba={escolherAba} temClasse={temClasse} classeId={classeId} alertas={{ ruptura: api.character.ruptura_pendente === true, magias: magiasParaAprender }} />}
        larguraInicialMax={LARGURA_INICIAL_MAX}
        alturaInicialFallback={ALTURA_INICIAL_FALLBACK}
        conteudoChave={aba}
        // No Modo Evolução os passos só gravam ao confirmar: sair daqui os perderia.
        abaParaAbrir={api.modo === "evolucao" ? undefined : aba}
      >
        <div className="rc-foco-content" ref={focoRef}>{aba === "personagem" ? renderPersonagem() : renderConteudoAba()}</div>
      </ConsoleWindow>

      {/* Modais auxiliares NÃO passam pelo portal de ConsoleWindow — sem
          este wrapper, o cursor nativo voltaria a aparecer sobre eles
          (o HudCursor global continua rastreando a posição normalmente,
          só falta a regra `cursor:none` alcançar este ramo da árvore). */}
      <div className="rc-cursor-scope">
      {/* Enquadramento do avatar. Fica no mesmo ramo dos modais
          auxiliares (e não dentro do painel lateral) porque precisa de
          espaço: a janela de recorte tem 240 px e a coluna da esquerda
          não tem isso. */}
      {envioAvatar && (
        <JanelaRetratoToken
          nome={api.character.nome || undefined}
          atual={avatarUrl}
          arquivoInicial={envioAvatar.arquivo}
          estiloInicial={estiloTokenDe(api.character.token_moldura)}
          erro={avatarErro}
          aviso={mesa || soltoId ? null : "Esta ficha não está numa mesa: a imagem vale só nesta sessão."}
          enviando={avatarEnviando}
          onUsar={async ({ arquivo, recorte, estilo }) => {
            api.definirEstiloToken(estilo);
            if (!arquivo || !recorte) return true;
            return enviarAvatarRecortado(arquivo, recorte);
          }}
          fechar={() => { setEnvioAvatar(null); setAvatarErro(null); }}
        />
      )}
      {aux?.tipo === "rolagem" && (
        // `key` pelo que foi pedido: sem backdrop, clicar noutra perícia
        // com a ferramenta aberta é um gesto normal — e ela tem que
        // REABRIR preenchida com a nova, não continuar mostrando a
        // anterior (o estado interno nasce do `prefill`).
        <PainelRolagem
          key={aux.direto ? `direto:${aux.direto.vez}` : aux.prefill.tipo === "defesa" ? `defesa:${aux.prefill.acao}` : aux.prefill.tipo === "pericia" ? `pericia:${aux.prefill.periciaId}:${aux.prefill.atributoId ?? ""}` : aux.prefill.tipo === "acao" ? `acao:${aux.prefill.periciaId}` : aux.prefill.tipo === "ataque" ? `ataque:${aux.prefill.acao}` : `${aux.prefill.tipo}:${aux.prefill.atributoId}`}
          api={api}
          prefill={aux.prefill}
          direto={aux.direto}
          onFechar={() => setAux(null)}
        />
      )}

      {aux?.tipo === "avanco" && api.mesa && (
        <JanelaEvolucao campaignId={api.mesa.campaignId} characterId={api.mesa.characterId} alvo={aux.alvo} onFechar={() => setAux(null)} />
      )}

      {aux?.tipo === "surto" && (
        <SurtoJanela
          usada={api.character.sobrecarga_usada_dia ?? 0}
          limite={api.limiteSobrecarga}
          dado={api.dadoDoSurto}
          marcas={(api.character.historico_ruptura ?? []).map((entrada) => entrada.marcaId).filter((id): id is string => !!id)}
          onEscolher={(t, pontos) => {
            setAux(null);
            // Cada ponto é um surto na trilha (cap. 18); os dados rolam juntos, num card só.
            api.usarSobrecarga(t, pontos);
          }}
          onFechar={() => setAux(null)}
        />
      )}

      {aux?.tipo === "mochila" && (
        <BackpackPickerModal
          slot={aux.slot}
          itens={itensCompativeisComSlot(inventario as InventoryItemInstance[], api.catalogo, aux.slot)}
          catalogo={api.catalogo}
          onEquipar={(instanceId) => {
            api.equiparNoSlot(instanceId, aux.slot);
            setAux(null);
          }}
          onFechar={() => setAux(null)}
        />
      )}

      {aux?.tipo === "recarga" && (
        <JanelaRecarga
          arma={aux.instancia.itemNome}
          municao={aux.municao}
          dano={(() => { const m = api.catalogo.get(aux.instancia.itemSlug); return m ? [m.danoBase, m.subtipoDano ?? m.tipoDano].filter(Boolean).join(" ") || null : null; })()}
          fontes={aux.fontes}
          onRecarregar={(f) => {
            avisar(api.recarregarDe(aux.instancia.id, f.id));
            setAux(null);
          }}
          onFechar={() => setAux(null)}
        />
      )}
      {aux?.tipo === "bancada" && (
        <JanelaBancada
          nome={aux.instancia.itemNome}
          bancada={aux.bancada}
          onGuardar={(alvo) => {
            const ok = api.abastecerSuporte(aux.instancia.id, alvo);
            avisar({ ok, mensagem: ok ? `${aux.instancia.itemNome} abastecida.` : "Não coube — confira a capacidade." });
            setAux(null);
          }}
          onFechar={() => setAux(null)}
        />
      )}
      {avisoRecarga && <AvisoRecarga aviso={avisoRecarga} onFechar={fecharAvisoRecarga} />}

      {aux?.tipo === "ranking" && rankingV12 && (
        <RankingJanela ranking={rankingV12} onEscolher={(alvo) => evoluir(alvo)} onFechar={() => setAux(null)} />
      )}

      {aux?.tipo === "descanso" && (
        <DescansoJanela character={api.character} derivados={api.derivados} onDescansar={api.descansar} onFechar={() => setAux(null)} />
      )}

      {aux?.tipo === "retorno-colapso" && (
        <RetornoJanela
          nome={api.character.nome}
          recurso={aux.recurso}
          valor={aux.valor}
          desfecho={aux.desfecho}
          onConfirmar={() => {
            api.editarRecurso(aux.recurso, aux.valor, { confirmarRetorno: true });
            setAux(null);
          }}
          onFechar={() => setAux(null)}
        />
      )}

      {aux?.tipo === "condicao" && (
        <AdicionarCondicaoJanela
          disponiveis={api.condicoesDisponiveis}
          ativas={new Map((api.character.condicoes_ativas ?? []).filter((c) => c.ativa && c.conditionId).map((c) => [c.conditionId as string, c.nivel ?? 1]))}
          onAplicar={(condicoes) => {
            for (const c of condicoes) {
              api.adicionarCondicao({ conditionId: c.slug, nome: c.nome, descricao: "", origem: "Console", duracao: "" });
            }
            setAux(null);
          }}
          onFechar={() => setAux(null)}
        />
      )}



      {aux?.tipo === "condicao-detalhe" && (() => {
        const ativa = (api.character.condicoes_ativas ?? []).find((x) => x.id === aux.id);
        if (!ativa) return null;
        const regra = ativa.conditionId ? api.condicoesDisponiveis.find((c) => c.slug === ativa.conditionId) : undefined;
        return (
          <CondicaoDetalheJanela
            slug={ativa.conditionId}
            nome={ativa.nome}
            regra={regra ? { ...regra, nivel_maximo: ativa.nivelMaximo ?? regra.nivel_maximo } : undefined}
            nivel={ativa.nivel ?? 1}
            ativa
            editavel={!api.somenteLeitura}
            onNivel={(n) => api.definirNivelCondicao(ativa.id, n)}
            onRemover={condicaoDoColapso(ativa) ? undefined : () => { api.removerCondicao(ativa.id); setAux(null); }}
            onFechar={() => setAux(null)}
          />
        );
      })()}

      {aux?.tipo === "descricao" && (
        <JanelaFicha titulo={aux.descricao.titulo} acento={aux.descricao.cor} sub={[<span key="s" className="pf-tag" style={{ color: aux.descricao.cor }}>{aux.descricao.sub}</span>]} onFechar={() => setAux(null)}>
          {/* O conteúdo separa parágrafos com uma quebra só; o texto de regra espera linha em branco. */}
          <div className="pf-desc"><TextoComRegras texto={aux.descricao.texto.replace(/\n+/g, "\n\n")} glossario={[]} /></div>
        </JanelaFicha>
      )}
      {aux?.tipo === "retrato" && avatarUrl && (
        <RetratoInteiro api={api} nome={api.character.nome} avatarUrl={avatarUrl} onFechar={() => setAux(null)} />
      )}

      {aux?.tipo === "aviso" && (
        <ConfirmModal titulo={aux.titulo} mensagem={aux.mensagem} onConfirmar={() => setAux(null)} onFechar={() => setAux(null)} />
      )}
      </div>
    </GlossarioDoConsole.Provider>
  );
}
