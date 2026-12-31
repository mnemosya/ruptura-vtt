/**
 * O que todas as magias usam: as contas do preâmbulo das pranchetas MG1 a
 * MG10, copiadas, e o quadro em que cada uma pinta. Medidas em metros e tempo
 * em segundos da magia, como lá. Uma magia não guarda estado: o desenho sai do
 * instante, de quando ela acabou e de quando perdeu Durabilidade.
 */

export type Pt = readonly [number, number];
export type G = CanvasRenderingContext2D;
/** Uma parede, em metros. */
export type Reta = readonly [number, number, number, number];
export interface Pessoa { id: string; em: Pt; /** Do centro ao contorno do token. */ raio: number; /** Onde ficam os olhos no retrato, a partir do centro: para a direita e para cima, em raios. Sem isto, na altura de sempre. */ olhos?: Pt; /** O token é uma máquina. */ maquina?: true }
/** Em metros. */
export interface Caixa { x0: number; y0: number; x1: number; y1: number }

export const T2 = Math.PI * 2;
/** Um pixel das pranchetas de magia, que contam 44 por metro. */
export const PX = 1 / 44;
export const lim = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** Quanto de `a` até `b` já passou, de 0 a 1. */
/** Sem hora marcada (`a` infinito), ainda não começou. */
export const faixa = (t: number, a: number, b: number): number => (a === Infinity ? 0 : lim((t - a) / (b - a), 0, 1));
export const sai = (u: number): number => 1 - Math.pow(1 - lim(u, 0, 1), 3);
export const entra = (u: number): number => Math.pow(lim(u, 0, 1), 3);
export const vai = (v: number): number => { const u = lim(v, 0, 1); return u * u * (3 - 2 * u); };
export const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
/** Sempre o mesmo para a mesma semente: a magia sai igual em todas as telas. */
export const rnd = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const ruido = (x: number, y = 0): number => {
  const i = Math.floor(x), j = Math.floor(y), u = vai(x - i), v = vai(y - j), h = (a: number, b: number) => rnd(a * 57 + b * 131);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
};
export const rumoDe = (a: Pt, b: Pt): number => Math.atan2(b[1] - a[1], b[0] - a[0]);
export const longe = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const em = (c: Pt, ang: number, r: number): Pt => [c[0] + Math.cos(ang) * r, c[1] + Math.sin(ang) * r];
export const lista = <T>(n: number, fn: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => fn(i));

/** A reta de `p` a `q` cruza alguma parede? */
export const corta = (p: Pt, q: Pt, paredes: readonly Reta[]): boolean => {
  const v = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return paredes.some((s) => { const a: Pt = [s[0], s[1]], b: Pt = [s[2], s[3]]; return v(p, q, a) * v(p, q, b) < 0 && v(a, b, p) * v(a, b, q) < 0; });
};
/** Quanto se anda de `c` naquela direção até bater numa parede, no máximo `d`. */
export function ateParede(c: Pt, ang: number, d: number, paredes: readonly Reta[]): number {
  const ux = Math.cos(ang), uy = Math.sin(ang);
  for (const [x1, y1, x2, y2] of paredes) {
    const vx = x2 - x1, vy = y2 - y1, k = ux * vy - uy * vx;
    if (Math.abs(k) < 1e-9) continue;
    const s = ((x1 - c[0]) * vy - (y1 - c[1]) * vx) / k, w = ((x1 - c[0]) * uy - (y1 - c[1]) * ux) / k;
    if (s > 0 && s < d && w >= 0 && w <= 1) d = s;
  }
  return d;
}

