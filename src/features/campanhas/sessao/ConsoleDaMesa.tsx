"use client";

/**
 * O CONSOLE DO PERSONAGEM é uma janela DA MESA — não uma rota.
 *
 * Antes, abrir uma ficha a partir de qualquer lugar da campanha
 * navegava para `/ficha?campaignId&characterId`. Mesmo com a rota
 * interceptada (`@modal/(...)ficha`), que preservava a página de
 * origem, o resultado eram DUAS aplicações costuradas: a URL trocava,
 * uma barra própria da ficha aparecia por cima da casca da campanha
 * (com "← Personagens" e seletor de personagem, duplicando navegação
 * que a mesa já tem), e um véu escurecia e travava tudo por baixo.
 *
 * Aqui a ficha é o que já era dentro do VTT: uma janela ancorada,
 * aberta por cima da mesa viva, sem navegar. Uma coisa só.
 *
 * O provider vive na `CampaignShell`, então TODA rota sob
 * `/mesas/[campaignId]` abre a ficha do mesmo jeito — a página de
 * Personagens, a Mesa, o VTT e o seletor da casca chamam o mesmo
 * `abrir(characterId)`.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConsoleNoVtt, precarregarConsole } from "@/features/vtt/painel/janelas/ConsoleNoVtt";
import type { PedidoAberturaConsole } from "@/features/ficha/console/ConsoleCloseContext";
import type { AlvoAcaoToken, PedidoAcaoToken, PedidoDaFicha } from "@/features/vtt/dominio/targets";
import type { VisibilidadeNoMapa } from "@/lib/vtt/visibilidade";

/** O lado do VTT: se a mesa pode fazer isto agora, e o começo. */
export interface AcoesNoMapa { pode: (characterId: string, pedido: PedidoDaFicha) => boolean; fazer: (characterId: string, pedido: PedidoDaFicha) => void }

interface ApiConsoleDaMesa {
  /**
   * Abre a ficha daquele personagem por cima da tela atual.
   *
   * `aba` diz em QUAL aba a ficha abre. Existe por causa do Mercado:
   * a loja sempre viveu dentro da ficha (aba Inventário), e a página
   * `/mercado` era só um seletor de personagem na frente dela. Sem
   * este parâmetro, "abrir o Mercado" cairia na aba padrão e a pessoa
   * teria que procurar a loja — a página velha, que passava `?tab=`,
   * fazia melhor que a janela.
   */
  abrir: (characterId: string, aba?: string, minimizado?: boolean) => void;
  abrirComando: (characterId: string, comando: { familia: "a" | "m"; id: string }) => void;
  abrirAcaoToken: (characterId: string, pedido: PedidoAcaoToken) => void;
  definirAlvosNoMapa: (alvos: AlvoAcaoToken[]) => void;
  /** O VTT conta a visibilidade marcada nos tokens que a pessoa controla, para a rolagem sugerir. */
  definirVisibilidadeNoMapa: (tokens: VisibilidadeNoMapa[]) => void;
  fecharAcaoToken: () => void;
  /**
   * Agir a partir da ficha: ela fecha e o mapa abre a tela do combate com a
   * escolha feita. `false` quando não há mapa (fora do VTT), o personagem não
   * tem um token só nesta cena ou a mesa não faz isto agora.
   */
  agirCom: (characterId: string, pedido: PedidoDaFicha) => boolean;
  /** Se `agirCom` faria: a ficha muda o que mostra antes do clique. */
  podeAgir: (characterId: string, pedido: PedidoDaFicha) => boolean;
  registrarAcoesNoMapa: (acoes: AcoesNoMapa | null) => void;
  registrarRodapeConsole: (rodape: HTMLDivElement | null) => void;
  /** Aquecimento (hover/foco) — baixa bundle e catálogos antes do clique. */
  aquecer: () => void;
  /** Há uma ficha aberta agora. */
  aberto: boolean;
  /**
   * Contador de fechamentos — sobe 1 a cada ficha fechada.
   *
   * É o sinal de "a ficha acabou de fechar, releia o que ela pode ter
   * mudado" para quem carrega dados NO CLIENTE (a Mesa lê os
   * personagens controlados por ação, não por Server Component, então
   * `router.refresh()` não a alcança). Antes esse sinal era a URL
   * saindo de `/ficha`; sem rota, ele precisa ser explícito.
   */
  fechadaEm: number;
}

const Contexto = createContext<ApiConsoleDaMesa | null>(null);

/**
 * `null` fora da casca da campanha — quem chama decide o fallback
 * (hoje: continuar sendo um link para `/ficha`, que segue existindo
 * para link direto e para o fluxo de convite).
 */
export function useConsoleDaMesa(): ApiConsoleDaMesa | null {
  return useContext(Contexto);
}

