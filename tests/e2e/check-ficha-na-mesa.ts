/**
 * A FICHA AGE NA MESA: o que se escolhe na ficha abre a tela do combate no
 * mapa, já na escolha. `PARTE=fora` (sem combate), `PARTE=combate` ou
 * `PARTE=armas` (atacar e recarregar, em combate); rode as três ao mesmo
 * tempo, cada uma cria a própria campanha.
 *
 * Uso: PARTE=fora npx tsx tests/e2e/check-ficha-na-mesa.ts   (FOTOS=<pasta> guarda telas)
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

async function main(): Promise<void> {
  const fotos = process.env.FOTOS, parte = process.env.PARTE ?? "fora", emCombate = parte !== "fora";
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_ficha_na_mesa`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  const { error: e1 } = await admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" });
  if (e1) throw new Error(e1.message);
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const item = (itemSlug: string, itemNome: string, categoria: string, estado: string, quantidade: number) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade, estado, adquiridoEm: "2026-12-01T00:00:00Z" });
  const corvoId = await ficha("Corvo", jogador.id, {
    atributos: { corpo: 3, mente: 3 }, pericias: { luta: 2 }, niveis_vertente: { material: 1, biotica: 1 }, recursos_atuais: { pv: 20, mana: 60 },
    magias_aprendidas: ["biotica_agucar_sentidos"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" })),
    inventario: [item("farmacia_injetor_nanocurativo", "Injetor nanocurativo", "farmacia", "acesso_rapido", 3), ...(parte === "armas" ? [
      { ...item("armas_pistola_pesada", "Pistola pesada", "arma", "empunhado", 1), municaoAtual: 0 },
      item("armas_pistola", "Munição de pistola", "municao", "acesso_rapido", 20),
    ] : [])],
  });
  const sentinelaId = await ficha("Sentinela", narrador.id, { atributos: { corpo: 1 }, recursos_atuais: { pv: 60 }, inventario: [] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 9, r: 9 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 10, r: 9 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const sessoes: Sessao[] = [], errosDePagina: string[] = [];
  try {
    const J = await abrirSessao(browser, jogador.email, campaignId); sessoes.push(J);
    const N = emCombate ? await abrirSessao(browser, narrador.email, campaignId) : null; if (N) sessoes.push(N);
    const j = J.page, t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    for (const { page: p } of sessoes) {
      p.setDefaultTimeout(7000);
      p.on("pageerror", (e) => errosDePagina.push(e.message));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(m.text().slice(0, 300)); });
      await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 15000 });
      await recolherPainelDaSessao(p); await p.waitForTimeout(1500); await recolherPainelDaSessao(p);
    }
    const foto = async (nome: string) => { if (fotos) { await j.waitForTimeout(350); await j.screenshot({ path: `${fotos}/${parte}-${nome}.png` }); } };
    const janela = j.locator(".rc-window"), cartao = t(j, "combate-cartao"), texto = async () => (await cartao.innerText()).replace(/\s+/g, " ");
    const meio = async (nome: string) => { const b = (await j.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const largar = async () => { for (let i = 0; i < 3; i++) { await j.keyboard.press("Escape"); await j.waitForTimeout(150); } };
    const abrirFicha = async (aba: RegExp) => {
      if (!(await janela.count())) {
        if (!(await t(j, "combate-recursos").count())) { const c = await meio("Corvo"); for (let i = 0; i < 3 && !(await t(j, "combate-recursos").count()); i++) { await j.mouse.click(c.x, c.y); await esperarAte(async () => (await t(j, "combate-recursos").count()) > 0, 3500); } }
        await t(j, "combate-recursos").getByText("Corvo", { exact: true }).click(); await janela.waitFor({ timeout: 40000 });
      }
      await janela.getByRole("tab", { name: aba }).or(janela.getByRole("button", { name: aba })).first().click();
    };
    const fechou = async () => (await esperarAte(async () => (await janela.count()) === 0, 6000)) !== null;
    const executar = async (acao: string, forma?: RegExp, pericia?: RegExp) => {
      await abrirFicha(/^Ações/); await janela.getByRole("button", { name: new RegExp(`^${acao}$`, "i") }).first().click();
      const op = j.locator(".ha-modal .ha-op");
      if (forma) await op.filter({ hasText: forma }).first().click();
      if (pericia) await op.filter({ hasText: pericia }).first().click();
      await foto(`ficha-${acao.toLowerCase().replace(/\W+/g, "-")}`);
      await j.locator(".ha-g-pe .ha-acao").click();
    };
    const estado = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as { corpos?: Record<string, { postura?: string | null }>; participantes: { id: string; postura?: string | null }[] } | undefined;

    if (N) {
      await N.page.keyboard.press("l"); await t(N.page, "combate-comecar").click();
      await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 }); await N.page.waitForTimeout(600);
      await t(N.page, `combate-placa-${id("Corvo")}`).click(); await j.waitForTimeout(1200);
    }

    if (parte === "armas") {
      type Ficha = { estado_jogo?: { pa_gastos?: number }; inventario: { itemNome: string; municaoAtual?: number }[] };
      const lida = async () => (await admin.from("characters").select("payload").eq("id", corvoId).single()).data!.payload as Ficha;
      const balas = async () => (await lida()).inventario.find((x) => x.itemNome === "Pistola pesada")!.municaoAtual ?? 0;
      const naArma = async (comando: RegExp) => {
        await abrirFicha(/^Equipamentos/); await janela.getByRole("button", { name: /: Pistola pesada$/i }).first().click(); await foto(`ficha-${comando.source.replace(/\W/g, "")}`);
        await j.getByRole("button", { name: comando }).or(j.getByRole("menuitem", { name: comando })).first().click();
      };
      // A. Recarregar pela ficha: a mesa carrega a arma e cobra o PA.
      await naArma(/^Recarregar/);
      registrar("A1 (a mesa recarrega a arma)", (await esperarAte(async () => (await balas()) > 0, 12000)) !== null, `${await balas()} balas`);
      registrar("A2 (e cobra PA)", (await esperarAte(async () => /"paGastos?":[1-9]|"pa_gastos":[1-9]|"gastos?":[1-9]/.test(JSON.stringify([await estado(), (await lida()).estado_jogo])), 6000)) !== null, JSON.stringify((await lida()).estado_jogo ?? {}).slice(0, 160));
      await foto("A-recarregada"); await largar();
      // B. Atacar pela ficha: a mira abre com aquela arma, e o alvo leva ao cartão de ataque.
      await naArma(/^Atacar/);
      registrar("B1 (a ficha fecha)", await fechou(), ""); await foto("B-mira");
      const alvo = await meio("Sentinela"); await j.mouse.move(alvo.x - 40, alvo.y - 40, { steps: 3 }); await j.mouse.click(alvo.x, alvo.y);
      registrar("B2 (o cartão abre com a arma da ficha)", (await esperarAte(async () => (await cartao.count()) > 0 && /Pistola pesada/i.test(await texto()) && /Pontaria/i.test(await texto()), 12000)) !== null, (await texto().catch(() => "sem cartão")).slice(0, 220));
      await foto("B-cartao"); await largar();
      // C. Atacar pela aba Ações: a mesa pergunta a arma ou o alvo.
      await executar("Atacar"); registrar("C (Atacar da aba Ações também vai para a mesa)", await fechou(), ""); await foto("C-acoes");
      registrar("Z (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
      return;
    }

    // 1. Agarrar: a ficha fecha e o alvo se escolhe no mapa, já em Agarrar.
    await executar("Agarrar");
    registrar("1a (a ficha fecha)", await fechou(), "");
    await foto("1-no-mapa");
    const s = await meio("Sentinela"); await j.mouse.move(s.x - 40, s.y - 40, { steps: 3 }); await j.mouse.click(s.x, s.y);
    await cartao.waitFor(); await foto("1-agarrar");
    registrar("1b (o cartão do alvo abre em Agarrar)", /Agarrar/i.test(await texto()) && (await t(j, "combate-tentar").count()) === 1, await texto());
    registrar(`1c (${emCombate ? "com" : "sem"} PA no cartão)`, /\bPA\b/.test(await texto()) === emCombate, await texto());
    await largar();

    // 2. Usar Perícia abre o teste no token de quem age, com a perícia escolhida na ficha.
    await executar("Usar perícia", undefined, /^Luta/);
    registrar("2 (Usar Perícia abre na mesa, já em Luta)", (await fechou()) && (await esperarAte(async () => (await cartao.count()) > 0 && /Luta/i.test(await texto()) && (await t(j, "combate-tentar").isEnabled()), 12000)) !== null, (await texto().catch(() => "sem cartão")).slice(0, 120));
    await foto("2-pericia"); await largar();

    // 3. Magia: a lista não aparece, a magia já vem escolhida.
    await abrirFicha(/^Magias/); await janela.locator("button, [role=button]", { hasText: /Aguçar/i }).first().click({ button: "right" });
    await j.locator(".hx-menu").getByRole("menuitem", { name: /^Conjurar/ }).click();
    registrar("3a (a ficha fecha)", await fechou(), "");
    await foto("3-magia");
    registrar("3b (e a mesa conduz a magia)", (await esperarAte(async () => /Aguçar/i.test((await j.locator(".cbt").allInnerTexts()).join(" ")), 12000)) !== null && (await t(j, "token-acao-painel").count()) === 0, "");
    await largar();

    // 4. Item: abre em quem usar.
    await abrirFicha(/^Inventário/); await janela.getByRole("tab", { name: /Todos/i }).click(); await janela.getByText(/Injetor nanocurativo/i).first().click({ button: "right" });
    await j.locator(".hx-menu, .ih-modal-acoes-menu").getByRole("menuitem", { name: /^Usar/ }).click();
    registrar("4 (o item abre em quem usar)", (await fechou()) && (await esperarAte(async () => (await t(j, "item-usar").count()) > 0, 12000)) !== null, (await texto().catch(() => "sem cartão")).slice(0, 140));
    await foto("4-item"); await largar();

    if (emCombate) {
      // 5. Correr: o caminho se traça no mapa. Postura: vale na hora.
      await executar("Deslocar-se", /Correr/i);
      registrar("5a (Correr fecha a ficha)", await fechou(), "");
      const c = await meio("Corvo"), metros = async () => /\d+ m\b/.exec((await j.locator(".cbt").allInnerTexts()).join(" "))?.[0];
      await j.mouse.move(c.x - 120, c.y - 40, { steps: 6 }); await j.mouse.move(c.x - 200, c.y - 40, { steps: 6 }); await foto("5-correr");
      registrar("5b (e o caminho segue o ponteiro)", (await esperarAte(async () => !!(await metros()), 5000)) !== null, String(await metros()));
      await largar();
      // Preparar turno: os PA escolhidos na ficha já vêm marcados (o padrão da mesa é 2).
      await executar("Preparar turno", undefined, /^1 PA/);
      registrar("5d (Preparar turno abre com os PA da ficha)", (await fechou()) && (await esperarAte(async () => (await t(j, "combate-guardar-1").getAttribute("aria-pressed")) === "true", 8000)) !== null, "");
      await foto("5-preparar"); await largar();
      const antes = JSON.stringify(await estado());
      await executar("Postura defensiva");
      registrar("5c (a Postura entra no combate)", (await fechou()) && (await esperarAte(async () => { const e = JSON.stringify(await estado()); return e !== antes && /"postura":"defensiva"/.test(e); }, 15000)) !== null, "");
      await foto("5-postura");
    }

    // 6. Perícia clicada na ficha: teste livre, na janela da ficha, e o resultado vai para o log.
    await abrirFicha(/^(Personagem|Corvo)/); await j.locator(".pf-per", { hasText: /Luta/ }).first().click();
    const janelaDoTeste = j.locator(".pf-j"); await janelaDoTeste.waitFor(); await foto("6-teste");
    registrar("6a (o teste abre na janela da ficha)", /Luta.*Teste de perícia.*\+5/i.test((await janelaDoTeste.innerText()).replace(/\s+/g, " ")), (await janelaDoTeste.innerText()).replace(/\s+/g, " "));
    const antes = (await admin.from("table_logs").select("id").eq("campaign_id", campaignId)).data?.length ?? 0;
    const lancar = t(j, "charge-lancar"); await esperarAte(() => lancar.isEnabled(), 12000);
    const b = (await lancar.boundingBox())!; await j.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await j.mouse.down(); await j.waitForTimeout(500);
    await j.mouse.up();
    registrar("6b (o resultado vai para o log e a janela fecha)", (await esperarAte(async () => ((await admin.from("table_logs").select("id").eq("campaign_id", campaignId)).data?.length ?? 0) > antes && (await janelaDoTeste.count()) === 0, 25000)) !== null, "");
    registrar("7 (combate só quando há combate)", !!(await estado()) === emCombate, "");
    registrar("Z (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
  } catch (e) {
    if (fotos && sessoes[0]) await sessoes[0].page.screenshot({ path: `${fotos}/erro-${parte}.png` }).catch(() => {});
    console.error(errosDePagina.slice(0, 5).join("\n"));
    throw e;
  } finally {
    for (const x of sessoes) await x.fechar().catch(() => {});
    await browser.close();
  }
}

main()
  .catch((e) => { falhou++; console.error(`Erro: ${e instanceof Error ? e.message : e}`); })
  .finally(async () => { await limpar(); console.log(`\n${passou} ok, ${falhou} falhas`); process.exit(falhou ? 1 : 0); });
