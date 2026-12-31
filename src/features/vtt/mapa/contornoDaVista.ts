/**
 * O contorno do que um token enxerga, como caminho SVG no mundo de raio 1.
 * Sem luz na conta é o próprio polígono da vista. Com luz, a vista e a
 * claridade se cruzam numa tela pequena e o limite vira traço.
 */

import type { Caixa, P } from "../dominio/visao";

const LADO = 640;
/** Alcance da média, em pixels da tela pequena. */
const RAIO = 4;
/** Um pouco abaixo do limite em que o jogador deixa de ver, para a borda cair nele. */
const LIMIAR = 0.24, NITIDEZ = 9;
const linha = (ps: readonly P[]) => ps.length < 3 ? "" : `M${ps.map((p) => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`).join("L")}Z`;

let telas: { a: CanvasRenderingContext2D; b: CanvasRenderingContext2D } | null = null;
const tela = () => document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;

export function contornoDaVista({ vistas, perto, claridade, caixa }: {
  vistas: readonly (readonly P[])[];
  /** O pedaço que se vê mesmo no escuro. */
  perto: readonly P[] | null;
  claridade: HTMLCanvasElement | null;
  caixa: Caixa;
}): string {
  if (!claridade && vistas.length === 1) return linha(vistas[0]);
  const l = caixa.maxX - caixa.minX, h = caixa.maxY - caixa.minY, px = LADO / Math.max(l, h), W = Math.ceil(l * px) + 2, H = Math.ceil(h * px) + 2;
  telas ??= { a: tela(), b: tela() };
  const pinta = (x: CanvasRenderingContext2D, formas: readonly (readonly P[])[], luz: HTMLCanvasElement | null) => {
    if (x.canvas.width !== W || x.canvas.height !== H) { x.canvas.width = W; x.canvas.height = H; }
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "source-over";
    x.clearRect(0, 0, W, H);
    x.setTransform(px, 0, 0, px, 1 - caixa.minX * px, 1 - caixa.minY * px);
    x.fillStyle = "#fff";
    for (const f of formas) { x.beginPath(); f.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.fill(); }
    if (luz) { x.globalCompositeOperation = "copy"; x.drawImage(luz, caixa.minX, caixa.minY, l, h); }
    return x.getImageData(0, 0, W, H).data;
  };
  const vista = pinta(telas.a, vistas, null), claro = claridade && amaciar(pinta(telas.b, [], claridade), vista, W, H), f = new Float32Array(W * H);
  for (let i = 0; i < f.length; i++) f[i] = vista[i * 4 + 3] / 255 * (claro ? Math.max(0, Math.min(1, (claro[i] - LIMIAR) * NITIDEZ + 0.5)) : 1);
  if (claro && perto) { const p = pinta(telas.a, [perto], null); for (let i = 0; i < f.length; i++) f[i] = Math.max(f[i], p[i * 4 + 3] / 255); }
  for (let i = 0; i < W; i++) f[i] = f[(H - 1) * W + i] = 0;
  for (let j = 0; j < H; j++) f[j * W] = f[j * W + W - 1] = 0;
  return tracar(f, W, H).map((c) => linha(c.map((p) => ({ x: (p.x - 0.5) / px + caixa.minX, y: (p.y - 0.5) / px + caixa.minY })))).join("");
}

/**
 * Média de vizinhos: a luz cai tão devagar que o arredondamento da tela faria
 * a borda tremer. Só entra o que a vista alcança: a luz do outro lado da
 * parede não vaza para cá.
 */
function amaciar(rgba: Uint8ClampedArray, vista: Uint8ClampedArray, W: number, H: number): Float32Array {
  const n = W * H, dentro = (i: number) => i >= 0 && i < n && vista[i * 4 + 3] > 250;
  let luz = new Float32Array(n), peso = new Float32Array(n);
  for (let i = 0; i < n; i++) if (dentro(i) && dentro(i - 1) && dentro(i + 1) && dentro(i - W) && dentro(i + W)) { peso[i] = 1; luz[i] = rgba[i * 4 + 3] / 255; }
  for (let v = 0; v < 2; v++) {
    luz = borrar(borrar(luz, 1, W, W, H), W, 1, H, W);
    peso = borrar(borrar(peso, 1, W, W, H), W, 1, H, W);
  }
  for (let i = 0; i < n; i++) luz[i] = peso[i] > 0.001 ? luz[i] / peso[i] : rgba[i * 4 + 3] / 255;
  return luz;
}
function borrar(de: Float32Array<ArrayBuffer>, passo: number, volta: number, fila: number, linhas: number): Float32Array<ArrayBuffer> {
  const para = new Float32Array(de.length);
  for (let j = 0; j < linhas; j++) {
    const b = j * volta;
    let soma = 0;
    for (let k = 0; k < RAIO; k++) soma += de[b + k * passo];
    for (let k = 0; k < fila; k++) {
      if (k + RAIO < fila) soma += de[b + (k + RAIO) * passo];
      if (k > RAIO) soma -= de[b + (k - RAIO - 1) * passo];
      para[b + k * passo] = soma;
    }
  }
  return para;
}

/** As voltas em que o campo cruza a metade, com os pontos em linha reta enxugados. */
export function tracar(f: Float32Array, W: number, H: number): P[][] {
  const M = 0.5, prox = new Map<number, number>(), pontos = new Map<number, P>();
  const deitado = (x: number, y: number) => { const i = y * W + x; if (!pontos.has(i)) pontos.set(i, { x: x + (M - f[i]) / (f[i + 1] - f[i]), y }); return i; };
  const emPe = (x: number, y: number) => { const i = y * W + x, k = i + W * H; if (!pontos.has(k)) pontos.set(k, { x, y: y + (M - f[i]) / (f[i + W] - f[i]) }); return k; };
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, caso = (f[i] > M ? 8 : 0) | (f[i + 1] > M ? 4 : 0) | (f[i + W + 1] > M ? 2 : 0) | (f[i + W] > M ? 1 : 0);
    if (!caso || caso === 15) continue;
    const lado = { T: () => deitado(x, y), B: () => deitado(x, y + 1), E: () => emPe(x, y), D: () => emPe(x + 1, y) };
    for (const [de, para] of CASOS[caso]) prox.set(lado[de as "T"](), lado[para as "T"]());
  }
  const voltas: P[][] = [];
  while (prox.size) {
    const volta: P[] = [];
    let k = prox.keys().next().value as number;
    while (prox.has(k)) { volta.push(pontos.get(k)!); const n = prox.get(k)!; prox.delete(k); k = n; }
    let area = 0;
    volta.forEach((a, i) => { const b = volta[(i + 1) % volta.length]; area += a.x * b.y - a.y * b.x; });
    // Farelo de sombra não é área.
    if (Math.abs(area) < 40) continue;
    volta.push(volta[0]);
    const meio = volta.length >> 1, saida = [volta[0]];
    enxugar(volta, 0, meio, saida);
    enxugar(volta, meio, volta.length - 1, saida);
    voltas.push(saida);
  }
  return voltas;
}
const CASOS: readonly (readonly string[])[] = ["", "EB", "BD", "ED", "DT", "ET DB", "BT", "ET", "TE", "TB", "TD BE", "TD", "DE", "DB", "BE", ""].map((c) => c ? c.split(" ") : []);

function enxugar(q: readonly P[], a: number, b: number, saida: P[]) {
  let longe = 0, onde = 0;
  const dx = q[b].x - q[a].x, dy = q[b].y - q[a].y, d = Math.hypot(dx, dy) || 1e-9;
  for (let i = a + 1; i < b; i++) { const e = Math.abs((q[i].x - q[a].x) * dy - (q[i].y - q[a].y) * dx) / d; if (e > longe) { longe = e; onde = i; } }
  if (longe > 0.35) { enxugar(q, a, onde, saida); enxugar(q, onde, b, saida); } else saida.push(q[b]);
}
