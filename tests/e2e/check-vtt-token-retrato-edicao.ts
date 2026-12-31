/**
 * Trocar o retrato de um token existente pelo cartão, e levá-lo para os próximos da série.
 *
 * Uso: npx tsx tests/e2e/check-vtt-token-retrato-edicao.ts
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";

loadDotenv({ path: ".env.local" });
function req(n: string): string {
  const v = process.env[n];
  if (!v) { console.error(`Variável ausente: ${n}`); process.exit(1); }
  return v;
}
const supabaseUrl = req("SUPABASE_URL"), anonKey = req("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, req("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

let passou = 0, falhou = 0;
function registrar(c: string, ok: boolean, d: string) {
  if (ok) { passou++; console.log(`ok - ${c}: ${d}`); } else { falhou++; console.error(`FALHA - ${c}: ${d}`); }
}
const criados = { u: [] as string[], c: [] as string[] };
const tokenId = randomUUID();

interface LinhaToken { nome: string; retrato_image_id: string | null; retrato_url: string | null }
async function lerToken(): Promise<LinhaToken> {
  const { data, error } = await admin.from("vtt_tokens").select("nome, retrato_image_id, retrato_url").eq("id", tokenId).single();
  if (error) throw new Error(error.message);
  return data as LinhaToken;
}
async function esperar(ok: (t: LinhaToken) => boolean, prazoMs = 12000): Promise<LinhaToken> {
  const fim = Date.now() + prazoMs;
  let t = await lerToken();
  while (!ok(t) && Date.now() < fim) { await new Promise((r) => setTimeout(r, 300)); t = await lerToken(); }
  return t;
}

async function abrirEditar(page: Page) {
  const box = await page.locator(".rv-camada-tokens .rv-token").first().boundingBox();
  if (!box) throw new Error("token fora da tela");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
  await page.locator('[data-testid="combate-cartao"]').getByRole("button", { name: /^Editar/ }).click();
  await page.locator('.tk-corpo[data-tela="editar"]').waitFor();
}

async function limpar() {
  for (const cid of criados.c) {
    const { data: buckets } = await admin.storage.listBuckets();
    for (const b of buckets ?? []) {
      const { data } = await admin.storage.from(b.name).list(cid);
      if (data?.length) await admin.storage.from(b.name).remove(data.map((o) => `${cid}/${o.name}`));
    }
    await admin.from("vtt_tokens").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("campaign_members").delete().eq("campaign_id", cid);
    const { error } = await admin.from("campaigns").delete().eq("id", cid);
    registrar("limpeza da campanha", !error, error?.message ?? cid);
  }
  for (const uid of criados.u) await admin.auth.admin.deleteUser(uid);
}

async function main() {
  const email = `retrato-${Date.now()}@ruptura.dev`, senha = randomUUID();
  const { data: u, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { display_name: "Narrador Retrato" } });
  if (error) throw new Error(error.message);
  criados.u.push(u.user.id);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: "Mesa retrato", owner_id: u.user.id });
  criados.c.push(campaignId);

  const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const { data: s } = await anon.auth.signInWithPassword({ email, password: senha });
  if (!s.session) throw new Error("sem sessão");
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
    await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.session.access_token, refresh_token: s.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 }]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForSelector(".rv-ferramentas", { timeout: 20000 });
    const { data: cena } = await admin.from("vtt_scenes").select("id").eq("campaign_id", campaignId).limit(1).maybeSingle();
    if (!cena) throw new Error("cena não semeada");
    const { error: eTok } = await admin.from("vtt_tokens").insert({
      id: tokenId, campaign_id: campaignId, scene_id: cena.id, nome: "Alfa Um", sigla: "AU",
      lado: "pn", vertente: "nenhuma", tamanho: "medio", q: 2, r: 0, visivel: true, bloqueado: false,
    });
    if (eTok) throw new Error(eTok.message);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".rv-camada-tokens .rv-token", { timeout: 20000 });
    await page.waitForTimeout(1000);

    const png = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = c.height = 400;
      const g = c.getContext("2d")!; g.fillStyle = "#c25a8c"; g.fillRect(0, 0, 400, 400);
      g.fillStyle = "#fff"; g.fillRect(120, 120, 160, 160);
      return c.toDataURL("image/png").split(",")[1];
    });

    // 1. Escolher a imagem em Editar e salvar
    await abrirEditar(page);
    await page.getByRole("button", { name: /^Pôr retrato/ }).click();
    const janela = page.locator(".ev-jan");
    await janela.locator('input[type="file"]').setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await janela.locator(".ev-acoes .botao >> nth=-1").click();
    await janela.waitFor({ state: "detached", timeout: 20000 });
    registrar("1 (a janela fecha quando a imagem entra)", true, "fechou");
    const comImagem = await esperar((t) => t.retrato_image_id !== null);
    const imagem = comImagem.retrato_image_id;
    registrar("2 (o retrato foi gravado)", imagem !== null && comImagem.retrato_url === null, JSON.stringify(comImagem));
    const noMapa = page.locator(".rv-camada-tokens .rv-token image").first();
    registrar("3 (o retrato aparece no mapa sem recarregar)", await noMapa.waitFor({ state: "attached" }).then(() => true, () => false), "imagem no token");

    // 2. Editar só o nome não mexe no retrato nem grava o link assinado
    await abrirEditar(page);
    registrar("4 (com imagem, oferece trocar e ver)", await page.getByRole("button", { name: /^Trocar retrato/ }).count() === 1 && await page.getByRole("button", { name: "Ver retrato" }).count() === 1, "duas linhas");
    await page.getByLabel("Nome", { exact: true }).fill("Alfa Dois");
    await page.keyboard.press("Escape");
    const renomeado = await esperar((t) => t.nome === "Alfa Dois");
    await page.waitForTimeout(1000); // o Desfazer só existe depois que a resposta volta
    registrar("5 (renomear preserva o retrato)", renomeado.nome === "Alfa Dois" && renomeado.retrato_image_id === imagem && renomeado.retrato_url === null, JSON.stringify(renomeado));

    // 3. Desfazer as duas edições e refazer a primeira
    await page.keyboard.press("ControlOrMeta+z");
    await esperar((t) => t.nome === "Alfa Um");
    await page.waitForTimeout(500);
    await page.keyboard.press("ControlOrMeta+z");
    const desfeito = await esperar((t) => t.retrato_image_id === null);
    registrar("6 (desfazer tira o retrato)", desfeito.retrato_image_id === null && desfeito.nome === "Alfa Um", JSON.stringify(desfeito));
    await page.waitForTimeout(1000);
    await page.keyboard.press("ControlOrMeta+Shift+z");
    const refeito = await esperar((t) => t.retrato_image_id === imagem);
    registrar("7 (refazer devolve o retrato)", refeito.retrato_image_id === imagem, JSON.stringify(refeito));

    // 4. Copiar e colar leva a imagem
    const box = (await page.locator(".rv-camada-tokens .rv-token").first().boundingBox())!, meio = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.click(meio.x, meio.y); await page.waitForTimeout(200);
    await page.keyboard.press("ControlOrMeta+c");
    await page.mouse.move(meio.x + box.width * 4, meio.y, { steps: 4 });
    await page.keyboard.press("ControlOrMeta+v");
    const copia = async () => (await admin.from("vtt_tokens").select("nome, retrato_image_id").eq("campaign_id", campaignId).neq("id", tokenId)).data ?? [];
    for (let i = 0; i < 40 && !(await copia())[0]?.retrato_image_id; i++) await page.waitForTimeout(300);
    const nova = await copia();
    registrar("8 (a cópia leva a imagem)", nova.length === 1 && nova[0].retrato_image_id === imagem, JSON.stringify(nova));
  } finally {
    await b.close();
  }
}

try { await main(); } catch (e) { registrar("E", false, e instanceof Error ? e.message : String(e)); }
finally { await limpar(); console.log(`\n${passou} ok, ${falhou} falha(s)`); process.exit(falhou > 0 ? 1 : 0); }