const luzes = new Map<string, string>();
/** A prancheta soma luz sobre o chão pintado; a nossa tela é transparente e perde o tom dele. Esta é a cor que dá a mesma conta. */
export const luz = (rgb: string): string => {
  let c = luzes.get(rgb);
  if (!c) luzes.set(rgb, c = rgb.split(",").map((v, i) => Math.min(255, Number(v) + [13, 38, 53][i])).join());
  return c;
};
/** O mesmo sobre um token: a borda e o retrato são quentes, e a luz somada neles esquenta junto. A da borda já traz a opacidade. */
export const luzNaBorda = (rgb: string, a: number): string => `rgba(${rgb.split(",").map((v, i) => Math.min(255, Math.round(Number(v) * 0.62 + [244, 124, 32][i]))).join()},${Math.min(1, a / 0.62)})`;
export const luzNoRetrato = (rgb: string): string => rgb.split(",").map((v, i) => Math.min(255, Number(v) + [110, 58, 28][i])).join();
export const bolha = (g: G, x: number, y: number, r: number, cor: string, a = 1): void => {
  if (r <= 0 || a <= 0) return;
  const rgb = g.globalCompositeOperation === "lighter" ? luz(cor) : cor;
  const h = g.createRadialGradient(x, y, 0, x, y, r);
  h.addColorStop(0, `rgba(${rgb},${a})`); h.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = h; g.beginPath(); g.arc(x, y, r, 0, T2); g.fill();
};
/** O que entra somando luz. */
export const soma = (g: G, fn: (g: G) => void): void => { g.save(); g.globalCompositeOperation = "lighter"; fn(g); g.restore(); };
export const linha = (g: G, ps: readonly Pt[]): void => ps.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
export const caminho = (g: G, ps: readonly Pt[]): void => { g.beginPath(); linha(g, ps); g.closePath(); };
/** Desenha girado em volta de `c`. */
export const girado = (g: G, c: Pt, ang: number, fn: () => void): void => {
  g.save();
  if (ang) { g.translate(c[0], c[1]); g.rotate(ang); g.translate(-c[0], -c[1]); }
  fn();
  g.restore();
};

/** O que o corpo de alguém faz neste instante. Em metros, a partir de `base` ou de onde ele está. */
export interface Gesto {
  dx?: number; dy?: number; esc?: number;
  /** Giro do corpo, em radianos. */ rot?: number;
  /** Quanto saiu do chão, de 0 a 1: cresce e deixa a sombra. */ alt?: number;
  /** `dx` e `dy` contam daqui, e não de onde o token está: ele já pode ter mudado de lugar. */ base?: Pt;
  amassa?: { angulo: number; x: number; y: number };
  fantasmas?: { dx: number; dy: number; alfa: number }[];
  /** No voo, a barra e o nome saem da frente. */ semPlacas?: boolean;
  /** Quanto o corpo e a seta aparecem; 0 quando é a magia que os desenha. */ alfa?: number;
  /** O mesmo, para as barras. */ alfaDaBarra?: number;
  /** Quanto perde a cor, de 0 a 1. */ cinza?: number;
  /** A seta do olhar perde a cor junto com o corpo. */ setaCinza?: boolean;
  /** Quanto a seta gira a partir de onde ele olha, em radianos. */ vira?: number;
  /** Quanto o corpo cora e o aro acende, de 0 a 1. */ tinta?: number; anel?: number; tom?: "ruim" | "bom";
}

/** O token numa tela só dele, com o centro no meio. */
export interface Folha { cv: HTMLCanvasElement; /** Do centro à beira da tela, em metros. */ m: number }

/** Um pedaço do mapa como está na tela, para entortar. */
export interface Foto { cv: HTMLCanvasElement; /** Canto, em metros. */ x: number; y: number; /** Pontos da imagem por metro. */ K: number }
export type Onde = "chao" | "cima";
export interface Quadro {
  t: number;
  /** Quando a magia acabou; infinito enquanto vale. */ fim: number;
  /** Quando perdeu Durabilidade. */ golpes: readonly number[];
  /** Um pixel da prancheta, em metros. */ px: number;
  /** Pontos da tela por metro. */ K: number;
  /** Por baixo dos tokens. */ chao: G;
  /** Por cima deles. */ cima: G;
  /** Onde o token está desenhado agora, mesmo andando. */ corpo: (id: string) => Pt | null;
  /** Onde ele está de verdade. */ lugar: (id: string) => Pt | null;
  /** Todos à vista, com o raio de cada um. */ gente: () => readonly Pessoa[];
  /** O retrato, com a borda e a seta, girada `giro` radianos. `aceso`: com a cor de antes de cair. `null`: ainda se revela. */ folha: (id: string, giro?: number, barra?: boolean, aceso?: boolean) => Folha | null;
  /** Para onde o token olha, em radianos. */ rumo: (id: string) => number;
  /** O que aconteceu a esta magia e quando: quem atacou, quem tentou entrar. */ avisos: ReadonlyMap<string, number>;
  /** O mapa em volta de `c`, com o que já se pintou nesta tela. `null`: ainda se revela. */ foto: (onde: Onde, c: Pt, meia: number) => Foto | null;
}
export interface Magia {
  /** Onde o relógio começa: a prancheta tem uma espera antes. */ inicio: number;
  /** A partir daqui só permanece: quem abre a cena com a magia ativa entra neste ponto. */ pronta: number;
  /** Quanto leva para sair depois do fim. Sem fim próprio (não dura), quando nada mais se vê. */ saida: number;
  /** Não dura: some sozinha neste instante. */ dura?: number;
  /** O instante mostrado a quem pediu menos movimento. */ quieto: number;
  /** Pinta por cima dos tokens uma cópia do que está ali. */ redesenha?: true;
  caixa: (S: Pick<Quadro, "corpo" | "t" | "fim" | "avisos" | "gente">) => Caixa;
  pinta: (S: Quadro) => void;
  corpos?: (S: Quadro) => ReadonlyMap<string, Gesto>;
  /** Nada se mexe neste instante: não precisa de outro quadro. */ parada?: (S: Pick<Quadro, "t" | "fim" | "golpes" | "avisos">) => boolean;
}
export const emVolta = (c: Pt, r: number): Caixa => ({ x0: c[0] - r, y0: c[1] - r, x1: c[0] + r, y1: c[1] + r });
export const unir = (...cs: Caixa[]): Caixa => ({ x0: Math.min(...cs.map((c) => c.x0)), y0: Math.min(...cs.map((c) => c.y0)), x1: Math.max(...cs.map((c) => c.x1)), y1: Math.max(...cs.map((c) => c.y1)) });

