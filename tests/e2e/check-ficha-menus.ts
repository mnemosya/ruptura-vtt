/**
 * MENUS DO BOTÃO DIREITO na aba Personagem, com a ficha aberta na mesa:
 * o que passa pelo servidor (rolagem direta, PV temporário, retrato).
 *
 * Uso: npx tsx tests/e2e/check-ficha-menus.ts   (CAPTURAS=<pasta> guarda imagens)
 */

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { limparCampanhasDeTeste } from "../../scripts/dev/limparCampanhaDeTeste";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local", quiet: true });
const env = (nome: string) => {
  const v = process.env[nome];
  if (!v) throw new Error(`${nome} ausente no .env.local`);
  return v;
};
const global = { fetch: (url: RequestInfo | URL, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(10000) }) };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false }, global });
const anon = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false }, global });
const SENHA = "Fixture#12345";
const campaignId = randomUUID(), characterId = randomUUID(), soltoId = randomUUID();
const contas: string[] = [];
const objetos: [string, string[]][] = [];
let falhas = 0;

function registrar(criterio: string, ok: boolean, detalhe = "") {
  if (!ok) falhas++;
  console.log(`${ok ? "ok" : "FALHA"} - ${criterio}${detalhe ? `: ${detalhe}` : ""}`);
}
async function ate(cond: () => boolean | Promise<boolean>, teto = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < teto) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}
async function exigir(oque: string, p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(`${oque}: ${error.message}`);
}

