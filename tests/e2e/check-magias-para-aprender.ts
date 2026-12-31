/**
 * MAGIAS PARA APRENDER — do aviso na aba até o grimório completo, com a
 * magia de Ranking à parte. Usa uma conta e uma campanha descartáveis.
 *
 * Uso: npx tsx tests/e2e/check-magias-para-aprender.ts   (CAPTURAS=<pasta> guarda imagens)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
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
const campaignId = randomUUID(), novataId = randomUUID(), rankingId = randomUUID();
let contaId: string | null = null, falhas = 0;

const registrar = (criterio: string, ok: boolean, detalhe: unknown = "") => {
  if (!ok) falhas++;
  console.log(`${ok ? "ok" : "FALHA"} - ${criterio}${detalhe !== "" ? `: ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe)}` : ""}`);
};
async function ate(cond: () => boolean | Promise<boolean>, teto = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < teto) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 100)); }
  return false;
}
type Aprendida = { spellSlug: string; escolha?: string };
async function gravadas(id: string): Promise<Aprendida[]> {
  const { data } = await admin.from("characters").select("payload").eq("id", id).single();
  return (data!.payload as { magias_aprendidas?: Aprendida[] }).magias_aprendidas ?? [];
}
const nivel = (vertente: string, n: number) => ({ tipo: "magias_nivel_vertente", vertente, nivel: n, origem: "Criação" });
function payload(nome: string, niveis: Record<string, number>, pendentes: unknown[]) {
  const p = personagemV12(nome) as unknown as { magia: object; magias_aprendidas: unknown[]; niveis_vertente: object; pericias: Record<string, number> };
  p.niveis_vertente = niveis;
  p.pericias = { ...p.pericias, pontaria: 1 }; // Condensação pede 2: fica apagada; as outras sete de Energética 1 cabem
  p.magia = { ...p.magia, vertente_primaria: "energetica", niveis_vertente: niveis, magias_aprendidas: [], escolhas_pendentes: pendentes };
  p.magias_aprendidas = [];
  return p;
}
const texto = async (p: Page, sel: string) => (await p.locator(sel).first().innerText({ timeout: 4000 }).catch(() => "")).replace(/\s+/g, " ").trim();
const conta = (p: Page) => texto(p, ".mp-conta > span");

async function main() {
  const email = `zz_e2e_magias-${Date.now()}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: "jogador" } });
  if (error || !data.user) throw new Error(`criar conta: ${error?.message}`);
  contaId = data.user.id;
  const linhas = [
    ["campaigns", { id: campaignId, name: "zz_e2e_magias", owner_id: contaId }],
    ["characters", { id: novataId, campaign_id: campaignId, owner_id: contaId, name: "Novata", payload: payload("Novata", { energetica: 1 }, [nivel("energetica", 1)]) }],
    ["characters", { id: rankingId, campaign_id: campaignId, owner_id: contaId, name: "Ranking D", payload: payload("Ranking D", { energetica: 1, biotica: 1, sinaptica: 1 }, [nivel("energetica", 1), { tipo: "magia_adicional", origem: "Ranking D" }]) }],
  ] as const;
  for (const [tabela, linha] of linhas) {
    const { error: e } = await admin.from(tabela).insert(linha as never);
    if (e) throw new Error(`${tabela}: ${e.message}`);
  }
  const login = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (login.error || !login.data.session) throw new Error(`login: ${login.error?.message}`);
  const { access_token, refresh_token } = login.data.session;
  const browser = await chromium.launch({ headless: true });
  const erros: string[] = [];
  const abrir = async (b: Browser, id: string) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 950 } });
    await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token, refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
    const p = await ctx.newPage();
    p.on("console", (m) => { if (m.type() === "error") erros.push(m.text().slice(0, 200)); });
    p.on("pageerror", (e) => erros.push(e.message.slice(0, 200)));
    await p.goto(`${BASE_URL}/ficha?campaignId=${campaignId}&characterId=${id}&tab=magias`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".hx-anel", { timeout: 45000 });
    await p.waitForTimeout(800);
    return p;
  };
  const foto = async (p: Page, nome: string) => { if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` }); };
  const abaMagias = (p: Page) => p.locator('[data-aba="magias"]').first().getAttribute("aria-label");
  const aprenderProxima = async (p: Page) => {
    await p.locator(".cm-carta:not([data-escolhida]):not([data-sem])", { hasNotText: /aprendida/i }).first().click();
    await p.locator(".cm-aprender").click();
  };

  async function novata() {
    const p = await abrir(browser, novataId);
    try {
      await foto(p, "1-vazio");
      registrar("1 (grimório vazio convida a escolher)", (await texto(p, ".mp-vazio h3")).toLowerCase() === "3 magias para aprender" && (await p.locator(".mp-vazio .mp-vaga").count()) === 3, await texto(p, ".mp-vazio"));
      registrar("2 (a aba avisa e o anel mostra +3)", /pendente/.test((await abaMagias(p)) ?? "") && (await texto(p, ".mp-selo")) === "+3", (await abaMagias(p)) ?? "");
      await p.locator(".mp-vazio .mp-pri").click();
      await p.waitForSelector(".mp-bandeja"); await p.waitForTimeout(700);
      const secoes = await p.locator(".cm-secao .hx-display").allInnerTexts();
      registrar("3 (o catálogo abre na Vertente e no nível certos)", secoes.length === 1 && /energética · nível 1/i.test(secoes[0]) && /^0 de 3$/i.test(await conta(p)), secoes);
      const exige = await p.locator(".mp-exige").allInnerTexts();
      registrar("4 (sem o pré-requisito, o card diz o que falta)", exige.length === 1 && /^exige pontaria 2$/i.test(exige[0]), exige);
      const bloqueada = async () => {
        await p.locator(".cm-carta[data-sem]", { hasText: /condensação/i }).click();
        const b = p.locator(".cm-aprender");
        return (await b.isDisabled()) && /^exige pontaria 2$/i.test((await b.innerText()).trim());
      };
      registrar("4b (e não deixa aprender)", await bloqueada());
      await foto(p, "2b-bloqueada");
      await p.locator(".mp-filtro button", { hasText: "Todos" }).click();
      registrar("5 (Todos mostra os outros níveis)", (await p.locator(".cm-secao").count()) === 5);
      await p.locator(".mp-filtro button").first().click();
      await aprenderProxima(p); await aprenderProxima(p);
      registrar("6 (cada magia ocupa uma vaga)", await ate(async () => /^2 de 3$/i.test(await conta(p))), await conta(p));
      await foto(p, "2-escolhendo");
      await p.locator(".mp-tira").first().click();
      registrar("7 (o × desfaz)", await ate(async () => /^1 de 3$/i.test(await conta(p))));
      await p.locator(".cm-aprender").click();
      registrar("8 (Desfazer no detalhe também)", await ate(async () => /^0 de 3$/i.test(await conta(p))), await conta(p));
      await p.locator(".cm-carta:not([data-sem])").first().click();
      await p.locator(".cm-aprender").dblclick();
      registrar("8b (clique duplo aprende, não aprende e desfaz)", await ate(async () => /^1 de 3$/i.test(await conta(p))), await conta(p));
      for (let i = 0; i < 2; i++) await aprenderProxima(p);
      const fim = p.locator(".mp-fim");
      registrar("9 (três de três: Ver grimório)", await ate(async () => /^3 de 3$/i.test(await conta(p))) && /ver grimório/i.test(await fim.innerText()), await conta(p));
      await foto(p, "3-completo");
      await fim.click();
      await p.waitForSelector(".mp-bandeja", { state: "detached" });
      registrar("10 (os avisos somem)", (await p.locator(".mp-faixa,.mp-vazio,.mp-selo").count()) === 0 && !/pendente/.test((await abaMagias(p)) ?? ""));
      registrar("11 (gravadas na ficha)", await ate(async () => (await gravadas(novataId)).length === 3), await gravadas(novataId).then((g) => g.length));
      await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".hx-anel", { timeout: 45000 });
      registrar("12 (recarregar mantém)", (await p.locator(".mp-faixa,.mp-vazio,.mp-selo").count()) === 0 && /^ENE 3$/.test(await texto(p, '.hx-anel-vert[aria-label^="Energética"]')), await texto(p, '.hx-anel-vert[aria-label^="Energética"]'));
      await foto(p, "4-grimorio");
      await ate(() => p.locator(".hx-anel-vert").first().evaluate((e) => Object.keys(e).some((k) => k.startsWith("__reactProps"))));
      await p.getByRole("button", { name: /catálogo/i }).first().click();
      await p.waitForSelector(".cm-janela"); await p.waitForTimeout(700);
      registrar("12b (pelo botão Catálogo também bloqueia, e as que ela pode seguem liberadas além das três)", (await bloqueada()) && await (async () => {
        await p.locator(".cm-carta:not([data-sem])", { hasText: /termografia/i }).click();
        return p.locator(".cm-aprender").isEnabled();
      })());
    } catch (e) { await foto(p, "falha-novata"); throw e; }
  }

  async function ranking() {
    const p = await abrir(browser, rankingId);
    try {
      registrar("13 (Mergulho vem com Sináptica, sem ocupar vaga)", /^SIN 1$/.test(await texto(p, '.hx-anel-vert[aria-label^="Sináptica"]')), await texto(p, '.hx-anel-vert[aria-label^="Sináptica"]'));
      await p.locator('.hx-anel-vert[aria-label^="Sináptica"]').click();
      await foto(p, "5-faixa");
      const linhas = (await p.locator(".mp-linha").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
      registrar("14 (a faixa separa Energética e Ranking D)", (await texto(p, ".mp-faixa .mp-num")) === "4" && linhas.length === 2 && /energética.*3/i.test(linhas[0]) && /ranking d.*1/i.test(linhas[1]), linhas);
      await p.locator(".mp-linha").nth(1).click();
      await p.waitForSelector(".mp-bandeja"); await p.waitForTimeout(700);
      const secoes = await p.locator(".cm-secao .hx-display").allInnerTexts();
      registrar("15 (o Ranking abre todas as Vertentes conhecidas, e só elas)", secoes.length === 3 && ["energética", "biótica", "sináptica"].every((v) => secoes.some((s) => s.toLowerCase().startsWith(v))) && /^0 de 1$/i.test(await conta(p)), secoes);
      await foto(p, "6-ranking");
      await aprenderProxima(p);
      registrar("16 (uma Energética pelo Ranking ocupa a vaga do Ranking)", await ate(async () => /^1 de 1$/i.test(await conta(p))), await conta(p));
      registrar("17 (e não desconta das três de Energética)", (await texto(p, ".cm-vertente:has-text('Energética') .mp-resta")) === "+3" && /próxima escolha/i.test(await texto(p, ".mp-fim")));
      await foto(p, "7-ranking-feito");
      await p.locator(".mp-fim").click();
      registrar("18 (Próxima escolha segue para Energética)", /^0 de 3$/i.test(await conta(p)) && /energética/i.test(await texto(p, ".mp-conta small")), await texto(p, ".mp-conta"));
      registrar("19 (a marca de Ranking foi gravada)", await ate(async () => (await gravadas(rankingId))[0]?.escolha === "ranking"));
      await p.setViewportSize({ width: 375, height: 812 }); await p.waitForTimeout(500);
      await aprenderProxima(p).catch(() => {});
      await foto(p, "8-celular");
      const vaza = await p.evaluate(() => [...document.querySelectorAll(".mp-bandeja *,.mp-filtro *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).length);
      registrar("20 (no celular nada vaza da tela)", vaza === 0, vaza);
      await p.locator(".cm-fechar").click(); await p.waitForSelector(".cm-janela", { state: "detached" });
      await p.locator(".mp-faixa,.mp-vazio").first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
      await foto(p, "9-celular-grimorio");
      const vazaGrimorio = await p.evaluate(() => [...document.querySelectorAll(".mp-faixa *,.mp-vazio *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).length);
      registrar("20b (nem no grimório)", vazaGrimorio === 0, vazaGrimorio);
    } catch (e) { await foto(p, "falha-ranking"); throw e; }
  }
  try {
    await Promise.all([novata(), ranking()]);
    registrar("21 (sem erro no console)", erros.length === 0, erros.slice(0, 3).join(" | "));
  } finally { await browser.close(); }
}

main().catch((e) => { falhas++; console.error("check-magias-para-aprender FALHOU:", e instanceof Error ? e.message : e); }).finally(async () => {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha ${campaignId} não foi apagada: ${error.message}`);
  if (contaId) await admin.auth.admin.deleteUser(contaId);
  process.exit(falhas ? 1 : 0);
});
