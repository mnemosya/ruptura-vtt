/**
 * Desafio de Acesso com narrador e jogador logados: o Código não chega ao
 * navegador do jogador, dois personagens revezam na porta e tudo aparece
 * ao vivo dos dois lados.
 *
 * Uso: npx tsx tests/e2e/check-vtt-desafio-acesso.ts (servidor dev em localhost:3000).
 */
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), fichas = [randomUUID(), randomUUID()], toks = [randomUUID(), randomUUID()], parede = randomUUID();
const usuarios: string[] = [];
const browser = await chromium.launch({ headless: true });
let falhas = 0;
function ok(cond: boolean, nome: string, detalhe = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`);
}
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `acesso-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: nome } });
  if (r.error) throw r.error;
  usuarios.push(r.data.user!.id);
  const sess = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password });
  if (sess.error) throw sess.error;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: sess.data.session!.access_token, refresh_token: sess.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  return { id: r.data.user!.id, page: await ctx.newPage() };
}
try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA acesso temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  const nomes = ["Raven QA", "Maru QA"], siglas = ["RQ", "MQ"];
  for (const [i, id] of fichas.entries()) {
    await db(admin.from("characters").insert({ id, name: nomes[i], status: "draft", campaign_id: campanha, owner_id: j.id,
      payload: personagemV12(nomes[i], { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
    await db(admin.from("character_controllers").insert({ character_id: id, campaign_id: campanha, user_id: j.id }));
  }
  const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 }); await p.waitForSelector(".rv-ferramentas", { timeout: 60000 }); await p.waitForSelector(".v1-entrada-linhas", { state: "detached", timeout: 60000 }); };
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert(toks.map((id, i) => ({ id, scene_id: cena, campaign_id: campanha, nome: nomes[i], sigla: siglas[i], q: 3 + i, r: 4 - i, visivel: true, character_id: fichas[i] }))));
  // Parede em pé entre as colunas 4 e 5 da fileira 4, de fora a fora no mapa.
  const x = 6.5; // em casas, na fileira 4: q + r/2
  const ponto = (r: number) => ({ q: x - r / 2, r });
  await db(admin.from("vtt_walls").insert({ id: parede, scene_id: cena, campaign_id: campanha, tipo: "parede", pontos: [ponto(-2), ponto(30)], bloqueia_movimento: true }));
  const porta = randomUUID();
  await db(admin.from("vtt_wall_openings").insert({ id: porta, wall_id: parede, scene_id: cena, campaign_id: campanha, tipo: "porta", segmento: 0, t: 6 / 32, largura_m: 1, estado: "aberta" }));
  const m = n.page, p = j.page;
  const linha = async () => (await admin.from("vtt_access_challenges").select("*").eq("opening_id", porta).single()).data!;
  const pa = async (i: number) => Number((await admin.from("characters").select("payload").eq("id", fichas[i]).single()).data!.payload?.estado_jogo?.pa_gastos) || 0;
  const ate = async (f: () => Promise<boolean>, ms = 10000) => { for (const fim = Date.now() + ms; Date.now() < fim;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
  const ve = (x: Page, seletor: string, texto?: string | RegExp) => x.locator(seletor, texto ? { hasText: texto } : undefined).first().waitFor({ timeout: 10000 }).then(() => true, () => false);

  // Tudo que o servidor manda a cada tela, menos os scripts do app.
  const escutar = (x: Page) => {
    const recebido: string[] = [], lendo: Promise<unknown>[] = [];
    x.on("response", (r) => { if (["script", "stylesheet", "image", "font", "media"].includes(r.request().resourceType())) return; lendo.push(r.text().then((s) => recebido.push(s), () => {})); });
    x.on("websocket", (w) => w.on("framereceived", (f) => recebido.push(String(f.payload))));
    return async (s: string | RegExp) => { await Promise.all(lendo); return recebido.filter((z) => (typeof s === "string" ? z.includes(s) : s.test(z))).length; };
  };
  const noJogador = escutar(p), noNarrador = escutar(m);
  const erros: string[] = [];
  for (const [quem, x] of [["narrador", m], ["jogador", p]] as const) x.on("pageerror", (e) => erros.push(`${quem}: ${e.message}`));

  // O narrador prepara a porta pelo menu; os valores fixos deixam o resto previsível.
  await abrir(m); await m.waitForSelector('.rv-porta[data-estado="aberta"]', { timeout: 60000 }); await m.waitForTimeout(2500);
  await m.locator(".rv-porta circle").first().click({ button: "right" }); await m.locator(".rv-menu-item", { hasText: "Desafio de Acesso" }).click();
  await m.locator('[data-testid="desafio-modelos"] .md').first().click();
  ok(await ve(m, '.rv-porta[data-estado="trancada"]') && await ate(async () => !!(await linha())), "o narrador põe o desafio e a porta tranca");
  const segredo = `contramedida-qa-${randomUUID()}`;
  await db(admin.from("vtt_access_challenges").update({ mecanica: false, dados: [4, 6], codigo: [3, 5], leitura: "confirmacao", tolerancia_max: 2, tolerancia: 2,
    contramedida: "alarme", contramedida_texto: segredo, contramedida_visivel: false }).eq("opening_id", porta).select().single());

  await abrir(p); await p.waitForSelector('[data-testid="vtt-porta-tolerancia"]', { timeout: 60000 }); await p.waitForTimeout(2500);
  const acessar = async (i: number) => {
    await p.locator(`.rv-token[data-token-id="${toks[i]}"]`).click(); await p.waitForTimeout(400);
    await p.locator(".rv-porta circle").first().click();
    await p.locator('[data-testid="acesso-acessar"]:not([disabled])').click({ timeout: 10000 });
    await p.waitForSelector('[data-testid="acesso-janela"]');
    return p.locator('[data-testid="acesso-janela"] .tk').first().textContent();
  };
  const tentar = async (v: number[]) => {
    for (const [i, x] of v.entries()) await p.locator(`[data-testid="acesso-valor-${i}-${x}"]`).click();
    await p.locator('[data-testid="acesso-tentar"]:not([disabled])').click({ timeout: 5000 });
  };

  const op1 = await acessar(0); ok(op1 === siglas[0], "o personagem selecionado opera a porta", String(op1));
  await tentar([3, 2]);
  ok(await ate(async () => (await linha()).tolerancia === 1), "a tentativa errada encerra a ação e baixa a Tolerância");
  ok(await ve(p, '[data-testid="acesso-janela"] .rs', /^corretas:\s*1$/), "o jogador lê quantas acertou");
  ok(await ve(m, '[data-testid^="desafio-"] .rs', /^corretas:\s*1$/), "o narrador vê a tentativa na hora");
  ok(await ate(async () => await pa(0) === 2) && await pa(1) === 0, "só quem agiu gastou 2 PA", `${await pa(0)} e ${await pa(1)}`);
  await p.keyboard.press("Escape"); await m.keyboard.press("Escape");

  const op2 = await acessar(1); ok(op2 === siglas[1], "outro personagem assume a porta", String(op2));
  ok(await p.locator('[data-testid="acesso-janela"] .rs').count() === 1, "e vê a tentativa do anterior");
  ok(await noJogador(segredo) === 0, "a Contramedida escondida não chega ao navegador do jogador antes de disparar");
  await tentar([1, 5]);
  ok(await ate(async () => (await linha()).tolerancia === 0), "a Tolerância chega a 0");
  ok(await ve(p, '[data-testid="acesso-janela"] .cm', segredo), "o jogador vê a Contramedida que disparou");
  ok(await ve(m, '[data-testid="desafio-contramedida"]', segredo), "o aviso aparece sozinho para o narrador");
  ok(await ate(async () => await pa(1) === 2) && await pa(0) === 2, "o segundo gastou os 2 PA dele", `${await pa(0)} e ${await pa(1)}`);
  // O narrador recebe o Código: prova que a busca o acharia no jogador.
  const codigo = /\\?"codigo\\?"\s*:\s*\[/, vazou = await noJogador(codigo), controle = await noNarrador(codigo);
  ok(vazou === 0 && controle > 0 && await noJogador("tolerancia") > 0, "o Código não chega ao navegador do jogador", `${vazou} no jogador, ${controle} no narrador`);

  await tentar([3, 5]);
  ok(await ve(p, '[data-testid="acesso-janela"]', "Proteção superada"), "a combinação certa supera a proteção");
  ok(await ve(m, '.rv-porta[data-estado="fechada"]'), "o narrador vê a porta destrancar");
  await p.locator('[data-testid="acesso-abrir"]').click();
  ok(await ve(m, '.rv-porta[data-estado="aberta"]') && await ve(p, '.rv-porta[data-estado="aberta"]'), "a porta abre para os dois");
  ok(erros.length === 0, "nenhum erro nas duas telas", erros.join(" | "));
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_wall_openings", "vtt_walls", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().in("id", fichas);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
  process.exitCode = falhas ? 1 : 0;
}
