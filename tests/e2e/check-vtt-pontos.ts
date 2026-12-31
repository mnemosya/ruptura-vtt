/**
 * Pontos de Interesse com narrador e jogador logados: o ponto nasce
 * escondido, só aparece ao jogador quando o narrador mostra, e as ações
 * gastam e devolvem os PA de quem age.
 *
 * Uso: npx tsx tests/e2e/check-vtt-pontos.ts [pasta das capturas] (servidor dev em localhost:3000).
 */
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), ficha = randomUUID(), tok = randomUUID(), capturas = process.argv[2];
const usuarios: string[] = [];
const browser = await chromium.launch({ headless: true });
let falhas = 0;
function ok(cond: boolean, nome: string, detalhe = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`);
}
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `pontos-${randomUUID()}@ruptura.dev`, password = randomUUID();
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
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA pontos temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: ficha, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id,
    payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: ficha, campaign_id: campanha, user_id: j.id }));
  const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 }); await p.waitForSelector(".rv-ferramentas", { timeout: 60000 }); await p.waitForSelector(".v1-entrada-linhas", { state: "detached", timeout: 60000 }); };
  const m = n.page, p = j.page;
  await abrir(m);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert({ id: tok, scene_id: cena, campaign_id: campanha, nome: "Raven QA", sigla: "RQ", q: 3, r: 4, visivel: true, character_id: ficha }));
  const pontos = async () => (await admin.from("vtt_pontos").select("*").eq("campaign_id", campanha)).data ?? [];
  const pa = async () => Number((await admin.from("characters").select("payload").eq("id", ficha).single()).data!.payload?.estado_jogo?.pa_gastos) || 0;
  const ate = async (f: () => Promise<boolean>, ms = 60000) => { for (const fim = Date.now() + ms; Date.now() < fim;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
  const ve = (x: Page, seletor: string, texto?: string | RegExp) => x.locator(seletor, texto ? { hasText: texto } : undefined).first().waitFor({ timeout: 60000 }).then(() => true, () => false);
  const some = (x: Page, seletor: string) => x.locator(seletor).first().waitFor({ state: "detached", timeout: 10000 }).then(() => true, () => false);
  const foto = async (x: Page, nome: string) => { if (capturas) await x.screenshot({ path: `${capturas}/${nome}.png` }); };
  const erros: string[] = [];
  for (const [quem, x] of [["narrador", m], ["jogador", p]] as const) x.on("pageerror", (e) => erros.push(`${quem}: ${e.message}`));
  const PINO = '[data-testid="ponto-de-interesse"]';

  await abrir(m); await abrir(p); await m.waitForTimeout(2500);
  ok(await m.locator('.rv-ferr-btn[data-janela-id="pontos"]').count() === 1 && await p.locator('.rv-ferr-btn[data-janela-id="pontos"]').count() === 0, "a ferramenta está na fileira do narrador e não na do jogador");

  // O narrador liga a ferramenta, clica no mapa e escreve o nome.
  await m.keyboard.press("p");
  await m.mouse.move(520, 420); await m.mouse.click(520, 420);
  await m.locator('[data-testid="ponto-nome-novo"]').fill("Recipiente danificado");
  await foto(m, "1-criando");
  await m.keyboard.press("Enter");
  ok(await ate(async () => { const l = await pontos(); return l.length === 1 && l[0].visivel === false && l[0].nome === "Recipiente danificado"; }), "o ponto nasce escondido, com o nome escrito");
  ok(await ve(m, `${PINO}[data-visivel="nao"]`), "o narrador vê o ponto escondido");
  await p.waitForTimeout(1500);
  ok(await p.locator(PINO).count() === 0, "o jogador não vê o ponto escondido");

  // Mostrar.
  await m.keyboard.press("Escape");
  await m.locator(PINO).click();
  await m.locator('[data-testid="ponto-visivel"]').waitFor({ timeout: 5000 });
  await foto(m, "2-cartao-do-narrador");
  await m.locator('[data-testid="ponto-visivel"]').click();
  ok(await ve(p, PINO), "Visível faz o ponto aparecer para o jogador");
  await m.keyboard.press("Escape");

  // O jogador age e desfaz.
  await p.locator(`.rv-token[data-token-id="${tok}"]`).click(); await p.waitForTimeout(400);
  await p.locator(PINO).click();
  const linha = (nome: string) => p.locator(".ctz.pi .lg", { hasText: nome });
  ok(await linha("Investigar").count() === 1 && await linha("Preservar").count() === 1 && await linha("Auxiliar").count() === 1, "o jogador vê Investigar, Preservar e Auxiliar");
  await foto(p, "3-cartao-do-jogador");
  await linha("Preservar").click();
  ok(await ate(async () => await pa() === 1), "Preservar gasta 1 PA", String(await pa()));
  await foto(p, "4-acao-feita");
  await linha("Preservar").click();
  ok(await ate(async () => await pa() === 0), "clicar de novo devolve o PA", String(await pa()));

  // Investigar abre o teste de Perícia; o narrador escolhe a CD e libera.
  await linha("Investigar").click();
  const tentar = p.locator('[data-testid="combate-tentar"]');
  ok(await p.locator(".ctz .pgr").waitFor({ timeout: 10000 }).then(() => true, () => false), "Investigar abre o teste ao lado do ponto");
  await foto(p, "5-teste");
  await p.locator(".ctz .pgr button", { hasText: "Percepção" }).first().click();
  await foto(p, "6-pericia-escolhida");
  const b = (await tentar.boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up();
  ok(await ve(m, '[data-testid="combate-prova"]', /Investigar · Recipiente danificado/), "o narrador vê o pedido com o nome do ponto");
  await m.locator('[data-testid="prova-cd-10"]').click({ timeout: 60000 }).catch(async (e) => { await foto(m, "falha-cd-narrador"); await foto(p, "falha-cd-jogador"); throw e; });
  await foto(m, "7-faixa-do-narrador");
  await m.locator('[data-testid="prova-liberar"]').click();
  ok(await ve(p, '[data-testid="combate-prova"][data-fase="fim"]'), "o jogador vê o resultado quando o narrador libera");
  await foto(p, "8-resultado");
  await p.waitForTimeout(9500);
  await p.keyboard.press("Escape");

  // Mudar o nome, tirar e desfazer.
  await m.locator(PINO).click();
  await m.locator('[data-testid="ponto-documento"]').hover();
  await m.waitForTimeout(900);
  await foto(m, "15-dica-do-documento");
  // Ícone: a busca acha pelo assunto, não só pelo nome do desenho.
  await m.locator('[data-testid="ponto-icone"]').click();
  await foto(m, "12-icones-sugeridos");
  await m.locator('[data-testid="ponto-icone-busca"]').fill("hackear");
  ok(await ve(m, '[data-testid="ponto-icone-Terminal"]'), "buscar \"hackear\" acha o Terminal");
  await foto(m, "13-busca-de-icone");
  if ((await admin.from("vtt_pontos").select("icone").limit(1)).error) { console.log("pulado - gravar o ícone (migração do ícone não aplicada)"); await m.locator('[data-testid="ponto-icone"]').click(); }
  else {
    await m.locator('[data-testid="ponto-icone-Terminal"]').click();
    ok(await ate(async () => (await pontos())[0]?.icone === "Terminal"), "o ícone escolhido fica no ponto");
    await foto(p, "14-icone-no-pino");
  }
  await m.locator('[data-testid="ponto-nome"]').fill("Tambor rachado");
  await m.keyboard.press("Enter");
  ok(await ve(p, PINO, "Tambor rachado"), "o nome novo chega ao jogador");
  if (!(await m.locator('[data-testid="ponto-tirar"]').isVisible())) await m.locator(PINO).click();
  await m.locator('[data-testid="ponto-tirar"]').click();
  ok(await some(p, PINO) && (await pontos()).every((x) => x.tirado_em !== null), "Tirar do mapa some para os dois e guarda o ponto");
  await m.locator('[data-testid="ponto-desfazer"]').click();
  ok(await ve(p, PINO, "Tambor rachado"), "Desfazer traz o ponto de volta, visível");

  // ── Ponto protegido e documento: só com a migração da investigação aplicada ──
  if ((await admin.from("vtt_pontos").select("tirado_em").limit(1)).error) console.log("pulado - ponto protegido e documento (migração da investigação não aplicada)");
  else {
    const ponto = (await pontos())[0];
    ok(!!ponto && ponto.tirado_em === null, "Desfazer devolve o mesmo ponto, com o que ele guardava");
    const d = await admin.from("vtt_access_challenges").insert({ ponto_id: ponto.id, scene_id: cena, campaign_id: campanha, mecanica: false, dados: [4, 4], codigo: [1, 2],
      leitura: "direcional", tolerancia_max: 2, tolerancia: 2, contramedida: "alarme" });
    ok(!d.error, "o ponto aceita um Desafio de Acesso", d.error?.message);
    if (!(await p.locator(".ctz.pi").isVisible())) await p.locator(PINO).click();
    ok(await ve(p, ".ctz.pi .lg", "Acessar") && await p.locator(".ctz.pi .lg", { hasText: "Arrombar" }).count() === 0, "o ponto protegido mostra Acessar, sem Arrombar");
    if ((await admin.from("vtt_pontos").select("arrombavel").limit(1)).error) throw new Error("migração do arrombável não aplicada");
    await m.locator(PINO).click();
    await m.locator('[data-testid="ponto-arrombavel"]').dispatchEvent("click");
    await m.keyboard.press("Escape");
    await p.keyboard.press("Escape"); await p.locator(PINO).click();
    ok(await ve(p, ".ctz.pi .lg", "Arrombar"), "Arrombar aparece quando o narrador liga, à parte do desafio");
    if ((await admin.from("vtt_pontos").select("nome_escondido").limit(1)).error) throw new Error("migração do nome escondido não aplicada");
    await p.keyboard.press("Escape");
    await m.locator(PINO).click();
    await m.locator('[data-testid="ponto-nome-escondido"]').dispatchEvent("click");
    ok(await ate(async () => await p.locator(`${PINO} .pi-rotulo`).count() === 0), "o jogador vê o ponto sem o nome quando o narrador esconde");
    ok(await m.locator(`${PINO} .pi-rotulo`).count() === 1 || await m.locator(".ctz.pi").count() === 1, "o narrador continua com o nome");
    await foto(p, "18-nome-escondido-jogador");
    await m.locator('[data-testid="ponto-nome-escondido"]').dispatchEvent("click");
    ok(await ate(async () => await p.locator(`${PINO} .pi-rotulo`).count() === 1), "o nome volta quando o narrador mostra");
    await m.keyboard.press("Escape");
    await p.locator(PINO).click();
    await foto(p, "9-ponto-protegido");
    await linha("Arrombar").click();
    await p.locator(".ctz .pgr button", { hasText: "Percepção" }).first().click();
    ok(await ve(p, '[data-testid="combate-tentar"]', "Arrombar"), "Arrombar abre o teste de 2 PA");
    await p.keyboard.press("Escape");
    await m.locator(PINO).click();
    ok(await ve(m, '[data-testid="ponto-desafio"]', "Trancado"), "o narrador vê o ponto trancado");

    const h = await admin.from("campaign_narrative_entries").insert({ campaign_id: campanha, tipo: "handout", titulo: "Registro QA", handout: { pele: "papel", doc: [{ k: "p", t: "Texto de teste." }] } }).select("id").single();
    if (h.error) console.log(`pulado - documento do ponto (${h.error.message})`);
    else {
      await m.locator('[data-testid="ponto-documento"]').click();
      await m.locator('[data-testid="ponto-documento-opcao"]', { hasText: "Registro QA" }).click();
      ok(await ve(m, '[data-testid="ponto-documento"]', "Registro QA"), "o narrador prende um documento ao ponto");
      await foto(m, "10-documento-no-ponto");
      await m.keyboard.press("Escape");
      if (!(await p.locator(".ctz.pi").isVisible())) await p.locator(PINO).click();
      await linha("Investigar").click();
      await p.locator(".ctz .pgr button", { hasText: "Percepção" }).first().click();
      const b2 = (await tentar.boundingBox())!; await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2); await p.mouse.down(); await p.waitForTimeout(80); await p.mouse.up();
      await m.locator('[data-testid="prova-cd-4"]').click({ timeout: 60000 });
      ok(await ve(m, '[data-testid="prova-entrega"]', "Registro QA") || await ve(m, '[data-testid="prova-entrega"]'), "a faixa do narrador oferece a entrega do documento");
      await m.locator('[data-testid="prova-entrega-quem"]').click();
      await foto(m, "11-entrega-na-faixa");
      await m.locator('[data-testid="prova-liberar"]').click();
      ok(await ate(async () => ((await admin.from("campaign_handout_posse").select("character_id").eq("entry_id", h.data.id)).data ?? []).some((x) => x.character_id === ficha)), "Liberar entrega o documento a quem investigou");
      ok(await ve(p, '[data-testid="handout-na-tela"]'), "o documento abre na tela do jogador");
      ok(await some(p, '[data-testid="combate-prova"]'), "a faixa do teste fecha quando o documento abre");
      await foto(p, "16-documento-na-tela-do-jogador");
      await p.locator('[data-testid="handout-na-tela-fechar"]').click();
      await p.locator(PINO).click();
      ok(await ve(p, ".ctz.pi .lg", "Registro QA"), "o ponto guarda o documento para o jogador reabrir");
      await foto(p, "17-documento-no-cartao-do-jogador");
    }
  }
  ok(erros.length === 0, "nenhum erro nas duas telas", erros.join(" | "));
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "campaign_narrative_entries", "vtt_pontos", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().eq("id", ficha);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
  process.exitCode = falhas ? 1 : 0;
}
