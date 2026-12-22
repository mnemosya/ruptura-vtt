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
 *   1. SHELL IMEDIATO — a janela abre no mesmo quadro, com esqueleto de
 *      geometria próxima do conteúdo final (identidade, vitais,
 *      perícias), nunca tela branca nem spinner central solitário.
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

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UserRound } from "lucide-react";
import dynamic from "next/dynamic";
import { JanelaInterna } from "../ui/JanelaInterna";
import { ConsoleCloseProvider, useDestinoDockConsole, usePedidoAberturaConsole, type PedidoAberturaConsole } from "@/features/ficha/console/ConsoleCloseContext";
import { useConsoleDaMesa } from "@/features/campanhas/sessao/ConsoleDaMesa";
import { EstadoErro } from "../Estados";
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
const CharacterSheetClient = dynamic(() => import("@/features/ficha/character-sheet/CharacterSheetClient"), {
  ssr: false,
  loading: CarregandoFicha,
});

function CarregandoFicha() {
  const pedido = usePedidoAberturaConsole();
  const destino = useDestinoDockConsole();
  return pedido?.minimizado ? <CarregandoNoCanto destino={destino} /> : <EsqueletoConsole />;
}

function CarregandoNoCanto({ destino }: { destino?: HTMLElement | null }) {
  return destino ? createPortal(
    <div className="rc-cursor-scope">
      <div className="rc-dock rv-console-carregando" role="status">
        <span className="rc-dock-av" aria-hidden="true"><UserRound size={18} /></span>
        <div className="rc-dock-info">
          <span className="rc-dock-nome">Carregando ficha…</span>
          <div className="rc-dock-res" aria-hidden="true">
            {["PV", "PE", "MANA"].map((tag) => (
              <div className="rc-dock-row" key={tag}>
                <span className="rc-dock-tag">{tag}</span>
                <span className="rc-dock-bar" />
                <span className="rc-dock-val" />
              </div>
            ))}
          </div>
        </div>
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
  void import("@/features/ficha/character-sheet/CharacterSheetClient");
}

/** Esqueleto com a geometria do Console — nunca um spinner solto. */
function EsqueletoConsole() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="painel-console-esqueleto" aria-busy="true">
      <div style={{ display: "flex", gap: 12 }}>
        <div className="pn-skel" data-brilho="true" style={{ width: 96, height: 96, flex: "none" }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
          <div className="pn-skel" data-brilho="true" style={{ height: 22, width: "60%" }} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="pn-skel" data-brilho="true" style={{ height: 54 }} />
            ))}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="pn-skel" data-brilho="true" style={{ height: 26 }} />
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="pn-skel" data-brilho="true" style={{ height: 40 }} />
        ))}
      </div>
      <span className="rv-sr-only" role="status">Carregando o Console do Personagem…</span>
    </div>
  );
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
      const r = await abrirConsoleAction(campaignId, id);
      if (pedidoAtualRef.current !== id) return;
      if (!r.ok || !r.dados) {
        setErro(r.erro ?? "Falha ao abrir o Console.");
        return;
      }
      setAbertura(r.dados);
      carregadoRef.current = id;
      const cat = await buscarCatalogos(campaignId);
      if (pedidoAtualRef.current !== id) return;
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

  if (!characterId) return null;

  const pronto = abertura && abertura.personagem.id === characterId && catalogos && !catalogos.erroFatal;

  // Console pronto: ele monta a PRÓPRIA janela (`ConsoleWindow`). Só o
  // significado de "fechar" é redefinido.
  if (pronto) {
    return (
      <ConsoleCloseProvider onClose={onFechar} onAbrirEmAba={abrirEmAba} ancorado pedidoAbertura={pedidoAbertura} destinoDock={destinoDock}>
        {/* `data-janela-turno` diz em que janela do combate da MESA a
            ficha acredita estar — "fora" quando não há combate. Mesmo
            papel do `data-character-id` ao lado: é estado real da
            integração, exposto onde dá pra conferir. */}
        <div
          data-testid="painel-console"
          data-character-id={characterId}
          data-janela-turno={abertura.janelaDeTurno ?? "fora"}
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
            initialTab={abaValida(abaInicial) as never}
            comandoAberto={comandoAberto}
            initialCampaignId={campaignId}
            initialCharacterId={characterId}
            janelaDeTurno={abertura.janelaDeTurno}
            mode="product"
          />
        </div>
      </ConsoleCloseProvider>
    );
  }

  if (pedidoAbertura?.minimizado && !erro) return <CarregandoNoCanto destino={destinoDock} />;

  // Shell imediato: a janela existe no mesmo quadro do clique, com
  // esqueleto de geometria próxima do conteúdo final.
  return (
    <JanelaInterna
      aberta
      modal={!acaoToken}
      titulo={acaoToken ? "Ações do token" : "Console do Personagem"}
      subtitulo={abertura?.personagem.name}
      largura={acaoToken ? 420 : 980}
      altura={acaoToken ? 460 : 720}
      onFechar={onFechar}
      testId="painel-console-shell"
    >
      {erro ? (
        <EstadoErro mensagem={erro} onTentarDeNovo={() => characterId && carregar(characterId)} testId="painel-console-erro" />
      ) : (
        <EsqueletoConsole />
      )}
    </JanelaInterna>
  );
}
