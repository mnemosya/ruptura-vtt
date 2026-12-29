/**
 * AS MAGIAS DE NÍVEL 1 na mesa, com narrador e jogador ao mesmo tempo: escolhas
 * no cartão, painel do mapa, teste do alvo, liberar, marcadores, Barreira,
 * Armadilha, Esferas, Arranque e as Reações.
 *
 * Uso: npx tsx tests/e2e/check-vtt-magias.ts   (FOTOS=<pasta> guarda telas)
 * NIVEL=2 roda as de nível 2 e a janela de descrição; PARTES=R,D escolhe quais.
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
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_magias`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 30, altura: 20 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const magias = ["cognitiva_modular_emocao", "cinetica_telecinese", "cinetica_esferas_de_impacto", "cinetica_arranque", "material_barreira", "material_armadilha", "biotica_febre", "biotica_agucar_sentidos", "sinaptica_sonda", "sinaptica_falso_positivo", "biotica_sobressalto", "cinetica_contravetor"]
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
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 3 }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias, ...(nivel2 ? { inventario: [...armas.inventario!, ...facas, ...daMochila] } : {}) });
  const pnId = await ficha("Sentinela", narrador.id, { token_moldura: { moldura: "duplo", cor: "neutra", brilho: false }, atributos: process.env.PARTES === "S" && !nivel2 ? { corpo: 3, mente: 3, animo: 3 } : { corpo: 1 }, pericias: { reflexos: 1, ...(process.env.PARTES === "S" && !nivel2 ? { vigor: 3, vontade: 3 } : {}) }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias.filter((m) => /telecinese/.test(m.spellSlug)), ...armas,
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

    /** PARTES=4,5 roda só estas. */
    const parte = (k: string) => !nivel2 && (!process.env.PARTES || process.env.PARTES.split(",").includes(k));

    // S. Surto de Desequilíbrio, no meio da jogada. Roda sozinha: PARTES=S.
    const sobre = async () => { const { data } = await admin.from("characters").select("payload").eq("id", corvoId).single(); const f = data!.payload as { sobrecarga_usada_dia?: number; recursos_atuais: { pe: number } }; return [f.sobrecarga_usada_dia ?? 0, f.recursos_atuais.pe] as const; };
    const textoDe = async (p: Page, qual: string) => (await t(p, qual).first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
    if (process.env.PARTES === "S" && !nivel2) {
      const ultima = async () => (await admin.from("table_logs").select("id, payload").eq("campaign_id", campaignId).eq("type", "magia_passo").order("created_at", { ascending: false }).limit(1)).data?.[0] as { id: string; payload: { conjuracao: { resposta: { parcelas: { nome: string; valor: number }[]; passou: boolean }; desequilibrio?: unknown } } } | undefined;
      /** O alvo só falha com 1 no dado: aí conjura de novo. */
      const conjurar = async (nome: string, opcao: RegExp | null, vez = 0): Promise<void> => {
        await folego(); await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, nome).click(); await j.waitForTimeout(200);
        if (opcao) await cartao(j).locator(".opl", { hasText: opcao }).click();
        await rolar(j, t(j, "combate-conjurar"));
        await esperarAte(async () => { for (const q of ["magia-teste-vigor"]) { const b = t(n, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await b.click({ timeout: 2000 }).catch(() => {}); } return (await t(j, "magia-surtos").locator(".ce1").count()) > 0 || (await ultima())?.payload.conjuracao.resposta?.passou === false; }, 40000);
        if ((await t(j, "magia-surtos").count()) > 0 || vez > 2) return;
        if (nome === "Febre") { await t(j, "magia-dano").waitFor(); await rolar(j, t(j, "magia-dano")); }
        await n.waitForTimeout(4000); await conjurar(nome, opcao, vez + 1);
      };
      const [s0, pe0] = await sobre();
      await conjurar("Modular", /Reduzir/); await j.waitForTimeout(600); await foto("s1-passou-j", j); await foto("s1-passou-n", n);
      registrar("S1 (o alvo passou: quem conjurou vê o Surto, com o preço)", /Desequilíbrio/i.test(await textoDe(j, "magia-surtos")) && (await t(j, "magia-surtos").locator(".ce1").count()) >= 3, await textoDe(j, "magia-surtos"));
      registrar("S1b (o narrador não gasta a Sobrecarga do jogador por engano)", (await t(n, "magia-surtos").count()) <= 1, `${await t(n, "magia-surtos").count()} na tela do narrador`);
      await rolar(j, t(j, "magia-desequilibrio"));
      const refez = await esperarAte(async () => !!(await ultima())?.payload.conjuracao.desequilibrio, 15000), u1 = (await ultima())!.payload.conjuracao, [s1, pe1] = await sobre();
      registrar("S2 (rola de novo, sem mudar o bônus, 1 de Sobrecarga e 1d4 de PE)", refez !== null && !u1.resposta.parcelas.some((x) => x.nome === "Desequilíbrio") && s1 === s0 + 1 && pe0 - pe1 >= 1 && pe0 - pe1 <= 4, JSON.stringify([u1.resposta, s0, s1, pe0, pe1]));
      registrar("S3 (uma vez por teste)", (await esperarAte(async () => (await t(j, "magia-surtos").count()) === 0, 5000)) !== null, ""); await foto("s3-refeito-j", j);

      // Uma área em que dois resistiram: um botão para cada um, com o preço uma vez só.
      const { data: modelo } = await admin.from("table_logs").select().eq("id", (await ultima())!.id).single(), grupo = randomUUID(), base = modelo!.payload.conjuracao;
      const deArea = (["Sentinela", "Vigia"] as const).map((nome) => {
        const conj = { ...base, id: randomUUID(), passo: 0, tipo: "atingir", grupo, origem: grupo, desequilibrio: undefined, para: { ...base.para, tokenId: id(nome), nome, characterId: nome === "Sentinela" ? pnId : null }, resposta: { ...base.resposta, parcelas: [{ nome: "Teste", valor: 9 }], total: base.resposta.dado + 9, passou: true } };
        return { ...modelo, id: randomUUID(), created_at: new Date().toISOString(), payload: { ...modelo!.payload, workflowId: conj.id, conjuracao: conj } };
      });
      const { error: eArea } = await admin.from("table_logs").insert(deArea);
      if (eArea) throw new Error(eArea.message);
      const dois = await esperarAte(async () => (await t(j, "magia-surtos").locator("button").count()) === 3, 15000); await j.waitForTimeout(700); await foto("sA-area-j", j);
      registrar("S3b (na área, um botão por alvo que resistiu)", dois !== null && (await t(j, "magia-surtos").locator(".lz2").count()) === 1, await textoDe(j, "magia-surtos"));
      await t(j, "magia-aceitar").click();
      registrar("S3c (Aceitar fecha a escolha)", (await esperarAte(async () => (await t(j, "magia-surtos").count()) === 0, 4000)) !== null, "");

      // Agora com o teste garantido para falhar: a magia que tinha acabado volta a valer.
      await conjurar("Febre", null);
      const antes = (await ultima())!; antes.payload.conjuracao.resposta.parcelas = [{ nome: "Teste", valor: -20 }];
      await admin.from("table_logs").update({ payload: antes.payload }).eq("id", antes.id);
      const [s2, pe2] = await sobre();
      await rolar(j, t(j, "magia-desequilibrio"));
      const pediu = await esperarAte(async () => (await t(j, "magia-dano").count()) > 0, 30000); await foto("s4-falhou-j", j);
      registrar("S4 (falhou: a magia segue para o dano)", pediu !== null, await textoDe(j, "combate-magia"));
      await rolar(j, t(j, "magia-dano"));
      registrar("S5 (e o dano é aplicado)", (await esperarAte(async () => (await t(n, "magia-desfazer").count()) > 0 && /de dano/i.test(await textoDe(n, "combate-magia")), 30000)) !== null, await textoDe(n, "combate-magia")); await foto("s5-fim-j", j);
      const [s3] = await sobre();
      await t(n, "magia-desfazer").click(); await esperarAte(async () => { const [x, y] = await sobre(); return x === s2 && y === pe2; }, 12000);
      const [s4, pe4] = await sobre();
      registrar("S6 (desfazer devolve o ponto e os PE)", s3 === s2 + 1 && s4 === s2 && pe4 === pe2, JSON.stringify([s2, s3, s4, pe2, pe4]));
    }
    // U. Surtos anunciados ao conjurar (NIVEL=1: numa magia com teste; NIVEL=2: Rajada Elemental e área). Roda sozinha: PARTES=U.
    if (process.env.PARTES === "U") {
      const ultimo = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload ?? {}) as Record<string, unknown>;
      const dela = async (campo: string) => { const { data } = await admin.from("characters").select("payload").eq("id", corvoId).single(); const f = data!.payload as Record<string, unknown> & { recursos_atuais: Record<string, number> }; return campo in f.recursos_atuais ? f.recursos_atuais[campo] : f[campo]; };
      const gasto = async () => (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto;
      const estado = async () => [...await sobre(), await dela("integridade"), await dela("mana"), await dela("ruptura_pendente") === true, await gasto()];
      if (!nivel2) {
        // Pela barra, sem alvo marcado: a faixa mira e já escolhe o Nível; o resto fica no cartão do alvo.
        const naBarra = (nome: string) => t(j, "combate-barra").locator(`button[aria-label*="${nome}"]`).first();
        await naBarra("Telecinese").click(); await t(j, "combate-preparo").waitFor(); await foto("u0-barra-j", j);
        const aviso = await textoDe(j, "combate-preparo"), niveis = t(j, "combate-preparo").locator('[aria-label="Nível"] button'), escolhas = await niveis.count();
        await niveis.nth(1).click();
        await clicar(j, await meio(j, "Sentinela")); await cartao(j).waitFor(); await j.waitForTimeout(250);
        registrar("U0 (pela barra, o Nível fica na faixa e o cartão do alvo mostra o escolhido)", /Telecinese: clique em quem/i.test(aviso) && escolhas === 2 && (await cartao(j).locator('[aria-label="Nível"]').count()) === 0 && /Nível 2/i.test(await textoDe(j, "combate-cartao")) && (await t(j, "combate-conjurar").count()) === 1 && (await t(j, "combate-preparo").count()) === 0, `${aviso} | ${await textoDe(j, "combate-cartao")}`);
        await j.keyboard.press("Escape"); await j.waitForTimeout(300);
        registrar("U0a (Esc volta a mirar, com o Nível guardado)", (await cartao(j).count()) === 0 && (await niveis.nth(1).getAttribute("aria-pressed")) === "true", await textoDe(j, "combate-preparo"));
        await t(j, "magia-cancelar").click(); await j.waitForTimeout(200);
        await naBarra("Esferas").click(); await t(j, "magia-alternativa").click(); await j.waitForTimeout(250); await foto("u0-esferas-j", j);
        registrar("U0b (Manter suspensas ainda deixa escolher quantas)", (await cartao(j).locator('[aria-label="Esferas"]').count()) === 1 && (await t(j, "combate-conjurar").count()) === 1, await textoDe(j, "combate-cartao"));
        await j.keyboard.press("Escape"); await j.waitForTimeout(250); await t(j, "magia-cancelar").click(); await j.waitForTimeout(300);
        const inicio = await estado();
        await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Febre").click(); await j.waitForTimeout(250); await foto("u1-cartao-j", j);
        await t(j, "surto-urgencia").click(); await t(j, "surto-urgencia-mais").click(); await t(j, "surto-impacto").click(); await t(j, "surto-discricao").click(); await j.waitForTimeout(250); await foto("u2-escolhidos-j", j);
        const preco = await textoDe(j, "surtos-preco"), botao = await textoDe(j, "combate-conjurar");
        registrar("U1 (o preço soma os quatro pontos, e a magia fica sem PA)", /4d4 psíquico/.test(preco) && /Ruptura e –1d4/.test(preco) && /Livre/i.test(botao), `${preco} | ${botao}`);
        await rolar(j, t(j, "combate-conjurar")); await espera(j, "teste"); await j.waitForTimeout(500); await foto("u3-conjurada-j", j);
        const c = (await ultimo("spell_cast")).conjuracao as { surtos: unknown[]; impacto: number; discreta: boolean; custo: { pa: number } } | undefined, [s1, pe1, int1, , rompeu, pa1] = await estado();
        registrar("U2 (4 de Sobrecarga, 4d4 de PE, Ruptura e nenhum PA)", c?.surtos.length === 4 && c.impacto === 1 && c.discreta === true && s1 === 4 && Number(inicio[1]) - Number(pe1) >= 4 && Number(int1) < Number(inicio[2]) && rompeu === true && pa1 === inicio[5], JSON.stringify([inicio, await estado()]));
        await t(n, "magia-recusar").waitFor({ timeout: 25000 }).catch(() => {}); await foto("u3-conjurada-n", n); await t(n, "magia-recusar").click();
        registrar("U3 (recusada, tudo volta)", (await esperarAte(async () => JSON.stringify(await estado()) === JSON.stringify(inicio), 12000)) !== null, JSON.stringify(await estado()));

        const conjurar = async (vez = 0): Promise<boolean> => {
          await folego(); await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Febre").click(); await t(j, "surto-impacto").click(); await rolar(j, t(j, "combate-conjurar"));
          await esperarAte(async () => { for (const q of ["magia-teste-vigor"]) { const b = t(n, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await b.click({ timeout: 2000 }).catch(() => {}); } return (await t(j, "magia-dano").count()) + (await t(j, "magia-surtos").count()) > 0; }, 60000);
          if ((await t(j, "magia-dano").count()) > 0 || vez > 3) return (await t(j, "magia-dano").count()) > 0;
          await foto(`u4-nao-pegou-${vez}-j`, j); await foto(`u4-nao-pegou-${vez}-n`, n);
          await t(j, "magia-aceitar").click({ timeout: 4000 }).catch(() => {}); await n.waitForTimeout(1500); return conjurar(vez + 1);
        };
        const pegou = await conjurar(); await foto("u4-dano-j", j);
        registrar("U4 (com Impacto, o dano mostra dois dados)", pegou && /2d4/i.test(await textoDe(j, "combate-magia")), await textoDe(j, "combate-magia"));
        // Daqui em diante, sem a tela do narrador: quem conclui é o servidor.
        const pvDela = async () => ((await admin.from("characters").select("payload").eq("id", pnId).single()).data!.payload as { recursos_atuais?: { pv?: number } }).recursos_atuais?.pv ?? null, pvAntes = await pvDela();
        await n.goto("about:blank");
        await rolar(j, t(j, "magia-dano"));
        await esperarAte(async () => ((await ultimo("magia_passo")).conjuracao as { fim?: unknown } | undefined)?.fim != null, 20000);
        const f = (await ultimo("magia_passo")).conjuracao as { dados: number[]; vertente: number; fim: { dano: number } | null };
        registrar("U5 (o dano soma os dois)", f.dados.length === 2 && f.fim?.dano === f.dados[0] + f.dados[1] + f.vertente, JSON.stringify([f.dados, f.vertente, f.fim]));
        const pvDepois = await pvDela(); await foto("u5-fim-j", j);
        registrar("U5b (sem a tela do narrador, o dano entra na ficha do PN)", pvDepois !== null && pvDepois !== pvAntes, `${pvAntes} → ${pvDepois}`);
        // Sem a mesa do narrador, a magia de movimento não fica presa na tela de quem conjurou.
        await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Arranque").click();
        const chao = await ponto(j, "Corvo", -160, 0); await clicar(j, chao); if ((await faixa(j).count()) === 0) await clicar(j, chao);
        const surgiu = await esperarAte(async () => (await faixa(j).count()) > 0, 20000), saiu = await esperarAte(async () => (await faixa(j).count()) === 0, 25000);
        registrar("U6b (o painel da magia de movimento sai sozinho)", surgiu !== null && saiu !== null, `${surgiu}ms, ${saiu}ms`);
        registrar("U6c (e o servidor a concluiu)", ((await ultimo("magia_passo")).conjuracao as { magia: string; fim: unknown }).magia === "cinetica_arranque" && !!((await ultimo("magia_passo")).conjuracao as { fim: unknown }).fim, "");
      } else {
        const inicio = await estado();
        await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Rajada Elemental").click(); await j.waitForTimeout(250);
        await cartao(j).locator(".opl", { hasText: /Elétrica/ }).click(); await t(j, "surto-urgencia").click(); await t(j, "surto-impacto").click(); await j.waitForTimeout(250); await foto("u6-rajada-j", j);
        registrar("U6 (o dano do cartão ganha +1d10)", /\+1d10/.test(await textoDe(j, "combate-dano")) || /\+1d10/.test(await cartao(j).innerText()), await textoDe(j, "surtos-preco"));
        await rolar(j, t(j, "combate-atacar"));
        await esperarAte(async () => !!(await ultimo("attack_declared")).custo, 45000);
        const a = await ultimo("attack_declared"), custo = a.custo as { pa: number; surtos?: unknown[] }, [s1, pe1] = await estado();
        registrar("U7 (1 PA a menos, 2 de Sobrecarga e o Impacto no ataque)", custo.pa === 1 && custo.surtos?.length === 2 && s1 === 2 && Number(inicio[1]) - Number(pe1) >= 2 && (a.extras as { nome: string; lados: number }[]).some((x) => x.nome === "Impacto" && x.lados === 10), JSON.stringify([custo.pa, a.extras, s1, pe1]));
        await foto("u7-ataque-j", j);
        const seguir = (ms: number) => esperarAte(async () => { for (const p of [n, j]) for (const q of ["troca-ficar", "troca-esquivar", "troca-liberar", "troca-regiao-tronco", "troca-rolar-dano"]) { const b = t(p, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await rolar(p, b).catch(() => {}); } return (await n.locator('[data-testid="combate-troca"][data-fase="fim"], [data-testid="troca-desfazer"]').count()) > 0; }, ms);
        const segue = await seguir(70000);
        registrar("U8 (o golpe segue até o fim)", segue !== null, segue === null ? await textoDe(n, "combate-troca") : `${segue}ms`); await foto("u8-fim-n", n);
        // Parou: o mesmo golpe sem Surto diz se a causa é o Surto ou a defesa.
        if (segue === null) { await folego(); await abrirAlvo(j, "Vigia"); await cartao(j).locator("button", { hasText: /Pistola/i }).first().click().catch(() => {}); await rolar(j, t(j, "combate-atacar")); await n.waitForTimeout(4000); const sem = await seguir(40000); registrar("U8b (sem Surto, o golpe segue até o fim)", sem !== null, sem === null ? await textoDe(n, "combate-troca") : `${sem}ms`); }
        // Uma área em que todos testam: o cartão ao lado dela.
        await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Esporos").click(); await t(j, "combate-preparo").waitFor({ state: "attached" }).catch(() => {});
        const alvo = await meio(j, "Vigia"); await clicar(j, alvo); await t(j, "surto-impacto").click(); await j.waitForTimeout(250); await foto("u9-area-j", j);
        registrar("U9 (na área, os Surtos ficam no cartão)", /1d4 psíquico/.test(await textoDe(j, "surtos-preco")), await textoDe(j, "surtos-preco"));
        if (process.env.TEMPOS) console.log(`   [${new Date().toISOString().slice(14, 23)}] clique em Conjurar`);
        await rolar(j, t(j, "combate-conjurar")); if (process.env.TEMPOS) console.log(`   [${new Date().toISOString().slice(14, 23)}] soltou o dado`);
        const mae = await esperarAte(async () => (await ultimo("spell_cast")).spellSlug === "biotica_esporos", 20000), u = (await ultimo("spell_cast")).conjuracao as { impacto?: number; surtos?: unknown[] } | undefined;
        const filhas = await esperarAte(async () => { const { data } = await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("payload->conjuracao->>tipo", "atingir"); return (data ?? []).length > 0 && data!.every((x) => { const c = x.payload.conjuracao; return c.impacto === 1 && !c.surtos; }); }, 20000);
        registrar("U10 (o Impacto vale para todos na área, cobrado uma vez)", mae !== null && u?.impacto === 1 && u.surtos?.length === 1 && filhas !== null, JSON.stringify([u?.impacto, u?.surtos?.length, filhas]));
      }
    }
    // P e G. O painel de conjurar: cada jeito de mirar vai da faixa ao cartão, e do cartão à mesa. P: no mapa. G: gente, som, porta e sem mira. Rodam sozinhas: NIVEL=2 PARTES=P, NIVEL=2 PARTES=G.
    if (doPainel) {
      const faixaM = t(j, "combate-preparo"), carta = cartao(j), conjurarB = t(j, "combate-conjurar"), aviso = () => textoDe(j, "combate-preparo"), topo = () => textoDe(j, "combate-cartao");
      const conjurada = async () => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "spell_cast").order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload as { spellSlug?: string } | undefined)?.spellSlug ?? "";
      /** Larga o que estiver aberto e escolhe a magia na lista de quem conjura. */
      const escolher = async (nome: string) => {
        for (let v = 0; v < 4 && (await carta.count()) + (await faixaM.count()) > 0; v++) { await j.keyboard.press("Escape"); await j.waitForTimeout(200); }
        await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, nome).click(); await j.waitForTimeout(250);
      };
      const vai = async (slug: string) => {
        // A magia anterior ainda gravava o gasto dela por cima do turno aberto: abre de novo, com o cartão na tela.
        if (!(await conjurarB.isEnabled()) && (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto > 0) { await folego(); await esperarAte(() => conjurarB.isEnabled(), 6000); }
        const antes = `${await t(j, "combate-pa").getAttribute("aria-label").catch(() => "sem PA")}, Conjurar ${await conjurarB.isEnabled() ? "aceso" : "apagado"}`; await rolar(j, conjurarB); const foi = await esperarAte(async () => (await conjurada()) === slug, 25000); if (foi === null) console.log(`   ${slug} não saiu: ${antes}; no banco, ${JSON.stringify((await trilha())!.participantes.find((x) => x.id === id("Corvo")))}`); await esperarAte(async () => (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto > 0, 8000); return foi !== null; };
      const some = async () => { await esperarAte(async () => { const x = t(j, "faixa-fechar").first(); if (await x.isVisible().catch(() => false)) await x.click({ timeout: 1000 }).catch(() => {}); return (await faixa(j).count()) === 0; }, 12000); };
      const reta = async () => (await t(j, "magia-alcance").count()) === 1;
      const vigia = await meio(j, "Vigia"), chao = await ponto(j, "Corvo", 120, -70);

      if (process.env.PARTES === "P") {
      // Área: o tracejado só enquanto mira; X volta com o Nível guardado; outro clique muda o ponto.
      await escolher("Esporos"); await j.mouse.move(vigia.x, vigia.y); await j.waitForTimeout(250); await foto("p1-area-faixa", j);
      const a1 = await aviso(), r1 = await reta(); await clicar(j, vigia); await foto("p1-area-cartao", j);
      registrar("P1 (área: faixa com o tracejado, depois cartão sem ele)", /Esporos: clique no mapa/i.test(a1) && r1 && (await faixaM.count()) === 0 && !(await reta()) && /m · .*alvo/i.test(await topo()) && await conjurarB.isEnabled(), `${a1} | ${await topo()}`);
      await t(j, "surto-impacto").click(); await carta.getByLabel("Voltar a mirar").click(); await j.waitForTimeout(250);
      const voltou = (await faixaM.count()) === 1 && (await carta.count()) === 0; await clicar(j, vigia);
      registrar("P1b (X volta a mirar e guarda o Surto)", voltou && (await t(j, "surto-impacto").getAttribute("aria-pressed")) === "true", "");
      await foto("p1-surto", j);

      await escolher("Modulação"); await j.mouse.move(chao.x, chao.y); await j.waitForTimeout(200); await foto("p2-ponto-faixa", j); await clicar(j, chao); await foto("p2-ponto-cartao", j);
      const antes = (await carta.boundingBox())!; await clicar(j, { x: chao.x - 60, y: chao.y - 40 }); const depois = (await carta.boundingBox())!;
      registrar("P2 (ponto: outro clique muda o lugar e o cartão acompanha)", (await carta.count()) === 1 && Math.abs(antes.x - depois.x) + Math.abs(antes.y - depois.y) > 30, await topo());
      registrar("P2b (ponto: conjura)", await vai("energetica_modulacao"), ""); await some();

      await escolher("Barreira"); await j.mouse.move(chao.x, chao.y); await j.waitForTimeout(200); await foto("p3-parede-faixa", j); await clicar(j, chao); await foto("p3-parede-cartao", j);
      registrar("P3 (parede)", /Nível 2 · Parede/i.test(await topo()) && await conjurarB.isEnabled(), await topo());
      await carta.getByLabel("Voltar a mirar").click(); await j.waitForTimeout(200); await faixaM.getByRole("button", { name: "Domo" }).click(); const semGiro = (await faixaM.getByLabel("Girar para a direita").count()) === 0; await clicar(j, await ponto(j, "Corvo", 110, -160)); await foto("p3-domo-cartao", j);
      registrar("P3b (domo: sem botões de girar)", semGiro && /Nível 2 · Domo/i.test(await topo()), await topo());

      await escolher("Estilhaçar"); await j.mouse.move(chao.x, chao.y); await j.waitForTimeout(250); await foto("p4-cone-faixa", j);
      await faixaM.getByLabel("Girar para a esquerda").click(); await clicar(j, chao); await foto("p4-cone-cartao", j);
      registrar("P4 (cone: gira pela faixa e abre o cartão)", await conjurarB.isEnabled(), await topo());

      await escolher("Crioforma"); await clicar(j, await ponto(j, "Corvo", 60, 40)); await foto("p5-crioforma", j);
      registrar("P5 (Crioforma: a forma fica no cartão)", (await carta.locator('[aria-label="Forma"]').count()) === 1, await topo());

      await escolher("Esporos"); const longe = await ponto(j, "Corvo", -520, 0); await clicar(j, longe); await foto("p12-longe", j);
      registrar("P12 (fora do alcance: avisa e não abre)", /fora do alcance/i.test(await aviso()) && (await carta.count()) === 0, await aviso());
      await t(j, "magia-cancelar").click(); await j.waitForTimeout(200); registrar("P13 (Cancelar larga tudo)", (await faixaM.count()) + (await carta.count()) === 0 && !(await reta()), "");
      } else {
      /** Uma magia de alvo, pela lista dos três pontinhos. */
      const daLista = async (nome: string) => {
        for (let v = 0; v < 4 && (await carta.count()) + (await faixaM.count()) > 0; v++) { await j.keyboard.press("Escape"); await j.waitForTimeout(200); }
        await folego(); await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(250); await j.locator('[role="menu"] button, [role="menu"] [role="menuitem"]').filter({ hasText: new RegExp(nome, "i") }).first().click(); await faixaM.waitFor();
      };
      await daLista("Telecinese"); const s = await meio(j, "Sentinela"); await j.mouse.move(s.x, s.y); await j.waitForTimeout(250); await foto("p6-alvo-faixa", j);
      const r6 = await reta(); await clicar(j, s); await foto("p6-alvo-cartao", j);
      registrar("P6 (alvo: faixa com o Nível, cartão da pessoa)", r6 && /Sentinela/i.test(await topo()) && /Nível 2/i.test(await topo()) && await conjurarB.isEnabled(), await topo());
      await j.keyboard.press("Escape"); await j.waitForTimeout(200); await t(j, "magia-cancelar").click(); await j.waitForTimeout(200);
      await daLista("Rajada Elemental"); const a6 = await aviso(); await foto("p6-rajada-faixa", j); await clicar(j, s); await foto("p6-rajada-cartao", j);
      await carta.locator(".opl", { hasText: /Elétrica/ }).click(); await j.keyboard.press("Escape"); await j.waitForTimeout(200); const v6 = (await faixaM.count()) === 1; await clicar(j, s);
      registrar("P6b (a Rajada começa na faixa e guarda o elemento)", /Rajada Elemental: clique em quem/i.test(a6) && v6 && (await carta.locator(".opl", { hasText: /Elétrica/ }).getAttribute("aria-pressed")) === "true" && (await t(j, "combate-atacar").count()) === 1, a6);

      await escolher("Troca"); await clicar(j, await meio(j, "Corvo")); const a7 = await aviso(); await foto("p7-dois-faixa", j); await clicar(j, vigia); await foto("p7-dois-cartao", j);
      registrar("P7 (duas pessoas: o cartão abre com a segunda)", /Corvo e mais um/i.test(a7) && /Corvo e Vigia/i.test(await topo()) && await conjurarB.isEnabled(), `${a7} | ${await topo()}`);
      await escolher("Enlace"); await clicar(j, await meio(j, "Bento")); await foto("p7-gente-cartao", j);
      registrar("P7b (gente: abre com quem conjura e mais um, e conjura)", /Corvo e Bento/i.test(await topo()) && await vai("sinaptica_enlace"), ""); await some();

      await escolher("Transposição"); const a8 = await aviso(); await clicar(j, chao); const b8 = await aviso(); await j.mouse.move(chao.x + 120, chao.y); await j.waitForTimeout(200); await foto("p8-som-faixa", j); await clicar(j, { x: chao.x + 120, y: chao.y }); await foto("p8-som-cartao", j);
      registrar("P8 (dois cliques: origem e destino)", /onde o som nasce/i.test(a8) && /vai ser ouvido/i.test(b8) && /até a origem.*até o destino/i.test(await topo()) && await vai("energetica_transposicao_sonora"), `${b8} | ${await topo()}`); await some();

      await escolher("Mão Invisível"); const a9 = await aviso(); await clicar(j, chao); await foto("p9-porta-cartao", j);
      registrar("P9 (porta ou objeto)", /porta ou no objeto/i.test(a9) && await vai("cinetica_mao_invisivel"), a9); await some();

      await escolher("Ressonância"); await foto("p10-centro-faixa", j); await faixaM.getByRole("button", { name: "Em você" }).click(); await j.waitForTimeout(250); await foto("p10-em-voce", j);
      const t10 = await topo(); await j.keyboard.press("Escape"); await j.waitForTimeout(200);
      registrar("P10 (Em você abre o cartão, e Esc volta à faixa)", /Em você · 3 m de raio/i.test(t10) && (await faixaM.count()) === 1, t10);

      await escolher("Arsenal"); await foto("p11-arsenal", j);
      registrar("P11 (sem mira: direto no cartão)", (await faixaM.count()) === 0 && (await conjurarB.count()) === 1 && /Em você/i.test(await topo()), await topo());
      await j.keyboard.press("Escape"); await j.waitForTimeout(250); registrar("P11b (sem faixa para voltar, Esc fecha)", (await carta.count()) + (await faixaM.count()) === 0, "");

      }
      registrar("P (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
    }
    // T. Troca: o PN resiste antes de alguém sair do lugar. Roda sozinha: NIVEL=2 PARTES=T.
    if (nivel2 && process.env.PARTES === "T") {
      const ultimo = async (tipo: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", tipo).order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload ?? {}) as Record<string, unknown>;
      const lugares = async () => Object.fromEntries(((await admin.from("vtt_tokens").select("id, q, r").eq("scene_id", sceneId)).data ?? []).map((x) => [x.id, `${x.q},${x.r}`])), antes = await lugares();
      await abrirAlvo(j, "Corvo"); await foto("t0-cartao-j", j); await cartao(j).getByText("Troca", { exact: true }).first().click(); await t(j, "combate-preparo").waitFor({ state: "attached" }).catch(() => {});
      await clicar(j, await meio(j, "Corvo")); await foto("t0-um-j", j); await clicar(j, await meio(j, "Vigia")); await j.waitForTimeout(300); await foto("t1-escolhidos-j", j);
      await rolar(j, t(j, "combate-conjurar"));
      await esperarAte(async () => ((await ultimo("magia_passo")).conjuracao as { tipo?: string } | undefined) !== undefined, 20000);
      const vistos = new Set<string>();
      const abriu = await esperarAte(async () => { vistos.add((await faixa(j).innerText({ timeout: 300 }).catch(() => "")).replace(/\s+/g, " ")); return (await t(n, "magia-teste-vigor").count()) > 0; }, 20000);
      for (let i = 0; i < 12; i++) { vistos.add((await faixa(j).innerText({ timeout: 300 }).catch(() => "")).replace(/\s+/g, " ")); await j.waitForTimeout(200); }
      await foto("t2-espera-j", j); await foto("t2-espera-n", n);
      registrar("T1 (o narrador vê a escolha do teste)", abriu !== null, `${abriu}ms`);
      registrar("T2 (o jogador nunca lê que trocaram antes do teste)", ![...vistos].some((v) => /trocam de lugar/i.test(v)), JSON.stringify([...vistos]));
      await t(n, "magia-teste-vigor").click();
      const acabou = await esperarAte(async () => ((await ultimo("magia_passo")).conjuracao as { fim?: unknown; tipo: string }).fim != null && ((await ultimo("magia_passo")).conjuracao as { tipo: string }).tipo === "atingir", 25000);
      const r = (await ultimo("magia_passo")).conjuracao as { resposta: { passou: boolean; total: number } | null; cd: number }; await j.waitForTimeout(3000);
      const depois = await lugares(), c = id("Corvo"), v = id("Vigia"), trocaram = depois[c] === antes[v] && depois[v] === antes[c], parados = depois[c] === antes[c] && depois[v] === antes[v];
      await foto("t3-fim-j", j);
      registrar("T3 (o PN rola contra a CD, e só troca se falhar)", acabou !== null && !!r.resposta && (r.resposta.passou ? parados : trocaram), JSON.stringify([r.resposta?.total, r.cd, r.resposta?.passou, antes[c], antes[v], depois[c], depois[v]]));
      registrar("T4 (o jogador lê o resultado)", /troca de lugar|resistiu/i.test(await faixa(j).innerText().catch(() => "")), (await faixa(j).innerText().catch(() => "")).replace(/\s+/g, " "));
    }

    // Y (ataque) e Z (magia de área). O botão direito na aba: encerrar, desfazer e cancelar. Rodam sozinhas: NIVEL=2 PARTES=Y ou Z.
    if (nivel2 && ["Y", "Z"].includes(process.env.PARTES ?? "")) {
      const magia = process.env.PARTES === "Z", k = process.env.PARTES!, qual = magia ? "combate-magia" : "combate-troca", aba = t(n, "combate-aba"), saida = t(n, "combate-aba-encerrada"), menu = n.locator(".rv-menu-contextual");
      const pa = async () => (await trilha())?.participantes.find((x) => x.id === id("Corvo"))?.paGasto ?? null;
      const passos = async () => { const { data } = await admin.from("table_logs").select("type, payload").eq("campaign_id", campaignId).in("type", ["magia_passo", "attack_closed", "attack_cancelled"]).order("created_at", { ascending: false }).limit(40); return (data ?? []) as Linha[]; };
      const paAntes = await pa();
      // O PN espera a escolha do narrador: a faixa não anda sozinha no meio do teste.
      const { data: linha } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single();
      const parado = linha!.estado as { participantes: { id: string; defesaPreferida?: string }[] };
      for (const x of parado.participantes) if (x.id !== id("Corvo")) x.defesaPreferida = "escolho";
      await admin.from("vtt_turn_tracks").update({ estado: parado, revision: (linha!.revision as number) + 1 }).eq("scene_id", sceneId);
      for (let i = 0; i < 3 && !(await aba.count()); i++) {
        await folego(); await abrirAlvo(j, magia ? "Corvo" : "Sentinela");
        if (magia) { await nomeNoCartao(j, "Esporos").click(); await t(j, "combate-preparo").waitFor({ state: "attached" }).catch(() => {}); await clicar(j, await meio(j, "Vigia")); await rolar(j, t(j, "combate-conjurar")); }
        else { await cartao(j).locator("button", { hasText: /Pistola/i }).first().click().catch(() => {}); await rolar(j, t(j, "combate-atacar")); }
        await t(n, qual).waitFor({ timeout: 20000 }).catch(async (e) => { await foto(`${k}0-parou-j`, j); await foto(`${k}0-parou-n`, n); throw e; }); await n.waitForTimeout(1500);
        await t(n, "faixa-fechar").click(); await n.waitForTimeout(500);
      }
      registrar(`${k}1 (guardada, vira aba)`, (await aba.count()) === 1, (await aba.innerText()).replace(/\s+/g, " "));
      const gasto = await pa(), clicarDireito = async () => { await aba.click({ button: "right" }); await menu.waitFor(); await n.waitForTimeout(200); };
      await clicarDireito(); await foto(`${k}1-menu`, n);
      registrar(`${k}2 (o botão direito abre as duas opções)`, (await menu.locator("button").count()) === 2 && (await t(n, qual).count()) === 0, (await menu.innerText()).replace(/\s+/g, " "));
      const m = (await menu.boundingBox())!, a = (await aba.boundingBox())!; registrar(`${k}2b (o menu abre em cima da aba, sem cobri-la)`, m.y >= 0 && m.y + m.height <= a.y && Math.abs(m.x - a.x) < 2, JSON.stringify([m, a]));
      await menu.locator("button", { hasText: /Encerrar/ }).click(); await saida.waitFor(); await foto(`${k}2-encerrada`, n);
      const saiu = await esperarAte(async () => (await t(j, qual).count()) === 0, 15000);
      registrar(`${k}3 (encerrada, sai das duas telas e o PA continua gasto)`, saiu !== null && (await aba.count()) === 0 && (await pa()) === gasto && gasto !== paAntes, JSON.stringify([saiu, paAntes, gasto, await pa()]));
      await t(n, "combate-aba-desfazer").click();
      const voltou = await esperarAte(async () => (await aba.count()) === 1 && (await saida.count()) === 0 && (await t(j, qual).count()) === 1, 15000); await foto(`${k}3-desfeita`, n);
      registrar(`${k}4 (o Desfazer devolve a aba e a faixa do jogador)`, voltou !== null, `${voltou}ms`);
      await clicarDireito(); await menu.locator("button", { hasText: /Cancelar/ }).click();
      const cancelou = await esperarAte(async () => (await aba.count()) === 0 && (await pa()) === 0, 20000);
      registrar(`${k}5 (cancelar devolve o PA)`, cancelou !== null, JSON.stringify([cancelou, await pa(), (await passos()).slice(0, 6).map((l) => { const c = l.payload.conjuracao as { tipo?: string; encerrada?: boolean; cancelada?: boolean; desfeita?: boolean } | undefined; return [l.type, l.payload.encerrado, c && [c.tipo, c.encerrada, c.cancelada, c.desfeita]]; })]));
    }

    // X. O X guarda a faixa numa aba, e o Recusar devolve a magia inteira. Roda sozinha: NIVEL=2 PARTES=X.
    if (nivel2 && process.env.PARTES === "X") {
      const mana = async () => ((await admin.from("characters").select("payload").eq("id", id0).single()).data!.payload as { recursos_atuais?: { mana?: number } }).recursos_atuais?.mana ?? null, { data: corvo } = await admin.from("vtt_tokens").select("character_id").eq("id", id("Corvo")).single(), id0 = corvo!.character_id as string;
      const lugares = async () => JSON.stringify(((await admin.from("vtt_tokens").select("id, q, r").eq("scene_id", sceneId).order("id")).data ?? []));
      const fechar = (p: Page) => t(p, "faixa-fechar"), aba = (p: Page) => t(p, "combate-aba"), manaAntes = await mana(), antes = await lugares();
      await abrirAlvo(j, "Corvo"); await cartao(j).getByText("Troca", { exact: true }).first().click(); await t(j, "combate-preparo").waitFor({ state: "attached" }).catch(() => {});
      await clicar(j, await meio(j, "Corvo")); await clicar(j, await meio(j, "Vigia")); await rolar(j, t(j, "combate-conjurar"));
      await t(n, "magia-teste-vigor").waitFor({ timeout: 45000 }); await foto("x1-faixa-n", n);
      registrar("X1 (a Troca tem o X e o Recusar para o narrador)", (await fechar(n).count()) === 1 && (await t(n, "magia-recusar").count()) === 1, "");
      registrar("X1b (esperando, o jogador não tem o X)", (await fechar(j).count()) === 0, "");
      await fechar(n).click(); await n.waitForTimeout(500); await foto("x2-aba-n", n);
      registrar("X2 (fechada, vira uma aba)", (await faixa(n).count()) === 0 && (await aba(n).count()) === 1, (await aba(n).innerText().catch(() => "")).replace(/\s+/g, " "));
      registrar("X2b (o jogador continua esperando)", /narrador escolhe o teste/i.test(await faixa(j).innerText().catch(() => "")), "");
      await aba(n).click(); await n.waitForTimeout(400);
      registrar("X3 (um clique reabre)", (await t(n, "magia-teste-vigor").count()) === 1 && (await aba(n).count()) === 0, "");
      await t(n, "magia-recusar").click();
      const saiu = await esperarAte(async () => (await faixa(n, "teste").count()) === 0 && (await faixa(j, "teste").count()) === 0, 30000);
      registrar("X4 (recusada, a faixa sai das duas telas)", saiu !== null, `${saiu}ms`); await foto("x4-recusada-n", n); await foto("x4-recusada-j", j);
      registrar("X4b (a Mana volta e ninguém sai do lugar)", (await esperarAte(async () => (await mana()) === manaAntes, 20000)) !== null && (await lugares()) === antes, `${manaAntes} → ${await mana()}`);
      // No resultado, o X fecha na hora, para o narrador e para o jogador.
      await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Aguçar").click(); await rolar(j, t(j, "combate-conjurar"));
      const daMagia = async (p: Page) => /aguçar/i.test(await faixa(p).innerText({ timeout: 500 }).catch(() => "")) && (await fechar(p).count()) === 1;
      const saiuO = await esperarAte(async () => (await daMagia(j)) && (await daMagia(n)), 45000); await foto("x8-resultado-j", j);
      registrar("X8 (no resultado, os dois têm o X)", saiuO !== null, `${saiuO}ms`);
      const clicou = Date.now(); await fechar(j).click({ timeout: 4000 }); await fechar(n).click({ timeout: 4000 });
      const fechou = await esperarAte(async () => (await faixa(j).count()) === 0 && (await faixa(n).count()) === 0, 4000);
      registrar("X8b (fecha na hora, sem virar aba)", fechou !== null && (await aba(n).count()) === 0, `${Date.now() - clicou}ms`);
      registrar("X8c (o resultado continua valendo)", !!(await efeito("biotica_agucar_sentidos")), "");
      // Área com dois alvos: fecha e abre como uma coisa só.
      await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Esporos").click(); await t(j, "combate-preparo").waitFor({ state: "attached" }).catch(() => {});
      await clicar(j, await meio(j, "Vigia")); await rolar(j, t(j, "combate-conjurar"));
      await t(n, "magia-teste-vigor").waitFor({ timeout: 45000 }); await n.waitForTimeout(1500); await fechar(n).click(); await n.waitForTimeout(600); await foto("x5-area-n", n);
      registrar("X5 (a área inteira vai para uma aba só)", (await faixa(n).count()) === 0 && (await aba(n).count()) === 1, (await aba(n).innerText().catch(() => "")).replace(/\s+/g, " "));
      // Com a área guardada, um ataque abre a própria faixa.
      await folego(); await abrirAlvo(j, "Sentinela"); await cartao(j).locator("button", { hasText: /Pistola/i }).first().click().catch(() => {}); await rolar(j, t(j, "combate-atacar"));
      const veio = await esperarAte(async () => (await t(n, "combate-troca").count()) > 0, 45000); await n.waitForTimeout(400); await foto("x6-ataque-e-aba-n", n);
      registrar("X6 (o ataque novo abre, e a aba continua)", veio !== null && (await aba(n).count()) === 1, `${veio}ms`);
      await aba(n).click(); await n.waitForTimeout(500); await foto("x7-trocadas-n", n);
      registrar("X7 (reabrir a magia põe o ataque na aba)", (await faixa(n).count()) === 1 && (await aba(n).count()) === 1, (await aba(n).innerText().catch(() => "")).replace(/\s+/g, " "));
      // Recusar uma área: volta tudo, em todos os alvos, e o ataque guardado não é tocado.
      const dela = async () => { const { data } = await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).in("type", ["spell_cast", "magia_passo"]).order("created_at", { ascending: false }).limit(40); const vistos = new Map<string, { tipo: string; passo: number; cancelada?: boolean; desfeita?: boolean }>(); for (const l of data ?? []) { const c = (l.payload as { conjuracao?: { id: string; magia: string; tipo: string; passo: number; cancelada?: boolean; desfeita?: boolean } }).conjuracao; if (c?.magia === "biotica_esporos" && (vistos.get(c.id)?.passo ?? -1) < c.passo) vistos.set(c.id, c); } return [...vistos.values()]; };
      const temNuvem = !!(await efeito("biotica_esporos"));
      await t(n, "magia-recusar").click();
      const voltou = await esperarAte(async () => { const c = await dela(); return c.length === 3 && c.every((x) => x.cancelada || x.desfeita) && !(await efeito("biotica_esporos")); }, 30000); await n.waitForTimeout(400); await foto("x9-area-recusada-n", n);
      registrar("X9 (recusar a área cancela a nuvem e os dois alvos)", temNuvem && voltou !== null, `${voltou}ms ${JSON.stringify((await dela()).map((x) => [x.tipo, !!x.cancelada, !!x.desfeita]))}`);
      registrar("X9c (a faixa diz que a magia foi desfeita)", (await esperarAte(async () => /magia desfeita/i.test(await faixa(n).innerText({ timeout: 500 }).catch(() => "")), 6000)) !== null, "");
      registrar("X9b (nenhuma parte da magia fica pedindo teste)", (await esperarAte(async () => (await t(n, "magia-teste-vigor").count()) === 0 && (await faixa(j, "teste").count()) === 0, 15000)) !== null, "");
    }

    if (nivel2 && !["U", "T", "X", "Y", "Z"].includes(process.env.PARTES ?? "")) await partesDoNivel2();
    async function partesDoNivel2() {
      /* Esperas maiores: dois navegadores por vez. */ n.setDefaultTimeout(20000); j.setDefaultTimeout(20000);
      const quer = (k: string) => !process.env.PARTES || process.env.PARTES.split(",").includes(k), corvo = id("Corvo"), sentinela = id("Sentinela");
      /** Põe um efeito valendo, como se já tivesse sido conjurado. */
      const valendo = async (x: Record<string, unknown>) => {
        const { data } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single();
        const estado = data!.estado as { efeitos?: unknown[] };
        estado.efeitos = [...(estado.efeitos ?? []), { id: randomUUID(), escolha: 0, nivel: 1, vertente: 2, de: corvo, em: corvo, ate: null, texto: "10 minutos", lugar: null, pd: null, pdMax: null, esferas: null, teste: null, arma: null, usadoEm: null, feito: false, alvo: null, quem: null, dispositivos: [], ...x }];
        await admin.from("vtt_turn_tracks").update({ estado, revision: (data!.revision as number) + 1 }).eq("scene_id", sceneId);
        await Promise.all([n.reload(), j.reload()]);
        await Promise.all([j.waitForSelector('[data-testid="combate-barra"]'), n.waitForSelector('[data-testid="combate-ordem"], [data-testid^="combate-placa-"]')]);
        await n.waitForTimeout(1500);
      };
      const ultimo = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload ?? {}) as Record<string, unknown>;
      const ateOFim = () => esperarAte(async () => {
        for (const p of [n, j]) for (const q of ["troca-ficar", "troca-esquivar", "troca-liberar", "troca-regiao-tronco", "troca-rolar-dano"]) { const b = t(p, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await rolar(p, b).catch(() => {}); }
        return (await n.locator('[data-testid="combate-troca"][data-fase="fim"], [data-testid="troca-desfazer"]').count()) > 0;
      }, 30000);

      // Revestimento: tudo o que dá para revestir, com o lugar, e a arma da Mochila.
      if (quer("V")) {
        await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Revestimento").click(); await j.waitForTimeout(250); await foto("v1-objetos", j);
        const linhas = await cartao(j).locator(".obj").allInnerTexts();
        registrar("V1 (armas da mão, do Acesso Rápido e da Mochila, com o lugar)", linhas.length >= 3 && /Na mão/.test(linhas[0]) && linhas.some((x) => /Acesso Rápido/.test(x)) && linhas.some((x) => /Cry Havoc[\s\S]*Mochila/.test(x)) && linhas.filter((x) => /Munição/.test(x)).length === 2, JSON.stringify(linhas));
        await cartao(j).locator(".obj", { hasText: "Lanterna" }).click(); await foto("v1b-lanterna", j);
        const textos = (await cartao(j).locator(".opl").allInnerTexts()).join(" ");
        registrar("V1b (num objeto que não é arma, os efeitos não falam de arma)", /Quem toca/.test(textos) && !/arma/i.test(textos), textos.replace(/\s+/g, " "));
        await cartao(j).locator(".obj", { hasText: /^DL-8 Cry Havoc/ }).click(); await foto("v2-escolhida", j);
        const deTiro = (await cartao(j).locator(".opl").allInnerTexts()).join(" ");
        registrar("V1c (numa arma de tiro, os efeitos não prometem dano no acerto)", /Quem toca/.test(deTiro) && !/acerto/i.test(deTiro), deTiro.replace(/\s+/g, " "));
        await rolar(j, t(j, "combate-conjurar"));
        await foto("v3-pedido", j);
        const pos = await esperarAte(async () => !!(await efeito("energetica_revestimento")));
        const dele = await efeito("energetica_revestimento") as unknown as { arma?: { id: string } } | undefined;
        registrar("V2 (o revestimento fica na arma da Mochila)", pos !== null && dele?.arma?.id === daMochila[0].id, JSON.stringify(dele?.arma));
        await foto("v4-resultado", j);
        // Com a DL-8 e a Pistola revestidas, as facas também: só as facas, que tocam o alvo, levam o bônus.
        // Conjurada duas vezes na mesma arma, ao vivo: a segunda, sem uso, toma o lugar da primeira, já usada.
        const lamina = facas[0]?.id, peliculas = async (id: string = lamina) => ((await trilha())?.efeitos ?? []).filter((e) => e.magia === "energetica_revestimento" && (e as unknown as { arma?: { id: string } }).arma?.id === id) as unknown as { id: string; vertente: number; usadoEm: number | null }[];
        const revestir = async (velha: string | null, nome = "Facas de Arremesso", id: string = lamina) => {
          await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Revestimento").click(); await j.waitForTimeout(250);
          await cartao(j).locator(".obj", { hasText: new RegExp(`^${nome}`) }).click(); await rolar(j, t(j, "combate-conjurar"));
          await esperarAte(async () => { const p = await peliculas(id); return p.length > 0 && p[0].id !== velha; });
          return (await peliculas(id))[0];
        };
        const velha = await revestir(null);
        const { data: linha } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single();
        const usada = linha!.estado as { rodada: number; efeitos: { id: string; usadoEm: number | null }[] };
        usada.efeitos.find((e) => e.id === velha.id)!.usadoEm = usada.rodada;
        usada.efeitos.push({ ...usada.efeitos.find((e) => e.id === velha.id)!, id: randomUUID(), usadoEm: null, arma: { id: armas.inventario![0].id, nome: "Pistola pesada" } } as never);
        await admin.from("vtt_turn_tracks").update({ estado: usada, revision: (linha!.revision as number) + 1 }).eq("scene_id", sceneId);
        await j.waitForTimeout(700); await abrirAlvo(j, "Sentinela");
        const naLista = async () => (await nomeNoCartao(j, "Facas de").innerText()).replace(/\s+/g, " ");
        const gasta = await naLista(); await j.keyboard.press("Escape");
        const nova = await revestir(velha.id), todas = await peliculas(), v = nova.vertente;
        await folego(); await abrirAlvo(j, "Sentinela"); await j.waitForTimeout(250); await foto("v8-lista", j);
        const fresca = await naLista(), tiro = (await nomeNoCartao(j, "Pistola").innerText()).replace(/\s+/g, " ");
        registrar("V9 (a Pistola revestida atira sem o bônus)", /1d8 perfurante/.test(tiro) && !/ígneo/.test(tiro), tiro);
        const magiasNaLista = (await Promise.all(["Febre", "Esferas de Impacto"].map((x) => nomeNoCartao(j, x).innerText()))).join(" ").replace(/\s+/g, " ");
        registrar("V7 (as magias da lista dizem o tipo do dano)", /1d4\+\d+ tóxico/.test(magiasNaLista) && /1d4\+\d+ contundente/.test(magiasNaLista), magiasNaLista);
        const etiquetas = await j.locator(".cr .ch.mg .nmg").allInnerTexts();
        registrar("V8 (cada etiqueta diz a arma)", etiquetas.some((x) => /Revestimento ígneo em Pistola pesada/.test(x)) && etiquetas.some((x) => /Revestimento ígneo em DL-8/.test(x)), JSON.stringify(etiquetas));
        registrar("V6 (refeita, a magia substitui a já usada e o bônus volta à lista sem recarregar)", todas.length === 1 && nova.id !== velha.id && nova.usadoEm === null && !/ígneo/.test(gasta) && new RegExp(`perfurante \\+1d4\\+${v} ígneo`).test(fresca), JSON.stringify({ gasta, fresca, quantas: todas.length }));
        await j.keyboard.press("Escape");
        for (let i = 0; i < 5; i++) {
          await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Facas de").click(); await j.waitForTimeout(250);
          if (!i) { await foto("v5-cartao", j); const c = await t(j, "combate-dano").innerText(); registrar("V3 (o cartão mostra o bônus do Revestimento)", /perfurante/.test(c) && new RegExp(`\\+1d4\\+${v}\\s*ígneo`).test(c), c.replace(/\s+/g, " ")); }
          const antes = (await ultimo("attack_declared")).workflowId;
          await rolar(j, t(j, "combate-atacar"));
          await esperarAte(async () => (await ultimo("attack_declared")).workflowId !== antes, 8000);
          const este = (await ultimo("attack_declared")).workflowId;
          // A faixa do ataque anterior também está no fim: espera a defesa deste.
          for (let k = 0; k < 3 && (await ultimo("attack_defended")).workflowId !== este; k++) { await n.waitForTimeout(700); await ateOFim(); }
          await ateOFim();
          if ((await ultimo("attack_resolved")).dano) break;
          await folego();
        }
        await esperarAte(async () => (await ultimo("attack_damage_applied")).danoBruto != null, 8000);
        const ap = await ultimo("attack_damage_applied"), prot = (await ultimo("attack_damage_snapshot")).protecao as { antes: number; depois: number } | null;
        const igneo = ((ap.dadosExtras as number[] | undefined)?.[0] ?? 0) + v, fisico = Number(ap.danoBruto) - igneo;
        if (process.env.PARTES === "V") registrar("V5 (o colete Físico só reduz o perfurante e perde 1 de MIT)", !!prot && prot.antes > 1 && ap.mitigado === Math.min(fisico, prot.antes) && prot.depois === prot.antes - 1, JSON.stringify({ fisico, igneo, mitigado: ap.mitigado, final: ap.dano, prot, regiao: ap.regiao }));
        await j.waitForTimeout(600); await foto("v6-dano", j); await foto("v7-dano-narrador", n);
        registrar("V4 (com dano, a faixa fecha: a conta por tipo fica no chat)", (await t(n, "combate-troca").count()) === 0, "");
        // A munição carregada, sim: é ela que atinge.
        const bala = `${armas.inventario![0].id}:municao`; await revestir(null, "Munição de Pistola pesada", bala);
        await folego(); await abrirAlvo(j, "Sentinela"); await j.waitForTimeout(250); await foto("v10-municao", j);
        const pistola = cartao(j).locator('.atk:not([data-testid*="secundario"])', { hasText: "Pistola" }).first();
        const daBala = (await pistola.innerText()).replace(/\s+/g, " "), previo = (await ultimo("attack_declared")).workflowId;
        await pistola.click(); await j.waitForTimeout(250); await esperarAte(() => t(j, "combate-atacar").isEnabled(), 8000); await rolar(j, t(j, "combate-atacar"));
        await esperarAte(async () => (await ultimo("attack_declared")).workflowId !== previo, 8000);
        const tiroRevestido = await ultimo("attack_declared");
        registrar("V10 (com a munição revestida, a Pistola leva o bônus na lista e no ataque)", /ígneo/.test(daBala) && tiroRevestido.workflowId !== previo && JSON.stringify(tiroRevestido.extras ?? []).includes("Ígneo"), JSON.stringify({ daBala, extras: tiroRevestido.extras }));
        for (let k = 0; k < 3 && (await ultimo("attack_defended")).workflowId !== tiroRevestido.workflowId; k++) { await n.waitForTimeout(700); await ateOFim(); }
        await ateOFim();
      }

      // Rajada Elemental: elemento, metal, Mana, e a Blindagem antes da armadura.
      if (quer("R")) {
        await valendo({ magia: "material_blindagem", de: sentinela, em: sentinela, pd: 8, pdMax: 8 });
        await abrirAlvo(j, "Sentinela"); await nomeNoCartao(j, "Rajada Elemental").click(); await j.waitForTimeout(250);
        await cartao(j).locator(".opl", { hasText: /Elétrica/ }).click(); await t(j, "combate-metal").click(); await foto("r1-rajada", j);
        const texto = await cartao(j).innerText();
        registrar("R1 (o cartão mostra 1d10+2, Energética e a chave do metal)", /1d10\+2/.test(texto) && /Energética/i.test(texto) && (await t(j, "combate-metal").getAttribute("aria-pressed")) === "true", "");
        await rolar(j, t(j, "combate-atacar"));
        await esperarAte(async () => !!(await ultimo("attack_declared")).rajadaElemental, 12000);
        const p = await ultimo("attack_declared"), { data: f } = await admin.from("characters").select("payload").eq("id", corvoId).single();
        registrar("R2 (gasta 4 de Mana e 2 PA, e leva +1d6 do metal)", (f!.payload as { recursos_atuais: { mana: number } }).recursos_atuais.mana === 56 && p.paGasto === 2 && JSON.stringify(p.extras).includes("Condução"), JSON.stringify([(f!.payload as { recursos_atuais: { mana: number } }).recursos_atuais.mana, p.paGasto, p.extras, p.danoFormula]));
        const fim = await ateOFim(); await foto("r2-fim", n);
        const aplicado = await ultimo("attack_damage_applied"), feito = await ultimo("attack_defended"), pd = (await trilha())?.efeitos?.find((e) => e.magia === "material_blindagem") as { pd?: number } | undefined;
        registrar("R3 (acertou: a Blindagem gasta; errou: fica inteira)", fim !== null && (feito.acertou ? /Blindagem/.test(JSON.stringify(aplicado)) && (pd?.pd ?? 0) < 8 : pd?.pd === 8), JSON.stringify([feito.acertou, aplicado.resumoDefesa, pd?.pd]));
        await j.keyboard.press("Escape");
        await folego(); await valendo({ magia: "material_arsenal", escolha: 1, pd: 10, pdMax: 10 }); await abrirAlvo(j, "Vigia"); await foto("r4-arsenal", j);
        registrar("R4 (a Lança do Arsenal aparece para arremessar)", await nomeNoCartao(j, "Lança").waitFor().then(() => true, () => false), "");
        await nomeNoCartao(j, "Lança").click(); if (await t(j, "combate-modo-arremesso").count()) await t(j, "combate-modo-arremesso").click(); await rolar(j, t(j, "combate-atacar"));
        await esperarAte(async () => (await ultimo("attack_declared")).armaNome === "Lança", 10000);
        registrar("R5 (e o arremesso é um projétil)", (await ultimo("attack_declared")).projetil === true, String((await ultimo("attack_declared")).danoFormula));
      }

      // Reações de quem é atacado: Defletir antes, Escudo depois.
      if (quer("D")) {
        await n.locator(`[data-testid="combate-placa-${sentinela}"]`).click(); await n.waitForTimeout(600);
        await abrirAlvo(n, "Corvo"); await nomeNoCartao(n, "Pistola").click(); await rolar(n, t(n, "combate-atacar"));
        const viu = await esperarAte(async () => await t(j, "magia-defletir").isVisible().catch(() => false), 15000); await foto("d1-defletir", j);
        registrar("D1 (o jogador vê Defletir Projétil na faixa do ataque)", viu !== null, `${viu}ms`);
        if (viu !== null) {
          await rolar(j, t(j, "magia-defletir"));
          await esperarAte(async () => !!(await ultimo("attack_declared")).defletir || /Defletir/.test(String((await ultimo("attack_defended")).defesaNome)), 12000);
          const d = await ultimo("attack_declared"), f = await ultimo("attack_defended"); await j.waitForTimeout(800); await foto("d2-resultado", j);
          registrar("D2 (desvia, ou a tentativa fica registrada e a defesa segue)", !!d.defletir || (/Defletir/.test(String(f.defesaNome)) && f.acertou === false), JSON.stringify(d.defletir ?? f.defesaNome));
        }
        const escudo = async () => {
          for (let i = 0; i < 4; i++) {
            await esperarAte(async () => {
              if (await j.locator('[data-testid^="magia-escudo"]').count()) return true;
              for (const p of [n, j]) for (const q of ["troca-ficar", "troca-nao-defender", "troca-liberar"]) { const b = t(p, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await rolar(p, b).catch(() => {}); }
              return (await j.locator('[data-testid="combate-troca"][data-fase="fim"], [data-testid^="magia-escudo"]').count()) + (await t(n, "troca-desfazer").count()) > 0;
            }, 12000);
            if (await j.locator('[data-testid^="magia-escudo"]').count()) return true;
            await folego(); await abrirAlvo(n, "Corvo"); await nomeNoCartao(n, "Pistola").click(); await rolar(n, t(n, "combate-atacar")); await j.waitForTimeout(2500);
          }
          return false;
        };
        const abriu = await escudo(); await foto("d3-escudo", j);
        registrar("D3 (atingido, o jogador vê o Escudo Instintivo antes do dano)", abriu, "");
        if (abriu) {
          await j.locator('[data-testid^="magia-escudo"]').first().click();
          const foi = await esperarAte(async () => JSON.stringify((await ultimo("attack_defended")).extras ?? []).includes("Escudo Instintivo"), 8000);
          registrar("D4 (o Escudo tira 5 do dano)", foi !== null && (await ateOFim()) !== null, JSON.stringify([(await ultimo("attack_defended")).extras, (await ultimo("attack_resolved")).dano ?? null])); await foto("d4-fim", j);
        }
      }

      // Rebater na Cama Elástica, e Esporos no mapa.
      if (quer("E2")) {
        const { data: v } = await admin.from("vtt_tokens").select("q, r").eq("id", id("Vigia")).single();
        await valendo({ magia: "material_cama_elastica", em: null, lugar: { c: { q: v!.q - 2, r: v!.r + 3 }, forma: "quadrado", tam: 3 } });
        await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Pistola").click(); await t(j, "combate-cama").click(); await foto("e1-cama", j);
        registrar("E1 (rebater na cama tira 1 do teste)", /Cama Elástica –1/.test((await cartao(j).innerText()).replace(/\s+/g, " ")), "");
        await rolar(j, t(j, "combate-atacar")); await esperarAte(async () => !!(await ultimo("attack_declared")).quique, 10000); await j.waitForTimeout(500); await foto("e2-linha", j);
        registrar("E2 (o ataque guarda onde rebateu)", (await ultimo("attack_declared")).quique !== undefined, JSON.stringify((await ultimo("attack_declared")).quique));
        await ateOFim(); await folego();
        await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Esporos").click(); await j.waitForTimeout(400);
        await j.keyboard.press("Escape"); await j.waitForTimeout(250); const v0 = await meio(j, "Vigia"); await j.mouse.move(v0.x, v0.y - 30); await j.waitForTimeout(250);
        registrar("E2b (Esc larga a magia antes mesmo de apontar)", (await t(j, "combate-preparo").count()) === 0, "");
        await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Esporos").click(); await j.mouse.move(v0.x, v0.y - 30, { steps: 3 }); await t(j, "combate-preparo").waitFor();
        const c = await meio(j, "Vigia"); await clicar(j, { x: c.x, y: c.y }); await foto("e3-esporos", j);
        await rolar(j, t(j, "combate-conjurar"));
        const area = await esperarAte(async () => { return !!(await efeito("biotica_esporos")); }, 15000); await j.waitForTimeout(600); await foto("e4-esporos", j);
        registrar("E3 (Esporos ficam no mapa e testam quem está dentro)", area !== null, `${area}ms`);
      }

      // A janela de descrição.
      if (quer("J")) {
        const janela = t(j, "combate-descricao"), lista = () => j.locator('[data-testid^="combate-lista-"], .lsw button').filter({ hasText: /Barreira/ }).first();
        await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(350);
        await lista().hover(); await j.waitForTimeout(150); const cedo = await janela.count(); await janela.waitFor(); await j.waitForTimeout(250); await foto("j1-hover", j);
        registrar("J1 (parar o mouse na linha abre a descrição, sem piscar antes)", cedo === 0 && /Barreira/i.test(await janela.innerText()), "");
        registrar("J2 (com X, atalho e Enviar ao chat)", await janela.getByRole("button", { name: "Fechar" }).isVisible() && await janela.getByRole("group", { name: "Atalho" }).isVisible() && await t(j, "combate-descricao-chat").isVisible(), "");
        await janela.getByRole("button", { name: "Fechar" }).click(); await j.waitForTimeout(250);
        registrar("J3 (o X fecha só a descrição)", (await janela.count()) === 0 && await lista().isVisible(), "");
        await j.mouse.move(20, 400); await j.waitForTimeout(400);
        await lista().click({ button: "right" }); await janela.waitFor(); await j.mouse.move(20, 400); await j.waitForTimeout(700);
        registrar("J4 (com o botão direito ela fica)", (await janela.count()) === 1, "");
        await t(j, "combate-atalho-1").click({ button: "right" }); await j.waitForTimeout(400); await foto("j4-arma", j);
        registrar("J4b (na arma, a classificação)", /Arma de fogo leve/i.test(await janela.innerText()) && /perfurante/.test(await janela.innerText()) && !(await lista().isVisible()), (await janela.innerText()).slice(0, 60));
        await janela.getByRole("button", { name: "Fechar" }).click(); await j.waitForTimeout(250); await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(300);
        await lista().click({ button: "right" }); await j.waitForTimeout(300);
        const vaga = janela.getByRole("group", { name: "Atalho" }).locator("button").nth(0); await vaga.click(); await j.waitForTimeout(1500);
        registrar("J5 (a Barreira vai para o atalho 1)", (await vaga.getAttribute("aria-pressed")) === "true", "");
        await t(j, "combate-descricao-chat").click(); const chat = await esperarAte(async () => /chat/.test(await t(j, "combate-descricao-chat").innerText()) && ((await admin.from("table_logs").select("id").eq("campaign_id", campaignId).ilike("payload->>nome", "%barreira%")).data?.length ?? 0) > 0, 5000);
        registrar("J6 (a descrição chega ao chat)", chat !== null, `${chat}ms`); await foto("j6-chat", j);
        await j.keyboard.press("Escape"); await j.waitForTimeout(250); const depois = await janela.count(); await j.keyboard.press("Escape"); await j.waitForTimeout(250);
        registrar("J7 (Esc fecha a descrição)", depois === 0, "");
        await j.reload(); await j.waitForSelector('[data-testid="combate-atalho-1"]'); await j.waitForTimeout(1200);
        await t(j, "combate-atalho-1").click({ button: "right" }); await janela.waitFor(); await j.waitForTimeout(250); await foto("j8-atalho", j);
        registrar("J8 (recarregou, o atalho 1 continua Barreira, e o botão direito mostra a descrição)", /Barreira/i.test(await janela.innerText()), "");
        await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(400);
        registrar("J9 (os três pontinhos fecham a descrição do atalho e abrem a lista)", (await janela.count()) === 0 && await lista().isVisible(), "");
        await lista().click({ button: "right" }); await janela.waitFor(); await t(j, "combate-magias-e-itens").click(); await j.waitForTimeout(400);
        registrar("J10 (com a lista aberta, os três pontinhos fecham tudo)", (await janela.count()) === 0 && !(await lista().isVisible()), "");
        await abrirAlvo(j, "Vigia"); const opcao = nomeNoCartao(j, "Telecinese"); await opcao.click({ button: "right" }); await janela.waitFor(); await j.waitForTimeout(300); await foto("j11-cartao", j);
        const cx = await cartao(j).boundingBox(), jx = await janela.boundingBox(), tela = j.viewportSize()!;
        registrar("J11 (no cartão do alvo, o botão direito abre a descrição ao lado, inteira na tela)", /Telecinese/i.test(await janela.innerText()) && !!cx && !!jx && (jx.x >= cx.x + cx.width || jx.x + jx.width <= cx.x) && jx.x >= 0 && jx.y >= 0 && jx.x + jx.width <= tela.width && jx.y + jx.height <= tela.height, JSON.stringify({ cx, jx }));
        await j.keyboard.press("Escape"); await j.waitForTimeout(250);
        registrar("J12 (Esc fecha a descrição e o cartão fica)", (await janela.count()) === 0 && await opcao.isVisible(), "");
        await j.keyboard.press("Escape"); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Barreira").click({ button: "right" }); await janela.waitFor(); await j.waitForTimeout(300); await foto("j13-proprio", j);
        registrar("J13 (nas magias do próprio cartão também)", /Barreira/i.test(await janela.innerText()), "");
      }
    }

    // 1. Quem conjura: as magias no próprio cartão.
    if (parte("1")) {
    await abrirMenu(j, "Corvo"); await t(j, "combate-magias").waitFor(); await foto("m1-menu", j);
    const menu = (await cartao(j).boundingBox())!, noMenu = await nomeNoCartao(j, "Barreira").count();
    await t(j, "combate-magias").click(); await j.waitForTimeout(250);
    const lista = (await cartao(j).boundingBox())!, linhas = await cartao(j).locator(".ats .atk").evaluateAll((g) => g.map((x) => [...x.querySelectorAll("b, small, .ct")].map((y) => y.textContent).join(" | ")));
    registrar("1a (o menu tem só a linha Magias, e a lista abre no mesmo lugar, com tipo, alcance e custo em cada linha)", noMenu === 0 && Math.abs(menu.x - lista.x) < 1 && linhas.length > 0 && linhas.every((x) => /^.+ \| .+ \| .*(PA|Livre|Reação)/.test(x)), JSON.stringify({ noMenu, menu, lista, linhas }));
    await cartao(j).getByRole("button", { name: "Voltar" }).click();
    registrar("1b (Voltar mostra o menu de novo)", await t(j, "combate-magias").isVisible() && await cartao(j).getByRole("button", { name: "Andar" }).isVisible(), "");
    const { data: turno } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single(), comUm = turno!.estado as { participantes: { paGasto: number }[] };
    for (const x of comUm.participantes) x.paGasto = 2;
    await admin.from("vtt_turn_tracks").update({ estado: comUm }).eq("scene_id", sceneId);
    await esperarAte(async () => /^1 PA/.test((await t(j, "combate-pa").getAttribute("aria-label")) ?? ""), 8000);
    await abrirAlvo(j, "Corvo"); await foto("m1-um-pa", j);
    const custos = await cartao(j).locator(".ats .atk .ct").evaluateAll((g) => g.map((x) => ({ pa: x.querySelectorAll("i").length, falta: x.classList.contains("fal") })));
    registrar("1c (com 1 PA, só as de 2 PA avisam, e continuam clicáveis)", custos.some((x) => x.falta) && custos.every((x) => x.falta === x.pa > 1) && await nomeNoCartao(j, "Barreira").isEnabled(), JSON.stringify(custos));
    await folego();
    const tela = j.viewportSize()!; await j.setViewportSize({ width: tela.width, height: 520 }); await j.waitForTimeout(600);
    await abrirAlvo(j, "Corvo"); await foto("m1-baixa", j);
    const baixa = (await cartao(j).boundingBox())!, barra = (await t(j, "combate-barra").boundingBox())!, rola = await cartao(j).locator(".ats").evaluate((x) => x.scrollHeight > x.clientHeight + 1);
    await nomeNoCartao(j, "Contravetor").scrollIntoViewIfNeeded(); const ultima = (await nomeNoCartao(j, "Contravetor").boundingBox())!;
    registrar("1d (tela baixa: a lista rola e o cartão não cobre a barra)", rola && baixa.y >= 0 && baixa.y + baixa.height <= barra.y + 1 && ultima.y + ultima.height <= baixa.y + baixa.height + 1, JSON.stringify({ baixa, barra, ultima }));
    await j.setViewportSize(tela); await j.waitForTimeout(600);
    await abrirAlvo(j, "Corvo"); await foto("m1-proprio", j);
    registrar("1 (o próprio cartão lista as magias do mapa e em si)", await nomeNoCartao(j, "Barreira").isVisible() && await nomeNoCartao(j, "Armadilha").isVisible() && await nomeNoCartao(j, "Aguçar").isVisible(), "");
    }

    // 2. Em alguém: escolha, teste do alvo, liberar.
    if (parte("2")) {
    await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Modular").click(); await j.waitForTimeout(200); await foto("m2-escolhas", j);
    await cartao(j).locator(".opl", { hasText: /Reduzir/ }).click();
    await rolar(j, t(j, "combate-conjurar"));
    registrar("2a (o PN testa e a magia vale sem o narrador liberar)", (await espera(n, "fim", 40000)) !== null && (await t(n, "magia-liberar").count()) === 0, await faixa(n).innerText().then((x) => x.replace(/\s+/g, " ").slice(0, 120)));
    await foto("m2-liberar-n", n); await foto("m2-liberar-j", j);
    registrar("2c (gastou 2 PA)", (await trilha())?.participantes.find((x) => x.id === id("Corvo"))?.paGasto === 2, JSON.stringify((await trilha())?.participantes.find((x) => x.id === id("Corvo"))));
    registrar("2b (o resultado chega nas duas telas)", (await espera(j, "fim")) !== null && (await espera(n, "fim")) !== null, await faixa(j).locator(".dnn").innerText().catch(() => ""));
    await foto("m2-fim", j);
    }

    // 3. Barreira: girar pela faixa e pela roda, um clique, conjurar.
    if (parte("3")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Barreira").click(); await t(j, "combate-preparo").waitFor();
    const centro = await ponto(j, "Corvo", 110, -60), antesDaRoda = await meio(j, "Corvo");
    await t(j, "combate-preparo").getByLabel("Girar para a direita").click();
    await j.mouse.move(centro.x, centro.y); await j.mouse.wheel(0, 100); await j.waitForTimeout(250); await j.mouse.wheel(0, 100); await j.waitForTimeout(250); await foto("m3-girando", j);
    await clicar(j, centro);
    registrar("3a (um clique só: o cartão abre com o Conjurar aceso)", await t(j, "combate-conjurar").isEnabled() && (await t(j, "combate-preparo").count()) === 0, await textoDe(j, "combate-cartao")); await foto("m3-cartao-j", j);
    registrar("3a2 (a roda gira a parede e não mexe no mapa)", JSON.stringify(await meio(j, "Corvo")) === JSON.stringify(antesDaRoda), "");
    await rolar(j, t(j, "combate-conjurar"));
    const barreira = await esperarAte(async () => (await efeito("material_barreira"))?.lugar?.forma === "parede", 12000);
    await j.waitForTimeout(900); await foto("m3-barreira", j); await foto("m3-barreira-n", n);
    const muro = (await efeito("material_barreira"))?.lugar as { a: { q: number; r: number }; b: { q: number; r: number } } | undefined, [ma, mb] = muro ? [emMetros(muro.a), emMetros(muro.b)] : [];
    const graus = ma && mb ? Math.round((Math.atan2(mb.y - ma.y, mb.x - ma.x) * 180) / Math.PI) : null;
    registrar("3b1 (três toques de 15 graus: a parede fica a 45)", graus === 45, `${graus} graus`);
    registrar("3b (a Barreira fica no mapa das duas telas)", barreira !== null && (await t(j, "magia-marcador-mgp").count()) === 1 && (await t(n, "magia-marcador-mgp").count()) === 1, `${barreira}ms`);
    await t(j, "magia-marcador-mgp").click(); await cartao(j).waitFor(); await foto("m3-cartao", j);
    registrar("3c (o marcador mostra a Durabilidade)", /Durabilidade/i.test(await cartao(j).innerText()), "");
    await nomeNoCartao(j, "Encerrar").click();
    registrar("3d (encerrar tira a Barreira)", (await esperarAte(async () => !(await efeito("material_barreira")), 6000)) !== null, "");
    }

    // 4. Esferas: a primeira sai junto; as outras ficam para depois.
    if (parte("4")) {
    await folego(); await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Esferas").click(); await foto("m4-esferas", j);
    await cartao(j).locator('[aria-label="Esferas"] .u', { hasText: /^4/ }).click();
    await rolar(j, t(j, "combate-conjurar"));
    const disparou = await esperarAte(async () => (await j.locator('[data-testid="combate-troca"]').count()) > 0, 12000);
    await j.waitForTimeout(3500); await foto("m4-troca", j);
    registrar("4a (conjurar dispara 1 e guarda 3)", disparou !== null && (await efeito("cinetica_esferas_de_impacto"))?.esferas === 3, `${disparou}ms ${(await efeito("cinetica_esferas_de_impacto"))?.esferas}`);
    const livre = async () => {
      // Fecha a troca até o fim, para a próxima começar limpa.
      await esperarAte(async () => {
        for (const p of [n, j]) for (const q of ["troca-ficar", "troca-liberar", "troca-regiao-tronco", "troca-rolar-dano"]) { const b = t(p, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await rolar(p, b).catch(() => {}); }
        return (await j.locator('[data-testid="combate-troca"]').count()) === 0 || (await j.locator('[data-testid="combate-troca"][data-fase="fim"]').count()) > 0;
      }, 25000);
      await j.waitForTimeout(400);
    };
    await livre(); await folego();
    await abrirAlvo(j, "Vigia"); await cartao(j).locator(".atk", { hasText: /Esferas/ }).first().click(); await foto("m4-suspensas", j);
    registrar("4b (suspensas viram uma opção com quantas disparar)", /Disparar/i.test(await cartao(j).innerText()) && /Restam 3/i.test(await cartao(j).innerText()), "");
    await j.keyboard.press("Escape"); await j.waitForTimeout(300);
    }

    // 5. Armadilha: marcador só some quando pisam.
    if (parte("5")) {
    await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Armadilha").click(); await t(j, "combate-preparo").waitFor();
    await clicar(j, await ponto(j, "Corvo", 45, 25)); await foto("m5-armadilha", j);
    await rolar(j, t(j, "combate-conjurar"));
    registrar("5a (a Armadilha fica armada)", (await esperarAte(async () => !!(await efeito("material_armadilha")), 10000)) !== null, "");
    await n.waitForTimeout(800); await t(n, "magia-marcador-mgp").click(); await cartao(n).waitFor(); await foto("m5-cartao-n", n);
    registrar("5b (o narrador pode dizer quem pisou)", /ativou/.test(await cartao(n).innerText()), (await cartao(n).innerText()).replace(/\s+/g, " ").slice(0, 160));
    await nomeNoCartao(n, "Encerrar").click(); await n.waitForTimeout(500);
    }

    // 6. Arranque: em linha, pelo mapa.
    if (parte("6")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Arranque").click();
    const antes = await casa("Corvo"), chega = await ponto(j, "Corvo", -20, 130);
    await j.mouse.move(chega.x, chega.y); await j.waitForTimeout(300); await foto("m6-arranque", j); await j.mouse.click(chega.x, chega.y);
    registrar("6 (o Arranque leva e fica valendo)", (await esperarAte(async () => (await casa("Corvo")) !== antes && !!(await efeito("cinetica_arranque")), 10000)) !== null, `${antes} → ${await casa("Corvo")}`);
    await j.waitForTimeout(1200); await foto("m6-fim", j);
    }

    // 7. Em si, com a ficha do lado.
    if (parte("7")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Aguçar").click(); await foto("m7-em-si", j);
    await rolar(j, t(j, "combate-conjurar"));
    registrar("7 (o efeito aparece no cartão de recursos)", (await esperarAte(async () => !!(await efeito("biotica_agucar_sentidos")) && (await t(j, "combate-recursos").locator(".ch.mg").count()) > 0, 15000)) !== null, `${await t(j, "combate-recursos").locator(".ch.mg").count()} efeitos`);
    await foto("m7-recursos", j);
    }

    // 8. Telecinese do PN no personagem: Resistir para no narrador; Sobressalto e Contravetor aparecem para o jogador.
    if (parte("8")) {
    await folego(); await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click(); await n.waitForTimeout(900);
    await abrirAlvo(n, "Corvo"); await nomeNoCartao(n, "Telecinese").click(); await foto("m8-telecinese", n);
    await rolar(n, t(n, "combate-conjurar"));
    registrar("8a (o narrador escolhe Vigor ou Mobilidade)", (await espera(n, "teste")) !== null, "");
    await n.waitForTimeout(500); await foto("m8-teste-n", n); await foto("m8-reacao-j", j);
    registrar("8b (o Sobressalto aparece para o jogador)", (await esperarAte(async () => (await t(j, "magia-sobressalto").count()) > 0, 5000)) !== null, "");
    await t(n, "magia-teste-vigor").click();
    await espera(j, "resposta"); await j.waitForTimeout(300); await foto("m8-resposta-j", j);
    await faixa(j).getByRole("button", { name: "Não resistir" }).click();
    await espera(n, "destino", 8000); await n.waitForTimeout(400);
    const parado = await casa("Corvo"), leva = await ponto(n, "Corvo", 130, 0);
    await n.mouse.move(leva.x, leva.y); await n.waitForTimeout(250); await foto("m8-destino-n", n); await n.mouse.click(leva.x, leva.y);
    registrar("8c (o empurrão espera, e o Contravetor aparece no recuo)", (await esperarAte(async () => (await t(j, "magia-contravetor").count()) > 0, 7500)) !== null && (await casa("Corvo")) === parado, "");
    await foto("m8-contravetor-j", j);
    registrar("8d (ninguém segurou: o token vai para onde foi levado)", (await esperarAte(async () => (await casa("Corvo")) !== parado, 20000)) !== null && (await espera(j, "fim")) !== null, `${parado} → ${await casa("Corvo")}`);
    await j.waitForTimeout(700); await foto("m8-fim-j", j);
    }

    // A. Febre: Resistir para no narrador, e quem conjurou rola o dano.
    if (parte("A")) {
    await folego(); await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Febre").click();
    if ((await t(j, "combate-conjurar").count()) === 0) console.log("(Febre fora do alcance)");
    await rolar(j, t(j, "combate-conjurar"));
    await espera(n, "teste"); await t(n, "magia-teste-mobilidade").click();
    const veio = await esperarAte(async () => (await faixa(n, "fim").count()) + (await faixa(n, "dano").count()) > 0, 15000);
    const pegou = (await esperarAte(async () => (await t(j, "magia-dano").count()) > 0, 5000)) !== null;
    if (pegou) { await foto("mA-dano", j); await rolar(j, t(j, "magia-dano")); }
    registrar("A (Febre: testa, rola o dano e termina)", veio !== null && (await espera(j, "fim", 12000)) !== null, `${pegou ? "falhou no teste" : "resistiu"}: ${(await faixa(j).locator(".dnn").innerText()).replace(/\s+/g, " ")}`);
    await foto("mA-fim", j);
    }

    // B. Alguém pisa na Armadilha: o narrador diz quem, e o PN testa.
    if (parte("B")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Armadilha").click(); await t(j, "combate-preparo").waitFor();
    await clicar(j, await ponto(j, "Corvo", 45, -25)); await rolar(j, t(j, "combate-conjurar"));
    await esperarAte(async () => !!(await efeito("material_armadilha")), 10000); await n.waitForTimeout(800);
    await t(n, "magia-marcador-mgp").click(); await nomeNoCartao(n, " ativou").click();
    const abriu = await espera(n, "resposta"); await foto("mB-n", n);
    if ((await t(n, "magia-responder").count()) > 0) await t(n, "magia-responder").click();
    await n.waitForTimeout(300); await foto("mB-responder-n", n);
    await faixa(n).getByRole("button", { name: "Não defender" }).click();
    registrar("B (pisou: não defendeu e fica Agarrado)", abriu !== null && (await espera(j, "fim")) !== null && /Agarrado/.test(await faixa(j).innerText()), (await faixa(j).innerText()).replace(/\s+/g, " ").slice(0, 120));
    const feita = await efeito("material_armadilha");
    if (feita) { await n.waitForTimeout(600); await foto("mB-garra-n", n); await t(n, "magia-marcador-mgp").click(); await n.waitForTimeout(200); await cartao(n).locator("button", { hasText: /Tirar do mapa|Encerrar/ }).click(); }
    }

    // C. Sonda: varredura ao redor, sem mirar.
    if (parte("C")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Sonda").click(); await t(j, "combate-conjurar").waitFor(); await foto("mC-sonda", j);
    await rolar(j, t(j, "combate-conjurar"));
    registrar("C (a Sonda conta os dispositivos)", (await esperarAte(async () => /2 dispositivos/.test(await faixa(j).innerText({ timeout: 1000 }).catch(() => "")), 25000)) !== null, (await faixa(j).innerText()).replace(/\s+/g, " ").slice(0, 120));
    }

    // D. Falso Positivo na câmera que a Sonda achou, a partir do cartão dela.
    if (parte("D")) {
    await folego(); await j.waitForTimeout(500); await foto("mD-achados", j);
    await t(j, "magia-marcador-dvc").nth(1).click(); await cartao(j).waitFor(); await foto("mD-camera", j);
    await nomeNoCartao(j, "Falso Positivo").click(); await t(j, "combate-conjurar").waitFor();
    await cartao(j).locator(".gde .u", { hasText: "Protegido" }).click(); await foto("mD-preparo", j);
    await rolar(j, t(j, "combate-conjurar"));
    const veio = await espera(n, "liberar"); await n.waitForTimeout(2500); await foto("mD-liberar-n", n);
    await n.getByRole("button", { name: "Passou", exact: true }).click();
    registrar("D (o narrador diz se o sinal falso passou)", veio !== null && (await espera(j, "fim")) !== null, (await faixa(j).innerText()).replace(/\s+/g, " ").slice(0, 140));
    }

    // E. Sobressalto contra um ataque.
    if (parte("E")) {
    // Desarmada: só alcança quem está ao lado.
    // No pé da tela, para a faixa ter de sair da frente.
    await admin.from("vtt_tokens").update({ q: 7, r: 13 }).eq("id", id("Corvo"));
    await admin.from("vtt_tokens").update({ q: 8, r: 13 }).eq("id", id("Sentinela"));
    await Promise.all([n, j].map(async (p) => { await p.reload(); await t(p, "combate-mesa").waitFor({ state: "attached", timeout: 20000 }); }));
    await n.waitForTimeout(1500);
    await folego(); await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click(); await n.waitForTimeout(900);
    await abrirAlvo(n, "Corvo"); await cartao(n).locator(".atk", { hasText: /Desarmado/i }).first().click();
    await rolar(n, t(n, "combate-atacar"));
    const oferece = await esperarAte(async () => {
      if (await t(n, "troca-ficar").isVisible().catch(() => false)) await t(n, "troca-ficar").click().catch(() => {});
      return (await t(j, "magia-sobressalto").count()) > 0;
    }, 20000);
    await j.waitForTimeout(300); await foto("mE-oferta-j", j);
    registrar("E1 (o Sobressalto aparece na faixa do ataque)", oferece !== null, "");
    const antes = await casa("Corvo");
    await rolar(j, t(j, "magia-sobressalto"));
    const passou = (await esperarAte(async () => /Clique para onde sair/i.test(await t(j, "magia-reacoes").innerText().catch(() => "")), 9000)) !== null;
    if (passou) {
      const q = await ponto(j, "Corvo", -100, 0); await j.mouse.move(q.x, q.y); await j.waitForTimeout(250); await foto("mE-sair-j", j); await j.mouse.click(q.x, q.y);
      registrar("E2 (saiu: o token muda de lugar e o ataque não pega)", (await esperarAte(async () => (await casa("Corvo")) !== antes, 10000)) !== null, `${antes} → ${await casa("Corvo")}`);
    } else registrar("E2 (não bastou: a defesa continua)", (await j.locator('[data-testid="combate-troca"][data-fase="defesa"]').count()) > 0, "");
    await j.waitForTimeout(900); await foto("mE-fim-j", j);
    }

    // F. Pelo chat, a magia só publica o cartão: o catálogo não traz dado para rolar.
    if (parte("F")) {
    const cartoes = async () => (await admin.from("table_logs").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("type", "spell_cast")).count ?? 0;
    const c0 = await cartoes();
    await expandirPainelDaSessao(j); await t(j, "painel-aba-chat").click(); await t(j, "painel-chat-input").fill("/m Febre"); await j.waitForTimeout(2500); await foto("mF-chat", j); await t(j, "painel-chat-enviar").click();
    await j.waitForTimeout(1500); await foto("mF-depois", j);
    registrar("F (a magia pelo chat publica o cartão)", (await esperarAte(async () => (await cartoes()) > c0, 12000)) !== null, `${c0} → ${await cartoes()}`);
    await recolherPainelDaSessao(j); await j.waitForTimeout(500);
    }

    // G. O mouse em cima do token acende o aro da prancheta.
    if (parte("G")) {
    for (const nome of ["Vigia", "Bento", "Sentinela"]) {
      const c = await meio(j, nome), aro = j.locator(`[data-token-id="${id(nome)}"] .rv-token-aro-hover`), brilho = () => aro.evaluate((e) => getComputedStyle(e).opacity);
      await j.mouse.move(c.x, c.y - 150); await j.waitForTimeout(400); const antes = await brilho();
      await j.mouse.move(c.x - 10, c.y); await j.waitForTimeout(400);
      registrar(`G (o aro e o arco da frente acendem no ${nome})`, antes === "0" && (await brilho()) === "0.55" && (await j.locator(`[data-token-id="${id(nome)}"] .rv-token-halo-frontal`).count()) === 1, `${antes} → ${await brilho()}`);
      if (fotos) await j.screenshot({ path: `${fotos}/mG-${nome}.png`, clip: { x: c.x - 60, y: c.y - 60, width: 120, height: 120 } });
    }
    }

    registrar("9 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
  } catch (e) {
    if (fotos) { await N?.page.screenshot({ path: `${fotos}/erro-n.png` }).catch(() => {}); await J?.page.screenshot({ path: `${fotos}/erro-j.png` }).catch(() => {}); }
    console.error(errosDePagina.slice(0, 5).join("\n"));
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
  console.error("\ncheck-vtt-magias FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
