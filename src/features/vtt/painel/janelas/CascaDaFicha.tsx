"use client";

/**
 * A janela da ficha enquanto a ficha carrega: a MESMA `ConsoleWindow`,
 * com as mesmas abas e botões, e o painel de carregamento no corpo.
 *
 * As abas já respondem. A escolhida fica marcada e é nela que a ficha
 * abre. Descansar, Ajustar e Evoluir também: a ficha executa ao chegar.
 */

import { ArrowUpCircle, Moon, Sliders, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ConsoleWindow } from "@/features/ficha/console/ConsoleWindow";
import { ConsoleCloseProvider, type AtalhoDaFicha, type PedidoAberturaConsole } from "@/features/ficha/console/ConsoleCloseContext";
import { ALTURA_INICIAL_FALLBACK, LARGURA_INICIAL_MAX } from "@/features/ficha/console/geometry";
import { TabRail } from "@/features/ficha/console/panels/TabRail";
import { ABAS, type AbaId } from "@/features/ficha/console/tabs";
import { BootPanel } from "@/components/layout/boundaries/BootPanel";
import { DockCarregando } from "./DockCarregando";
import "@/features/ficha/console/panels/hud/hud-base.css";
import "@/features/ficha/console/panels/personagem/personagem.css";
import "@/features/ficha/console/panels/personagem/aba.css";
import "./CascaDaFicha.css";

const ATALHOS: { id: AtalhoDaFicha; rotulo: string; Icone: LucideIcon }[] = [
  { id: "descanso", rotulo: "Descansar", Icone: Moon },
  { id: "ajustar", rotulo: "Ajustar", Icone: Sliders },
  { id: "ranking", rotulo: "Evoluir ranking", Icone: ArrowUpCircle },
];

export default function CascaDaFicha({
  aba, onAba, atalho, onAtalho, atalhos, classe, rupturaPendente, destinoDock, pedidoAbertura, onMinimizada, onAbrirEmAba, onFechar, erro,
}: {
  aba: AbaId;
  onAba: (aba: AbaId) => void;
  atalho: AtalhoDaFicha | null;
  onAtalho: (atalho: AtalhoDaFicha | null) => void;
  /** Os que este personagem vai ter. */
  atalhos: readonly AtalhoDaFicha[];
  /** `undefined` = ainda não se sabe: a aba aparece com o ícone genérico. */
  classe: string | null | undefined;
  rupturaPendente: boolean;
  destinoDock?: HTMLElement | null;
  pedidoAbertura?: PedidoAberturaConsole;
  onMinimizada: (minimizada: boolean) => void;
  onAbrirEmAba: (aba: string) => void;
  onFechar: () => void;
  /** No lugar do carregamento, quando a leitura falhou. */
  erro?: ReactNode;
}) {
  return (
    <ConsoleCloseProvider onClose={onFechar} onAbrirEmAba={onAbrirEmAba} ancorado destinoDock={destinoDock} pedidoAbertura={pedidoAbertura}>
      <ConsoleWindow
        aberto
        onClose={onFechar}
        titulo="Console do Personagem"
        subtitulo={aba === "personagem" ? "Personagem" : ABAS.find((a) => a.id === aba)?.label}
        titlebarExtra={ATALHOS.filter(({ id }) => atalhos.includes(id)).map(({ id, rotulo, Icone }) => (
          <button
            key={id}
            type="button"
            className="rc-modo-chip"
            data-icone="true"
            data-evolucao={atalho === id ? "true" : undefined}
            aria-label={rotulo}
            aria-pressed={atalho === id}
            onClick={() => onAtalho(atalho === id ? null : id)}
          >
            <span className="rc-modo-chip-ico" aria-hidden="true"><Icone size={15} strokeWidth={2} /></span>
          </button>
        ))}
        dockContent={<DockCarregando />}
        tablist={<TabRail aba={aba} onChangeAba={onAba} temClasse={classe !== null} classeId={classe ?? undefined} alertas={{ ruptura: rupturaPendente }} />}
        larguraInicialMax={LARGURA_INICIAL_MAX}
        alturaInicialFallback={ALTURA_INICIAL_FALLBACK}
        abaParaAbrir={aba}
        aoMudarModo={onMinimizada}
        testId="painel-console-shell"
      >
        <div className="hx pf rc-fundo-modulo rc-casca">
          {!erro && aba === "personagem" && <div className="pf-id" aria-hidden="true"><div className="pf-retrato" /></div>}
          {erro ?? (
            <div className="mo-boot-stage mo-scope" aria-busy="true" data-testid="painel-console-carregando">
              <BootPanel label="Carregando ficha" />
            </div>
          )}
        </div>
      </ConsoleWindow>
    </ConsoleCloseProvider>
  );
}
