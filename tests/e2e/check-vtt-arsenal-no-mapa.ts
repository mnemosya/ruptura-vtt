/**
 * O Arsenal que age no mapa, com narrador e jogador ao mesmo tempo: granada,
 * mina escondida, carga remota, cone, flecha de arpão e faca arremessada. Cada
 * parte monta a própria mesa.
 *
 * Uso: SO=granada npx tsx tests/e2e/check-vtt-arsenal-no-mapa.ts   (SO=granada, mina, carga, cone, arpao ou faca; FOTOS=<pasta> guarda telas; ARPAO=desfazer desfaz o disparo)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local", quiet: true });
const env = (nome: string) => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345", PREFIXO = "zz_e2e_no_mapa", FOTOS = process.env.FOTOS, SO = process.env.SO ?? "granada";

let falhou = 0;
const registrar = (oque: string, ok: boolean, detalhe: unknown = "") => { if (!ok) falhou++; console[ok ? "log" : "error"](`${ok ? "ok" : "FALHA"} - ${oque}: ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe)}`); };
const esperarAte = async (cond: () => Promise<boolean>, teto = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < teto) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

const usuarios: string[] = [], campaignId = randomUUID();
async function limpar() {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha ${campaignId} não foi apagada: ${error.message}`);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}

async function main() {
  const conta = async (papel: string) => {
    const email = `${PREFIXO}-${papel}-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
    if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
    usuarios.push(data.user.id);
    return { id: data.user.id, email };
  };
  const [narrador, jogador] = await Promise.all([conta("narrador"), conta("jogador")]);
  await certo(admin.from("campaigns").insert({ id: campaignId, name: PREFIXO, owner_id: narrador.id }));
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const sceneId = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" }));
  const item = (itemSlug: string, itemNome: string, estado: string, mais: Record<string, unknown> = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria: itemSlug.startsWith("armas_") ? "arma" : "explosivo", quantidade: 1, estado, adquiridoEm: "2026-12-01T00:00:00Z", ...mais });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) }));
    return id;
  };
  const arpao = item("armas_arco_composto", "Arco Composto", "empunhado", { municaoAtual: 1, municaoCarregadaSlug: "armas_arpao" }), ofuscador = item("armas_ofuscador", "Ofuscador", "empunhado", { municaoAtual: 8 });
  const corvoId = await ficha("Corvo", jogador.id, {
    atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, finesse: 3, luta: 3 }, recursos_atuais: { pv: 60 },
    inventario: [SO === "arpao" ? arpao : SO === "faca" ? item("armas_facas_de_arremesso", "Facas de Arremesso", "empunhado") : ofuscador, item("explosivos_granada_explosiva", "Granada Explosiva", "acesso_rapido", { quantidade: 2 }), item("explosivos_granada_de_fumaca", "Granada de Fumaça", "acesso_rapido"), item("explosivos_carga_explosiva_remota", "Carga Explosiva Remota", "acesso_rapido", { quantidade: 2 })],
  });
  await certo(admin.from("character_controllers").insert({ character_id: corvoId, campaign_id: campaignId, user_id: jogador.id }));
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, atributos: { corpo: 1 }, pericias: { reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [item("explosivos_mina_de_proximidade", "Mina de Proximidade", "acesso_rapido")] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const ONDE: Record<string, [number, number]> = { Corvo: [4, 9], Sentinela: [SO === "cone" ? 7 : 10, 9], Vigia: [SO === "cone" ? 6 : 11, SO === "cone" ? 10 : 9], Capanga: [17, 5] };
  const tokens = await certo(admin.from("vtt_tokens").insert(Object.entries(ONDE).map(([nome, [q, r]]) => ({ ...comum, q, r, nome, sigla: nome.slice(0, 2).toUpperCase(), lado: nome === "Corvo" ? "pj" : "pn", character_id: nome === "Corvo" ? corvoId : nome === "Sentinela" ? sentinelaId : null }))).select("id, nome")) as { id: string; nome: string }[];
  const id = (nome: string) => tokens.find((x) => x.nome === nome)!.id;

  const logs = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at")).data ?? []).map((l) => l.payload as Record<string, unknown>);
  type Conj = { id: string; magia: string; tipo: string; origem?: string | null; para: { nome: string } | null; lugar: { c: { q: number; r: number } } | null; fim: unknown; desfeita: boolean; escondida?: boolean; resposta: { passou: boolean } | null; jogada?: { total: number; desvio?: number } | null };
  /** O último estado de cada teste, na ordem em que nasceram. */
  const testes = async () => { const { data } = await admin.from("table_logs").select("payload, visibility").eq("campaign_id", campaignId).not("payload->conjuracao", "is", null).order("created_at"); const m = new Map<string, Conj & { visibility: string }>(); for (const l of data ?? []) { const c = (l.payload as { conjuracao: Conj }).conjuracao; m.set(c.id, { ...c, visibility: l.visibility as string }); } return [...m.values()]; };
  type Trilha = { rodada: number; efeitos?: { id: string; magia: string; em: string | null; lugar: unknown }[]; participantes: { id: string; paGasto: number; estado: { soltos?: { id: string; nome: string }[] } }[] };
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as Trilha | undefined;
  const efeitos = async (magia?: string) => ((await trilha())?.efeitos ?? []).filter((e) => !magia || e.magia === magia);
  const pv = async (nome: string) => { const c = nome === "Corvo" ? corvoId : sentinelaId; return ((await certo(admin.from("characters").select("payload").eq("id", c).single()))!.payload as { recursos_atuais: { pv: number } }).recursos_atuais.pv; };
  const quantos = async (slug: string) => ((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { inventario: { itemSlug: string; quantidade: number }[] }).inventario.filter((i) => i.itemSlug === slug).reduce((a, i) => a + i.quantidade, 0);
  const casa = async (nome: string) => { const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id(nome)).single(); return { q: data!.q as number, r: data!.r as number }; };
  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), erros: string[] = [], rede: string[] = [];
  let paginas: Page[] = [];
  try {
    const abrir = async (quem: string, email: string) => {
      const { data, error } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password: SENHA });
      if (error || !data.session) throw new Error(`Falha ao logar ${quem}: ${error?.message}`);
      const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
      await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
      const p = await contexto.newPage();
      // Tudo o que a rede entrega ao jogador: o lugar da mina não pode estar aqui.
      if (quem === "jogador") {
        p.on("websocket", (w) => w.on("framereceived", (f) => { rede.push(String(f.payload)); }));
        p.on("response", (r) => { if (/text|json|component/.test(r.headers()["content-type"] ?? "") && !/\.(js|css)/.test(r.url())) void r.text().then((x) => { rede.push(x); }).catch(() => {}); });
      }
      p.on("response", (r) => { if (r.request().headers()["next-action"]) void r.text().then((x) => { const m = /"ok":false[^}]*/.exec(x); if (m) console.log(`   ${quem}: ${m[0].slice(0, 200)}`); }).catch(() => {}); });
      p.on("pageerror", (e) => erros.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) erros.push(`${quem}: ${m.text().slice(0, 300)}`); });
      p.setDefaultTimeout(10000);
      await p.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
      await p.waitForSelector(".rv-ferramentas", { timeout: 60000 });
      await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
      return p;
    };
    const [n, j] = paginas = await Promise.all([abrir("narrador", narrador.email), abrir("jogador", jogador.email)]);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`), foto = async (nome: string, p: Page) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nome}.png` }); } };
    const cartao = t(j, "combate-cartao"), faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const texto = async (p = cartao) => (await p.innerText()).replace(/\s+/g, " ");

    const comecar = async () => {
      await n.keyboard.press("l"); await t(n, "combate-comecar").click();
      await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 });
      await n.waitForTimeout(600);
    };
    /** A vez vai para alguém, com os PA inteiros e a rodada seguinte. */
    const vez = async (nome: string) => { await n.locator(`[data-testid="combate-placa-${id(nome)}"]`).click(); await n.waitForTimeout(1200); };
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    /** O ponto da tela numa casa do mapa. */
    const naCasa = async (p: Page, q: number, r: number) => { const a = await meio(p, "Capanga"), b = await meio(p, "Corvo"), A = ONDE.Capanga, B = await casa("Corvo"), passo = Math.abs(a.x - b.x) / Math.abs(A[0] + A[1] / 2 - B.q - B.r / 2); return { x: a.x + passo * (q + r / 2 - A[0] - A[1] / 2), y: a.y + passo * Math.sqrt(3) / 2 * (r - A[1]) }; };
    const clicar = async (p: Page, q: { x: number; y: number }) => { await p.mouse.move(q.x, q.y); await p.waitForTimeout(150); await p.mouse.click(q.x, q.y); await p.waitForTimeout(350); };
    const andar = async (nome: string, q: number, r: number) => { const a = await meio(n, nome), b = await naCasa(n, q, r); await n.mouse.move(a.x, a.y); await n.mouse.down(); for (let i = 1; i <= 12; i++) { await n.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); await n.waitForTimeout(25); } await n.mouse.up(); await n.waitForTimeout(1500); };
    /** A rodada termina e começa outra. */
    const virar = async () => { const era = (await trilha())!.rodada; for (let v = 0; v < 4 && (await trilha())!.rodada === era; v++) { const antes = JSON.stringify(await trilha()); await t(n, "combate-avancar").click(); await esperarAte(async () => JSON.stringify(await trilha()) !== antes, 15000); await n.waitForTimeout(1200); } };
    const escolher = async (p: Page, nome: RegExp) => { if (p === j) await p.keyboard.press("Escape"); await p.waitForTimeout(200); await t(p, "combate-magias-e-itens").click(); await p.waitForTimeout(250); await p.locator('.lsw [role="menuitem"]', { hasText: nome }).first().click(); await t(p, "combate-preparo").or(t(p, "combate-cartao")).first().waitFor(); };
    const abrir2 = async (p: Page, nome: string) => { await p.keyboard.press("Escape"); await p.waitForTimeout(250); const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await t(p, "combate-cartao").waitFor(); await p.waitForTimeout(250); };
    const rolar = async (p: Page, qual: string) => {
      const alvo = t(p, qual).first(); await alvo.waitFor({ timeout: 45000 }); await esperarAte(() => alvo.isEnabled()); await p.waitForTimeout(250);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
    };
    const mais = async (p: Page, quanto: number) => { for (let i = 0; i < quanto; i++) await t(p, "combate-cartao").getByRole("button", { name: /Aumentar/ }).first().click(); };
    const magia = (p: Page, fase?: string) => p.locator(`[data-testid="combate-magia"]${fase ? `[data-fase="${fase}"]` : ""}`);
    /** O que o narrador vê: a faixa, aberta de novo se virou aba. */
    const desfazer = async () => {
      if (!(await t(n, "magia-desfazer").count())) await n.locator(".abas .aba").first().click({ timeout: 3000 }).catch(() => {});
      await t(n, "magia-desfazer").first().click();
    };
    const dizer = async (p: Page, qual: string) => (await t(p, qual).allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 260);

    const PARTES: Record<string, () => Promise<void>> = {
      async granada() {
        await vez("Corvo");
        const antes = await pv("Sentinela"), tinha = await quantos("explosivos_granada_explosiva");
        await escolher(j, /Granada Explosiva/i); const alvo = await naCasa(j, 10, 9); await j.mouse.move(alvo.x, alvo.y); await foto("g1-mira-j", j);
        registrar("G1 (faixa de mirar)", /Granada Explosiva: clique/i.test(await dizer(j, "combate-preparo")), await dizer(j, "combate-preparo"));
        await clicar(j, alvo); await cartao.waitFor(); await foto("g2-cartao-j", j);
        registrar("G2 (o cartão diz quantos pega)", /2 alvos/i.test(await texto()), await texto());
        await mais(j, 9); await rolar(j, "combate-conjurar");
        await esperarAte(async () => (await magia(j, "dano").count()) > 0, 45000); await foto("g3-dano-j", j); await foto("g3-dano-n", n);
        await rolar(j, "magia-dano");
        const fim = await esperarAte(async () => { const l = (await testes()).filter((c) => c.para); return l.length >= 2 && l.every((c) => c.fim); }, 40000), l = await testes(), depois = await pv("Sentinela");
        registrar("G3 (um resultado por criatura, dano na ficha e uma granada a menos)", fim && l.filter((c) => c.para).length === 2 && depois < antes && (await quantos("explosivos_granada_explosiva")) === tinha - 1, { l: l.map((c) => [c.para?.nome, c.resposta?.passou, !!c.fim]), antes, depois });
        for (const ms of [500, 700, 900]) { await j.waitForTimeout(ms); await foto(`g4-${ms}-j`, j); }
        await foto("g4-fim-n", n); await desfazer();
        const voltou = await esperarAte(async () => (await pv("Sentinela")) === antes && (await quantos("explosivos_granada_explosiva")) === tinha, 20000);
        registrar("G4 (Desfazer devolve a vida, a granada e os PA)", voltou && (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto === 0, { pv: await pv("Sentinela"), granadas: await quantos("explosivos_granada_explosiva"), pa: (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto });
        const areas = async () => (await certo(admin.from("vtt_areas").select("id").eq("scene_id", sceneId)) ?? []).length, a0 = await areas().catch(() => -1);
        await vez("Sentinela"); await vez("Corvo");
        await escolher(j, /Granada de Fumaça/i); await clicar(j, alvo); await cartao.waitFor(); await mais(j, 9); await rolar(j, "combate-conjurar");
        const fumou = await esperarAte(async () => (await efeitos("explosivos_granada_de_fumaca")).length > 0, 15000); await j.waitForTimeout(2500); await foto("g5-fumaca-j", j); await foto("g5-fumaca-n", n);
        registrar("G5 (a fumaça fica)", fumou, { areas: [a0, await areas().catch(() => -1)], efeito: await efeitos("explosivos_granada_de_fumaca") });
        await desfazer();
        registrar("G6 (e o Desfazer a tira)", await esperarAte(async () => (await efeitos("explosivos_granada_de_fumaca")).length === 0, 15000)); await j.waitForTimeout(1500); await foto("g6-sem-fumaca-j", j);
      },
      async mina() {
        await vez("Sentinela");
        await escolher(n, /Mina de Proximidade/i); await clicar(n, await naCasa(n, 9, 9)); await t(n, "combate-cartao").waitFor(); await foto("m1-cartao-n", n);
        const escolha = await dizer(n, "combate-cartao");
        registrar("M1 (o cartão deixa escolher à vista ou escondida)", /À vista/i.test(escolha) && /Escondida/i.test(escolha), escolha);
        await rolar(n, "combate-conjurar");
        await esperarAte(async () => (await t(n, "magia-marcador-mgp").count()) === 1, 15000); await j.waitForTimeout(2500);
        const mina = (await testes()).find((c) => c.magia === "explosivos_mina_de_proximidade"), vazou = () => rede.filter((x) => mina && (x.includes(mina.id) || /mina_de_proximidade/.test(x) && /"lugar":\{/.test(x) && x.includes("conjuracao")));
        await foto("m2-escondida-n", n); await foto("m2-escondida-j", j);
        registrar("M2 (o narrador vê; o jogador não vê nem recebe pela rede)", !!mina && mina.visibility === "gm" && (await t(n, "magia-marcador-mgp").count()) === 1 && (await t(j, "magia-marcador-mgp").count()) === 0 && vazou().length === 0 && (await efeitos()).length === 0, { visivel: mina?.visibility, recebidas: rede.length, vazou: vazou().map((x) => x.slice(0, 160)) });
        // Dura: a rodada vira e ela continua. Recarregar também.
        await virar(); await vez("Corvo");
        await j.reload({ waitUntil: "load" }); await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 40000 }); await j.waitForTimeout(2500); await recolherPainelDaSessao(j);
        registrar("M3 (passa a rodada, a tela recarrega, e segue escondida)", (await t(n, "magia-marcador-mgp").count()) === 1 && (await t(j, "magia-marcador-mgp").count()) === 0 && vazou().length === 0, { rodada: (await trilha())!.rodada, vazou: vazou().length });
        const antes = await pv("Corvo");
        await andar("Corvo", 8, 9);
        const explodiu = await esperarAte(async () => (await testes()).some((c) => c.magia === "explosao_mina"), 15000); await j.waitForTimeout(700); await foto("m4-explode-j", j); await foto("m4-explode-n", n);
        registrar("M4 (quem chega perto dispara a mina)", explodiu, (await testes()).map((c) => [c.magia, c.para?.nome, !!c.fim]));
        // Primeiro o jogador esquiva (os PN rolam sozinhos); depois o narrador rola o dano, uma vez para todos.
        await rolar(j, "magia-rolar-teste");
        await esperarAte(async () => (await testes()).filter((c) => c.magia === "explosao_mina" && c.para).every((c) => c.resposta), 40000);
        if (!(await t(n, "magia-dano").count())) await n.locator(".abas .aba").first().click({ timeout: 3000 }).catch(() => {});
        await rolar(n, "magia-dano");
        await esperarAte(async () => (await testes()).filter((c) => c.magia === "explosao_mina" && c.para).every((c) => c.fim) && (await pv("Corvo")) < antes && (await t(n, "magia-marcador-mgp").count()) === 0, 30000);
        const l = (await testes()).filter((c) => c.magia === "explosao_mina"); await foto("m5-fim-n", n); await foto("m5-fim-j", j);
        registrar("M5 (dano na ficha e a mina some do mapa)", (await pv("Corvo")) < antes && (await t(n, "magia-marcador-mgp").count()) === 0, { antes, depois: await pv("Corvo"), l: l.map((c) => [c.para?.nome, c.resposta?.passou, !!c.fim]) });
        await desfazer();
        registrar("M6 (Desfazer devolve a vida e a mina, ainda escondida)", await esperarAte(async () => (await pv("Corvo")) === antes && (await t(n, "magia-marcador-mgp").count()) === 1, 20000) && (await t(j, "magia-marcador-mgp").count()) === 0, { pv: await pv("Corvo"), n: await t(n, "magia-marcador-mgp").count(), j: await t(j, "magia-marcador-mgp").count() }); await foto("m6-voltou-n", n);
        await t(n, "magia-marcador-mgp").click(); await t(n, "combate-cartao").or(n.locator(".ctz")).first().waitFor(); await foto("m7-cartao-n", n);
        await n.getByRole("button", { name: /Mostrar a todos/i }).click();
        registrar("M7 (Mostrar a todos: o jogador passa a ver)", await esperarAte(async () => (await t(j, "magia-marcador-mgp").count()) === 1, 15000)); await foto("m7-a-vista-j", j);
        await t(n, "magia-marcador-mgp").click(); await n.getByRole("button", { name: /Tirar do mapa/i }).click();
        registrar("M8 (o narrador tira do mapa)", await esperarAte(async () => (await t(n, "magia-marcador-mgp").count()) + (await t(j, "magia-marcador-mgp").count()) === 0, 15000));
      },
      async carga() {
        await vez("Corvo");
        await escolher(j, /Carga Explosiva Remota/i); await clicar(j, await naCasa(j, 5, 9)); await cartao.waitFor(); await rolar(j, "combate-conjurar");
        registrar("K1 (a carga do jogador fica à vista dos dois)", await esperarAte(async () => (await t(j, "magia-marcador-mgp").count()) === 1 && (await t(n, "magia-marcador-mgp").count()) === 1, 15000)); await foto("k1-carga-j", j);
        await andar("Sentinela", 6, 9); await virar(); await vez("Corvo"); const antes = await pv("Sentinela");
        await abrir2(j, "Corvo"); await foto("k2-cartao-j", j); await cartao.locator("button", { hasText: /Detonar a carga/i }).click();
        await esperarAte(async () => { if (await t(j, "magia-rolar-teste").first().isEnabled({ timeout: 200 }).catch(() => false)) await rolar(j, "magia-rolar-teste").catch(() => {}); const todos = (await testes()).filter((c) => c.magia === "explosao_carga" && c.para); if (todos.length && todos.every((c) => c.resposta) && await t(j, "magia-dano").first().isEnabled({ timeout: 200 }).catch(() => false)) await rolar(j, "magia-dano").catch(() => {}); const l = (await testes()).filter((c) => c.magia === "explosao_carga" && c.para); return l.length > 1 && l.every((c) => c.fim); }, 45000); await foto("k3-fim-j", j);
        registrar("K2 (Detonar pega quem está em volta e tira a carga)", (await pv("Sentinela")) < antes && (await efeitos()).length === 0, { antes, depois: await pv("Sentinela"), l: (await testes()).map((c) => [c.magia, c.para?.nome, !!c.fim]) });
        await desfazer();
        registrar("K3 (Desfazer devolve a vida e a carga)", await esperarAte(async () => (await pv("Sentinela")) === antes && (await efeitos()).length === 1, 20000), { pv: await pv("Sentinela"), efeitos: (await efeitos()).length });
        // A segunda, escondida: quem instalou vê e mostra a todos.
        await virar(); await vez("Corvo");
        await escolher(j, /Carga Explosiva Remota/i); await clicar(j, await naCasa(j, 4, 10)); await cartao.waitFor(); await cartao.getByText("Escondida", { exact: true }).click(); await rolar(j, "combate-conjurar");
        registrar("K4 (a escondida do jogador aparece para ele e para o narrador, fora da trilha)", await esperarAte(async () => (await t(j, "magia-marcador-mgp").count()) === 2 && (await t(n, "magia-marcador-mgp").count()) === 2, 15000) && (await efeitos()).length === 1, (await efeitos()).length); await foto("k4-escondida-j", j);
        await t(j, "magia-marcador-mgp").last().click(); await j.getByRole("button", { name: /Mostrar a todos/i }).click();
        registrar("K5 (o jogador mostra a carga dele a todos)", await esperarAte(async () => (await efeitos()).length === 2, 15000), (await efeitos()).length);
      },
      async cone() {
        await vez("Corvo");
        await escolher(j, /Clarão Difuso/i); const rumo = await naCasa(j, 7, 9); await j.mouse.move(rumo.x, rumo.y); await foto("c1-mira-j", j);
        registrar("C1 (faixa de mirar o cone)", /Clarão Difuso/i.test(await dizer(j, "combate-preparo")), await dizer(j, "combate-preparo"));
        await clicar(j, rumo); await cartao.waitFor(); await foto("c2-cartao-j", j); registrar("C2 (o cartão conta quem está no cone)", /alvo/i.test(await texto()), await texto());
        await mais(j, 9); await rolar(j, "combate-conjurar");
        const fim = await esperarAte(async () => { const l = (await testes()).filter((c) => c.para); return l.length > 0 && l.every((c) => c.fim); }, 40000), l = (await testes()).filter((c) => c.para);
        for (const ms of [300, 500, 800]) { await j.waitForTimeout(ms); await foto(`c3-${ms}-j`, j); }
        const cond = async () => (((await certo(admin.from("characters").select("payload").eq("id", sentinelaId).single()))!.payload as { condicoes_ativas?: { ativa: boolean }[] }).condicoes_ativas ?? []).filter((c) => c.ativa && /ofuscad/i.test(JSON.stringify(c))).length;
        registrar("C3 (um resultado por criatura; quem falha fica Ofuscado)", fim && l.length >= 1 && (await cond()) > 0, { l: l.map((c) => [c.para?.nome, c.resposta?.passou]), cond: await cond() });
        const gastas = ((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { inventario: { itemSlug: string; municaoAtual?: number }[] }).inventario.find((x) => x.itemSlug === "armas_ofuscador")!.municaoAtual;
        await foto("c3-n", n); await desfazer();
        const balas = async () => ((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { inventario: { itemSlug: string; municaoAtual?: number }[] }).inventario.find((x) => x.itemSlug === "armas_ofuscador")!.municaoAtual;
        const gasto = async () => (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto;
        registrar("C4 (Desfazer tira o Ofuscado e devolve a munição e os PA)", await esperarAte(async () => (await cond()) === 0 && (await gasto()) === 0 && (await balas()) === 8, 20000), { cond: await cond(), pa: await gasto(), balas: await balas(), antes: gastas });
      },
      async arpao() { await disparo("arpao"); },
      async faca() { await disparo("faca"); },
    };
    /** Um disparo comum, que deixa algo no mapa. */
    const disparo = async (qual: "arpao" | "faca") => {
      await vez("Corvo"); await abrir2(j, "Sentinela"); await cartao.locator(".atk", { hasText: qual === "faca" ? /Facas/i : /Arco/i }).click(); await foto(`${qual}-1-cartao-j`, j);
      await t(j, "combate-ajustar").click(); for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
      const antes = await pv("Sentinela"); await rolar(j, "combate-atacar");
      if (!(await esperarAte(async () => (await faixa(j, "regiao").count()) > 0, 60000))) throw new Error("o ataque não chegou à Região");
      await t(j, "troca-regiao-pernas").click(); await rolar(j, "troca-rolar-dano");
      await esperarAte(async () => (await logs("attack_damage_applied")).length > 0, 30000);
      const desfez = t(n, "troca-desfazer").or(n.getByRole("button", { name: /^Desfazer/ })).first();
      if (qual === "faca") {
        registrar("F1 (a faca fica no chão da mesa, nas duas telas)", await esperarAte(async () => (await n.locator(".chao").count()) === 1 && (await j.locator(".chao").count()) === 1, 20000), (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.estado.soltos); await j.waitForTimeout(500); await foto("faca-2-chao-j", j);
        await j.locator(".chao").click(); registrar("F2 (pegar de volta custa 1 PA)", await esperarAte(async () => (await j.locator(".chao").count()) === 0 && (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto === 3, 10000), (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!.paGasto);
        // Outra vez, agora para desfazer.
        await vez("Sentinela"); await vez("Corvo"); await abrir2(j, "Sentinela"); await cartao.locator(".atk", { hasText: /Facas/i }).click(); await t(j, "combate-ajustar").click(); for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
        const vida = await pv("Sentinela"); await rolar(j, "combate-atacar"); await esperarAte(async () => (await faixa(j, "regiao").count()) > 0, 60000); await t(j, "troca-regiao-pernas").click(); await rolar(j, "troca-rolar-dano");
        await esperarAte(async () => (await n.locator(".chao").count()) === 1, 40000); await desfez.click();
        registrar("F3 (Desfazer o golpe tira a faca do chão e devolve a vida)", await esperarAte(async () => (await n.locator(".chao").count()) + (await j.locator(".chao").count()) === 0 && (await pv("Sentinela")) === vida, 20000), { vida, agora: await pv("Sentinela") });
        return;
      }
      registrar("A1 (o filamento prende o alvo)", await esperarAte(async () => (await efeitos("flecha_arpao")).length === 1, 15000), await efeitos());
      for (const ms of [600, 900, 1500]) { await j.waitForTimeout(ms); await foto(`arpao-2-${ms}-j`, j); } await foto("arpao-2-n", n);
      if (process.env.ARPAO === "desfazer") {
        await desfez.click(); registrar("A2 (Desfazer o golpe leva o filamento e devolve a vida)", await esperarAte(async () => (await efeitos()).length === 0 && (await pv("Sentinela")) === antes, 20000), { efeitos: await efeitos(), pv: await pv("Sentinela"), antes }); await foto("arpao-3-desfeito-n", n);
        return;
      }
      await virar(); await vez("Corvo");
      registrar("A3 (a rodada vira e ele continua)", (await efeitos("flecha_arpao")).length === 1, (await trilha())!.rodada);
      const era = await casa("Sentinela"); await abrir2(j, "Corvo"); await foto("arpao-4-cartao-j", j); const linhas = await texto();
      registrar("A4 (o cartão de quem atirou traz Puxar, Ancorar-se e Soltar)", /Puxar/i.test(linhas) && /Ancorar/i.test(linhas) && /Soltar/i.test(linhas), linhas);
      // O alvo pode resistir: até três tentativas, uma por PA.
      const puxadas = async () => (await testes()).filter((c) => c.magia === "arpao_puxar");
      for (let v = 1; v <= 3; v++) {
        if (v > 1) await abrir2(j, "Corvo");
        await cartao.locator("button", { hasText: /Puxar/i }).first().click();
        await esperarAte(async () => { const b = n.locator('[data-testid^="magia-teste-"]').first(); if (await b.isEnabled({ timeout: 200 }).catch(() => false)) await b.click().catch(() => {}); const l = await puxadas(); return l.length === v && !!l[v - 1].fim; }, 40000);
        await j.waitForTimeout(1500); await foto(`arpao-5-puxar-${v}-j`, j);
        const l = await puxadas(); if (!l.length || !l.at(-1)!.resposta?.passou) break;
        await j.waitForTimeout(3000);
      }
      const foi = await casa("Sentinela"); registrar("A5 (Puxar traz o alvo 2 m)", era.q - foi.q === 2 && foi.r === era.r, { era, foi, testes: (await puxadas()).map((c) => c.resposta?.passou) });
      await desfazer(); registrar("A6 (Desfazer o Puxar devolve o lugar)", await esperarAte(async () => { const c = await casa("Sentinela"); return c.q === era.q && c.r === era.r; }, 20000), await casa("Sentinela"));
      const eu = await casa("Corvo"); await abrir2(j, "Corvo"); await cartao.locator("button", { hasText: /Ancorar/i }).first().click();
      registrar("A7 (Ancorar-se avança 3 m pelo filamento)", await esperarAte(async () => { const c = await casa("Corvo"); return c.q === eu.q + 3 && c.r === eu.r; }, 20000), { de: eu, para: await casa("Corvo") }); await j.waitForTimeout(1500); await foto("arpao-7-ancorou-j", j);
      await desfazer(); registrar("A8 (Desfazer devolve o lugar)", await esperarAte(async () => (await casa("Corvo")).q === eu.q, 20000), await casa("Corvo"));
      await abrir2(j, "Corvo"); await cartao.locator("button", { hasText: /Soltar/i }).first().click();
      registrar("A9 (soltar o filamento)", await esperarAte(async () => (await efeitos()).length === 0, 10000), await efeitos());
    };
    await comecar(); await PARTES[SO]();
    registrar("fim (nenhum erro nas páginas)", erros.length === 0, erros.slice(0, 4));
  } catch (e) {
    if (FOTOS) for (const [i, p] of paginas.entries()) await p.screenshot({ path: `${FOTOS}/erro-${i ? "j" : "n"}.png` }).catch(() => {});
    if (erros.length) console.error(erros.slice(0, 4).join("\n"));
    throw e;
  } finally { await browser.close(); await limpar(); }
}

main().then(() => { console.log(falhou ? `${falhou} falha(s).` : "Tudo certo."); process.exit(falhou ? 1 : 0); }, (e) => { console.error("check-vtt-arsenal-no-mapa FALHOU:", e instanceof Error ? e.message : e); process.exit(1); });
