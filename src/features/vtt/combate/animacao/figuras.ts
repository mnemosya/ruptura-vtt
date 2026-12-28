/**
 * O que se vê na mão ou no ar: lâmina, flecha, haste, martelo, machado,
 * manopla, motosserra e estojo, copiados das pranchetas ATN-CorpoACorpo,
 * ATP-ArmasDeFogo e ATF-Armas. A espada, a rapieira, o taco e a tonfa só
 * aparecem aparando e seguem o mesmo traço. Tudo em raios de token médio.
 */

import type { PecaNaMao } from "./cenas";
import { acaso, sai, sv } from "./motor";
import { AMB, AZU, clarao, dali, faiscas, GEL, linha, type Pt, type Tamanhos, type Tela, T2, virado } from "./pincel";

export const ACO_ESCURO = "#8fa1ae";
const ESCURO = "#0d141b", CABO = "#b9a27c", ACO = ACO_ESCURO, LAMINA = "#e8f4fb", PUNHO = "#1a2630", LARANJA = "#f07a1f";

/** Desenha com a origem em `p`, virado para `gi`, com `o` de opacidade. */
function em(g: Tela, p: Pt, gi: number, o: number, desenhar: () => void) {
  if (o <= 0.01) return;
  g.save(); g.globalAlpha *= o; g.translate(p[0], p[1]); g.rotate(gi); desenhar(); g.restore();
}
function forma(g: Tela, pts: readonly Pt[], cor: string, borda = 0) {
  g.fillStyle = cor; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
  if (borda) { g.strokeStyle = ESCURO; g.lineWidth = borda; g.stroke(); }
}
function bloco(g: Tela, x: number, y: number, l: number, a: number, cor: string) {
  g.fillStyle = cor; g.beginPath(); g.rect(x, y, l, a); g.fill(); g.stroke();
}

