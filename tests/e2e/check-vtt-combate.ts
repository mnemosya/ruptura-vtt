/**
 * O COMBATE na mesa, com narrador e jogador ao mesmo tempo:
 * a janela, PA, arrasto que gasta, menu do botão direito, relógio e volta.
 *
 * Uso: npx tsx tests/e2e/check-vtt-combate.ts   (FOTOS=<pasta> guarda telas)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { createInitialCharacter } from "../../src/lib/character/createCharacter";

import { personagemV12 } from "../fixtures/personagemV12";
loadDotenv({ path: ".env.local" });

function exigirEnv(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`${nome} ausente no .env.local`);
  return v;
}

const admin = createClient(exigirEnv("SUPABASE_URL"), exigirEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const anon = createClient(exigirEnv("SUPABASE_URL"), exigirEnv("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const SENHA = "Fixture#12345";
const PREFIXO = "zz_e2e_ao_vivo";

let passou = 0;
let falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe: string) {
  if (ok) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const criados = { usuarios: [] as string[], campanhas: [] as string[] };

async function criarConta(papel: string): Promise<{ id: string; email: string }> {
  const email = `${PREFIXO}-${papel}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel },
  });
  if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
  criados.usuarios.push(data.user.id);
  return { id: data.user.id, email };
}

async function esperarAte(cond: () => Promise<boolean>, tetoMs = 10000): Promise<number | null> {
  const t0 = Date.now();
  while (Date.now() - t0 < tetoMs) {
    if (await cond()) return Date.now() - t0;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

interface Sessao { page: Page; errosDeCanal: string[]; fechar: () => Promise<void> }

async function abrirSessao(browser: Browser, email: string, campaignId: string): Promise<Sessao> {
  const { data, error } = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await contexto.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 604800,
  }]);
  const page = await contexto.newPage();

  const errosDeCanal: string[] = [];
  const texto = (p: string | Buffer) => (typeof p === "string" ? p : Buffer.from(p).toString("utf8"));
  page.on("websocket", (ws) => {
    if (!ws.url().includes("supabase")) return;
    ws.on("framereceived", (f) => {
      const t = texto(f.payload);
      if (t.includes("Unable to subscribe") || t.includes('"status":"error"')) errosDeCanal.push(t.slice(0, 300));
    });
  });

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load" });
  await page.waitForSelector(".rv-ferramentas", { timeout: 60000 });
  await page.waitForSelector(".rv-token", { timeout: 60000 });
  return { page, errosDeCanal, fechar: () => contexto.close() };
}

async function limpar(): Promise<void> {
  // Confere o delete: antes ele falhava em silêncio e deixava a campanha
  // (e o personagem) no banco, apesar do "L (limpeza)" aprovado.
  for (const id of criados.campanhas) {
    await admin.from("characters").delete().eq("campaign_id", id);
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      const { error } = await admin.from("campaigns").delete().eq("id", id);
      if (!error) break;
      if (tentativa === 3) console.log(`AVISO: campanha ${id} não foi apagada: ${error.message}`);
      else await new Promise((r) => setTimeout(r, 1000));
    }
  }
  for (const id of criados.usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}

async function main(): Promise<void> {
  const fotos = process.env.FOTOS;
  const narrador = await criarConta("narrador");
  const jogador = await criarConta("jogador");
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_combate`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes")
    .insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const personagemId = randomUUID();
  const item = (itemSlug: string, itemNome: string, categoria: string, estado: string) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado, adquiridoEm: "2026-12-01T00:00:00Z" });
  const { error: e1 } = await admin.from("characters").insert({
    id: personagemId, campaign_id: campaignId, owner_id: jogador.id, name: "Corvo",
    payload: { ...personagemV12("Corvo"), inventario: [item("armas_pistola_pesada", "Pistola pesada", "arma", "empunhado"), item("armas_armas_corpo_a_corpo_faca", "Faca", "arma", "empunhado"), item("explosivos_granada_de_fumaca", "Granada de fumaça", "explosivo", "acesso_rapido")] },
  });
  if (e1) throw new Error(e1.message);
  await admin.from("character_controllers").insert({ character_id: personagemId, campaign_id: campaignId, user_id: jogador.id });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: personagemId, nome: "Corvo", sigla: "CO", lado: "pj", q: 5, r: 9 },
    { ...comum, character_id: null, nome: "Sentinela", sigla: "SE", lado: "pn", q: 9, r: 6 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 10, r: 10 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const estado = async () => {
    const { data } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle();
    return data?.estado as { rodada: number; janela: string; modo: string; participantes: { id: string; paGasto: number; aberto?: boolean; encerrou: boolean; reacoesGastas?: number; mov?: { sobra: number } | null }[] } | undefined;
  };
  const no = async (nome: string) => (await estado())?.participantes.find((p) => p.id === id(nome));
  const lugar = async (nome: string) => (await admin.from("vtt_tokens").select("q, r").eq("id", id(nome)).single()).data!;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(6000); j.setDefaultTimeout(6000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const token = (p: Page, nome: string) => p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first();
    const meio = async (p: Page, nome: string) => { const b = (await token(p, nome).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const metro = async (p: Page) => { const a = await meio(p, "Corvo"), b = await meio(p, "Vigia"); return (b.x - a.x) / 5.5; };

    // 1. A janela Combate.
    await n.keyboard.press("l");
    await n.waitForSelector('[data-testid="combate-comecar"]');
    await foto("1-janela", n);
    await n.locator('[data-testid="combate-comecar"]').click();
    const chegou = await esperarAte(async () => (await j.locator('[data-testid="combate-mesa"]').count()) > 0);
    registrar("1a (o combate chega ao jogador)", chegou !== null, `${chegou}ms`);

    // 2. A barra do jogador e os PA.
    await j.waitForSelector('[data-testid="combate-barra"]');
    await j.waitForSelector('[data-testid="combate-recursos"]', { timeout: 20000 });
    await foto("2-jogador", j);
    const total = await j.locator('[data-testid="combate-pa"] .pip').count();
    registrar("2a (3 PA no Ranking F)", total === 3, `${total}`);
    await j.locator('[data-testid="combate-pa"] .pip').first().click();
    const g = await esperarAte(async () => { const p = await no("Corvo"); return p?.paGasto === 1 && p.aberto === true; });
    registrar("2b (clicar num PA gasta e abre o turno)", g !== null, `${g}ms`);
    const visto = await esperarAte(async () => (await n.locator(`[data-testid="combate-placa-${id("Corvo")}"][data-aberto]`).count()) === 1);
    registrar("2c (o narrador vê o turno aberto)", visto !== null, `${visto}ms`);
    const ficha = await esperarAte(async () => ((await admin.from("characters").select("payload").eq("id", personagemId).single()).data?.payload as { estado_jogo?: { pa_gastos?: number } })?.estado_jogo?.pa_gastos === 1);
    registrar("2d (a ficha acompanha)", ficha !== null, `${ficha}ms`);
    await j.keyboard.press("Control+z");
    const v = await esperarAte(async () => { const p = await no("Corvo"); return p?.paGasto === 0 && !p.aberto; });
    registrar("2e (desfazer devolve o PA e fecha o turno)", v !== null, `${v}ms`);

    // 3. Arrastar gasta.
    const m = await metro(j), de = await meio(j, "Corvo");
    await j.mouse.move(de.x, de.y); await j.mouse.down();
    await j.mouse.move(de.x + m * 2, de.y, { steps: 6 }); await j.mouse.move(de.x + m * 4, de.y, { steps: 6 });
    await j.waitForSelector('[data-testid="combate-etiqueta-mover"]');
    await foto("3-arrasto", j);
    await j.mouse.up();
    const andou = await esperarAte(async () => { const p = await no("Corvo"); return p?.paGasto === 1 && (p.mov?.sobra ?? 0) > 0; });
    registrar("3a (arrastar gasta 1 PA e guarda a sobra)", andou !== null, JSON.stringify(await no("Corvo")));
    await j.waitForTimeout(1200);
    registrar("3b (o token andou)", (await lugar("Corvo")).q === 9, JSON.stringify(await lugar("Corvo")));
    await foto("3-sobra", j);
    await j.keyboard.press("Control+z");
    const voltou = await esperarAte(async () => (await no("Corvo"))?.paGasto === 0 && (await lugar("Corvo")).q === 5);
    registrar("3c (um desfazer volta o lugar e o PA)", voltou !== null, `${voltou}ms`);
    await j.waitForTimeout(900);

    // 4. O menu do chão.
    const c = await meio(j, "Corvo");
    await j.mouse.click(c.x + m * 2, c.y, { button: "right" });
    await j.waitForSelector('[data-testid="combate-cartao"]');
    await foto("4-chao", j);
    await j.getByTestId("combate-cartao").getByRole("button", { name: /^Correr/ }).hover();
    await foto("4-correr", j);
    await j.getByTestId("combate-cartao").getByRole("button", { name: /^Saltar/ }).click();
    const saltou = await esperarAte(async () => { const p = await no("Corvo"); return p?.paGasto === 1 && p.mov?.sobra === 0; });
    registrar("4a (Saltar curto, pelo menu, gasta e não deixa sobra)", saltou !== null, JSON.stringify(await no("Corvo")));
    await j.waitForTimeout(1300);
    registrar("4b (o token chegou)", (await lugar("Corvo")).q === 7, JSON.stringify(await lugar("Corvo")));

    // Encerrar com PA sobrando guarda; andar em seguida reabre o mesmo turno, e por isso custa 1 PA a mais (5).
    await j.locator('[data-testid="combate-encerrar-turno"]').click();
    const guardou = await esperarAte(async () => /Guardou PA/.test((await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).getAttribute("aria-label")) ?? ""));
    registrar("4c (encerrar com PA sobrando: a placa diz Guardou PA)", guardou !== null && (await no("Corvo"))?.encerrou === false, ""); await j.waitForTimeout(600); await foto("4-guardou", j);

    // 5. O menu do próprio token, com Enter, e o movimento armado.
    await j.mouse.click(c.x, c.y - m * 3);
    await j.keyboard.press("Enter");
    await j.waitForSelector('[data-testid="combate-cartao"]');
    await foto("5-voce", j);
    await j.getByTestId("combate-cartao").getByRole("button", { name: "Andar" }).click();
    const d = await meio(j, "Corvo");
    await j.mouse.move(d.x - m * 2, d.y, { steps: 5 });
    await j.waitForSelector('[data-testid="combate-etiqueta-mover"]');
    await foto("5-armado", j);
    await j.mouse.click(d.x - m * 2, d.y);
    const segundo = await esperarAte(async () => (await no("Corvo"))?.paGasto === 3);
    registrar("5 (o segundo deslocamento custa 1 PA a mais)", segundo !== null, JSON.stringify(await no("Corvo")));
    await j.waitForTimeout(1200);

    // 6. Alvo, encerrar, fragmentar, ferramentas.
    const s = await meio(j, "Sentinela");
    await j.mouse.click(s.x, s.y, { button: "right" });
    await j.waitForSelector('[data-testid="combate-cartao"]');
    await foto("6-alvo", j);
    await j.keyboard.press("Escape");
    registrar("6a (Esc fecha o menu)", (await j.locator('[data-testid="combate-cartao"]').count()) === 0, "");
    // Os atalhos e o menu abrem a ação já escolhida.
    registrar("6e (a barra traz o que está na mão e no Acesso Rápido)", (await j.locator('[data-testid^="combate-atalho-"]').count()) === 3, `${await j.locator('[data-testid^="combate-atalho-"]').count()}`);
    const acesa = (n: number) => esperarAte(async () => (await j.locator(`[data-testid="combate-atalho-${n}"]`).getAttribute("aria-pressed")) === "true");
    await j.locator('[data-testid="combate-atalho-1"]').click();
    registrar("6f (clicar no atalho deixa a arma pronta)", (await acesa(1)) !== null, "");
    await foto("6-atalho", j);
    const apagada = (n: number) => esperarAte(async () => (await j.locator(`[data-testid="combate-atalho-${n}"]`).getAttribute("aria-pressed")) === "false", 3000);
    await j.locator('[data-testid="combate-atalho-1"]').click();
    registrar("6k (clicar de novo no atalho cancela)", (await apagada(1)) !== null, "");
    await j.keyboard.press("1"); const pelaTecla = await acesa(1); await j.keyboard.press("1");
    registrar("6l (a mesma tecla de novo cancela)", pelaTecla !== null && (await apagada(1)) !== null, "");
    await j.locator('[data-testid="combate-atalho-1"]').click(); await acesa(1);
    await j.mouse.click(s.x, s.y); await j.waitForSelector('[data-testid="combate-cartao"]');
    const noCartao = await acesa(1);
    await j.locator('[data-testid="combate-atalho-1"]').click(); await j.waitForTimeout(400);
    registrar("6m (com o cartão do ataque aberto, clicar no atalho fecha tudo)", noCartao !== null && (await apagada(1)) !== null && (await j.locator('[data-testid="combate-cartao"]').count()) === 0, "");
    await j.locator('[data-testid="combate-atalho-1"]').click(); await acesa(1); await j.locator('[data-testid="combate-atalho-2"]').click();
    registrar("6n (clicar em outro atalho troca a arma)", (await acesa(2)) !== null && (await apagada(1)) !== null, "");
    await j.keyboard.press("Escape");
    await j.keyboard.press("2");
    registrar("6g (a tecla 2 deixa a segunda pronta)", (await acesa(2)) !== null, "");
    await j.keyboard.press("Escape");
    await j.mouse.click(s.x, s.y, { button: "right" });
    await j.getByTestId("combate-cartao").locator(".atk", { hasText: "Pistola pesada" }).click();
    registrar("6h (escolher a arma no menu do alvo oferece Atacar)", (await esperarAte(async () => j.locator('[data-testid="combate-atacar"]').isVisible())) !== null, "");
    await foto("6-atacar", j);
    await j.keyboard.press("Escape"); await j.keyboard.press("Escape");
    await j.mouse.click(s.x, s.y, { button: "right" });
    await j.waitForSelector('[data-testid="combate-cartao"]');
    await j.mouse.click(s.x, s.y, { button: "right" });
    registrar("6i (outro clique direito no mesmo lugar fecha o cartão: o token dos outros não tem mais nada a abrir)", (await esperarAte(async () => (await j.locator('[data-testid="combate-cartao"]').count()) === 0)) !== null, "");
    await j.keyboard.press("Escape");
    await j.locator('[data-testid="combate-ferramentas"]').click();
    await foto("6-ferramentas", j);
    registrar("6b (Ferramentas abre a barra de sempre)", await j.locator(".rv-ferramentas").isVisible(), "");
    await j.locator('[data-testid="combate-ferramentas"]').click();
    const faixaDeAreas = j.locator('[data-testid="painel-areas"]');
    for (const [saida, fechar] of [
      ["o botão Ferramentas", () => j.locator('[data-testid="combate-ferramentas"]').click()],
      ["Esc", () => j.keyboard.press("Escape")],
    ] as const) {
      await j.keyboard.press("a");
      const abriu = (await esperarAte(async () => faixaDeAreas.isVisible(), 3000)) !== null;
      await fechar();
      const fechou = (await esperarAte(async () => (await faixaDeAreas.count()) === 0, 3000)) !== null;
      registrar(`6j (${saida} fecha a faixa de Áreas)`, abriu && fechou, `abriu ${abriu}, fechou ${fechou}`);
    }
    await j.locator('[data-testid="combate-reacoes"] .rea').first().click();
    const re = await esperarAte(async () => (await no("Corvo"))?.reacoesGastas === 1);
    registrar("6c (gastar Reação)", re !== null, `${re}ms`);
    await j.locator('[data-testid="combate-encerrar-turno"]').click();
    const enc = await esperarAte(async () => { const p = await no("Corvo"); return p?.encerrou === true && !p.aberto; });
    registrar("6d (sem PA, encerrar termina a vez)", enc !== null, `${enc}ms`);

    // 7. O narrador com um PN e o relógio.
    await foto("7-narrador", n);
    await n.locator(`[data-testid="combate-placa-${id("Vigia")}"]`).click();
    await n.waitForSelector('[data-testid="combate-barra"]');
    await n.waitForTimeout(900);
    await foto("7-pn", n);
    const vigia = await meio(n, "Vigia");
    await n.mouse.click(vigia.x, vigia.y, { button: "right" });
    await n.waitForSelector('[data-testid="combate-cartao"]');
    const defesas = n.getByRole("group", { name: "Defesa automática" }).getByRole("button");
    const larguras = await defesas.evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().width)));
    registrar("7c (a Defesa automática divide a linha por igual)", larguras.length >= 2 && Math.max(...larguras) - Math.min(...larguras) <= 1, larguras.join(", "));
    await foto("7-voce-pn", n);
    await n.keyboard.press("Escape");
    await n.locator('[data-testid="combate-avancar"]').click();
    const lentos = await esperarAte(async () => ((await j.locator('[data-testid="combate-janela"]').textContent()) ?? "").includes("Lentos"));
    registrar("7a (passar para os lentos chega ao jogador)", lentos !== null, `${lentos}ms`);
    await n.locator('[data-testid="combate-avancar"]').click();
    const r2 = await esperarAte(async () => { const e = await estado(); return e?.rodada === 2 && e.participantes.every((p) => p.paGasto === 0 && !p.encerrou && !p.reacoesGastas); });
    registrar("7b (a rodada nova devolve PA e Reações)", r2 !== null, `${r2}ms`);
    await n.waitForTimeout(1500);
    await n.locator('[data-testid="combate-voltar"]').click();
    const r1 = await esperarAte(async () => { const e = await estado(); return e?.rodada === 1 && e.participantes.some((p) => p.paGasto === 3); });
    registrar("7c (o narrador volta a rodada)", r1 !== null, `${r1}ms`);

    // 8. Mudança na ficha entra na barra.
    await n.locator('[data-testid="combate-avancar"]').click();
    await esperarAte(async () => (await estado())?.rodada === 2);
    await n.waitForTimeout(2500);
    const { data: atual } = await admin.from("characters").select("payload").eq("id", personagemId).single();
    const pl = atual!.payload as { estado_jogo?: Record<string, unknown> };
    await admin.from("characters").update({ payload: { ...pl, estado_jogo: { ...pl.estado_jogo, pa_gastos: 2 } } }).eq("id", personagemId);
    const sinc = await esperarAte(async () => { const p = await no("Corvo"); return p?.paGasto === 2 && p.aberto === true; });
    registrar("8 (PA gasto pela ficha aparece no combate)", sinc !== null, `${sinc}ms`);

    // 9. Trégua e encerrar.
    await n.keyboard.press("Escape");
    const abrir = async () => { if ((await n.locator('[data-testid="combate-janela-narrador"]').count()) === 0) await n.keyboard.press("l"); await n.waitForSelector('[data-testid="combate-janela-narrador"]'); };
    await abrir();
    await n.locator('[data-testid="combate-tregua"]').click();
    const tr = await esperarAte(async () => (await estado())?.modo === "tregua");
    registrar("9a (trégua)", tr !== null, `${tr}ms`);
    await foto("9-tregua", n);
    await n.locator('[data-testid="combate-encerrar"]').click();
    const fim = await esperarAte(async () => (await j.locator('[data-testid="combate-mesa"]').count()) === 0);
    registrar("9b (encerrar some dos dois)", fim !== null, `${fim}ms`);

    registrar("10 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 3).join(" | ") || "nenhum");
  } catch (e) {
    if (fotos) { await N?.page.screenshot({ path: `${fotos}/erro-n.png` }).catch(() => {}); await J?.page.screenshot({ path: `${fotos}/erro-j.png` }).catch(() => {}); }
    console.error(errosDePagina.slice(0, 5).join("\n"));
    throw e;
  } finally {
    await N?.fechar();
    await J?.fechar();
    await browser.close();
    await limpar();
  }
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error("\ncheck-vtt-combate FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
