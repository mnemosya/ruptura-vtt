"use client";

/** Como o deslocamento aparece: a linha no mapa, a etiqueta com o custo e o traço do menu. */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PontoAxial } from "../dominio/escalaMapa";
import { formatarMetros } from "../dominio/paredes";
import { Custo } from "./pecas";
import { type CaminhoPlanejado, cortarEm } from "./caminho";
import type { CustoDeMover, FormaDeMover } from "./modelo";

const VERDE = "#22d3aa";
/** O trecho que custa mais: além do andar, além do alcance eficaz. */
export const LARANJA = "#ff9c42";
const TRACO: Record<Exclude<FormaDeMover, "correr">, { cor: string; dash: string }> = {
  andar: { cor: VERDE, dash: "7 5" }, manobrar: { cor: VERDE, dash: "2 6" }, saltar: { cor: VERDE, dash: "7 5" }, esconder: { cor: "#7f95b3", dash: "4 6" },
  magia: { cor: "#5cc8ff", dash: "7 5" },
};
/** O traço tem a mesma espessura na tela em qualquer zoom. */
const NA_TELA = { vectorEffect: "non-scaling-stroke" } as const;
type P = { x: number; y: number };
/** Tira o ziguezague das células: a linha fica curva, com a mesma ponta e o mesmo número de pontos. */
export function suavizar(ps: readonly P[]): P[] {
  let l = [...ps];
  for (let v = 0; v < 4; v++) l = l.map((p, i) => (!i || i === l.length - 1 ? p : { x: (l[i - 1].x + 2 * p.x + l[i + 1].x) / 4, y: (l[i - 1].y + 2 * p.y + l[i + 1].y) / 4 }));
  return l;
}
const d = (ps: readonly P[]) => ps.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join("");

/** O círculo onde o token vai parar: um quarto de metro além do corpo dele. */
export function LugarDeChegada({ x, y, raio, metro, cor }: { x: number; y: number; raio: number; metro: number; cor: string }) {
  return <circle cx={x} cy={y} r={(raio + 0.24) * metro} fill={cor} fillOpacity={0.18} stroke={cor} strokeWidth={2} {...NA_TELA} />;
}
export const corDaChegada = (plano: { ateAndar?: number }, custo: number) => (plano.ateAndar !== undefined && custo > plano.ateAndar ? LARANJA : VERDE);

/** O que a mesa sabe sobre o arrasto em curso: quanto custa e se o saldo dá. */
export interface PlanoDoArrasto extends CustoDeMover { /** Quem se move. */ id: string; falta: boolean }

export function LinhaDoCaminho({ pontos, acumulado, ateAndar = Infinity, forma = "andar" }: {
  pontos: readonly P[]; acumulado: readonly number[]; ateAndar?: number; forma?: FormaDeMover;
}) {
  if (pontos.length < 2) return null;
  const linha = (ps: readonly P[], cor: string, dash: string) => ps.length > 1 && (
    <path d={d(ps)} fill="none" stroke={cor} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} {...NA_TELA} />
  );
  if (forma === "saltar") {
    const a = pontos[0], b = pontos[pontos.length - 1];
    const { cor, dash } = TRACO.saltar;
    return <path d={`M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.45} ${b.x} ${b.y}`} fill="none"
      stroke={cor} strokeWidth={2.8} strokeLinecap="round" strokeDasharray={dash} {...NA_TELA} />;
  }
  if (forma !== "andar" && forma !== "correr") return linha(pontos, TRACO[forma].cor, TRACO[forma].dash) || null;
  if (forma === "correr") return linha(pontos, LARANJA, "15 6") || null;
  const { antes, depois, troca } = cortarEm(pontos, acumulado, ateAndar);
  return (
    <>
      {linha(antes, VERDE, "7 5")}
      {linha(depois, LARANJA, "15 6")}
      {troca && antes.length > 1 && depois.length > 1 && <circle cx={troca.x} cy={troca.y} r={5.5} fill={LARANJA} stroke="#02070b" strokeWidth={2} {...NA_TELA} />}
    </>
  );
}