/** Faca: lâmina clara e cabo escuro. */
export function lamina(g: Tela, p: Pt, gi: number, { rt }: Tamanhos, o: number) {
  const L = rt * 0.85;
  em(g, p, gi, o, () => {
    g.lineCap = "round"; g.strokeStyle = PUNHO; g.lineWidth = rt * 0.13; linha(g, [-L * 0.6, 0], [-L * 0.1, 0]);
    forma(g, [[-L * 0.1, -rt * 0.1], [L * 0.6, 0], [-L * 0.1, rt * 0.1]], LAMINA);
  });
}
/** A flecha, com a ponta em `p`; cravada, entra até um terço. */
export function flecha(g: Tela, p: Pt, gi: number, { rt }: Tamanhos, o: number, cravada: boolean) {
  const L = rt * 1.05;
  em(g, p, gi, o, () => {
    g.lineCap = "round"; g.strokeStyle = "#d9c7a6"; g.lineWidth = rt * 0.055; linha(g, [-L, 0], [cravada ? -L * 0.3 : 0, 0]);
    if (!cravada) forma(g, [[0, 0], [-rt * 0.2, -rt * 0.075], [-rt * 0.2, rt * 0.075]], "#eef6fb");
    g.strokeStyle = `rgba(${AZU},.95)`; g.lineWidth = rt * 0.05;
    for (const v of [-1, 1]) { g.beginPath(); g.moveTo(-L, 0); g.lineTo(-L - rt * 0.13, v * rt * 0.1); g.moveTo(-L + rt * 0.12, 0); g.lineTo(-L - rt * 0.01, v * rt * 0.1); g.stroke(); }
  });
}
const cabo = (g: Tela, a: Pt, b: Pt, rt: number, cor = CABO) => {
  g.lineCap = "round"; g.strokeStyle = ESCURO; g.lineWidth = rt * 0.17; linha(g, a, b);
  g.strokeStyle = cor; g.lineWidth = rt * 0.09; linha(g, a, b);
};
/** Lança, do punho em `a` até a base da ponta em `b`. */
export function haste(g: Tela, a: Pt, b: Pt, { rt, w }: Tamanhos, o: number, cor = CABO) {
  if (o <= 0.01) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  g.save(); g.globalAlpha *= o;
  cabo(g, a, b, rt, cor);
  forma(g, [dali(b, u, rt * 0.38), dali(b, u, 0, rt * 0.11), dali(b, u, 0, -rt * 0.11)], LAMINA, 1.2 * w);
  g.restore();
}
/** A cabeça da marreta com o cabo. */
export function martelo(g: Tela, p: Pt, gi: number, { rt, w: f }: Tamanhos, o: number, esc = 1) {
  const w = rt * 0.55 * esc, h = rt * esc;
  em(g, p, gi, o, () => {
    g.strokeStyle = ESCURO; g.lineWidth = 1.6 * f;
    bloco(g, -w / 2 - rt * 1.1 * esc, -rt * 0.07 * esc, rt * 1.1 * esc, rt * 0.14 * esc, CABO);
    bloco(g, -w / 2, -h / 2, w, h, ACO);
  });
}
export function machado(g: Tela, p: Pt, gi: number, { rt, w }: Tamanhos, o: number) {
  em(g, p, gi, o, () => {
    cabo(g, [-rt * 0.55, 0], [rt * 0.3, 0], rt);
    g.fillStyle = LAMINA; g.strokeStyle = ESCURO; g.lineWidth = 1.2 * w;
    g.beginPath(); g.moveTo(rt * 0.12, 0); g.lineTo(rt * 0.2, -rt * 0.34); g.quadraticCurveTo(rt * 0.52, -rt * 0.2, rt * 0.46, rt * 0.04); g.lineTo(rt * 0.3, 0); g.closePath(); g.fill(); g.stroke();
  });
}
/** A manopla vista de cima: bloco de aço, nós dos dedos à frente e a faixa laranja no punho; atrás, a haste do pistão. */
export function manopla(g: Tela, p: Pt, gi: number, { rt, w: f }: Tamanhos, o: number, esc = 1, carga = 0, pistao = 0) {
  const w = rt * 0.8 * esc, h = rt * 0.72 * esc;
  em(g, p, gi, o, () => {
    if (carga > 0.01) clarao(g, [0, 0], w * 1.35, [[0, `rgba(${AMB},${0.6 * carga})`], [1, `rgba(${AMB},0)`]]);
    g.strokeStyle = ESCURO; g.lineWidth = 1.8 * f; g.lineJoin = "round";
    if (pistao > 0.01) { bloco(g, -w / 2 - w * 0.62 * pistao, -h * 0.13, w * 0.62 * pistao, h * 0.26, ACO); bloco(g, -w / 2 - w * 0.62 * pistao - w * 0.1, -h * 0.2, w * 0.1, h * 0.4, LARANJA); }
    g.fillStyle = "#c9d5de"; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h * 0.22); g.fill(); g.stroke();
    g.fillStyle = LARANJA; g.fillRect(-w / 2 + w * 0.13, -h / 2 + 1.6 * f, w * 0.15, h - 3.2 * f);
    g.fillStyle = "#eef4f8"; g.lineWidth = 1.2 * f;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w / 2 - h * 0.06, -h / 2 + h * (i + 0.5) / 4, h * 0.11, 0, T2); g.fill(); g.stroke(); }
  });
}
/** As duas manoplas da Sledge: separadas (`sep` 1) ou travadas num bloco só (0). */
export function duasManoplas(g: Tela, p: Pt, gi: number, t: Tamanhos, o: number, esc: number, sep: number) {
  const { rt, w } = t, lat = rt * 0.36 * esc + rt * 0.5 * sep, u = virado(gi);
  for (const q of [-1, 1]) manopla(g, dali(p, u, 0, lat * q), gi, t, o, esc);
  if (sep < 0.05) em(g, p, gi, o, () => { g.strokeStyle = ESCURO; g.lineWidth = 1.4 * w; bloco(g, -rt * 0.1 * esc, -rt * 0.42 * esc, rt * 0.2 * esc, rt * 0.84 * esc, LARANJA); });
}
/** A motosserra, com o punho em `p`; os dentes correm com `s`. */
export function motosserra(g: Tela, p: Pt, gi: number, { rt, w }: Tamanhos, o: number, s: number) {
  const L = rt * 1.35;
  em(g, p, gi, o, () => {
    g.strokeStyle = ESCURO; g.lineWidth = 1.6 * w;
    bloco(g, 0, -rt * 0.16, L, rt * 0.32, ACO);
    bloco(g, -rt * 0.3, -rt * 0.2, rt * 0.34, rt * 0.4, LARANJA);
    g.fillStyle = ESCURO;
    for (let i = 0; i < 7; i++) { const x = ((i / 7 + s * 6) % 1 + 1) % 1 * L; g.fillRect(x, -rt * 0.23, 2.4 * w, rt * 0.07); g.fillRect(L - x, rt * 0.16, 2.4 * w, rt * 0.07); }
  });
}
/** O estojo que a arma cospe para a direita de quem atira. */
export function estojo(g: Tela, A: Pt, u: Pt, raio: number, { rt, w }: Tamanhos, z: number, sem: number) {
  if (z < 0 || z > 0.6) return;
  const x = sai(z / 0.35), [px, py] = dali(A, u, -rt * (0.2 + 0.7 * x * acaso(sem, 4)), raio + rt * (1.5 * x - 0.3));
  em(g, [px, py - rt * 0.5 * Math.sin(Math.PI * Math.min(1, z / 0.35))], z * 30 + sem, 1 - sv((z - 0.35) / 0.25), () => { g.strokeStyle = ESCURO; g.lineWidth = w; bloco(g, -3.5 * w, -1.6 * w, 7 * w, 3.2 * w, "#e2b866"); });
}

// ── O que apara ─────────────────────────────────────────────────────

