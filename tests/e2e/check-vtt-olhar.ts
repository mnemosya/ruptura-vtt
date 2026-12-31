/**
 * O OLHAR GIRA AOS POUCOS: na mão, ao soltar, ao desfazer e na tela de quem
 * assiste. Mede o ângulo desenhado, quadro a quadro.
 *
 * Uso: npx tsx tests/e2e/check-vtt-olhar.ts   (FOTOS=<pasta> guarda telas;
 * SEM_GRADE=1 mede a cena sem grade, em que o olhar aceita qualquer ângulo)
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

async function main(): Promise<void> {
  const fotos = process.env.FOTOS;
  const narrador = await criarConta("narrador"), jogador = await criarConta("jogador");
  const campaignId = randomUUID(), personagemId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_olhar`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18, ...(process.env.SEM_GRADE ? { camadas: { grade: { visivel: false, bloqueada: false } } } : {}) }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string) => ({ id: randomUUID(), itemSlug, itemNome, categoria: "arma", quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z" });
  const { error: e1 } = await admin.from("characters").insert({
    id: personagemId, campaign_id: campaignId, owner_id: jogador.id, name: "Corvo",
    payload: { ...personagemV12("Corvo"), inventario: [item("armas_armas_corpo_a_corpo_faca", "Faca")] },
  });
  if (e1) throw new Error(e1.message);
  await admin.from("character_controllers").insert({ character_id: personagemId, campaign_id: campaignId, user_id: jogador.id });
  // Corvo no meio. Vigia olha para a direita e Sentinela para a esquerda: os dois de costas para ele. Batedor olha para ele.
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: personagemId, nome: "Corvo", sigla: "CO", lado: "pj", q: 9, r: 9, direcao: 2 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 10, r: 9, direcao: 0 },
    { ...comum, character_id: null, nome: "Sentinela", sigla: "SE", lado: "pn", q: 8, r: 9, direcao: 3 },
    { ...comum, character_id: null, nome: "Batedor", sigla: "BA", lado: "pn", q: 9, r: 10, direcao: 2 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const linha = async (nome: string) => (await admin.from("vtt_tokens").select("q, r, direcao, revision").eq("id", id(nome)).single()).data!;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.setDefaultTimeout(6000);
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const caixa = async (nome: string) => (await j.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!;
    const meio = async (nome: string) => { const b = await caixa(nome); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const naTela = async () => n.locator(`.rv-token[data-token-id="${id("Batedor")}"]`).first().boundingBox();
    const passo = (await meio("Vigia")).x - (await meio("Corvo")).x;
    await n.waitForTimeout(1200);
    const gravar = (p: Page) => p.evaluate((tid) => {
      const w = window as unknown as { giro?: { t: number; g: number; mao: boolean }[]; gravando?: boolean };
      w.giro = []; w.gravando = true;
      // `function` com nome dentro de `evaluate` ganha um `__name` do tsx que a página não tem.
      const laco = { passo() {
        const naMao = document.querySelector(".rv-mao .rv-token-olhar"), el = naMao ?? document.querySelector(`.rv-token[data-token-id="${tid}"] .rv-token-olhar`);
        const m = el?.getAttribute("transform")?.match(/rotate\(([-\d.eE+]+)\)/);
        if (m) w.giro!.push({ t: performance.now(), g: Number(m[1]), mao: !!naMao });
        if (w.gravando) requestAnimationFrame(laco.passo);
      } };
      requestAnimationFrame(laco.passo);
    }, id("Batedor"));
    type Quadro = { t: number; g: number; mao: boolean };
    const parar = (p: Page) => p.evaluate(() => { const w = window as unknown as { giro: Quadro[]; gravando: boolean }; w.gravando = false; return w.giro; }) as Promise<Quadro[]>;
    const volta = (a: number, b: number) => Math.abs(((((b - a + 180) % 360) + 360) % 360) - 180);
    /** O maior pulo entre dois quadros, quantos ângulos do meio apareceram e onde parou. */
    const ler = (q: Quadro[]) => {
      let pulo = 0; const meios = new Set<number>();
      for (let i = 1; i < q.length; i++) { const d = volta(q[i - 1].g, q[i].g); pulo = Math.max(pulo, d / Math.max(1, (q[i].t - q[i - 1].t) / 16.7)); if (volta(q[i].g, Math.round(q[i].g / 60) * 60) > 1) meios.add(Math.round(q[i].g)); }
      return { pulo: Math.round(pulo), meios: meios.size, fim: Math.round(q.at(-1)?.g ?? -1) % 360, quadros: q.length };
    };
    const livre = !!process.env.SEM_GRADE;
    const suave = (r: ReturnType<typeof ler>, ate: number, erro = 1) => r.pulo <= 32 && r.meios >= 4 && volta(r.fim, ate) <= erro;
    const andarMao = async (de: { x: number; y: number }, ate: { x: number; y: number }) => { for (let i = 1; i <= 14; i++) { await n.mouse.move(de.x + (ate.x - de.x) * i / 14, de.y + (ate.y - de.y) * i / 14); await n.waitForTimeout(25); } };
    const c0 = (await naTela())!, p0 = { x: c0.x + c0.width / 2, y: c0.y + c0.height / 2 }, p1 = { x: p0.x + passo * 3, y: p0.y }, p2 = livre ? { x: p1.x + passo * 2.5, y: p1.y + passo * 2 } : { x: p1.x + passo * 1.5, y: p1.y + passo * 2.6 };
    const fim = livre ? Math.atan2(2, 2.5) * 180 / Math.PI : 60, folga = livre ? 3 : 1;
    await gravar(n); await gravar(j);
    await n.mouse.move(p0.x, p0.y); await n.mouse.down(); await andarMao(p0, p1); await n.waitForTimeout(350);
    const naMao1 = ler((await n.evaluate(() => (window as unknown as { giro: Quadro[] }).giro)) as Quadro[]);
    registrar("1 (na mão, o olhar gira aos poucos até a direita)", suave(naMao1, 0), JSON.stringify(naMao1));
    if (fotos) await n.screenshot({ path: `${fotos}/6-na-mao.png` });
    await andarMao(p1, p2);
    const naOutra = async () => ler((await j.evaluate(() => (window as unknown as { giro: Quadro[] }).giro)) as Quadro[]);
    await esperarAte(async () => volta((await naOutra()).fim, fim) <= folga, 3500);
    const vendo = await naOutra();
    registrar("2 (quem assiste vê o mesmo giro, antes de soltar)", suave(vendo, fim, folga), JSON.stringify(vendo));
    await n.mouse.up(); await n.waitForTimeout(1800);
    const tudo = await parar(n), corte = tudo.findIndex((q, i) => i > 0 && tudo[i - 1].mao && !q.mao), tudoJ = await parar(j);
    registrar("3 (ao soltar, segue do ângulo em que estava)", corte > 0 && volta(tudo[corte - 1].g, tudo[corte].g) <= 32 && suave(ler(tudo), fim, folga), JSON.stringify([tudo[corte - 1]?.g, tudo[corte]?.g, ler(tudo)]));
    const depois = tudoJ.slice(Math.max(0, tudoJ.length - 90));
    registrar("4 (na outra tela, soltar não vira para trás)", depois.every((q) => volta(q.g, fim) <= folga), JSON.stringify(ler(tudoJ)));
    registrar("5 (o banco guarda o mesmo olhar)", (await esperarAte(async () => volta(360 - (await linha("Batedor")).direcao * 60, fim) <= folga)) !== null, JSON.stringify(await linha("Batedor")));
    await gravar(n); await gravar(j); await n.keyboard.press("Control+z"); await n.waitForTimeout(2500);
    const [dn, dj] = [ler(await parar(n)), ler(await parar(j))];
    registrar("6 (desfazer gira de volta, nas duas telas)", suave(dn, 240) && suave(dj, 240), JSON.stringify([dn, dj]));
    // Pegar e devolver ao mesmo lugar.
    await gravar(n); await n.mouse.move(p0.x, p0.y); await n.mouse.down(); await andarMao(p0, p1); await n.keyboard.press("Escape"); await n.mouse.up(); await n.waitForTimeout(900);
    const esc = ler(await parar(n));
    registrar("7 (Esc devolve o token e o olhar)", suave(esc, 240) && (await linha("Batedor")).direcao === 2, JSON.stringify(esc));
    // O Batedor voltou a olhar para o Corvo, encostado nele: a alça de girar não pode cobrir o Corvo.
    await n.mouse.click(p0.x, p0.y); await n.waitForTimeout(500); await n.keyboard.press("Escape");
    const selecionado = async (nome: string) => /\bis-sel\b/.test((await n.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().getAttribute("class")) ?? "");
    if (!(await selecionado("Batedor"))) { await n.mouse.click(p0.x, p0.y); await n.waitForTimeout(500); }
    const toque = (await n.locator(".rv-token-alca-rotacao-toque").first().boundingBox())!, alca = { x: toque.x + toque.width / 2, y: toque.y + toque.height / 2 };
    const co = (await n.locator(`.rv-token[data-token-id="${id("Corvo")}"]`).first().boundingBox())!, noCorvo = { x: co.x + co.width / 2, y: co.y + co.height / 2 };
    if (fotos) await n.screenshot({ path: `${fotos}/7-alca.png` });
    registrar("8 (com alguém na frente, a alça vai para o lado livre)", Math.hypot(alca.x - noCorvo.x, alca.y - noCorvo.y) > toque.width, JSON.stringify([alca, noCorvo]));
    // Um sexto de volta com a mão: o token vira o mesmo tanto, sem pular para onde a alça está.
    const d0 = (await n.locator(`.rv-token[data-token-id="${id("Batedor")}"] [data-token-disco]`).first().boundingBox())!, eixo = { x: d0.x + d0.width / 2, y: d0.y + d0.height / 2 };
    const sexto = Math.PI / 3, vx = alca.x - eixo.x, vy = alca.y - eixo.y;
    await n.mouse.move(alca.x, alca.y); await n.mouse.down();
    for (let i = 1; i <= 8; i++) await n.mouse.move(eixo.x + vx * Math.cos(sexto * i / 8) - vy * Math.sin(sexto * i / 8), eixo.y + vx * Math.sin(sexto * i / 8) + vy * Math.cos(sexto * i / 8));
    await n.mouse.up();
    registrar("9 (e gira o token o mesmo tanto que a mão)", (await esperarAte(async () => Math.abs((await linha("Batedor")).direcao - 1) < 0.06)) !== null, JSON.stringify(await linha("Batedor")));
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
  console.error("\ncheck-vtt-olhar FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
