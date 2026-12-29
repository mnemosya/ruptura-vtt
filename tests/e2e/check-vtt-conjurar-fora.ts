/**
 * CONJURAR SEM COMBATE ABERTO, pelo anel do token: a lista de magias, uma que
 * dura em si, uma contra alguém com teste e uma no mapa. Só a Mana é gasta,
 * o que dura fica valendo, encerra com Desfazer e entra no combate que começar.
 *
 * Uso: PORTA=3100 npx tsx tests/e2e/check-vtt-conjurar-fora.ts   (FOTOS=<pasta> guarda telas)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

import { personagemV12 } from "../fixtures/personagemV12";
loadDotenv({ path: ".env.local" });

function exigirEnv(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`${nome} ausente no .env.local`);
  return v;
}

const admin = createClient(exigirEnv("SUPABASE_URL"), exigirEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const anon = createClient(exigirEnv("SUPABASE_URL"), exigirEnv("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
const SENHA = "Fixture#12345";
const PREFIXO = "zz_e2e_ao_vivo";

let passou = 0;
let falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe: string) {
  if (ok) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const criados = { usuarios: [] as string[], campanhas: [] as string[] };

async function criarConta(papel: string): Promise<{ id: string; email: string }> {
  const email = `${PREFIXO}-${papel}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel },
  });
  if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
  criados.usuarios.push(data.user.id);
  return { id: data.user.id, email };
}

async function esperarAte(cond: () => Promise<boolean>, tetoMs = 10000): Promise<number | null> {
  const t0 = Date.now();
  while (Date.now() - t0 < tetoMs) {
    if (await cond()) return Date.now() - t0;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

interface Sessao { page: Page; errosDeCanal: string[]; fechar: () => Promise<void> }

async function abrirSessao(browser: Browser, email: string, campaignId: string): Promise<Sessao> {
  const { data, error } = await anon.auth.signInWithPassword({ email, password: SENHA });
  if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 }, ...(process.env.CALMO ? { reducedMotion: "reduce" as const } : {}) });
  await contexto.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 604800,
  }]);
  const page = await contexto.newPage();

  const errosDeCanal: string[] = [];
  const texto = (p: string | Buffer) => (typeof p === "string" ? p : Buffer.from(p).toString("utf8"));
  page.on("websocket", (ws) => {
    if (!ws.url().includes("supabase")) return;
    ws.on("framereceived", (f) => {
      const t = texto(f.payload);
      if (t.includes("Unable to subscribe") || t.includes('"status":"error"')) errosDeCanal.push(t.slice(0, 300));
    });
  });

  // Depois de uma edição, o servidor de desenvolvimento ainda compila a página.
  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector(".rv-ferramentas", { timeout: 30000 });
  return { page, errosDeCanal, fechar: () => contexto.close() };
}

async function limpar(): Promise<void> {
  // Confere o delete: antes ele falhava em silêncio e deixava a campanha
  // (e o personagem) no banco, apesar do "L (limpeza)" aprovado.
  for (const id of criados.campanhas) {
    await admin.from("characters").delete().eq("campaign_id", id);
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      const { error } = await admin.from("campaigns").delete().eq("id", id);
      if (!error) break;
      if (tentativa === 3) console.log(`AVISO: campanha ${id} não foi apagada: ${error.message}`);
      else await new Promise((r) => setTimeout(r, 1000));
    }
  }
  for (const id of criados.usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}

type Linha = { type: string; visibility: string; payload: Record<string, unknown> };

async function main(): Promise<void> {
  const fotos = process.env.FOTOS;
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_conjurar`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const NIVEIS = { cinetica: 1, material: 1, biotica: 1 };
  const magias = ["biotica_agucar_sentidos", "biotica_febre", "material_barreira", "cinetica_arranque"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" }));
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias, inventario: [] });
  const bentoId = await ficha("Bento", jogador.id, { inventario: [] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { atributos: { corpo: 1 }, recursos_atuais: { pv: 60 }, inventario: [] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 4, r: 12 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  type Ficha = { recursos_atuais: { pv: number; mana: number }; estado_jogo?: { pa_gastos?: number; reacoes_usadas?: number }; inventario: { itemNome: string; municaoAtual?: number; quantidade?: number }[] };
  const payload = async (characterId: string) => (await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as Ficha;
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as { participantes: { id: string }[]; efeitos?: { magia: string }[] } | undefined;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(9000); j.setDefaultTimeout(9000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await esperarAte(() => alvo.isEnabled(), 9000);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const peloAnel = async (p: Page, nome: string) => {
      const c = await meio(p, nome);
      const anel = p.locator(".rv-token-actions").getByRole("button", { name: /Conjurar/ });
      // Logo depois de abrir, a página ainda pode engolir o primeiro clique.
      await p.mouse.click(c.x, c.y);
      if ((await esperarAte(async () => (await t(p, "combate-recursos").count()) > 0, 5000)) === null) { await p.mouse.click(c.x, c.y); await t(p, "combate-recursos").waitFor(); }
      await p.keyboard.press("Shift+A");
      await anel.click();
      await p.locator(".cbt .atk").first().waitFor({ timeout: 20000 });
    };
    const magia = (p: Page, nome: RegExp) => p.locator(".cbt .atk", { hasText: nome }).first();
    const mana = async () => (await payload(corvoId)).recursos_atuais.mana;
    const valendo = async () => {
      const m = new Map<string, string>();
      for (const l of (await logs()).filter((x) => x.type === "magia_fora")) { for (const id of l.payload.tirar as string[]) m.delete(id); for (const e of l.payload.por as { id: string; magia: string }[]) m.set(e.id, e.magia); }
      return [...m.values()].sort().join();
    };
    /** No cartão de quem recebe ou no painel da magia. */
    const botao = (p: Page) => p.locator('[data-testid="magia-conjurar"], [data-testid="combate-conjurar"]').first();
    const semPa = (texto: string) => !/\bPA\b|Livre|Reação/.test(texto);

    // 1. A lista: todas as magias dele, só com a Mana.
    await peloAnel(j, "Corvo");
    const lista = (await j.locator(".cbt .atk").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
    await foto("1-lista", j);
    registrar("1a (as quatro magias, sem PA)", (await j.locator(".cbt .atk").count()) === 4 && semPa(lista), lista);
    registrar("1b (sem painel antigo)", (await t(j, "token-acao-painel").count()) === 0, "");
    await j.keyboard.press("Escape");
    registrar("1c (Esc fecha)", (await esperarAte(async () => (await j.locator(".cbt .atk").count()) === 0, 4000)) !== null, "");

    // 2. Em si, e dura.
    const m0 = await mana();
    await peloAnel(j, "Corvo"); await magia(j, /Aguçar/).click(); await j.waitForTimeout(400); await foto("2-agucar", j);
    if (!(await botao(j).count())) { const c = await meio(j, "Corvo"); await j.mouse.move(c.x, c.y); await j.mouse.click(c.x, c.y); await j.waitForTimeout(400); await foto("2-agucar-em-si", j); }
    await t(j, "combate-cartao").getByRole("button", { name: "Voltar" }).click();
    const mira = j.locator(".cbt").getByText(/clique em quem vai receber/i);
    registrar("2z (o X do cartão volta para a mira)", (await esperarAte(async () => (await mira.count()) === 1 && (await botao(j).count()) === 0, 4000)) !== null, "");
    await j.getByRole("button", { name: "Cancelar" }).click();
    registrar("2y (Cancelar encerra)", (await esperarAte(async () => (await mira.count()) === 0 && (await j.locator(".cbt .atk").count()) === 0, 4000)) !== null, "");
    await peloAnel(j, "Corvo"); await magia(j, /Aguçar/).click();
    if ((await esperarAte(async () => (await botao(j).count()) > 0, 1500)) === null) { const c = await meio(j, "Corvo"); await j.mouse.move(c.x, c.y); await j.mouse.click(c.x, c.y); }
    registrar("2a (o botão mostra só a Mana)", semPa(await botao(j).innerText()), (await botao(j).innerText()).replace(/\s+/g, " "));
    await rolar(j, botao(j));
    registrar("2b (fica valendo)", (await esperarAte(async () => (await valendo()) === "biotica_agucar_sentidos", 20000)) !== null, await valendo());
    registrar("2c (gasta Mana, não PA, e não cria combate)", (await mana()) < m0 && !(await payload(corvoId)).estado_jogo?.pa_gastos && (await trilha()) === undefined, `${m0} → ${await mana()}`);
    const encerrar = (p: Page) => t(p, "combate-recursos").getByRole("button", { name: /Aguçar/ });
    { const c = await meio(j, "Corvo"); await j.waitForTimeout(600); if (!(await t(j, "combate-recursos").count())) await j.mouse.click(c.x, c.y); }
    registrar("2d (aparece no cartão do canto)", (await esperarAte(async () => /Aguçar/.test((await t(j, "combate-recursos").innerText().catch(() => "")) + (await encerrar(j).count() ? "Aguçar" : "")), 9000)) !== null, "");
    await foto("2-valendo", j); await foto("2-valendo-narrador", n);

    // Encerrar pelo cartão, e Desfazer devolve.
    registrar("2e (magia só em si não oferece combate)", (await t(n, "troca-comecar-combate").count()) === 0, "");
    await encerrar(j).click();
    registrar("2f (encerra)", (await esperarAte(async () => (await valendo()) === "" && (await encerrar(j).count()) === 0, 9000)) !== null, await valendo());
    await j.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
    registrar("2g (desfazer devolve)", (await esperarAte(async () => (await valendo()) === "biotica_agucar_sentidos" && (await encerrar(j).count()) === 1, 9000)) !== null, await valendo());

    // 3. Contra alguém, com teste.
    await peloAnel(j, "Corvo"); await magia(j, /Febre/).click(); await j.waitForTimeout(300);
    { const c = await meio(j, "Sentinela"); await j.mouse.move(c.x, c.y); await j.mouse.click(c.x, c.y); }
    await botao(j).waitFor(); await foto("3-febre", j);
    registrar("3a (cartão do alvo só com a Mana)", semPa(await t(j, "combate-cartao").innerText()), (await t(j, "combate-cartao").innerText()).replace(/\s+/g, " "));
    await rolar(j, botao(j));
    const daMagia = (p: Page) => t(p, "combate-magia").filter({ hasText: /Febre/ });
    registrar("3b (a faixa chega ao narrador, com Começar combate)", (await esperarAte(async () => (await daMagia(n).count()) > 0 && (await t(n, "troca-comecar-combate").count()) === 1, 20000)) !== null, (await daMagia(n).allInnerTexts()).join(" ").replace(/\s+/g, " "));
    await foto("3-faixa-narrador", n); await foto("3-faixa-jogador", j);
    registrar("3c (o jogador não tem Começar combate, e ninguém vê PA)", (await t(j, "troca-comecar-combate").count()) === 0 && semPa((await daMagia(n).innerText()) + (await daMagia(j).innerText())), "");
    const resolver = async () => esperarAte(async () => {
      for (const q of ["magia-teste-vigor", "magia-responder"]) { const b = t(n, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await b.click({ timeout: 2000 }).catch(() => {}); }
      const dado = t(n, "magia-rolar-teste").first(); if (await dado.isVisible().catch(() => false)) await rolar(n, dado).catch(() => {});
      const dano = daMagia(j).getByRole("button", { name: /Rolar o dano/i }).first(); if (await dano.isVisible().catch(() => false)) await rolar(j, dano).catch(() => {});
      return (await logs()).some((l) => l.type === "magia_passo" && (l.payload.conjuracao as { magia: string; fim: unknown; resposta: unknown })?.magia === "biotica_febre" && !!(l.payload.conjuracao as { fim: unknown }).fim);
    }, 30000);
    const resolveu = await resolver(); await n.waitForTimeout(600); await foto("3-fim-narrador", n);
    registrar("3d (o teste resolve)", resolveu !== null, (await daMagia(n).allInnerTexts()).join(" ").replace(/\s+/g, " "));

    // 4. No mapa: a Barreira.
    await peloAnel(j, "Corvo"); await magia(j, /Barreira/).click(); await j.waitForTimeout(300);
    { const c = await meio(j, "Corvo"); await j.mouse.move(c.x + 90, c.y - 60, { steps: 4 }); await j.waitForTimeout(200); await foto("4-mira", j); await j.mouse.click(c.x + 90, c.y - 60); }
    await botao(j).waitFor(); await foto("4-barreira", j);
    await rolar(j, botao(j));
    registrar("4a (a Barreira fica no mapa)", (await esperarAte(async () => /material_barreira/.test(await valendo()), 20000)) !== null, await valendo());
    registrar("4b (o narrador vê)", (await esperarAte(async () => (await n.getByRole("button", { name: /Barreira|Parede/ }).count()) > 0, 9000)) !== null, "");
    await foto("4-no-mapa", n);

    // 5. O combate começa e leva o que está valendo.
    const antes = await valendo();
    const comecar = t(n, "troca-comecar-combate");
    if (await comecar.count()) await comecar.first().click(); else { await peloAnel(j, "Corvo"); await magia(j, /Febre/).click(); await j.waitForTimeout(300); const c = await meio(j, "Sentinela"); await j.mouse.move(c.x, c.y); await j.mouse.click(c.x, c.y); await rolar(j, botao(j)); await comecar.waitFor({ timeout: 20000 }); await comecar.click(); }
    registrar("5a (o combate recebe as magias)", (await esperarAte(async () => { const e = (await trilha())?.efeitos?.map((x) => x.magia) ?? []; return ["biotica_agucar_sentidos", "material_barreira"].every((x) => e.includes(x)); }, 15000)) !== null, `${antes} → ${JSON.stringify((await trilha())?.efeitos?.map((x) => x.magia))}`);
    registrar("5b (e fora não sobra nada)", (await esperarAte(async () => (await valendo()) === "", 6000)) !== null, await valendo());
    await foto("5-combate", n);
    registrar("Z (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
  } catch (e) {
    if (fotos && J && N) { await J.page.screenshot({ path: `${fotos}/erro-j.png` }).catch(() => {}); await N.page.screenshot({ path: `${fotos}/erro-n.png` }).catch(() => {}); }
    console.error(errosDePagina.slice(0, 5).join("\n"));
    throw e;
  } finally {
    await N?.fechar().catch(() => {}); await J?.fechar().catch(() => {});
    await browser.close();
  }
}

main()
  .catch((e) => { falhou++; console.error(`Erro: ${e instanceof Error ? e.message : e}`); })
  .finally(async () => { await limpar(); console.log(`\n${passou} ok, ${falhou} falhas`); process.exit(falhou ? 1 : 0); });
