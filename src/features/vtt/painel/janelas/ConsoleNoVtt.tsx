"use client";

/**
 * CONSOLE DO PERSONAGEM dentro do VTT.
 *
 * Substitui o `router.push("/ficha?...")` do painel. Mapa, cena,
 * câmera, seleção e painel continuam montados; a URL não muda; fechar
 * devolve o estado exato de antes.
 *
 * O Console NÃO foi redesenhado — é o mesmo `CharacterSheetClient`,
 * com a mesma folha `console.css` e a MESMA janela flutuante
 * (`ConsoleWindow`, que já traz cabeçalho "CONSOLE DO PERSONAGEM",
 * minimizar, abrir em outra aba e fechar). Quem se aproximou dele foi o painel.
 *
 * Por isso o Console pronto NÃO é embrulhado em `JanelaInterna`: ele já
 * É a janela. `JanelaInterna` só aparece enquanto carrega (o shell
 * imediato) e no estado de erro, com a mesma moldura visual, para a
 * transição ser coerente. `ConsoleCloseProvider` redefine o que
 * "fechar" significa — aqui, devolver o VTT intacto, sem `router.back()`
 * e sem navegação nenhuma.
 *
 * PERFORMANCE (a abertura era lenta porque `CharacterSheetView` fazia
 * onze `await` em série):
 *
 *   1. SHELL IMEDIATO — a janela abre no mesmo quadro, já no lugar e no
 *      tamanho em que a ficha nasce, com as abas e os botões dela e o
 *      painel de carregamento no corpo (`CascaDaFicha`). A ficha entra
 *      por cima sem repetir a animação, na aba escolhida nesse meio tempo.
 *   2. ESSENCIAL PRIMEIRO — `abrirConsoleAction` traz personagem +
 *      regras e responde rápido.
 *   3. CATÁLOGOS EM PARALELO — `carregarCatalogosConsoleAction` chama
 *      `carregarDadosConsole`, que dispara os onze juntos.
 *   4. CACHE POR CAMPANHA — `cacheCatalogos` guarda a PROMESSA, então
 *      abrir o segundo personagem da mesma mesa não paga de novo, e
 *      duas aberturas simultâneas compartilham a mesma ida.
 *   5. BUNDLE LAZY — `CharacterSheetClient` é enorme e só é baixado
 *      quando alguém abre um personagem de verdade.
 *   6. PRELOAD — `precarregarConsole` roda no hover/foco da linha do
 *      diretório E, uma vez, quando o próprio VTT termina de montar
 *      (em ocioso). O hover sozinho não bastava: quem abre a ficha pelo
 *      menu de um token, por um atalho ou com um clique direto nunca
 *      passava por ele, e pagava a abertura fria inteira — medido em
 *      ~1,8 s contra ~0,2 s com tudo aquecido.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { JanelaInterna } from "../ui/JanelaInterna";
import { ConsoleCloseProvider, useDestinoDockConsole, usePedidoAberturaConsole, type AtalhoDaFicha, type PedidoAberturaConsole } from "@/features/ficha/console/ConsoleCloseContext";
import { buscarAvatar } from "@/features/ficha/console/avatarEmMemoria";
import { useConsoleDaMesa } from "@/features/campanhas/sessao/ConsoleDaMesa";
import { classeLembrada, lembrarClasse } from "@/features/ficha/console/classeEmMemoria";
import type { AbaId } from "@/features/ficha/console/tabs";
import { EstadoCarregando, EstadoErro } from "../Estados";
import { DockCarregando } from "./DockCarregando";
import {
  abrirConsoleAction,
  type carregarCatalogosConsoleAction,
  type AberturaConsole,
} from "../acoes/consolePainel";
import type { DadosConsole } from "@/lib/console/dadosConsole";
import type { AlvoAcaoToken, PedidoAcaoToken } from "@/features/vtt/dominio/targets";
import type { VisibilidadeNoMapa } from "@/lib/vtt/visibilidade";

/**
 * `CharacterSheetClient` puxa a ficha inteira (abas, motores, ícones).
 * Fora do bundle inicial do VTT: quem só abre o mapa nunca baixa isso.
 * `ssr: false` porque o Console é client-only de qualquer forma.
 */
const importarFicha = () => import("@/features/ficha/character-sheet/CharacterSheetClient");
const CharacterSheetClient = dynamic(importarFicha, {
  ssr: false,
  loading: CarregandoFicha,
});

/** Fora do pacote inicial pela folha e pela janela da ficha; o aquecimento a traz junto. */
const importarCasca = () => import("./CascaDaFicha");
const CascaDaFicha = dynamic(importarCasca, { ssr: false });

