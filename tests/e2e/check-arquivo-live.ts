/**
 * Aba Arquivo do jogador (PRD do Organizador, Parte 7) em navegador real:
 * só o que a jogadora pode ler, sem Sessões; menção a página privada vira
 * texto; "Mencionada em" filtrado; Novo e Mudou; handout abre no leitor da
 * mesa; o narrador vê a mesma aba como espelho, sem selos, com quem tem
 * cada handout.
 *
 * Uso: npx tsx tests/e2e/check-arquivo-live.ts [--captura]
 * (servidor dev já rodando em localhost:3000).
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { expandirPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
function requireEnv(nome: string): string {
  const v = process.env[nome];
  if (!v) { console.error(`Variável de ambiente ausente: ${nome}`); process.exit(1); }
  return v;
}
const supabaseUrl = requireEnv("SUPABASE_URL");
const anonKey = requireEnv("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, requireEnv("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });

let passou = 0, falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe: string) {
  if (ok) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const criados = { usuarios: [] as string[], campanhas: [] as string[] };
async function criarConta(prefixo: string, nome: string) {
  const email = `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { display_name: nome } });
  if (error) throw new Error(`Falha ao criar ${nome}: ${error.message}`);
  criados.usuarios.push(data.user.id);
  return { id: data.user.id, email, senha };
}
async function sessaoDe(email: string, senha: string) {
  const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password: senha });
  if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
  return { anon, session: data.session };
}
async function contextoDe(email: string, senha: string) {
  const { session } = await sessaoDe(email, senha);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await context.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  }]);
  return { page: await context.newPage(), close: () => browser.close() };
}
const CAPTURA = process.argv.includes("--captura");
async function cap(page: Page, nome: string) {
  if (!CAPTURA) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `/tmp/arquivo-${nome}.png` });
}

const txt = (t: string) => ({ type: "text", text: t });
const men = (id: string, nome: string) => ({ type: "mencao", attrs: { alvo: "pagina", id, nome } });
const par = (...c: unknown[]) => ({ type: "paragraph", content: c });
const doc = (...c: unknown[]) => ({ type: "doc", content: c });

async function limpar() {
  for (const cid of criados.campanhas) {
    await admin.from("campaign_handout_posse").delete().eq("campaign_id", cid);
    await admin.from("campaign_handout_entregas").delete().eq("campaign_id", cid);
    await admin.from("campaign_narrative_leituras").delete().eq("campaign_id", cid);
    await admin.from("campaign_narrative_entries").delete().eq("campaign_id", cid);
    await admin.from("character_controllers").delete().eq("campaign_id", cid);
    await admin.from("characters").delete().eq("campaign_id", cid);
    await admin.from("campaign_session_heartbeats").delete().eq("campaign_id", cid);
    await admin.from("campaign_online_sessions").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("campaign_members").delete().eq("campaign_id", cid);
    await admin.from("campaigns").delete().eq("id", cid);
  }
  for (const uid of criados.usuarios) await admin.auth.admin.deleteUser(uid);
  registrar("L (limpeza de fixtures)", true, `${criados.usuarios.length} usuário(s), ${criados.campanhas.length} campanha(s)`);
}

async function abrirAba(page: Page) {
  await expandirPainelDaSessao(page);
  await page.locator('[data-testid="painel-aba-arquivo"]').click();
  await page.waitForSelector('[data-testid="painel-tabpanel-arquivo"]:not([hidden]) [data-testid="arquivo-item"]', { timeout: 20000 });
}
const item = (page: Page, nome: string) => page.locator('[data-testid="arquivo-item"]', { hasText: nome }).first();
const leitura = '[data-testid="arquivo-leitura"]';

async function main() {
  const narrador = await criarConta("check-arq-narrador", "Narrador Arq");
  const jogador = await criarConta("check-arq-jogador", "Jogadora Arq");
  const campaignId = randomUUID();
  const { error } = await admin.from("campaigns").insert({ id: campaignId, name: "Mesa do arquivo", owner_id: narrador.id });
  if (error) throw new Error(`Falha ao criar campanha: ${error.message}`);
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active", origem: "fixture_arq" });

  const pjId = randomUUID();
  const ficha = personagemV12("Maru", { metadados: { tipo_personagem: "pj" } });
  const ins = await admin.from("characters").insert({ id: pjId, campaign_id: campaignId, owner_id: jogador.id, name: "Maru", payload: ficha });
  if (ins.error) throw new Error(`Falha ao criar ficha: ${ins.error.message}`);
  await admin.from("character_controllers").insert({ character_id: pjId, campaign_id: campaignId, user_id: jogador.id });

  const id = { porto: randomUUID(), armazem: randomUUID(), vesna: randomUUID(), rumores: randomUUID(), sessao: randomUUID(), carta: randomUUID() };
  const base = { campaign_id: campaignId };
  const portoBlocos = doc(par(txt("Distrito de docas. O "), men(id.armazem, "Armazém 7"), txt(" tem luz à noite.")), par(txt("Quem manda é "), men(id.vesna, "Vesna Okafor"), txt(".")), { type: "destaque", attrs: { icone: "segredo" }, content: [par(txt("Só chove de madrugada."))] });
  const r = await admin.from("campaign_narrative_entries").insert([
    { ...base, id: id.porto, tipo: "lugar", titulo: "Porto Cinza", publica: true, blocos: portoBlocos, corpo: "Distrito de docas." },
    { ...base, id: id.armazem, tipo: "lugar", titulo: "Armazém 7", publica: true, parent_id: id.porto, blocos: doc(par(txt("Galpão de três andares."))), corpo: "Galpão" },
    { ...base, id: id.vesna, tipo: "npc", titulo: "Vesna Okafor", publica: false, blocos: doc(par(txt("Segredo."))), corpo: "Segredo" },
    { ...base, id: id.rumores, tipo: "anotacao", titulo: "Rumores do cais", publica: true, blocos: doc(par(txt("Dizem que o "), men(id.armazem, "Armazém 7"), txt(" guarda carga."))), corpo: "Dizem que guarda carga contrabandeada" },
    { ...base, id: id.sessao, tipo: "sessao", titulo: "Sessão pública", publica: true, blocos: doc(par(txt("x"))), corpo: "x" },
    { ...base, id: id.carta, tipo: "handout", titulo: "Carta para Kestrel", publica: false, handout: { pele: "papel", aj: {}, f: {}, doc: [{ k: "p", x: "Queime esta carta." }] } },
  ]);
  if (r.error) throw new Error(`Falha ao criar páginas: ${r.error.message}`);
  const { anon: anonN } = await sessaoDe(narrador.email, narrador.senha);
  const ent = await anonN.rpc("narrativa_entregar_handout", { p_entry: id.carta, p_modo: "entregue", p_personagens: [pjId], p_grupo: false });
  if (ent.error) throw new Error(`Falha ao entregar: ${ent.error.message}`);
  registrar("0 (fixture: lugares, PN privado, anotação, sessão pública e handout entregue)", true, `campanha=${campaignId}`);

  const fechar: (() => Promise<void>)[] = [];
  try {
    // 10 (antes: a primeira cena nasce quando o narrador entra). O narrador vê o espelho.
    {
      const { page: pn, close: fn } = await contextoDe(narrador.email, narrador.senha);
      fechar.push(fn);
      await pn.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
      await pn.waitForSelector(".rv-ferramentas", { timeout: 30000 });
      await expandirPainelDaSessao(pn);
      await pn.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 60000 }).catch(() => undefined);
      await abrirAba(pn);
      const nomes = (await pn.locator('[data-testid="arquivo-item"] .arq-nome').allTextContents()).map((n) => n.trim().toLowerCase());
      const meta = await item(pn, "Carta para Kestrel").locator(".arq-meta-t").textContent();
      const selos = await pn.locator('[data-testid="arquivo-novo"], [data-testid="painel-aba-arquivo-novos"]').count();
      const esperado = ["carta para kestrel", "porto cinza", "armazém 7", "rumores do cais"];
      registrar("10 (narrador: entregues e públicas, com quem tem, sem privada, sessão nem selos)",
        JSON.stringify(nomes) === JSON.stringify(esperado) && /Maru/.test(meta ?? "") && selos === 0,
        `itens=${JSON.stringify(nomes)}, meta=${meta}, selos=${selos}`);
      await pn.locator('[data-testid="arquivo-abrir-organizador"]').click();
      const janela = await pn.waitForSelector('[data-testid="painel-janela-organizador"]', { timeout: 30000 }).then(() => true).catch(() => false);
      await cap(pn, "organizador");
      registrar("12 (o botão da aba abre o Organizador)", janela, `abriu=${janela}`);
      await pn.reload({ waitUntil: "networkidle" });
      await abrirAba(pn);
      await item(pn, "Carta para Kestrel").click();
      const abriu = await pn.waitForSelector('[data-testid="handout-na-tela"]', { timeout: 15000 }).then(() => true).catch(() => false);
      await cap(pn, "narrador");
      registrar("11 (narrador abre o handout no leitor da mesa)", abriu, `abriu=${abriu}`);

      // 13 e 14. Botão direito: o menu do Organizador na linha da aba.
      // A página da Maru nasceu sozinha quando o Organizador abriu, no passo 12.
      const ctx = pn.locator('[data-testid="organizador-ctx"]');
      const rotulos = async () => (await ctx.locator(".og-mi-t").allTextContents()).join(" | ");
      await pn.reload({ waitUntil: "domcontentloaded" });
      await pn.waitForSelector(".rv-ferramentas", { timeout: 60000 });
      await pn.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 60000 }).catch(() => undefined);
      await abrirAba(pn);
      await pn.locator('[data-testid="arquivo-item"] .arq-nome', { hasText: /^Maru$/ }).click({ button: "right" });
      const menuFicha = await rotulos();
      await cap(pn, "ctx-pagina");
      await pn.keyboard.press("Escape");
      const fechouCtx = (await ctx.count()) === 0;
      await item(pn, "Porto Cinza").click({ button: "right" });
      const menuLugar = await rotulos();
      await pn.locator('[data-testid="arquivo-ctx-organizador"]').click();
      const foiAoLugar = await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Porto Cinza", null, { timeout: 30000 }).then(() => true).catch(() => false);
      registrar("13 (botão direito na página: Abrir, ficha e Organizador; Esc fecha)",
        menuFicha === "Abrir | Abrir ficha | Abrir no Organizador" && menuLugar === "Abrir | Abrir no Organizador" && fechouCtx && foiAoLugar,
        `ficha="${menuFicha}", lugar="${menuLugar}", Esc fechou=${fechouCtx}, abriu a página=${foiAoLugar}`);
      await admin.from("campaign_narrative_entries").update({ publica: false }).eq("campaign_id", campaignId).eq("tipo", "npc");

      await pn.reload({ waitUntil: "domcontentloaded" });
      await pn.waitForSelector(".rv-ferramentas", { timeout: 60000 });
      await pn.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 60000 }).catch(() => undefined);
      await abrirAba(pn);
      await item(pn, "Carta para Kestrel").click({ button: "right" });
      const menuHandout = await rotulos();
      await cap(pn, "ctx-handout");
      await pn.locator('[data-testid="arquivo-ctx-mostrar"]').click();
      const mostrar = await pn.waitForSelector('[data-testid="organizador-mostrar-agora"]', { timeout: 30000 }).then(() => true).catch(() => false);
      registrar("14 (botão direito no handout: entrega direto da aba)",
        menuHandout === "Abrir | Abrir no Organizador | Mostrar ao grupo… | Entregar a personagens… | Colocar no mapa" && mostrar, `menu="${menuHandout}", mostrar=${mostrar}`);
    }
    const { page: pj, close } = await contextoDe(jogador.email, jogador.senha);
    fechar.push(close);
    await pj.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
    await pj.waitForSelector(".rv-ferramentas", { timeout: 30000 });
    const cortinaSaiu = await pj.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 60000 }).then(() => true).catch(() => false);
    if (!cortinaSaiu) registrar("C (a cortina de entrada sai)", false, "a cortina continuou na tela após 60 s");

    // 1. Aba com selo de novos; a lista só tem o que ela lê, sem Sessões.
    {
      await expandirPainelDaSessao(pj);
      const selo = await pj.waitForSelector('[data-testid="painel-aba-arquivo-novos"]', { timeout: 20000 }).then((e) => e.textContent()).catch(() => null);
      await abrirAba(pj);
      const nomes = await pj.locator('[data-testid="arquivo-item"] .arq-nome').allTextContents();
      const grupos = await pj.locator(".arq-grupo").allTextContents();
      const esperado = ["Carta para Kestrel", "Porto Cinza", "Armazém 7", "Rumores do cais"];
      registrar("1 (lista: handout e páginas públicas, em grupos, sem privada nem sessão; selo de novos)",
        selo === "4" && JSON.stringify(nomes.map((n) => n.trim().toLowerCase())) === JSON.stringify(esperado.map((n) => n.toLowerCase()))
          && JSON.stringify(grupos.map((g) => g.trim())) === '["Handouts","Lugares","Anotações"]',
        `selo=${selo}, itens=${JSON.stringify(nomes)}, grupos=${JSON.stringify(grupos)}`);
      const recuo = await item(pj, "Armazém 7").evaluate((e) => getComputedStyle(e).paddingLeft);
      registrar("2 (Armazém 7 aparece dentro de Porto Cinza, recuado)", recuo === "28px", `recuo=${recuo}`);
      await cap(pj, "lista");
      await item(pj, "Porto Cinza").click({ button: "right" });
      const menuJogador = (await pj.locator('[data-testid="organizador-ctx"] .og-mi-t').allTextContents()).join(" | ");
      await pj.keyboard.press("Escape");
      registrar("15 (a jogadora só tem Abrir no botão direito)", menuJogador === "Abrir", `menu="${menuJogador}"`);
    }

    // 3. Busca no texto, sem acento.
    {
      await pj.locator('[data-testid="arquivo-busca"]').fill("CONTRABANDEADA");
      const nomes = await pj.locator('[data-testid="arquivo-item"] .arq-nome').allTextContents();
      await pj.locator('[data-testid="arquivo-busca"]').fill("armazem");
      const nomes2 = await pj.locator('[data-testid="arquivo-item"] .arq-nome').allTextContents();
      await pj.locator('[data-testid="arquivo-busca"]').fill("");
      registrar("3 (busca no texto e sem acento)", nomes.length === 1 && /rumores/i.test(nomes[0]) && nomes2.length === 1 && /armaz/i.test(nomes2[0]), `${JSON.stringify(nomes)} / ${JSON.stringify(nomes2)}`);
    }

    // 4. Página: menção legível é link; privada é texto.
    {
      await item(pj, "Porto Cinza").click();
      await pj.waitForSelector(`${leitura}[data-id="${id.porto}"]`, { timeout: 15000 });
      const links = await pj.locator(`${leitura} [data-testid="arquivo-mencao"]`).allTextContents();
      const textos = await pj.locator(`${leitura} [data-testid="arquivo-mencao-texto"]`).allTextContents();
      const chips = await pj.locator(`${leitura} .arq-chip`).allTextContents();
      registrar("4 (menção legível vira link, privada vira texto; Lugares aqui dentro)",
        JSON.stringify(links) === '["Armazém 7"]' && JSON.stringify(textos) === '["Vesna Okafor"]' && chips.length === 1,
        `links=${JSON.stringify(links)}, texto=${JSON.stringify(textos)}, dentro=${JSON.stringify(chips)}`);
      await cap(pj, "porto");
      const icone = await pj.locator(`${leitura} .arq-destaque > svg`).getAttribute("aria-label");
      registrar("16 (o Destaque mostra o ícone escolhido)", icone === "Segredo", `ícone=${icone}`);

      await pj.locator(`${leitura} [data-testid="arquivo-mencao"]`).first().click();
      await pj.waitForSelector(`${leitura}[data-id="${id.armazem}"]`, { timeout: 15000 });
      const em = await pj.locator(`${leitura} [data-testid="arquivo-mencionada-em"] .arq-nome`).allTextContents();
      registrar("5 (link abre a página; Mencionada em só com o que ela lê)", em.length === 2 && em.some((x) => /porto/i.test(x)) && em.some((x) => /rumores/i.test(x)), `mencionada em=${JSON.stringify(em)}`);

      await pj.keyboard.press("Escape");
      const fechou = await pj.waitForSelector(leitura, { state: "detached", timeout: 5000 }).then(() => true).catch(() => false);
      const novos = await pj.locator('[data-testid="painel-aba-arquivo-novos"]').textContent().catch(() => null);
      registrar("6 (Esc fecha; o que foi aberto deixa de ser novo)", fechou && novos === "2", `fechou=${fechou}, selo=${novos}`);
    }

    // 7. O narrador edita: Mudou na lista e trecho marcado; some ao reabrir.
    {
      const { data: atual } = await admin.from("campaign_narrative_entries").select("versao").eq("id", id.porto).single();
      await admin.from("campaign_narrative_entries").update({
        blocos: doc(...(portoBlocos.content as unknown[]), par(txt("A rua dos fundos tem barreira nova."))), versao: (atual!.versao as number) + 1,
      }).eq("id", id.porto);
      await pj.locator('[data-testid="painel-aba-chat"]').click();
      await abrirAba(pj);
      await pj.waitForSelector('[data-testid="arquivo-mudou"]', { timeout: 15000 });
      const mudou = await item(pj, "Porto Cinza").locator('[data-testid="arquivo-mudou"]').count();
      await item(pj, "Porto Cinza").click();
      await pj.waitForSelector(`${leitura}[data-id="${id.porto}"]`, { timeout: 15000 });
      const faixa = await pj.locator('[data-testid="arquivo-faixa-mudou"]').count();
      const marcados = await pj.locator(`${leitura} [data-alterado]`).allTextContents();
      await cap(pj, "mudou");
      await pj.keyboard.press("Escape");
      await item(pj, "Porto Cinza").click();
      await pj.waitForSelector(`${leitura}[data-id="${id.porto}"]`, { timeout: 15000 });
      const faixa2 = await pj.locator('[data-testid="arquivo-faixa-mudou"]').count();
      const semMarca = await item(pj, "Porto Cinza").locator('[data-testid="arquivo-mudou"]').count();
      await pj.keyboard.press("Escape");
      registrar("7 (Mudou na lista, faixa e só o parágrafo novo marcado; some depois de ler)",
        mudou === 1 && faixa === 1 && marcados.length === 1 && /barreira/.test(marcados[0]) && faixa2 === 0 && semMarca === 0,
        `mudou=${mudou}, faixa=${faixa}, marcados=${JSON.stringify(marcados)}, depois faixa=${faixa2}, marca=${semMarca}`);
    }

    // 8. Tornar privada tira da lista.
    {
      await admin.from("campaign_narrative_entries").update({ publica: false }).eq("id", id.rumores);
      await pj.locator('[data-testid="painel-aba-chat"]').click();
      await abrirAba(pj);
      await pj.waitForFunction(() => ![...document.querySelectorAll('[data-testid="arquivo-item"]')].some((e) => /rumores/i.test(e.textContent ?? "")), null, { timeout: 15000 }).catch(() => undefined);
      const ainda = await item(pj, "Rumores do cais").count();
      registrar("8 (página que vira Privada sai da lista)", ainda === 0, `ainda na lista=${ainda}`);
    }

    // 9. Handout abre no leitor da mesa.
    {
      await item(pj, "Carta para Kestrel").click();
      const abriu = await pj.waitForSelector('[data-testid="handout-na-tela"]', { timeout: 15000 }).then(() => true).catch(() => false);
      await cap(pj, "handout");
      await pj.keyboard.press("Escape");
      registrar("9 (handout abre no leitor de handouts da mesa)", abriu, `abriu=${abriu}`);
    }

  } finally {
    for (const f of fechar) await f();
  }
}

try {
  await main();
} catch (e) {
  registrar("E (execução)", false, e instanceof Error ? e.message : String(e));
} finally {
  await limpar();
  console.log(`\n${passou} ok, ${falhou} falha(s)`);
  process.exit(falhou > 0 ? 1 : 0);
}
