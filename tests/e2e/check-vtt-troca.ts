/**
 * A TROCA de ataque e defesa, com narrador e jogador ao mesmo tempo: o cartão
 * de ataque, o Dado de Sobrecarga, a defesa automática e o Liberar, a Região,
 * o dano, a defesa do jogador, a Rajada dividida e a Liberação automática.
 *
 * Uso: npx tsx tests/e2e/check-vtt-troca.ts   (FOTOS=<pasta> guarda telas)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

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
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 }, ...(process.env.CALMO ? { reducedMotion: "reduce" as const } : {}) });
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

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".rv-ferramentas", { timeout: 30000 });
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

type Linha = { type: string; visibility: string; payload: Record<string, unknown> };

async function main(): Promise<void> {
  const fotos = process.env.FOTOS;
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_troca`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { balistica: 3, reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [metralhadora(), item("armas_armas_corpo_a_corpo_faca", "Faca", "arma")] });
  const bentoId = await ficha("Bento", jogador.id, { pericias: { reflexos: 3 }, inventario: [item("armaduras_e_escudos_escudo_tatico_leve", "Escudo tático leve", "escudo", { equipadoDefensivo: true, equipamentoSlot: "escudo" })] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 60 }, pericias: { balistica: 3, reflexos: 1 }, inventario: [metralhadora()] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 6, r: 10 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 11, r: 9 },
    { ...comum, character_id: null, nome: "Capanga", sigla: "CA", lado: "pn", q: 5, r: 9 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  const pv = async (characterId: string) => ((await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as { recursos_atuais: { pv: number } }).recursos_atuais.pv;
  const no = async (nome: string) => {
    const { data } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle();
    return (data?.estado as { participantes: { id: string; paGasto: number; reacoesGastas?: number }[] } | undefined)?.participantes.find((p) => p.id === id(nome));
  };

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", ...(process.env.P3 ? ["--force-color-profile=display-p3-d65"] : [])] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(9000); j.setDefaultTimeout(9000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    // TEMPOS=1 mostra quanto cada passo levou no servidor e quando chegou aos outros.
    const t0 = Date.now(), anotar = (o: string) => { if (process.env.TEMPOS) console.log(`   ${((Date.now() - t0) / 1000).toFixed(1)}s ${o}`); };
    if (process.env.TEMPOS) for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("requestfinished", (r) => { if (r.method() === "POST" && r.headers()["next-action"]) anotar(`${quem} ${r.headers()["next-action"].slice(0, 6)} ${Math.round(r.timing().responseEnd)}ms ${(r.postData() ?? "").slice(0, 60)}`); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const espera = async (p: Page, fase: string, teto = 15000) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto);
    /** Aperta, segura e solta: é assim que se rola. */
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const fecharJanela = () => t(n, "combate-janela-narrador").getByRole("button", { name: "Fechar" }).click();
    const abrirAlvo = async (p: Page, nome: string) => { const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await p.waitForSelector('[data-testid="combate-cartao"]'); };
    const arma = (p: Page, nome: RegExp) => t(p, "combate-cartao").locator(".atk", { hasText: nome });

    await n.keyboard.press("l");
    await n.locator('[data-testid="combate-comecar"]').click();
    await j.waitForSelector('[data-testid="combate-barra"]');
    // Começar fecha a janela: só depois disso o atalho a abre de novo.
    await t(n, "combate-chave-defesa").or(t(n, "combate-comecar")).first().waitFor({ state: "hidden" });
    await n.waitForTimeout(300);
    await n.keyboard.press("l");
    await t(n, "combate-chave-defesa").waitFor();
    await foto("0-janela", n);
    registrar("0 (as duas chaves, com a defesa ligada)", (await t(n, "combate-chave-defesa").getAttribute("aria-pressed")) === "true" && (await t(n, "combate-chave-liberacao").getAttribute("aria-pressed")) === "false", "");
    await fecharJanela();
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(900);

    // 1. O cartão de ataque.
    await abrirAlvo(j, "Sentinela");
    await foto("1-lista", j);
    await arma(j, /Metralhadora/).click();
    await foto("1-escolhida", j);
    await t(j, "combate-ajustar").click();
    await foto("1-ajuste", j);
    await t(j, "combate-ajustar").click();
    await t(j, "combate-rajada").click();
    await foto("1-rajada", j);
    await t(j, "combate-rajada").click();
    registrar("1a (escolhida a arma, sobra só ela e o Atacar)", (await t(j, "combate-cartao").locator(".atk").count()) === 1 && await t(j, "combate-atacar").isVisible(), "");

    // 2. Atacar, com os dados na mão, e o Dado de Sobrecarga.
    const b = (await t(j, "combate-atacar").boundingBox())!;
    await j.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await j.mouse.down();
    const mao = (p: Page) => p.locator('[data-testid="arena-da-mao"][data-fase="na-mao"]').count();
    registrar("2c (segurar tira os dados da mão nas duas telas)", (await esperarAte(async () => (await mao(j)) > 0 && (await mao(n)) > 0, 3000)) !== null, `${await mao(j)} ${await mao(n)}`);
    await j.keyboard.press("Escape");
    registrar("2d (Esc guarda os dados, sem gastar nada)", (await esperarAte(async () => (await mao(j)) + (await mao(n)) === 0, 2000)) !== null && (await no("Corvo"))?.paGasto === 0 && await t(j, "combate-atacar").isVisible(), "");
    await j.mouse.up();
    await j.waitForTimeout(300);
    /** Uma foto atrás da outra, sem esperar: é o movimento que se quer ver. */
    const quadro = async (nome: string) => { if (fotos) await Promise.all([j.screenshot({ path: `${fotos}/${nome}-j.png` }), n.screenshot({ path: `${fotos}/${nome}-n.png` })]); };
    await j.mouse.down();
    await j.waitForTimeout(900); await quadro("q1-metade");
    await j.waitForTimeout(1200); await quadro("q2-cheio");
    await j.mouse.up();
    for (let i = 3; i < 8; i++) await quadro(`q${i}-solto`);
    registrar("2a (o ataque chega à mesa e pede o Dado de Sobrecarga)", (await espera(j, "sobrecarga")) !== null && (await espera(n, "sobrecarga")) !== null, "");
    registrar("2b (gastou 2 PA)", (await no("Corvo"))?.paGasto === 2, JSON.stringify(await no("Corvo")));
    await foto("2-sobrecarga", j); await foto("2-sobrecarga-narrador", n);

    // A faixa se arrasta por qualquer ponto livre e lembra o lugar na troca seguinte.
    const caixa = async () => (await faixa(n).boundingBox())!;
    const arrastar = async (dx: number, dy: number) => {
      const b = await caixa(), x = b.x + b.width / 2, y = b.y + 60;
      await n.mouse.move(x, y); await n.mouse.down(); await n.mouse.move(x + dx, y + dy, { steps: 8 }); await n.mouse.up();
    };
    const nasceu = await caixa();
    await arrastar(-90, -260);
    const levada = await caixa();
    registrar("2e (a faixa vai com o ponteiro)", Math.abs(levada.x - nasceu.x + 90) < 2 && Math.abs(levada.y - nasceu.y + 260) < 2, JSON.stringify([nasceu, levada]));
    await foto("2-arrastada", n);
    await arrastar(-3000, -3000);
    const presa = await caixa();
    registrar("2f (não sai da mesa)", presa.x >= 0 && presa.y >= 0, JSON.stringify(presa));
    await t(j, "troca-sobrecarga").click();

    // 3. O PN rola a própria defesa e só o narrador vê.
    const conferir = await esperarAte(async () => (await t(n, "troca-liberar").count()) > 0, 15000);
    registrar("3a (a defesa automática espera o narrador)", conferir !== null, `${conferir}ms`);
    await foto("3-confere", n); await foto("3-aguardando", j);
    registrar("3b (o jogador não vê a defesa)", ((await faixa(j).textContent()) ?? "").includes("Aguardando o narrador"), (await faixa(j).textContent()) ?? "");
    const propostas = (await logs()).filter((l) => l.type === "attack_defense_proposed");
    registrar("3c (a proposta é só do narrador)", propostas.length === 1 && propostas[0].visibility === "gm", propostas.map((l) => l.visibility).join());
    await t(n, "troca-reacao").click();
    await foto("3-sem-reacao", n);
    await t(n, "troca-liberar").click();
    const livre = await esperarAte(async () => (await faixa(j, "regiao").count()) + (await faixa(j, "fim").count()) > 0, 20000);
    registrar("3d (liberado, o jogador vê o resultado)", livre !== null, `${livre}ms`);
    registrar("3e (sem Usar Reação, a Reação do PN não é gasta)", !(await no("Sentinela"))?.reacoesGastas, JSON.stringify(await no("Sentinela")));

    // 4. A Região e o dano. O ataque soma 6 contra no máximo 9 da defesa: quase sempre acerta.
    if ((await faixa(j, "regiao").count()) > 0) {
      await foto("4-regiao", j); await foto("4-regiao-narrador", n);
      const antes = await pv(sentinelaId);
      await rolar(j, t(j, "troca-regiao-tronco"));
      registrar("4a (o dano entra sozinho)", (await espera(j, "fim", 20000)) !== null, "");
      await foto("4-fim", j); await foto("4-fim-narrador", n);
      const depois = await pv(sentinelaId);
      // A proteção pode zerar um golpe fraco: aí o PV fica e não há o que desfazer.
      const nada = /(^|\D)0de dano/.test((await faixa(j).textContent()) ?? "");
      registrar("4b (o PV caiu)", nada ? depois === antes : depois < antes, `${antes} → ${depois}`);
      registrar("4c (o jogador não vê o PV do PN)", !((await faixa(j).textContent()) ?? "").includes("PV"), (await faixa(j).textContent()) ?? "");
      if (!nada) await t(n, "troca-desfazer").click();
      registrar("4d (o narrador desfaz)", (await esperarAte(async () => (await pv(sentinelaId)) === antes)) !== null, `${await pv(sentinelaId)}`);
    } else console.log("(o PN escapou: sem Região desta vez)");

    // 5. O PN ataca; o jogador defende.
    await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click();
    await n.waitForTimeout(900);
    await abrirAlvo(n, "Corvo");
    await arma(n, /Metralhadora/).click();
    await rolar(n, t(n, "combate-atacar"));
    await n.waitForTimeout(500);
    const outra = await caixa();
    registrar("5a0 (a faixa da troca seguinte nasce onde ele deixou)", Math.abs(outra.x - presa.x) < 2 && Math.abs(outra.y - presa.y) < 2, JSON.stringify(outra));
    await n.mouse.dblclick(outra.x + outra.width / 2, outra.y + 60);
    registrar("5a1 (dois cliques devolvem ao centro)", Math.abs((await caixa()).x - nasceu.x) < 2, JSON.stringify(await caixa()));
    registrar("5a (o ataque do PN pede a defesa ao jogador)", (await esperarAte(async () => (await t(j, "troca-esquivar").count()) > 0, 15000)) !== null, "");
    await j.waitForTimeout(600);
    await foto("5-defesa", j); await foto("5-defesa-narrador", n);
    registrar("5b (o aliado com escudo pode bloquear)", (await t(j, "troca-proteger").count()) === 1, `${await t(j, "troca-proteger").count()}`);
    await rolar(j, t(j, "troca-esquivar"));
    const respondeu = await esperarAte(async () => (await faixa(n, "regiao").count()) + (await faixa(n, "fim").count()) > 0, 15000);
    registrar("5c (a defesa chega ao narrador)", respondeu !== null, `${respondeu}ms`);
    registrar("5d (a defesa gastou a Reação)", (await no("Corvo"))?.reacoesGastas === 1, JSON.stringify(await no("Corvo")));
    if ((await faixa(n, "regiao").count()) > 0) { await rolar(n, t(n, "troca-regiao-tronco")); registrar("5e (o dano do PN entra)", (await espera(j, "fim", 20000)) !== null, ""); await foto("5-fim", j); }

    // 6. Rajada dividida, com a Liberação automática.
    await n.keyboard.press("Escape");
    if ((await t(n, "combate-janela-narrador").count()) === 0) await n.keyboard.press("l");
    await t(n, "combate-chave-liberacao").click();
    await n.waitForTimeout(800);
    await fecharJanela();
    await abrirAlvo(j, "Sentinela");
    await arma(j, /Metralhadora/).click();
    await t(j, "combate-rajada").click();
    await t(j, "combate-cartao").locator(".rjd button", { hasText: "Vigia" }).click();
    await foto("6-dividida", j);
    await rolar(j, t(j, "combate-atacar"));
    await espera(j, "sobrecarga");
    await foto("6-sobrecarga", j);
    await t(j, "troca-ficar").click();
    const direto = await esperarAte(async () => (await faixa(j, "regiao").count()) + (await faixa(j, "fim").count()) > 0, 20000);
    registrar("6a (com a Liberação automática vai direto)", direto !== null, `${direto}ms`);
    await foto("6-varios", j); await foto("6-varios-narrador", n);
    if ((await t(j, "troca-rolar-dano").count()) > 0) { await rolar(j, t(j, "troca-rolar-dano")); registrar("6b (um clique rola o dano de todos)", (await espera(j, "fim", 20000)) !== null, ""); await foto("6-fim", j); }

    // 7. O atalho espera o alvo.
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(500);
    await j.keyboard.press("1");
    const s = await meio(j, "Vigia");
    await j.mouse.move(s.x - 40, s.y, { steps: 3 }); await j.mouse.move(s.x, s.y, { steps: 4 });
    await foto("7-mirando", j);
    await j.mouse.click(s.x, s.y);
    registrar("7 (o atalho espera o alvo e abre a arma escolhida)", (await esperarAte(async () => (await t(j, "combate-atacar").count()) > 0)) !== null, "");

    // 7b. Desarmado: Corpo sem dado, e no crítico 1d4 que cai na mesa dos dois.
    await j.keyboard.press("Escape");
    await abrirAlvo(j, "Capanga");
    await arma(j, /Desarmado/).click();
    await t(j, "combate-ajustar").click();
    for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
    await rolar(j, t(j, "combate-atacar"));
    await t(j, "troca-ficar").click({ timeout: 15000 });
    await t(j, "troca-regiao-cabeca").waitFor({ timeout: 20000 });
    await j.waitForTimeout(3500);
    const arenas = (p: Page) => p.locator('[data-testid="physics-dice-arena"], [data-testid="arena-da-mao"]').count();
    const vazia = (await arenas(j)) === 0;
    await rolar(j, t(j, "troca-regiao-cabeca"));
    const nosDois = await esperarAte(async () => (await arenas(j)) > 0 && (await arenas(n)) > 0, 6000);
    await foto("7-desarmado", j);
    await espera(j, "fim", 15000);
    const golpe = (await logs()).filter((l) => l.type === "attack_resolved").at(-1)!.payload as { dano: number; dadosDano: number[] };
    registrar("7b (o d4 do crítico desarmado cai na mesa dos dois)", vazia && nosDois !== null && golpe.dadosDano.length === 1 && golpe.dano === 3 + golpe.dadosDano[0], `${vazia} ${nosDois}ms ${JSON.stringify(golpe.dadosDano)} = ${golpe.dano}`);

    registrar("8 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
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
  console.error("\ncheck-vtt-troca FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
