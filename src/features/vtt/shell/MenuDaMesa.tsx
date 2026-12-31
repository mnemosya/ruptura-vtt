"use client";

/**
 * O MENU DA MESA — tudo que não é o mapa, sem sair da mesa.
 *
 * Ele NÃO é um menu de navegação. A primeira versão listava as rotas
 * da campanha (`/personagens`, `/bando`, `/biblioteca`…) e estava
 * errada na raiz: aquelas páginas não são destinos que a mesa oferece,
 * são telas que a mesa substitui. Clicar num link ali fechava a
 * sessão, o mapa, o chat e as janelas abertas pra mostrar em outra
 * página algo que já existe aqui dentro.
 *
 * Então cada item ABRE UMA JANELA (`JanelasDaMesa`), e o que ainda não
 * tem janela aparece desabilitado, dizendo que está por vir — porque
 * some-lo seria fingir que aquilo não existe, e linkar seria mandar
 * embora.
 *
 * `fixed` e posicionado por medição: o menu nasce colado no botão, que
 * fica no alto de um trilho que flutua sobre o mapa.
 */

import { useAjustesDaMesa } from "@/features/campanhas/sessao/useAjustesDaMesa";
import { Fragment, useEffect, useRef } from "react";
import {
  FolderTree,
  LogOut,
  ScrollText,
  Settings,
  Store,
  Users,
  UsersRound,
} from "lucide-react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { Cabecalho, Caixa, Linha } from "../combate/Cartao";
import { useJanelasDaMesa, type JanelaDaMesa } from "./JanelasDaMesa";
import { SessionControl } from "./SessionControl";

/** Medidas usadas pra manter o menu inteiro dentro da janela. */
const LARGURA_MENU = 260;

export interface PosicaoMenuMesa { left: number; top: number; acima?: boolean }

/** Onde o menu cabe, a partir do botão que o abriu — à direita dele. */
export function posicaoAoLadoDe(el: HTMLElement | null): PosicaoMenuMesa {
  if (!el) return { left: 8, top: 8 };
  const b = el.getBoundingClientRect();
  const barra = el.closest(".rv-ferramentas, .tm-tela .bs, .cbt .bs")?.getBoundingClientRect();
  if (barra && barra.width > barra.height * 2) {
    return {
      left: Math.max(8, Math.min(b.left + b.width / 2 - LARGURA_MENU / 2, window.innerWidth - LARGURA_MENU - 8)),
      top: b.top - 8,
      acima: true,
    };
  }
  return {
    left: Math.min(b.right + 8, window.innerWidth - LARGURA_MENU - 8),
    // Alinhado pelo TOPO do botão, não centralizado: o menu é muito
    // mais alto que ele, e centralizar jogaria metade pra fora.
    top: Math.max(8, Math.min(b.top, window.innerHeight - 8)),
  };
}

interface ItemMenu {
  janela: JanelaDaMesa | null;
  rotulo: string;
  Icone: typeof Users;
  /** Só o narrador vê. */
  soNarrador?: boolean;
  /** Ainda não tem janela nesta mesa — aparece, mas não leva a lugar nenhum. */
  porVir?: boolean;
}

const ITENS: readonly ItemMenu[] = [
  { janela: "participantes", rotulo: "Participantes", Icone: UsersRound },
  // O Mercado é o caso mais curioso: a LOJA já vive dentro da ficha
  // (aba Inventário), e a página só servia pra escolher de quem é a
  // carteira. A janela é esse seletor, e ela abre o Console na aba
  // certa — não é uma tela nova, é a porta que a página era.
  { janela: "mercado", rotulo: "Mercado", Icone: Store },
  { janela: "organizador", rotulo: "Organizador", Icone: FolderTree, soNarrador: true },
  // "Conteúdo da campanha" era o editor TÉCNICO de regras e o nome
  // não dizia isso — com o organizador ao lado, a ambiguidade viraria
  // engano toda vez.
  { janela: "conteudo", rotulo: "Regras da campanha", Icone: ScrollText, soNarrador: true },
  { janela: "configuracoes", rotulo: "Configurações da mesa", Icone: Settings, soNarrador: true },
];

export function MenuDaMesa({
  posicao,
  onFechar,
  disparadorRef,
}: {
  posicao: PosicaoMenuMesa;
  onFechar: () => void;
  /**
   * O botão que abriu o menu. O `mousedown` dele conta como "clique
   * fora" e fecharia o menu ANTES de o clique chegar ao `onClick` que o
   * alterna — ignorando o disparador, alternar volta a ser alternar.
   */
  disparadorRef?: React.RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  /* Nome e papel vêm do MESMO contexto que alimenta Chat e
     Participantes — não de props do VTT, que não os tem. */
  const { role, campaign } = useCampaignSession();
  const janelas = useJanelasDaMesa();
  const ehNarrador = role === "narrator";

  /* As duas saídas que quem abre menu espera: clique fora e Escape. */
  useEffect(() => {
    const foraDaqui = (e: MouseEvent) => {
      const alvo = e.target as Node;
      if (ref.current?.contains(alvo)) return;
      if (disparadorRef?.current?.contains(alvo)) return;
      onFechar();
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onFechar();
    };
    window.addEventListener("mousedown", foraDaqui);
    window.addEventListener("keydown", aoTeclar, true);
    return () => {
      window.removeEventListener("mousedown", foraDaqui);
      window.removeEventListener("keydown", aoTeclar, true);
    };
  }, [onFechar, disparadorRef]);

  // Configurações da mesa: o Mercado só aparece ao jogador com ele aberto.
  const { ajustes } = useAjustesDaMesa();
  const visiveis = ITENS.filter((i) => (!i.soNarrador || ehNarrador) && (i.janela !== "mercado" || ehNarrador || ajustes.mercadoAberto));

  return (
    <div
      ref={ref}
      className="cbt rv-menu-mesa"
      role="menu"
      aria-label="Menu da mesa"
      data-testid="vtt-menu-mesa"
      style={{ left: posicao.left, top: posicao.top, width: LARGURA_MENU, transform: posicao.acima ? "translateY(-100%)" : undefined }}
    >
      <Caixa className="mnu solto">
        <Cabecalho titulo={campaign.name} sub={ehNarrador ? "Narrador" : "Jogador"} corDoSub={ehNarrador ? "am" : "vv"} />
        <SessionControl />
        <div className="ls">
          {visiveis.map(({ janela, rotulo, Icone, porVir }) => (
            <Fragment key={rotulo}>
              {(janela === "participantes" || janela === "organizador") && <span className="mh">{janela === "participantes" ? "Jogo" : "Campanha"}</span>}
              <Linha
                role="menuitem"
                tipo="rv-menu-mesa-item"
                icone={<Icone size={18} strokeWidth={1.7} aria-hidden="true" />}
                nome={rotulo}
                fim={porVir ? <span className="tkq">Em breve</span> : null}
                desligada={porVir}
                data-testid={`vtt-menu-${rotulo.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                onClick={() => {
                  if (!janela) return;
                  janelas.abrir(janela);
                  onFechar();
                }}
              />
            </Fragment>
          ))}
          {/* A única saída de verdade: deixar a mesa. */}
          <Linha role="menuitem" tipo="rv-menu-mesa-item" icone={<LogOut size={18} strokeWidth={1.7} aria-hidden="true" />} nome="Sair da mesa" fim={null} href="/mesas" />
        </div>
      </Caixa>
    </div>
  );
}
