/**
 * A FICHA EM OUTRA ABA — o botão da janela abre `/ficha` numa aba do
 * navegador, e a aba continua ligada à mesa.
 *
 * O que já faltou ali, e por isso é conferido: o palco dos dados 3D
 * (sem ele nenhum teste rolava) e o tempo real autenticado (sem ele o
 * que mudava na mesa não chegava, e a ficha gravava por cima).
 *
 * Uso: npx tsx tests/e2e/check-ficha-em-aba.ts   (CAPTURAS=<pasta> guarda imagens)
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
/** Rede caída falha em 10s, em vez de segurar o teste por minutos. */
const global = { fetch: (url: RequestInfo | URL, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(10000) }) };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false }, global });
const anon = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false }, global });
const SENHA = "Fixture#12345";
const DE_OUTRO = '.rv-mesa-dados-overlay[data-origem="outra-pessoa"]';
const PV = '[aria-label="Editar PV"]';
const contas: string[] = [];
const campaignId = randomUUID();
const characterId = randomUUID();
const outroId = randomUUID();
let falhas = 0;

function registrar(criterio: string, ok: boolean, detalhe = "") {
  if (!ok) falhas++;
  console.log(`${ok ? "ok" : "FALHA"} - ${criterio}${detalhe ? `: ${detalhe}` : ""}`);
}

async function ate(cond: () => boolean | Promise<boolean>, teto = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < teto) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

