/**
 * Parede com "Bloqueia passagem" segura o token arrastado, no navegador.
 * Jogador nunca passa; porta aberta e janela deixam; narrador passa com Alt.
 *
 * Uso: npx tsx tests/e2e/check-vtt-parede-barra.ts (servidor dev em localhost:3000).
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
  const email = `parede-${randomUUID()}@ruptura.dev`, password = randomUUID();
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
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA parede temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: personagem, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id,
    payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: personagem, campaign_id: campanha, user_id: j.id }));
  const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "networkidle" }); await p.waitForSelector(".rv-ferramentas", { timeout: 30000 }); };
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert({ id: tok, scene_id: cena, campaign_id: campanha, nome: "Raven QA", sigla: "RQ", q: 2, r: 4, visivel: true, character_id: personagem }));
  // Parede em pé entre as colunas 4 e 5 da fileira 4, de fora a fora no mapa.
  const x = 6.5; // em casas, na fileira 4: q + r/2
  const ponto = (r: number) => ({ q: x - r / 2, r });
  await db(admin.from("vtt_walls").insert({ id: parede, scene_id: cena, campaign_id: campanha, tipo: "parede", pontos: [ponto(-2), ponto(30)], bloqueia_movimento: true }));
  await Promise.all([abrir(n.page), abrir(j.page)]);
  await j.page.locator(`.rv-token[data-token-id="${tok}"]`).first().waitFor();

  const longe = { q: 7, r: 4 };
  const pj = await arrastar(j.page, longe);
  ok(pj.depois.q === 4 && pj.depois.r === 4, "jogador: o token para na casa antes da parede", JSON.stringify(pj.depois));
  ok(pj.ponteiro - pj.mao > TAM * pj.unidade, "jogador: o token na mão encosta na parede e não segue o cursor", `mão ${Math.round(pj.mao)}, cursor ${Math.round(pj.ponteiro)}`);
  ok(pj.rotulo.includes("Parede no caminho"), "jogador: o rótulo diz por quê", pj.rotulo);

  await j.page.waitForTimeout(400);
  const alt = await arrastar(j.page, longe, true);
  ok(alt.depois.q === 4, "jogador: Alt não atravessa", JSON.stringify(alt.depois));

  await n.page.waitForTimeout(400);
  const pn = await arrastar(n.page, longe);
  ok(pn.depois.q === 4, "narrador: sem Alt também para", `${JSON.stringify(pn.depois)} ${pn.rotulo}`);
  const na = await arrastar(n.page, longe, true);
  ok(na.depois.q === 7, "narrador: com Alt passa", `${JSON.stringify(na.depois)} ${na.rotulo}`);
  const volta = await arrastar(n.page, { q: 4, r: 4 }, true);
  ok(volta.depois.q === 4, "narrador: com Alt volta", JSON.stringify(volta.depois));

  // Porta aberta bem na fileira do token.
  const porta = randomUUID();
  await db(admin.from("vtt_wall_openings").insert({ id: porta, wall_id: parede, scene_id: cena, campaign_id: campanha, tipo: "porta", segmento: 0, t: 6 / 32, largura_m: 1, estado: "aberta" }));
  await abrir(j.page);
  const pela = await arrastar(j.page, longe);
  ok(pela.depois.q === 7, "jogador: porta aberta deixa passar", `${JSON.stringify(pela.depois)} ${pela.rotulo}`);
  await db(admin.from("vtt_wall_openings").update({ estado: "fechada" }).eq("id", porta));
  await abrir(j.page);
  const fechada = await arrastar(j.page, { q: 4, r: 4 });
  ok(fechada.depois.q === 5 && fechada.rotulo.includes("Porta fechada"), "jogador: porta fechada segura, pelo outro lado também", `${JSON.stringify(fechada.depois)} ${fechada.rotulo}`);
  await db(admin.from("vtt_wall_openings").delete().eq("id", porta));
  await db(admin.from("vtt_wall_openings").insert({ id: randomUUID(), wall_id: parede, scene_id: cena, campaign_id: campanha, tipo: "janela", segmento: 0, t: 6 / 32, largura_m: 1, estado: null }));
  await abrir(j.page);
  const janela = await arrastar(j.page, { q: 4, r: 4 });
  ok(janela.depois.q === 4 && janela.rotulo === "1 m · custa 2 m", "jogador: pula a janela, como terreno difícil", `${JSON.stringify(janela.depois)} ${janela.rotulo}`);

  // Chave "Bloqueia passagem" desligada: a mesma parede deixa passar.
  await db(admin.from("vtt_wall_openings").delete().eq("wall_id", parede));
  await db(admin.from("vtt_walls").update({ bloqueia_movimento: false }).eq("id", parede));
  await abrir(j.page);
  const livre = await arrastar(j.page, longe);
  ok(livre.depois.q === 7 && !livre.rotulo.includes("Parede"), "sem bloquear passagem, o jogador atravessa", `${JSON.stringify(livre.depois)} ${livre.rotulo}`);
  assert.equal(falhas, 0, `${falhas} falha(s)`);
  console.log("tudo ok");
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_wall_openings", "vtt_walls", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().eq("id", personagem);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
}
