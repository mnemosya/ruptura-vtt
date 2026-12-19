"use client";

/**
 * Paredes no jogo (fora do Montar): o traço que impede a passagem tem que
 * estar à vista, senão a luz que vaza por uma porta parece caminho livre.
 * Fica por baixo do escuro — quem não vê a parede não a vê; no explorado
 * ela aparece apagada.
 *
 * Porta e janela abrem vão no traço (a porta tem o ícone por cima; fechada,
 * uma linha fina atravessa o vão). Porta secreta é parede para quem joga:
 * o traço passa reto por ela. Grade é um trilho fino com barras atravessadas.
 */

import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import type { PontoAxial } from "../dominio/escalaMapa";
import { intervaloAbertura, pedacosFechados, type AberturaParede, type ParedeCena } from "../dominio/paredes";

const COR = "#9fc3d1";

export function CamadaParedesJogo({ paredes, aberturas, tam }: {
  paredes: readonly ParedeCena[];
  aberturas: readonly AberturaParede[];
  tam: number;
}) {
  const px = (p: PontoAxial) => hexParaPixel(p as Hex, tam);
  const linhas: { x1: number; y1: number; x2: number; y2: number; tipo: "parede" | "grade" | "janela" | "porta" }[] = [];
  for (const w of paredes) {
    const vaos = aberturas.filter((a) => a.paredeId === w.id && !(a.tipo === "porta" && a.estado === "secreta"));
    for (let i = 1; i < w.pontos.length; i++) {
      const a = px(w.pontos[i - 1]), b = px(w.pontos[i]);
      const em = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const doTrecho = vaos.filter((v) => v.segmento === i - 1);
      const intervalos = doTrecho.map((v) => intervaloAbertura(w, v)).filter((v): v is [number, number] => !!v);
      for (const [t0, t1] of pedacosFechados(intervalos)) {
        const p = em(t0), q = em(t1);
        linhas.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, tipo: w.tipo === "grade" ? "grade" : "parede" });
      }
      for (const v of doTrecho) {
        const iv = intervaloAbertura(w, v);
        if (!iv) continue;
        const fechadaNoVao = v.tipo === "janela" || v.estado === "fechada" || v.estado === "trancada";
        if (!fechadaNoVao) continue;
        const p = em(iv[0]), q = em(iv[1]);
        linhas.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, tipo: v.tipo === "janela" ? "janela" : "porta" });
      }
    }
  }
  if (!linhas.length) return null;
  return (
    <g className="rv-paredes-jogo" pointerEvents="none" data-testid="vtt-paredes-jogo">
      {linhas.map((l, i) => {
        if (l.tipo === "parede") return (
          <g key={i}>
            <line {...l} stroke="#04080c" strokeWidth={6} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <line {...l} stroke={COR} strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        );
        if (l.tipo === "grade") {
          // Barras: um trilho fino e risquinhos atravessados, a cada ~0,35 da célula.
          const dx = l.x2 - l.x1, dy = l.y2 - l.y1, comp = Math.hypot(dx, dy) || 1;
          const ux = dx / comp, uy = dy / comp, nx = -uy * tam * 0.2, ny = ux * tam * 0.2;
          const passo = tam * 0.35, n = Math.max(1, Math.round(comp / passo));
          let d = "";
          for (let k = 0; k <= n; k++) {
            const x = l.x1 + dx * (k / n), y = l.y1 + dy * (k / n);
            d += `M${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}L${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`;
          }
          return (
            <g key={i}>
              <line {...l} stroke={COR} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={d} stroke={COR} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          );
        }
        if (l.tipo === "janela") return (
          <line key={i} {...l} stroke={COR} strokeOpacity={0.55} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        );
        return <line key={i} {...l} stroke={COR} strokeOpacity={0.7} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />;
      })}
    </g>
  );
}
