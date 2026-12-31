/**
 * ATACAR SEM COMBATE ABERTO, pelo anel do token: jogador e narrador na mesma
 * mesa. O ataque corre inteiro, não gasta PA nem Reação, não cria combate,
 * e o narrador começa um a partir da faixa.
 *
 * Uso: PORTA=3100 npx tsx tests/e2e/check-vtt-atacar-fora.ts   (FOTOS=<pasta> guarda telas)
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
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_fora`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [metralhadora(), item("armas_armas_corpo_a_corpo_faca", "Faca", "arma"), item("armas_pistola_pesada", "Pistola pesada", "arma", { municaoAtual: 0 }), item("armas_pistola", "Munição de pistola", "municao", { estado: "acesso_rapido", quantidade: 20 })] });
  const bentoId = await ficha("Bento", jogador.id, { pericias: { reflexos: 3 }, inventario: [] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 60 }, pericias: { pontaria: 3, reflexos: 1 }, inventario: [metralhadora()] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 4, r: 12 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  const quantos = async (type: string) => (await logs()).filter((l) => l.type === type).length;
  type Ficha = { recursos_atuais: { pv: number }; estado_jogo?: { pa_gastos?: number; reacoes_usadas?: number }; inventario: { itemNome: string; municaoAtual?: number; quantidade?: number }[] };
  const payload = async (characterId: string) => (await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as Ficha;
  const municao = async (c: string) => (await payload(c)).inventario.find((x) => x.itemNome === "Metralhadora")!.municaoAtual;
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as { participantes: { id: string }[] } | undefined;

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
    const faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const espera = async (p: Page, fase: string, teto = 20000) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto);
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await esperarAte(() => alvo.isEnabled(), 9000);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    /** Seleciona, abre o anel e escolhe Atacar. */
    const peloAnel = async (p: Page, nome: string) => {
      const c = await meio(p, nome);
      await p.mouse.click(c.x, c.y);
      await p.keyboard.press("Shift+A");
      await p.locator(".rv-token-actions").getByRole("button", { name: /Atacar/ }).click();
    };
    const mirar = async (p: Page, nome: string) => { const c = await meio(p, nome); await p.mouse.move(c.x, c.y); await p.mouse.click(c.x, c.y); await p.waitForSelector('[data-testid="combate-cartao"]'); };
    const arma = (p: Page, nome: RegExp) => t(p, "combate-cartao").locator(".atk", { hasText: nome });
    const atacarForte = async (p: Page) => {
      await arma(p, /Metralhadora/).click();
      await t(p, "combate-ajustar").click();
      for (let i = 0; i < 12; i++) await p.getByRole("button", { name: "Aumentar modificador" }).click();
      if (p === j) await foto("2-arma", p);
      await rolar(p, t(p, "combate-atacar"));
    };

    // 1. O anel pede o alvo; Esc larga.
    await peloAnel(j, "Corvo");
    registrar("1a (pede o alvo no mapa)", (await esperarAte(async () => (await j.getByText("Clique no alvo").count()) > 0, 8000)) !== null, "");
    registrar("1b (sem barra de turno nem painel antigo)", (await t(j, "combate-barra").count()) === 0 && (await t(j, "token-acao-painel").count()) === 0, "");
    await foto("1-mirar", j);
    await j.keyboard.press("Escape");
    registrar("1c (Esc larga)", (await esperarAte(async () => (await j.getByText("Clique no alvo").count()) === 0, 4000)) !== null, "");

    // 2. O cartão do alvo: armas, sem PA e sem o que é de turno.
    await peloAnel(j, "Corvo"); await mirar(j, "Sentinela");
    await arma(j, /Metralhadora/).waitFor({ timeout: 20000 });
    const texto = (await t(j, "combate-cartao").innerText()).replace(/\s+/g, " ");
    registrar("2a (armas à vista)", /Metralhadora/.test(texto) && /Faca/.test(texto), texto);
    registrar("2b (Mirar e Perícia, sem PA; de longe não há Fintar nem manobras)", /Mirar/.test(texto) && /Usar Perícia/.test(texto) && !/\bPA\b|Livre|Fintar|Manobras/.test(texto), "");
    await foto("2-cartao", j);

    // A perícia: uma lista só, que rola, e o atributo vem junto com ela.
    const cartao = t(j, "combate-cartao"), conta = async () => (await t(j, "combate-pericia-escolhida").innerText()).replace(/\s+/g, " "), linhas = cartao.locator(".pgr button");
    await cartao.getByRole("button", { name: /Usar Perícia/ }).click(); await linhas.first().waitFor(); await foto("2f-pericias", j);
    const rola = await cartao.locator(".pgr").evaluate((e) => { e.scrollTop = 9999; return e.scrollTop > 0; }); await foto("2f-pericias-fim", j);
    registrar("2f (Usar Perícia mostra as 22 numa lista que rola)", (await linhas.count()) === 22 && rola && (await t(j, "combate-tentar").count()) === 0, String(await linhas.count()));
    await t(j, "combate-pericia-vigor").click(); await foto("2g-escolhida", j);
    registrar("2g (Vigor rola com Corpo)", /Vigor Corpo \+3 Perícia \+1 \+4/.test(await conta()) && (await cartao.locator(".ajs").count()) === 0, await conta());
    await cartao.getByRole("button", { name: "Voltar" }).click();
    registrar("2h (voltar reabre a lista com a escolhida marcada)", (await t(j, "combate-pericia-vigor").getAttribute("aria-pressed")) === "true", ""); await foto("2h-marcada", j);
    await cartao.getByRole("button", { name: "Voltar" }).click();
    await arma(j, /Metralhadora/).click(); await t(j, "combate-ajustar").click();
    // Só Atributo e Perícia: a linha da conta não aparece; quem diz a escolha é o ajuste.
    const doAjuste = async () => `${await cartao.locator('.ajs .seg [aria-pressed="true"]').innerText()} · ${await t(j, "combate-trocar-pericia").innerText()}`.replace(/\s+/g, " ");
    const linha = cartao.locator(".pf .fm"), cego = t(j, "combate-pelas-costas"), comCego = await linha.innerText();
    await cego.click(); const semExtra = await linha.count(); await foto("2k-sem-linha", j); await cartao.getByRole("button", { name: /modificador/i }).last().click(); const comExtra = await linha.count(); await cartao.getByRole("button", { name: /modificador/i }).first().click();
    registrar("2k (a linha do ataque só traz modificadores, nunca Atributo nem Perícia)", /^\s*Ponto cego\s*\+1\s*$/i.test(comCego) && semExtra === 0 && comExtra === 1 && (await linha.count()) === 0, `${comCego} ${semExtra} ${comExtra}`); await cego.click();
    const daArma = await doAjuste(); await foto("2i-ataque", j);
    await t(j, "combate-trocar-pericia").click(); await foto("2i-trocar", j); await j.keyboard.press("Escape"); await t(j, "combate-trocar-pericia").waitFor({ timeout: 5000 });
    registrar("2i (Esc na janela da perícia volta ao ataque sem mudar nada)", (await doAjuste()) === daArma, daArma);
    await t(j, "combate-trocar-pericia").click(); await t(j, "combate-pericia-logica").click(); const trocada = await doAjuste(); await foto("2j-trocada", j);
    await t(j, "combate-trocar-pericia").click(); await t(j, "combate-pericia-pontaria").click();
    registrar("2j (trocar a perícia do ataque leva o atributo, e voltar à da arma desfaz)", /^mente\b.*Lógica/i.test(trocada) && (await doAjuste()) === daArma, `${trocada} | ${await doAjuste()}`);
    await cartao.getByRole("button", { name: "Voltar" }).click();

    // Recarregar muda só a ficha, e o Desfazer devolve.
    const balas = async () => { const inv = (await payload(corvoId)).inventario; return [inv.find((x) => x.itemNome === "Pistola pesada")!.municaoAtual, inv.find((x) => x.itemNome === "Munição de pistola")?.quantidade ?? 0]; };
    const botao = j.locator('[data-testid^="combate-municao-"]').first();
    await botao.click();
    registrar("2c (recarrega sem combate)", (await esperarAte(async () => (await balas())[0]! > 0, 12000)) !== null, JSON.stringify(await balas()));
    registrar("2d (e oferece desfazer)", (await esperarAte(async () => /Desfazer/.test((await botao.getAttribute("aria-label").catch(() => "")) ?? ""), 8000)) !== null, "");
    await botao.click();
    registrar("2e (desfazer devolve a munição, sem PA e sem combate)", (await esperarAte(async () => JSON.stringify(await balas()) === "[0,20]", 12000)) !== null && !(await payload(corvoId)).estado_jogo?.pa_gastos && (await trilha()) === undefined, JSON.stringify(await balas()));

    // 3. O ataque corre.
    const antes = await municao(corvoId);
    await atacarForte(j);
    registrar("3a (a defesa sai e o acerto chega)", (await espera(j, "regiao")) !== null, (await faixa(j).allInnerTexts()).join(" ").replace(/\s+/g, " "));
    registrar("3b (o narrador vê a faixa)", (await espera(n, "regiao", 9000)) !== null, "");
    registrar("3c (a faixa não fala em PA nem Reação)", !/\bPA\b|Reação/.test((await faixa(j).innerText()) + (await faixa(n).innerText())), (await faixa(n).innerText()).replace(/\s+/g, " "));
    registrar("3d (só o narrador pode começar o combate)", (await t(n, "troca-comecar-combate").count()) === 1 && (await t(j, "troca-comecar-combate").count()) === 0, "");
    await foto("3-faixa-jogador", j); await foto("3-faixa-narrador", n);
    const f = await payload(corvoId), s = await payload(sentinelaId);
    registrar("3e (gasta munição, não PA nem Reação)", (await municao(corvoId))! < antes! && !f.estado_jogo?.pa_gastos && !s.estado_jogo?.reacoes_usadas, JSON.stringify([antes, await municao(corvoId), f.estado_jogo?.pa_gastos, s.estado_jogo?.reacoes_usadas]));
    registrar("3f (nenhum combate foi criado)", (await trilha()) === undefined && (await t(j, "combate-barra").count()) === 0, "");

    // 4. Dano, e a faixa sai.
    const pv = (await payload(sentinelaId)).recursos_atuais.pv;
    // A animação passa pelo pintor: guarda um quadro no meio dela.
    await t(j, "troca-regiao-tronco").click(); await rolar(j, t(j, "troca-rolar-dano"));
    const etiqueta = () => j.evaluate(() => [...document.querySelectorAll<HTMLElement>(".cbt-etq")].some((e) => Number(getComputedStyle(e).opacity) > 0.5));
    let quadros = 0;
    const tocou = await esperarAte(async () => { if (fotos && (await j.locator(".cbt-etq").count()) && quadros < 14) await j.screenshot({ path: `${fotos}/anim-${String(quadros++).padStart(2, "0")}.png`, clip: { x: 640, y: 380, width: 420, height: 200 } }); return etiqueta(); }, 15000);
    registrar("4z (o ataque aparece no mapa)", tocou !== null, `${tocou}ms`);
    await foto("4-dano", j);
    registrar("4a (o dano entra na ficha)", (await esperarAte(async () => (await quantos("attack_damage_applied")) > 0 && (await payload(sentinelaId)).recursos_atuais.pv < pv, 25000)) !== null, `${pv} → ${(await payload(sentinelaId)).recursos_atuais.pv}`);
    await n.waitForTimeout(500); await foto("5-depois", n);

    // 5. O narrador ataca o jogador, que não perde Reação, e o combate começa pela faixa.
    await peloAnel(n, "Sentinela"); await mirar(n, "Corvo");
    await arma(n, /Metralhadora/).waitFor({ timeout: 20000 });
    await atacarForte(n);
    registrar("5a (o jogador recebe o ataque)", (await espera(j, "defesa")) !== null || (await espera(j, "regiao", 3000)) !== null, (await faixa(j).allInnerTexts()).join(" ").replace(/\s+/g, " "));
    const defender = j.locator('[data-testid="combate-troca"] [data-testid="troca-esquivar"]');
    registrar("5a2 (com as defesas dele)", (await esperarAte(async () => (await defender.count()) > 0, 10000)) !== null, "");
    await foto("6-defesa-jogador", j); await foto("6-defesa-narrador", n);
    registrar("5b (sem escolha de Reação)", (await t(j, "troca-reacao").count()) === 0, "");
    await t(n, "troca-comecar-combate").click();
    registrar("5c (o combate começa nas duas telas, com os dois envolvidos)", (await esperarAte(async () => (await trilha())?.participantes.length === 2 && (await t(j, "combate-barra").count()) > 0, 15000)) !== null, JSON.stringify((await trilha())?.participantes.map((x) => x.id === id("Corvo") ? "Corvo" : x.id === id("Sentinela") ? "Sentinela" : "outro")));
    registrar("5d (o ataque continua na tela)", (await esperarAte(async () => (await faixa(j).count()) > 0 && (await faixa(n).count()) > 0, 6000)) !== null, "");
    await foto("7-combate-narrador", n);
    await esperarAte(async () => (await defender.count()) > 0, 10000);
    await rolar(j, defender.first());
    registrar("5e (e a defesa ainda resolve)", (await esperarAte(async () => (await quantos("attack_defended")) >= 2, 20000)) !== null, "");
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
