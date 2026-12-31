/**
 * Uma ficha de antes da troca (Balística e Precisão) abre com Pontaria e
 * Finesse nos valores certos, sem as Perícias antigas, e rola Pontaria.
 *
 * Uso: npm run check:ficha-pontaria-finesse   (FOTO=<arquivo.png> guarda a tela)
 */
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { personagemV12 } from "../fixtures/personagemV12";

config({ path: ".env.local", quiet: true });
const env = (nome: string) => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const semSessao = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), semSessao);
let falhou = 0;
const registrar = (oque: string, ok: boolean, detalhe: unknown = "") => { if (!ok) falhou++; console[ok ? "log" : "error"](`${ok ? "ok" : "FALHA"} - ${oque}: ${JSON.stringify(detalhe)}`); };

async function main() {
  const email = `zz-e2e-pontaria-${Date.now()}@ruptura.dev`, password = randomUUID(), campanha = randomUUID(), ficha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "Narradora Teste" } });
  if (error || !data.user) throw new Error(`conta: ${error?.message}`);
  const dona = data.user.id, browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  try {
    // A ficha-modelo já nasce com as chaves novas; a antiga só tinha as duas velhas.
    const { pontaria: _p, finesse: _f, ...pericias } = personagemV12("Mara Venn").pericias as Record<string, number>;
    const payload = { ...personagemV12("Mara Venn", { atributos: { corpo: 3, mente: 2, animo: 3 } }), pericias: { ...pericias, balistica: 1, precisao: 2 } };
    for (const { error: e } of [
      await admin.from("campaigns").insert({ id: campanha, name: "zz_e2e_pontaria", owner_id: dona }),
      await admin.from("characters").insert({ id: ficha, name: "Mara Venn", status: "draft", campaign_id: campanha, owner_id: dona, payload }),
    ]) if (e) throw new Error(e.message);
    const { data: s, error: login } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), semSessao).auth.signInWithPassword({ email, password });
    if (login || !s.session) throw new Error(`login: ${login?.message}`);
    const contexto = await browser.newContext({ viewport: { width: 1600, height: 980 } });
    await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.session.access_token, refresh_token: s.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 86400 }]);
    const page = await contexto.newPage();
    await page.goto(`${BASE_URL}/ficha?campaignId=${campanha}&characterId=${ficha}`, { waitUntil: "domcontentloaded" });
    const linhas = page.locator("button.pf-per"); await linhas.first().waitFor({ timeout: 60000 });
    const nomes = (await linhas.locator(".pf-per-nome").allInnerTexts()).map((x) => x.trim());
    const valor = async (nome: string) => Number((await page.locator(`button[aria-label^="Rolar ${nome}: d10"]`).getAttribute("aria-label"))?.split("+ ").pop());
    if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO });
    registrar("1 (22 Perícias, sem Balística nem Precisão)", nomes.length === 22 && !nomes.some((n) => /bal[ií]stica|precis[ãa]o/i.test(n)), nomes.length);
    registrar("2 (o maior valor vai para Pontaria, o outro para Finesse)", (await valor("Pontaria")) === 2 && (await valor("Finesse")) === 1, [await valor("Pontaria"), await valor("Finesse")]);
    await page.locator('button[aria-label^="Rolar Pontaria: d10"]').click();
    const rolar = page.getByRole("button", { name: /1d10\+5/i }); await rolar.waitFor({ timeout: 10000 }); await page.waitForTimeout(400);
    const b = (await rolar.boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
    let log: { pericia?: string } | undefined;
    for (let i = 0; i < 120 && !log; i++) { await page.waitForTimeout(250); log = (await admin.from("table_logs").select("payload").eq("campaign_id", campanha).eq("type", "rolagem_pericia")).data?.[0]?.payload as typeof log; }
    registrar("3 (a rolagem chega à mesa como Pontaria)", log?.pericia === "Pontaria", log?.pericia);
  } finally {
    await browser.close();
    for (const tabela of ["table_logs", "characters"]) await admin.from(tabela).delete().eq("campaign_id", campanha);
    await admin.from("campaigns").delete().eq("id", campanha);
    await admin.auth.admin.deleteUser(dona);
  }
}
main().then(() => process.exit(falhou ? 1 : 0), (e) => { console.error("FALHOU:", e instanceof Error ? e.message : e); process.exit(1); });
