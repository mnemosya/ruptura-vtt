/**
 * USAR ITEM E AÇÕES SEM COMBATE, pelo anel do token: curar outra pessoa, a si
 * mesmo, lançar uma granada, Usar Perícia, Postura, Levantar, e uma magia de
 * nível alto, que ainda abre pela ficha. Nada gasta PA nem começa combate.
 *
 * Uso: PORTA=3100 npx tsx tests/e2e/check-vtt-itens-acoes-fora.ts   (FOTOS=<pasta> guarda telas)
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
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_itens`, owner_id: narrador.id });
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
  const NIVEIS = { cinetica: 3, material: 1, biotica: 1 };
  const magias = ["biotica_agucar_sentidos", "biotica_febre", "material_barreira", "cinetica_cadencia"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" }));
  const item = (itemSlug: string, itemNome: string, categoria: string, estado: string, quantidade: number) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade, estado, adquiridoEm: "2026-12-01T00:00:00Z" });
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, niveis_vertente: NIVEIS, estado_jogo: { pa_gastos: 3, reacoes_usadas: 0 }, recursos_atuais: { pv: 3, mana: 60 }, magias_aprendidas: magias, inventario: [item("farmacia_injetor_nanocurativo", "Injetor nanocurativo", "farmacia", "acesso_rapido", 3), { ...item("armas_metralhadora", "Metralhadora", "arma", "empunhado", 1), municaoAtual: 100, municaoMax: 100 }, item("explosivos_granada_explosiva", "Granada explosiva", "explosivo", "mochila", 2)] });
  const bentoId = await ficha("Bento", jogador.id, { recursos_atuais: { pv: 2 }, inventario: [] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { atributos: { corpo: 1 }, recursos_atuais: { pv: 60 }, inventario: [] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 7, r: 9 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  type Ficha = { condicoes_ativas?: { conditionId?: string; ativa?: boolean }[]; recursos_atuais: { pv: number; mana: number }; estado_jogo?: { pa_gastos?: number; reacoes_usadas?: number }; inventario: { itemNome: string; municaoAtual?: number; quantidade?: number }[] };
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
    const peloAnel = async (p: Page, nome: string, fatia: RegExp) => {
      const c = await meio(p, nome);
      await p.mouse.click(c.x, c.y);
      if ((await esperarAte(async () => (await t(p, "combate-recursos").count()) > 0, 5000)) === null) { await p.mouse.click(c.x, c.y); await t(p, "combate-recursos").waitFor(); }
      await p.keyboard.press("Shift+A");
      await p.locator(".rv-token-actions").getByRole("button", { name: fatia }).click();
      await t(p, "combate-cartao").waitFor({ timeout: 20000 });
    };
    const cartao = (p: Page) => t(p, "combate-cartao"), linhas = (p: Page, nome: RegExp) => cartao(p).locator(".atk", { hasText: nome });
    const texto = async (p: Page) => (await cartao(p).innerText()).replace(/\s+/g, " ");
    const semPa = (x: string) => !/\bPA\b|Livre|Reação/.test(x);
    const quantos = async (nome: string) => (await payload(corvoId)).inventario.find((x) => x.itemNome === nome)?.quantidade ?? 0;
    const pv = async (c: string) => (await payload(c)).recursos_atuais.pv, pa = async () => (await payload(corvoId)).estado_jogo?.pa_gastos;

    // 1. Curar quem está ao lado, com os PA já gastos na ficha.
    await peloAnel(j, "Corvo", /item/i);
    await linhas(j, /Injetor/).waitFor({ timeout: 20000 }); await foto("1-itens", j);
    registrar("1a (Acesso Rápido e Mochila, sem PA nem painel antigo)", /Acesso Rápido.*Injetor.*Mochila.*Granada/i.test(await texto(j)) && semPa(await texto(j)) && (await t(j, "token-acao-painel").count()) === 0, await texto(j));
    await linhas(j, /Injetor/).click();
    await t(j, `item-em-${id("Bento")}`).click(); await foto("1-em-quem", j);
    registrar("1b (escolhe em quem)", (await t(j, `item-em-${id("Bento")}`).getAttribute("aria-pressed")) === "true" && semPa(await texto(j)), await texto(j));
    await t(j, "item-usar").click();
    registrar("1c (cura o aliado e gasta o item)", (await esperarAte(async () => (await pv(bentoId)) > 2 && (await quantos("Injetor nanocurativo")) === 2, 25000)) !== null, `PV ${await pv(bentoId)}, restam ${await quantos("Injetor nanocurativo")}`);
    registrar("1d (não mexe nos PA)", (await esperarAte(async () => (await pa()) === 3, 6000)) !== null, String(await pa()));
    await foto("1-depois", j);

    // 2. Em si, e uma granada.
    await j.waitForTimeout(1500);
    await peloAnel(j, "Corvo", /item/i); await linhas(j, /Injetor/).click(); await t(j, "item-usar").click();
    registrar("2a (cura a si)", (await esperarAte(async () => (await pv(corvoId)) > 3 && (await quantos("Injetor nanocurativo")) === 1, 25000)) !== null, `PV ${await pv(corvoId)}`);
    await j.waitForTimeout(1500);
    await peloAnel(j, "Corvo", /item/i); await linhas(j, /Granada/).click(); await foto("2-granada", j);
    registrar("2b (granada não pergunta em quem)", (await cartao(j).getByRole("group", { name: "Em quem" }).count()) === 0, await texto(j));
    await t(j, "item-usar").click();
    registrar("2c (gasta a granada, não os PA)", (await esperarAte(async () => (await quantos("Granada explosiva")) === 1, 25000)) !== null && (await pa()) === 3, `${await quantos("Granada explosiva")} · PA ${await pa()}`);

    // 3. Ações: Postura com Desfazer, Perícia e Levantar.
    await j.waitForTimeout(1500);
    await peloAnel(j, "Corvo", /Ações/); await cartao(j).getByRole("button", { name: /Usar Perícia/ }).waitFor({ timeout: 20000 }); await foto("3-acoes", j);
    const acoes = await texto(j);
    registrar("3a (Postura e Perícia; sem Preparar turno, Interagir nem PA)", /Postura defensiva/i.test(acoes) && !/Preparar turno|Interagir|Correr/i.test(acoes) && semPa(acoes), acoes);
    await cartao(j).getByRole("button", { name: /Postura defensiva/ }).click();
    const postura = async () => (await logs()).filter((l) => l.type === "magia_fora" && l.payload.corpos).map((l) => (l.payload.corpos as Record<string, { postura?: string | null }>)[id("Corvo")]?.postura).at(-1);
    registrar("3b (a Postura fica)", (await esperarAte(async () => (await postura()) === "defensiva", 20000)) !== null, String(await postura()));
    await j.waitForTimeout(800); await peloAnel(j, "Corvo", /Ações/); await foto("3-postura", j);
    registrar("3c (e aparece ligada)", (await esperarAte(async () => (await cartao(j).locator('[aria-pressed="true"], .on, .sl', { hasText: /Postura defensiva/ }).count()) > 0, 6000)) !== null, "");
    await j.keyboard.press("Escape");
    await j.keyboard.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
    registrar("3d (Desfazer tira)", (await esperarAte(async () => (await postura()) === null, 20000)) !== null, String(await postura()));

    await peloAnel(j, "Corvo", /Ações/); await cartao(j).getByRole("button", { name: /Usar Perícia/ }).click();
    await j.waitForTimeout(300); await foto("4-pericia", j);
await cartao(j).getByRole("button", { name: /Percepção/ }).click();
    await rolar(j, t(j, "combate-tentar"));
    const prova = (p: Page) => t(p, "combate-prova");
    registrar("4a (o narrador recebe a CD para escolher)", (await esperarAte(async () => (await t(n, "prova-cds").count()) > 0, 20000)) !== null, (await prova(n).allInnerTexts()).join(" ").replace(/\s+/g, " "));
    await foto("4-narrador", n);
    registrar("4b (sem PA)", semPa(await prova(n).innerText()), "");
    await t(n, "prova-cds").locator("button").first().click(); await t(n, "prova-liberar").click();
    registrar("4c (o resultado sai para o jogador)", (await esperarAte(async () => (await prova(j).getAttribute("data-fase").catch(() => null)) === "fim", 15000)) !== null, (await prova(j).allInnerTexts()).join(" ").replace(/\s+/g, " "));
    await foto("4-fim", j);

    // 5. Caído, Levantar aparece e resolve.
    await admin.from("characters").update({ payload: { ...(await payload(corvoId)), condicoes_ativas: [{ id: randomUUID(), conditionId: "caido", nome: "Caído", ativa: true, aplicadaEm: "2026-12-01T00:00:00Z" }] } }).eq("id", corvoId);
    await j.waitForTimeout(2500);
    await peloAnel(j, "Corvo", /Ações/); await foto("5-caido", j);
    await cartao(j).getByRole("button", { name: /Levantar/ }).click();
    registrar("5a (Levantar tira o Caído)", (await esperarAte(async () => !((await payload(corvoId)).condicoes_ativas ?? []).some((x) => x.conditionId === "caido" && x.ativa !== false), 20000)) !== null, JSON.stringify((await payload(corvoId)).condicoes_ativas));

    // 6. Uma magia de nível 3 ainda abre pela ficha, sem PA.
    await peloAnel(j, "Corvo", /Conjurar/); await linhas(j, /Cadência/).waitFor({ timeout: 15000 }); await foto("6-lista", j); await linhas(j, /Cadência/).click();
    const antigo = t(j, "token-acao-painel");
    registrar("6a (a magia de nível alto abre pela ficha, sem PA)", (await esperarAte(async () => (await antigo.count()) > 0, 15000)) !== null && !/\bPA\b/.test(await antigo.innerText()), (await antigo.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200));
    await foto("6-antiga", j);
    // 7. Atacar pela ficha: ela fecha e a arma já vem escolhida no mapa.
    await j.keyboard.press("Escape"); await j.waitForTimeout(500);
    if (await antigo.count()) await j.getByRole("button", { name: /Fechar/ }).last().click();
    await t(j, "combate-recursos").getByText("Corvo", { exact: true }).click();
    await j.getByRole("tab", { name: /Equipamentos/ }).or(j.getByRole("button", { name: /Equipamentos/ })).first().click({ timeout: 30000 });
    await foto("7-ficha", j);
    await j.getByText("Primária", { exact: true }).first().click({ position: { x: 20, y: -30 }, force: true });
    await j.getByRole("button", { name: /^Atacar/ }).first().click({ timeout: 15000 }); await j.waitForTimeout(900);
    const sera = await meio(j, "Sentinela"); await j.mouse.move(sera.x - 60, sera.y - 60, { steps: 4 }); await j.mouse.click(sera.x, sera.y);
    await cartao(j).waitFor({ timeout: 12000 }); await foto("7-atacar", j);
    registrar("7a (Atacar da ficha usa o cartão do combate, na arma, sem PA)", /Metralhadora/i.test(await texto(j)) && semPa(await texto(j)) && (await antigo.count()) === 0, (await texto(j)).slice(0, 200));
    registrar("8 (nenhum combate foi criado)", (await trilha()) === undefined, "");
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
