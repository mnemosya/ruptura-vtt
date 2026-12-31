/**
 * As formas que a luz faz no chão, em canvas prontos para somar: o círculo, o
 * cone ou o traço de um foco, já cortado nas paredes, e o que passa por uma
 * porta ou janela. Valores das pranchetas do quadro "Escuridão".
 *
 * Tudo no mundo de raio 1; `px` é quantos pixels cabem numa unidade.
 */

import { METRO, pontosDoTraco, type LuzNoLugar, type VaoDaPlanta } from "../../dominio/luz";
import { prepararCampo, verDe } from "../../dominio/viagemDaLuz";
import { type P, seVe, type Segmento } from "../../dominio/visao";

/** Um desenho, o canto e o tamanho dele no mundo. */
export interface Forma { c: HTMLCanvasElement; x: number; y: number; l: number; a: number }
/** Quanto o mapa clareia, o brilho somado e a cor que o chão ganha. */
export type FormaDoFoco = Record<Camada, Forma> & { chave: string };
export type Camada = "ver" | "brilho" | "tinta";
export const CAMADAS: readonly Camada[] = ["ver", "brilho", "tinta"];

const tela = (l: number, a: number, lido = false) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(l));
  c.height = Math.max(1, Math.ceil(a));
  return { c, x: c.getContext("2d", lido ? { willReadFrequently: true } : undefined)! };
};
const lim = (n: number) => Math.max(0, Math.min(1, n));

/** Trechos perto o bastante para fazer sombra aqui. */
export function trechosPerto(segmentos: readonly Segmento[], p: P, alcance: number): Segmento[] {
  return segmentos.filter(({ a, b, bloco }) => {
    if (bloco) return Math.min(Math.hypot(a.x - p.x, a.y - p.y), Math.hypot(b.x - p.x, b.y - p.y)) < alcance + 4;
    const dx = b.x - a.x, dy = b.y - a.y, t = lim(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1));
    return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < alcance;
  });
}
/** Muda só quando muda uma parede dali: abrir uma porta longe não refaz esta luz. */
export function assinatura(segmentos: readonly Segmento[]): string {
  let h = segmentos.length;
  for (const { a, b } of segmentos) for (const n of [a.x, a.y, b.x, b.y]) h = (Math.imul(h, 31) + Math.round(n * 1000)) | 0;
  return h.toString(36);
}

// ── A queda da luz ──────────────────────────────────────────────────

const quedas = new Map<string, HTMLCanvasElement>();
/**
 * Cai com o quadrado da distância e chega a zero no raio, sem degrau. O brilho
 * tem um miolo mais forte; a tinta vai até o fim da penumbra. A lanterna é
 * cheia quase até a ponta. No cone, as beiradas somem macias.
 */
function queda(l: LuzNoLugar, camada: Camada, px: number): HTMLCanvasElement {
  const n = Math.min(1024, Math.ceil(2 * l.raio * METRO * px)), cone = l.formato === "cone" ? l.abertura : 0;
  const chave = [n, l.lanterna ? "lanterna" : camada, cone.toFixed(3), l.raio].join("|"), pronta = quedas.get(chave);
  if (pronta) return pronta;
  const { c, x } = tela(n, n), I = x.createImageData(n, n), D = I.data, beirada = Math.min(0.16, cone * 0.18);
  for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
    const u = ((k + 0.5) / n) * 2 - 1, v = ((j + 0.5) / n) * 2 - 1, r2 = u * u + v * v;
    if (r2 >= 1) continue;
    const w = 1 - r2 * r2, cai = w ** 1.6 / (1 + 2 * r2) ** 0.4545, r = Math.sqrt(r2);
    let a = l.lanterna ? (r < 0.6 ? 1 - r / 6 : r < 0.85 ? 0.9 - (r - 0.6) * 1.8 : 0.45 * (1 - r) / 0.15) : camada === "ver" ? cai : camada === "brilho" ? cai * (0.7 + 0.3 * (1 - r2) ** 3) : w;
    if (cone) {
      const s = lim((cone / 2 + beirada / 2 - Math.abs(Math.atan2(v, u))) / beirada), perto = lim(1 - (r * l.raio) / 0.45);
      a *= Math.max(s * s * (3 - 2 * s), perto * perto);
    }
    D[i] = D[i + 1] = D[i + 2] = 255;
    // Um grão que não se vê, para a queda não virar anéis.
    D[i + 3] = Math.max(0, Math.min(255, a * 255 + (Math.random() - 0.5) * 6 * Math.min(1, a * 12)));
  }
  x.putImageData(I, 0, 0);
  if (quedas.size > 40) quedas.delete(quedas.keys().next().value!);
  quedas.set(chave, c);
  return c;
}

