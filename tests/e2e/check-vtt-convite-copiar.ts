/**
 * Copiar o link de um convite que já existe, pelo cartão da janela
 * Participantes. Cria conta e campanha próprias e apaga no fim.
 *
 * Uso: npx tsx tests/e2e/check-vtt-convite-copiar.ts [captura.png]
 * (servidor dev já rodando em localhost:3000).
 */
import { createHash, randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";

loadDotenv({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, semSessao = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, semSessao);
let falhas = 0;
const conferir = (nome: string, ok: boolean, detalhe = "") => { if (!ok) falhas++; console.log(`${ok ? "ok" : "FALHA"} - ${nome} ${detalhe}`); };

async function main() {
const email = `check-convite-${Date.now()}@ruptura.dev`, password = randomUUID(), campaignId = randomUUID();
const { data: conta, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "Narrador Convite" } });
if (error) throw error;
const browser = await chromium.launch();
try {
  const c = await admin.from("campaigns").insert({ id: campaignId, name: "Copiar convite", owner_id: conta.user.id });
  if (c.error) throw c.error;
  const antigo = await admin.from("campaign_invites").insert({
    campaign_id: campaignId, kind: "clean", label: "Antigo", created_by: conta.user.id,
    token_hash: createHash("sha256").update(randomUUID()).digest("hex"),
  });
  if (antigo.error) throw antigo.error;
  const { data: s } = await createClient(url, process.env.SUPABASE_ANON_KEY!, semSessao).auth.signInWithPassword({ email, password });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.session!.access_token, refresh_token: s.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  const abrir = async () => {
    await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("vtt-menu-mesa-btn").click();
    await page.getByText("Participantes", { exact: true }).first().click();
    await page.getByTestId("participantes-convite").first().waitFor();
  };
  await abrir();
  await page.getByTestId("participantes-convidar").click();
  await page.getByRole("tab", { name: "Por link" }).click();
  await page.getByRole("button", { name: "Gerar link" }).click();
  const link = (await page.locator(".pt-gerado > span").textContent())!;

  await abrir();
  const novo = page.getByTestId("participantes-convite").filter({ hasText: "Convite por link" });
  await novo.getByTestId("participantes-convite-copiar").click();
  await page.getByText("Link copiado.").waitFor();
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
  const colado = await page.evaluate(() => navigator.clipboard.readText());
  conferir("depois de recarregar, o cartão copia o mesmo link gerado", colado === link);

  await page.getByTestId("participantes-convite").filter({ hasText: "Antigo" }).getByTestId("participantes-convite-copiar").click();
  await page.getByText("Convite antigo: gere outro link para copiar.").waitFor();
  conferir("convite antigo avisa e não troca o que foi copiado", (await page.evaluate(() => navigator.clipboard.readText())) === link);

  const visita = await (await browser.newContext()).newPage();
  await visita.goto(colado, { waitUntil: "domcontentloaded" });
  await visita.getByText("Copiar convite").first().waitFor({ timeout: 25000 });
  conferir("o link copiado abre o convite da campanha", true);
} catch (e) {
  conferir("execução", false, String(e));
} finally {
  await browser.close();
  for (const t of ["campaign_session_heartbeats", "campaign_online_sessions", "vtt_tokens", "vtt_scenes", "campaign_invites", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campaignId);
  const d = await admin.from("campaigns").delete().eq("id", campaignId);
  const u = await admin.auth.admin.deleteUser(conta.user.id);
  conferir("limpeza", !d.error && !u.error);
}
process.exit(falhas ? 1 : 0);
}
void main();