type Recursos = { pv: number; pe: number; mana: number; pv_temporario?: number };
const recursos = async () => ((await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as { recursos_atuais: Recursos }).recursos_atuais;
const rolagens = async () => ((await admin.from("table_logs").select("visibility, payload").eq("campaign_id", campaignId).eq("type", "rolagem_pericia").order("created_at")).data ?? []);

async function main() {
  const email = `zz_e2e_ficha_menus-${Date.now()}@ruptura.dev`;
  const { data: conta, error: erroConta } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: "jogador" } });
  if (erroConta || !conta.user) throw new Error(`conta: ${erroConta?.message}`);
  const dono = conta.user.id;
  contas.push(dono);

  // O recorte é quadrado; a inteira, deitada: dá para saber qual apareceu.
  const imagem = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: { r: 40, g: 120, b: 150 } } }).webp().toBuffer();
  const [recorte, inteira] = await Promise.all([imagem(64, 64), imagem(320, 200)]);
  const sha = createHash("sha256").update(recorte).digest("hex");
  const naMesa = `${campaignId}/${sha}.webp`, pessoal = `${dono}/${soltoId}/${randomUUID()}.webp`;
  const daInteira = (c: string) => c.replace(/\.webp$/, ".inteira.webp");
  objetos.push(["vtt-imagens", [naMesa, daInteira(naMesa)]], ["character-avatars", [pessoal, daInteira(pessoal)]]);

  const payload = personagemV12("Ficha dos Menus") as ReturnType<typeof personagemV12> & { recursos_atuais: Recursos };
  payload.recursos_atuais.pv_temporario = 5;
  await exigir("campanha", admin.from("campaigns").insert({ id: campaignId, name: "zz_e2e_ficha_menus", owner_id: dono }));
  await exigir("personagens", admin.from("characters").insert([
    { id: characterId, campaign_id: campaignId, owner_id: dono, name: "Ficha dos Menus", payload },
    { id: soltoId, campaign_id: null, owner_id: dono, name: "Sem Mesa", payload: personagemV12("Sem Mesa") },
  ]));
  await Promise.all(objetos.flatMap(([bucket, [c, i]]) => [
    exigir(c, admin.storage.from(bucket).upload(c, recorte, { contentType: "image/webp" })),
    exigir(i, admin.storage.from(bucket).upload(i, inteira, { contentType: "image/webp" })),
  ]));
  const { data: asset, error: erroAsset } = await admin.from("vtt_image_assets").insert({
    campaign_id: campaignId, storage_path: naMesa, sha256: sha, mime: "image/webp", bytes: recorte.length, width_px: 64, height_px: 64, estado: "ready", uploaded_by: dono,
  }).select("id").single();
  if (erroAsset) throw new Error(`imagem: ${erroAsset.message}`);
  await exigir("retrato", admin.from("characters").update({ avatar_image_id: asset.id }).eq("id", characterId));
  await exigir("retrato pessoal", admin.from("characters").update({ avatar_path: pessoal }).eq("id", soltoId));

  const { data: login, error: erroLogin } = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (erroLogin || !login.session) throw new Error(`login: ${erroLogin?.message}`);
  const browser = await chromium.launch({ headless: true, args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [] });
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await contexto.addCookies([{
    name: "ruptura_auth", value: JSON.stringify({ access_token: login.session.access_token, refresh_token: login.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800,
  }]);
  const page = await contexto.newPage();
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message.slice(0, 200)));
  const foto = async (nome: string) => { if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` }); };
  try {
    await page.goto(`${BASE_URL}/mesas/${campaignId}?ficha=${characterId}`, { waitUntil: "domcontentloaded" });
    await page.locator('[aria-label="Editar PV"]').waitFor({ timeout: 45000 });
    await page.locator(".pf-retrato img").waitFor({ timeout: 20000 });
    const menu = page.locator(".cbt.hx-menu"), linha = (nome: string) => menu.locator(".ls button", { hasText: nome });
    const abrir = async (seletor: string) => { await page.locator(seletor).first().click({ button: "right" }); await menu.waitFor({ timeout: 5000 }); };

    // Rolagem direta: sem janela, com quem vê já escolhido, e duas seguidas são duas.
    let janelas = 0;
    await page.exposeFunction("contarJanela", () => { janelas++; });
    await page.evaluate(() => new MutationObserver(() => { if (document.querySelector(".pf-j")) (window as unknown as { contarJanela: () => void }).contarJanela(); }).observe(document.body, { childList: true, subtree: true }));
    await abrir(".pf-per");
    await page.waitForTimeout(300);
    await foto("1-pericia");
    await linha("Rolar privada").click();
    registrar("1 (rolar privada entra no log como privada)", await ate(async () => (await rolagens()).length === 1, 20000) && (await rolagens())[0].visibility === "private", JSON.stringify((await rolagens()).map((l) => l.visibility)));
    await page.waitForTimeout(600);
    for (const n of [2, 3]) {
      await abrir(".pf-per");
      await linha("Rolar agora").click();
      await ate(async () => (await rolagens()).length === n, 20000);
      await page.waitForTimeout(600);
    }
    registrar("2 (rolar agora duas vezes: dois testes públicos)", JSON.stringify((await rolagens()).map((l) => l.visibility)) === JSON.stringify(["private", "public", "public"]), JSON.stringify((await rolagens()).map((l) => l.visibility)));
    registrar("3 (nenhuma janela de rolagem abriu)", janelas === 0, `${janelas}`);

    // Dano: o temporário vai primeiro.
    const antes = await recursos();
    await abrir(".pf-vrow");
    await page.keyboard.type("7");
    await page.waitForTimeout(300);
    await foto("2-pv");
    await page.keyboard.press("Enter");
    const comDano = await ate(async () => { const r = await recursos(); return r.pv === antes.pv - 2 && !r.pv_temporario; });
    const depois = await recursos();
    registrar("4 (dano 7 com 5 temporários tira 2 do PV)", comDano, `PV ${antes.pv} → ${depois.pv}, temporário ${antes.pv_temporario} → ${depois.pv_temporario ?? 0}`);
    await abrir(".pf-vrow");
    await linha("Encher").click();
    registrar("5 (encher volta ao máximo)", await ate(async () => (await page.locator('[aria-label="Editar PV"]').innerText()).replace(/\s/g, "").match(/(\d+)\/(\d+)/)?.slice(1).reduce((a, b) => (a === b ? a : "")) !== ""), (await page.locator('[aria-label="Editar PV"]').innerText()).replace(/\s/g, ""));

    // Retrato: a imagem sem recorte, por cima da ficha; Esc fecha só ela.
    await abrir(".pf-retrato");
    await page.waitForTimeout(300);
    await foto("3-retrato");
    await linha("Ver a arte inteira").click();
    const visor = page.locator(".im-exp img").first();
    const largura = () => visor.evaluate((i) => (i as HTMLImageElement).naturalWidth).catch(() => 0);
    registrar("6 (mostra a imagem inteira, não o recorte)", await ate(async () => (await largura()) === 320), `largura ${await largura()}`);
    registrar("7 (por cima da ficha)", await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".im-exp")));
    await page.waitForTimeout(400);
    await foto("4-arte-inteira");
    await page.keyboard.press("Escape");
    registrar("8 (Esc fecha a imagem e deixa a ficha)", await ate(async () => (await page.locator(".im-exp").count()) === 0) && await page.locator(".pf-retrato").isVisible());
    await abrir(".pf-retrato");
    await linha("Remover retrato").click();
    const pediu = await linha("Clique de novo para remover").isVisible();
    await linha("Clique de novo para remover").click();
    registrar("9 (remover pede o segundo clique e tira o retrato)", pediu && await ate(async () => (await admin.from("characters").select("avatar_image_id").eq("id", characterId).single()).data?.avatar_image_id == null));

    const larguraDe = async (extra: string) => {
      const r = await page.request.get(`${BASE_URL}/api/personagens/${soltoId}/avatar?v=1${extra}`);
      return r.ok() ? (await sharp(await r.body()).metadata()).width : r.status();
    };
    const [so, toda] = await Promise.all([larguraDe(""), larguraDe("&inteira=1")]);
    registrar("10 (personagem sem mesa: recorte e inteira pela rota)", so === 64 && toda === 320, `${so} e ${toda}`);
    registrar("11 (sem erro na página)", erros.length === 0, erros.slice(0, 3).join(" | "));
  } catch (e) {
    await foto("falha").catch(() => {});
    throw e;
  } finally {
    await browser.close();
  }
}

main().catch((e) => { falhas++; console.error("check-ficha-menus FALHOU:", e instanceof Error ? e.message : e); }).finally(async () => {
  await Promise.all(objetos.map(([bucket, caminhos]) => admin.storage.from(bucket).remove(caminhos)));
  await admin.from("characters").delete().in("id", [characterId, soltoId]);
  const { restos } = await limparCampanhasDeTeste(admin, { campanhas: [campaignId], usuarios: contas });
  registrar("Z (limpeza)", restos.length === 0, restos.join("; "));
  process.exit(falhas ? 1 : 0);
});
