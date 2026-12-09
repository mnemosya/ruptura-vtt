/**
 * Inventário de UI do Ruptura VTT — reproduzível.
 *
 *   npx tsx scripts/dev/inventario-ui.mjs                # varrer + capturar tudo
 *   npx tsx scripts/dev/inventario-ui.mjs varrer         # só o código (sem browser)
 *   npx tsx scripts/dev/inventario-ui.mjs capturar       # só as capturas
 *   npx tsx scripts/dev/inventario-ui.mjs capturar --so=id1,id2
 *   npx tsx scripts/dev/inventario-ui.mjs capturar --falhas   # só as que falharam
 *   npx tsx scripts/dev/inventario-ui.mjs conferir       # valida o inventário (campos, capturas)
 *   npx tsx scripts/dev/inventario-ui.mjs relatorio      # só regera o LEIA.md
 *   npx tsx scripts/dev/inventario-ui.mjs --entradas=x.json [--saida=y.json]  # ensaio isolado
 *
 * Exige o servidor local de pé (BASE_URL, padrão http://localhost:3000)
 * e o .env.local com SUPABASE_URL / SUPABASE_ANON_KEY /
 * SUPABASE_SERVICE_ROLE_KEY — as contas e a mesa são criadas e apagadas
 * pelo próprio script (prefixo zz_e2e_inventario).
 *
 * FONTE: docs/inventario-ui/inventario.json. O script não inventa
 * entradas: ele REMEDE as que existem (usos, arquivo:linha, capturas,
 * estilos computados, sondas de hover/foco/contraste) e regera a
 * varredura estática (tokens, classes, componentes, ícones, microcopy).
 * Cada rodada guarda um resumo em docs/inventario-ui/historico/ e
 * escreve docs/inventario-ui/mudancas.json com o que mudou desde a
 * anterior — rodar de novo daqui a um mês mostra o que mudou.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { config as loadDotenv } from "dotenv";
import { varrer, RAIZ, arquivosDeProducao } from "./inventario-ui/varredura.mjs";
import { capturar } from "./inventario-ui/captura.mjs";
import { gerarLeia } from "./inventario-ui/relatorio.mjs";

loadDotenv({ path: join(RAIZ, ".env.local") });

const DIR = process.env.INVENTARIO_DIR ?? join(RAIZ, "docs", "inventario-ui");
const INV = join(DIR, "inventario.json");
const VARR = join(DIR, "varredura.json");
const CAPT = join(DIR, "capturas");
const HIST = join(DIR, "historico");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

const args = process.argv.slice(2);
const cmd = args.find((a) => !a.startsWith("--")) ?? "tudo";
const flag = (n) => args.find((a) => a.startsWith(`--${n}`))?.split("=")[1] ?? (args.includes(`--${n}`) ? true : undefined);

const lerJson = (p, padrao) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : padrao);
const gravar = (p, v) => writeFileSync(p, JSON.stringify(v, null, 1) + "\n");
const hoje = () => new Date().toISOString().slice(0, 10);

/* ── resumo comparável entre rodadas ─────────────────────────────── */

