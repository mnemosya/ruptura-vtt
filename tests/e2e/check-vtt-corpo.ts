/**
 * O CORPO no combate, com narrador e jogador ao mesmo tempo: Colapso, fim da
 * rodada, condições, Ferimentos, cobertura, turno preparado e ações menores.
 *
 * Uso: npx tsx tests/e2e/check-vtt-corpo.ts   (FOTOS=<pasta>, PARTES=col,fim…)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

import type { EstadoDoCorpo } from "../../src/features/vtt/combate/estado";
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
  await page.waitForSelector(".rv-ferramentas", { timeout: 40000 }).catch(async (e) => { console.log((await page.locator("body").innerText()).slice(0, 600)); throw e; });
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


async function main(): Promise<void> {
  const fotos = process.env.FOTOS;
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_corpo`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 30, altura: 20 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const kestrelId = await ficha("Kestrel", jogador.id, { atributos: { corpo: 3, mente: 1 }, pericias: { luta: 2, reflexos: 1, pontaria: 2, percepcao: 2, furtividade: 3 }, recursos_atuais: { pv: 13 }, inventario: [
    item("armas_armas_corpo_a_corpo_faca", "Faca", "arma"), item("armas_pistola_pesada", "Pistola pesada", "arma", { municaoAtual: 6 }), item("armas_espada_longa", "Espada longa", "arma", { estado: "mochila" }), item("armas_pistola", "Munição de pistola", "municao", { estado: "mochila", quantidade: 20 })] });
  const vesperaId = await ficha("Véspera", jogador.id, { atributos: { corpo: 1 }, pericias: { reflexos: 2 }, inventario: [
    item("farmacia_kit_de_estabilizacao_pv", "Kit de Estabilização", "farmacia", { estado: "acesso_rapido" }), item("farmacia_injetor_nanocurativo", "Injetor nanocurativo", "farmacia", { estado: "acesso_rapido" })] });
  const capatazId = await ficha("Capataz", narrador.id, { niveis_vertente: {}, atributos: { corpo: 2 }, pericias: { luta: 3, reflexos: 1 }, inventario: [item("armas_espada_longa", "Espada longa", "arma")] });
  // Os PN olham para os PJ: pelas costas, o Ponto cego entraria sozinho nas contas.
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, direcao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: kestrelId, nome: "Kestrel", sigla: "KE", lado: "pj", q: 9, r: 9 },
    { ...comum, character_id: vesperaId, nome: "Véspera", sigla: "VE", lado: "pj", q: 8, r: 9 },
    { ...comum, character_id: capatazId, nome: "Capataz", sigla: "CA", lado: "pn", q: 10, r: 9, direcao: 3 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 13, r: 7, direcao: 3, pv_atual: 10, pv_max: 10 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  type P = { id: string; paGasto: number; reacoesGastas: number; estado: EstadoDoCorpo };
  type Trilha = { rodada: number; janela: string; fim: unknown[] | null; participantes: P[] };
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as Trilha | undefined;
  const de = async (nome: string) => (await trilha())!.participantes.find((x) => x.id === id(nome))!;
  const fichaDe = async (charId: string) => (await admin.from("characters").select("payload").eq("id", charId).single()).data!.payload as Record<string, any>;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(9000); j.setDefaultTimeout(9000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("framenavigated", (f) => { if (f === p.mainFrame()) console.log(`   ${quem}: a página recarregou`); });
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
      if (process.env.REDE) {
        const desde = new Map<object, number>(), t0 = Date.now();
        p.on("request", (r) => { if (r.headers()["next-action"]) { desde.set(r, Date.now()); console.log(`   > ${quem} ${Date.now() - t0} ${r.postData()?.slice(0, 160)}`); } });
        p.on("requestfinished", (r) => { const d = desde.get(r); if (d) console.log(`   < ${quem} ${Date.now() - d}ms`); });
        p.on("requestfailed", (r) => { const d = desde.get(r); if (d) console.log(`   x ${quem} ${Date.now() - d}ms ${r.failure()?.errorText}`); });
      }
      p.on("response", (r) => { if (r.request().headers()["next-action"]) void r.text().then((x) => { const erro = /"ok":false[^}]*/.exec(x); if (erro) console.log(`   ${quem}: ${erro[0].slice(0, 200)}`); }).catch(() => {}); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await alvo.waitFor(); await p.waitForTimeout(250);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const cartao = (p: Page) => t(p, "combate-cartao");
    const abrir = async (p: Page, nome: string) => {
      // Um clique que chega atrasado abre o cartão de outro por cima: confere o nome.
      for (let i = 0; i < 4; i++) {
        await p.waitForTimeout(300); if (await cartao(p).count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); }
        const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao(p).waitFor(); await p.waitForTimeout(250);
        if ((await cartao(p).innerText()).toLowerCase().includes(nome.toLowerCase())) return;
        console.log(`   (pediu ${nome} em ${Math.round(c.x)},${Math.round(c.y)} e veio ${(await cartao(p).innerText()).slice(0, 20).replace(/\s+/g, " ")}; no ponto: ${await p.evaluate(([x, y]) => document.elementsFromPoint(x, y).slice(0, 3).map((e) => `${e.tagName}.${e.getAttribute("class")?.slice(0, 40)}`).join(" > "), [c.x, c.y])})`);
      }
    };
    /** Escolhe quem age: um clique no token já escolhido solta, então tenta até a barra ser dele. */
    const agir = async (p: Page, nome: string) => {
      const dele = p.getByRole("group", { name: `Turno de ${nome}`, exact: true });
      for (let i = 0; i < 5; i++) {
        if (await cartao(p).count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(200); }
        if (await dele.count()) return;
        const c = await meio(p, nome); await p.mouse.click(c.x, c.y);
        await dele.waitFor({ timeout: 2500 }).catch(() => {});
      }
      if (!(await dele.count())) throw new Error(`${nome} não ficou em ação`);
    };
    const naLista = (p: Page, nome: string) => cartao(p).locator("button", { hasText: new RegExp(nome, "i") }).first();
    /** Mexe direto na trilha, para montar a situação. */
    const montar = async (f: (e: Trilha) => void) => { const e = (await trilha())!; f(e); await admin.from("vtt_turn_tracks").update({ estado: e }).eq("scene_id", sceneId); await n.waitForTimeout(700); };
    const porPv = async (charId: string, mudar: (c: Record<string, any>) => Record<string, any>) => { const c = await fichaDe(charId); const { error } = await admin.from("characters").update({ payload: mudar(c) }).eq("id", charId); if (error) console.log(`   (a ficha não gravou: ${error.message})`); };
    const fichaCheia = (c: Record<string, any>) => ({ ...c, recursos_atuais: { ...c.recursos_atuais, pv: 13 }, colapso: null, condicoes_ativas: [] });
    const CAIDO = { id: "caido-e2e", conditionId: "caido", nome: "Caído", ativa: true, aplicadaEm: new Date().toISOString() };
    const derruba = (seg = 0) => (c: Record<string, any>) => ({ ...c, recursos_atuais: { ...c.recursos_atuais, pv: 0 }, colapso: { ativo: true, tipo: "pv", segmentos: seg, estabilizado: false, iniciadoEm: new Date().toISOString() },
      condicoes_ativas: [{ id: randomUUID(), conditionId: "morrendo", nome: "Morrendo", origem: "Colapso físico", ativa: true, aplicadaEm: new Date().toISOString() }, CAIDO] });
    const parte = (k: string) => !process.env.PARTES || process.env.PARTES.split(",").includes(k);

    await n.keyboard.press("l");
    await t(n, "combate-comecar").click();
    await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 });
    // Aqui o narrador confere cada defesa antes: sem a Liberação automática.
    // A janela só fecha quando o servidor responde, às vezes depois de o combate aparecer.
    await t(n, "combate-janela-narrador").waitFor({ state: "hidden" });
    await n.waitForTimeout(300);
    await n.keyboard.press("l");
    await t(n, "combate-chave-liberacao").click();
    // Sem esta espera a manobra se libera sozinha quando o servidor demora a gravar a chave.
    const desligou = await esperarAte(async () => (await trilha() as { liberacaoAutomatica?: boolean } | undefined)?.liberacaoAutomatica === false, 15000);
    if (desligou === null) throw new Error("A Liberação automática não desligou.");
    await n.waitForTimeout(800);
    await t(n, "combate-janela-narrador").getByRole("button", { name: "Fechar" }).click();

    if (parte("col")) {
      await agir(j, "Kestrel");
      await porPv(kestrelId, derruba());
      registrar("col1 (a ficha cai e o combate acompanha)", (await esperarAte(async () => !!(await de("Kestrel")).estado.queda?.marcador, 9000)) !== null, JSON.stringify((await de("Kestrel")).estado.queda));
      registrar("col2 (barra e marcador na tela de quem caiu)", (await esperarAte(async () => (await t(j, "combate-caido").count()) === 1 && (await t(j, "combate-marcador").count()) === 1)) !== null, await t(j, "combate-caido").innerText().catch(() => ""));
      await foto("col2-caido-j", j); await foto("col2-caido-n", n);
      await agir(j, "Véspera"); await abrir(j, "Kestrel"); await naLista(j, "Kit de Estab").waitFor().catch(() => {}); await foto("col3-aliado", j);
      registrar("col3 (o menu do aliado traz o Kit)", await naLista(j, "Kit de Estab").isVisible(), (await cartao(j).innerText()).replace(/\s+/g, " "));
      await j.keyboard.press("Escape");
      await t(n, "combate-avancar").click(); await esperarAte(async () => (await trilha())?.janela === "lentos"); await n.waitForTimeout(700);
      await montar((e) => { e.participantes.find((x) => x.id === id("Kestrel"))!.estado.queda!.desde = 0; });
      await t(n, "combate-avancar").click();
      registrar("col4 (passar a rodada abre o fim da rodada)", (await esperarAte(async () => (await t(j, "combate-fim").count()) === 1 && (await t(n, "combate-fim").count()) === 1)) !== null, "");
      await agir(j, "Kestrel"); await foto("col4-fim-j", j); await foto("col4-fim-n", n);
      await rolar(j, t(j, "combate-colapso-rolar"));
      // Magista que falha com o Dado Normal e passaria com o de Sobrecarga escolhe: aqui fica com o Normal.
      const troca = t(j, "combate-colapso-normal"), feito = async () => !!(await de("Kestrel")).estado.queda?.teste;
      await esperarAte(async () => (await feito()) || (await troca.count()) === 1, 15000);
      if (await troca.count()) { console.log(`   (ofereceu a troca: ${(await t(j, "combate-fim").innerText()).replace(/\s+/g, " ")})`); await foto("col5-troca-j", j); await troca.click(); }
      const testou = await esperarAte(feito, 15000), q = (await de("Kestrel")).estado.queda;
      await n.waitForTimeout(600); await foto("col5-testou-j", j);
      registrar("col5 (o próprio jogador rola, e o marcador segue a regra)", testou !== null && q!.teste!.passou === (q!.teste!.dado + 3 >= 8) && q!.seg === (q!.teste!.passou ? 0 : 1), JSON.stringify(q?.teste));
      await t(n, "combate-fim-botao").click();
      registrar("col6 (começa a rodada 2)", (await esperarAte(async () => (await trilha())?.rodada === 2)) !== null, "");
      // Marcador vazio também para.
      await porPv(kestrelId, (c) => ({ ...c, colapso: { ...c.colapso, segmentos: 0 } }));
      await esperarAte(async () => (await de("Kestrel")).estado.queda?.seg === 0); await n.waitForTimeout(1500);
      await agir(j, "Véspera"); await abrir(j, "Kestrel"); await naLista(j, "Kit de Estab").click();
      registrar("col7 (o Kit para o marcador: 1 PA de sacar e 2 de usar)", (await esperarAte(async () => (await de("Kestrel")).estado.queda?.estavel === true && (await fichaDe(kestrelId)).colapso?.estabilizado === true, 12000)) !== null && (await de("Véspera")).paGasto === 3, `${(await de("Véspera")).paGasto} PA ${JSON.stringify([(await de("Kestrel")).estado.queda, (await de("Kestrel")).estado.pedidos, (await fichaDe(kestrelId)).colapso])}`);
      await agir(j, "Kestrel"); await foto("col7-parado", j);
      // Cura: volta Caído, com 1 PA.
      await porPv(kestrelId, (c) => ({ ...c, recursos_atuais: { ...c.recursos_atuais, pv: 4 }, colapso: { ...c.colapso, ativo: false, ultimoEvento: "encerrado_cura" }, condicoes_ativas: [CAIDO] }));
      registrar("col8 (curado, acorda Caído e com 1 PA)", (await esperarAte(async () => { const x = await de("Kestrel"); return !x.estado.queda && !!x.estado.cond.caido && x.estado.limite !== null; }, 9000)) !== null, JSON.stringify((await de("Kestrel")).estado));
      await foto("col8-acordou", j);
      // O último teste é na hora em que o marcador enche.
      await porPv(kestrelId, derruba(3));
      registrar("col9 (marcador cheio pede o último teste na hora)", (await esperarAte(async () => (await t(j, "combate-fim").count()) === 1, 9000)) !== null, await t(j, "combate-fim").innerText().catch(() => ""));
      await foto("col9-ultimo", j);
      await porPv(kestrelId, fichaCheia); await n.waitForTimeout(2500);
    }

    if (parte("duplo")) {
      // Os dois Colapsos numa magista: dois marcadores, a troca pelo Dado de Sobrecarga e o Fingir-se de morto.
      const agoraIso = () => new Date().toISOString();
      const colapso = (tipo: "pv" | "pe") => ({ ativo: true, tipo, segmentos: 0, estabilizado: false, iniciadoEm: `2026-12-30T10:00:0${tipo === "pv" ? 1 : 2}.000Z` });
      await porPv(kestrelId, (c) => ({ ...c, niveis_vertente: { cinetica: 1 }, sobrecarga_usada_dia: 0, recursos_atuais: { ...c.recursos_atuais, pv: 0, pe: -7 }, colapso: colapso("pv"), colapso_simultaneo: colapso("pe"),
        condicoes_ativas: [CAIDO, { id: "m-e2e", conditionId: "morrendo", nome: "Morrendo", origem: "Colapso físico", ativa: true, aplicadaEm: agoraIso() }, { id: "d-e2e", conditionId: "delirando", nome: "Delirando", origem: "Colapso mental", ativa: true, aplicadaEm: agoraIso() }] }));
      await agir(j, "Kestrel");
      registrar("dup1 (dois marcadores na tela)", (await esperarAte(async () => (await t(j, "combate-marcador").count()) === 2, 9000)) !== null, (await t(j, "combate-caido").innerText().catch(() => "")).replace(/\s+/g, " "));
      await abrir(j, "Kestrel"); await t(j, "combate-caido-fingir").waitFor({ timeout: 9000 }).catch(() => {}); await foto("dup1-caido", j);
      const menu = (await cartao(j).innerText().catch(() => "")).replace(/\s+/g, " ");
      registrar("dup2 (só se arrasta ou finge)", /Arrastar-se/.test(menu) && /Fingir-se de morto/.test(menu), menu);
      await t(j, "combate-caido-fingir").click(); await n.waitForTimeout(400); await foto("dup2-fingir", j);
      await rolar(j, t(j, "combate-tentar"));
      await rolar(n, n.getByRole("button", { name: /Rolar Percep/i }));
      const libera = n.getByRole("button", { name: /^Liberar/i });
      await esperarAte(async () => (await n.getByText(/acredita/i).count()) > 0 || (await libera.count()) > 0, 12000);
      if (await libera.count()) await libera.first().click();
      registrar("dup3 (o teste diz quem acredita)", (await esperarAte(async () => (await j.getByText(/acredita/i).count()) > 0, 12000)) !== null && (await de("Kestrel")).paGasto === 0, await j.getByText(/acredita/i).first().innerText().catch(() => ""));
      await foto("dup3-fingiu", j); await foto("dup3-fingiu-n", n);
      for (const p of [n, j]) await p.locator('[data-testid="combate-prova"]').getByRole("button", { name: /Fechar|Concluir|Ok/i }).first().click({ timeout: 1500 }).catch(() => {});
      const abrirTestes = () => montar((e) => { e.fim = []; const x = e.participantes.find((q) => q.id === id("Kestrel"))!.estado as any; for (const q of [x.queda, x.delirio]) Object.assign(q, { desde: 0, teste: null, seg: 0, resistiu: false, estavel: false, fim: null }); });
      let trocou = false, vezes = 0;
      for (; vezes < 14 && !trocou; vezes++) {
        await porPv(kestrelId, (c) => ({ ...c, colapso: { ...c.colapso, ...colapso("pv") }, colapso_simultaneo: { ...c.colapso_simultaneo, ...colapso("pe") } })); await abrirTestes();
        const linha = t(j, `combate-colapso-${id("Kestrel")}-corpo`); await linha.waitFor({ timeout: 9000 });
        if (!vezes) { registrar("dup4 (um teste para cada Colapso)", (await t(j, "combate-colapso-rolar").count()) === 2, (await t(j, "combate-fim").innerText()).replace(/\s+/g, " ")); await foto("dup4-testes", j); }
        await rolar(j, linha.getByTestId("combate-colapso-rolar"));
        await esperarAte(async () => (await t(j, "combate-colapso-sobrecarga").count()) === 1 || !!(await de("Kestrel")).estado.queda?.teste, 12000);
        if (!(await t(j, "combate-colapso-sobrecarga").count())) continue;
        await foto("dup5-troca", j); await t(j, "combate-colapso-sobrecarga").click(); trocou = true;
        const ok = await esperarAte(async () => (await de("Kestrel")).estado.queda?.teste?.passou === true, 15000);
        registrar("dup5 (trocar passa no teste e custa 1 Sobrecarga)", ok !== null && (await fichaDe(kestrelId)).sobrecarga_usada_dia === 1, JSON.stringify([(await de("Kestrel")).estado.queda?.teste, (await fichaDe(kestrelId)).sobrecarga_usada_dia]));
      }
      if (!trocou) console.log(`   (dup5 não saiu em ${vezes} rolagens)`);
      await montar((e) => { e.fim = null; });
      await porPv(kestrelId, (c) => ({ ...fichaCheia(c), colapso_simultaneo: null, niveis_vertente: {}, recursos_atuais: { ...c.recursos_atuais, pv: 13, pe: 10 } })); await n.waitForTimeout(2000);
    }

    if (parte("fim")) {
      const cond = (slug: string, nivel: number) => ({ id: randomUUID(), conditionId: slug, nome: slug, ativa: true, nivel, aplicadaEm: new Date().toISOString() });
      await porPv(capatazId, (c) => ({ ...fichaCheia(c), condicoes_ativas: [cond("sangrando", 1), cond("envenenado", 1)] }));
      await esperarAte(async () => !!(await de("Capataz")).estado.cond.sangrando);
      // Um token sem ficha a 0 PV cai sozinho.
      await admin.from("vtt_tokens").update({ pv_atual: 0 }).eq("id", id("Vigia"));
      registrar("fim1 (PN sem ficha a 0 PV cai sem marcador)", (await esperarAte(async () => { const q = (await de("Vigia")).estado.queda; return !!q && !q.marcador; }, 9000)) !== null, JSON.stringify((await de("Vigia")).estado.queda));
      await foto("fim1", n);
      if ((await trilha())!.janela === "rapidos") { await t(n, "combate-avancar").click(); await esperarAte(async () => (await trilha())?.janela === "lentos"); await n.waitForTimeout(500); }
      const rodada = (await trilha())!.rodada;
      await t(n, "combate-avancar").click(); await t(n, "combate-fim").waitFor(); await foto("fim2-aberto", n);
      await t(n, "combate-fim-botao").click();
      registrar("fim2 (um botão resolve os dois efeitos)", (await esperarAte(async () => ((await trilha())?.fim ?? []).length === 2, 25000)) !== null, JSON.stringify((await trilha())?.fim));
      await foto("fim3-resolvido", n); await foto("fim3-resolvido-j", j);
      await t(n, "combate-fim-botao").click();
      registrar("fim3 (e a rodada vira)", (await esperarAte(async () => (await trilha())?.rodada === rodada + 1)) !== null, "");
      await porPv(capatazId, fichaCheia);
    }
    /** Ataque com o cartão aberto, já com o Modificador somado. */
    const atacar = async (p: Page, alvo: string, arma: string, mais: number, olhar?: () => Promise<void>) => {
      await abrir(p, alvo); await naLista(p, arma).waitFor({ timeout: 20000 }); await naLista(p, arma).click(); await t(p, "combate-ajustar").click();
      for (let i = 0; i < Math.abs(mais); i++) await cartao(p).getByRole("button", { name: mais > 0 ? /Aumentar.*modificador/i : /Diminuir.*modificador/i }).click();
      await olhar?.();
      await rolar(p, t(p, "combate-atacar"));
    };
    const faixa = (p: Page) => t(p, "combate-troca").innerText().then((x) => x.replace(/\s+/g, " ")).catch(() => "");
    const abrirTurno = async (nome: string) => montar((e) => { const x = e.participantes.find((q) => q.id === id(nome))! as any; Object.assign(x, { paGasto: 0, encerrou: false, reacoesGastas: 0, aberto: true, agiuEm: [] }); });

    if (parte("cob")) {
      await porPv(kestrelId, (c) => ({ ...fichaCheia(c), inventario: c.inventario.map((i: any) => (i.itemNome === "Pistola pesada" ? { ...i, estado: "empunhado" } : i)),
        condicoes_ativas: [{ id: randomUUID(), conditionId: "contundido", nome: "Contundido", ativa: true, nivel: 1, aplicadaEm: new Date().toISOString() }] }));
      const objeto = randomUUID();
      const { error } = await admin.from("vtt_objects").insert({ id: objeto, scene_id: sceneId, campaign_id: campaignId, nome: "Caixote", preset: "caixa", bloqueia_movimento: false, visivel: true, criador_id: narrador.id, grau_cobertura: "parcial", categoria: "fragil", pd: 30, pd_max: 30 });
      if (error) throw new Error(error.message);
      await admin.from("vtt_object_cells").insert([{ object_id: objeto, scene_id: sceneId, q: 11, r: 8 }]);
      await admin.from("vtt_tokens").update({ pv_atual: 10 }).eq("id", id("Vigia"));
      const pd = async () => (await admin.from("vtt_objects").select("pd").eq("id", objeto).single()).data!.pd as number;
      await esperarAte(async () => !!(await de("Kestrel")).estado.cond.contundido); await n.waitForTimeout(1500);
      await abrirTurno("Kestrel"); await agir(j, "Kestrel");
      await abrir(j, "Capataz"); await naLista(j, "Faca").waitFor({ timeout: 20000 }); await naLista(j, "Faca").click(); await foto("cob0-cond", j);
      registrar("cob0 (a condição entra na conta com nome)", /Contundido 1/.test(await cartao(j).innerText()), (await cartao(j).innerText()).replace(/\s+/g, " "));
      await atacar(j, "Vigia", "Pistola", 0, async () => {
        await t(j, "combate-ponto-cego").click(); await foto("cob1-ajuste", j);
        registrar("cob1 (Ponto cego soma +1)", /Ponto cego[^a-z]*1/i.test((await cartao(j).innerText()).replace(/\s+/g, " ")), (await cartao(j).innerText()).replace(/\s+/g, " "));
        await t(j, "combate-ponto-cego").click();
      });
     
      await t(n, "troca-liberar").waitFor({ timeout: 25000 });
      registrar("cob2 (o caixote no meio já vem como Cobertura)", /Cobertura/i.test(await faixa(n)), await faixa(n));
      await t(n, "combate-troca").getByRole("button", { name: /ajust/i }).first().click(); await foto("cob2-conferir", n);
      registrar("cob3 (Parcial marcada, Total só na mesa do narrador)", (await t(n, "troca-cobertura-1").getAttribute("aria-pressed")) === "true" && (await t(n, "troca-cobertura-3").count()) === 1, "");
      // Leva a margem a –1 pelo Modificador: errou por pouco.
      for (let i = 0; i < 30; i++) {
        const m = /([+–-]?\d+)\s*(Sucesso|Falha)/i.exec(await faixa(n)), v = m ? Number(m[1].replace("–", "-")) : NaN;
        if (v === -1 || Number.isNaN(v)) break;
        await t(n, "combate-troca").getByRole("button", { name: v > -1 ? /Aumentar/ : /Diminuir/ }).first().click(); await n.waitForTimeout(60);
      }
      const antes = await pd(); await t(n, "troca-liberar").click();
      const rolarDano = t(j, "troca-rolar-dano"); await rolarDano.waitFor({ timeout: 15000 }); await foto("cob4-dano", j); await rolar(j, rolarDano);
      registrar("cob4 (o dano fica no caixote)", (await esperarAte(async () => (await pd()) < antes, 20000)) !== null && (await admin.from("vtt_tokens").select("pv_atual").eq("id", id("Vigia")).single()).data!.pv_atual === 10, `${antes} → ${await pd()}`);
      await n.waitForTimeout(700); await foto("cob5-fim-j", j); await foto("cob5-fim-n", n);
      registrar("cob5 (o mapa diz que ficou na cobertura)", (await n.getByText("Coberto", { exact: true }).count()) > 0, "");
      // Total: o ataque para.
      await n.waitForTimeout(9000); await abrirTurno("Kestrel"); await atacar(j, "Vigia", "Pistola", 0);
      await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "combate-troca").getByRole("button", { name: /ajust/i }).first().click();
      await t(n, "troca-cobertura-3").click(); await foto("cob6-total", n); await t(n, "troca-liberar").click();
      registrar("cob6 (Cobertura Total segura o ataque)", (await esperarAte(async () => /A cobertura segurou/i.test(await faixa(j)), 9000)) !== null, await faixa(j));
      await foto("cob6-total-j", j);
      await admin.from("vtt_objects").delete().eq("id", objeto); await n.waitForTimeout(9000);
    }

    if (parte("mas")) {
      await porPv(capatazId, (c) => ({ ...fichaCheia(c), recursos_atuais: { ...c.recursos_atuais, pv: 6 } }));
      await porPv(kestrelId, fichaCheia); await n.waitForTimeout(1500); await abrirTurno("Kestrel"); await agir(j, "Kestrel");
      await atacar(j, "Capataz", "Faca", 20);
      await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click();
      await t(j, "troca-regiao-bracos").waitFor({ timeout: 15000 }); await t(j, "troca-regiao-bracos").click(); await rolar(j, t(j, "troca-rolar-dano"));
      const veio = await esperarAte(async () => (await t(j, "troca-massivo").count()) === 1, 20000);
      registrar("mas1 (metade dos PV num crítico abre o Dano Massivo)", veio !== null, `${await faixa(j)} PV ${(await fichaDe(capatazId)).recursos_atuais.pv}`);
      await foto("mas1-j", j); await foto("mas1-n", n);
      if (veio !== null) {
        await t(j, "troca-massivo").getByRole("button", { name: "Esquerdo" }).click(); await t(j, "troca-ferimento-ferido").click();
        registrar("mas2 (o Ferimento vai para o alvo)", (await esperarAte(async () => (await de("Capataz")).estado.ferimentos.some((f) => f.parte === "braco" && f.lado === "esquerdo"), 12000)) !== null, JSON.stringify((await de("Capataz")).estado.ferimentos));
        await foto("mas2-j", j); await foto("mas2-n", n);
        await t(n, "troca-desfazer").click();
        registrar("mas3 (desfazer o dano leva o Ferimento junto)", (await esperarAte(async () => !(await de("Capataz")).estado.ferimentos.length, 12000)) !== null, "");
      }
      await porPv(capatazId, fichaCheia); await n.waitForTimeout(9000);
    }

    if (parte("pre")) {
      await porPv(kestrelId, fichaCheia); await n.waitForTimeout(1200); await abrirTurno("Kestrel"); await agir(j, "Kestrel");
      await abrir(j, "Kestrel"); await foto("pre0-cartao", j); await naLista(j, "Preparar turno").click(); await j.waitForTimeout(200); await foto("pre1-preparar", j);
      await t(j, "combate-preparar").click();
      registrar("pre1 (guarda 2 PA e fecha o turno)", (await esperarAte(async () => (await de("Kestrel")).estado.preparado === 2 && (await de("Kestrel")).paGasto === 2)) !== null, "");
      await agir(j, "Kestrel"); await foto("pre2-j", j); await foto("pre2-n", n);
      registrar("pre2 (a barra vira Agir agora)", /2 PA\s*1 Reação/i.test(await t(j, "combate-agir-agora").innerText()) && (await t(j, "combate-recursos").innerText().catch(() => j.locator(".chs").innerText())).includes("Turno preparado"), await t(j, "combate-agir-agora").innerText());
      await j.getByRole("button", { name: "Tirar Turno preparado" }).click();
      registrar("pre3 (o × desiste e devolve os PA)", (await esperarAte(async () => (await de("Kestrel")).estado.preparado === null && (await de("Kestrel")).paGasto === 0)) !== null, "");
      await agir(j, "Kestrel"); await abrir(j, "Kestrel"); await naLista(j, "Preparar turno").click(); await t(j, "combate-guardar-1").click(); await t(j, "combate-preparar").click();
      await esperarAte(async () => (await de("Kestrel")).estado.preparado === 1); await agir(j, "Kestrel"); await t(j, "combate-agir-agora").click();
      registrar("pre4 (o gatilho gasta 1 Reação e abre só com o que guardou)", (await esperarAte(async () => { const x = await de("Kestrel"); return x.reacoesGastas === 1 && x.estado.limite === 1 && x.estado.preparado === null; })) !== null, JSON.stringify((await de("Kestrel")).estado.limite));
      await foto("pre4-j", j);
      await abrirTurno("Kestrel"); await montar((e) => { e.participantes.find((x) => x.id === id("Kestrel"))!.estado.limite = null; }); await agir(j, "Kestrel");
      await abrir(j, "Kestrel"); await naLista(j, "Postura defensiva").click();
      registrar("pre5 (a Postura entra e custa 1 PA)", (await esperarAte(async () => (await de("Kestrel")).estado.postura === "defensiva" && (await de("Kestrel")).paGasto === 1)) !== null, "");
      await abrir(j, "Kestrel"); await foto("pre5-postura", j); await naLista(j, "Postura defensiva").click();
      registrar("pre6 (clicar de novo encerra a Postura)", (await esperarAte(async () => (await de("Kestrel")).estado.postura === null)) !== null, "");
    }

    // ── Ações menores ──
    const prova = (p: Page) => t(p, "combate-prova"), fase = async (p: Page) => (await prova(p).getAttribute("data-fase", { timeout: 300 }).catch(() => null));
    const texto = (p: Page) => prova(p).innerText({ timeout: 1500 }).then((x) => x.replace(/\s+/g, " ")).catch(() => "");
    const somar = async (p: Page, mais: number) => { if (!mais) return; await t(p, "combate-ajustar").click(); for (let i = 0; i < Math.abs(mais); i++) await cartao(p).getByRole("button", { name: mais > 0 ? /Aumentar.*modificador/i : /Diminuir.*modificador/i }).click(); };
    const some = async () => { await esperarAte(async () => (await prova(n).count()) + (await prova(j).count()) === 0, 14000); };
    const novoTurno = async (nome: string) => { await abrirTurno(nome); await montar((e) => { for (const x of e.participantes) { x.reacoesGastas = 0; x.estado.limite = null; } }); await agir(j, nome); };
    const limparEstado = async () => montar((e) => { for (const x of e.participantes) Object.assign(x.estado, { marcas: [], oculto: [], agarra: null, leve: null, secundario: false, caidas: [], naMao: [] }); });
    if (parte("mir")) {
      await porPv(kestrelId, fichaCheia); await limparEstado(); await novoTurno("Kestrel");
      await abrir(j, "Vigia"); await foto("mir0-cartao", j); await naLista(j, "Mirar").click(); await j.waitForTimeout(250); await foto("mir1-teste", j);
      registrar("mir1 (Mirar mostra a conta)", /Mente\s*\+1\s*Percepção\s*\+2/i.test((await cartao(j).innerText()).replace(/\s+/g, " ")), (await cartao(j).innerText()).replace(/\s+/g, " "));
      await rolar(j, t(j, "combate-tentar"));
      registrar("mir2 (o narrador recebe as dificuldades)", (await esperarAte(async () => (await t(n, "prova-cds").count()) === 1, 15000)) !== null, await texto(n));
      await foto("mir2-cd-n", n); await foto("mir2-cd-j", j);
      const total = Number((await prova(n).locator(".tt").first().innerText()).trim());
      await t(n, "prova-cd-4").click(); await foto("mir3-escolhida", n); await t(n, "prova-liberar").click();
      const marca = await esperarAte(async () => (await de("Kestrel")).estado.marcas.some((m) => m.nome === "Mira"));
      registrar("mir3 (a Mira fica guardada e custou 1 PA)", total >= 4 ? marca !== null && (await de("Kestrel")).paGasto === 1 && (await de("Kestrel")).estado.marcas[0].valor === (total >= 11 ? 2 : 1) : marca === null, `${total} ${JSON.stringify((await de("Kestrel")).estado.marcas)}`);
      await foto("mir4-j", j); await foto("mir4-n", n);
      await t(n, "prova-desfazer").click();
      registrar("mir4 (desfazer tira a Mira e devolve o PA)", (await esperarAte(async () => { const x = await de("Kestrel"); return !x.estado.marcas.length && x.paGasto === 0; })) !== null, "");
      await some(); await agir(j, "Kestrel"); await abrir(j, "Capataz"); await naLista(j, "Usar Perícia").click(); await j.waitForTimeout(250); await foto("mir5-pericia", j);
      registrar("mir5 (Usar Perícia espera a escolha)", (await t(j, "combate-tentar").count()) === 0, "");
      await cartao(j).locator(".pgr button").first().click(); await foto("mir5-escolhida", j); await somar(j, 10); await foto("mir5-ajuste", j);
      await rolar(j, t(j, "combate-tentar")); await t(n, "prova-cd-10").click({ timeout: 15000 }); await prova(n).getByRole("button", { name: /–1 para Capataz/ }).click(); await foto("mir6-muda", n); await t(n, "prova-liberar").click();
      registrar("mir6 (–1 para o Capataz no próximo teste)", (await esperarAte(async () => (await de("Capataz")).estado.marcas.some((m) => m.valor === -1))) !== null, JSON.stringify((await de("Capataz")).estado.marcas));
      await foto("mir7-j", j); await some(); await limparEstado();
    }
    if (parte("man")) {
      await porPv(kestrelId, fichaCheia); await porPv(capatazId, fichaCheia); await limparEstado(); await novoTurno("Kestrel");
      await abrir(j, "Capataz"); await foto("man0-cartao", j); await t(j, "combate-manobra-agarrar").click(); await somar(j, 15); await foto("man1-agarrar", j); await rolar(j, t(j, "combate-tentar"));
      registrar("man1 (o Capataz se esquiva sozinho e o narrador confere)", (await esperarAte(async () => (await fase(n)) === "liberar", 20000)) !== null, `${await fase(n)} ${await texto(n)}`);
      await foto("man1-n", n); await foto("man1-j", j); await t(n, "prova-liberar").click();
      registrar("man2 (margem alta: Imobilizado, e Kestrel segura)", (await esperarAte(async () => (await de("Kestrel")).estado.agarra === id("Capataz") && !!(await de("Capataz")).estado.cond.imobilizado, 12000)) !== null, JSON.stringify([(await de("Kestrel")).estado.agarra, (await de("Capataz")).estado.cond]));
      await foto("man2-j", j); await some(); await novoTurno("Kestrel");
      await abrir(j, "Capataz"); await t(j, "combate-manobra-estrangular").click(); await j.waitForTimeout(250); await foto("man3-estrangular", j);
      const vinha = (await j.locator("[data-testid=combate-cartao] .pf").innerText()).replace(/\s+/g, " "); registrar("man3 (Estrangular aparece só com quem está preso)", /Corpo/.test(vinha), vinha);
      await j.keyboard.press("Escape"); await agir(j, "Kestrel");
      await j.getByRole("button", { name: /Tirar Agarrando/ }).click();
      registrar("man4 (soltar no × livra o Capataz)", (await esperarAte(async () => !(await de("Kestrel")).estado.agarra && !(await de("Capataz")).estado.cond.imobilizado, 12000)) !== null, JSON.stringify((await de("Capataz")).estado.cond));
      await abrir(j, "Capataz"); await t(j, "combate-manobra-desarmar").click(); await somar(j, 15); await rolar(j, t(j, "combate-tentar")); await esperarAte(async () => (await fase(n)) === "liberar", 20000); await t(n, "prova-liberar").click();
      registrar("man5 (a espada do Capataz cai)", (await esperarAte(async () => (await de("Capataz")).estado.caidas.length === 1, 12000)) !== null, "");
      await foto("man5-n", n); await some(); await abrirTurno("Capataz"); await agir(n, "Capataz"); await abrir(n, "Capataz"); await foto("man6-chao", n); await naLista(n, "Pegar Katana").click();
      registrar("man6 (pegar do chão custa 1 PA)", (await esperarAte(async () => { const x = await de("Capataz"); return !x.estado.caidas.length && x.paGasto === 1; })) !== null, "");
      await novoTurno("Kestrel"); await abrir(j, "Capataz"); await t(j, "combate-manobra-empurrar").click(); await somar(j, 15); await rolar(j, t(j, "combate-tentar")); await esperarAte(async () => (await fase(n)) === "liberar", 20000);
      const onde = async (nome: string) => (await admin.from("vtt_tokens").select("q,r").eq("id", id(nome)).single()).data!, antes = await onde("Capataz");
      await t(n, "prova-liberar").click();
      registrar("man7 (empurrar move o token)", (await esperarAte(async () => { const x = await onde("Capataz"); return x.q !== antes.q || x.r !== antes.r; }, 12000)) !== null, JSON.stringify([antes, await onde("Capataz")]));
      await foto("man7-n", n); await t(n, "prova-desfazer").click();
      registrar("man8 (e desfazer traz de volta)", (await esperarAte(async () => { const x = await onde("Capataz"); return x.q === antes.q && x.r === antes.r; }, 12000)) !== null, JSON.stringify(await onde("Capataz")));
      await some(); await porPv(capatazId, fichaCheia); await limparEstado(); await n.waitForTimeout(1500);
      // Preso: Escapar.
      await montar((e) => { e.participantes.find((x) => x.id === id("Capataz"))!.estado.agarra = id("Kestrel"); }); await porPv(kestrelId, (c) => ({ ...fichaCheia(c), condicoes_ativas: [{ id: randomUUID(), conditionId: "agarrado", nome: "Agarrado", ativa: true, aplicadaEm: new Date().toISOString() }] }));
      await esperarAte(async () => !!(await de("Kestrel")).estado.cond.agarrado); await novoTurno("Kestrel"); await abrir(j, "Kestrel"); await foto("man9-preso", j); await naLista(j, "Escapar").click(); await somar(j, 15); await foto("man9-escapar", j); await rolar(j, t(j, "combate-tentar"));
      await t(n, "prova-resposta-vigor").waitFor({ timeout: 15000 }); await foto("man9-resposta", n); await rolar(n, t(n, "prova-resposta-vigor")); await t(n, "prova-liberar").click({ timeout: 15000 });
      registrar("man9 (escapou e ninguém mais segura)", (await esperarAte(async () => !(await de("Capataz")).estado.agarra && !(await de("Kestrel")).estado.cond.agarrado, 12000)) !== null, await texto(n));
      await some();
    }
    if (parte("mov")) {
      await porPv(kestrelId, fichaCheia); await limparEstado(); await novoTurno("Kestrel");
      const onde = async () => (await admin.from("vtt_tokens").select("q,r").eq("id", id("Kestrel")).single()).data!, inicio = await onde();
      const c = await meio(j, "Kestrel"), v = await meio(j, "Véspera"), casa = Math.abs(c.x - v.x), alvo = { x: c.x + casa * 0.5, y: c.y + casa * 2.6 };
      await j.mouse.click(alvo.x, alvo.y, { button: "right" }); await cartao(j).waitFor(); await j.waitForTimeout(300); await naLista(j, "Esconder-se").click(); await somar(j, 15); await foto("mov1-esconder", j); await rolar(j, t(j, "combate-tentar"));
      registrar("mov1 (esconder-se já leva o token)", (await esperarAte(async () => { const x = await onde(); return x.q !== inicio.q || x.r !== inicio.r; }, 15000)) !== null, JSON.stringify([inicio, await onde()]));
      await t(n, "prova-resposta-percepcao").waitFor({ timeout: 15000 }); await foto("mov1-n", n); await rolar(n, t(n, "prova-resposta-percepcao")); await t(n, "prova-liberar").waitFor({ timeout: 15000 }); await foto("mov2-n", n); await t(n, "prova-liberar").click();
      registrar("mov2 (Oculto para os dois)", (await esperarAte(async () => (await de("Kestrel")).estado.oculto.length === 2)) !== null, JSON.stringify((await de("Kestrel")).estado.oculto));
      await foto("mov2-j", j); await t(n, "prova-desfazer").click();
      registrar("mov3 (desfazer volta o token e o PA)", (await esperarAte(async () => { const x = await onde(), y = await de("Kestrel"); return x.q === inicio.q && x.r === inicio.r && y.paGasto === 0 && !y.estado.oculto.length; }, 12000)) !== null, JSON.stringify([await onde(), (await de("Kestrel")).paGasto]));
      await some(); await novoTurno("Kestrel"); await abrir(j, "Kestrel"); await naLista(j, "Manobrar").click(); await j.mouse.move(alvo.x, alvo.y, { steps: 4 }); await j.waitForTimeout(300); await j.mouse.click(alvo.x, alvo.y);
      await t(j, "combate-tentar").waitFor(); await foto("mov4-manobrar", j); await somar(j, -15); await rolar(j, t(j, "combate-tentar")); await t(n, "prova-cd-9").click({ timeout: 15000 }); await foto("mov4-n", n);
      registrar("mov4 (a falha ainda avança)", /Avança só \d m/.test(await texto(n)), await texto(n));
      await t(n, "prova-liberar").click(); registrar("mov5 (o token anda quando o narrador libera)", (await esperarAte(async () => { const x = await onde(); return x.q !== inicio.q || x.r !== inicio.r; }, 12000)) !== null, JSON.stringify(await onde()));
      await t(n, "prova-desfazer").click(); await esperarAte(async () => { const x = await onde(); return x.q === inicio.q && x.r === inicio.r; }, 12000); await some();
    }
    if (parte("bol")) {
      const inv = (c: Record<string, any>, nome: string) => c.inventario.find((i: any) => i.itemNome === nome);
      await porPv(kestrelId, fichaCheia); await limparEstado(); await n.waitForTimeout(1200); await novoTurno("Kestrel");
      await atacar(j, "Capataz", "Faca", 0); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click(); await n.waitForTimeout(1500);
      registrar("bol1 (a Faca abre o Ataque Secundário)", (await de("Kestrel")).estado.leve?.alvos[0] === id("Capataz"), JSON.stringify((await de("Kestrel")).estado.leve));
      const regiao = t(j, "troca-rolar-dano");
      /** Escolhe a região, se acertou, e espera a faixa sair. */
      const resolver = async () => { const ficar = t(j, "troca-ficar"); if ((await esperarAte(async () => (await regiao.count()) + (await ficar.count()) > 0, 6000)) !== null) { if (await regiao.count()) await rolar(j, regiao); else await ficar.click(); } await n.waitForTimeout(1500); await esperarAte(async () => (await t(j, "combate-troca").count()) === 0, 25000); };
      await resolver();
      await abrir(j, "Capataz"); await j.waitForTimeout(300); await foto("bol1-secundario", j); await naLista(j, "Ataque Secundário").click(); await j.waitForTimeout(250); await foto("bol2-escolhido", j);
      registrar("bol2 (–2 no teste entra na conta)", /Secundário\s*–2/.test((await cartao(j).innerText()).replace(/\s+/g, " ")), (await cartao(j).innerText()).replace(/\s+/g, " "));
      const gasto = (await de("Kestrel")).paGasto; await rolar(j, t(j, "combate-atacar"));
      registrar("bol3 (custa 1 PA e se fecha)", (await esperarAte(async () => { const x = await de("Kestrel"); return x.paGasto === gasto + 1 && !x.estado.leve && x.estado.secundario; })) !== null, JSON.stringify([gasto, (await de("Kestrel")).paGasto]));
      await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click(); await resolver();
      await porPv(kestrelId, fichaCheia); await n.waitForTimeout(3500); await novoTurno("Kestrel"); await abrir(j, "Kestrel"); await foto("bol4-cartao", j); const antesDe = (await de("Kestrel")).paGasto; if (antesDe) console.log(`   (começou com ${antesDe} PA gastos)`); await naLista(j, "Recarregar").click();
      registrar("bol4 (Recarregar da Mochila: 2 PA e a pistola cheia)", (await esperarAte(async () => (await de("Kestrel")).paGasto === 2 && inv(await fichaDe(kestrelId), "Pistola pesada").municaoAtual > 6, 12000)) !== null, JSON.stringify([(await de("Kestrel")).paGasto, inv(await fichaDe(kestrelId), "Pistola pesada")]));
      await n.waitForTimeout(2500); await novoTurno("Kestrel"); await n.waitForTimeout(800); await abrir(j, "Kestrel"); await naLista(j, "Sacar ou trocar").click(); await j.waitForTimeout(250); await foto("bol5-sacar", j); await naLista(j, "Katana").click();
      registrar("bol5 (sacar da Mochila: 2 PA, e a espada vai para a mão)", (await esperarAte(async () => (await de("Kestrel")).paGasto === 2 && inv(await fichaDe(kestrelId), "Espada longa").estado === "empunhado", 12000)) !== null, JSON.stringify([(await de("Kestrel")).paGasto, ((await fichaDe(kestrelId)).inventario as any[]).map((i) => [i.itemNome, i.estado])]));
      await agir(j, "Véspera"); await abrir(j, "Véspera"); await naLista(j, "Sacar ou trocar").click(); await j.waitForTimeout(250); await foto("bol6-vespera", j); await j.keyboard.press("Escape");
    }
    if (parte("def")) {
      await porPv(kestrelId, (c) => ({ ...fichaCheia(c), inventario: c.inventario.map((i: any) => (/Faca|Pistola/.test(i.itemNome) ? { ...i, estado: "empunhado" } : { ...i, estado: "mochila" })) })); await porPv(capatazId, fichaCheia); await n.waitForTimeout(2500); await limparEstado(); await novoTurno("Kestrel");
      const onde = async () => (await admin.from("vtt_tokens").select("q,r").eq("id", id("Capataz")).single()).data!, antes = await onde();
      await atacar(j, "Capataz", "Faca", -15); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click();
      const convite = n.getByText("Clique para onde ir, até 1 m"); await convite.waitFor({ timeout: 12000 }).catch(() => {}); await foto("def1-passo", n);
      registrar("def1 (Esquivar com folga oferece o passo só a quem se esquivou)", (await convite.count()) === 1 && (await j.getByText("Clique para onde ir, até 1 m").count()) === 0, "");
      const c = await meio(n, "Capataz"), k = await meio(n, "Kestrel"), casa = Math.abs(c.x - k.x); await n.mouse.move(c.x + casa * 0.9, c.y, { steps: 5 }); await n.waitForTimeout(300); await foto("def2-mira", n); await n.mouse.click(c.x + casa * 0.9, c.y);
      registrar("def2 (o passo leva 1 m)", (await esperarAte(async () => { const x = await onde(); return x.q === antes.q + 1 && x.r === antes.r; }, 12000)) !== null, JSON.stringify([antes, await onde()]));
      await admin.from("vtt_tokens").update(antes).eq("id", id("Capataz")); await n.waitForTimeout(9000);
      await montar((e) => { (e.participantes.find((x) => x.id === id("Capataz")) as any).defesaPreferida = "aparar"; }); await novoTurno("Kestrel");
      await atacar(j, "Capataz", "Faca", -15); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await foto("def3-aparar", n); await t(n, "troca-liberar").click();
      registrar("def3 (Aparar com folga: Contragolpe de um lado, Aparado do outro)", (await esperarAte(async () => (await de("Capataz")).estado.marcas.some((m) => m.d4) && (await de("Kestrel")).estado.marcas.some((m) => m.onde === "defesa" && m.valor === -1), 9000)) !== null, JSON.stringify([(await de("Capataz")).estado.marcas, (await de("Kestrel")).estado.marcas]));
      await foto("def3-j", j);
      // O Dado de Sobrecarga vira o erro em acerto: o que o Aparar crítico deixou sai junto.
      const defendida = async () => (await admin.from("table_logs").select("id, payload").eq("campaign_id", campaignId).eq("type", "attack_defended").order("created_at", { ascending: false }).limit(1).single()).data!;
      const erro = await defendida(), x = erro.payload as Record<string, number>;
      await admin.from("table_logs").update({ payload: { ...x, dadoNormal: 1, dadosAtaque: [1], dadoSobrecarga: 10, totalAtaque: x.totalDefesa - 8, margem: -8 } }).eq("id", erro.id);
      await t(j, "troca-sobrecarga").waitFor({ timeout: 9000 }); await foto("def4-errou", j); await foto("def4-errou-n", n);
      registrar("def4 (errou: o jogador ainda pode trocar o dado, e o narrador não espera)", (await t(j, "troca-ficar").count()) === 1 && (await n.locator('[data-testid="combate-troca"][data-fase="sobrecarga"]').count()) === 0, "");
      await t(j, "troca-sobrecarga").click();
      registrar("def5 (com o dado novo acerta, e abre a Região)", (await esperarAte(async () => (await j.locator('[data-testid^="troca-regiao-"]').count()) > 0, 15000)) !== null && ((await defendida()).payload as Record<string, number>).margem === 1, JSON.stringify(((await defendida()).payload as Record<string, number>).margem));
      registrar("def6 (Contragolpe e Aparado saem)", !(await de("Capataz")).estado.marcas.some((m) => m.d4) && !(await de("Kestrel")).estado.marcas.some((m) => m.onde === "defesa"), JSON.stringify([(await de("Capataz")).estado.marcas, (await de("Kestrel")).estado.marcas]));
      await foto("def5-acertou", j); await rolar(j, t(j, "troca-rolar-dano")); await n.waitForTimeout(9000);
    }
    if (parte("cd")) {
      // Sem defesa: a margem é contra a CD, que o narrador muda antes e depois de liberar.
      await porPv(kestrelId, (c) => ({ ...fichaCheia(c), inventario: c.inventario.map((i: any) => (/Faca|Pistola/.test(i.itemNome) ? { ...i, estado: "empunhado", ...(i.itemNome === "Pistola pesada" ? { municaoAtual: 6 } : {}) } : i)) }));
      await admin.from("vtt_tokens").update({ condicoes: ["inconsciente"] }).eq("id", id("Vigia"));
      await n.waitForTimeout(2500); await limparEstado(); await novoTurno("Kestrel");
      const ultima = async () => (await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defended").order("created_at", { ascending: false }).limit(1).maybeSingle()).data?.payload as Record<string, any> | undefined;
      const mais = () => t(n, "troca-cd").getByRole("button", { name: "Aumentar CD" }), menos = () => t(n, "troca-cd").getByRole("button", { name: "Diminuir CD" });
      const campo = t(n, "troca-cd").getByRole("textbox", { name: "CD do ataque" }), valorDaCd = () => campo.inputValue();
      await atacar(j, "Vigia", "Pistola", -14); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await foto("cd1-conferir", n);
      registrar("cd1 (sem defesa, a faixa mostra CD 4 e a falha)", (await valorDaCd()) === "4" && /Falha/i.test(await faixa(n)), await faixa(n));
      await mais().click(); await n.waitForTimeout(200); registrar("cd2 (o narrador sobe a CD antes de liberar)", (await valorDaCd()) === "5", await faixa(n));
      await t(n, "troca-liberar").click(); await esperarAte(async () => (await ultima())?.cdDoAtaque === 5, 12000);
      const x = (await ultima())!; registrar("cd3 (à distância, erra se não alcança a CD)", x.acertou === false && x.margem === x.totalAtaque - 5, JSON.stringify([x.totalAtaque, x.margem, x.acertou]));
      await esperarAte(async () => /CD 5/i.test(await faixa(j)), 6000); await foto("cd3-errou-n", n); await foto("cd3-errou-j", j);
      registrar("cd4 (o jogador vê a CD e não a muda)", /CD 5/i.test(await faixa(j)) && /Kestrel errou/.test(await faixa(n)) && (await t(j, "troca-cd").count()) === 0, await faixa(j));
      await menos().hover(); await n.waitForTimeout(10000); registrar("cd4b (com o ponteiro nela, a faixa espera)", (await t(n, "troca-cd").count()) === 1, "");
      await menos().click(); registrar("cd5 (e muda depois, com a margem refeita)", (await esperarAte(async () => { const y = await ultima(); return y?.cdDoAtaque === 4 && y.margem === y.totalAtaque - 4; }, 9000)) !== null, JSON.stringify([(await ultima())!.cdDoAtaque, (await ultima())!.margem]));
      await n.waitForTimeout(1500); registrar("cd5a (mudar a CD não fecha a faixa)", (await t(n, "troca-cd").count()) === 1, "");
      await campo.click(); await n.waitForTimeout(150); await n.keyboard.type("12"); await foto("cd5b-digitando", n); await n.keyboard.press("Enter");
      registrar("cd5b (digitar no número também muda)", (await esperarAte(async () => { const y = await ultima(); return y?.cdDoAtaque === 12 && y.margem === y.totalAtaque - 12; }, 9000)) !== null, String((await ultima())!.cdDoAtaque));
      registrar("cd5d (o Enter do campo não abre o menu de quem está em ação)", (await cartao(n).count()) === 0, "");
      await n.waitForTimeout(400); await campo.click(); await n.keyboard.type("20"); await n.keyboard.press("Escape"); await n.waitForTimeout(900);
      registrar("cd5c (Esc desiste)", (await ultima())!.cdDoAtaque === 12 && (await valorDaCd()) === "12", `${(await ultima())!.cdDoAtaque} ${await valorDaCd()}`);
      await n.mouse.move(5, 5); await n.waitForTimeout(10000); await novoTurno("Kestrel");
      await atacar(j, "Vigia", "Pistola", 6); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click(); await t(j, "troca-rolar-dano").waitFor({ timeout: 15000 });
      const antes = (await ultima())!.margem; await mais().click();
      registrar("cd6 (acertou: a CD ainda muda até o dano)", (await esperarAte(async () => { const y = await ultima(); return y?.cdDoAtaque === 5 && y.margem === antes - 1; }, 9000)) !== null, `${antes} → ${(await ultima())!.margem}`);
      await n.waitForTimeout(500); await foto("cd6-acertou-n", n); await foto("cd6-acertou-j", j); await rolar(j, t(j, "troca-rolar-dano")); await n.waitForTimeout(3000); await admin.from("vtt_tokens").update({ condicoes: [] }).eq("id", id("Vigia"));
    }
    if (parte("cdc")) {
      // Corpo a corpo contra quem não se defende. O Capataz tem ficha: a condição mora nela, não no token.
      await porPv(kestrelId, (c) => ({ ...fichaCheia(c), inventario: c.inventario.map((i: any) => (/Faca/.test(i.itemNome) ? { ...i, estado: "empunhado" } : i)) }));
      await porPv(capatazId, (c) => ({ ...fichaCheia(c), condicoes_ativas: [{ id: randomUUID(), conditionId: "inconsciente", nome: "Inconsciente", ativa: true, nivel: 1, aplicadaEm: new Date().toISOString() }] }));
      await n.waitForTimeout(2500); await limparEstado(); await novoTurno("Kestrel");
      const ultima = async () => (await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defended").order("created_at", { ascending: false }).limit(1).maybeSingle()).data?.payload as Record<string, any> | undefined;
      await atacar(j, "Capataz", "Faca", -15); await t(n, "troca-liberar").waitFor({ timeout: 25000 }); await t(n, "troca-liberar").click(); await t(j, "troca-rolar-dano").waitFor({ timeout: 15000 });
      const z = (await ultima())!; registrar("cd7 (corpo a corpo acerta com margem 0)", z.acertou === true && z.margem === 0, JSON.stringify([z.totalAtaque, z.margem]));
      await rolar(j, t(j, "troca-rolar-dano")); await n.waitForTimeout(3000); await porPv(capatazId, (c) => ({ ...fichaCheia(c), condicoes_ativas: [] }));
    }
    if (parte("ins")) {
      // A defesa do PN não chega ao banco: tenta de novo com o mesmo dado; se não der, o narrador escolhe.
      let cair = 2, caiu = 0; const dados: string[] = [];
      await n.route("**/*", async (r) => {
        const q = r.request(), corpo = q.method() === "POST" && q.headers()["next-action"] ? q.postData() ?? "" : "", proposta = /"workflowId":"[^"]+","defesa":"\w+","reacao":(true|false),"dado":(\d+)/.exec(corpo);
        if (!proposta) return r.fallback();
        dados.push(proposta[2]); if (cair > 0) { cair -= 1; caiu += 1; return r.abort(); }
        return r.fallback();
      });
      await porPv(kestrelId, fichaCheia); await porPv(capatazId, fichaCheia); await limparEstado(); await n.waitForTimeout(1200); await novoTurno("Kestrel");
      await atacar(j, "Capataz", "Faca", 0);
      await t(n, "troca-liberar").waitFor({ timeout: 25000 });
      registrar("ins1 (cai duas vezes e a defesa chega, com o mesmo dado)", caiu === 2 && dados.length === 3 && new Set(dados).size === 1, JSON.stringify(dados));
      await t(n, "combate-troca").getByRole("button", { name: /recusar/i }).click(); await n.waitForTimeout(1500);
      cair = 99; await atacar(j, "Capataz", "Faca", 0);
      const abriu = await t(n, "troca-esquivar").waitFor({ timeout: 25000 }).then(() => true, () => false); await foto("ins2-narrador", n);
      registrar("ins2 (se não chega, o narrador escolhe a defesa)", abriu, "");
      await n.unroute("**/*"); if (abriu) { await rolar(n, t(n, "troca-esquivar")); registrar("ins3 (e a troca segue)", (await esperarAte(async () => (await t(n, "troca-esquivar").count()) === 0, 15000)) !== null, ""); }
    }
    if (parte("mun")) {
      const inv = (c: Record<string, any>, nome: string) => c.inventario.find((i: any) => i.itemNome === nome), botao = t(j, `combate-municao-${inv(await fichaDe(kestrelId), "Pistola pesada").id}`), dicaDaMunicao = () => j.locator(".rv-dica-portal > .rv-dica").last();
      // O PA mora também na ficha, e ela manda no combate quando muda.
      const pistola = (atual: number, onde: string, quantidade = 20) => (c: Record<string, any>) => ({ ...fichaCheia(c), estado_jogo: { ...c.estado_jogo, pa_gastos: 0, reacoes_usadas: 0 }, inventario: c.inventario.map((i: any) => (i.itemNome === "Pistola pesada" ? { ...i, municaoAtual: atual } : i.itemNome === "Munição de pistola" ? { ...i, estado: onde, quantidade } : i)) });
      const agora = async () => { const c = await fichaDe(kestrelId), x = await de("Kestrel"); return [inv(c, "Pistola pesada").municaoAtual, inv(c, "Munição de pistola")?.quantidade ?? 0, x.paGasto, (x as any).aberto]; };
      const eh = async (nome: string, quer: unknown[]) => registrar(nome, (await esperarAte(async () => JSON.stringify(await agora()) === JSON.stringify(quer), 12000)) !== null, JSON.stringify([await agora(), quer]));
      /** Deixa a pistola assim, com o turno fechado, e só segue quando a ficha e a mesa ficaram quietas. */
      const preparar = async (atual: number, onde: string, quantidade?: number) => {
        await porPv(kestrelId, pistola(atual, onde, quantidade)); await n.waitForTimeout(2600); await limparEstado(); await novoTurno("Kestrel");
        await montar((e) => { (e.participantes.find((x) => x.id === id("Kestrel")) as any).aberto = false; }); await n.waitForTimeout(800);
        const c = await fichaDe(kestrelId), x = await de("Kestrel"); if (inv(c, "Pistola pesada").municaoAtual !== atual || x.paGasto) console.log(`   (a preparação não ficou: ${JSON.stringify([await agora(), c.estado_jogo])})`);
      };
      await preparar(0, "acesso_rapido");
      await abrir(j, "Capataz"); await botao.waitFor(); await esperarAte(async () => (await botao.innerText()).startsWith("0/"), 9000); const max = Number((await botao.innerText()).split("/")[1].match(/\d+/)![0]);
      registrar("mun1 (vazia: a munição em laranja, no lugar do aviso)", /^0\//.test(await botao.innerText()) && !/Sem munição/.test(await cartao(j).innerText()) && (await botao.evaluate((e) => getComputedStyle(e).color)) === "rgb(255, 180, 94)", (await cartao(j).innerText()).replace(/\s+/g, " "));
      await foto("mun1-vazia", j); await botao.hover(); await dicaDaMunicao().waitFor(); registrar("mun1b (o balão diz que sai do Acesso Rápido)", /Recarregar do Acesso Rápido ?PA$/.test((await dicaDaMunicao().textContent()) ?? ""), (await dicaDaMunicao().textContent()) ?? ""); await foto("mun2-passando", j);
      await botao.click(); await eh("mun2 (1 PA do Acesso Rápido e a arma cheia)", [max, 20 - max, 1, true]);
      const cheia = await esperarAte(async () => /Desfazer/.test((await botao.getAttribute("aria-label")) ?? "") && (await botao.innerText()).startsWith(`${max}/`), 6000);
      registrar("mun3 (o cartão continua aberto e oferece desfazer)", cheia !== null, await botao.getAttribute("aria-label").catch(() => "sem botão") ?? "");
      await j.mouse.move(5, 5); await foto("mun3-cheia", j);
      await botao.click(); await eh("mun4 (desfazer devolve munição, PA e turno)", [0, 20, 0, false]);
      await esperarAte(async () => (await botao.innerText()).startsWith("0/"), 6000); await foto("mun4-desfeita", j);
      // Um clique na linha segue abrindo a arma.
      await naLista(j, "Pistola pesada").click(); await t(j, "combate-atacar").waitFor(); registrar("mun5 (arma aberta e vazia: Atacar apagado, a munição ao lado)", await t(j, "combate-atacar").isDisabled() && await botao.isVisible(), ""); await foto("mun5-aberta", j);
      await botao.click(); registrar("mun6 (recarregou, Atacar acende)", (await esperarAte(async () => !(await t(j, "combate-atacar").isDisabled()), 12000)) !== null, ""); await foto("mun6-pronta", j);
      await rolar(j, t(j, "combate-atacar")); registrar("mun7 (atacar encerra o desfazer)", (await esperarAte(async () => (await de("Kestrel")).paGasto === 3 && !(await de("Kestrel")).estado.recarga, 15000)) !== null, JSON.stringify([(await de("Kestrel")).paGasto, (await de("Kestrel")).estado.recarga]));
      await t(n, "combate-troca").getByRole("button", { name: /recusar/i }).click({ timeout: 25000 });
      registrar("mun7b (recusado: volta o PA do ataque, fica o da recarga)", (await esperarAte(async () => (await de("Kestrel")).paGasto === 1, 12000)) !== null, `${(await de("Kestrel")).paGasto} PA`); await n.waitForTimeout(1000);
      await preparar(2, "mochila", 3);
      await abrir(j, "Capataz"); await botao.hover(); await dicaDaMunicao().waitFor(); await foto("mun7-metade", j); registrar("mun7c (e aqui, da mochila)", /Recarregar da mochila/.test((await dicaDaMunicao().textContent()) ?? ""), (await dicaDaMunicao().textContent()) ?? ""); await botao.click(); await eh("mun8 (da Mochila: 2 PA, e a pilha acaba)", [5, 0, 2, true]);
      await esperarAte(async () => /Desfazer/.test((await botao.getAttribute("aria-label")) ?? ""), 6000); await botao.click(); await eh("mun9 (a pilha que acabou volta)", [2, 3, 0, false]);
      await j.keyboard.press("Escape"); await porPv(kestrelId, (c) => { const x = pistola(0, "mochila")(c); return { ...x, inventario: x.inventario.filter((i: any) => i.itemNome !== "Munição de pistola") }; }); await n.waitForTimeout(1500);
      await abrir(j, "Capataz"); await botao.waitFor(); await botao.hover(); await dicaDaMunicao().waitFor(); await foto("mun8-sem", j);
      const apagado = { ...(await botao.evaluate((e) => ({ icone: getComputedStyle(e.querySelector("svg:last-of-type")!).opacity, conta: e.textContent }))), texto: await dicaDaMunicao().textContent() };
      registrar("mun10 (sem munição para repor: o ícone apaga e o balão diz por quê)", (await botao.getAttribute("aria-disabled")) === "true" && apagado.icone === "0.45" && apagado.texto === "Sem munição no inventário" && !!apagado.conta?.startsWith("0/"), JSON.stringify(apagado));
      await botao.click({ force: true }); await j.waitForTimeout(800); registrar("mun11 (clicar nele não gasta PA nem abre a arma)", (await de("Kestrel")).paGasto === 0 && (await t(j, "combate-atacar").count()) === 0, `${(await de("Kestrel")).paGasto} PA`); await j.keyboard.press("Escape");
      const cartucheira = (estado: string) => (c: Record<string, any>) => { const x = pistola(0, "mochila")(c); return { ...x, inventario: [...x.inventario.filter((i: any) => i.itemNome !== "Munição de pistola" && i.itemNome !== "Cartucheira"), { ...item("ferramentas_cartucheira", "Cartucheira", "ferramenta", { estado }), aljava: { tipo: "cartucheira", capacidade: 50, autoalimentadora: false, stacks: [{ contentSlug: "armas_pistola", nome: "Munição de pistola", quantidade: 20 }] } }] }; };
      for (const [estado, texto] of [["mochila", "Cartucheira não equipada"], ["equipado", "Recarregar da cartucheira"]]) {
        await porPv(kestrelId, cartucheira(estado)); await n.waitForTimeout(1500); await abrir(j, "Capataz"); await botao.waitFor(); await botao.hover();
        registrar(`mun12 (${texto})`, (await esperarAte(async () => ((await dicaDaMunicao().textContent({ timeout: 2000 }).catch(() => "")) ?? "").includes(texto), 6000)) !== null, (await dicaDaMunicao().textContent({ timeout: 2000 }).catch(() => "")) ?? ""); await j.waitForTimeout(300); await foto(`mun12-${estado}`, j); await j.keyboard.press("Escape");
      }
    }
//MAIS
    registrar("Z (sem erro nas páginas)", errosDePagina.length === 0 && N.errosDeCanal.length + J.errosDeCanal.length === 0, [...errosDePagina, ...N.errosDeCanal, ...J.errosDeCanal].slice(0, 5).join(" | "));
  } catch (e) {
    if (fotos) { await N?.page.screenshot({ path: `${fotos}/erro-n.png` }).catch(() => {}); await J?.page.screenshot({ path: `${fotos}/erro-j.png` }).catch(() => {}); }
    throw e;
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
  console.error("\ncheck-vtt-corpo FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
