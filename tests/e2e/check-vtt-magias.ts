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
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

import { tramaNova } from "../../src/features/vtt/dominio/trama";
import { lerEstado, verTrama } from "../../src/features/vtt/dominio/tramaSessao";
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
  if (nivel2) magias.push(...["energetica_rajada_elemental", "biotica_esporos", "cinetica_defletir_projetil", "material_escudo_instintivo", "material_arsenal"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" })));
  const armas = nivel2 ? { inventario: [{ id: randomUUID(), itemSlug: "armas_pistola_pesada", itemNome: "Pistola pesada", categoria: "arma", quantidade: 1, estado: "empunhado", municaoAtual: 8 }] } : {};
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const NIVEIS = { cinetica: 2, cognitiva: 1, material: 1, biotica: 1, sinaptica: 1, ...(process.env.NIVEL === "2" ? { energetica: 2, biotica: 2, material: 2 } : {}) };
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { precisao: 3, reflexos: 3 }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias, ...armas });
  const pnId = await ficha("Sentinela", narrador.id, { token_moldura: { moldura: "duplo", cor: "neutra", brilho: false }, atributos: { corpo: 1 }, pericias: { reflexos: 1 }, niveis_vertente: NIVEIS, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: magias.filter((m) => /telecinese/.test(m.spellSlug)), ...armas });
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
    const abrirAlvo = async (p: Page, nome: string) => { if (p === j) { await p.keyboard.press("Escape"); await p.waitForTimeout(250); } const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao(p).waitFor(); await p.waitForTimeout(200); };
    /** Um ponto do mapa, contado do token. */
    const ponto = async (p: Page, nome: string, dx: number, dy: number) => { const c = await meio(p, nome); return { x: c.x + dx, y: c.y + dy }; };
    const clicar = async (p: Page, q: { x: number; y: number }) => { await p.mouse.move(q.x, q.y); await p.waitForTimeout(120); await p.mouse.click(q.x, q.y); await p.waitForTimeout(200); };
    /** Ninguém fica sem PA no meio do teste: abre o turno de novo. */
    const folego = async () => {
      const { data } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single();
      const estado = data!.estado as { participantes: { paGasto: number; reacoesGastas?: number }[] };
      for (const x of estado.participantes) { x.paGasto = 0; x.reacoesGastas = 0; }
      await admin.from("vtt_turn_tracks").update({ estado }).eq("scene_id", sceneId);
      await n.waitForTimeout(700);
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

    if (nivel2) await partesDoNivel2();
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
        return (await n.locator('[data-testid="combate-troca"][data-fase="fim"]').count()) > 0;
      }, 30000);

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
        registrar("R4 (a Lança do Arsenal aparece para arremessar)", await nomeNoCartao(j, "Lança, arremesso").waitFor().then(() => true, () => false), "");
        await nomeNoCartao(j, "Lança, arremesso").click(); await rolar(j, t(j, "combate-atacar"));
        await esperarAte(async () => (await ultimo("attack_declared")).armaNome === "Lança", 10000);
        registrar("R5 (e o arremesso é um projétil)", (await ultimo("attack_declared")).projetil === true, String((await ultimo("attack_declared")).danoFormula));
      }

      // Reações de quem é atacado: Defletir antes, Escudo depois.
      if (quer("D")) {
        await n.locator(`[data-testid="combate-placa-${sentinela}"]`).click(); await n.waitForTimeout(600);
        await abrirAlvo(n, "Corvo"); await nomeNoCartao(n, "Pistola").click(); await rolar(n, t(n, "combate-atacar")); await rolar(n, t(n, "troca-ficar"));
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
              return (await j.locator('[data-testid="combate-troca"][data-fase="fim"], [data-testid^="magia-escudo"]').count()) > 0;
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
        await rolar(j, t(j, "magia-conjurar"));
        const area = await esperarAte(async () => { const b = t(n, "magia-liberar").first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); return !!(await efeito("biotica_esporos")); }, 15000); await j.waitForTimeout(600); await foto("e4-esporos", j);
        registrar("E3 (Esporos ficam no mapa e testam quem está dentro)", area !== null, `${area}ms`);
      }

      // A janela de descrição.
      if (quer("J")) {
        const janela = t(j, "combate-descricao"), lista = () => j.locator('[data-testid^="combate-lista-"], .lsw .lg, .lsw button').filter({ hasText: /Barreira/ }).first();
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
      }
    }

    // 1. Quem conjura: as magias no próprio cartão.
    if (parte("1")) {
    await abrirAlvo(j, "Corvo"); await foto("m1-proprio", j);
    registrar("1 (o próprio cartão lista as magias do mapa e em si)", await nomeNoCartao(j, "Barreira").isVisible() && await nomeNoCartao(j, "Armadilha").isVisible() && await nomeNoCartao(j, "Aguçar").isVisible(), "");
    }

    // 2. Em alguém: escolha, teste do alvo, liberar.
    if (parte("2")) {
    await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Modular").click(); await j.waitForTimeout(200); await foto("m2-escolhas", j);
    await cartao(j).locator(".opl", { hasText: /Reduzir/ }).click();
    await rolar(j, t(j, "combate-conjurar"));
    registrar("2a (o PN testa e a magia para no narrador)", (await espera(n, "liberar", 20000)) !== null, await faixa(n).innerText().then((x) => x.replace(/\s+/g, " ").slice(0, 120)));
    await foto("m2-liberar-n", n); await foto("m2-liberar-j", j);
    await t(n, "magia-liberar").click();
    registrar("2c (gastou 2 PA)", (await trilha())?.participantes.find((x) => x.id === id("Corvo"))?.paGasto === 2, JSON.stringify((await trilha())?.participantes.find((x) => x.id === id("Corvo"))));
    registrar("2b (o resultado chega nas duas telas)", (await espera(j, "fim")) !== null && (await espera(n, "fim")) !== null, await faixa(j).locator(".dnn").innerText().catch(() => ""));
    await foto("m2-fim", j);
    }

    // 3. Barreira: clicar, girar, fixar, conjurar.
    if (parte("3")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Barreira").click(); await t(j, "combate-preparo").waitFor();
    const centro = await ponto(j, "Corvo", 110, -60);
    await clicar(j, centro); await j.mouse.move(centro.x + 40, centro.y - 90); await j.waitForTimeout(250); await foto("m3-girando", j);
    await clicar(j, { x: centro.x + 40, y: centro.y - 90 });
    registrar("3a (parede fixada, o Conjurar acende)", await t(j, "magia-conjurar").isEnabled(), "");
    await rolar(j, t(j, "magia-conjurar"));
    if ((await espera(n, "liberar", 6000)) !== null) await t(n, "magia-liberar").click();
    const barreira = await esperarAte(async () => (await efeito("material_barreira"))?.lugar?.forma === "parede", 12000);
    await j.waitForTimeout(900); await foto("m3-barreira", j); await foto("m3-barreira-n", n);
    registrar("3b (a Barreira fica no mapa das duas telas)", barreira !== null && (await t(j, "magia-marcador-mgp").count()) === 1 && (await t(n, "magia-marcador-mgp").count()) === 1, `${barreira}ms`);
    await t(j, "magia-marcador-mgp").click(); await cartao(j).waitFor(); await foto("m3-cartao", j);
    registrar("3c (o marcador mostra a Durabilidade)", /Durabilidade/i.test(await cartao(j).innerText()), "");
    await nomeNoCartao(j, "Encerrar").click();
    registrar("3d (encerrar tira a Barreira)", (await esperarAte(async () => !(await efeito("material_barreira")), 6000)) !== null, "");
    }

    // 4. Esferas: a primeira sai junto; as outras ficam para depois.
    if (parte("4")) {
    await folego(); await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Esferas").click(); await foto("m4-esferas", j);
    await cartao(j).locator(".seg .u", { hasText: /^4$/ }).click();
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
    await rolar(j, t(j, "magia-conjurar"));
    if ((await espera(n, "liberar", 6000)) !== null) await t(n, "magia-liberar").click();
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
    if ((await espera(n, "liberar", 5000)) !== null) await t(n, "magia-liberar").click();
    registrar("7 (o efeito aparece no cartão de recursos)", (await esperarAte(async () => (await t(j, "combate-recursos").locator(".ch.mg").count()) > 1, 10000)) !== null, `${await t(j, "combate-recursos").locator(".ch.mg").count()} efeitos`);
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
    registrar("8c (o Contravetor aparece no recuo)", (await esperarAte(async () => (await t(j, "magia-contravetor").count()) > 0, 8000)) !== null, "");
    await foto("m8-contravetor-j", j);
    if ((await faixa(n, "liberar").count()) > 0) await t(n, "magia-liberar").click();
    await espera(n, "destino", 8000); await n.waitForTimeout(400);
    const parado = await casa("Corvo"), leva = await ponto(n, "Corvo", 130, 0);
    await n.mouse.move(leva.x, leva.y); await n.waitForTimeout(250); await foto("m8-destino-n", n); await n.mouse.click(leva.x, leva.y);
    registrar("8d (o token vai para onde foi levado)", (await esperarAte(async () => (await casa("Corvo")) !== parado, 10000)) !== null && (await espera(j, "fim")) !== null, `${parado} → ${await casa("Corvo")}`);
    await j.waitForTimeout(700); await foto("m8-fim-j", j);
    }

    // A. Febre: Resistir para no narrador, e quem conjurou rola o dano.
    if (parte("A")) {
    await folego(); await abrirAlvo(j, "Vigia"); await nomeNoCartao(j, "Febre").click();
    if ((await t(j, "combate-conjurar").count()) === 0) console.log("(Febre fora do alcance)");
    await rolar(j, t(j, "combate-conjurar"));
    await espera(n, "teste"); await t(n, "magia-teste-mobilidade").click();
    const veio = await esperarAte(async () => (await faixa(n, "liberar").count()) + (await faixa(n, "fim").count()) + (await faixa(n, "dano").count()) > 0, 15000);
    if ((await faixa(n, "liberar").count()) > 0) { await n.waitForTimeout(300); await t(n, "magia-liberar").click(); }
    const pegou = (await esperarAte(async () => (await t(j, "magia-dano").count()) > 0, 5000)) !== null;
    if (pegou) { await foto("mA-dano", j); await rolar(j, t(j, "magia-dano")); }
    registrar("A (Febre: testa, rola o dano e termina)", veio !== null && (await espera(j, "fim", 12000)) !== null, `${pegou ? "falhou no teste" : "resistiu"}: ${(await faixa(j).locator(".dnn").innerText()).replace(/\s+/g, " ")}`);
    await foto("mA-fim", j);
    }

    // B. Alguém pisa na Armadilha: o narrador diz quem, e o PN testa.
    if (parte("B")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Armadilha").click(); await t(j, "combate-preparo").waitFor();
    await clicar(j, await ponto(j, "Corvo", 45, 25)); await rolar(j, t(j, "magia-conjurar"));
    if ((await espera(n, "liberar", 6000)) !== null) await t(n, "magia-liberar").click();
    await esperarAte(async () => !!(await efeito("material_armadilha")), 10000); await n.waitForTimeout(800);
    await t(n, "magia-marcador-mgp").click(); await nomeNoCartao(n, " ativou").click();
    const abriu = await espera(n, "resposta"); await foto("mB-n", n);
    if ((await t(n, "magia-responder").count()) > 0) await t(n, "magia-responder").click();
    await n.waitForTimeout(300); await foto("mB-responder-n", n);
    await faixa(n).getByRole("button", { name: "Não defender" }).click();
    if ((await espera(n, "liberar", 3000)) !== null) await t(n, "magia-liberar").click();
    registrar("B (pisou: não defendeu e fica Agarrado)", abriu !== null && (await espera(j, "fim")) !== null && /Agarrado/.test(await faixa(j).innerText()), (await faixa(j).innerText()).replace(/\s+/g, " ").slice(0, 120));
    const feita = await efeito("material_armadilha");
    if (feita) { await n.waitForTimeout(600); await foto("mB-garra-n", n); await t(n, "magia-marcador-mgp").click(); await n.waitForTimeout(200); await cartao(n).locator("button", { hasText: /Tirar do mapa|Encerrar/ }).click(); }
    }

    // C. Sonda: varredura ao redor, sem mirar.
    if (parte("C")) {
    await folego(); await abrirAlvo(j, "Corvo"); await nomeNoCartao(j, "Sonda").click(); await t(j, "combate-preparo").waitFor(); await foto("mC-sonda", j);
    await rolar(j, t(j, "magia-conjurar"));
    if ((await espera(n, "liberar", 6000)) !== null) { await foto("mC-liberar-n", n); await t(n, "magia-liberar").click(); }
    registrar("C (a Sonda conta os dispositivos)", (await espera(j, "fim")) !== null && /2 dispositivos/.test(await faixa(j).innerText()), (await faixa(j).innerText()).replace(/\s+/g, " ").slice(0, 120));
    }

    // D. Falso Positivo na câmera que a Sonda achou, a partir do cartão dela.
    if (parte("D")) {
    await folego(); await j.waitForTimeout(500); await foto("mD-achados", j);
    await t(j, "magia-marcador-dvc").nth(1).click(); await cartao(j).waitFor(); await foto("mD-camera", j);
    await nomeNoCartao(j, "Falso Positivo").click(); await t(j, "combate-preparo").waitFor();
    await j.locator('[data-testid="combate-preparo"] .seg .u', { hasText: "Protegido" }).click(); await foto("mD-preparo", j);
    await rolar(j, t(j, "magia-conjurar"));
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
    await t(j, "painel-aba-chat").click(); await t(j, "painel-chat-input").fill("/m Febre"); await j.waitForTimeout(2500); await foto("mF-chat", j); await t(j, "painel-chat-enviar").click();
    await j.waitForTimeout(1500); await foto("mF-depois", j);
    registrar("F (a magia pelo chat publica o cartão)", (await esperarAte(async () => (await cartoes()) > c0, 12000)) !== null, `${c0} → ${await cartoes()}`);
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
