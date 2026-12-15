"use client";

/**
 * SELETOR DE COR — anel de matiz + disco de saturação e brilho (prancheta
 * "Seletor de cor · A4 — Anel + disco", referência: modo Disco do Procreate).
 *
 * Substitui o `<input type="color">`: o painel do sistema não fecha com um
 * segundo clique, não abre em HEX e não tem a cara do VTT.
 *
 * O disco é o quadrado saturação × brilho (esquerda→direita, baixo→cima)
 * levado ao círculo pelo mapeamento elíptico (Fong): toda cor tem um ponto
 * e o ponto volta à mesma cor. Desenhado num canvas a cada matiz.
 *
 * Abre preso a uma âncora (a amostra que o chamou), acima dela; sem espaço,
 * abaixo. Fecha com Esc (pela pilha de camadas), clique fora ou um segundo
 * clique na âncora — este último fica com quem abriu.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Pipette } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import "@/styles/seletor-cor.css";

type Hsv = { h: number; s: number; v: number };

const HEX = /^#?([0-9a-f]{6})$/i;
const LARG = 260;
const DISCO = 168;
const CAIXA = 228;
const RAIO_ANEL = CAIXA / 2;
const GROSSURA_ANEL = 14;

function hexParaHsv(hex: string): Hsv {
  const m = HEX.exec(hex.trim());
  const n = m ? Number.parseInt(m[1], 16) : 0x6b7f8c;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}

function hsvParaRgb({ h, s, v }: Hsv): [number, number, number] {
  const f = (k: number) => {
    const x = (k + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(x, 4 - x, 1));
  };
  return [f(5), f(3), f(1)];
}

function hsvParaHex(c: Hsv): string {
  return "#" + hsvParaRgb(c).map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}

/** Ponto do disco (−1..1, y para cima) → saturação e brilho (0..1). */
function discoParaSv(x: number, y: number): { s: number; v: number } {
  const r = Math.hypot(x, y);
  if (r > 1) { x /= r; y /= r; }
  const k = 2 * Math.SQRT2;
  const a = 2 + x * x - y * y, b = 2 - x * x + y * y;
  const u = 0.5 * Math.sqrt(Math.max(0, a + k * x)) - 0.5 * Math.sqrt(Math.max(0, a - k * x));
  const w = 0.5 * Math.sqrt(Math.max(0, b + k * y)) - 0.5 * Math.sqrt(Math.max(0, b - k * y));
  const lim = (n: number) => Math.max(0, Math.min(1, n));
  return { s: lim((u + 1) / 2), v: lim((w + 1) / 2) };
}

/** Inverso de `discoParaSv`: onde a mira fica no disco. */
function svParaDisco(s: number, v: number): { x: number; y: number } {
  const u = 2 * s - 1, w = 2 * v - 1;
  return { x: u * Math.sqrt(1 - (w * w) / 2), y: w * Math.sqrt(1 - (u * u) / 2) };
}

