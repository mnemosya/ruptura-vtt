/**
 * Captura REAL de cada variante do inventário, na tela onde ela vive.
 *
 * Monta um mundo descartável (prefixo `zz_e2e_inventario`, varrido por
 * `varrer-residuo-de-teste.ts` se a execução morrer no meio):
 *   narrador (dono), jogador (membro), admin (admin_users);
 *   {campanha} com duas cenas, três tokens, personagem do jogador, NPC,
 *   área, ataque no feed e mensagem de chat; {campanhaVazia} sem cena.
 *
 * Para cada entrada de `inventario.json`: abre `captura.url` no papel
 * pedido, executa `captura.passos`, recorta `captura.seletor`, e mede o
 * que a foto não diz — estilos computados, HTML, alvo de clique,
 * contraste, se hover e foco mudam alguma coisa.
 *
 * Entradas com a mesma (papel, url, passos) compartilham a página: o
 * cenário roda uma vez e todas as variantes dele são recortadas juntas.
 */

import { randomUUID, createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { personagemV12 } from "../../../tests/fixtures/personagemV12.ts";

const PREFIXO = "zz_e2e_inventario";
const SENHA = "Fixture#Inventario12345";

function exigir(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Variável de ambiente ausente: ${n} (rode com .env.local carregado)`);
  return v;
}

/* ── mundo de fixture ─────────────────────────────────────────────── */

export async function montarMundo(log = console.log) {
  const admin = createClient(exigir("SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const anon = createClient(exigir("SUPABASE_URL"), exigir("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  const criados = { usuarios: [], campanhas: [] };
  const sufixo = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

  async function conta(papel, nome) {
    const email = `${PREFIXO}-${papel}-${sufixo}@ruptura.dev`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: nome } });
    if (error || !data.user) throw new Error(`conta ${papel}: ${error?.message}`);
    criados.usuarios.push(data.user.id);
    return { id: data.user.id, email };
  }
  const ok = (r, o) => { if (r.error) throw new Error(`${o}: ${r.error.message}`); return r.data; };

  try {
    const narrador = await conta("narrador", "Narradora Inventário");
    const jogador = await conta("jogador", "Jogador Inventário");
    const adm = await conta("admin", "Admin Inventário");
    ok(await admin.from("admin_users").insert({ user_id: adm.id, note: `${PREFIXO} (captura do inventário)` }), "admin_users");

    const campanha = randomUUID(), campanhaVazia = randomUUID();
    ok(await admin.from("campaigns").insert([
      { id: campanha, name: `${PREFIXO}_Mesa das Cinzas Sobre o Rio Vastra`, owner_id: narrador.id },
      { id: campanhaVazia, name: `${PREFIXO}_Vazia`, owner_id: narrador.id },
    ]), "campanhas");
    criados.campanhas.push(campanha, campanhaVazia);
    ok(await admin.from("campaign_members").insert([
      { campaign_id: campanha, user_id: jogador.id, role: "player", status: "active" },
      { campaign_id: campanhaVazia, user_id: jogador.id, role: "player", status: "active" },
    ]), "membros");

    const cena = ok(await admin.from("vtt_scenes").insert({ campaign_id: campanha, nome: "Cena Principal", largura: 20, altura: 14 }).select("id").single(), "cena").id;
    const cenaReserva = ok(await admin.from("vtt_scenes").insert({ campaign_id: campanha, nome: "Cena Reserva", largura: 12, altura: 10 }).select("id").single(), "cena reserva").id;
    ok(await admin.from("vtt_campaign_stage").insert({ campaign_id: campanha, presented_scene_id: cena, updated_by: narrador.id }), "apresentação");

    const personagem = randomUUID(), personagemNpc = randomUUID();
    ok(await admin.from("characters").insert([
      { id: personagem, campaign_id: campanha, owner_id: jogador.id, name: "Corvo", payload: personagemV12("Corvo") },
      { id: personagemNpc, campaign_id: campanha, owner_id: narrador.id, name: "Sentinela", payload: personagemV12("Sentinela") },
    ]), "personagens");
    ok(await admin.from("character_controllers").insert({ character_id: personagem, campaign_id: campanha, user_id: jogador.id }), "controlador");

    // Uma personagem por classe: cada classe tem tela própria no Console
    // (ClassPanel despacha por classe_id), e a base da fixture é Âncora.
    const CLASSES = ["cacador", "combatente", "face", "infiltrador", "tecnico", "vanguarda"];
    const porClasse = {};
    for (const c of CLASSES) {
      const id = randomUUID();
      const base = personagemV12(`Teste ${c}`);
      base.progressao = { ...base.progressao, classe_id: c };
      ok(await admin.from("characters").insert({ id, campaign_id: campanha, owner_id: jogador.id, name: `Teste ${c}`, payload: base }), `personagem ${c}`);
      ok(await admin.from("character_controllers").insert({ character_id: id, campaign_id: campanha, user_id: jogador.id }), `controlador ${c}`);
      porClasse[`personagem${c[0].toUpperCase()}${c.slice(1)}`] = id;
    }

    const base = { scene_id: cena, campaign_id: campanha, vertente: "nenhuma", tamanho: "medio", orientacao: 0, pv_publico: false, character_id: null };
    const tokens = ok(await admin.from("vtt_tokens").insert([
      { ...base, character_id: personagem, nome: "Corvo", sigla: "CO", lado: "pj", q: 5, r: 5, visivel: true, pv_publico: true },
      { ...base, character_id: personagemNpc, nome: "Sentinela", sigla: "SE", lado: "pn", q: 8, r: 5, visivel: true },
      { ...base, nome: "Alvo", sigla: "AL", lado: "pn", q: 10, r: 7, visivel: true },
      { ...base, nome: "Oculto", sigla: "OC", lado: "pn", q: 12, r: 8, visivel: false },
    ]).select("id,nome"), "tokens");
    const tk = (n) => tokens.find((t) => t.nome === n)?.id;

    await admin.from("vtt_areas").insert({ id: randomUUID(), scene_id: cena, campaign_id: campanha, tipo: "esfera", origem_q: 6, origem_r: 8, raio_m: 3, visivel: true, criador_id: narrador.id });
    await admin.from("table_logs").insert([
      { campaign_id: campanha, type: "chat", visibility: "public", payload: { text: "O jammer ainda zumbe no canto do pátio.", autorNome: "Narradora Inventário", autorTipo: "narrador" }, created_by_user_id: narrador.id },
      { campaign_id: campanha, type: "chat", visibility: "public", payload: { text: "Corvo se abaixa atrás do contêiner e espera.", autorNome: "Jogador Inventário", autorTipo: "jogador" }, created_by_user_id: jogador.id },
      { campaign_id: campanha, type: "attack_resolved", visibility: "public", payload: { workflowId: randomUUID(), armaNome: "Lâmina curta", atacanteNome: "Sentinela", alvoNome: "Corvo", alvoCharacterId: personagem, acertou: true, totalAtaque: 14, totalDefesa: 9, dano: 4 } },
      { campaign_id: campanha, type: "character_state_change", visibility: "public", payload: { characterNome: "Corvo", action: "damage", resource: "pv", before: 20, after: 16 } },
    ]);

    async function cookie(email) {
      const { data, error } = await anon.auth.signInWithPassword({ email, password: SENHA });
      if (error || !data.session) throw new Error(`login ${email}: ${error?.message}`);
      return { name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 };
    }

    const cookies = { narrador: await cookie(narrador.email), jogador: await cookie(jogador.email), admin: await cookie(adm.email), publico: null };
    const vars = { ...porClasse, campanha, campanhaVazia, cena, cenaReserva, personagem, personagemNpc, narradorId: narrador.id, jogadorId: jogador.id, adminId: adm.id, tokenCorvo: tk("Corvo"), tokenSentinela: tk("Sentinela"), tokenAlvo: tk("Alvo"), tokenOculto: tk("Oculto") };
    log(`mundo montado: campanha ${campanha}`);
    return { vars, cookies, limpar };
  } catch (e) {
    await limpar();
    throw e;
  }

  async function limpar() {
    for (const id of criados.campanhas) {
      await admin.from("characters").delete().eq("campaign_id", id);
      await admin.from("campaigns").delete().eq("id", id);
    }
    for (const id of criados.usuarios) {
      await admin.from("admin_users").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id).catch(() => {});
    }
  }
}

/* ── execução de passos ───────────────────────────────────────────── */

const sub = (s, vars) => (typeof s === "string" ? s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m) : s);

async function primeiroVisivel(page, sel, nth) {
  const loc = page.locator(sel);
  if (typeof nth === "number") return loc.nth(nth);
  const n = Math.min(await loc.count(), 30);
  for (let i = 0; i < n; i++) if (await loc.nth(i).isVisible().catch(() => false)) return loc.nth(i);
  return loc.first();
}

async function executar(page, passo, vars) {
  const s = (k) => sub(passo[k], vars);
  const t = { timeout: 8000 };
  switch (passo.a) {
    case "click": return (await primeiroVisivel(page, s("sel"), passo.nth)).click({ ...t, force: !!passo.force });
    case "rclick": return (await primeiroVisivel(page, s("sel"), passo.nth)).click({ ...t, button: "right" });
    case "dblclick": return (await primeiroVisivel(page, s("sel"), passo.nth)).dblclick(t);
    case "hover": return (await primeiroVisivel(page, s("sel"), passo.nth)).hover(t);
    case "focus": await page.keyboard.press("Shift"); return (await primeiroVisivel(page, s("sel"), passo.nth)).focus(t);
    case "tab": for (let i = 0; i < (passo.vezes ?? 1); i++) await page.keyboard.press("Tab"); return;
    case "press": return page.keyboard.press(passo.tecla);
    case "fill": return (await primeiroVisivel(page, s("sel"), passo.nth)).fill(s("texto"), t);
    case "esperar": return page.waitForSelector(s("sel"), { timeout: passo.ms ?? 10000, state: "visible" });
    case "pausa": return page.waitForTimeout(passo.ms ?? 500);
    case "clicarTexto": return page.getByText(s("texto"), { exact: !!passo.exato }).first().click(t);
    case "clicarPapel": return page.getByRole(passo.papel, { name: s("nome") }).first().click(t);
    case "arrastar": {
      const de = await (await primeiroVisivel(page, s("de"))).boundingBox();
      const para = passo.para ? await (await primeiroVisivel(page, s("para"))).boundingBox() : { x: de.x + (passo.dx ?? 80), y: de.y + (passo.dy ?? 0), width: 0, height: 0 };
      await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2);
      await page.mouse.down();
      await page.mouse.move(para.x + para.width / 2, para.y + para.height / 2, { steps: 8 });
      return; // mantém o arrasto "no ar" para a foto
    }
    case "rolar": return page.mouse.wheel(0, passo.dy ?? 400);
    case "viewport": case "falharRede": case "lentoRede": return; // aplicados antes do goto
    default: throw new Error(`passo desconhecido: ${JSON.stringify(passo)}`);
  }
}

/* ── medição no elemento ──────────────────────────────────────────── */

const PROPS = ["display", "position", "width", "height", "padding", "margin", "gap", "border-radius", "border-top", "border-bottom", "background-color", "background-image", "color", "font-family", "font-size", "font-weight", "letter-spacing", "line-height", "text-transform", "box-shadow", "opacity", "cursor", "transition-duration", "transition-timing-function", "z-index", "clip-path", "outline", "transform", "backdrop-filter"];

function medirNoBrowser(el, props) {
  const cs = getComputedStyle(el);
  const estilos = {};
  for (const p of props) { const v = cs.getPropertyValue(p); estilos[p] = v.length > 160 ? v.slice(0, 160) + "…" : v; }
  const r = el.getBoundingClientRect();
  const rgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  // fundo efetivo: primeiro ancestral com fundo sólido
  let fundo = null, temImagem = false;
  for (let a = el; a; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (s.backgroundImage && s.backgroundImage !== "none") temImagem = true;
    const c = rgb(s.backgroundColor);
    if (c && c.a > 0.85) { fundo = c; break; }
  }
  // texto: o próprio elemento ou o primeiro descendente com texto direto
  let alvoTexto = el;
  if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
    alvoTexto = [...el.querySelectorAll("*")].find((d) => [...d.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) ?? el;
  }
  const corTexto = rgb(getComputedStyle(alvoTexto).color);
  let contraste = null;
  if (corTexto && fundo && (el.innerText ?? "").trim()) {
    const a = corTexto.a;
    const mix = { r: corTexto.r * a + fundo.r * (1 - a), g: corTexto.g * a + fundo.g * (1 - a), b: corTexto.b * a + fundo.b * (1 - a) };
    const l1 = lum(mix), l2 = lum(fundo);
    contraste = +((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2);
  }
  const interativo = el.matches("a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=switch],[role=slider],[tabindex]:not([tabindex='-1'])") || getComputedStyle(el).cursor === "pointer";
  const focavel = el.matches("a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex='-1'])");
  const nomeAcessivel = el.getAttribute("aria-label") ?? el.getAttribute("title") ?? (el.innerText ?? "").trim().slice(0, 60);
  // Ancestrais (do mais próximo ao <html>): classes e data-* — o espécime
  // ao vivo os recria como invólucros `display: contents`.
  const ancestrais = [];
  for (let a = el.parentElement; a; a = a.parentElement) {
    const dados = {};
    for (const at of a.attributes) if (at.name.startsWith("data-") && at.value.length < 60) dados[at.name] = at.value;
    ancestrais.push({ tag: a.tagName.toLowerCase(), classe: a.getAttribute("class") ?? "", dados });
  }
  let html = el.outerHTML.replace(/<script[\s\S]*?<\/script>/g, "");
  if (html.length > 8000) html = html.slice(0, 8000) + "<!-- truncado -->";
  return {
    estilos, html, ancestrais,
    caixa: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    a11y: {
      tag: el.tagName.toLowerCase(), role: el.getAttribute("role"), nomeAcessivel, interativo, focavel,
      alvoPequeno: interativo && (r.width < 24 || r.height < 24),
      semNome: interativo && !nomeAcessivel,
      divClicavel: interativo && !focavel && /^(div|span|li|svg|g|path)$/.test(el.tagName.toLowerCase()),
      contraste, fundoComImagem: temImagem && !fundo,
      fonteMiuda: parseFloat(getComputedStyle(alvoTexto).fontSize) < 11,
    },
  };
}

const VISUAIS = ["background-color", "background-image", "color", "border-top", "border-bottom", "box-shadow", "outline", "transform", "opacity", "text-decoration-line"];
function lerVisuais(el, props) { const cs = getComputedStyle(el); return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])); }

/* ── laço principal ───────────────────────────────────────────────── */

export async function capturar({ entradas, base, saida, so, trabalhadores = 4, log = console.log }) {
  mkdirSync(saida, { recursive: true });
  mkdirSync(join(saida, "_cenarios"), { recursive: true });
  const alvo = entradas.filter((e) => e.captura && (!so?.length || so.includes(e.id)));
  const mundo = await montarMundo(log);
  const resultados = {};
  const grupos = new Map();
  for (const e of alvo) {
    const c = e.captura;
    const chave = JSON.stringify([c.papel, c.url, c.passos ?? []]);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(e);
  }
  const fila = [...grupos.entries()];
  log(`${alvo.length} variantes em ${fila.length} cenários, ${trabalhadores} trabalhadores`);

  const browser = await chromium.launch({ headless: true });
  let feitos = 0;
  async function trabalhador(w) {
    while (fila.length) {
      const [chave, membros] = fila.shift();
      const [papel, url, passos] = JSON.parse(chave);
      const vp = passos.find((p) => p.a === "viewport");
      const ctx = await browser.newContext({ viewport: { width: vp?.w ?? 1600, height: vp?.h ?? 950 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
      await ctx.addInitScript("window.__name = (f) => f");
      // O indicador do Next em dev (o "N" no canto) não é UI do VTT.
      await ctx.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "nextjs-portal{display:none!important}"; document.head.appendChild(s); }); });
      if (mundo.cookies[papel]) await ctx.addCookies([mundo.cookies[papel]]);
      const page = await ctx.newPage();
      const errosConsole = [];
      page.on("pageerror", (e) => errosConsole.push(String(e.message).slice(0, 200)));
      const hash = createHash("sha1").update(chave).digest("hex").slice(0, 10);
      try {
        for (const p of passos.filter((p) => p.a === "falharRede")) await page.route(sub(p.padrao, mundo.vars), (r) => r.abort());
        for (const p of passos.filter((p) => p.a === "lentoRede")) await page.route(sub(p.padrao, mundo.vars), async (r) => { await new Promise((ok) => setTimeout(ok, p.ms ?? 15000)); await r.continue().catch(() => {}); });
        const destino = base + sub(url, mundo.vars);
        await page.goto(destino, { waitUntil: "load", timeout: 60000 });
        if (/^\/mesas\/\{campanha/.test(url) && !passos.some((p) => p.a === "falharRede" || p.a === "lentoRede")) await page.waitForSelector(".rv-ferramentas", { timeout: 30000 }).catch(() => {});
        await page.waitForLoadState("networkidle", { timeout: 12000 }).catch(() => {});
        await page.waitForTimeout(1200);
        let falhaPasso = null;
        for (const p of passos) {
          try { await executar(page, p, mundo.vars); await page.waitForTimeout(p.a === "pausa" ? 0 : 350); }
          catch (e) { falhaPasso = `passo ${JSON.stringify(p)}: ${String(e.message).split("\n")[0]}`; break; }
        }
        await page.waitForTimeout(500);
        const ctxPng = join(saida, "_cenarios", `${hash}.jpg`);
        await page.screenshot({ path: ctxPng, type: "jpeg", quality: 62 }).catch(() => {});
        for (const e of membros) {
          const r = { ok: false, em: new Date().toISOString(), cenario: hash, url: sub(url, mundo.vars).replace(/[0-9a-f-]{36}/g, "…") };
          try {
            if (falhaPasso) throw new Error(falhaPasso);
            const el = await primeiroVisivel(page, e.captura.seletor, e.captura.indice);
            if (!(await el.count())) throw new Error(`seletor sem correspondência: ${e.captura.seletor}`);
            if (!(await el.isVisible().catch(() => false))) throw new Error(`seletor existe mas não está visível: ${e.captura.seletor}`);
            await el.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
            const caixa = await el.boundingBox();
            if (!caixa || caixa.width < 1 || caixa.height < 1) throw new Error("elemento sem tamanho");
            const vpz = page.viewportSize();
            const pad = 6;
            const clip = { x: Math.max(0, caixa.x - pad), y: Math.max(0, caixa.y - pad) };
            clip.width = Math.min(vpz.width - clip.x, caixa.width + pad * 2);
            clip.height = Math.min(vpz.height - clip.y, caixa.height + pad * 2);
            const arq = `${e.id}.png`;
            if (clip.width > 2 && clip.height > 2) await page.screenshot({ path: join(saida, arq), clip });
            else await el.screenshot({ path: join(saida, arq) });
            const m = await el.evaluate(medirNoBrowser, PROPS);
            Object.assign(r, { ok: true, arquivo: arq, ...m });
            // sondas de estado: só em interativos, e só se não for o próprio estado da captura
            if (m.a11y.interativo && !e.captura.estado) {
              const antes = await el.evaluate(lerVisuais, VISUAIS);
              await el.hover({ timeout: 2000 }).catch(() => {});
              await page.waitForTimeout(260);
              const hov = await el.evaluate(lerVisuais, VISUAIS).catch(() => antes);
              r.hoverMuda = Object.keys(antes).filter((k) => antes[k] !== hov[k]);
              if (r.hoverMuda.length) await page.screenshot({ path: join(saida, `${e.id}--hover.png`), clip }).catch(() => {});
              await page.mouse.move(2, 2);
              await page.waitForTimeout(200);
              if (m.a11y.focavel) {
                await page.keyboard.press("Shift");
                await el.focus().catch(() => {});
                await page.waitForTimeout(220);
                const foc = await el.evaluate(lerVisuais, VISUAIS).catch(() => antes);
                r.focoMuda = Object.keys(antes).filter((k) => antes[k] !== foc[k]);
                if (r.focoMuda.length) await page.screenshot({ path: join(saida, `${e.id}--foco.png`), clip }).catch(() => {});
                await el.evaluate((x) => x.blur()).catch(() => {});
              }
            }
          } catch (err) {
            r.erro = String(err.message).split("\n")[0].slice(0, 300);
          }
          if (errosConsole.length) r.errosDaPagina = errosConsole.slice(0, 3);
          resultados[e.id] = r;
          feitos++;
        }
      } catch (err) {
        for (const e of membros) { resultados[e.id] = { ok: false, erro: `cenário: ${String(err.message).split("\n")[0]}`, em: new Date().toISOString(), cenario: hash }; feitos++; }
      } finally {
        await ctx.close().catch(() => {});
      }
      log(`[w${w}] ${feitos}/${alvo.length} — ${membros.length} em ${url} (${papel}) ${membros.filter((e) => resultados[e.id]?.ok).length} ok`);
    }
  }
  try {
    await Promise.all(Array.from({ length: trabalhadores }, (_, i) => trabalhador(i + 1)));
  } finally {
    await browser.close();
    await mundo.limpar();
    log("mundo de fixture apagado");
  }
  return resultados;
}
