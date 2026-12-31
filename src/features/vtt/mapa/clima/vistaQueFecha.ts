/** O que alguém enxerga, pintado em branco: abre na hora e fecha devagar atrás de quem andou. */

type P = { x: number; y: number };
type Caixa = { minX: number; minY: number; maxX: number; maxY: number };

export interface VistaNoNevoeiro {
  poligonos: readonly (readonly P[])[];
  /** Borda macia, em unidades do mapa: a névoa fecha aos poucos. */
  borda: number;
  /** Trechos da borda que são parede: ali a vista não some aos poucos. */
  paredes?: readonly (readonly [P, P])[];
}

export const folha = (l = 1, a = 1) => {
  const c = document.createElement("canvas");
  c.width = l; c.height = a;
  return c.getContext("2d")!;
};

/** Traça os contornos num canvas em que 1 unidade do mapa = `e` pixels. */
export function tracar(x: CanvasRenderingContext2D, contornos: readonly (readonly P[])[], o: P, e: number) {
  x.beginPath();
  for (const c of contornos) {
    c.forEach((p, i) => { const u = (p.x - o.x) * e, v = (p.y - o.y) * e; if (i) x.lineTo(u, v); else x.moveTo(u, v); });
    x.closePath();
  }
}

export function criarVistaQueFecha() {
  const agora = folha(), nova = folha();
  let suja = true, fechando = 0;
  return {
    sujar() { suja = true; },
    get mexendo() { return suja || fechando > 0; },
    /** Devolve a folha se ela mudou. `calmo`: sem transição. */
    pintar(dt: number, caixa: Caixa, vista: VistaNoNevoeiro | null, calmo: boolean): HTMLCanvasElement | null {
      const l0 = caixa.maxX - caixa.minX, a0 = caixa.maxY - caixa.minY, e = Math.min(0.27, 1024 / Math.max(l0, a0)), o = { x: caixa.minX, y: caixa.minY };
      const l = Math.ceil(l0 * e), a = Math.ceil(a0 * e), refeita = agora.canvas.width !== l || agora.canvas.height !== a;
      if (refeita) { agora.canvas.width = nova.canvas.width = l; agora.canvas.height = nova.canvas.height = a; }
      if (suja || refeita) {
        if (!refeita && !calmo) fechando = 1.3;
        nova.fillStyle = "#000"; nova.fillRect(0, 0, l, a);
        if (vista) {
          nova.filter = `blur(${(vista.borda * e).toFixed(2)}px)`;
          nova.fillStyle = nova.strokeStyle = "#fff";
          for (const p of vista.poligonos) { tracar(nova, [p], o, e); nova.fill(); }
          if (vista.paredes?.length) {
            nova.lineWidth = vista.borda * 4 * e; nova.lineJoin = "round";
            nova.beginPath();
            for (const [p, q] of vista.paredes) { nova.moveTo((p.x - o.x) * e, (p.y - o.y) * e); nova.lineTo((q.x - o.x) * e, (q.y - o.y) * e); }
            nova.stroke();
          }
          nova.filter = "none";
        }
        suja = false;
      } else if (fechando <= 0) return null;
      fechando = Math.max(0, fechando - dt);
      agora.globalCompositeOperation = "source-over";
      agora.globalAlpha = fechando > 0 ? 1 - Math.exp(-dt * 5.2) : 1;
      agora.fillStyle = "#000"; agora.fillRect(0, 0, l, a);
      agora.globalAlpha = 1;
      agora.globalCompositeOperation = "lighten";
      agora.drawImage(nova.canvas, 0, 0);
      return agora.canvas;
    },
  };
}