// ── Foco e lanterna ─────────────────────────────────────────────────

/** A lâmpada tem tamanho: a sombra nasce nítida na quina e abre com a distância. */
const RAIO_DA_LAMPADA = 0.26 * METRO;
const AMOSTRAS = 16, AMOSTRAS_MIN = 6;

export function chaveDoFoco(l: LuzNoLugar, segmentos: readonly Segmento[], px: number, cores: Record<"brilho" | "tinta", string>): string {
  return [l.formato, l.lanterna, l.raio, l.direcao.toFixed(3), l.abertura.toFixed(3), px.toFixed(2), cores.brilho, cores.tinta, assinatura(segmentos), ...l.pontos.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)].join("|");
}
/**
 * `segmentos` já só com o que está perto (`trechosPerto`). `rapido`: a luz
 * está andando. As telas de `antes` são reaproveitadas quando servem.
 */
export function formaDoFoco(l: LuzNoLugar, segmentos: readonly Segmento[], px: number, cores: Record<"brilho" | "tinta", string>, chave: string, rapido = false, antes: FormaDoFoco | null = null): FormaDoFoco {
  const R = l.raio * METRO, folga = 2 / px;
  // O canto cai num pixel inteiro da cena, para o desenho não sair borrado.
  const x0 = Math.floor((Math.min(...l.pontos.map((p) => p.x)) - R - folga) * px) / px, y0 = Math.floor((Math.min(...l.pontos.map((p) => p.y)) - R - folga) * px) / px;
  // Uma luz só ocupa sempre o mesmo tamanho, onde quer que esteja: andando, as telas servem de um quadro para o outro.
  const uma = l.pontos.length === 1, lado = Math.ceil(2 * (R + folga) * px) + 1;
  const w = uma ? lado : (Math.max(...l.pontos.map((p) => p.x)) + R + folga - x0) * px, h = uma ? lado : (Math.max(...l.pontos.map((p) => p.y)) + R + folga - y0) * px;
  const saidas = Object.fromEntries(CAMADAS.map((k) => {
    const c = antes?.[k].c;
    if (!c || c.width !== Math.ceil(w) || c.height !== Math.ceil(h)) return [k, tela(w, h)];
    const x = c.getContext("2d")!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-over";
    x.clearRect(0, 0, c.width, c.height);
    return [k, { c, x }];
  })) as Record<Camada, ReturnType<typeof tela>>;
  const caixa = { minX: x0 - 1, minY: y0 - 1, maxX: x0 + w / px + 1, maxY: y0 + h / px + 1 }, campo = prepararCampo(segmentos, caixa);
  const encher = (x: CanvasRenderingContext2D, vista: Float64Array) => {
    if (vista.length < 6) return;
    x.beginPath();
    x.moveTo(vista[0], vista[1]);
    for (let i = 2; i < vista.length; i += 2) x.lineTo(vista[i], vista[i + 1]);
    x.fill();
  };
  const noMundo = (x: CanvasRenderingContext2D) => x.setTransform(px, 0, 0, px, -x0 * px, -y0 * px);
  const cair = (x: CanvasRenderingContext2D, p: P, camada: Camada) => {
    x.globalCompositeOperation = "source-in";
    x.globalAlpha = 1;
    x.translate(p.x, p.y);
    if (l.formato === "cone") x.rotate(l.direcao);
    // "source-in" apaga o que ficar fora do desenho: a queda cobre a área toda dela.
    x.drawImage(queda(l, camada, px), -R, -R, 2 * R, 2 * R);
  };

  if (l.formato === "linha") {
    const passo = Math.max(0.5, l.raio / 6), pontos = pontosDoTraco(l.pontos, passo), parte = tela(w, h);
    // Somadas, as partes dão luz cheia sobre o traço; num traço curto, menos partes, cada uma mais forte.
    const vizinhas = Math.max(...[0, 0.25, 0.5].map((f) => { const m = pontos[Math.round((pontos.length - 1) * f)]; return pontos.reduce((s, p) => { const r2 = (Math.hypot(p.x - m.x, p.y - m.y) / R) ** 2; return r2 >= 1 ? s : s + (1 - r2 * r2) ** 1.6 / (1 + 2 * r2) ** 0.4545; }, 0); }));
    for (const p of pontos) {
      const vista = verDe(campo, p);
      for (const k of CAMADAS) {
        parte.x.setTransform(1, 0, 0, 1, 0, 0);
        parte.x.globalCompositeOperation = "source-over";
        parte.x.clearRect(0, 0, parte.c.width, parte.c.height);
        noMundo(parte.x);
        parte.x.fillStyle = "#fff";
        encher(parte.x, vista);
        cair(parte.x, p, k);
        saidas[k].x.globalCompositeOperation = "lighter";
        saidas[k].x.globalAlpha = Math.min(1, 1.15 / vizinhas);
        saidas[k].x.drawImage(parte.c, 0, 0);
      }
    }
  } else {
    const p = l.pontos[0], custo = (campo.pontas.length * campo.paredes.length) / 4;
    const n = rapido ? Math.max(AMOSTRAS_MIN, Math.min(AMOSTRAS, Math.floor(1.6e6 / custo))) : AMOSTRAS;
    const vistas = Array.from({ length: n }, (_, i) => {
      const d = RAIO_DA_LAMPADA * Math.sqrt((i + 0.5) / n), a = i * 2.39996, q = { x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a) };
      return verDe(campo, seVe(p, q, segmentos) ? q : p);
    });
    for (const k of CAMADAS) {
      const { x } = saidas[k];
      // O recorte nas paredes é igual nas três: pinta uma vez e copia.
      if (k === "ver") {
        noMundo(x);
        x.globalCompositeOperation = "lighter";
        x.globalAlpha = Math.min(1, 1.02 / n);
        x.fillStyle = "#fff";
        for (const v of vistas) encher(x, v);
        guardar(saidas.ver.c);
      } else x.drawImage(area!.c, 0, 0);
      noMundo(x);
      cair(x, p, k);
    }
  }
  for (const k of ["brilho", "tinta"] as const) {
    const { c, x } = saidas[k];
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${cores[k]})`;
    x.fillRect(0, 0, c.width, c.height);
  }
  return { chave, ...Object.fromEntries(CAMADAS.map((k) => [k, { c: saidas[k].c, x: x0, y: y0, l: saidas[k].c.width / px, a: saidas[k].c.height / px }])) as Record<Camada, Forma> };
}
let area: ReturnType<typeof tela> | null = null;
function guardar(c: HTMLCanvasElement) {
  if (!area || area.c.width !== c.width || area.c.height !== c.height) area = tela(c.width, c.height);
  area.x.clearRect(0, 0, c.width, c.height);
  area.x.drawImage(c, 0, 0);
}

// ── Pela porta e pela janela ────────────────────────────────────────

/** Metros que a luz anda depois do vão, e a caixa em volta dele. */
const ALCANCE_DO_VAO = 6.4;
export const ALCANCE_DOS_TRECHOS = 9 * METRO;

/** Até onde vai cada raio que sai de `de`, passa pelo vão e bate numa parede do outro lado. */
function leque(de: P, a: P, b: P, normal: P, segmentos: readonly Segmento[], alcance: number): P[] {
  const alto = (a.x - de.x) * normal.x + (a.y - de.y) * normal.y;
  const aA = Math.atan2(a.y - de.y, a.x - de.x);
  let dA = Math.atan2(b.y - de.y, b.x - de.x) - aA;
  dA = Math.atan2(Math.sin(dA), Math.cos(dA));
  const fs = Array.from({ length: 25 }, (_, i) => i / 24);
  for (const s of segmentos) for (const p of [s.a, s.b]) {
    const d = Math.atan2(p.y - de.y, p.x - de.x) - aA, f = Math.atan2(Math.sin(d), Math.cos(d)) / dA;
    if (f > 0 && f < 1) fs.push(Math.max(0, f - 1e-4), f, Math.min(1, f + 1e-4));
  }
  fs.sort((p, q) => p - q);
  const perto: P[] = [], longe: P[] = [];
  for (const f of fs) {
    const ang = aA + dA * f, dx = Math.cos(ang), dy = Math.sin(ang), sobe = dx * normal.x + dy * normal.y;
    if (sobe < 1e-6) continue;
    const t0 = alto / sobe;
    let t = t0 + alcance;
    for (const s of segmentos) {
      const ex = s.b.x - s.a.x, ey = s.b.y - s.a.y, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12 || (s.bloco && den < 0)) continue;
      const fx = s.a.x - de.x, fy = s.a.y - de.y, k = (fx * ey - fy * ex) / den, u = (fx * dy - fy * dx) / den;
      if (k > t0 + 0.02 && k < t && u >= -1e-9 && u <= 1 + 1e-9) t = k;
    }
    perto.push({ x: de.x + dx * t0, y: de.y + dy * t0 });
    longe.push({ x: de.x + dx * t, y: de.y + dy * t });
  }
  return [...perto, ...longe.reverse()];
}

/**
 * Luz que entra pelo vão e cai no lado `para` (0 ou 1): larga e macia pela
 * porta aberta ou pela janela; pela porta fechada, só a fresta de baixo.
 */
export function formaDoVao(v: VaoDaPlanta, para: 0 | 1, segmentos: readonly Segmento[], px: number): Forma {
  const s = para ? -1 : 1, n = { x: v.normal.x * s, y: v.normal.y * s }, largura = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y), t = { x: (v.b.x - v.a.x) / largura, y: (v.b.y - v.a.y) / largura };
  const em = (l: number, a: number): P => ({ x: v.meio.x + t.x * l + n.x * a, y: v.meio.y + t.y * l + n.y * a });
  if (!v.aberta) {
    const h = largura / 2 - 0.06 * METRO, lado = largura / 2 + 1.4 * METRO, { c, x } = tela(2 * lado * px, 2 * lado * px);
    // Eixos do vão: x ao longo da porta, y para dentro da sala.
    x.setTransform(t.x * px, t.y * px, n.x * px, n.y * px, lado * px, lado * px);
    x.beginPath();
    x.rect(-lado, 0, 2 * lado, lado);
    x.clip();
    x.save();
    x.scale(h + 0.3 * METRO, 1.15 * METRO);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [k, a] of [[0, 0.5], [0.45, 0.2], [1, 0]]) g.addColorStop(k, `rgba(255,255,255,${a})`);
    x.fillStyle = g;
    x.fillRect(-1, -1, 2, 2);
    x.restore();
    const f = x.createLinearGradient(-h, 0, h, 0);
    for (const [k, a] of [[0, 0], [0.12, 0.95], [0.88, 0.95], [1, 0]]) f.addColorStop(k, `rgba(255,255,255,${a})`);
    x.fillStyle = f;
    x.globalCompositeOperation = "lighter";
    x.fillRect(-h, 0.05 * METRO, 2 * h, 0.1 * METRO);
    return { c, x: v.meio.x - lado, y: v.meio.y - lado, l: c.width / px, a: c.height / px };
  }
  // Mais grossa que a cena: a luz é macia, e a conta passa por cada pixel.
  const e = Math.min(px, 16 / METRO), lado = (ALCANCE_DO_VAO + 0.2) * METRO, W = Math.ceil(2 * lado * e), { c, x } = tela(W, W, true);
  const h = largura / 2 - 0.04 * METRO, fontes = 21, a = em(-h, 0), b = em(h, 0);
  x.setTransform(e, 0, 0, e, (lado - v.meio.x) * e, (lado - v.meio.y) * e);
  x.globalCompositeOperation = "lighter";
  x.globalAlpha = 12 / 255;
  x.fillStyle = "#fff";
  for (let j = 0; j < fontes; j++) {
    const pts = leque(em((j / (fontes - 1) - 0.5) * 2 * (h + 1.1 * METRO), -1.6 * METRO), a, b, n, segmentos, 9 * METRO);
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
    x.fill();
  }
  const I = x.getImageData(0, 0, W, W), D = I.data;
  let A = new Float32Array(W * W), B = new Float32Array(W * W);
  for (let i = 0; i < A.length; i++) A[i] = D[i * 4 + 3] / 252;
  const borrar = (deitado: boolean, r: number) => {
    const q = deitado ? 1 : W, l = deitado ? W : 1;
    for (let k = 0; k < W; k++) {
      const o = k * l, no = (i: number) => A[o + Math.max(0, Math.min(W - 1, i)) * q];
      let soma = 0;
      for (let i = -r; i <= r; i++) soma += no(i);
      for (let i = 0; i < W; i++) { B[o + i * q] = soma / (2 * r + 1); soma += no(i + r + 1) - no(i - r); }
    }
    [A, B] = [B, A];
  };
  for (let i = 0; i < 2; i++) { borrar(true, 2); borrar(false, 2); }
  for (let y = 0, i = 0; y < W; y++) for (let u = 0; u < W; u++, i++) {
    const dx = (u + 0.5) / e - lado, dy = (y + 0.5) / e - lado, d = Math.hypot(dx, dy) / METRO / ALCANCE_DO_VAO;
    // O borrado não volta para o lado de onde a luz vem.
    const deste = lim((dx * n.x + dy * n.y) * e + 0.5), q = d >= 1 ? 0 : A[i] * (1 - d) ** 1.35 * deste, f = 1 - (1 - Math.min(1, q)) ** 1.7;
    D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 255;
    D[i * 4 + 3] = f <= 0 ? 0 : Math.max(0, Math.min(255, f * 255 + Math.random() - 0.5));
  }
  x.putImageData(I, 0, 0);
  return { c, x: v.meio.x - lado, y: v.meio.y - lado, l: W / e, a: W / e };
}

/** A mesma forma, na cor pedida. */
export function tingir(f: Forma, rgb: string): Forma {
  const { c, x } = tela(f.c.width, f.c.height);
  x.drawImage(f.c, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = `rgb(${rgb})`;
  x.fillRect(0, 0, c.width, c.height);
  return { ...f, c };
}