async function conta(papel: string) {
  const email = `zz_e2e_ficha_aba-${papel}-${Date.now()}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
  if (error || !data.user) throw new Error(`criar ${papel}: ${error?.message}`);
  contas.push(data.user.id);
  return { id: data.user.id, email };
}

async function abrir(browser: Browser, email: string, url: string) {
  const { data, error } = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (error || !data.session) throw new Error(`login: ${error?.message}`);
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
  await contexto.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 604800,
  }]);
  const page = await contexto.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded" });
  return page;
}

async function editar(page: Page, sigla: "PV" | "PE", valor: number) {
  await page.locator(`[aria-label="Editar ${sigla}"]`).click();
  const campo = page.locator(`input[aria-label="${sigla} atual"]`);
  await campo.fill(String(valor));
  await campo.press("Enter");
}

type Recursos = { pv: number; pe: number };
async function recursos(): Promise<Recursos> {
  const { data } = await admin.from("characters").select("payload").eq("id", characterId).single();
  return (data!.payload as { recursos_atuais: Recursos }).recursos_atuais;
}

async function main() {
  const [narrador, jogador] = await Promise.all([conta("narrador"), conta("jogador")]);
  const payload = personagemV12("Ficha Solta");
  for (const [tabela, linha] of [
    ["campaigns", { id: campaignId, name: "zz_e2e_ficha_aba", owner_id: narrador.id }],
    ["campaign_members", { campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }],
    ["characters", { id: characterId, campaign_id: campaignId, owner_id: jogador.id, name: "Ficha Solta", payload }],
    ["characters", { id: outroId, campaign_id: campaignId, owner_id: jogador.id, name: "Outra Ficha", payload: personagemV12("Outra Ficha") }],
    ["character_controllers", { character_id: characterId, campaign_id: campaignId, user_id: jogador.id }],
    ["character_controllers", { character_id: outroId, campaign_id: campaignId, user_id: jogador.id }],
  ] as const) {
    const { error } = await admin.from(tabela).insert(linha);
    if (error) throw new Error(`${tabela}: ${error.message}`);
  }
  const antes = await recursos();

  const browser = await chromium.launch({
    headless: true,
    args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [],
  });
  const foto = async (p: Page, nome: string) => {
    if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png` });
  };
  try {
    const [mesaNarrador, mesa] = await Promise.all([
      abrir(browser, narrador.email, `${BASE_URL}/mesas/${campaignId}`),
      abrir(browser, jogador.email, `${BASE_URL}/mesas/${campaignId}?ficha=${characterId}`),
    ]);
    await Promise.all([
      mesaNarrador.waitForSelector(".rv-ferramentas", { timeout: 45000 }),
      mesa.waitForSelector(PV, { timeout: 45000 }),
    ]);
    const rotulos = await mesa.locator(".rc-winbtn").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    registrar("1 (na mesa: minimizar, abrir em outra aba, fechar)",
      JSON.stringify(rotulos) === JSON.stringify(["Minimizar console", "Abrir em outra aba", "Fechar console"]), rotulos.join(", "));
    await mesa.locator('[data-testid="console-abrir-em-aba"]').hover();
    await mesa.waitForTimeout(400);
    await foto(mesa, "1-mesa");

    // Muda o PV e sai na hora: a gravação espera 400ms, e fechar não pode perdê-la.
    await editar(mesa, "PV", antes.pv - 1);
    const popup = mesa.waitForEvent("popup");
    await mesa.locator('[data-testid="console-abrir-em-aba"]').click();
    const aba = await popup;
    const erros: string[] = [];
    aba.on("console", (m) => { if (m.type() === "error") erros.push(m.text().slice(0, 200)); });
    aba.on("pageerror", (e) => erros.push(e.message.slice(0, 200)));
    await aba.waitForSelector(`.rc-window-wrap[data-pagina] ${PV}`, { timeout: 45000 });
    registrar("2 (abre /ficha na mesma aba do Console)", new URL(aba.url()).pathname === "/ficha" && aba.url().includes("tab=personagem"), aba.url().split("?")[1]);
    registrar("2b (a guia leva o nome do personagem)", await ate(async () => (await aba.title()) === "Ficha Solta"), await aba.title());
    registrar("3 (a janela da mesa fecha)", await ate(async () => (await mesa.locator(".rc-window").count()) === 0));
    registrar("4 (a mudança feita logo antes de sair foi gravada)", await ate(async () => (await recursos()).pv === antes.pv - 1), `PV ${antes.pv} → ${(await recursos()).pv}`);

    const caixa = await aba.evaluate(() => {
      const r = document.querySelector(".rc-window")!.getBoundingClientRect();
      return { x: r.x, topo: r.y, barra: !!document.querySelector(".rc-fichaheader"), direita: innerWidth - r.right, base: innerHeight - r.bottom,
        rola: document.documentElement.scrollHeight > innerHeight, botoes: document.querySelectorAll(".rc-winbtn").length };
    });
    registrar("5 (a ficha ocupa a página, sem barra no topo nem controles de janela)",
      caixa.x === 0 && caixa.topo === 0 && caixa.direita === 0 && caixa.base === 0 && !caixa.barra && !caixa.rola && caixa.botoes === 0, JSON.stringify(caixa));
    await aba.keyboard.press("Escape");
    registrar("6 (Esc não fecha a página)", await aba.locator(PV).isVisible());
    await aba.waitForTimeout(1500);
    await foto(aba, "2-aba");

    // O narrador tira PV: chega à aba, e a próxima gravação dela não desfaz.
    const { data: linha } = await admin.from("characters").select("payload").eq("id", characterId).single();
    const comDano = structuredClone(linha!.payload) as { recursos_atuais: Recursos };
    comDano.recursos_atuais.pv = antes.pv - 4;
    await admin.from("characters").update({ payload: comDano }).eq("id", characterId);
    const pvNaAba = async () => (await aba.locator(PV).innerText()).replace(/\s+/g, " ");
    registrar("7 (o que muda na mesa chega à aba)", await ate(async () => new RegExp(`\\b${antes.pv - 4}\\b`).test(await pvNaAba())), await pvNaAba());
    await editar(aba, "PE", antes.pe - 1);
    const gravou = await ate(async () => (await recursos()).pe === antes.pe - 1);
    const fim = await recursos();
    registrar("8 (gravar pela aba preserva o que a mesa mudou)", gravou && fim.pv === antes.pv - 4, `PV ${fim.pv}, PE ${fim.pe}`);

    // Rola um teste na aba.
    await aba.locator(".pf-per").first().click();
    const lancar = aba.locator('.pf-j .pf-rolar, .pf-j [data-testid="charge-lancar"]').first();
    await lancar.waitFor({ timeout: 10000 });
    await aba.waitForTimeout(500);
    await foto(aba, "3-rolagem");
    await lancar.click();
    const camada = aba.locator(".rv-mesa-dados-overlay");
    await camada.waitFor({ state: "attached", timeout: 10000 });
    const ocultos = await camada.evaluate((e) => getComputedStyle(e).opacity === "0");
    const [noNarrador, naMesaDele] = await Promise.all([mesaNarrador, mesa].map((p) => ate(async () => (await p.locator(DE_OUTRO).count()) > 0, 15000)));
    await foto(aba, "4-dados-na-aba");
    await foto(mesaNarrador, "5-dados-no-narrador");
    registrar("9 (os dados rolados na aba caem na mesa do narrador)", noNarrador);
    registrar("10 (e na aba da mesa de quem rolou)", naMesaDele);
    registrar("11 (o teste entra no log da mesa)", await ate(async () => {
      const { count } = await admin.from("table_logs").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId);
      return (count ?? 0) > 0;
    }));
    registrar("12 (os dados não aparecem na aba)", ocultos === true, `ocultos=${ocultos}`);
    registrar("13 (a janela do teste fecha sozinha, sem resultado na aba)", await ate(async () => (await aba.locator(".pf-j").count()) === 0, 5000)
      && (await aba.locator('[data-testid="rolagem-resultado"]').count()) === 0);
    await foto(aba, "6-resultado");

    await aba.reload({ waitUntil: "domcontentloaded" });
    registrar("14 (recarregar mantém a ficha)", await aba.waitForSelector(PV, { timeout: 45000 }).then(() => true, () => false));
    await aba.setViewportSize({ width: 375, height: 812 });
    await aba.waitForTimeout(800);
    const cel = await aba.evaluate(() => {
      // A camada inteira: no celular a barra de abas fica embaixo, fora da `.rc-window`.
      const r = document.querySelector(".rc-window-wrap")!.getBoundingClientRect();
      return { x: r.x, largura: r.width, topo: r.y, base: innerHeight - r.bottom, vaza: document.documentElement.scrollWidth > innerWidth };
    });
    registrar("15 (no celular também ocupa a tela)", cel.x === 0 && cel.largura === 375 && Math.abs(cel.topo) < 1 && Math.abs(cel.base) < 1 && !cel.vaza, JSON.stringify(cel));
    await foto(aba, "7-celular");
    await aba.setViewportSize({ width: 1600, height: 950 });

    // Trocar de personagem na barra da ficha; a edição feita logo antes não se perde.
    const trocar = aba.locator('[data-testid="ficha-trocar-personagem"]');
    const menu = aba.locator('[data-testid="ficha-menu-personagens"]');
    await editar(aba, "PE", antes.pe - 2);
    await trocar.click();
    await menu.waitFor({ timeout: 5000 });
    await aba.waitForTimeout(400);
    await foto(aba, "9-trocar");
    await menu.getByRole("menuitemradio", { name: /Outra Ficha/ }).click();
    const trocou = await ate(async () => aba.url().includes(outroId) && (await trocar.innerText().catch(() => "")).includes("Outra Ficha") && (await aba.title()) === "Outra Ficha", 20000);
    registrar("16a (trocar abre o outro personagem, com o nome na guia)", trocou && (await aba.evaluate(() => window.name)) === `ficha-${outroId}`, await aba.title());
    registrar("16b (a edição feita antes de trocar foi gravada na ficha certa)", await ate(async () => (await recursos()).pe === antes.pe - 2), `PE ${(await recursos()).pe}`);
    const { data: outro } = await admin.from("characters").select("name, payload").eq("id", outroId).single();
    registrar("16c (o outro personagem ficou intacto)", outro!.name === "Outra Ficha" && (outro!.payload as { recursos_atuais: Recursos }).recursos_atuais.pe === antes.pe, `PE ${(outro!.payload as { recursos_atuais: Recursos }).recursos_atuais.pe}`);
    await aba.waitForTimeout(600);
    await foto(aba, "10-outro");

    // A janela sobre Personagens continua sendo janela, com Maximizar.
    await aba.goto(`${BASE_URL}/mesas/personagens`, { waitUntil: "domcontentloaded" });
    // Antes da hidratação o link navega a página inteira, em vez de abrir a janela.
    const link = aba.locator(`a[href*="${characterId}"]`).first();
    await link.waitFor({ timeout: 45000 });
    await ate(() => link.evaluate((e) => Object.keys(e).some((k) => k.startsWith("__reactProps"))));
    await aba.waitForTimeout(500);
    await link.click();
    await aba.waitForSelector(PV, { timeout: 45000 });
    const janela = await aba.evaluate(() => ({ pagina: !!document.querySelector(".rc-window-wrap[data-pagina]"),
      botoes: [...document.querySelectorAll(".rc-winbtn")].map((b) => b.getAttribute("aria-label")) }));
    registrar("16 (sobre Personagens segue como janela, com Maximizar)", !janela.pagina && janela.botoes.length === 3 && !janela.botoes.includes("Abrir em outra aba"), JSON.stringify(janela));
    await foto(aba, "8-personagens");
    registrar("17 (sem erro no console da aba)", erros.length === 0, erros.slice(0, 3).join(" | "));
  } catch (e) {
    const abertas = browser.contexts().flatMap((c) => c.pages());
    await Promise.all(abertas.map((p, i) => foto(p, `falha-${i}`).catch(() => {})));
    throw e;
  } finally {
    await browser.close();
  }
}

main().catch((e) => { falhas++; console.error("check-ficha-em-aba FALHOU:", e instanceof Error ? e.message : e); }).finally(async () => {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha ${campaignId} não foi apagada: ${error.message}`);
  await Promise.all(contas.map((id) => admin.auth.admin.deleteUser(id)));
  process.exit(falhas ? 1 : 0);
});