export function ProvedorConsoleDaMesa({ campaignId, children }: { campaignId: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [de, setDe] = useState<string | null>(null);
  const [rodapeConsole, registrarRodapeConsole] = useState<HTMLDivElement | null>(null);
  const noVtt = pathname === `/mesas/${campaignId}` || pathname === `/mesas/${campaignId}/`;
  const [pedidoAbertura, setPedidoAbertura] = useState<PedidoAberturaConsole>();
  const [acaoToken, setAcaoToken] = useState<PedidoAcaoToken | null>(null);
  const [comandoAberto, setComandoAberto] = useState<{ familia: "a" | "m"; id: string; sequencia: number } | null>(null);
  const sequenciaComandoRef = useRef(0);
  const acaoTokenRef = useRef(acaoToken);
  acaoTokenRef.current = acaoToken;
  const fecharAcaoToken = useCallback(() => {
    if (!acaoTokenRef.current) return;
    setAcaoToken(null);
    setDe(null);
  }, []);
  const [alvosNoMapa, definirAlvosNoMapa] = useState<AlvoAcaoToken[]>([]);
  const [visibilidadeNoMapa, definirVisibilidadeNoMapa] = useState<VisibilidadeNoMapa[]>([]);
  const abrirAcaoToken = useCallback((characterId: string, pedido: PedidoAcaoToken) => {
    setPedidoAbertura({ minimizado: false });
    setAcaoToken(pedido);
    setDe(characterId);
  }, []);
  const [fechadaEm, setFechadaEm] = useState(0);
  const acoesNoMapaRef = useRef<AcoesNoMapa | null>(null);
  const registrarAcoesNoMapa = useCallback((acoes: AcoesNoMapa | null) => { acoesNoMapaRef.current = acoes; }, []);
  const podeAgir = useCallback((characterId: string, pedido: PedidoDaFicha) => !!acoesNoMapaRef.current?.pode(characterId, pedido), []);
  const agirCom = useCallback((characterId: string, pedido: PedidoDaFicha) => {
    if (!podeAgir(characterId, pedido)) return false;
    acoesNoMapaRef.current!.fazer(characterId, pedido);
    setAcaoToken(null);
    setDe(null);
    return true;
  }, [podeAgir]);

  const [abaInicial, setAbaInicial] = useState<string | null>(null);
  const abrir = useCallback((characterId: string, aba?: string, minimizado = false) => {
    setPedidoAbertura({ minimizado });
    setAcaoToken(null);
    setComandoAberto(null);
    setAbaInicial(aba ?? null);
    setDe(characterId);
  }, []);
  const abrirComando = useCallback((characterId: string, comando: { familia: "a" | "m"; id: string }) => {
    setPedidoAbertura({ minimizado: false });
    setAcaoToken(null);
    setComandoAberto({ ...comando, sequencia: ++sequenciaComandoRef.current });
    setAbaInicial(comando.familia === "a" ? "acoes" : "magias");
    setDe(characterId);
  }, []);

  /**
   * Fechar a ficha revalida a página de baixo.
   *
   * Enquanto o Console era uma ROTA interceptada, isso vinha de graça:
   * sair dela remontava os Server Components da origem. Sendo janela,
   * nada é remontado — e a Mesa continuaria mostrando o PV de antes de
   * a pessoa mexer na ficha. `router.refresh()` refaz só os dados de
   * servidor; o estado de cliente (mapa, câmera, seleção, filtros da
   * lista) não é tocado.
   */
  const fechar = useCallback(() => {
    setAcaoToken(null);
    setComandoAberto(null);
    setDe(null);
    setFechadaEm((n) => n + 1);
    router.refresh();
  }, [router]);
  const aquecer = useCallback(() => precarregarConsole(campaignId), [campaignId]);

  const api = useMemo(
    () => ({ abrir, abrirComando, abrirAcaoToken, fecharAcaoToken, definirAlvosNoMapa, definirVisibilidadeNoMapa, agirCom, podeAgir, registrarAcoesNoMapa, registrarRodapeConsole, aquecer, aberto: de !== null, fechadaEm }),
    [abrir, abrirComando, abrirAcaoToken, fecharAcaoToken, agirCom, podeAgir, registrarAcoesNoMapa, aquecer, de, fechadaEm],
  );

  /**
   * Aquece uma vez, em ocioso, assim que a mesa monta.
   *
   * O hover de uma linha já aquecia, mas só cobre quem chega por ali —
   * pelo menu de um token, por atalho ou num clique direto a abertura
   * era fria inteira. Medido em `check-console-abertura`: ~1,8 s de
   * esqueleto a frio contra ~0,2 s com bundle e catálogos prontos. Os
   * catálogos são POR CAMPANHA e iguais para todo personagem, então
   * buscá-los quando a mesa abre é estritamente melhor do que na
   * primeira ficha.
   *
   * `requestIdleCallback` pra não disputar com a primeira pintura;
   * `setTimeout` onde ele não existe (Safari).
   */
  /**
   * `?ficha=<characterId>` abre o Console daquele personagem.
   *
   * É como o wizard de criação entrega o personagem recém-criado: ele
   * navega para Personagens e a ficha abre já lá. Passar isso por
   * estado de cliente não funciona — navegar e mexer no estado do
   * provider no mesmo tick faz a transição do router ser descartada, e
   * o wizard ficava travado em "Criando…". Pela URL é uma coisa só, e
   * de quebra o endereço vira compartilhável dentro da mesa.
   *
   * O parâmetro é consumido e some do endereço (`replace`, sem entrada
   * nova no histórico): ele é um COMANDO de abertura, não um estado —
   * deixá-lo lá reabriria a ficha a cada voltar/avançar.
   */
  useEffect(() => {
    const pedido = searchParams.get("ficha");
    if (!pedido) return;
    setPedidoAbertura({ minimizado: false });
    setDe(pedido);
    const resto = new URLSearchParams(searchParams.toString());
    resto.delete("ficha");
    const query = resto.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }, [searchParams, pathname, router]);

  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => aquecer(), { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(aquecer, 1200);
    return () => window.clearTimeout(id);
  }, [aquecer]);

  return (
    <Contexto.Provider value={api}>
      {children}
      <ConsoleNoVtt campaignId={campaignId} characterId={de} abaInicial={abaInicial} pedidoAbertura={pedidoAbertura} destinoDock={noVtt ? rodapeConsole : undefined} comandoAberto={comandoAberto} onFechar={fechar} acaoToken={acaoToken} alvosNoMapa={alvosNoMapa} visibilidadeNoMapa={visibilidadeNoMapa} />
    </Contexto.Provider>
  );
}
