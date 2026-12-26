"use client";

/**
 * Peças da Trama, iguais para o narrador, para quem está em Sessão e para
 * quem assiste. Marcação e classes copiadas das pranchetas aprovadas; o
 * CSS está em `tema/trama.css`.
 */

import {
  useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode,
} from "react";
import {
  AudioWaveform, Bot, Bug, Building2, Cctv, Check, ChevronDown, ChevronsRight, CircleDotDashed, CircuitBoard, Crosshair, Crown, Database, DoorClosed, DoorClosedLocked,
  DoorOpen, Download, Drone, Eraser, Eye, EyeOff, FileX, Fingerprint, House, IdCard, KeyRound, Layers2, Lightbulb, LightbulbOff, Lock, LockKeyhole, LockOpen, LogIn, Logs,
  Minus, Network, Plug, Plus, Power, Radar, RotateCw, Route, ScanEye, Settings, ShieldAlert, Shuffle, Target, TriangleAlert, Undo2, Unplug, UserCog, X, Zap, type LucideIcon,
} from "lucide-react";
import { corDoEstilo } from "@/lib/vtt/estiloToken";
import type { MargemClassificacao } from "@/lib/dice/types";
import { ACOES_TRAMA, type AcaoTramaId, type ClasseTramaV12 } from "@/lib/rulesetV12/trama";
import type { LigacaoMapa, ModeloTrama, TipoElemento } from "../../dominio/trama";
import type { AcaoPedida, CustoTrama, EfeitoTrama } from "../../dominio/tramaSessao";
import type { TokenApresentacao } from "../../dominio/tokenApresentacao";
import { limitarPosicaoJanela } from "../../ferramentas/janelasPreferencias";
import { RetratoMoldurado } from "../../mapa/RetratoMoldurado";
import { areaUtilDoMapa } from "../AcoesAreaFlutuantes";

export const LARANJA = "#f07a1f", VERMELHO = "#ff5f74";

// ── ícones ──────────────────────────────────────────────────────────
export const ICONE_DO_TIPO: Record<TipoElemento, LucideIcon> = {
  ent: LogIn, blo: Lock, ace: IdCard, dad: Database, reg: Logs, sis: CircuitBoard, uni: Bot, sen: ShieldAlert, adm: UserCog, tra: Layers2,
};
export const ICONE_DA_CLASSE: Record<ClasseTramaV12 | ModeloTrama, LucideIcon> = { civil: House, corporativa: Building2, imperial: Crown, controle: Drone };
export const ICONE_DA_ACAO: Record<AcaoPedida, LucideIcon> = {
  conectar: Plug, mergulho: Plug, credencial: KeyRound, avancar: ChevronsRight, sondar: Radar, examinar: ScanEye, monitorar: Eye, forcar_rota: Route, criar_ruido: AudioWaveform,
  desligar: Power, desplugar: Unplug, despistar: Shuffle, ofuscar: EyeOff, expor_nucleo: Target, pulso_sinaptico: Zap, controlar_sistema: Settings, controlar_unidade: Settings,
  quebrar_bloqueio: LockOpen, senha: KeyRound, travar_acesso: LockKeyhole, extrair_dados: Download, corromper_dados: FileX, instalar_virus: Bug, forjar_credencial: IdCard,
  modificar_assinatura: Fingerprint, apagar_rastros: Eraser, ordem: Settings, desfazer: Undo2,
};
/** O que um Nó opera no mapa. `aberta` é o estado da porta ou da luz. */
export function iconeDaLigacao(l: LigacaoMapa, estado?: { porta?: string; acesa?: boolean }): LucideIcon {
  if (l.k === "porta") return estado?.porta === "aberta" ? DoorOpen : estado?.porta === "trancada" ? DoorClosedLocked : DoorClosed;
  if (l.k === "camera") return Cctv;
  if (l.k === "token") return Bot;
  return estado?.acesa === false ? LightbulbOff : Lightbulb;
}
export { RotateCw as IconeGirar, Crosshair as IconeAlvo };

