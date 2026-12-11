/**
 * Varredura ESTÁTICA do inventário de UI — tokens, classes, componentes,
 * ícones, microcopy, z-index, motion, rotas /dev.
 *
 * Só lê o código. Não abre browser, não toca banco. Escreve
 * `docs/inventario-ui/varredura.json`; a cada rodada guarda a anterior
 * em `docs/inventario-ui/historico/` e escreve `mudancas.json` com o que
 * mudou — é isso que faz o mapa não apodrecer.
 *
 * Escopo: o VTT de produção = `src/` inteiro MENOS `src/app/dev/`.
 * Estudos (`/dev/*`) entram só na lista de rotas, como "origem".
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const RAIZ = process.cwd();
const SRC = join(RAIZ, "src");
const DEV = join(SRC, "app", "dev");

/* ── arquivos ─────────────────────────────────────────────────────── */

function listar(dir, filtro, fora = []) {
  const out = [];
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome);
    if (fora.some((f) => p === f || p.startsWith(f + sep))) continue;
    const st = statSync(p);
    if (st.isDirectory()) out.push(...listar(p, filtro, fora));
    else if (filtro(p)) out.push(p);
  }
  return out;
}

const rel = (p) => relative(RAIZ, p).split(sep).join("/");

export function arquivosDeProducao() {
  const css = listar(SRC, (p) => p.endsWith(".css"), [DEV]);
  const tsx = listar(SRC, (p) => /\.(tsx|ts)$/.test(p) && !p.endsWith(".d.ts"), [DEV]);
  return { css, tsx };
}

/* ── cores ────────────────────────────────────────────────────────── */

const RE_HEX = /#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g;
const RE_RGB = /rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/g;
const RE_HSL = /hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%\s*(?:[,/]\s*([\d.]+%?))?\s*\)/g;

function hexParaRgba(h) {
  h = h.replace("#", "");
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? +(n(6) / 255).toFixed(2) : 1];
}
const pct = (v, max) => (String(v).endsWith("%") ? (parseFloat(v) / 100) * max : parseFloat(v));
function hslParaRgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
export function normalizarCor(txt) {
  txt = txt.trim();
  let m;
  if (txt.startsWith("#")) return hexParaRgba(txt);
  if ((m = /^rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(txt)))
    return [Math.round(pct(m[1], 255)), Math.round(pct(m[2], 255)), Math.round(pct(m[3], 255)), m[4] === undefined ? 1 : +pct(m[4], 1).toFixed(2)];
  if ((m = /^hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%\s*(?:[,/]\s*([\d.]+%?))?\s*\)$/.exec(txt)))
    return [...hslParaRgb(+m[1], +m[2], +m[3]), m[4] === undefined ? 1 : +pct(m[4], 1).toFixed(2)];
  return null;
}
const chaveCor = ([r, g, b, a]) => `rgba(${r},${g},${b},${a})`;
const hexDe = ([r, g, b]) => "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");

/* ── propriedades medidas ─────────────────────────────────────────── */

const GRUPOS = {
  espacamento: /^(padding|margin|gap|row-gap|column-gap)(-|$)/,
  raio: /^border(-[a-z]+)*-radius$/,
  "tamanho-fonte": /^font-size$/,
  "peso-fonte": /^font-weight$/,
  "familia-fonte": /^font-family$/,
  "espacamento-letra": /^letter-spacing$/,
  "altura-linha": /^line-height$/,
  "z-index": /^z-index$/,
  opacidade: /^opacity$/,
  sombra: /^(box-shadow|text-shadow)$/,
  blur: /^(backdrop-filter|-webkit-backdrop-filter|filter)$/,
  "largura": /^(width|min-width|max-width)$/,
  borda: /^border(-(top|right|bottom|left))?$/,
};
const MOTION = /^(transition|transition-duration|transition-timing-function|animation|animation-duration|animation-timing-function)$/;

