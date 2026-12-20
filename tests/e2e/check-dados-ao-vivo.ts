/**
 * OS DADOS 3D CAEM PARA A MESA INTEIRA — narrador e jogador, em telas de
 * tamanhos diferentes, sem reload.
 *
 * O cartão no chat chegava aos dois e escondia a falta: a animação só
 * existia na tela de quem rolou. Aqui o critério é o dado na OUTRA tela,
 * com as mesmas faces, e que a rolagem privada não saia de quem a fez.
 *
 * Uso: npx tsx tests/e2e/check-dados-ao-vivo.ts   (CAPTURAS=<pasta> salva imagens)
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";

loadDotenv({ path: ".env.local" });
const exigir = (n: string) => { const v = process.env[n]; if (!v) throw new Error(`${n} ausente no .env.local`); return v; };
const admin = createClient(exigir("SUPABASE_URL"), exigir("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345";
/** O mesmo de `check-mesa-ao-vivo`, que `varrer-residuo-de-teste.ts` limpa. */
const PREFIXO = "zz_e2e_ao_vivo";
const campaignId = randomUUID();
const contas: string[] = [];
let falhas = 0;
const registrar = (criterio: string, ok: boolean, detalhe: string) => {
  if (!ok) falhas++;
  (ok ? console.log : console.error)(`${ok ? "ok" : "FALHA"} - ${criterio}: ${detalhe}`);
};

async function criarConta(papel: string) {
  const email = `${PREFIXO}-${papel}-${randomUUID()}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
  if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
  contas.push(data.user.id);
  return { id: data.user.id, email };
}

async function ate(cond: () => boolean | Promise<boolean>, tetoMs: number): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < tetoMs) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 80)); }
  return false;
}

interface Sessao { page: Page; assinou: () => boolean; enviados: string[]; recebidos: string[] }

async function abrir(browser: Browser, email: string, viewport: { width: number; height: number }): Promise<Sessao> {
  const anon = createClient(exigir("SUPABASE_URL"), exigir("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (error || !data.session) throw new Error(`Falha ao logar: ${error?.message}`);
  const ctx = await browser.newContext({ viewport });
  await ctx.addCookies([{
    name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800,
  }]);
  const page = await ctx.newPage();
  const enviados: string[] = [], recebidos: string[] = [];
  let assinou = false;
  const texto = (p: string | Buffer) => (typeof p === "string" ? p : p.toString("utf8"));
  page.on("websocket", (ws) => {
    if (!ws.url().includes("supabase")) return;
    ws.on("framesent", (f) => { const t = texto(f.payload); if (t.includes('"quadros"')) enviados.push(t); });
    ws.on("framereceived", (f) => {
      const t = texto(f.payload);
      if (t.includes('"quadros"')) recebidos.push(t);
      if (t.includes(":vtt:movimento") && t.includes('"status":"ok"')) assinou = true;
    });
  });
  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-testid="painel-chat-input"]', { timeout: 40000 });
  return { page, assinou: () => assinou, enviados, recebidos };
}

const fimDe = (quadros: string[]) => quadros.map((t) => /"fim":\[([\d,]+)\]/.exec(t)?.[1]).find(Boolean);
const DE_OUTRO = '.rv-mesa-dados-overlay[data-origem="outra-pessoa"] canvas';

async function rolar(autor: Sessao, plateia: Sessao) {
  for (const s of [autor, plateia]) {
    await ate(async () => (await s.page.locator(".rv-mesa-dados-overlay").count()) === 0, 12000);
    s.enviados.length = 0; s.recebidos.length = 0;
  }
  await autor.page.locator('[data-testid="painel-chat-input"]').fill("/r 3d6");
  await autor.page.locator('[data-testid="painel-chat-enviar"]').click();
}

async function main() {
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const exigeOk = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); };
  exigeOk(await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_dados`, owner_id: narrador.id }));
  exigeOk(await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));

  const browser = await chromium.launch({
    headless: true,
    // WebGL por software leva segundos por quadro; no Mac, a GPU responde em headless.
    args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [],
  });
  try {
    const [n, j] = await Promise.all([
      abrir(browser, narrador.email, { width: 1600, height: 950 }),
      abrir(browser, jogador.email, { width: 1100, height: 700 }),
    ]);
    registrar("1 (as duas telas assinam o canal)", await ate(() => n.assinou() && j.assinou(), 20000), "campaign:…:vtt:movimento");

    for (const [quem, autor, plateia] of [["jogador-para-narrador", j, n], ["narrador-para-jogador", n, j]] as const) {
      await rolar(autor, plateia);
      const caiu = await ate(async () => (await plateia.page.locator(DE_OUTRO).count()) > 0, 12000);
      registrar(`2 (${quem}: os dados caem na outra tela)`, caiu, caiu ? "visíveis" : "não apareceram em 12s");
      const parou = await ate(() => !!fimDe(plateia.recebidos), 10000);
      registrar(`3 (${quem}: mesmas faces nas duas telas)`, parou && fimDe(plateia.recebidos) === fimDe(autor.enviados),
        `rolou [${fimDe(autor.enviados)}], a outra tela recebeu [${fimDe(plateia.recebidos)}]`);
      if (process.env.CAPTURAS) {
        await plateia.page.waitForTimeout(700);
        await Promise.all([autor, plateia].map((s, i) => s.page.screenshot({ path: `${process.env.CAPTURAS}/${quem}-${i ? "plateia" : "autor"}.png` })));
      }
      const saiu = await ate(async () => (await plateia.page.locator(DE_OUTRO).count()) === 0, 8000);
      registrar(`4 (${quem}: saem da tela no fim)`, saiu, saiu ? "mesa livre" : "ficaram presos");
    }

    await j.page.locator('[data-testid="painel-composer-visibilidade"]').click();
    await j.page.locator('[data-testid="painel-composer-menu-visibilidade"] [role^="menuitem"]').nth(1).click();
    await rolar(j, n);
    const rolou = await ate(async () => (await j.page.locator(".rv-mesa-dados-overlay canvas").count()) > 0, 8000);
    await ate(async () => (await j.page.locator(".rv-mesa-dados-overlay").count()) === 0, 12000);
    registrar("5 (rolagem privada não sai da tela de quem rolou)", rolou && j.enviados.length === 0 && n.recebidos.length === 0,
      `rolou=${rolou}, enviados=${j.enviados.length}, recebidos=${n.recebidos.length}`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => { falhas++; console.error("check-dados-ao-vivo FALHOU:", e instanceof Error ? e.message : e); }).finally(async () => {
  await admin.from("campaigns").delete().eq("id", campaignId);
  await Promise.all(contas.map((id) => admin.auth.admin.deleteUser(id)));
  process.exit(falhas ? 1 : 0);
});