export function EtiquetaDeMover({ metros, custo, plano, obstaculo }: { metros: number; custo: number; plano: PlanoDoArrasto; obstaculo?: string | null }) {
  const aviso = obstaculo ?? (plano.falta ? "Faltam PA" : plano.aviso);
  return (
    <div className="dica mv" data-testid="combate-etiqueta-mover">
      <span className="l"><b>{formatarMetros(metros)}</b>{plano.nome}<Custo pa={plano.pa} falta={plano.falta} /></span>
      {Math.round(custo) !== Math.round(metros) && <small>Terreno difícil: conta {formatarMetros(custo)}</small>}
      {aviso && <small>{aviso}</small>}
    </div>
  );
}

/**
 * A etiqueta dentro do SVG do mapa. Fica do lado oposto ao caminho:
 * quem desce a vê ao lado do token; quem sobe ou anda de lado, acima.
 * `metro` em unidades do desenho; `pontos` é a linha já desenhada.
 */
export function EtiquetaNoMapa({ pontos, metro, zoom, ...p }: {
  pontos: readonly P[]; metro: number; zoom: number; metros: number; custo: number; plano: PlanoDoArrasto; obstaculo?: string | null;
}) {
  // Um pixel da tela em unidades do desenho: o mapa também se ajusta ao tamanho da janela, então o zoom sozinho não basta.
  const g = useRef<SVGGElement>(null);
  const [pixel, setPixel] = useState(1 / zoom);
  useLayoutEffect(() => {
    const m = (g.current?.parentElement as unknown as SVGGraphicsElement | null)?.getScreenCTM?.();
    if (m?.a) setPixel(1 / m.a);
  }, [zoom, metro]);
  const fim = pontos[pontos.length - 1], de = pontos[Math.max(0, pontos.length - 5)], lado = Math.abs(fim.x - de.x) < 40 * pixel ? 0 : Math.sign(fim.x - de.x);
  const aoLado = de.y < fim.y - metro * 1.6;
  const x = aoLado ? fim.x + metro * 1.05 : fim.x - lado * 36 * pixel, y = aoLado ? fim.y : fim.y - metro * 0.95;
  return (
    <g ref={g} className="rv-rotulo-arrasto" data-testid="vtt-rotulo-arrasto" pointerEvents="none" transform={`translate(${x} ${y}) scale(${pixel})`}>
      <foreignObject width={1} height={1} overflow="visible">
        <div className="cbt cbt-rot" style={{ width: "max-content", transform: `translate(${aoLado ? "0%, -50%" : `${["-100%", "-50%", "0%"][lado + 1]}, -100%`})` }}><EtiquetaDeMover {...p} /></div>
      </foreignObject>
    </g>
  );
}

/** Desenha por cima do palco, em pixels de tela: a prévia do menu do chão e do movimento armado. */
export function CaminhoNoPalco({ caminho, forma, ateAndar, naTela, raio, retrato }: {
  caminho: CaminhoPlanejado; forma: FormaDeMover; ateAndar?: number;
  naTela: (p: PontoAxial) => P | null; /** Raio do corpo do token, em metros. */ raio: number; /** O retrato de quem vai, apagado no lugar de chegada. */ retrato?: React.ReactNode;
}) {
  const pontos = caminho.pontos.map(naTela);
  if (pontos.some((p) => !p)) return null;
  const ps = suavizar(pontos as P[]), fim = ps[ps.length - 1];
  const vizinho = naTela({ q: caminho.pontos[ps.length - 1].q + 1, r: caminho.pontos[ps.length - 1].r });
  const metro = vizinho ? Math.hypot(vizinho.x - fim.x, vizinho.y - fim.y) : 40;
  const custo = caminho.acumulado[caminho.acumulado.length - 1];
  const cor = forma === "correr" ? LARANJA : forma === "andar" ? corDaChegada({ ateAndar }, custo) : TRACO[forma].cor, lado = raio * metro * 2;
  return (
    <>
      <svg className="cbt-caminho" aria-hidden="true">
        <LinhaDoCaminho pontos={ps} acumulado={caminho.acumulado} ateAndar={ateAndar} forma={forma} />
        <LugarDeChegada x={fim.x} y={fim.y} raio={raio} metro={metro} cor={cor} />
      </svg>
      {retrato && <span className="cbt-vulto" style={{ left: fim.x - lado / 2, top: fim.y - lado / 2, width: lado, height: lado }}>{retrato}</span>}
    </>
  );
}