const TSX_PROP = {
  padding: "espacamento", paddingTop: "espacamento", paddingBottom: "espacamento", paddingLeft: "espacamento", paddingRight: "espacamento", paddingInline: "espacamento", paddingBlock: "espacamento",
  margin: "espacamento", marginTop: "espacamento", marginBottom: "espacamento", marginLeft: "espacamento", marginRight: "espacamento",
  gap: "espacamento", rowGap: "espacamento", columnGap: "espacamento",
  borderRadius: "raio", fontSize: "tamanho-fonte", fontWeight: "peso-fonte", fontFamily: "familia-fonte",
  letterSpacing: "espacamento-letra", lineHeight: "altura-linha", zIndex: "z-index", opacity: "opacidade",
  boxShadow: "sombra", textShadow: "sombra", backdropFilter: "blur", filter: "blur",
  width: "largura", minWidth: "largura", maxWidth: "largura",
  transition: "motion", animation: "motion",
};

/* ── CSS: parser de regras, linha a linha ─────────────────────────── */

/** Devolve [{seletor, prop, valor, linha}] e as definições de variáveis/keyframes. */
export function lerCss(texto) {
  const decls = [];
  // tira comentários preservando quebras de linha (pra manter a numeração)
  const limpo = texto.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const pilha = [];
  let buf = "", linhaBuf = 1, linha = 1;
  for (let i = 0; i < limpo.length; i++) {
    const ch = limpo[i];
    if (ch === "\n") linha++;
    if (ch === "{") {
      pilha.push(buf.trim().replace(/\s+/g, " "));
      buf = ""; linhaBuf = linha;
    } else if (ch === "}") {
      if (buf.trim()) emitir(buf, linhaBuf);
      pilha.pop(); buf = ""; linhaBuf = linha;
    } else if (ch === ";") {
      emitir(buf, linhaBuf); buf = ""; linhaBuf = linha;
    } else {
      if (!buf.trim() && ch.trim()) linhaBuf = linha;
      buf += ch;
    }
  }
  function emitir(b, ln) {
    const t = b.trim();
    const k = t.indexOf(":");
    if (k < 1) return;
    const prop = t.slice(0, k).trim().toLowerCase();
    if (!/^(--)?[a-z-]+$/.test(prop)) return;
    const valor = t.slice(k + 1).trim().replace(/\s*!important$/, "");
    const seletor = pilha.filter((s) => !s.startsWith("@media") && !s.startsWith("@supports") && !s.startsWith("@container")).join(" » ");
    const contexto = pilha.filter((s) => s.startsWith("@")).join(" ");
    decls.push({ seletor, contexto, prop, valor, linha: ln });
  }
  return decls;
}

/* ── varredura ────────────────────────────────────────────────────── */

const ICONE_LUCIDE = /import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/g;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{25A0}-\u{25FF}]/gu;
const VERBOS = {
  excluir: /\b(Excluir|Apagar|Remover|Deletar|Descartar|Eliminar|Tirar)\b/g,
  cancelar: /\b(Cancelar|Voltar|Fechar|Desistir|Sair)\b/g,
  salvar: /\b(Salvar|Confirmar|Aplicar|Concluir|Gravar|Pronto|OK)\b/g,
  criar: /\b(Criar|Adicionar|Novo|Nova|Incluir|Inserir)\b/g,
  editar: /\b(Editar|Alterar|Modificar|Renomear)\b/g,
  desfazer: /\b(Desfazer|Restaurar|Reverter)\b/g,
};

