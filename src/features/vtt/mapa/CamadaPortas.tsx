"use client";

/**
 * Portas no jogo: um botão redondo no meio de cada porta, com o estado no
 * ícone. Clique abre e fecha. O narrador tranca, destranca e esconde pelo
 * botão direito. Para o jogador, porta trancada balança e diz "Trancada";
 * fora de alcance, diz "Fora de alcance". O ícone cobre o token encostado
 * na porta: apertar e arrastar dali leva o token, e a porta não muda.
 *
 * Porta trancada com Desafio de Acesso: a Tolerância fica em arcos em
 * volta do botão; o clique do jogador abre o desafio, e o do narrador
 * abre o menu (abrir a porta por engano pularia o desafio).
 *
 * Interruptor: perto da porta, a lâmpada da sala sai de trás do botão. Em
 * contorno, apagada; cheia, na cor da luz, acesa.
 *
 * Só fora do Montar — lá a camada de paredes desenha as portas.
 * Tamanhos de TELA: divididos pelo zoom no mundo.
 */

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { DoorClosed, DoorClosedLocked, DoorOpen, EyeOff, Lightbulb } from "lucide-react";
import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { arcosDeTolerancia, type DesafioAcesso } from "../dominio/desafioAcesso";
import { corDaLuz, type Interruptor } from "../dominio/luz";
import type { AberturaParede, EstadoPorta } from "../dominio/paredes";
import type { PortaNoMapa } from "../dominio/visao";
import { useDicaPortal } from "../painel/ui/DicaPortal";

/** Passou disto, em px de tela, é arrasto e não clique. */
const LIMIAR_PX = 6;
const CIANO = "#00d4ff";
const AMBAR = "#ff8a1f";
const VERMELHO = "#ff5f74";
/** Raio dos arcos de Tolerância, em px de tela: na proporção da prancheta (24 para um botão de 19). */
const RAIO_ARCOS = 16.5;
const ICONE = { aberta: DoorOpen, fechada: DoorClosed, trancada: DoorClosedLocked, secreta: EyeOff } as const;
const ROTULO: Record<EstadoPorta, string> = { aberta: "Porta aberta", fechada: "Porta fechada", trancada: "Porta trancada", secreta: "Porta secreta" };

function Lampada({ ligada, cor, balanca, aoApertar, aoClicar }: { ligada: boolean; cor: string; balanca: boolean; aoApertar: (e: ReactPointerEvent) => void; aoClicar: (e: ReactMouseEvent) => void }) {
  const texto = ligada ? "Apagar a luz" : "Acender a luz";
  const { alvo, dica } = useDicaPortal(texto, { lado: "direita", frase: true });
  return (
    <foreignObject x={0} y={-12} width={38} height={24} overflow="visible" pointerEvents="none">
      <button type="button" className={`rv-interruptor${ligada ? " is-ligada" : ""}${balanca ? " is-balanca" : ""}`} aria-label={texto} data-testid="vtt-interruptor" data-luz=""
        style={{ "--k": corDaLuz(cor).amostra } as React.CSSProperties} {...alvo}
        onPointerDown={(e) => { alvo.onPointerDown(); if (e.button === 0) { e.stopPropagation(); aoApertar(e); } }}
        onClick={aoClicar} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
        <Lightbulb size={15} strokeWidth={1.9} fill={ligada ? "currentColor" : "none"} aria-hidden />
      </button>
      {!balanca && dica}
    </foreignObject>
  );
}