/** Refaz o disco a partir da foto: no raio `z` aparece o que estava no raio `f(z)`; `gi(z)` gira. */
export function lente(g: G, ft: Foto, [x, y]: Pt, raio: number, f: ((z: number) => number) | null, gi: ((z: number) => number) | null, N = 16): void {
  for (let j = 0; j < N; j++) {
    const z = raio * (1 - j / N), a = Math.max(0.02, f ? f(z) : z);
    g.save();
    g.beginPath(); g.arc(x, y, z, 0, T2); g.clip();
    if (gi) { g.translate(x, y); g.rotate(gi(z)); g.translate(-x, -y); }
    g.drawImage(ft.cv, (x - a - ft.x) * ft.K, (y - a - ft.y) * ft.K, 2 * a * ft.K, 2 * a * ft.K, x - z, y - z, 2 * z, 2 * z);
    g.restore();
  }
}

/** Distância andada a partir de um ponto, contornando as paredes, numa malha. */
export interface Campo { c: Pt; n: number; L: number; passo: number; d: Float32Array; em: (x: number, y: number) => number; /** De onde se veio até ali. */ volta: (x: number, y: number) => Pt[] }
/** Dezesseis direções por passo, para a beira sair redonda. */
export function campo(c: Pt, R: number, paredes: readonly Reta[]): Campo {
  const passo = 0.25, n = Math.ceil(R / passo) + 3, L = 2 * n + 1, d = new Float32Array(L * L).fill(1e9), pai = new Int32Array(L * L).fill(-1), V: [number, number, number][] = [];
  const P = (i: number, j: number): Pt => [c[0] + (i - n) * passo, c[1] + (j - n) * passo], alem = R + 1.5;
  const perto = paredes.filter(([x1, y1, x2, y2]) => Math.min(x1, x2) < c[0] + alem && Math.max(x1, x2) > c[0] - alem && Math.min(y1, y2) < c[1] + alem && Math.max(y1, y2) > c[1] - alem);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const A = Math.abs(a), B = Math.abs(b); if ((!a && !b) || (A === 2 && B !== 1) || (B === 2 && A !== 1)) continue; V.push([a, b, Math.hypot(a, b) * passo]); }
  d[n * L + n] = 0;
  const fila: [number, number][] = [[n, n]];
  for (let h = 0; h < fila.length; h++) {
    const [i, j] = fila[h], d0 = d[j * L + i];
    if (d0 > R + 0.5) continue;
    const p = P(i, j);
    for (const [a, b, w] of V) {
      const x = i + a, y = j + b;
      if (x < 0 || y < 0 || x >= L || y >= L || d0 + w >= d[y * L + x] - 1e-6 || (perto.length && corta(p, P(x, y), perto))) continue;
      d[y * L + x] = d0 + w; pai[y * L + x] = j * L + i; fila.push([x, y]);
    }
  }
  const casa = (x: number, y: number) => { const i = Math.round((x - c[0]) / passo) + n, j = Math.round((y - c[1]) / passo) + n; return i < 0 || j < 0 || i >= L || j >= L ? -1 : j * L + i; };
  return {
    c, n, L, passo, d,
    em: (x, y) => { const k = casa(x, y); return k < 0 ? 1e9 : d[k]; },
    volta: (x, y) => { const ps: Pt[] = [[x, y]]; for (let k = casa(x, y); k >= 0 && pai[k] >= 0; k = pai[k]) ps.push(P(pai[k] % L, Math.floor(pai[k] / L))); return ps.reverse(); },
  };
}
