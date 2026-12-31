/**
 * Compara as folhas de componente de um board (`.dc.html`) com uma rota
 * `/dev` que renderiza as mesmas amostras na mesma ordem.
 *
 *   node scripts/dev/compare-folhas.mjs <pasta-das-folhas> <folha> [amostras]
 *
 * <pasta-das-folhas>: onde estão os `Comp-*.dc.html` baixados do board.
 * <folha>: chave de FOLHAS abaixo. [amostras]: índices, ex. "0,3".
 * Saída: /tmp/compare-folhas/<folha>/lado.png (prancheta à esquerda) e relato.txt.
 */
// Recorta cada amostra da prancheta (`.f-palco > :first-child`) e do app
// (`[data-amostra] > :first-child`), mede caixa e textos e monta uma
// imagem com os pares lado a lado (prancheta à esquerda).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";

/** Gaveta do Montar (`/dev/montar`): folha → [arquivo, palcos da prancheta]. */
const FOLHAS = {
  botao: ["Comp-BotaoMontar", [5, 6, 7, 8]],
  gaveta: ["Comp-Gaveta", [0, 1, 2, 3]],
  categoria: ["Comp-Categoria", [0, 1, 2, 3, 4, 5, 6, 7]],
  previa: ["Comp-Previa", [0, 1, 2, 3, 4, 5]],
  fita: ["Comp-Fita", [0, 1, 2, 3, 4, 5, 6]],
  controles: ["Comp-Controles", [...Array(21).keys()]],
};
const [, , pasta, folha, so] = process.argv;
if (!pasta || !FOLHAS[folha]) { console.error("uso: compare-folhas.mjs <pasta> <" + Object.keys(FOLHAS).join("|") + "> [amostras]"); process.exit(1); }
const [arq, idx] = FOLHAS[folha];
const filtro = so ? so.split(",").map(Number) : null;
const saida = `/tmp/compare-folhas/${folha}`;
mkdirSync(saida, { recursive: true });
const PAD = 14, ESC = 3;

const MEDIR = ({ sel, i }) => {
  const el = document.querySelectorAll(sel)[i];
  const r0 = el.getBoundingClientRect();
  const textos = [];
  for (const e of [el, ...el.querySelectorAll("*")]) {
    const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    if (!t) continue;
    const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
    textos.push(`${t} @${Math.round(r.left - r0.left)},${Math.round(r.top - r0.top)} ${Math.round(r.width)}×${Math.round(r.height)} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily.split(",")[0].replace(/"/g, "")} ls${cs.letterSpacing} ${cs.color}`);
  }
  return { x: r0.left + scrollX, y: r0.top + scrollY, w: r0.width, h: r0.height, textos };
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: ESC });
const board = await ctx.newPage();
await board.setContent(readFileSync(`${pasta}/${arq}.dc.html`, "utf8").replace('<script src="./support.js"></script>', ""), { waitUntil: "networkidle" });
await board.evaluate(() => document.fonts.ready);
const app = await ctx.newPage();
await app.goto(`http://localhost:3000/dev/montar?folha=${folha}`, { waitUntil: "networkidle" });
await app.evaluate(() => document.fonts.ready);
await app.waitForTimeout(400);

const pares = [];
let relato = "";
for (let k = 0; k < idx.length; k++) {
  if (filtro && !filtro.includes(k)) continue;
  const b = await board.evaluate(MEDIR, { sel: ".f-palco > :first-child", i: idx[k] });
  const a = await app.evaluate(MEDIR, { sel: "[data-amostra] > :first-child", i: k });
  const w = Math.ceil(Math.max(b.w, a.w)) + PAD * 2, h = Math.ceil(Math.max(b.h, a.h)) + PAD * 2;
  const clip = (m) => ({ x: Math.max(0, m.x - PAD), y: Math.max(0, m.y - PAD), width: w, height: h });
  const pb = (await board.screenshot({ clip: clip(b), fullPage: true })).toString("base64");
  const pa = (await app.screenshot({ clip: clip(a), fullPage: true })).toString("base64");
  pares.push({ k, pb, pa, w, h });
  relato += `\n#${k}  caixa prancheta ${b.w.toFixed(1)}×${b.h.toFixed(1)}  app ${a.w.toFixed(1)}×${a.h.toFixed(1)}\n`;
  const n = Math.max(b.textos.length, a.textos.length);
  for (let j = 0; j < n; j++) {
    const tb = b.textos[j] ?? "—", ta = a.textos[j] ?? "—";
    relato += (tb === ta ? "   = " : "   ≠ ") + tb + (tb === ta ? "" : `\n       app: ${ta}`) + "\n";
  }
}
writeFileSync(`${saida}/relato.txt`, relato);

const pg = await ctx.newPage();
const linhas = pares.map(({ k, pb, pa, w }) =>
  `<div class="l"><span>#${k}</span><img src="data:image/png;base64,${pb}" style="width:${w}px"><img src="data:image/png;base64,${pa}" style="width:${w}px"></div>`).join("");
await pg.setContent(`<body style="margin:0;background:#222;font:12px monospace;color:#ccc"><style>.l{display:flex;gap:10px;align-items:flex-start;padding:6px}</style>${linhas}</body>`);
await pg.waitForTimeout(200);
await pg.screenshot({ path: `${saida}/lado.png`, fullPage: true });
await browser.close();
console.log(relato.split("\n").filter((l) => l.startsWith("#") || l.includes("≠")).join("\n"));
