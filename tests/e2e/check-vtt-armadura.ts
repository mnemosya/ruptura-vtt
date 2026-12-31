/**
 * A ARMADURA FORA DA FICHA: as peças ao lado do cartão de recursos, o ajuste
 * à mão, e os botões de "Onde acertou" com o ícone da peça (e a MIT só para
 * quem pode ver).
 *
 * Uso: npx tsx tests/e2e/check-vtt-armadura.ts   (FOTOS=<pasta> guarda telas)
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
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_armadura`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const veste = (slug: string, nome: string, extra: object = {}) => item(`armaduras_e_escudos_${slug}`, nome, "armadura", { estado: "equipado", equipadoDefensivo: true, equipamentoSlot: "armadura", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 1, engenharia: 3 }, recursos_atuais: { pv: 60, mana: 60 }, niveis_vertente: { material: 1 }, magias_aprendidas: [{ id: randomUUID(), spellSlug: "material_consertar", aprendidaEm: "2026-12-01T00:00:00Z" }], inventario: [metralhadora(),
    veste("capacete_composto", "Capacete Composto"), veste("conjunto_composto", "Conjunto Composto", { mitPorRegiao: { tronco: 3, bracos: 4, pernas: 4 } }),
    item("armaduras_e_escudos_escudo_balistico", "Escudo balístico", "escudo", { equipadoDefensivo: true, equipamentoSlot: "escudo", pdAtual: 9 }),
    item("ferramentas_e_utilidades_kit_de_reparo", "Kit de reparo", "ferramenta")] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 60 }, pericias: { pontaria: 3, reflexos: 1 }, inventario: [metralhadora(), veste("colete_composto", "Colete Composto"), veste("perneiras_compostas", "Perneiras Compostas")] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  type Peca = { itemNome: string; mitAtual?: number; mitPorRegiao?: Record<string, number>; pdAtual?: number };
  const inventario = async (characterId: string) => ((await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as { inventario: Peca[] }).inventario;
  const peca = async (characterId: string, nome: string) => (await inventario(characterId)).find((x) => x.itemNome === nome)!;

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
    const foto = async (nome: string, p: Page, clip?: { x: number; y: number; width: number; height: number }) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png`, ...(clip ? { clip } : {}) }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const espera = async (p: Page, fase: string, teto = 20000) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto);
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await esperarAte(() => alvo.isEnabled(), 9000);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const escolher = async (p: Page, nome: string) => { const c = await meio(p, nome); await p.mouse.click(c.x, c.y); };
    const texto = async (l: ReturnType<Page["locator"]>) => (await l.innerText()).replace(/\s+/g, "");
    const cantoDoCartao = { x: 0, y: 0, width: 700, height: 190 };

    // 1. As peças ao lado do cartão de quem a pessoa controla.
    await escolher(j, "Corvo");
    registrar("1a (as peças aparecem ao lado do cartão)", (await esperarAte(async () => (await t(j, "combate-armadura").count()) > 0, 30000)) !== null, "");
    const lidas = await Promise.all(["cabeca", "tronco", "bracos", "pernas"].map((r) => texto(t(j, `combate-armadura-${r}`))));
    registrar("1b (uma por Região, com a MIT de cada uma)", lidas.join(" ") === "4/4 3/4 4/4 4/4", lidas.join(" "));
    registrar("1c (o Conjunto, que cobre três Regiões, leva a marca nas três)", (await t(j, "combate-armadura").locator(".pju").count()) === 3, "");
    registrar("1d (o escudo entra como PD)", /PD9\/12/.test(await texto(t(j, "combate-escudo"))), await texto(t(j, "combate-escudo")));
    await foto("1-cartao", j, cantoDoCartao);

    // 2. Ajuste à mão: a peça vira – e +.
    await t(j, "combate-armadura-tronco").click();
    await foto("2-ajuste", j, cantoDoCartao);
    await j.getByRole("button", { name: "Tirar 1 de MIT: Tronco" }).click();
    registrar("2a (tirar 1 muda só aquela Região na ficha)", (await esperarAte(async () => { const m = (await peca(corvoId, "Conjunto Composto")).mitPorRegiao; return m?.tronco === 2 && m.bracos === 4 && m.pernas === 4; }, 12000)) !== null, JSON.stringify((await peca(corvoId, "Conjunto Composto")).mitPorRegiao));
    await j.keyboard.press("Escape");
    registrar("2b (Esc fecha o ajuste com o valor novo)", (await esperarAte(async () => (await texto(t(j, "combate-armadura-tronco"))) === "2/4", 6000)) !== null, await texto(t(j, "combate-armadura-tronco")));

    // 3. Onde acertou: o jogador vê onde o PN tem armadura; o narrador vê a MIT.
    await escolher(j, "Corvo");
    await j.keyboard.press("Shift+A");
    await j.locator(".rv-token-actions").getByRole("button", { name: /Atacar/ }).click();
    const c = await meio(j, "Sentinela"); await j.mouse.move(c.x, c.y); await j.mouse.click(c.x, c.y); await j.waitForSelector('[data-testid="combate-cartao"]');
    const arma = t(j, "combate-cartao").locator(".atk", { hasText: /Metralhadora/ });
    await arma.waitFor({ timeout: 20000 }); await arma.click();
    await t(j, "combate-ajustar").click();
    for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
    await rolar(j, t(j, "combate-atacar"));
    registrar("3a (o acerto chega)", (await espera(j, "regiao")) !== null && (await espera(n, "regiao", 9000)) !== null, "");
    const icones = async (p: Page) => Promise.all(["cabeca", "tronco", "bracos", "pernas"].map(async (r) => `${await t(p, `troca-regiao-${r}`).locator(":scope > svg").count()}${await t(p, `troca-regiao-${r}`).locator("em").count() ? await texto(t(p, `troca-regiao-${r}`).locator("em")) : "-"}`));
    registrar("3b (jogador: ícone no Tronco e nas Pernas, riscado nas outras, sem número)", (await icones(j)).join(" ") === "0- 1- 0- 1-", (await icones(j)).join(" "));
    await n.getByRole("button", { name: /Responder por Corvo/ }).click();
    registrar("3c (narrador, respondendo por quem atacou: o ícone e a MIT)", (await esperarAte(async () => (await icones(n)).join(" ") === "0- 15 0- 14", 12000)) !== null, (await icones(n)).join(" "));
    const naFaixa = async (p: Page) => { const b = (await faixa(p).boundingBox())!; return { x: Math.max(0, b.x - 10), y: Math.max(0, b.y - 10), width: b.width + 20, height: b.height + 20 }; };
    await foto("3-faixa-jogador", j, await naFaixa(j)); await foto("3-faixa-narrador", n, await naFaixa(n));
    const comDica = async (p: Page, r: string) => { const c = await naFaixa(p); return { ...c, y: Math.max(0, c.y - 40), height: c.height + 40 }; };
    const dicaDe = async (p: Page, r: string) => { const b = (await t(p, `troca-regiao-${r}`).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); const d = p.locator('body > .rv-dica-portal [role="tooltip"]'); await d.waitFor({ timeout: 5000 }).catch(() => {}); return (await d.count()) ? { texto: await texto(d), caixa: (await d.boundingBox())! } : null; };
    for (const r of ["cabeca", "bracos"]) {
      const livre = await t(j, `troca-regiao-${r}`).isEnabled(), d = await dicaDe(j, r);
      registrar(`3d (a dica de ${r} abre inteira${livre ? "" : ", com o botão desligado"})`, !!d && d.caixa.x >= 0 && (livre ? d.texto === "Semarmadura" : d.texto.startsWith("Esteacerto")), JSON.stringify(d));
      await foto(`3-dica-${r}`, j, await comDica(j, r));
    }
    await dicaDe(n, "tronco"); await foto("3-dica-narrador", n, await comDica(n, "tronco"));

    // 4. O golpe gasta a peça, e o cartão do PN mostra.
    await t(j, "troca-regiao-tronco").click(); await rolar(j, t(j, "troca-rolar-dano"));
    registrar("4a (o Colete perde 1 de MIT)", (await esperarAte(async () => (await peca(sentinelaId, "Colete Composto")).mitAtual === 4, 25000)) !== null, String((await peca(sentinelaId, "Colete Composto")).mitAtual));
    await escolher(n, "Sentinela");
    registrar("4b (o narrador vê as peças do PN)", (await esperarAte(async () => (await t(n, "combate-armadura-tronco").count()) > 0 && (await texto(t(n, "combate-armadura-tronco"))).startsWith("4/5"), 15000)) !== null, (await t(n, "combate-armadura").count()) ? await texto(t(n, "combate-armadura")) : "sem peças");
    registrar("4c (Cabeça e Braços do PN: sem armadura)", (await t(n, "combate-armadura").locator(".pc.nada").count()) === 2, "");
    await foto("4-cartao-narrador", n, cantoDoCartao);
    // 5. Em combate, quem tem Consertar ganha o "+" nas peças danificadas.
    await n.keyboard.press("Escape"); await n.keyboard.press("l");
    await t(n, "combate-comecar").click();
    await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 30000 });
    await n.waitForTimeout(600);
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    registrar("5a (o + aparece só na peça danificada)", (await esperarAte(async () => (await t(j, "combate-consertar-tronco").count()) === 1, 15000)) !== null && (await t(j, "combate-consertar-cabeca").count()) === 0, "");
    await foto("5-consertar", j, cantoDoCartao);
    await t(j, "combate-consertar-tronco").click();
    await j.waitForSelector('[data-testid="combate-cartao"]');
    const noCartao = (await t(j, "combate-cartao").innerText()).replace(/\s+/g, " ");
    registrar("5b (abre o Consertar em si mesmo)", /EM SI/i.test(noCartao) && /Recupera 1d6 MIT/.test(noCartao), noCartao.slice(0, 200));
    registrar("5c (já com Armadura escolhida)", (await t(j, "combate-cartao").locator('button[aria-pressed="true"]', { hasText: /Armadura/ }).count()) === 1, "");
    await foto("5-cartao-consertar", j);
    // 6. Reparar com o Kit de Reparo, pelo botão direito na peça.
    await j.keyboard.press("Escape"); await j.waitForTimeout(300); await j.keyboard.press("Escape"); await j.waitForTimeout(300);
    const troncoAntes = ((await peca(corvoId, "Conjunto Composto")).mitPorRegiao?.tronco ?? 0);
    await t(j, "combate-armadura-tronco").click({ button: "right" });
    const reparar = j.getByRole("menuitem", { name: /Reparar/ });
    registrar("6a (o menu da peça tem Reparar, com o kit e o custo)", (await esperarAte(async () => (await reparar.count()) === 1, 8000)) !== null, (await reparar.innerText().catch(() => "")).replace(/\s+/g, " "));
    await foto("6-menu", j);
    await reparar.click();
    const prova = (p: Page) => p.locator('[data-testid="combate-prova"][data-acao="reparar"]');
    registrar("6b (abre o teste de Reparar)", (await esperarAte(async () => (await prova(j).count()) === 1, 20000)) !== null, "");
    // Com a liberação automática ligada, o botão some sozinho.
    await t(n, "prova-liberar").click({ timeout: 6000 }).catch(() => {});
    await t(j, "prova-dano").click({ timeout: 20000 });
    await foto("6-reparo", j);
    const fim = await esperarAte(async () => (await prova(j).getAttribute("data-fase", { timeout: 500 }).catch(() => null)) === "fim", 25000);
    const resultado = fim === null ? "" : (await t(j, "prova-resultado").innerText()).replace(/\s+/g, " ");
    registrar("6c (o reparo vale: MIT na armadura)", /^\+\d .*MIT na armadura de Corvo/.test(resultado), resultado);
    await foto("6-fim", j);
    const kit = await peca(corvoId, "Kit de reparo"), conjunto = await peca(corvoId, "Conjunto Composto");
    registrar("6d (gasta 1 dos 3 usos do kit)", (kit as { cargasAtual?: number }).cargasAtual === 2, JSON.stringify((kit as { cargasAtual?: number }).cargasAtual));
    const mais = Number(/^\+(\d)/.exec(resultado)?.[1] ?? -1), tronco = (conjunto as { mitPorRegiao?: Record<string, number> }).mitPorRegiao?.tronco;
    registrar("6e (a MIT do Tronco sobe o que a faixa diz)", tronco === troncoAntes + mais, `tronco ${tronco}, faixa +${mais}`);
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