export function CamadaPortas({ portas, narrador, zoom, tam, desafios, interruptores, onInterruptor, onUsar, onMenu, onAcessar, onArrastar }: {
  portas: readonly PortaNoMapa[];
  narrador: boolean;
  zoom: number;
  tam: number;
  /** Desafios de Acesso da cena, por porta. */
  desafios?: ReadonlyMap<string, DesafioAcesso>;
  /** A lâmpada ao lado de cada porta que tem uma agora. */
  interruptores?: ReadonlyMap<string, Interruptor>;
  /** Devolve o aviso quando a luz não muda. */
  onInterruptor?: (id: string) => Promise<string | null>;
  onUsar: (id: string, estado: EstadoPorta) => Promise<{ ok: boolean; erro?: string }>;
  onMenu: (id: string, clientX: number, clientY: number) => void;
  /** Jogador numa porta trancada com desafio. Devolve o aviso quando não abre nada. */
  onAcessar?: (id: string) => string | null;
  /** Arrasto que começou no ícone: leva o token que está embaixo dele, se houver. */
  onArrastar: (clientX: number, clientY: number, pointerId: number) => void;
}) {
  const s = 1 / zoom;
  const [aviso, setAviso] = useState<{ id: string; texto: string; n: number; daLuz: boolean } | null>(null);
  const temporizador = useRef<number | null>(null);
  useEffect(() => () => { if (temporizador.current) window.clearTimeout(temporizador.current); }, []);

  const arrastou = useRef(false);
  const largarRef = useRef<(() => void) | null>(null);
  useEffect(() => () => largarRef.current?.(), []);
  const apertar = (e: ReactPointerEvent) => {
    const { clientX: x, clientY: y, pointerId } = e;
    largarRef.current?.();
    arrastou.current = false;
    const largar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", largar);
      window.removeEventListener("pointercancel", largar);
      largarRef.current = null;
    };
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId || Math.hypot(ev.clientX - x, ev.clientY - y) < LIMIAR_PX) return;
      arrastou.current = true;
      largar();
      onArrastar(x, y, pointerId);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", largar);
    window.addEventListener("pointercancel", largar);
    largarRef.current = largar;
  };

  const avisar = (id: string, texto: string, daLuz = false) => {
    setAviso((a) => ({ id, texto, daLuz, n: (a?.n ?? 0) + 1 }));
    if (temporizador.current) window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setAviso(null), 1400);
  };

  const clicar = async (e: ReactMouseEvent, ab: AberturaParede) => {
    e.stopPropagation();
    if (arrastou.current) { arrastou.current = false; return; }
    const estado = ab.estado ?? "fechada";
    if (estado === "trancada" && desafios?.has(ab.id)) {
      if (narrador) { onMenu(ab.id, e.clientX, e.clientY); return; }
      const texto = onAcessar?.(ab.id);
      if (texto) avisar(ab.id, texto);
      return;
    }
    if (!narrador && estado === "trancada") { avisar(ab.id, "Trancada"); return; }
    const r = await onUsar(ab.id, estado === "aberta" ? "fechada" : "aberta");
    if (!r.ok) avisar(ab.id, r.erro?.includes("alcance") ? "Fora de alcance" : r.erro?.includes("Trancada") ? "Trancada" : "Não abriu");
  };

  const usarLampada = async (e: ReactMouseEvent, id: string) => {
    e.stopPropagation();
    if (arrastou.current) { arrastou.current = false; return; }
    const texto = await onInterruptor?.(id);
    if (texto) avisar(id, texto, true);
  };

  return (
    <g className="rv-camada-portas" data-testid="vtt-portas">
      {portas.map(({ abertura: ab, centro }) => {
        const estado = ab.estado ?? "fechada";
        const c = hexParaPixel(centro as Hex, tam);
        const Icone = ICONE[estado];
        const avisando = aviso?.id === ab.id, balanca = avisando && !aviso.daLuz, lampada = interruptores?.get(ab.id);
        const desafio = estado === "trancada" ? desafios?.get(ab.id) : undefined;
        const disparou = desafio?.tolerancia === 0;
        const cor = estado === "trancada" ? (disparou ? VERMELHO : AMBAR) : estado === "secreta" ? "#7f95b3" : CIANO;
        return (
          <g key={ab.id} transform={`translate(${c.x} ${c.y}) scale(${s})`}>
            {lampada && (
              <Lampada key={avisando && aviso.daLuz ? `l${aviso.n}` : "l"} ligada={lampada.ligada} cor={lampada.cor} balanca={avisando && aviso.daLuz}
                aoApertar={apertar} aoClicar={(e) => { void usarLampada(e, ab.id); }} />
            )}
            <g key={balanca ? `b${aviso.n}` : "p"} className={`rv-porta${balanca ? " is-balanca" : ""}`}
              role="button" aria-label={desafio ? `${ROTULO[estado]}, Tolerância ${desafio.tolerancia} de ${desafio.toleranciaMax}` : ROTULO[estado]}
              data-testid="vtt-porta" data-estado={estado} data-junto-do-cartao={ab.id} style={{ cursor: "pointer" }}
              onPointerDown={(e) => {
                if (e.button === 0 || (e.button === 2 && narrador)) e.stopPropagation();
                if (e.button === 0) apertar(e);
              }}
              onClick={(e) => { void clicar(e, ab); }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (narrador) onMenu(ab.id, e.clientX, e.clientY);
              }}>
              <circle r={13} fill="#06121c" stroke={desafio ? "transparent" : estado === "trancada" ? AMBAR : "#1a3a4b"}
                strokeWidth={1.5} strokeDasharray={estado === "secreta" ? "3 2" : undefined} className="rv-porta__aro" />
              {desafio && (
                <g fill="none" strokeWidth={2.6} data-testid="vtt-porta-tolerancia">
                  <path d={arcosDeTolerancia(desafio.toleranciaMax, desafio.tolerancia, desafio.toleranciaMax, RAIO_ARCOS)} stroke={disparou ? "#c2475a" : "#3a5a6e"} />
                  <path d={arcosDeTolerancia(desafio.toleranciaMax, 0, desafio.tolerancia, RAIO_ARCOS)} stroke={AMBAR} />
                </g>
              )}
              <Icone x={-7.5} y={-7.5} width={15} height={15} strokeWidth={1.9}
                color={cor} aria-hidden />
            </g>
            {avisando && (
              <foreignObject x={lampada ? 48 : desafio ? 23 : 18} y={-14} width={200} height={28} overflow="visible" pointerEvents="none">
                <div className="rv-mt rv-mt-naTela"><span className="rv-mt-dica is-ambar">{aviso.texto}</span></div>
              </foreignObject>
            )}
          </g>
        );
      })}
    </g>
  );
}