function resumir(inv, v) {
  const porCamada = {}, porCategoria = {}, porImpl = {}, porVeredito = {};
  for (const e of inv.entradas ?? []) {
    porCamada[e.camada] = (porCamada[e.camada] ?? 0) + 1;
    porCategoria[e.familia] = (porCategoria[e.familia] ?? 0) + 1;
    porImpl[e.implementacao] = (porImpl[e.implementacao] ?? 0) + 1;
    porVeredito[e.veredito] = (porVeredito[e.veredito] ?? 0) + 1;
  }
  return {
    em: new Date().toISOString(),
    variantes: inv.entradas?.length ?? 0,
    capturadas: (inv.entradas ?? []).filter((e) => e.capturaResultado?.ok).length,
    porCamada, porFamilia: porCategoria, porImplementacao: porImpl, porVeredito,
    tokens: v && {
      coresDistintas: v.cores.distintas, coresQuaseIguais: v.cores.familiasComQuaseIguais,
      ...Object.fromEntries(Object.entries(v.tokens).map(([g, r]) => [g, r.valoresDistintos])),
      duracoes: v.motion.duracoes.length, curvas: v.motion.curvas.length, keyframes: v.motion.keyframes.length, zindex: v.zindex.distintos,
    },
    classes: v && { total: v.classes.total, mortas: v.classes.mortas, redefinidas: v.classes.redefinidasEmVariosArquivos },
    componentes: v && { total: v.componentes.total, mortos: v.componentes.mortos },
    icones: v && { lucide: v.icones.lucide.length, svgAMao: v.icones.svgAMao.total, emoji: v.icones.emoji.length },
    usosPorEntrada: Object.fromEntries((inv.entradas ?? []).map((e) => [e.id, e.medido?.usos ?? e.usos])),
  };
}

function diferenca(antes, depois) {
  if (!antes) return { primeiraRodada: true };
  const d = { de: antes.em, para: depois.em, numeros: {}, entradasNovas: [], entradasSumiram: [], usosMudaram: [] };
  const plano = (o, p = "") => Object.entries(o ?? {}).flatMap(([k, v]) => (v && typeof v === "object" && k !== "usosPorEntrada" ? plano(v, `${p}${k}.`) : k === "usosPorEntrada" ? [] : [[`${p}${k}`, v]]));
  const a = Object.fromEntries(plano(antes)), b = Object.fromEntries(plano(depois));
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== "em" && a[k] !== b[k]) d.numeros[k] = { antes: a[k] ?? null, depois: b[k] ?? null };
  const ua = antes.usosPorEntrada ?? {}, ub = depois.usosPorEntrada ?? {};
  for (const id of Object.keys(ub)) if (!(id in ua)) d.entradasNovas.push(id);
  for (const id of Object.keys(ua)) if (!(id in ub)) d.entradasSumiram.push(id);
  for (const id of Object.keys(ub)) if (id in ua && ua[id] !== ub[id]) d.usosMudaram.push({ id, antes: ua[id], depois: ub[id] });
  return d;
}

/* ── varrer ──────────────────────────────────────────────────────── */

function cmdVarrer(inv) {
  const v = varrer();
  gravar(VARR, v);
  const vv = varrerIndices();
  for (const e of inv.entradas ?? []) {
    let usos = 0; const arquivos = new Set(); const sumiram = [];
    for (const c of e.classes ?? []) { const x = vv.classes[c]; if (!x) { sumiram.push(`.${c}`); continue; } usos += x.usosTsx; x.arquivosUso.forEach((a) => arquivos.add(a)); }
    for (const c of e.componentes ?? []) { const x = vv.componentes[c]; if (!x) { sumiram.push(`<${c}>`); continue; } usos += x.usos; x.arquivosUso.forEach((a) => arquivos.add(a)); }
    const ondeInvalido = (e.onde ?? []).filter((o) => { const p = join(RAIZ, o.arquivo); if (!existsSync(p)) return true; return readFileSync(p, "utf8").split("\n").length < o.linha; }).map((o) => `${o.arquivo}:${o.linha}`);
    e.medido = { em: new Date().toISOString(), usos: (e.classes?.length || e.componentes?.length) ? usos : e.usos, arquivosQueUsam: arquivos.size, naoEncontrados: sumiram, ondeInvalido };
  }
  inv.tokens = resumoTokens(v);
  inv.codigo = { classes: v.classes, componentes: { total: v.componentes.total, mortos: v.componentes.mortos, listaMortos: v.componentes.listaMortos }, rotas: v.rotas, icones: v.icones, microcopy: v.microcopy, escopo: v.escopo };
  return v;
}

/** Índice classe→usos e componente→usos (mesmo critério da varredura). */
let _indice = null;
function varrerIndices() {
  return (_indice ??= varrerBruto());
}