// ── básicos ─────────────────────────────────────────────────────────
/** Todo botão da Trama: `rv-mt-tm` é o que o chassi da mesa deixa sem chanfro. */
export function Botao({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  const acao = (p as { "data-acao"?: string })["data-acao"];
  return <button type="button" data-rola={acao && acao in ACOES_TRAMA && ACOES_TRAMA[acao as AcaoTramaId].pericia ? "" : undefined} {...p} className={`rv-mt-tm u ${className}`} />;
}
export const Hexagono = () => <svg className="hxs" viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" /></svg>;
/** Em Sessão na Trama: o selo do token no mapa, no canto oposto ao das marcas de visibilidade. */
export function SeloDaRede({ raio }: { raio: number }) {
  const em = (raio + 1) * Math.SQRT1_2;
  return (
    <g className="tm-selo" transform={`translate(${em.toFixed(1)} ${(-em).toFixed(1)})`} pointerEvents="none" data-testid="trama-selo">
      <title>Em Sessão</title>
      <polygon points="0,-9.6 8.3,-4.8 8.3,4.8 0,9.6 -8.3,4.8 -8.3,-4.8" />
      <Network x={-5} y={-5} size={10} strokeWidth={2.4} aria-hidden />
    </g>
  );
}
/** O mesmo selo, no retrato da trilha de turnos. */
export const SeloDaRedeNoRetrato = () => <span className="tm-selo" role="img" aria-label="Em Sessão"><Hexagono /><Network size={11} strokeWidth={2.4} aria-hidden /></span>;
export function IconeHex({ icone: Icone, tamanho = 18, traco = 1.8, className = "", style }: { icone: LucideIcon; tamanho?: number; traco?: number; className?: string; style?: CSSProperties }) {
  return <span className={`hx ${className}`} style={style}><Hexagono /><Icone size={tamanho} strokeWidth={traco} aria-hidden /></span>;
}
export function Mini({ rotulo, icone: Icone, tamanho = 15, className = "", ...p }: { rotulo: string; icone: LucideIcon; tamanho?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <Botao className={`jf-mini ${className}`} aria-label={rotulo} {...p}><Icone size={tamanho} strokeWidth={2} aria-hidden /></Botao>;
}
export function Passo({ rotulo, menos, mais, children, min, max }: { rotulo: string; menos: () => void; mais: () => void; children?: ReactNode; min?: boolean; max?: boolean }) {
  return <>
    <Botao onClick={menos} disabled={min} aria-label={`Diminuir ${rotulo}`}><Minus size={14} strokeWidth={2.4} aria-hidden /></Botao>
    {children}
    <Botao onClick={mais} disabled={max} aria-label={`Aumentar ${rotulo}`}><Plus size={14} strokeWidth={2.4} aria-hidden /></Botao>
  </>;
}
/** Os losangos são PA; ao lado, a RAM. */
export function Custo({ custo, falta }: { custo: CustoTrama; falta?: boolean }) {
  return (
    <span className={`ct${falta ? " fal" : ""}`}>
      {Array.from({ length: custo.pa }, (_, i) => <i key={i} />)}<em>{custo.pa ? "PA" : "Livre"}</em>
      {custo.ram > 0 && <span className="r">{custo.ram} <em>RAM</em></span>}
    </span>
  );
}
export function Segmentos({ total, cheios, className = "" }: { total: number; cheios: number; className?: string }) {
  return <span className={`tolr ${className}`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < cheios ? "c" : ""} />)}</span>;
}
export function Deteccao({ det, limite, alerta, curta, passo }: { det: number; limite: number; alerta: boolean; curta?: boolean; passo?: (d: number) => void }) {
  const nome = alerta ? "Alerta" : "Detecção", z = alerta ? " z" : "", segs = <Segmentos total={limite} cheios={det} className={z} />;
  if (passo) return (
    <span className={`det${z}`} style={{ gap: 6, padding: "0 4px 0 12px" }}>
      {nome}
      <span className="stp" style={{ marginLeft: 4 }}><Botao onClick={() => passo(-1)} disabled={det <= 0} aria-label="Diminuir a Detecção"><Minus size={14} strokeWidth={2.4} aria-hidden /></Botao></span>
      {segs}
      <span className="stp"><Botao onClick={() => passo(1)} disabled={det >= limite} aria-label="Aumentar a Detecção"><Plus size={14} strokeWidth={2.4} aria-hidden /></Botao></span>
    </span>
  );
  return <span className={`det${z}`} role="img" aria-label={`${nome} ${det} de ${limite}`}>{!curta && nome}{segs}</span>;
}
export function Automatico({ ligado, onMudar }: { ligado: boolean; onMudar: () => void }) {
  return <Botao className="swv" aria-pressed={ligado} title="As ações acontecem sem esperar você" onClick={onMudar}><i />Automático</Botao>;
}