/** Lâmina longa: `ate` onde vai a ponta, `larg` a meia largura e `guarda` o que protege a mão. */
const espada = (ate: number, larg: number, guarda: number) => (g: Tela, p: Pt, gi: number, { rt }: Tamanhos, o: number) => em(g, p, gi, o, () => {
  g.lineCap = "round"; g.strokeStyle = PUNHO; g.lineWidth = rt * 0.13; linha(g, [-rt * 0.72, 0], [-rt * 0.42, 0]);
  if (guarda) { g.lineWidth = rt * 0.09; linha(g, [-rt * 0.38, -rt * guarda], [-rt * 0.38, rt * guarda]); }
  forma(g, [[-rt * 0.36, -rt * larg], [rt * (ate - 0.3), -rt * larg], [rt * ate, 0], [rt * (ate - 0.3), rt * larg], [-rt * 0.36, rt * larg]], LAMINA);
});
export const PECAS: Record<PecaNaMao, (g: Tela, p: Pt, gi: number, t: Tamanhos, o: number) => void> = {
  faca: lamina, machado, manopla: (g, p, gi, t, o) => manopla(g, p, gi, t, o),
  espada: espada(0.92, 0.085, 0.24),
  facao: espada(0.72, 0.13, 0),
  rapieira: espada(1.05, 0.045, 0.17),
  martelo: (g, p, gi, t, o) => martelo(g, dali(p, virado(gi), t.rt * 0.3), gi, t, o),
  haste: (g, p, gi, t, o) => haste(g, dali(p, virado(gi), -t.rt * 0.9), dali(p, virado(gi), t.rt * 0.6), t, o),
  taco: (g, p, gi, t, o) => em(g, p, gi, o, () => forma(g, ([[-0.75, -0.06], [-0.05, -0.08], [0.55, -0.15], [0.72, -0.11], [0.77, 0], [0.72, 0.11], [0.55, 0.15], [-0.05, 0.08], [-0.75, 0.06]] as const).map(([x, y]): Pt => [x * t.rt, y * t.rt]), CABO, 1.6 * t.w)),
  tonfa: (g, p, gi, t, o) => em(g, p, gi, o, () => { g.strokeStyle = ESCURO; g.lineWidth = 1.6 * t.w; bloco(g, -t.rt * 0.42, 0, t.rt * 0.16, t.rt * 0.42, ACO); bloco(g, -t.rt * 0.7, -t.rt * 0.085, t.rt * 1.4, t.rt * 0.17, ACO); }),
  /** Os dois bastões com a corrente esticada entre eles, que é o que segura o golpe. */
  nunchaku: (g, p, gi, t, o) => em(g, p, gi, o, () => {
    g.lineCap = "round"; g.setLineDash([t.rt * 0.05, t.rt * 0.09]); g.strokeStyle = ACO; g.lineWidth = t.rt * 0.06; linha(g, [-t.rt * 0.22, 0], [t.rt * 0.22, 0]); g.setLineDash([]);
    cabo(g, [-t.rt * 0.8, 0], [-t.rt * 0.26, 0], t.rt); cabo(g, [t.rt * 0.26, 0], [t.rt * 0.8, 0], t.rt);
  }),
};

/**
 * Aparar: a arma de quem se defende entra no caminho do golpe e as duas se
 * cruzam. Sem saber qual é, uma lâmina de luz. `cruza`: contra uma estocada,
 * ela vem de lado.
 */
export function choque(g: Tela, p: Pt, fi: number, t: Tamanhos, z: number, peca: PecaNaMao | null = null, cruza = false) {
  const { rt, b } = t, en = sai((z + 0.04) / 0.04), a = z < 0 ? en : 1 - sv((z - 0.08) / 0.17);
  if (z < -0.04 || a <= 0) return;
  const be = fi + Math.PI + (cruza ? -1.15 : 0.09) + 0.8 * (1 - en), u = virado(be), c = dali(p, u, 0, z > 0 ? rt * 0.05 * Math.exp(-26 * z) * Math.sin(T2 * 15 * z) : 0);
  g.save(); g.lineCap = "round"; g.shadowColor = `rgba(${AZU},.9)`; g.shadowBlur = 12 * a * b;
  if (peca) PECAS[peca](g, c, be, t, a);
  else { g.strokeStyle = `rgba(${AZU},${0.85 * a})`; g.lineWidth = rt * 0.13; linha(g, dali(c, u, -rt * 0.5), dali(c, u, rt * 0.62)); }
  g.restore();
  if (!peca) { g.lineCap = "round"; g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = rt * 0.055; linha(g, dali(c, u, -rt * 0.5), dali(c, u, rt * 0.62)); }
  if (z < 0) return;
  const f = 1 - z / 0.16;
  if (f > 0) clarao(g, p, rt * (0.6 + 0.65 * sai(z / 0.08)), [[0, `rgba(255,255,255,${f})`], [0.35, `rgba(${GEL},${0.7 * f})`], [1, `rgba(${AZU},0)`]]);
  faiscas(g, p, fi - Math.PI / 2, t, z, AZU, [[-2.2, 0.62, 1.6], [-1.25, 1.02, 2.1], [-0.5, 0.72, 1.7], [0.2, 1.25, 2.2], [0.95, 0.78, 1.7], [1.9, 0.58, 1.6]], 0.24);
}
