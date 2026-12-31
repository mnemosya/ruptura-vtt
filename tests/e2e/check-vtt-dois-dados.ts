/**
 * Quem é magista rola os dois dados em todo teste: resistir a magia, conjurar,
 * Sobressalto, veneno e Trama. A escolha aparece para quem testa, em qualquer
 * tela; o ponto é cobrado uma vez e volta com a ação.
 *
 * Os dados são trocados na ida ao servidor: o Normal cai 1 e o de Sobrecarga, 10.
 * Uso: npx tsx tests/e2e/check-vtt-dois-dados.ts   (FOTOS=<pasta>; PARTES=1,2)
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { expandirPainelDaSessao, recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

import { tramaNova } from "../../src/features/vtt/dominio/trama";
import { lerEstado, verTrama } from "../../src/features/vtt/dominio/tramaSessao";
import { emMetros } from "../../src/features/vtt/combate/area";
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

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".rv-ferramentas", { timeout: 120000 }).catch(async (e) => { console.log((await page.locator("body").innerText()).slice(0, 600)); throw e; });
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
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_dois_dados`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 30, altura: 20 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const magias = ["cognitiva_modular_emocao", "cinetica_telecinese", "sinaptica_sonda", "biotica_sobressalto", "cognitiva_hesitacao"]
    .map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" }));
  const nivel2 = process.env.NIVEL === "2";
  if (nivel2) magias.push(...["energetica_rajada_elemental", "energetica_revestimento", "biotica_esporos", "cinetica_defletir_projetil", "material_escudo_instintivo", "material_arsenal", "cinetica_troca"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" })));
  const doPainel = nivel2 && (process.env.PARTES === "P" || process.env.PARTES === "G");
  if (doPainel) magias.push(...["energetica_transposicao_sonora", "energetica_ressonancia", "energetica_modulacao", "energetica_termografia", "material_estilhacar", "energetica_crioforma", "sinaptica_enlace", "cinetica_mao_invisivel"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" })));
  const armas = nivel2 ? { inventario: [{ id: randomUUID(), itemSlug: "armas_pistola_pesada", itemNome: "Pistola pesada", categoria: "arma", quantidade: 1, estado: "empunhado", municaoAtual: 8 }] } : {};
  const daMochila = [["armas_dl_8_cry_havoc_pistola_automatica", "DL-8 Cry Havoc (Pistola automática)", "arma", "mochila"], ["armas_armas_corpo_a_corpo_faca", "Faca", "arma", "acesso_rapido"], ["ferramentas_e_utilidades_lanterna_runica", "Lanterna rúnica", "ferramenta", "mochila"]]
    .map(([itemSlug, itemNome, categoria, estado]) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado, municaoAtual: 8 }));
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const NIVEIS = { cinetica: 2, cognitiva: 1, material: 1, biotica: 1, sinaptica: 1, ...(process.env.NIVEL === "2" ? { energetica: 2, biotica: 2, material: 2 } : {}), ...(doPainel ? { sinaptica: 2, cognitiva: 2 } : {}) };
  const facas = process.env.PARTES !== "" && nivel2 && (!process.env.PARTES || process.env.PARTES.includes("V")) ? [{ id: randomUUID(), itemSlug: "armas_facas_de_arremesso", itemNome: "Facas de Arremesso", categoria: "arma", quantidade: 4, estado: "empunhado" }] : [];
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 3 }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias, inventario: [{ id: randomUUID(), itemSlug: "explosivos_granada_explosiva", itemNome: "Granada Explosiva", categoria: "explosivo", quantidade: 2, estado: "acesso_rapido", adquiridoEm: "2026-12-01T00:00:00Z" }], ...(nivel2 ? { inventario: [...armas.inventario!, ...facas, ...daMochila] } : {}) });
  const pnId = await ficha("Sentinela", narrador.id, { token_moldura: { moldura: "duplo", cor: "neutra", brilho: false }, atributos: process.env.PARTES === "S" && !nivel2 ? { corpo: 3, mente: 3, animo: 3 } : { corpo: 1 }, pericias: { reflexos: 1, luta: 3, ...(process.env.PARTES === "S" && !nivel2 ? { vigor: 3, vontade: 3 } : {}) }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias, ...armas,
    ...(process.env.PARTES === "V" ? { inventario: [...(armas.inventario ?? []), { id: randomUUID(), itemSlug: "armaduras_e_escudos_colete_composto", itemNome: "Colete Composto", categoria: "armadura", quantidade: 1, estado: "equipado", equipadoDefensivo: true, equipamentoSlot: "armadura" }] } : {}) });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: null, nome: "Bento", sigla: "BE", lado: "pj", q: 5, r: 9 },
    { ...comum, character_id: pnId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 11, r: 10 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  // Um terminal e uma câmera na cena, para a Sonda achar.
  const { classe, malha } = tramaNova("civil"), els = Object.values(malha.els);
  els.find((e) => e.t === "ent")!.ponto = { q: 8, r: 6 };
  const no = els.find((e) => e.t !== "ent" && e.t !== "tra")!;
  no.t = "sis"; no.liga = [{ k: "camera", id: "cam", n: "Câmera", p: { q: 10, r: 6 }, dir: 0 }];
  const { error: e3 } = await admin.from("vtt_tramas").insert({
    scene_id: sceneId, campaign_id: campaignId, nome: "Doca", classe, malha,
    visao: verTrama({ id: "doca", nome: "Doca", classe, auto: false, malha, estado: lerEstado(null) }),
  });
  if (e3) throw new Error(e3.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  type Efeito = { id: string; magia: string; em: string | null; esferas: number | null; lugar: { forma: string } | null; feito: boolean };
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as { efeitos?: Efeito[]; participantes: { id: string; paGasto: number; reacoesGastas?: number }[] } | undefined;
  const efeito = async (magia: string) => (await trilha())?.efeitos?.find((e) => e.magia === magia);
  const casa = async (nome: string) => { const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id(nome)).single(); return `${data!.q},${data!.r}`; };

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", ...(process.env.P3 ? ["--force-color-profile=display-p3-d65"] : [])] });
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
    // O que o servidor recusou, com a hora: ajuda a achar o passo.
    // TEMPOS=1: quanto cada ação levou, da saída da tela até a resposta.
    if (process.env.TEMPOS) for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) p.on("request", (q) => {
      if (q.method() !== "POST" || !q.headers()["next-action"]) return;
      const saiu = Date.now(), corpo = (q.postData() ?? "").replace(/\s+/g, " ").slice(0, 90);
      void q.response().then((r) => { if (!r) throw new Error(); }).then(() => console.log(`   [${new Date(saiu).toISOString().slice(14, 23)}] ${quem} ${Date.now() - saiu}ms ${q.headers()["next-action"].slice(0, 8)} ${corpo}`), () => console.log(`   ${quem} sem resposta ${corpo}`));
    });
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) p.on("response", (r) => {
      if (r.request().headers()["next-action"]) void r.text().then((x) => { const erro = /"ok":false[^}]*/.exec(x); if (erro) console.log(`   ${quem}: ${erro[0].slice(0, 200)}`); }).catch(() => {});
    });
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-magia"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const espera = async (p: Page, fase: string, teto = 15000) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto);
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await alvo.waitFor(); await p.waitForTimeout(250);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const cartao = (p: Page) => t(p, "combate-cartao");
    const abrirMenu = async (p: Page, nome: string) => { if (p === j) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao(p).waitFor(); await p.waitForTimeout(200); };
    /** No próprio cartão, as magias ficam em tela própria. */
    const abrirAlvo = async (p: Page, nome: string) => { await abrirMenu(p, nome); if (p === j && nome === "Corvo") { await t(p, "combate-magias").click(); await p.waitForTimeout(200); } };
    /** Um ponto do mapa, contado do token. */
    const ponto = async (p: Page, nome: string, dx: number, dy: number) => { const c = await meio(p, nome); return { x: c.x + dx, y: c.y + dy }; };
    const clicar = async (p: Page, q: { x: number; y: number }) => { await p.mouse.move(q.x, q.y); await p.waitForTimeout(120); await p.mouse.click(q.x, q.y); await p.waitForTimeout(200); };
    /** Ninguém fica sem PA no meio do teste: abre o turno de novo. */
    const folego = async () => {
      // A mesa ainda pode estar gravando a magia anterior por cima: confere, e abre de novo.
      for (let v = 0; v < 4; v++) {
        const { data } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single();
        const estado = data!.estado as { participantes: { paGasto: number; reacoesGastas?: number }[] };
        if (v && estado.participantes.every((x) => x.paGasto === 0)) break;
        for (const x of estado.participantes) { x.paGasto = 0; x.reacoesGastas = 0; }
        await admin.from("vtt_turn_tracks").update({ estado, revision: (data!.revision as number) + 1 }).eq("scene_id", sceneId);
        await n.waitForTimeout(700);
      }
      // Sem PA na tela, o Conjurar fica desligado: espera a tela saber.
      const pa = t(j, "combate-pa"); if (await pa.count()) await esperarAte(async () => (parseInt((await pa.getAttribute("aria-label", { timeout: 500 }).catch(() => "")) ?? "", 10) || 0) >= 3, 6000);
    };
    const nomeNoCartao = (p: Page, nome: string) => cartao(p).locator("button", { hasText: new RegExp(nome, "i") }).first();

    await n.keyboard.press("l");
    await t(n, "combate-comecar").click();
    await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 30000 });
    await n.waitForTimeout(600);
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(900);


    const parte = (k: string) => !process.env.PARTES || process.env.PARTES.split(",").includes(k);
    // O Normal vira 1 e o de Sobrecarga, 10; depois da troca, o que vale é o 10.
    for (const p of [n, j]) await p.route("**/*", async (rota) => {
      const q = rota.request(), corpo = q.postData();
      if (q.method() !== "POST" || !q.headers()["next-action"] || !corpo || !/"(outro|pago)":/.test(corpo)) return rota.fallback();
      const novo = corpo.replace(/"(dado|teste)":\d+,"outro":\d+/g, '"$1":1,"outro":10').replace(/"(dado|teste)":\d+,"pago":"/g, '"$1":10,"pago":"');
      return rota.fallback({ postData: novo });
    });
    const sobrecarga = async (qual: string) => ((await admin.from("characters").select("payload").eq("id", qual).single()).data!.payload as { sobrecarga_usada_dia?: number }).sobrecarga_usada_dia ?? 0;
    type Conj = { id: string; magia: string; pagos?: string[]; cancelada?: true; desfeita?: true; sobressalto?: { dado: number; sobrecarga?: true }; resposta: { dado: number; passou: boolean | null; sobrecarga?: true } | null };
    const conj = async () => (await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "magia_passo").order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload.conjuracao as Conj | undefined;
    const escolha = (p: Page) => t(p, "escolha-do-dado"), texto = async (p: Page) => (await escolha(p).innerText().catch(() => "")).replace(/\s+/g, " ");
    const pergunta = async (p: Page, teto = 30000) => (await esperarAte(async () => (await escolha(p).count()) > 0, teto)) !== null;
    const sumiu = async (p: Page) => (await esperarAte(async () => (await escolha(p).count()) === 0, 12000)) !== null;
    const agora = async (cond: () => Promise<boolean>, teto = 15000) => (await esperarAte(cond, teto)) !== null;

    // 1. O jogador conjura no PN magista: o teste do PN é automático, e a escolha é do narrador.
    if (parte("1")) {
      const antes = await sobrecarga(pnId);
      await folego(); await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Modular").click(); await j.waitForTimeout(200);
      await cartao(j).locator(".opl", { hasText: /Reduzir/ }).click(); await rolar(j, t(j, "combate-conjurar"));
      const veio = await pergunta(n, 45000); await foto("1-narrador", n); await foto("1-jogador", j);
      registrar("1a (o PN magista rola os dois, e o narrador escolhe)", veio && /Ficar com/i.test(await texto(n)) && (await escolha(j).count()) === 0, await texto(n));
      await t(n, "dado-sobrecarga").click();
      registrar("1b (trocou: o teste vale com o de Sobrecarga)", await agora(async () => { const c = await conj(); return c?.resposta?.dado === 10 && c.resposta.sobrecarga === true && c.pagos?.length === 1; }), JSON.stringify((await conj())?.resposta));
      registrar("1c (custou 1 ponto do PN, uma vez)", (await sobrecarga(pnId)) === antes + 1 && await sumiu(n), `${antes} → ${await sobrecarga(pnId)}`);
      await j.waitForTimeout(800); await foto("1-depois", n);
      await t(n, "magia-desfazer").click();
      registrar("1d (desfazer a magia devolve o ponto)", await agora(async () => (await sobrecarga(pnId)) === antes), `${await sobrecarga(pnId)}`);
    }

    // 2. O PN conjura no jogador e o narrador rola por ele: a pergunta vai para a tela do jogador.
    if (parte("2")) {
      const antes = await sobrecarga(corvoId);
      await folego(); await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click(); await n.waitForTimeout(900);
      await abrirAlvo(n, "Corvo"); await nomeNoCartao(n, "Telecinese").click(); await rolar(n, t(n, "combate-conjurar"));
      await espera(n, "teste"); await n.waitForTimeout(500); await t(n, "magia-teste-vigor").click();
      await espera(j, "resposta"); await n.waitForTimeout(500);
      if ((await t(n, "magia-responder").count()) > 0) await t(n, "magia-responder").click();
      await foto("2-mao-j", j); await rolar(n, t(n, "magia-rolar-teste"));
      const veio = await pergunta(j); await foto("2-jogador", j); await foto("2-narrador", n);
      registrar("2a (quem controla o personagem escolhe na própria tela)", veio && /Ficar com/i.test(await texto(j)), await texto(j));
      registrar("2b (o narrador espera, e pode responder no lugar)", /Corvo escolhe o dado/i.test(await texto(n)) && (await t(n, "dado-responder").count()) === 1, await texto(n));
      await t(j, "dado-ficar").click();
      registrar("2c (ficou com o Normal: nada é cobrado)", await agora(async () => { const c = await conj(); return !!c?.resposta && !c.resposta.sobrecarga && !c.pagos; }) && (await sobrecarga(corvoId)) === antes && await sumiu(n) && await sumiu(j), JSON.stringify((await conj())?.resposta));
      await n.waitForTimeout(600); const b = t(n, "magia-cancelar"); if (await b.count()) await b.first().click();
    }

    // 3. Granada: aqui quem age é quem testa.
    if (parte("3")) {
      const antes = await sobrecarga(corvoId);
      await folego();
      const granadas = async () => ((await admin.from("characters").select("payload").eq("id", corvoId).single()).data!.payload.inventario as { itemSlug: string; quantidade: number }[]).filter((x) => x.itemSlug === "explosivos_granada_explosiva").reduce((a, x) => a + x.quantidade, 0);
      await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(400); await foto("3-cartao", j); await j.locator('.lsw [role="menuitem"]', { hasText: /Granada Explosiva/i }).first().click(); await t(j, "combate-preparo").waitFor();
      await clicar(j, await ponto(j, "Vigia", 20, 60)); await cartao(j).waitFor(); await rolar(j, t(j, "combate-conjurar"));
      const veio = await pergunta(j); await foto("3-escolha", j);
      registrar("3a (quem arremessa rola os dois)", veio, await texto(j));
      if (veio) {
        await t(j, "dado-sobrecarga").click();
        registrar("3b (trocou: a granada sai, uma só, e cobra uma vez)", await agora(async () => (await granadas()) === 1 && (await sobrecarga(corvoId)) === antes + 1), `${await granadas()} · ${antes} → ${await sobrecarga(corvoId)}`);
      }
    }

    // 4. Sobressalto contra um ataque desarmado, com a mesa do jogador rolando.
    if (parte("4")) {
      const antes = await sobrecarga(corvoId);
      await admin.from("vtt_tokens").update({ q: 7, r: 10 }).eq("id", id("Corvo")); await admin.from("vtt_tokens").update({ q: 8, r: 10 }).eq("id", id("Sentinela"));
      await Promise.all([n, j].map(async (p) => { await p.reload(); await t(p, "combate-mesa").waitFor({ state: "attached", timeout: 30000 }); })); await n.waitForTimeout(1500);
      await folego(); await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click(); await n.waitForTimeout(900);
      await abrirAlvo(n, "Corvo"); await cartao(n).locator(".atk", { hasText: /Desarmado/i }).first().click(); await rolar(n, t(n, "combate-atacar"));
      await agora(async () => { if (await t(n, "troca-ficar").isVisible().catch(() => false)) await t(n, "troca-ficar").click().catch(() => {}); return (await t(j, "magia-sobressalto").count()) > 0; }, 25000);
      await foto("4-oferta", j); await rolar(j, t(j, "magia-sobressalto"));
      const veio = await pergunta(j); await foto("4-escolha", j);
      registrar("4a (o Sobressalto rola os dois)", veio, await texto(j));
      await t(j, "dado-sobrecarga").click();
      const ataque = async () => (await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_declared").order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload as { sobressalto?: { dado: number; passou: boolean }; pagos?: string[] } | undefined;
      registrar("4b (e o ataque guarda o dado trocado)", await agora(async () => (await ataque())?.sobressalto?.dado === 10 && (await ataque())?.pagos?.length === 1), JSON.stringify((await ataque())?.sobressalto));
      registrar("4c (cobrou uma vez)", (await sobrecarga(corvoId)) === antes + 1, `${antes} → ${await sobrecarga(corvoId)}`);
      await j.locator("button:visible", { hasText: /Ficar no lugar/i }).first().click(); await n.waitForTimeout(1500); await foto("4-narrador", n);
      await n.locator("button:visible", { hasText: /^\s*Recusar\s*$/i }).first().click();
      registrar("4d (recusar o ataque devolve o ponto)", await agora(async () => (await sobrecarga(corvoId)) === antes), `${await sobrecarga(corvoId)}`);
    }

    // 5. Mergulho na Trama pelo Ponto de Acesso, sem estar na tela dela.
    if (parte("5")) {
      const antes = await sobrecarga(corvoId);
      await folego(); await foto("5-antes", j); await t(j, "trama-ponto").first().click(); await j.waitForTimeout(900); await foto("5-ponto", j);
      await j.locator("button:visible", { hasText: /^\s*(Mergulhar|Conectar)/ }).last().click();
      const veio = await pergunta(j); await foto("5-escolha", j);
      registrar("5a (o teste da Trama rola os dois)", veio, await texto(j));
      if (veio) {
        await t(j, "dado-sobrecarga").click();
        const pedido = async () => (await admin.from("vtt_trama_pedidos").select("dados").order("created_at", { ascending: false }).limit(1)).data?.[0]?.dados as { teste?: { dado: number }; pagos?: string[] } | undefined;
        registrar("5b (o pedido leva o dado trocado)", await agora(async () => (await pedido())?.teste?.dado === 10 && (await pedido())?.pagos?.length === 1), JSON.stringify(await pedido()));
        if (!(await t(n, "trama-recusar").count())) await n.keyboard.press("h");
        await t(n, "trama-recusar").first().click();
        registrar("5c (recusar o pedido devolve o ponto)", await agora(async () => (await sobrecarga(corvoId)) === antes), `${antes} → ${await sobrecarga(corvoId)}`);
      }
    }

    // 6. Veneno no fim da rodada: aqui os dados são os da mesa, então repete até um deles pedir a escolha.
    if (parte("6")) {
      const cond = () => ({ id: randomUUID(), conditionId: "envenenado", nome: "envenenado", ativa: true, nivel: 1, aplicadaEm: new Date().toISOString() });
      const por = async (qual: string) => { const { data } = await admin.from("characters").select("payload").eq("id", qual).single(); await admin.from("characters").update({ payload: { ...data!.payload, condicoes_ativas: [cond()], atributos: { ...data!.payload.atributos, corpo: 3 } } }).eq("id", qual); };
      let veio = false;
      for (let v = 0; v < 6 && !veio; v++) {
        await por(corvoId); await por(pnId);
        await agora(async () => ((await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado.participantes as { estado?: { cond?: Record<string, number> } }[]).filter((x) => x.estado?.cond?.envenenado).length === 2, 20000); await n.waitForTimeout(600);
        for (let k = 0; k < 3 && !(await t(n, "combate-fim").count()); k++) { await t(n, "combate-avancar").click(); await n.waitForTimeout(1200); }
        await t(n, "combate-fim-botao").click();
        const antes = [await sobrecarga(corvoId), await sobrecarga(pnId)];
        veio = await pergunta(n, 9000);
        if (veio) {
          const de = /Corvo/i.test(await texto(n)) ? j : n; await pergunta(de); await foto("6-escolha", de);
          console.log(`   (veio na vez ${v + 1}: ${await texto(de)})`); const primeira = await texto(de); await t(de, "dado-sobrecarga").click(); await agora(async () => (await texto(de)) !== primeira); await n.waitForTimeout(1500);
          for (const p of [n, j]) if (await t(p, "dado-ficar").count()) await t(p, "dado-ficar").click();
          registrar("6b (cobrou só de quem trocou)", await agora(async () => (await sobrecarga(corvoId)) + (await sobrecarga(pnId)) === antes[0] + antes[1] + 1), `${antes}`);
        }
        const pronto = await agora(async () => ((await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado.fim ?? []).length === 2, 25000);
        if (veio) registrar("6c (e o fim da rodada termina)", pronto, "");
        await t(n, "combate-fim-botao").click().catch(() => {}); await n.waitForTimeout(1200);
      }
      registrar("6a (o veneno rola os dois)", veio, "");
    }
  } finally {
    await N?.fechar();
    await J?.fechar();
    await browser.close();
    await limpar();
  }
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error("\ncheck-vtt-dois-dados FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