const mapa = () => document.querySelector<SVGSVGElement>("svg.rv-mapa");
/** O mesmo limiar do mapa: abaixo dele, o botão direito foi um clique. */
const ARRASTO_PX = 6;
/** Quanto o trackpad rola para valer um passo da roda. */
const PASSO_DA_RODA = 40;

/** A mão aponta, o clique confirma, Esc ou um clique direito parado larga. Arrastar com o direito e a roda movem o mapa, que está por baixo. */
export function MiraDoMovimento({ onApontar, onConfirmar, onLargar, onSair, onRoda, sobreAlvo, comCartao }: {
  onApontar: (x: number, y: number) => void; onConfirmar: (x: number, y: number) => void; onLargar: () => void;
  /** O ponteiro saiu do mapa. */ onSair?: () => void; /** Há alguém clicável sob o ponteiro. */ sobreAlvo?: boolean;
  /** A roda gira a mira em vez de aproximar o mapa: 1 para a direita, –1 para a esquerda. */ onRoda?: (lado: 1 | -1) => void; /** Há um cartão aberto: Esc é dele. */ comCartao?: boolean;
}) {
  const [quadro] = useState({ id: 0 });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape" && !comCartao) { e.preventDefault(); e.stopPropagation(); onLargar(); } };
    document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("keydown", tecla, true); cancelAnimationFrame(quadro.id); };
  }, [onLargar, quadro, comCartao]);
  const rodaRef = useRef(onRoda);
  rodaRef.current = onRoda;
  const camada = useRef<HTMLDivElement>(null), aperto = useRef<{ x: number; y: number; botao: number; arrastou: boolean } | null>(null);
  // Nativo e não passivo: sem isso a pinça ampliaria a página inteira.
  useEffect(() => {
    const el = camada.current!, gesto = { em: 0, lado: 0, soma: 0 };
    const rolar = (e: WheelEvent) => {
      e.preventDefault();
      // A pinça do trackpad chega com Ctrl e continua aproximando o mapa.
      if (!rodaRef.current || e.ctrlKey) { mapa()?.dispatchEvent(new WheelEvent("wheel", e)); return; }
      const lado = Math.sign(e.deltaY) as 1 | -1 | 0, agora = performance.now();
      if (!lado) return;
      // Um clique da roda é um passo; o trackpad manda dezenas de eventos pequenos, e eles se somam.
      gesto.soma = agora - gesto.em > 120 || lado !== gesto.lado ? PASSO_DA_RODA : gesto.soma + Math.abs(e.deltaY);
      gesto.em = agora; gesto.lado = lado;
      if (gesto.soma >= PASSO_DA_RODA) { gesto.soma = 0; rodaRef.current(lado); }
    };
    el.addEventListener("wheel", rolar, { passive: false });
    return () => el.removeEventListener("wheel", rolar);
  }, []);
  return (
    <div className="cbt-mira" data-testid="combate-mira" data-sobre-alvo={sobreAlvo || undefined} ref={camada}
      onPointerLeave={() => { if (onSair) { cancelAnimationFrame(quadro.id); onSair(); } }}
      onPointerDown={(e) => { aperto.current = { x: e.clientX, y: e.clientY, botao: e.button, arrastou: false }; }}
      onPointerMove={(e) => {
        const a = aperto.current;
        if (a?.botao === 2 && !a.arrastou && e.buttons & 2 && Math.hypot(e.clientX - a.x, e.clientY - a.y) >= ARRASTO_PX) {
          a.arrastou = true;
          mapa()?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, button: 2, buttons: 2, clientX: a.x, clientY: a.y }));
        }
        const { clientX, clientY } = e; cancelAnimationFrame(quadro.id); quadro.id = requestAnimationFrame(() => onApontar(clientX, clientY)); }}
      onPointerUp={(e) => { if (e.button === 0) onConfirmar(e.clientX, e.clientY); else if (e.button === 2 && aperto.current?.botao === 2 && !aperto.current.arrastou) onLargar(); }}
      onContextMenu={(e) => { e.preventDefault(); /* Ctrl+clique ou toque longo: não há arrasto a esperar. */ if (aperto.current?.botao === 0) onLargar(); }} />
  );
}