export function SeletorCor({ valor, onMudar, ancora, raiz, fechar }: {
  valor: string;
  onMudar: (hex: string) => void;
  /** A amostra que abriu o seletor: o painel se prende a ela. */
  ancora: HTMLElement | null;
  /** Onde o painel entra (por portal). A janela que o chamou, para o clique dentro dele não contar como fora dela. */
  raiz: HTMLElement | null;
  fechar: () => void;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexParaHsv(valor));
  const [anterior] = useState(() => valor.toLowerCase());
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; seta: number; baixo: boolean } | null>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const arrasto = useRef<"anel" | "disco" | null>(null);
  const hex = hsvParaHex(hsv);
  const conta = typeof window !== "undefined" && "EyeDropper" in window;

  useCamada({ aberta: true, fechar, raiz: painelRef });

  // A cor de fora mudou (outra amostra, desfazer): o seletor acompanha,
  // sem perder o matiz quando a nova não tem saturação.
  useEffect(() => {
    if (valor.toLowerCase() === hsvParaHex(hsv)) return;
    const n = hexParaHsv(valor);
    setHsv((a) => (n.s === 0 || n.v === 0 ? { ...n, h: a.h } : n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  const mudar = useCallback((n: Hsv) => {
    setHsv(n);
    onMudar(hsvParaHex(n));
  }, [onMudar]);

  // Disco: redesenha a cada matiz.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const n = Math.round(DISCO * dpr);
    cv.width = n; cv.height = n;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(n, n);
    for (let py = 0; py < n; py++) {
      const y = 1 - (2 * (py + 0.5)) / n;
      for (let px = 0; px < n; px++) {
        const x = (2 * (px + 0.5)) / n - 1;
        const { s, v } = discoParaSv(x, y);
        const [r, g, b] = hsvParaRgb({ h: hsv.h, s, v });
        const i = (py * n + px) * 4;
        img.data[i] = r * 255; img.data[i + 1] = g * 255; img.data[i + 2] = b * 255; img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [hsv.h]);

  // Posição: acima da âncora, centrado nela; sem espaço, abaixo.
  useLayoutEffect(() => {
    const medir = () => {
      const a = ancora?.getBoundingClientRect();
      const p = painelRef.current;
      if (!a || !p) return;
      const alt = p.offsetHeight, folga = 12, borda = 8;
      const cx = a.left + a.width / 2;
      const left = Math.max(borda, Math.min(window.innerWidth - LARG - borda, cx - LARG / 2));
      const cabeAcima = a.top - folga - alt >= borda;
      const top = cabeAcima ? a.top - folga - alt : a.bottom + folga;
      setPos({ left, top, seta: cx - left, baixo: !cabeAcima });
    };
    medir();
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => { window.removeEventListener("resize", medir); window.removeEventListener("scroll", medir, true); };
  }, [ancora]);

  // Clique fora fecha. A âncora fica de fora: o segundo clique nela é de quem abriu.
  useEffect(() => {
    const aoApertar = (e: globalThis.PointerEvent) => {
      const alvo = e.target as Node;
      if (painelRef.current?.contains(alvo) || ancora?.contains(alvo)) return;
      fechar();
    };
    document.addEventListener("pointerdown", aoApertar, true);
    return () => document.removeEventListener("pointerdown", aoApertar, true);
  }, [ancora, fechar]);

  const aplicarPonto = (e: PointerEvent<HTMLDivElement>, modo: "anel" | "disco") => {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (modo === "anel") {
      const ang = (Math.atan2(dx, -dy) * 180) / Math.PI;
      mudar({ ...hsv, h: (ang + 360) % 360 });
    } else {
      const { s, v } = discoParaSv(dx / (DISCO / 2), -dy / (DISCO / 2));
      mudar({ ...hsv, s, v });
    }
  };

  const aoApertar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    const modo = d <= DISCO / 2 + 4 ? "disco" : d >= RAIO_ANEL - GROSSURA_ANEL - 8 ? "anel" : null;
    if (!modo) return;
    e.preventDefault();
    arrasto.current = modo;
    e.currentTarget.setPointerCapture(e.pointerId);
    (modo === "anel" ? e.currentTarget.querySelector<HTMLElement>(".sc-cur") : e.currentTarget.querySelector<HTMLElement>(".sc-mira"))?.focus({ preventScroll: true });
    aplicarPonto(e, modo);
  };

  const teclaAnel = (e: KeyboardEvent) => {
    const p = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, number>)[e.key];
    if (!p) return;
    e.preventDefault();
    mudar({ ...hsv, h: (hsv.h + p * (e.shiftKey ? 10 : 1) + 360) % 360 });
  };
  const teclaDisco = (e: KeyboardEvent) => {
    const passo = e.shiftKey ? 0.1 : 0.01;
    const lim = (n: number) => Math.max(0, Math.min(1, n));
    if (e.key === "ArrowRight") mudar({ ...hsv, s: lim(hsv.s + passo) });
    else if (e.key === "ArrowLeft") mudar({ ...hsv, s: lim(hsv.s - passo) });
    else if (e.key === "ArrowUp") mudar({ ...hsv, v: lim(hsv.v + passo) });
    else if (e.key === "ArrowDown") mudar({ ...hsv, v: lim(hsv.v - passo) });
    else return;
    e.preventDefault();
  };

  const contaGotas = async () => {
    try {
      const Ed = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
      const { sRGBHex } = await new Ed().open();
      if (HEX.test(sRGBHex)) mudar(hexParaHsv(sRGBHex));
    } catch { /* cancelado */ }
  };

  const gravarRascunho = (t: string) => {
    const m = HEX.exec(t.trim());
    setRascunho(null);
    if (m) mudar(hexParaHsv(`#${m[1]}`));
  };

  const ang = (hsv.h * Math.PI) / 180, rc = RAIO_ANEL - GROSSURA_ANEL / 2;
  const mira = svParaDisco(hsv.s, hsv.v);

  if (!raiz) return null;
  return createPortal(
    <div ref={painelRef} className="sc-pop" role="dialog" aria-label="Cor personalizada"
      style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden", left: 0, top: 0 }}>
      <span className="sc-seta" data-baixo={pos?.baixo ? "" : undefined} style={{ left: (pos?.seta ?? LARG / 2) - 6 }} />
      <div className="sc-disco" onPointerDown={aoApertar}
        onPointerMove={(e) => { if (arrasto.current) aplicarPonto(e, arrasto.current); }}
        onPointerUp={() => { arrasto.current = null; }} onPointerCancel={() => { arrasto.current = null; }}>
        <span className="sc-anel" />
        <canvas ref={canvasRef} className="sc-miolo" aria-hidden="true" />
        <span className="sc-mira" role="slider" tabIndex={0} aria-label="Saturação e brilho" aria-valuetext={`Saturação ${Math.round(hsv.s * 100)}%, brilho ${Math.round(hsv.v * 100)}%`}
          aria-valuenow={Math.round(hsv.s * 100)} aria-valuemin={0} aria-valuemax={100} onKeyDown={teclaDisco}
          style={{ left: RAIO_ANEL + (mira.x * DISCO) / 2, top: RAIO_ANEL - (mira.y * DISCO) / 2 }} />
        <span className="sc-cur" role="slider" tabIndex={0} aria-label="Matiz" aria-valuenow={Math.round(hsv.h)} aria-valuemin={0} aria-valuemax={359} onKeyDown={teclaAnel}
          style={{ left: RAIO_ANEL + rc * Math.sin(ang), top: RAIO_ANEL - rc * Math.cos(ang), background: `hsl(${Math.round(hsv.h)} 78% 56%)` }} />
      </div>
      <div className="sc-lin">
        {conta && (
          <button type="button" className="sc-bq" aria-label="Conta-gotas" title="Conta-gotas" onClick={contaGotas}><Pipette size={14} strokeWidth={2} /></button>
        )}
        <span className="sc-dupla">
          <i style={{ background: hex }} title="Atual" />
          <button type="button" style={{ background: anterior }} title="Voltar à anterior" aria-label="Voltar à cor anterior" onClick={() => mudar(hexParaHsv(anterior))} />
        </span>
        <label className="sc-f">
          <span>#</span>
          <input value={rascunho ?? hex.slice(1).toUpperCase()} maxLength={7} spellCheck={false} aria-label="Cor em hexadecimal"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => { const t = e.target.value.replace(/[^0-9a-f#]/gi, ""); setRascunho(t); if (HEX.test(t)) mudar(hexParaHsv(t.startsWith("#") ? t : `#${t}`)); }}
            onBlur={(e) => gravarRascunho(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); gravarRascunho(e.currentTarget.value); } }} />
        </label>
      </div>
    </div>,
    raiz,
  );
}
