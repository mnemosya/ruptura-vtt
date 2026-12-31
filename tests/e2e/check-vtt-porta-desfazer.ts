/**
 * Abrir, fechar e trancar porta durante o jogo entram no desfazer.
 *
 * Uso: npx tsx tests/e2e/check-vtt-porta-desfazer.ts (servidor dev em localhost:3000).
 */
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), personagem = randomUUID(), tok = randomUUID(), parede = randomUUID();
const usuarios: string[] = [];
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
try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA porta temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: personagem, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id,
    payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: personagem, campaign_id: campanha, user_id: j.id }));
  const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 }); await p.waitForSelector(".rv-ferramentas", { timeout: 60000 }); await p.waitForSelector(".v1-entrada-linhas", { state: "detached", timeout: 60000 }); };
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert({ id: tok, scene_id: cena, campaign_id: campanha, nome: "Raven QA", sigla: "RQ", q: 5, r: 2, visivel: true, character_id: personagem }));
  // Parede em pé entre as colunas 4 e 5 da fileira 4, de fora a fora no mapa.
  const x = 6.5; // em casas, na fileira 4: q + r/2
  const ponto = (r: number) => ({ q: x - r / 2, r });
  await db(admin.from("vtt_walls").insert({ id: parede, scene_id: cena, campaign_id: campanha, tipo: "parede", pontos: [ponto(-2), ponto(30)], bloqueia_movimento: true }));
  const porta = randomUUID();
  await db(admin.from("vtt_wall_openings").insert({ id: porta, wall_id: parede, scene_id: cena, campaign_id: campanha, tipo: "porta", segmento: 0, t: 6 / 32, largura_m: 1, estado: "aberta" }));
  const p = j.page;
  const estado = async () => (await admin.from("vtt_wall_openings").select("estado").eq("id", porta).single()).data!.estado;
  // Desfazer e refazer: jogador perto, jogador longe e narrador pelo menu.
  const chega = async (quer: string) => { for (let k = 0; k < 40; k++) { if (await estado() === quer) return true; await p.waitForTimeout(200); } return false; };
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  const desfaz = (x: Page) => x.keyboard.press(`${mod}+z`), refaz = (x: Page) => x.keyboard.press(`${mod}+Shift+z`);
  await abrir(p); await p.waitForSelector('.rv-porta[data-estado="aberta"]', { timeout: 60000 }); await p.waitForTimeout(2500);
  await p.locator(".rv-porta circle").first().click(); ok(await chega("fechada"), "o jogador fecha a porta", await estado());
  await desfaz(p); ok(await chega("aberta"), "o jogador desfaz a porta que fechou", await estado());
  await refaz(p); ok(await chega("fechada"), "e refaz", await estado());
  await db(admin.from("vtt_tokens").update({ q: 12, r: 2 }).eq("id", tok)); await p.waitForTimeout(3000);
  await desfaz(p); await p.waitForTimeout(2000);
  { const erro = await p.locator(".rv-erro-acao").textContent({ timeout: 3000 }).catch(() => ""); ok(await estado() === "fechada" && /fora do alcance/.test(erro ?? ""), "de longe o desfazer do jogador não mexe na porta e diz por quê", `"${erro}"`); }
  const m = n.page; await abrir(m); await m.waitForSelector('.rv-porta[data-estado="fechada"]', { timeout: 60000 }); await m.waitForTimeout(2500);
  await m.locator(".rv-porta circle").first().click({ button: "right" }); await m.locator(".rv-menu-item", { hasText: "Trancar" }).click();
  ok(await chega("trancada"), "o narrador tranca pelo menu", await estado());
  await desfaz(m); ok(await chega("fechada"), "o narrador desfaz a tranca", await estado());
  await refaz(m); ok(await chega("trancada"), "e refaz", await estado());
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_wall_openings", "vtt_walls", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().eq("id", personagem);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
  process.exitCode = falhas ? 1 : 0;
}