const ATALHOS_DA_FICHA: readonly AtalhoDaFicha[] = ["descanso", "ajustar", "ranking"];

function CarregandoFicha() {
  const pedido = usePedidoAberturaConsole();
  const destino = useDestinoDockConsole();
  // Aberta em janela, quem espera pelo bundle é a própria janela de
  // carregamento (ver `carregar`): aqui não sobra nada para mostrar.
  return pedido?.minimizado ? <CarregandoNoCanto destino={destino} /> : null;
}

function CarregandoNoCanto({ destino }: { destino?: HTMLElement | null }) {
  return destino ? createPortal(
    <div className="rc-cursor-scope">
      <div className="rc-dock rv-console-carregando" role="status">
        <DockCarregando />
        <div className="rc-dock-acoes" aria-hidden="true">
          <span className="rc-winbtn" />
          <span className="rc-winbtn" />
        </div>
      </div>
    </div>,
    destino,
  ) : null;
}

/**
 * Cache de catálogos POR CAMPANHA, guardando a PROMESSA (não o
 * resultado): duas aberturas simultâneas compartilham a mesma
 * requisição em vez de disparar duas. Vive enquanto a aba viver.
 */
const cacheCatalogos = new Map<string, Promise<DadosConsole | null>>();

export function buscarCatalogos(campaignId: string): Promise<DadosConsole | null> {
  const emCache = cacheCatalogos.get(campaignId);
  if (emCache) return emCache;
  const p = fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/catalogos`)
    .then((r) => r.json() as ReturnType<typeof carregarCatalogosConsoleAction>)
    .then((r) => (r.ok && r.dados ? r.dados : null))
    .catch(() => null);
  cacheCatalogos.set(campaignId, p);
  return p;
}

/**
 * Aquecimento — chamado no hover/foco de uma linha do diretório. O
 * clique depois costuma encontrar catálogos e bundle prontos.
 */
export function precarregarConsole(campaignId: string): void {
  void buscarCatalogos(campaignId);
  importarCasca().catch(() => {});
  importarFicha().catch(() => {});
}

/**
 * A aba pedida, se ela existir de verdade — string de fora nunca vira
 * `TabId` no grito. A lista é COPIADA (e não importada de
 * `dev/character-sheet/components/CharacterSheetTabs`) de propósito:
 * aquele módulo arrasta a árvore inteira do console de desenvolvimento
 * pra dentro do pacote da mesa, e o preço é alto pra uma validação de
 * quinze strings. A ficha valida de novo do lado dela.
 */
const ABAS_DA_FICHA = [
  "geral", "atributos", "pericias", "recursos", "condicoes", "talentos", "magias",
  "inventario", "biblioteca", "acoes", "rolagens", "log", "mesa", "personagens", "debug",
  "personagem", "equipamentos", "mochila", "escalpos", "caracteristicas", "classe", "ruptura",
] as const;

function abaValida(aba: string | null | undefined): string | undefined {
  if (!aba) return undefined;
  return (ABAS_DA_FICHA as readonly string[]).includes(aba) ? aba : undefined;
}

/** O que foi clicado no topo enquanto a ficha carregava. */
interface EscolhaNaCasca { characterId: string; abaPedida: string | null; aba?: AbaId; atalho: AtalhoDaFicha | null }

/** A aba do Console que corresponde ao pedido — as duas antigas têm outro nome lá dentro. */
function abaDoConsole(aba: string | null | undefined): AbaId {
  const valida = abaValida(aba);
  if (valida === "inventario") return "mochila";
  return (["mochila", "equipamentos", "escalpos", "magias", "acoes", "ruptura", "caracteristicas", "classe"] as const).find((a) => a === valida) ?? "personagem";
}

export function ConsoleNoVtt({
  campaignId,
  characterId,
  abaInicial,
  pedidoAbertura,
  destinoDock,
  comandoAberto,
  acaoToken,
  alvosNoMapa,
  visibilidadeNoMapa,
  onFechar,
}: {
  campaignId: string;
  /** `null` = janela fechada. */
  characterId: string | null;
  /** Em qual aba a ficha abre — ver `ApiConsoleDaMesa.abrir`. */
  abaInicial?: string | null;
  pedidoAbertura?: PedidoAberturaConsole;
  destinoDock?: HTMLElement | null;
  comandoAberto?: { familia: "a" | "m"; id: string; sequencia: number } | null;
  acaoToken?: PedidoAcaoToken | null;
  alvosNoMapa?: AlvoAcaoToken[];
  visibilidadeNoMapa?: VisibilidadeNoMapa[];
  onFechar: () => void;
}) {
  const consoleDaMesa = useConsoleDaMesa();
  const [abertura, setAbertura] = useState<AberturaConsole | null>(null);
  const [catalogos, setCatalogos] = useState<DadosConsole | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  /** Id já carregado — evita refazer tudo quando o mesmo personagem é reaberto. */
  const carregadoRef = useRef<string | null>(null);
  const pedidoAtualRef = useRef(characterId);
  pedidoAtualRef.current = characterId;

  const carregar = useCallback(
    async (id: string) => {
      setErro(null);
      const pedido = abrirConsoleAction(campaignId, id);
      // Adianta o avatar: sem isto ele só começava depois da ficha montada.
      void buscarAvatar(campaignId, id);
      const r = await pedido;
      if (pedidoAtualRef.current !== id) return;
      if (!r.ok || !r.dados) {
        setErro(r.erro ?? "Falha ao abrir o Console.");
        return;
      }
      setAbertura(r.dados);
      lembrarClasse(id, (r.dados.personagem.payload as { progressao?: { classe_id?: string } }).progressao?.classe_id ?? null);
      carregadoRef.current = id;
      const [cat, bundle] = await Promise.all([
        buscarCatalogos(campaignId),
        importarFicha().then(() => true, () => false),
      ]);
      if (pedidoAtualRef.current !== id) return;
      if (!bundle) {
        setErro("Falha ao carregar a ficha.");
        return;
      }
      if (!cat || cat.erroFatal) {
        cacheCatalogos.delete(campaignId);
        setErro(cat?.erroFatal ?? "Falha ao carregar os dados da ficha.");
        return;
      }
      setCatalogos(cat);
    },
    [campaignId],
  );

  useEffect(() => {
    if (!characterId) return;
    // Reabrir o MESMO personagem reaproveita o que já está em memória —
    // a janela volta instantânea.
    if (carregadoRef.current === characterId && abertura) return;
    void carregar(characterId);
  }, [characterId, carregar, abertura]);

  // A janela fecha quando a aba abre: cada ficha grava o personagem
  // inteiro, e duas abertas editando juntas passariam uma por cima da
  // outra. O nome da aba faz o segundo clique reaproveitar a mesma.
  const abrirEmAba = useCallback((aba: string) => {
    const query = new URLSearchParams({ campaignId, characterId: characterId ?? "", tab: aba });
    if (window.open(`/ficha?${query}`, `ficha-${characterId}`)) onFechar();
  }, [campaignId, characterId, onFechar]);

  const pronto = abertura && abertura.personagem.id === characterId && catalogos && !catalogos.erroFatal;

  /**
   * Personagem cuja janela de carregamento está na tela. Ela só sai
   * quando a ficha avisa que já foi desenhada por cima: trocar uma pela
   * outra no mesmo render deixava um quadro sem janela nenhuma.
   */
  // Escolhido no mapa, o item é usado sem janela: a falha volta para quem pediu.
  const direto = acaoToken?.direto;
  useEffect(() => { if (direto && erro) { direto.aoTerminar(erro); onFechar(); } }, [direto, erro, onFechar]);
  const [cascaDe, setCascaDe] = useState<string | null>(null);
  useEffect(() => {
    if (!characterId || acaoToken) setCascaDe(null);
    else if (!pronto && !pedidoAbertura?.minimizado) setCascaDe(characterId);
  }, [characterId, pronto, acaoToken, pedidoAbertura]);
  const tirarCasca = useCallback(() => setCascaDe(null), []);
  const comCasca = !!characterId && cascaDe === characterId;

  // Um pedido novo de aba (roda tática → Ações) passa por cima da escolha.
  const [escolha, setEscolha] = useState<EscolhaNaCasca | null>(null);
  const escolhida = escolha && escolha.characterId === characterId && escolha.abaPedida === (abaInicial ?? null) ? escolha : null;
  useEffect(() => { if (!characterId) setEscolha(null); }, [characterId]);
  const escolher = (campos: Partial<Pick<EscolhaNaCasca, "aba" | "atalho">>) => {
    if (characterId) setEscolha({ characterId, abaPedida: abaInicial ?? null, aba: escolhida?.aba, atalho: escolhida?.atalho ?? null, ...campos });
  };

  // Minimizada durante o carregamento, a ficha chega minimizada também.
  // Vale só para o pedido em que aconteceu: abrir de novo a traz de volta.
  const [minimizadaEm, setMinimizadaEm] = useState<PedidoAberturaConsole | null>(null);
  const aoMinimizar = useCallback((sim: boolean) => setMinimizadaEm(sim ? pedidoAbertura ?? null : null), [pedidoAbertura]);
  const chegaMinimizada = !!pedidoAbertura && minimizadaEm === pedidoAbertura;
  const pedidoDaFicha = useMemo(() => (chegaMinimizada ? { minimizado: true } : pedidoAbertura), [chegaMinimizada, pedidoAbertura]);

  if (!characterId) return null;

  // Console pronto: ele monta a PRÓPRIA janela (`ConsoleWindow`). Só o
  // significado de "fechar" é redefinido.
  const ficha = pronto ? (
    <ConsoleCloseProvider onClose={onFechar} onAbrirEmAba={abrirEmAba} ancorado pedidoAbertura={pedidoDaFicha} destinoDock={destinoDock} aoSubstituirCarregamento={comCasca ? tirarCasca : undefined} atalhoInicial={abertura.podeEditar ? escolhida?.atalho : null}>
      {/* A janela sai por portal; o que fica aqui é só a margem da página
          `/ficha`, que somava 112px à altura da mesa e a fazia rolar. */}
      <div
        data-testid="painel-console"
        data-character-id={characterId}
        style={{ height: 0, overflow: "hidden" }}
      >
        <CharacterSheetClient
          key={characterId}
          acaoToken={acaoToken}
          alvosNoMapa={alvosNoMapa}
          visibilidadeNoMapa={visibilidadeNoMapa}
          regras={catalogos.regras}
          usandoFallback={catalogos.usandoFallback}
          personagensIniciais={[abertura.personagem]}
          mesasIniciais={[]}
          condicoesDisponiveis={catalogos.condicoesDisponiveis}
          condicoesParaAcoes={catalogos.condicoesParaAcoes}
          conditionContents={catalogos.conditionContents}
          combatActionsIniciais={catalogos.combatActions}
          combatActionsError={catalogos.combatActionsError}
          reactionRules={catalogos.reactionRules}
          itemsIniciais={catalogos.items}
          itemsError={catalogos.itemsError}
          spellsIniciais={catalogos.spells}
          spellsError={catalogos.spellsError}
          propertiesIniciais={catalogos.properties}
          propertiesError={catalogos.propertiesError}
          runesIniciais={catalogos.runes}
          runesError={catalogos.runesError}
          escalposIniciais={catalogos.escalpos}
          escalposError={catalogos.escalposError}
          companionModelsIniciais={catalogos.companionModels}
          companionModelsError={catalogos.companionModelsError}
          initialTab={(escolhida?.aba ?? abaValida(abaInicial)) as never}
          comandoAberto={comandoAberto}
          initialCampaignId={campaignId}
          initialCharacterId={characterId}
          mode="product"
        />
      </div>
    </ConsoleCloseProvider>
  ) : null;

  if (!pronto && pedidoAbertura?.minimizado && !erro) return <CarregandoNoCanto destino={destinoDock} />;

  const mensagemDeErro = erro && (
    <EstadoErro mensagem={erro} onTentarDeNovo={() => void carregar(characterId)} testId="painel-console-erro" />
  );

  if (acaoToken && !pronto) {
    if (direto) return null;
    return (
      <JanelaInterna aberta modal={false} titulo="Ações do token" largura={420} altura={460} onFechar={onFechar} testId="painel-console-shell">
        {mensagemDeErro || <EstadoCarregando rotulo="Carregando ações…" />}
      </JanelaInterna>
    );
  }

  const conhecida = abertura?.personagem.id === characterId ? abertura : null;
  const payload = conhecida?.personagem.payload as { criacao_pendente?: boolean; ruptura_pendente?: boolean; progressao?: { ranking?: string } } | undefined;
  const atalhos = !conhecida ? ATALHOS_DA_FICHA
    : !conhecida.podeEditar || payload?.criacao_pendente ? []
    : ATALHOS_DA_FICHA.filter((a) => a !== "ranking" || !!payload?.progressao?.ranking);

  // Shell imediato: a janela existe no mesmo quadro do clique, sem véu,
  // no lugar em que a ficha vai nascer.
  return (
    <>
      {ficha}
      {(!pronto || comCasca) && (
        <CascaDaFicha
          key={`casca-${characterId}`}
          aba={escolhida?.aba ?? abaDoConsole(abaInicial)}
          onAba={(aba) => escolher({ aba })}
          atalho={escolhida?.atalho ?? null}
          onAtalho={(atalho) => escolher({ atalho })}
          atalhos={atalhos}
          classe={classeLembrada(characterId)}
          rupturaPendente={payload?.ruptura_pendente === true}
          destinoDock={destinoDock}
          pedidoAbertura={pedidoAbertura?.minimizado ? undefined : pedidoAbertura}
          onMinimizada={aoMinimizar}
          onAbrirEmAba={abrirEmAba}
          onFechar={onFechar}
          erro={mensagemDeErro || undefined}
        />
      )}
    </>
  );
}