// ── quem está na Trama ──────────────────────────────────────────────
export interface Rosto { sigla: string; nome: string; token?: TokenApresentacao | null; cor?: string; defesa?: boolean }
/** O mesmo token do mapa: moldura, retrato ou silhueta com a sigla. */
export function TokenDaRede({ rosto: r }: { rosto: Rosto }) {
  const clip = useId(), t = r.token, k = r.cor ?? LARANJA;
  return (
    <svg viewBox="-30 -30 60 60" aria-hidden="true">
      <ellipse cx="0" cy="14.1" rx="15.3" ry="5.1" fill="#04070b" opacity=".6" />
      {t?.estilo ? <RetratoMoldurado token={t} raio={19.6} cor={corDoEstilo(t.estilo.cor)} /> : <>
        <circle className="kr" r="19.6" fill="#0d141b" strokeWidth="2" style={{ stroke: k }} />
        {t?.retrato ? <>
          <clipPath id={clip}><circle r="18.6" /></clipPath>
          <image href={t.retrato} x="-18.6" y="-18.6" width="37.2" height="37.2" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clip})`} />
        </> : <>
          {r.defesa && <circle r="16.1" fill="none" stroke={k} strokeWidth="1.4" strokeDasharray="2 3" />}
          <circle r="18.6" fill={k} opacity=".12" /><circle cy="-3.5" r="6.7" fill={k} opacity=".55" />
          <path d="M-11.4 14.4A11.4 9 0 0 1 11.4 14.4A18.6 18.6 0 0 1 -11.4 14.4Z" fill={k} opacity=".42" />
          <text y="4" textAnchor="middle" fontSize="12.2" fontWeight="700" style={{ fontFamily: "var(--font-oxanium), Oxanium, sans-serif" }} fill="#fff">{r.sigla}</text>
        </>}
      </>}
    </svg>
  );
}

// ── resultado de um teste ───────────────────────────────────────────
const FAIXAS: Record<MargemClassificacao, { nome: string; cor: string; icone: LucideIcon }> = {
  sucesso_critico: { nome: "Sucesso Crítico", cor: "#00d4ff", icone: Check },
  sucesso_padrao: { nome: "Sucesso Padrão", cor: "#00d4ff", icone: Check },
  sucesso_limitado: { nome: "Sucesso Limitado", cor: "#ff8a1f", icone: CircleDotDashed },
  falha_limitada: { nome: "Falha Limitada", cor: "#ff8a1f", icone: TriangleAlert },
  falha_padrao: { nome: "Falha Padrão", cor: "#ff6b7d", icone: X },
  falha_critica: { nome: "Falha Crítica", cor: "#ff6b7d", icone: X },
};
const NEUTRA = { nome: "", cor: "#6f83a3", icone: Check };
export const faixaDe = (f: MargemClassificacao | null | undefined) => (f ? FAIXAS[f] : NEUTRA);
export const coresDaFaixa = (cor: string, neutra?: boolean) =>
  ({ "--ac": cor, "--bd": neutra ? "#1a3a4b" : `${cor}55`, "--fd": neutra ? "transparent" : `${cor}17` }) as CSSProperties;
export const Efeitos = ({ lista }: { lista: readonly EfeitoTrama[] }) => <>{lista.map((e, i) => <span key={i} className={e.c ?? ""}>{e.t}</span>)}</>;

// ── janela solta no palco ───────────────────────────────────────────
/**
 * Arrasta pelo cabeçalho (`props.cabeca`) e nunca sai da área do mapa.
 * Recolher encolhe para a direita: o botão continua embaixo do mouse.
 */
/**
 * Com o painel recolhido sobram só os ícones no alto: a janela pode usar o espaço embaixo deles.
 * `sobreABarra`: a janela nasce fora da barra de ferramentas, mas quem arrasta pode pôr por cima dela.
 */
export function areaLivre(sobreABarra = false) {
  const a = areaUtilDoMapa(), palco = document.querySelector(".rv-palco")?.getBoundingClientRect(), painel = document.querySelector(".rv-painel")?.getBoundingClientRect();
  if (palco && painel && painel.height < palco.height / 2) a.direita = palco.right;
  if (palco && sobreABarra) { a.esquerda = palco.left; a.base = palco.bottom; }
  return a;
}
/** A janela nasce ao lado da fila do narrador e abaixo dos ícones do painel. */
function encosto(a: ReturnType<typeof areaUtilDoMapa>) {
  const pn = document.querySelector(".cbt .tr.pn")?.getBoundingClientRect();
  return pn && pn.width > 0 && pn.right > a.direita - 40 ? pn.left - 16 : a.direita - 18;
}
/** Medidas do miolo de uma janela que muda de tamanho, em pontos da tela. */
export interface TamanhoDaJanela { w: number; h: number }
type Lado = "direita" | "esquerda";
const par = (v: number, min: number, max: number) => 2 * Math.round(Math.max(min, Math.min(v, Math.max(min, max))) / 2);
export function JanelaTrama({ rotulo, largura, canto = "direita", topo = 92, cabeca, children, className = "", testId, redimensiona }: {
  rotulo: string; largura: number; canto?: "direita" | "baixo"; topo?: number; cabeca: (p: {
    className: string; onPointerDown: (e: ReactPointerEvent) => void; onPointerMove: (e: ReactPointerEvent) => void; onPointerUp: () => void; onPointerCancel: () => void;
  }) => ReactNode;
  children?: ReactNode; className?: string; testId?: string;
  /** Alças nos dois cantos de baixo, como no console. `altura` é a do miolo que cresce. */
  redimensiona?: { altura: number; minimo: TamanhoDaJanela; onMudar: (t: TamanhoDaJanela) => void };
}) {
  const ref = useRef<HTMLDivElement>(null);
  /** Canto direito e topo, em pontos da tela. */
  const [pos, setPos] = useState<{ dir: number; y: number } | null>(null);
  const manual = useRef(false), arrasto = useRef<{ dx: number; dy: number } | null>(null);
  const limitar = useCallback((dir: number, y: number) => {
    const a = areaLivre(manual.current), el = ref.current, h = el?.offsetHeight ?? 320;
    return {
      dir: Math.min(a.direita - 8, Math.max(dir, Math.min(a.direita - 8, a.esquerda + 8 + largura))),
      y: Math.max(a.topo + 8, Math.min(y, a.base - 8 - h)),
    };
  }, [largura]);
  const assentar = useCallback(() => {
    if (arrasto.current || !ref.current) return;
    const a = areaLivre(), h = ref.current.offsetHeight;
    setPos((p) => {
      const l = manual.current && p ? limitar(p.dir, p.y) : limitar(encosto(a), canto === "baixo" ? a.base - 18 - h : a.topo + topo);
      return p && p.dir === l.dir && p.y === l.y ? p : l;
    });
  }, [canto, limitar, topo]);
  useLayoutEffect(() => { assentar(); }, [assentar]);
  useEffect(() => {
    window.addEventListener("resize", assentar);
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(assentar);
    if (ref.current) obs?.observe(ref.current);
    const painel = document.querySelector(".rv-painel");
    if (painel) obs?.observe(painel);
    return () => { window.removeEventListener("resize", assentar); obs?.disconnect(); };
  }, [assentar]);
  const soltar = () => { arrasto.current = null; };
  // ── tamanho: o topo e o lado oposto à alça ficam parados ──
  const puxada = useRef<{ px: number; py: number; dir: number; y: number; w: number; h: number; resto: number } | null>(null);
  const medidas = () => (pos && redimensiona && ref.current ? { dir: pos.dir, y: pos.y, w: largura, h: redimensiona.altura, resto: ref.current.offsetHeight - redimensiona.altura } : null);
  const esticar = (lado: Lado, de: NonNullable<ReturnType<typeof medidas>>, dx: number, dy: number) => {
    if (!redimensiona) return;
    const a = areaLivre(true), { minimo } = redimensiona, esq = de.dir - de.w;
    const w = par(lado === "direita" ? de.w + dx : de.w - dx, minimo.w, lado === "direita" ? a.direita - 8 - esq : de.dir - a.esquerda - 8);
    manual.current = true;
    if (lado === "direita") setPos({ dir: esq + w, y: de.y });
    redimensiona.onMudar({ w, h: par(de.h + dy, minimo.h, a.base - 8 - de.y - de.resto) });
  };
  const alca = (lado: Lado) => (
    <div className={`rdm ${lado}`} role="separator" tabIndex={0} aria-label={lado === "direita" ? "Redimensionar a janela" : "Redimensionar a janela pelo canto esquerdo"} data-testid={testId && `${testId}-alca-${lado}`}
      onPointerDown={(e) => {
        const m = medidas();
        if (e.button !== 0 || !m) return;
        e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
        puxada.current = { ...m, px: e.clientX, py: e.clientY };
      }}
      onPointerMove={(e) => { const m = puxada.current; if (m) esticar(lado, m, e.clientX - m.px, e.clientY - m.py); }}
      onPointerUp={() => { puxada.current = null; }} onPointerCancel={() => { puxada.current = null; }}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key], m = medidas();
        if (!d || !m) return;
        e.preventDefault(); e.stopPropagation(); esticar(lado, m, d[0], d[1]);
      }} />
  );
  return (
    <div ref={ref} className={`jan ${className}`} role="dialog" aria-label={rotulo} data-testid={testId} onContextMenu={(e) => e.preventDefault()}
      style={{ left: (pos?.dir ?? 0) - largura, top: pos?.y ?? 0, width: largura, visibility: pos ? undefined : "hidden" }}>
      <div className="jb"><div className="ji">
        {cabeca({
          className: "jcab mv",
          onPointerDown: (e) => {
            if (e.button !== 0 || !pos || (e.target as HTMLElement).closest("button,input")) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            arrasto.current = { dx: e.clientX - pos.dir, dy: e.clientY - pos.y };
          },
          onPointerMove: (e) => {
            if (!arrasto.current) return;
            manual.current = true;
            setPos(limitar(e.clientX - arrasto.current.dx, e.clientY - arrasto.current.dy));
          },
          onPointerUp: soltar, onPointerCancel: soltar,
        })}
        {children}
      </div></div>
      {redimensiona && <>{alca("esquerda")}{alca("direita")}</>}
    </div>
  );
}
/** A área livre do mapa, refeita quando a tela ou o painel mudam de tamanho. */
export function useAreaLivre(sobreABarra = false) {
  const [area, setArea] = useState(() => (typeof window === "undefined" ? { esquerda: 0, topo: 0, direita: 1440, base: 900 } : areaLivre(sobreABarra)));
  useLayoutEffect(() => {
    const medir = () => setArea((a) => { const n = areaLivre(sobreABarra); return a.esquerda === n.esquerda && a.topo === n.topo && a.direita === n.direita && a.base === n.base ? a : n; });
    medir();
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    for (const q of [".rv-palco", ".rv-painel"]) { const el = document.querySelector(q); if (el) obs?.observe(el); }
    window.addEventListener("resize", medir);
    return () => { window.removeEventListener("resize", medir); obs?.disconnect(); };
  }, [sobreABarra]);
  return area;
}
export const Chevron = ({ recolhida }: { recolhida: boolean }) => <span className={`chv${recolhida ? " r" : ""}`}><ChevronDown size={17} strokeWidth={2} aria-hidden /></span>;

/** Cartão preso a um ponto da tela, com a ponta virada para ele. `fuga` manda abrir para o lado oposto. */
export function Cartao({ ponto, folga, largura = 336, className = "", rotulo, fuga, children, testId }: {
  ponto: { x: number; y: number }; folga: number; largura?: number; className?: string; rotulo: string; fuga?: "direita" | "esquerda"; children: ReactNode; testId?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setAltura(el.offsetHeight);
    medir();
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    obs?.observe(el);
    return () => obs?.disconnect();
  }, []);
  const a = typeof window === "undefined" ? { esquerda: 0, topo: 0, direita: 1440, base: 900 } : areaLivre();
  const cabeD = ponto.x + folga + largura <= a.direita - 8, cabeE = ponto.x - folga - largura >= a.esquerda + 8;
  const direita = fuga === "esquerda" ? cabeD || !cabeE : fuga === "direita" ? !cabeE && cabeD : cabeD || !cabeE;
  const left = Math.max(a.esquerda + 8, Math.min(direita ? ponto.x + folga : ponto.x - folga - largura, a.direita - 8 - largura));
  const top = Math.max(a.topo + 8, Math.min(ponto.y - 60, a.base - 8 - altura)), seta = Math.max(12, Math.min(altura - 28, ponto.y - top - 8));
  return (
    <div ref={ref} className={`ctz ${direita ? "d" : "e"} ${className}`} role="dialog" aria-label={rotulo} data-testid={testId}
      onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}
      style={{ left, top, width: largura, visibility: altura ? undefined : "hidden" }}>
      <span className="st" style={{ top: seta }} /><span className="st i" style={{ top: seta }} />
      {children}
    </div>
  );
}