function varrerBruto() {
  const { css, tsx } = arquivosDeProducao();
  const classes = Object.create(null), componentes = Object.create(null);
  for (const f of css) readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").split("\n").forEach((l) => {
    if (!l.includes("{") && !/,\s*$/.test(l)) return;
    for (const m of l.split("{")[0].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) classes[m[1]] ??= { usosTsx: 0, arquivosUso: new Set() };
  });
  const textos = tsx.map((f) => [f.slice(RAIZ.length + 1), readFileSync(f, "utf8")]);
  for (const [, t] of textos) for (const m of t.matchAll(/^\s*(?:export\s+(?:default\s+)?)?(?:function|const)\s+([A-Z][A-Za-z0-9]*)/gm)) componentes[m[1]] ??= { usos: 0, arquivosUso: new Set() };
  for (const [a, t] of textos) {
    for (const s of t.match(/(["'`])(?:(?!\1)[^\\\n]|\\.)*\1/g) ?? []) for (const k of new Set(s.match(/[\w-]+/g) ?? [])) if (classes[k]) { classes[k].usosTsx++; classes[k].arquivosUso.add(a); }
    for (const m of t.matchAll(/import\s+(\w+)\s+from\s+["'][^"']+\.module\.css["']/g)) for (const u of t.matchAll(new RegExp(`\\b${m[1]}\\.(\\w+)`, "g"))) if (classes[u[1]]) { classes[u[1]].usosTsx++; classes[u[1]].arquivosUso.add(a); }
    for (const m of t.matchAll(/<([A-Z][A-Za-z0-9]*)[\s/>]/g)) if (componentes[m[1]]) { componentes[m[1]].usos++; componentes[m[1]].arquivosUso.add(a); }
  }
  return { classes, componentes };
}

function resumoTokens(v) {
  return {
    fonte: "docs/inventario-ui/varredura.json",
    cores: { distintas: v.cores.distintas, usos: v.cores.usos, familias: v.cores.familias, familiasComQuaseIguais: v.cores.familiasComQuaseIguais, top: v.cores.lista.slice(0, 160), quaseIguais: v.cores.familiasLista.slice(0, 80) },
    grupos: Object.fromEntries(Object.entries(v.tokens).map(([g, r]) => [g, { valoresDistintos: r.valoresDistintos, usos: r.usos, literais: r.literais, viaVariavel: r.viaVariavel, valores: r.valores.slice(0, 60), quaseIguais: r.quaseIguais }])),
    motion: { duracoes: v.motion.duracoes.slice(0, 60), curvas: v.motion.curvas, keyframes: { total: v.motion.keyframes.length, duplicados: v.motion.keyframes.filter((k) => k.definicoes.length > 1) } },
    zindex: { distintos: v.zindex.distintos, lista: v.zindex.lista.slice(0, 200) },
    variaveis: { total: v.variaveis.total, definidasNaoUsadas: v.variaveis.definidasNaoUsadas, multiplasDefinicoes: v.variaveis.multiplasDefinicoes, top: v.variaveis.lista.slice(0, 120) },
  };
}

/* ── conferir ────────────────────────────────────────────────────── */

const OBRIGATORIOS = ["id", "camada", "categoria", "familia", "nomeCanonico", "nomesAtuais", "onde", "telas", "usos", "implementacao", "estadosCobertos", "estadosFaltando", "papel", "irmaoMaisProximo", "diferencas", "veredito", "justificativa", "origem", "origemRef", "a11y", "captura"];
function cmdConferir(inv) {
  const problemas = [];
  const ids = new Set();
  for (const e of inv.entradas ?? []) {
    if (ids.has(e.id)) problemas.push(`${e.id}: id repetido`);
    ids.add(e.id);
    for (const c of OBRIGATORIOS) {
      const v = e[c];
      const vazio = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length && !["estadosFaltando", "estadosCobertos"].includes(c));
      if (vazio) problemas.push(`${e.id}: campo vazio "${c}"`);
    }
    if (!e.capturaResultado?.ok) problemas.push(`${e.id}: sem captura (${e.capturaResultado?.erro ?? "nunca capturada"})`);
    else if (!existsSync(join(CAPT, e.capturaResultado.arquivo))) problemas.push(`${e.id}: arquivo de captura ausente`);
  }
  return problemas;
}

/* ── main ────────────────────────────────────────────────────────── */

async function main() {
  mkdirSync(DIR, { recursive: true });
  mkdirSync(HIST, { recursive: true });
  // Modo de ensaio: captura entradas de um arquivo avulso e grava o
  // resultado em outro, sem tocar no inventário (usado para consertar
  // roteiros de captura em paralelo).
  if (typeof flag("entradas") === "string") {
    const entradas = lerJson(flag("entradas"), []);
    const res = await capturar({ entradas, base: BASE, saida: CAPT, so: null, trabalhadores: Number(flag("trabalhadores") ?? 2) });
    const destino = typeof flag("saida") === "string" ? flag("saida") : flag("entradas").replace(/\.json$/, ".resultado.json");
    gravar(destino, res);
    for (const [id, r] of Object.entries(res)) console.log(`${r.ok ? "ok  " : "FALHA"} ${id}${r.ok ? ` → docs/inventario-ui/capturas/${r.arquivo}` : ` — ${r.erro}`}`);
    return;
  }
  const inv = lerJson(INV, null);
  if (!inv) throw new Error(`${INV} não existe — o inventário é a fonte; crie-o antes (ver LEIA.md).`);
  const anteriores = readdirSync(HIST).filter((f) => f.endsWith(".json")).sort();
  const resumoAnterior = anteriores.length ? lerJson(join(HIST, anteriores.at(-1)), null) : null;

  let v = lerJson(VARR, null);
  if (cmd === "varrer" || cmd === "tudo") { v = cmdVarrer(inv); console.log(`varredura: ${v.cores.distintas} cores, ${v.classes.total} classes (${v.classes.mortas} sem uso), ${v.componentes.total} componentes`); }

  if (cmd === "capturar" || cmd === "tudo") {
    let so = typeof flag("so") === "string" ? flag("so").split(",") : null;
    if (flag("falhas")) so = inv.entradas.filter((e) => !e.capturaResultado?.ok).map((e) => e.id);
    if (flag("camada")) so = inv.entradas.filter((e) => e.camada === flag("camada")).map((e) => e.id);
    const res = await capturar({ entradas: inv.entradas, base: BASE, saida: CAPT, so, trabalhadores: Number(flag("trabalhadores") ?? 4) });
    for (const e of inv.entradas) if (res[e.id]) e.capturaResultado = res[e.id];
    const ok = Object.values(res).filter((r) => r.ok).length;
    console.log(`capturas: ${ok}/${Object.keys(res).length} ok`);
  }

  if (cmd !== "conferir") {
    inv.geradoEm = new Date().toISOString();
    const resumo = resumir(inv, v);
    inv.resumo = { ...resumo, usosPorEntrada: undefined };
    gravar(join(HIST, `${hoje()}-${Date.now()}.json`), resumo);
    gravar(join(DIR, "mudancas.json"), diferenca(resumoAnterior, resumo));
    gravar(INV, inv);
  }
  if (cmd !== "conferir" && cmd !== "varrer") {
    writeFileSync(join(DIR, "LEIA.md"), gerarLeia(inv, v));
    console.log("relatório: docs/inventario-ui/LEIA.md");
  }

  const problemas = cmdConferir(inv);
  console.log(problemas.length ? `\n${problemas.length} pendência(s):\n` + problemas.slice(0, 60).join("\n") : "\ninventário completo: todos os campos preenchidos, todas as variantes capturadas.");
  if (cmd === "conferir" && problemas.length) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