export function varrer() {
  const { css, tsx } = arquivosDeProducao();
  const tokens = {}; // grupo → valor → [{arquivo, linha, seletor, fonte}]
  const cores = {}; // chave → {rgba, ocorrencias:[]}
  const variaveis = Object.create(null); // --nome → {definicoes:[], usos:n}
  const keyframes = {}; // nome → [{arquivo,linha}]
  const classes = Object.create(null); // nome → {definicoes:[], usosTsx:n, arquivosUso:Set}
  const motion = { duracoes: {}, curvas: {} };
  const zindex = [];

  const add = (grupo, valor, onde) => ((tokens[grupo] ??= {})[valor] ??= []).push(onde);
  const addCor = (txt, onde) => {
    const n = normalizarCor(txt);
    if (!n) return;
    const k = chaveCor(n);
    (cores[k] ??= { rgba: n, hex: hexDe(n), alfa: n[3], escritas: {}, ocorrencias: [] }).ocorrencias.push(onde);
    cores[k].escritas[txt.replace(/\s+/g, "")] = (cores[k].escritas[txt.replace(/\s+/g, "")] ?? 0) + 1;
  };
  const addMotion = (valor, onde) => {
    for (const m of valor.matchAll(/(?<![\w-])(\d*\.?\d+)(ms|s)\b/g)) {
      const ms = m[2] === "s" ? Math.round(parseFloat(m[1]) * 1000) : Math.round(parseFloat(m[1]));
      (motion.duracoes[ms + "ms"] ??= []).push(onde);
    }
    for (const m of valor.matchAll(/cubic-bezier\([^)]*\)|steps\([^)]*\)|\b(ease-in-out|ease-in|ease-out|ease|linear)\b|var\(--mo-ease[\w-]*\)/g))
      (motion.curvas[m[0].replace(/\s+/g, "")] ??= []).push(onde);
    for (const m of valor.matchAll(/var\((--mo-dur[\w-]*)\)/g)) (motion.duracoes[m[1]] ??= []).push(onde);
  };

  for (const f of css) {
    const arquivo = rel(f);
    const texto = readFileSync(f, "utf8");
    for (const d of lerCss(texto)) {
      const onde = { arquivo, linha: d.linha, seletor: d.seletor.slice(0, 140), fonte: "css" };
      if (d.prop.startsWith("--")) {
        (variaveis[d.prop] ??= { definicoes: [], usos: 0 }).definicoes.push({ ...onde, valor: d.valor.slice(0, 120) });
      }
      for (const m of d.valor.matchAll(RE_HEX)) addCor(m[0], onde);
      for (const m of d.valor.matchAll(RE_RGB)) addCor(m[0], onde);
      for (const m of d.valor.matchAll(RE_HSL)) addCor(m[0], onde);
      if (MOTION.test(d.prop)) addMotion(d.valor, { ...onde, prop: d.prop });
      for (const [g, re] of Object.entries(GRUPOS)) {
        if (!re.test(d.prop)) continue;
        if (g === "z-index") zindex.push({ ...onde, valor: d.valor, contexto: d.contexto });
        if (g === "blur" && !/blur\(/.test(d.valor)) continue;
        if (g === "largura" && !/^\d+px$/.test(d.valor)) continue;
        const ehVar = /var\(/.test(d.valor) && !/#[0-9a-f]{3}|\d+px/i.test(d.valor.replace(/var\([^)]*\)/g, ""));
        add(g, d.valor.slice(0, 120), { ...onde, ehVariavel: ehVar });
      }
    }
    // keyframes e classes definidas
    texto.split("\n").forEach((l, i) => {
      const k = /@keyframes\s+([\w-]+)/.exec(l);
      if (k) (keyframes[k[1]] ??= []).push({ arquivo, linha: i + 1 });
      if (/^[^:{]*\{|^[\s\S]*,\s*$/.test(l) || l.includes("{") || /^\s*[.#\w[:*].*,\s*$/.test(l)) {
        const parteSel = l.split("{")[0];
        if (/^\s*(--|[a-z-]+\s*:)/.test(parteSel) && !parteSel.includes(".")) return;
        for (const m of parteSel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
          const c = m[1];
          if (/^\d/.test(c)) continue;
          (classes[c] ??= { definicoes: [], usosTsx: 0, arquivosUso: new Set() }).definicoes.push({ arquivo, linha: i + 1 });
        }
      }
    });
    for (const m of texto.matchAll(/var\((--[\w-]+)/g)) (variaveis[m[1]] ??= { definicoes: [], usos: 0 }).usos++;
  }

  // TSX
  const lucide = {}; // icone → Set(arquivos)
  const svgsMao = []; // {arquivo, linha}
  const emojis = {}; // emoji → [{arquivo,linha}]
  const microcopy = {}; // acao → palavra → [{arquivo,linha,texto}]
  const componentes = Object.create(null); // Nome → {arquivo, linha, usos, arquivosUso:Set}
  const textos = [];
  for (const f of tsx) {
    const arquivo = rel(f);
    const texto = readFileSync(f, "utf8");
    textos.push([arquivo, texto]);
    const linhas = texto.split("\n");
    for (const m of texto.matchAll(ICONE_LUCIDE))
      for (const nome of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean))
        (lucide[nome] ??= new Set()).add(arquivo);
    linhas.forEach((l, i) => {
      const onde = { arquivo, linha: i + 1, fonte: "tsx" };
      if (/<svg[\s>]/.test(l)) svgsMao.push(onde);
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) return; // comentário
      for (const m of l.matchAll(EMOJI)) {
        if (/[←-⇿■-◿]/u.test(m[0]) && !/["'>`]/.test(l)) continue;
        (emojis[m[0]] ??= []).push(onde);
      }
      // cores e medidas inline (style={{…}}, strings)
      if (!/^\s*import /.test(l)) {
        for (const m of l.matchAll(RE_HEX)) { if (!/[&?]|\bid=|href/.test(l.slice(Math.max(0, m.index - 3), m.index))) addCor(m[0], { ...onde, seletor: "(inline)" }); }
        for (const m of l.matchAll(RE_RGB)) addCor(m[0], { ...onde, seletor: "(inline)" });
      }
      for (const m of l.matchAll(/\b([a-zA-Z]+)\s*:\s*("([^"]*)"|'([^']*)'|(-?\d+(?:\.\d+)?)(?![\w.]))/g)) {
        const g = TSX_PROP[m[1]];
        if (!g) continue;
        if (!/style|css|sx|estilo|\{\{/.test(l) && !/^\s+[a-zA-Z]+\s*:/.test(l)) continue;
        const v = m[3] ?? m[4] ?? (m[5] !== undefined ? (["zIndex", "opacity", "fontWeight", "lineHeight"].includes(m[1]) ? m[5] : m[5] + "px") : "");
        if (!v || /^\$\{/.test(v)) continue;
        if (g === "motion") { addMotion(v, { ...onde, prop: m[1] }); continue; }
        if (g === "largura" && !/^\d+px$/.test(v)) continue;
        if (g === "z-index") zindex.push({ ...onde, seletor: "(inline)", valor: v, contexto: "" });
        add(g, v, { ...onde, seletor: "(inline)", ehVariavel: /var\(/.test(v) });
      }
      // microcopy: só texto que parece rótulo de UI (entre > <, em aria-label/title/label, em strings curtas)
      for (const [acao, re] of Object.entries(VERBOS)) {
        for (const m of l.matchAll(re)) {
          const ctx = l.slice(Math.max(0, m.index - 30), m.index + 40);
          if (!/(>[^<]*$|aria-label=|title=|label[:=]|rotulo|texto[:=]|["'`][^"'`]{0,24}$)/.test(l.slice(0, m.index))) continue;
          if (/console\.|throw |\/\/|import /.test(l)) continue;
          ((microcopy[acao] ??= {})[m[0]] ??= []).push({ arquivo, linha: i + 1, texto: ctx.trim().slice(0, 80) });
        }
      }
      const c = /^\s*export\s+(?:default\s+)?(?:function|const)\s+([A-Z][A-Za-z0-9]*)/.exec(l) ?? /^\s*(?:function|const)\s+([A-Z][A-Za-z0-9]*)\s*(?:=\s*(?:\(|memo|forwardRef|React\.)|\()/.exec(l);
      if (c && arquivo.endsWith(".tsx")) componentes[c[1]] ??= { arquivo, linha: i + 1, usos: 0, arquivosUso: new Set(), exportado: /export/.test(l) };
    });
  }

  // usos de classes e componentes
  const nomesClasse = Object.keys(classes);
  const reToken = /[\w-]+/g;
  for (const [arquivo, texto] of textos) {
    // strings que podem conter classes
    const strs = texto.match(/(["'`])(?:(?!\1)[^\\\n]|\\.)*\1/g) ?? [];
    const vistos = new Set();
    for (const s of strs) for (const t of s.match(reToken) ?? []) if (classes[t] && !vistos.has(t + "|" + s)) { classes[t].usosTsx++; classes[t].arquivosUso.add(arquivo); vistos.add(t + "|" + s); }
    for (const m of texto.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>]/g)) if (componentes[m[1]]) { componentes[m[1]].usos++; componentes[m[1]].arquivosUso.add(arquivo); }
    // classes compostas dinamicamente: `rv-ferr-${x}` → marcar prefixos
    for (const m of texto.matchAll(/["'`]([\w-]+-)\$\{/g)) for (const c of nomesClasse) if (c.startsWith(m[1])) { classes[c].usosTsx++; classes[c].arquivosUso.add(arquivo); classes[c].dinamica = true; }
    // CSS modules: `import s from "./X.module.css"` → `s.nome` / `s["nome"]`
    for (const m of texto.matchAll(/import\s+(\w+)\s+from\s+["']([^"']+\.module\.css)["']/g)) {
      const ident = m[1];
      for (const u of texto.matchAll(new RegExp(`\\b${ident}(?:\\.([\\w]+)|\\[["']([\\w-]+)["']\\])`, "g"))) {
        const c = u[1] ?? u[2];
        if (classes[c]) { classes[c].usosTsx++; classes[c].arquivosUso.add(arquivo); }
      }
    }
  }
  for (const [arquivo, texto] of textos) for (const m of texto.matchAll(/var\((--[\w-]+)/g)) if (variaveis[m[1]]) variaveis[m[1]].usos++;

  /* ── agrupar quase-iguais ───────────────────────────────────────── */

  const listaCores = Object.entries(cores).map(([k, v]) => ({ chave: k, ...v, usos: v.ocorrencias.length }));
  listaCores.sort((a, b) => b.usos - a.usos);
  const familiasCor = [];
  const usado = new Set();
  for (const c of listaCores) {
    if (usado.has(c.chave)) continue;
    const fam = { base: c.chave, hex: c.hex, alfa: c.alfa, membros: [c.chave], usos: c.usos };
    usado.add(c.chave);
    for (const o of listaCores) {
      if (usado.has(o.chave)) continue;
      const d = Math.hypot(c.rgba[0] - o.rgba[0], c.rgba[1] - o.rgba[1], c.rgba[2] - o.rgba[2]);
      if (d <= 8 && Math.abs(c.alfa - o.alfa) <= 0.04) { fam.membros.push(o.chave); fam.usos += o.usos; usado.add(o.chave); }
    }
    familiasCor.push(fam);
  }

  const resumoGrupo = {};
  for (const [g, vals] of Object.entries(tokens)) {
    const lista = Object.entries(vals).map(([valor, oc]) => ({
      valor, usos: oc.length, literais: oc.filter((o) => !o.ehVariavel).length,
      arquivos: [...new Set(oc.map((o) => o.arquivo))].length,
      exemplos: oc.slice(0, 6).map((o) => `${o.arquivo}:${o.linha}`),
    })).sort((a, b) => b.usos - a.usos);
    // quase-duplicados numéricos (px que diferem 1–2px, ambos ≥ 2 usos)
    const quase = [];
    if (["espacamento", "raio", "tamanho-fonte", "largura"].includes(g)) {
      const nums = {};
      for (const v of lista) for (const m of v.valor.matchAll(/(-?\d*\.?\d+)px/g)) nums[+m[1]] = (nums[+m[1]] ?? 0) + v.usos;
      const ks = Object.keys(nums).map(Number).sort((a, b) => a - b);
      for (let i = 0; i < ks.length - 1; i++) {
        const lim = g === "largura" ? 8 : g === "tamanho-fonte" ? 0.5 : 1;
        if (g === "largura" && ks[i] < 200) continue;
        if (ks[i + 1] - ks[i] <= lim && ks[i] > 0) quase.push({ a: ks[i] + "px", b: ks[i + 1] + "px", usosA: nums[ks[i]], usosB: nums[ks[i + 1]] });
      }
    }
    const totalUsos = lista.reduce((s, v) => s + v.usos, 0);
    const totalLiterais = lista.reduce((s, v) => s + v.literais, 0);
    resumoGrupo[g] = { valoresDistintos: lista.length, usos: totalUsos, literais: totalLiterais, viaVariavel: totalUsos - totalLiterais, valores: lista.slice(0, 120), quaseIguais: quase };
  }

  const resumoMotion = {
    duracoes: Object.entries(motion.duracoes).map(([v, oc]) => ({ valor: v, usos: oc.length, exemplos: oc.slice(0, 5).map((o) => `${o.arquivo}:${o.linha}`) })).sort((a, b) => b.usos - a.usos),
    curvas: Object.entries(motion.curvas).map(([v, oc]) => ({ valor: v, usos: oc.length, exemplos: oc.slice(0, 5).map((o) => `${o.arquivo}:${o.linha}`) })).sort((a, b) => b.usos - a.usos),
    keyframes: Object.entries(keyframes).map(([n, d]) => ({ nome: n, definicoes: d.map((x) => `${x.arquivo}:${x.linha}`) })).sort((a, b) => b.definicoes.length - a.definicoes.length),
  };

  const zs = zindex.map((z) => ({ valor: z.valor, onde: `${z.arquivo}:${z.linha}`, seletor: z.seletor, contexto: z.contexto }))
    .sort((a, b) => (parseInt(b.valor) || 0) - (parseInt(a.valor) || 0));

  const listaClasses = Object.entries(classes).map(([nome, c]) => ({
    nome, definicoes: c.definicoes.map((d) => `${d.arquivo}:${d.linha}`), arquivosCss: [...new Set(c.definicoes.map((d) => d.arquivo))],
    usosTsx: c.usosTsx, arquivosUso: [...c.arquivosUso], dinamica: !!c.dinamica,
  }));
  const classesMortas = listaClasses.filter((c) => c.usosTsx === 0).map((c) => ({ nome: c.nome, onde: c.definicoes[0] }));
  const classesRedefinidas = listaClasses.filter((c) => c.arquivosCss.length > 1).map((c) => ({ nome: c.nome, arquivos: c.arquivosCss }));

  const listaComp = Object.entries(componentes).map(([nome, c]) => ({ nome, onde: `${c.arquivo}:${c.linha}`, usos: c.usos, arquivosUso: [...c.arquivosUso].length, exportado: c.exportado }));
  const compMortos = listaComp.filter((c) => c.usos === 0 && c.exportado && !/page\.tsx|layout\.tsx|route\.ts|error\.tsx|not-found\.tsx/.test(c.onde));

  const prefixos = {};
  for (const c of listaClasses) { const p = (c.nome.match(/^[a-z0-9]+-/) ?? ["(sem)"])[0]; (prefixos[p] ??= { classes: 0, arquivos: new Set() }).classes++; c.arquivosCss.forEach((a) => prefixos[p].arquivos.add(a)); }

  const rotasDev = existsSync(DEV) ? readdirSync(DEV).filter((n) => statSync(join(DEV, n)).isDirectory() && !n.startsWith("_")).map((n) => ({ rota: `/dev/${n}`, estudo: /-(a|b|c|d|e)$|estudo|titulo/.test(n), arquivos: listar(join(DEV, n), (p) => /\.(tsx|css)$/.test(p)).length })) : [];
  const rotasProd = listar(join(SRC, "app"), (p) => /page\.tsx$/.test(p), [DEV]).map((p) => rel(p).replace(/^src\/app/, "").replace(/\/page\.tsx$/, "") || "/");

  const variaveisLista = Object.entries(variaveis).map(([nome, v]) => ({ nome, definicoes: v.definicoes.length, usos: v.usos, onde: v.definicoes.slice(0, 4).map((d) => `${d.arquivo}:${d.linha}`), valores: [...new Set(v.definicoes.map((d) => d.valor))].slice(0, 6) }));

  return {
    geradoEm: new Date().toISOString(),
    escopo: { css: css.length, tsx: tsx.length, linhasCss: css.reduce((s, f) => s + readFileSync(f, "utf8").split("\n").length, 0) },
    rotas: { producao: rotasProd, dev: rotasDev },
    cores: {
      distintas: listaCores.length, usos: listaCores.reduce((s, c) => s + c.usos, 0), familias: familiasCor.length,
      familiasComQuaseIguais: familiasCor.filter((f) => f.membros.length > 1).length,
      lista: listaCores.slice(0, 400).map((c) => ({ chave: c.chave, hex: c.hex, alfa: c.alfa, usos: c.usos, escritas: c.escritas, arquivos: [...new Set(c.ocorrencias.map((o) => o.arquivo))].length, exemplos: c.ocorrencias.slice(0, 5).map((o) => `${o.arquivo}:${o.linha}`) })),
      familiasLista: familiasCor.filter((f) => f.membros.length > 1).slice(0, 150),
    },
    tokens: resumoGrupo,
    motion: resumoMotion,
    zindex: { distintos: [...new Set(zs.map((z) => z.valor))].length, lista: zs },
    variaveis: { total: variaveisLista.length, definidasNaoUsadas: variaveisLista.filter((v) => v.usos === 0).length, multiplasDefinicoes: variaveisLista.filter((v) => v.definicoes > 1).length, lista: variaveisLista.sort((a, b) => b.usos - a.usos) },
    classes: { total: listaClasses.length, mortas: classesMortas.length, redefinidasEmVariosArquivos: classesRedefinidas.length, prefixos: Object.fromEntries(Object.entries(prefixos).map(([p, v]) => [p, { classes: v.classes, arquivos: [...v.arquivos] }]).sort((a, b) => b[1].classes - a[1].classes)), listaMortas: classesMortas, listaRedefinidas: classesRedefinidas },
    componentes: { total: listaComp.length, mortos: compMortos.length, listaMortos: compMortos, maisUsados: [...listaComp].sort((a, b) => b.usos - a.usos).slice(0, 60) },
    icones: {
      lucide: Object.entries(lucide).map(([n, s]) => ({ nome: n, arquivos: [...s] })).sort((a, b) => b.arquivos.length - a.arquivos.length),
      svgAMao: { total: svgsMao.length, arquivos: Object.entries(svgsMao.reduce((o, s) => ((o[s.arquivo] = (o[s.arquivo] ?? 0) + 1), o), {})).sort((a, b) => b[1] - a[1]).map(([a, n]) => ({ arquivo: a, svgs: n })) },
      emoji: Object.entries(emojis).map(([e, oc]) => ({ emoji: e, usos: oc.length, onde: oc.slice(0, 6).map((o) => `${o.arquivo}:${o.linha}`) })).sort((a, b) => b.usos - a.usos),
    },
    microcopy: Object.fromEntries(Object.entries(microcopy).map(([acao, ps]) => [acao, Object.entries(ps).map(([p, oc]) => ({ palavra: p, usos: oc.length, onde: oc.slice(0, 8).map((o) => `${o.arquivo}:${o.linha} — ${o.texto}`) })).sort((a, b) => b.usos - a.usos)])),
  };
}
