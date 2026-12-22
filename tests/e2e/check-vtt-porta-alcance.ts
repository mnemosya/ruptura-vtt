/**
 * Porta usada logo depois de andar: espera o movimento ser gravado, e o ícone
 * não rouba o arrasto do token que está embaixo dele.
 *
 * Uso: npx tsx tests/e2e/check-vtt-porta-alcance.ts (servidor dev em localhost:3000).
 */
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { hexParaPixel } from "../../src/lib/vtt/hex";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), personagem = randomUUID(), tok = randomUUID(), parede = randomUUID();
const usuarios: string[] = [];
const TAM = 26;
const browser = await chromium.launch({ headless: true });
let falhas = 0;
function ok(cond: boolean, nome: string, detalhe = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`);
}
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `porta-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: nome } });
  if (r.error) throw r.error;
  usuarios.push(r.data.user!.id);
  const sess = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password });
  if (sess.error) throw sess.error;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: sess.data.session!.access_token, refresh_token: sess.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  return { id: r.data.user!.id, page: await ctx.newPage() };
}
const lugar = async () => (await admin.from("vtt_tokens").select("q,r").eq("id", tok).single()).data as { q: number; r: number };
/** Centro do token na tela e quantos pixels de tela vale uma unidade do mundo. */
async function centro(p: Page) {
  return p.evaluate(`(() => { const e = document.querySelector('.rv-camada-tokens .rv-token[data-token-id="${tok}"]'); const m = e.getScreenCTM(); return { x: m.e, y: m.f, k: m.a }; })()`) as Promise<{ x: number; y: number; k: number }>;
}
/** Arrasta o token até `alvo` e devolve o que se vê antes de soltar. */
async function arrastar(p: Page, alvo: { q: number; r: number }, alt = false) {
  const de = await lugar(), c = await centro(p);
  const a = hexParaPixel(de, TAM), b = hexParaPixel(alvo, TAM);
  const fim = { x: c.x + (b.x - a.x) * c.k, y: c.y + (b.y - a.y) * c.k };
  await p.mouse.move(c.x, c.y);
  if (alt) await p.keyboard.down("Alt");
  await p.mouse.down();
  await p.mouse.move(fim.x, fim.y, { steps: 14 });
  await p.waitForTimeout(500);
  const visto = await p.evaluate(`(() => { const m = document.querySelector('[data-testid="vtt-token-na-mao"]').getScreenCTM(); return { mao: m.e, rotulo: document.querySelector('[data-testid="vtt-rotulo-arrasto"]')?.textContent ?? "" }; })()`) as { mao: number; rotulo: string };
  if (process.env.SAIDA) await p.screenshot({ path: `${process.env.SAIDA}/barra-${alt ? "alt" : "sem"}-${Date.now()}.png` });
  await p.mouse.up();
  if (alt) await p.keyboard.up("Alt");
  await p.waitForTimeout(1500);
  return { ...visto, ponteiro: fim.x, unidade: c.k, depois: await lugar() };
}
try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA porta temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: personagem, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id,
    payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: personagem, campaign_id: campanha, user_id: j.id }));
  const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 }); await p.waitForSelector(".rv-ferramentas", { timeout: 60000 }); };
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert({ id: tok, scene_id: cena, campaign_id: campanha, nome: "Raven QA", sigla: "RQ", q: 2, r: 4, visivel: true, character_id: personagem }));
  // Parede em pé entre as colunas 4 e 5 da fileira 4, de fora a fora no mapa.
  const x = 6.5; // em casas, na fileira 4: q + r/2
  const ponto = (r: number) => ({ q: x - r / 2, r });
  await db(admin.from("vtt_walls").insert({ id: parede, scene_id: cena, campaign_id: campanha, tipo: "parede", pontos: [ponto(-2), ponto(30)], bloqueia_movimento: true }));
  const porta = randomUUID();
  await db(admin.from("vtt_wall_openings").insert({ id: porta, wall_id: parede, scene_id: cena, campaign_id: campanha, tipo: "porta", segmento: 0, t: 6 / 32, largura_m: 1, estado: "aberta" }));
  const p = j.page;
  const chamadas: string[] = [];
  p.on("request", (r) => { if (r.method() === "POST" && (r.postData() ?? "").includes(porta)) chamadas.push("porta"); });
  const aviso = () => p.evaluate(`document.querySelector('[data-testid="vtt-portas"] .rv-mt-dica')?.textContent ?? ""`);
  const alvoEm = (x: number, y: number) => p.evaluate(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e?.closest('.rv-porta') ? 'porta' : e?.closest('.rv-token') ? 'token' : e?.tagName; })()`);
  const estado = async () => (await admin.from("vtt_wall_openings").select("estado").eq("id", porta).single()).data!.estado;
  const portaTela = async () => p.evaluate(`(() => { const b = document.querySelector('.rv-porta circle').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; })()`) as Promise<{ x: number; y: number; r: number }>;
  await abrir(j.page);
  await p.waitForSelector(".rv-porta", { timeout: 60000 }).catch(async (e) => { await p.screenshot({ path: process.env.SAIDA + "/porta.png" }); throw e; });
  const pronto = async () => { for (let k = 0; k < 60; k++) { const c = await centro(p); if (await alvoEm(c.x, c.y) === "token") return true; await p.waitForTimeout(200); } return false; };
  const t0 = Date.now(); console.log("pronta:", await pronto(), Date.now() - t0);
  const passo = async () => hexParaPixel({ q: 1, r: 0 }, TAM).x * (await centro(p)).k;
  const soltarEm = async (q: number) => { const c = await centro(p), de = await visual(); const x = c.x + (q - de) * await passo(); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(x, c.y, { steps: 8 }); await p.mouse.up(); };
  if (!(await pronto())) { const c = await centro(p); console.log("topo:", await p.evaluate(`(() => { const e = document.elementFromPoint(${c.x}, ${c.y}); return e?.outerHTML.slice(0, 300) + " <<< " + e?.parentElement?.className; })()`), c); await p.screenshot({ path: process.env.SAIDA + "/porta.png" }); throw new Error("coberto"); }
  let atual = 2; const visual = async () => atual;
  const naCasa = async (q: number) => { for (let k = 0; k < 75; k++) { if ((await lugar()).q === q) { await p.waitForTimeout(500); atual = q; return true; } await p.waitForTimeout(200); } atual = (await lugar()).q; console.log("  NÃO CHEGOU em", q, "ficou em", atual); return false; };
  const ir = async (q: number) => { const t = Date.now(); await soltarEm(q); await naCasa(q); return Date.now() - t; };
  const ver = async (ms: number) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await aviso() as string; if (v) return v; await p.waitForTimeout(80); } return ""; };
  const abre = async () => { await db(admin.from("vtt_wall_openings").update({ estado: "aberta" }).eq("id", porta)); await p.waitForSelector('.rv-porta[data-estado="aberta"]', { timeout: 15000 }); await p.waitForTimeout(1500); };
  const clica = async () => { const d = await portaTela(); await p.mouse.click(d.x, d.y); };
  const fechou = async () => { for (let k = 0; k < 40; k++) { if (await estado() === "fechada") return true; await p.waitForTimeout(200); } return false; };
  console.log("atravessou em", await ir(7), "ms"); ok(!await ver(600) && await estado() === "aberta", "atravessar não mexe na porta");
  await ir(1);
  // Gravação do movimento 2 s mais lenta: era aqui que saía "Fora de alcance".
  let seguradas = 0;
  await p.route("**/mesas/**", async (r) => { const b = r.request().postDataBuffer()?.toString() ?? ""; if (r.request().method() === "POST" && b.includes(tok)) { seguradas++; await new Promise((x) => setTimeout(x, 2000)); } await r.continue(); });
  await soltarEm(4); await p.waitForTimeout(300); await clica();
  const v = await ver(5000); ok(v === "" && await fechou() && seguradas > 0, "chega e clica na porta com o banco lento", `aviso "${v}", porta ${await estado()}, seguradas ${seguradas}`);
  await p.unroute("**/mesas/**"); await naCasa(4); await abre();
  // Afastado: o ícone cobre o token colado na porta.
  for (let k = 0; k < 5; k++) { const d = await portaTela(); await p.mouse.move(d.x, d.y + 150); await p.mouse.wheel(0, 120); await p.waitForTimeout(120); } await p.waitForTimeout(500);
  { const c = await centro(p), topo = await alvoEm(c.x, c.y); await ir(7); ok(topo === "porta" && atual === 7 && await estado() === "aberta", "arrasto que começa no ícone leva o token e não fecha a porta", `embaixo do mouse: ${topo}, token em ${atual}`); }
  await ir(9);
  { const d = await portaTela(); await p.mouse.move(d.x - 4, d.y); await p.mouse.down(); await p.mouse.move(d.x + 6, d.y, { steps: 5 }); await p.mouse.up(); ok(!await ver(1500) && await estado() === "aberta", "escorregar o mouse no ícone não é clique"); }
  // De longe: avisa na hora, e a porta não fecha e reabre na tela.
  await p.evaluate(`(() => { window.__estados = []; new MutationObserver(() => window.__estados.push(document.querySelector('.rv-porta')?.dataset.estado)).observe(document.querySelector('[data-testid="vtt-portas"]'), { subtree: true, childList: true, attributes: true, attributeFilter: ["data-estado"] }); })()`);
  const pedidos: string[] = [];
  p.on("request", (r) => { if (r.method() === "POST" && (r.postDataBuffer()?.toString() ?? "").includes(porta)) pedidos.push("porta"); });
  { const t = Date.now(); await clica(); const x = await ver(2000), ms = Date.now() - t; await p.waitForTimeout(1500);
    const vistos = await p.evaluate("window.__estados") as string[];
    ok(x === "Fora de alcance" && ms < 600, "clicar de longe avisa na hora", `"${x}" em ${ms} ms`);
    ok(!vistos.includes("fechada") && pedidos.length === 0 && await estado() === "aberta", "de longe a porta nem se mexe", `estados ${JSON.stringify(vistos)}, pedidos ${pedidos.length}`); }
  // A 1,8 m do meio da porta: o banco e a tela aceitam (limite de 2 m).
  await db(admin.from("vtt_tokens").update({ q: 5, r: 2 }).eq("id", tok));
  await abrir(p); await p.waitForSelector(".rv-porta", { timeout: 60000 }); await pronto();
  await clica(); { const x = await ver(3000); ok(x === "" && await fechou(), "a 1,8 m a porta fecha, sem aviso", `aviso "${x}", porta ${await estado()}`); }
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_wall_openings", "vtt_walls", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().eq("id", personagem);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
}
