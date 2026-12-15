/**
 * Organizador da campanha (fase 1 do porte) em navegador real:
 * três colunas, listas vazias, criar e salvar sozinho, páginas dentro
 * de páginas, busca no menu e em tudo (sem acento), visibilidade,
 * fixar, "Preparar próxima sessão", lixeira (restaurar e excluir de
 * vez) e a faixa de conflito entre abas.
 *
 * Uso: npx tsx tests/e2e/check-organizador-live.ts [--captura]
 * (servidor dev já rodando em localhost:3000).
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { personagemV12 } from "../fixtures/personagemV12";
import { importarMarkdown } from "../../src/app/mesas/[campaignId]/vtt/_painel/janelas/organizador/markdown";

loadDotenv({ path: ".env.local" });
function requireEnv(nome: string): string {
  const v = process.env[nome];
  if (!v) { console.error(`Variável de ambiente ausente: ${nome}`); process.exit(1); }
  return v;
}
const supabaseUrl = requireEnv("SUPABASE_URL");
const anonKey = requireEnv("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

let passou = 0, falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe: string) {
  if (ok) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const criados = { usuarios: [] as string[], campanhas: [] as string[], imagens: [] as string[] };
async function criarConta(prefixo: string, nome: string) {
  const email = `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { display_name: nome },
  });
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
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE_URL });
  await context.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: session.access_token, refresh_token: session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  }]);
  return { page: await context.newPage(), context, close: () => browser.close() };
}

async function abrirMenu(page: Page) {
  if (await page.locator(".rv-menu-mesa").count() === 0) {
    await page.locator('[data-testid="vtt-menu-mesa-btn"]').click();
  }
  await page.waitForSelector(".rv-menu-mesa", { timeout: 10000 });
}
async function abrirOrganizador(page: Page) {
  await abrirMenu(page);
  await page.locator(".rv-menu-mesa-item", { hasText: "Organizador" }).first().click();
  await page.waitForSelector('[data-testid="painel-janela-organizador"] .og-trilha', { timeout: 15000 });
}
const J = '[data-testid="painel-janela-organizador"]';
const itens = (page: Page) => page.locator(`${J} [data-testid="organizador-item"]`);
const menu = (page: Page, id: string) => page.locator(`[data-testid="organizador-menu-${id}"]`).click();
async function esperarSalvo(page: Page) {
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="organizador-salvo"]')?.textContent?.trim() === "Salvo", null, { timeout: 15000 });
}
async function entradas(campaignId: string, filtro: Record<string, unknown> = {}) {
  let q = admin.from("campaign_narrative_entries").select("id,tipo,titulo,corpo,blocos,parent_id,publica,fixada_em,excluida_em,versao").eq("campaign_id", campaignId);
  for (const [k, v] of Object.entries(filtro)) q = v === null ? q.is(k, null) : q.eq(k, v as string);
  const { data } = await q;
  return data ?? [];
}

/** JSON com as chaves em ordem: o jsonb do banco reordena as chaves. */
const canonico = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

/** A gravação é assíncrona: espera o banco refletir a ação (até 10 s). */
async function ate(cond: () => Promise<boolean>) {
  for (let i = 0; i < 40; i++) { if (await cond()) return; await new Promise((r) => setTimeout(r, 250)); }
}

const CAPTURA = process.argv.includes("--captura");
async function cap(page: Page, nome: string) {
  if (!CAPTURA) return;
  await page.waitForTimeout(350);
  await page.locator(J).screenshot({ path: `/tmp/organizador-${nome}.png` });
}

async function limpar() {
  for (const cid of criados.campanhas) {
    await admin.from("vtt_handout_pinos").delete().eq("campaign_id", cid);
    await admin.from("campaign_handout_posse").delete().eq("campaign_id", cid);
    await admin.from("campaign_handout_entregas").delete().eq("campaign_id", cid);
    await admin.from("campaign_narrative_entries").delete().eq("campaign_id", cid);
    await admin.from("character_controllers").delete().eq("campaign_id", cid);
    await admin.from("characters").delete().eq("campaign_id", cid);
    const { data: assets } = await admin.from("vtt_image_assets").select("id,storage_path").eq("campaign_id", cid);
    if (assets?.length) {
      await admin.storage.from("vtt-imagens").remove(assets.map((a) => a.storage_path as string));
      await admin.from("vtt_image_upload_reservations").delete().eq("campaign_id", cid);
      await admin.from("vtt_image_assets").delete().eq("campaign_id", cid);
      await admin.from("vtt_campaign_storage_usage").delete().eq("campaign_id", cid);
    }
    await admin.from("campaign_narrative_prefs").delete().eq("campaign_id", cid);
    await admin.from("campaign_session_heartbeats").delete().eq("campaign_id", cid);
    await admin.from("campaign_online_sessions").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("campaign_members").delete().eq("campaign_id", cid);
    await admin.from("campaigns").delete().eq("id", cid);
  }
  for (const uid of criados.usuarios) await admin.auth.admin.deleteUser(uid);
  registrar("L (limpeza de fixtures)", true, `${criados.usuarios.length} usuário(s), ${criados.campanhas.length} campanha(s)`);
}

async function main() {
  const narrador = await criarConta("check-org-narrador", "Narrador Org");
  const jogador = await criarConta("check-org-jogador", "Jogadora Org");
  const campaignId = randomUUID();
  const { error } = await admin.from("campaigns").insert({ id: campaignId, name: "Mesa do organizador", owner_id: narrador.id });
  if (error) throw new Error(`Falha ao criar campanha: ${error.message}`);
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({
    campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active", origem: "fixture_org",
  });
  registrar("0 (fixture: campanha com narrador e uma jogadora)", true, `campanha=${campaignId}`);

  const fechar: (() => Promise<void>)[] = [];
  try {
    const { page: pn, context: cn, close: fn } = await contextoDe(narrador.email, narrador.senha);
    fechar.push(fn);
    await pn.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
    await pn.waitForSelector(".rv-ferramentas", { timeout: 20000 });

    // 1. Nomes que não se confundem no menu da mesa.
    {
      await abrirMenu(pn);
      const texto = (await pn.locator(".rv-menu-mesa").textContent()) ?? "";
      registrar("1 (Organizador e Regras da campanha com nomes distintos)",
        texto.includes("Organizador") && texto.includes("Regras da campanha"), `menu ok`);
    }

    // 2. Três colunas e lista vazia com o texto da prancheta E7-1.
    {
      await abrirOrganizador(pn);
      const colunas = await pn.locator(`${J} .og-corpo`).evaluate((el) => getComputedStyle(el).gridTemplateColumns);
      const chanfro = await pn.locator(J).evaluate((el) => getComputedStyle(el).clipPath);
      await menu(pn, "anotacao");
      const vazio = (await pn.locator('[data-testid="organizador-vazio"]').textContent()) ?? "";
      await cap(pn, "vazio");
      registrar("2 (três colunas chanfradas; lista vazia explica o vazio)",
        colunas.startsWith("232px 320px") && chanfro.startsWith("polygon") && vazio.includes("Nenhuma anotação"),
        `colunas="${colunas}", chanfro=${chanfro.startsWith("polygon")}, vazio ok=${vazio.includes("Nenhuma anotação")}`);
    }

    // 3. Criar um lugar: nasce Privado e salva sozinho.
    let beldran = "";
    {
      await menu(pn, "lugar");
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.waitForSelector('[data-testid="organizador-titulo"]', { timeout: 10000 });
      await pn.locator('[data-testid="organizador-titulo"]').fill("Beldran");
      await pn.locator('[data-testid="organizador-texto"]').fill("Neblina de óleo sobre o porto.");
      await esperarSalvo(pn);
      const [e] = await entradas(campaignId, { tipo: "lugar" });
      beldran = e?.id ?? "";
      registrar("3 (cria Privado e salva sozinho)",
        e?.titulo === "Beldran" && e.corpo?.includes("Neblina") && e.publica === false && e.versao > 1,
        `titulo=${e?.titulo}, publica=${e?.publica}, versao=${e?.versao}`);
    }

    // 4. Página dentro de página.
    {
      await pn.locator(".og-novo-dentro").click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "", null, { timeout: 10000 });
      await pn.locator('[data-testid="organizador-titulo"]').fill("Distrito Portuário");
      await esperarSalvo(pn);
      const filho = (await entradas(campaignId, { tipo: "lugar" })).find((x) => x.titulo === "Distrito Portuário");
      const caminho = (await pn.locator(".og-caminho").textContent()) ?? "";
      registrar("4 (cria lugar dentro de outro e mostra o caminho)",
        filho?.parent_id === beldran && caminho.includes("Beldran"), `parent ok=${filho?.parent_id === beldran}, caminho="${caminho}"`);
    }

    // 5. Busca do menu pelo texto.
    {
      await pn.locator(".og-busca-menu input").fill("neblina");
      await pn.waitForFunction(() => document.querySelectorAll('[data-testid="organizador-item"]').length === 1, null, { timeout: 10000 });
      const achado = (await itens(pn).first().textContent()) ?? "";
      await pn.locator(".og-busca-menu input").fill("");
      registrar("5 (busca do menu acha pelo texto)", achado.includes("Beldran"), `achou "${achado.trim().slice(0, 30)}"`);
    }

    // 6. Busca em tudo sem acento; 7. sem resultado oferece criar.
    {
      await pn.locator('[data-testid="organizador-busca"]').fill("distrito portuario");
      await pn.waitForSelector(".og-res", { timeout: 10000 });
      const res = (await pn.locator(".og-res").first().textContent()) ?? "";
      registrar("6 (busca em tudo ignora acento)", res.includes("Distrito Portuário"), `"${res.trim()}"`);

      await pn.locator('[data-testid="organizador-busca"]').fill("karsa");
      await pn.waitForSelector(".og-drop-novo", { timeout: 10000 });
      await cap(pn, "busca");
      await pn.locator(".og-chip", { hasText: "Anotações" }).click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Karsa", null, { timeout: 10000 });
      const [nota] = await entradas(campaignId, { tipo: "anotacao" });
      registrar("7 (busca sem resultado cria a página no menu escolhido)", nota?.titulo === "Karsa", `titulo=${nota?.titulo}`);
    }

    // 8. Visibilidade: Pública para a mesa; a jogadora lê só ela.
    {
      await pn.locator('[data-testid="organizador-visibilidade"]').click();
      await pn.locator(".og-ovl .og-mi", { hasText: "Pública" }).click();
      await pn.waitForFunction(() => /Pública/.test(document.querySelector('[data-testid="organizador-visibilidade"]')?.textContent ?? ""), null, { timeout: 10000 });
      await ate(async () => (await entradas(campaignId, { tipo: "anotacao" }))[0]?.publica === true);
      await cap(pn, "visibilidade");
      await pn.keyboard.press("Escape");
      const { anon } = await sessaoDe(jogador.email, jogador.senha);
      const { data: vistas } = await anon.from("campaign_narrative_entries").select("titulo").eq("campaign_id", campaignId);
      const janelaAberta = await pn.locator(J).count();
      registrar("8 (Pública: a jogadora lê só a página pública; Esc fecha só o popover)",
        vistas?.length === 1 && vistas[0].titulo === "Karsa" && janelaAberta === 1,
        `jogadora vê ${JSON.stringify(vistas?.map((v) => v.titulo))}, janela aberta=${janelaAberta === 1}`);
    }

    // 9. Fixar no topo.
    {
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator(".og-mi", { hasText: "Fixar no topo" }).click();
      await pn.waitForSelector(`${J} .og-grupo:has-text("Fixadas")`, { timeout: 10000 });
      await ate(async () => !!(await entradas(campaignId, { tipo: "anotacao" }))[0]?.fixada_em);
      const [nota] = await entradas(campaignId, { tipo: "anotacao" });
      registrar("9 (fixar grava e mostra o grupo Fixadas)", !!nota?.fixada_em, `fixada_em=${!!nota?.fixada_em}`);
    }

    // 10. Preparar próxima sessão.
    {
      await pn.locator('[data-testid="organizador-preparar"]').click();
      await pn.waitForFunction(() => /Preparo — Sessão \d+/.test((document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value ?? ""), null, { timeout: 10000 });
      const prep = (await entradas(campaignId, { tipo: "anotacao" })).find((x) => x.titulo?.startsWith("Preparo"));
      await pn.locator('[data-testid="organizador-preparar"]').click();
      await pn.waitForTimeout(800);
      const preps = (await entradas(campaignId, { tipo: "anotacao" })).filter((x) => x.titulo?.startsWith("Preparo"));
      registrar("10 (Preparar próxima sessão abre o preparo sem duplicar)", !!prep && preps.length === 1, `"${prep?.titulo}", ${preps.length} preparo(s)`);
    }

    // ── Fase 2: editor de blocos (na página do preparo, aberta no 10) ──
    const preparo = async () => (await entradas(campaignId, { tipo: "anotacao" })).find((x) => x.titulo?.startsWith("Preparo"));
    const blocosDe = async () => {
      const { data } = await admin.from("campaign_narrative_entries").select("blocos").eq("id", (await preparo())!.id).single();
      return JSON.stringify(data?.blocos ?? null);
    };
    const ed = pn.locator('[data-testid="organizador-texto"]');

    // 17. Atalhos de começo de linha viram blocos.
    {
      await ed.click();
      await pn.keyboard.type("## Abertura");
      await pn.keyboard.press("Enter");
      await pn.keyboard.type("- vigia");
      await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter");
      await pn.keyboard.type("[] montar a cena");
      await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter");
      await pn.keyboard.type("> Ninguém sai das docas.");
      await esperarSalvo(pn);
      const b = await blocosDe();
      registrar("17 (atalhos: ##, -, [] e > viram título, lista, tarefa e citação)",
        b.includes('"level":2') && b.includes("bulletList") && b.includes("taskList") && b.includes("blockquote"),
        `h2=${b.includes('"level":2')}, lista=${b.includes("bulletList")}, tarefa=${b.includes("taskList")}, citação=${b.includes("blockquote")}`);
    }

    // 18. Menu / filtra por apelido e insere com o teclado.
    {
      await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter");
      await pn.keyboard.type("/tab");
      await pn.waitForSelector(".og-ed-barra", { timeout: 5000 });
      const primeiro = (await pn.locator(".og-ed-barra .og-mi").first().textContent()) ?? "";
      await cap(pn, "barra");
      await pn.keyboard.press("Enter");
      await pn.waitForSelector(".og-ed table", { timeout: 5000 });
      await pn.keyboard.type("Personagem");
      await esperarSalvo(pn);
      const b = await blocosDe();
      registrar("18 (o / filtra por apelido e o Enter insere a tabela 3×3 com cabeçalho)",
        primeiro.includes("Tabela") && b.includes('"tableHeader"') && (b.match(/"tableRow"/g) ?? []).length === 3,
        `primeiro="${primeiro.trim().slice(0, 20)}", linhas=${(b.match(/"tableRow"/g) ?? []).length}`);
    }

    // 19. Recolher nasce fechado; listas param no 3º nível.
    {
      await pn.locator(".og-ed table").last().evaluate((t) => t.scrollIntoView());
      await pn.keyboard.press("Control+End").catch(() => {});
      await ed.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); (el as HTMLElement).focus(); });
      await pn.keyboard.press("Enter");
      await pn.keyboard.type("/recolher");
      await pn.waitForSelector(".og-ed-barra", { timeout: 5000 });
      await pn.keyboard.press("Enter");
      await pn.waitForSelector(".og-ed .og-ed-recolher", { timeout: 5000 });
      const fechado = await pn.locator(".og-ed .og-ed-recolher").last().evaluate((el) => !el.classList.contains("is-open"));
      await ed.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); (el as HTMLElement).focus(); });
      await pn.keyboard.press("Enter");
      await pn.keyboard.type("- um");
      for (const t of ["dois", "tres", "quatro"]) { await pn.keyboard.press("Enter"); await pn.keyboard.press("Tab"); await pn.keyboard.type(t); }
      const prof = await ed.evaluate((el) => {
        let max = 0;
        el.querySelectorAll("li").forEach((li) => { let d = 0; let n: Element | null = li; while (n && n !== el) { if (n.tagName === "UL" || n.tagName === "OL") d++; n = n.parentElement; } max = Math.max(max, d); });
        return max;
      });
      await esperarSalvo(pn);
      registrar("19 (Recolher nasce fechado; Tab aninha só até 3 níveis)", fechado && prof === 3, `fechado=${fechado}, níveis=${prof}`);
    }

    // 20. Negrito pela barrinha de seleção.
    {
      await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter"); await pn.keyboard.press("Enter");
      await pn.keyboard.type("palavra forte");
      await pn.keyboard.down("Shift");
      for (let i = 0; i < 5; i++) await pn.keyboard.press("ArrowLeft");
      await pn.keyboard.up("Shift");
      await pn.waitForSelector(".og-ed-bolha", { state: "visible", timeout: 5000 });
      await cap(pn, "bolha");
      await pn.locator('.og-ed-bolha [aria-label="Negrito"]').click();
      await esperarSalvo(pn);
      const b = await blocosDe();
      registrar("20 (a barrinha aplica negrito)", b.includes('"bold"'), `negrito=${b.includes('"bold"')}`);
    }

    // 21. Imagem pelo / : sobe, aparece e conta como uso do arquivo.
    {
      await ed.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); (el as HTMLElement).focus(); });
      await pn.keyboard.press("Enter");
      const png = await pn.screenshot({ clip: { x: 0, y: 0, width: 64, height: 48 } });
      const escolha = pn.waitForEvent("filechooser", { timeout: 8000 });
      await pn.keyboard.type("/img");
      await pn.waitForSelector(".og-ed-barra", { timeout: 5000 });
      await pn.keyboard.press("Enter");
      const fc = await escolha;
      await fc.setFiles({ name: "planta.png", mimeType: "image/png", buffer: png });
      await pn.waitForSelector(".og-ed-imagem img", { timeout: 20000 });
      await esperarSalvo(pn);
      const b = await blocosDe();
      const assetId = b.match(/"assetId":"([0-9a-f-]{36})"/)?.[1] ?? null;
      registrar("21 (imagem entra pelo /, sobe para a campanha e aparece)", !!assetId, `assetId=${assetId}`);
      if (assetId) criados.imagens.push(assetId);
    }

    // 22. Sem conexão: continua editável, guarda no aparelho e sobe quando volta.
    {
      await ed.evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); (el as HTMLElement).focus(); });
      await cn.setOffline(true);
      await pn.keyboard.press("Enter");
      await pn.keyboard.type("Escrito sem rede.");
      await pn.waitForFunction(() => /Sem conexão/.test(document.querySelector('[data-testid="organizador-salvo"]')?.textContent ?? ""), null, { timeout: 10000 });
      const marcas = await pn.locator(".og-pg[data-offline] .og-nao-salvo").count();
      const guardado = await pn.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("og-rascunho:") && (localStorage.getItem(k) ?? "").includes("Escrito sem rede.")));
      await cap(pn, "offline");
      await cn.setOffline(false);
      await pn.evaluate(() => window.dispatchEvent(new Event("online")));
      await esperarSalvo(pn);
      const p = await preparo();
      registrar("22 (sem conexão guarda no aparelho, marca os blocos e sobe quando volta)",
        marcas > 0 && guardado && !!p?.corpo?.includes("Escrito sem rede."), `marcas=${marcas}, guardado=${guardado}, subiu=${!!p?.corpo?.includes("Escrito sem rede.")}`);
    }

    // 11. Excluir leva as de dentro; a lixeira mostra uma linha só.
    {
      await menu(pn, "lugar");
      await itens(pn).filter({ hasText: "Beldran" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Beldran", null, { timeout: 10000 });
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-excluir"]').click();
      await pn.waitForSelector(".og-toast", { timeout: 10000 });
      const naLixeira = (await entradas(campaignId, { tipo: "lugar" })).filter((x) => x.excluida_em).length;
      await pn.locator('[data-testid="organizador-abrir-lixeira"]').click();
      await pn.waitForSelector('[data-testid="organizador-lixeira"] .og-row', { timeout: 10000 });
      const linhas = await pn.locator('[data-testid="organizador-lixeira"] .og-row').count();
      const efeitos = (await pn.locator(".og-ul").textContent()) ?? "";
      await cap(pn, "lixeira");
      registrar("11 (excluir manda a página e a de dentro para a lixeira)",
        naLixeira === 2 && linhas === 1 && /dentro volta junto/.test(efeitos), `excluídas=${naLixeira}, linhas=${linhas}`);
    }

    // 12. Restaurar devolve as duas.
    {
      await pn.locator('[data-testid="organizador-restaurar"]').click();
      await pn.waitForSelector(".og-vz-lix", { timeout: 10000 });
      const vivas = (await entradas(campaignId, { tipo: "lugar", excluida_em: null })).length;
      registrar("12 (restaurar devolve a página e a de dentro)", vivas === 2, `vivas=${vivas}`);
      await pn.locator('[aria-label="Sair da lixeira"]').click();
    }

    // 13. Conflito entre abas: outra aba salvou antes.
    {
      await itens(pn).filter({ hasText: "Beldran" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Beldran", null, { timeout: 10000 });
      await admin.from("campaign_narrative_entries").update({
        corpo: "Escrito em outra aba.",
        blocos: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Escrito em outra aba." }] }] },
      }).eq("id", beldran);
      await pn.locator('[data-testid="organizador-texto"]').click();
      await pn.keyboard.type(" Escrito aqui.");
      await pn.waitForSelector(".og-faixa", { timeout: 10000 });
      const [e] = (await entradas(campaignId, { tipo: "lugar" })).filter((x) => x.id === beldran);
      await pn.locator(".og-faixa button", { hasText: "Recarregar" }).click();
      await pn.waitForSelector(".og-faixa", { state: "detached", timeout: 10000 });
      const texto = ((await pn.locator('[data-testid="organizador-texto"]').textContent()) ?? "").trim();
      registrar("13 (conflito: não grava por cima, mostra a faixa e recarrega)",
        e?.corpo === "Escrito em outra aba." && texto === "Escrito em outra aba.", `banco="${e?.corpo}", tela="${texto}"`);
    }

    if (process.argv.includes("--captura")) {
      await pn.locator(J).screenshot({ path: "/tmp/organizador.png" });
      console.log("captura: /tmp/organizador.png");
    }

    // ── Fase 3: Markdown (importar com relatório, exportar página e menu) ──
    {
      await menu(pn, "anotacao");
      const md1 = "# Porto Cinza\n\nFala com [[Ninguém Daqui]] e **Varek**.\n\n- [ ] pendente\n- [x] feito\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n![mapa](mapa.png)\n";
      const md2 = "## Rumores\n\n1. um\n2. dois\n";
      const escolha = pn.waitForEvent("filechooser");
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-importar"]').click();
      await (await escolha).setFiles([
        { name: "Porto Cinza.md", mimeType: "text/markdown", buffer: Buffer.from(md1) },
        { name: "Rumores.md", mimeType: "text/markdown", buffer: Buffer.from(md2) },
        { name: "mapa.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") },
      ]);
      const rel = pn.locator('[data-testid="organizador-relatorio"]');
      await rel.waitFor({ timeout: 15000 });
      const t = (await rel.textContent()) ?? "";
      const porto = (await entradas(campaignId, { tipo: "anotacao" })).find((x) => x.titulo === "Porto Cinza");
      const b = JSON.stringify(porto?.blocos ?? {});
      registrar("23 (importar: relatório com o que entrou, menções, imagens e recusados)",
        t.includes("2 páginas em Anotações") && t.includes("[[Ninguém Daqui]]") && t.includes("mapa.png") && t.includes("Não é .md")
          && b.includes('"level":1') && b.includes('"checked":true') && b.includes('"tableHeader"') && b.includes('"imagem"'),
        `relatorio="${t.slice(0, 120)}", blocos=${b.length}`);
      if (CAPTURA) await cap(pn, "relatorio");
      const grupo = ((await pn.locator(".og-grupo", { hasText: "Importadas agora" }).count()) > 0)
        && ((await itens(pn).filter({ hasText: "Importada · 2 avisos" }).count()) === 1);
      registrar("24 (a lista mostra as importadas no topo, com os avisos)", grupo, `grupo=${grupo}`);

      await rel.locator(".og-rel-a", { hasText: "Abrir" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Porto Cinza", null, { timeout: 10000 });
      const baixa = pn.waitForEvent("download");
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-exportar"]').click();
      const d = await baixa;
      const texto = readFileSync((await d.path())!, "utf8");
      const volta = importarMarkdown(texto).doc;
      registrar("25 (exportar a página e importar de volta dá o mesmo documento)",
        d.suggestedFilename() === "Porto Cinza.md" && canonico(volta) === canonico(porto?.blocos),
        `arquivo=${d.suggestedFilename()}`);

      const baixaZip = pn.waitForEvent("download");
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-exportar-menu"]').click();
      const z = await baixaZip;
      const nomes = Object.keys(unzipSync(readFileSync((await z.path())!)));
      registrar("26 (exportar o menu baixa um .zip com uma página por arquivo)",
        z.suggestedFilename() === "Anotações.zip" && nomes.includes("Porto Cinza.md") && nomes.includes("Rumores.md"),
        `zip=${z.suggestedFilename()}, arquivos=${nomes.join(", ")}`);
    }

    // ── Fase 4: menções ──
    {
      const ed = pn.locator('[data-testid="organizador-texto"]');
      const abrirPorto = async () => {
        await menu(pn, "anotacao");
        await itens(pn).filter({ hasText: "Porto Cinza" }).first().click();
        await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Porto Cinza", null, { timeout: 10000 });
      };
      await abrirPorto();
      const fimDoTexto = async () => { await ed.click(); await pn.keyboard.press("Meta+ArrowDown"); await pn.keyboard.press("End"); await pn.keyboard.press("Enter"); };
      await fimDoTexto();
      await pn.keyboard.type("Mora em @portuario");
      const pop = pn.locator('[data-testid="organizador-arroba"]');
      await pop.waitFor({ timeout: 5000 });
      const primeiro = ((await pop.locator(".og-mi").first().textContent()) ?? "").trim();
      await pn.keyboard.press("Enter");
      await pn.keyboard.type("e no @beldr");
      await pop.waitFor({ timeout: 5000 });
      if (CAPTURA) await cap(pn, "arroba");
      await pn.keyboard.press("Enter");
      await esperarSalvo(pn);
      const porto = (await entradas(campaignId, { tipo: "anotacao" })).find((x) => x.titulo === "Porto Cinza");
      const b = JSON.stringify(porto?.blocos ?? {});
      registrar("27 (@ busca sem acento em todos os menus e insere a menção)",
        primeiro.startsWith("Distrito Portuário") && b.includes(`"id":"${beldran}"`) && (await ed.locator('[data-testid="organizador-mencao"]', { hasText: "Beldran" }).count()) === 1,
        `primeiro="${primeiro}"`);

      const men = ed.locator('[data-testid="organizador-mencao"]', { hasText: "Beldran" });
      await men.hover();
      const previa = ((await pn.locator('[data-testid="organizador-previa"]').textContent({ timeout: 5000 })) ?? "");
      if (CAPTURA) await cap(pn, "previa");
      await men.click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Beldran", null, { timeout: 10000 });
      const card = pn.locator('[data-testid="organizador-mencionada"]', { hasText: "Porto Cinza" });
      await card.waitFor({ timeout: 10000 });
      const trecho = (await card.textContent()) ?? "";
      if (CAPTURA) { await card.scrollIntoViewIfNeeded(); await cap(pn, "mencionada"); }
      const temVoltar = await pn.locator('[data-testid="organizador-voltar"]').isVisible();
      registrar("28 (prévia, clique abre com Voltar, e \"Mencionada em\" mostra o trecho)",
        previa.includes("Lugares") && previa.includes("Beldran") && temVoltar && trecho.includes("Mora em"),
        `previa="${previa.slice(0, 60)}", voltar=${temVoltar}, trecho="${trecho.slice(0, 80)}"`);

      // Renomear muda todas as menções.
      const titulo = pn.locator('[data-testid="organizador-titulo"]');
      await titulo.fill("Beldran Alta");
      await esperarSalvo(pn);
      await pn.locator('[data-testid="organizador-voltar"]').click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Porto Cinza", null, { timeout: 10000 });
      const renomeada = await ed.locator('[data-testid="organizador-mencao"]', { hasText: "Beldran Alta" }).count();
      registrar("29 (Voltar volta, e renomear atualiza a menção)", renomeada === 1, `etiquetas="Beldran Alta"×${renomeada}`);

      // Criar pela menção.
      await fimDoTexto();
      await pn.keyboard.type("Quem paga é @Corvo Azul");
      await pn.locator('[data-testid="organizador-criar-npc"]').click();
      await ed.locator('[data-testid="organizador-mencao"]', { hasText: "Corvo Azul" }).waitFor({ timeout: 10000 });
      await esperarSalvo(pn);
      const corvo = (await entradas(campaignId, { tipo: "npc" })).find((x) => x.titulo === "Corvo Azul");
      registrar("30 (@ com nome novo cria a página Privada em PN/PJs, com a menção no texto)",
        !!corvo && corvo.publica === false, `corvo=${!!corvo}, publica=${corvo?.publica}`);

      // Exportar sai como [[Nome]] com o nome de hoje.
      const baixa = pn.waitForEvent("download");
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-exportar"]').click();
      const md = readFileSync((await (await baixa).path())!, "utf8");
      registrar("31 (exportar: a menção sai como [[Nome]])", md.includes("[[Beldran Alta]]") && md.includes("[[Corvo Azul]]"), md.split("\n").filter((l) => l.includes("[[")).join(" | "));

      // Excluir deixa a menção apagada com o último nome.
      await menu(pn, "npc");
      await itens(pn).filter({ hasText: "Corvo Azul" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Corvo Azul", null, { timeout: 10000 });
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-excluir"]').click();
      await pn.waitForTimeout(600);
      await abrirPorto();
      const morta = await ed.locator('[data-testid="organizador-mencao"][data-morta]', { hasText: "Corvo Azul" }).count();
      registrar("32 (excluir deixa a menção apagada com o último nome)", morta === 1, `apagadas=${morta}`);

      // Cena do mapa: aparece no @ e o clique abre a cena (fecha o Organizador).
      const { data: cenasDb } = await admin.from("vtt_scenes").select("id,nome").eq("campaign_id", campaignId).limit(1);
      const cena = cenasDb?.[0];
      if (cena) {
        await fimDoTexto();
        await pn.keyboard.type(`Mapa: @${cena.nome.slice(0, 4)}`);
        await pop.waitFor({ timeout: 5000 });
        const linhaCena = pop.locator(".og-mi", { hasText: "Cena" }).first();
        const temCena = (await linhaCena.count()) > 0;
        if (temCena) await linhaCena.dispatchEvent("mousedown");
        await esperarSalvo(pn);
        await ed.locator('[data-testid="organizador-mencao"]', { hasText: cena.nome }).click();
        const fechou = await pn.waitForSelector(J, { state: "detached", timeout: 8000 }).then(() => true).catch(() => false);
        registrar("33 (cena do mapa: aparece no @ e o clique abre a cena)", temCena && fechou, `cena="${cena.nome}", fechou=${fechou}`);
        await abrirOrganizador(pn);
      } else {
        registrar("33 (cena do mapa: aparece no @ e o clique abre a cena)", false, "campanha sem cena");
      }
    }

    // 34–40. Sessões e PN/PJs (fase 5).
    {
      const pjId = randomUUID(), pnId = randomUUID();
      const ficha = (nome: string, tipo: string, conceito: string) => {
        const p = personagemV12(nome, { metadados: { tipo_personagem: tipo } }) as unknown as Record<string, Record<string, unknown>>;
        p.trajetoria = { ...p.trajetoria, codinome: tipo === "pj" ? "Rubro" : "", conceito };
        return p;
      };
      const ins = await admin.from("characters").insert([
        { id: pjId, campaign_id: campaignId, owner_id: jogador.id, name: "Corvo Rubro", payload: ficha("Corvo Rubro", "pj", "Batedora do porto.") },
        { id: pnId, campaign_id: campaignId, owner_id: narrador.id, name: "Madame Vex", payload: ficha("Madame Vex", "pn", "Contrabandista de Beldran.") },
      ]);
      if (ins.error) throw new Error(`Falha ao criar fichas: ${ins.error.message}`);
      await admin.from("character_controllers").insert({ character_id: pjId, campaign_id: campaignId, user_id: jogador.id });
      const comFicha = async () => (await admin.from("campaign_narrative_entries").select("id,titulo,corpo,publica,character_id,ficha_excluida,nao_conta")
        .eq("campaign_id", campaignId).not("character_id", "is", null)).data ?? [];
      await pn.reload({ waitUntil: "networkidle" });
      await pn.waitForSelector(".rv-ferramentas", { timeout: 20000 });
      await abrirOrganizador(pn);
      await menu(pn, "npc");
      await ate(async () => (await comFicha()).length === 2);
      const ps = await comFicha();
      const pjP = ps.find((e) => e.character_id === pjId), pnP = ps.find((e) => e.character_id === pnId);
      registrar("34 (toda ficha ganha página: PJ Pública, PN Privada, corpo copiado da Forja)",
        pjP?.publica === true && pnP?.publica === false && !!pjP?.corpo?.includes("Batedora") && pjP?.titulo === "Corvo Rubro",
        `páginas=${ps.length}, pj publica=${pjP?.publica}, pn publica=${pnP?.publica}`);

      // 35. Cabeçalho do PJ lido da ficha; título travado.
      await itens(pn).filter({ hasText: "Corvo Rubro" }).first().click();
      await pn.waitForSelector('[data-testid="organizador-cab-personagem"]', { timeout: 10000 });
      const cab = (await pn.locator('[data-testid="organizador-cab-personagem"]').textContent()) ?? "";
      const travado = await pn.locator('[data-testid="organizador-titulo"]').evaluate((el) => (el as HTMLTextAreaElement).readOnly);
      await cap(pn, "personagem");
      registrar("35 (cabeçalho do PJ: jogadora, classe e vertente da ficha; título travado)",
        cab.includes("Jogadora Org") && cab.includes("Âncora") && cab.includes("Vertente") && travado, `cab="${cab.slice(0, 120)}", travado=${travado}`);

      // 36. Abas PJs/PNs.
      await pn.locator('[data-testid="organizador-aba-pn"]').click();
      const soPn = await itens(pn).allTextContents();
      await pn.locator('[data-testid="organizador-aba-todos"]').click();
      registrar("36 (aba PNs mostra só PNs)", soPn.some((t) => t.includes("Madame Vex")) && !soPn.some((t) => t.includes("Corvo Rubro")), soPn.join(" | ").slice(0, 120));

      // 37. Desassociar devolve o título livre; associar religa.
      await itens(pn).filter({ hasText: "Madame Vex" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Madame Vex", null, { timeout: 10000 });
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-desassociar"]').click();
      await ate(async () => !(await comFicha()).some((e) => e.id === pnP?.id));
      const livre = await pn.locator('[data-testid="organizador-titulo"]').evaluate((el) => !(el as HTMLTextAreaElement).readOnly);
      // 37b. Sem ficha, o quadro do retrato escolhe uma imagem.
      const png = await pn.evaluate(() => {
        const c = document.createElement("canvas"); c.width = c.height = 96;
        const x = c.getContext("2d")!; x.fillStyle = "#c8844a"; x.fillRect(0, 0, 96, 96);
        return c.toDataURL("image/png").split(",")[1];
      });
      await pn.locator('.og-ret-livre input[type="file"]').setInputFiles({ name: "retrato.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
      await ate(async () => !!(await admin.from("campaign_narrative_entries").select("retrato_image_id").eq("id", pnP!.id).single()).data?.retrato_image_id);
      const retrato = (await admin.from("campaign_narrative_entries").select("retrato_image_id").eq("id", pnP!.id).single()).data?.retrato_image_id;
      await pn.waitForFunction(() => getComputedStyle(document.querySelector(".og-ret-livre")!).backgroundImage.startsWith("url("), null, { timeout: 10000 }).catch(() => undefined);
      const fundo = await pn.locator(".og-ret-livre").evaluate((el) => getComputedStyle(el).backgroundImage).catch(() => "");
      await cap(pn, "retrato");
      registrar("37b (PN sem ficha: escolher imagem no retrato)", !!retrato && fundo.startsWith("url("), `asset=${!!retrato}, mostra=${fundo.slice(0, 20)}`);
      await pn.locator('[data-testid="organizador-associar"]').click();
      await pn.locator('[role="menu"][aria-label="Associar ficha"] .og-mi', { hasText: "Madame Vex" }).click();
      await ate(async () => (await comFicha()).some((e) => e.id === pnP?.id && e.character_id === pnId));
      const religada = (await comFicha()).some((e) => e.id === pnP?.id && e.character_id === pnId);
      registrar("37 (desassociar solta o título; associar religa a mesma página)", livre && religada, `livre=${livre}, religada=${religada}`);

      // 38. Ficha excluída: a página fica e avisa.
      await admin.from("characters").delete().eq("id", pnId);
      const marcada = (await comFicha()).length === 1
        && !!(await admin.from("campaign_narrative_entries").select("ficha_excluida").eq("id", pnP!.id).single()).data?.ficha_excluida;
      await pn.reload({ waitUntil: "networkidle" });
      await pn.waitForSelector(".rv-ferramentas", { timeout: 20000 });
      await abrirOrganizador(pn);
      await menu(pn, "npc");
      await itens(pn).filter({ hasText: "Madame Vex" }).first().click();
      const aviso = await pn.locator('[data-testid="organizador-cab-personagem"]', { hasText: "ficha excluída" }).waitFor({ timeout: 10000 }).then(() => 1).catch(() => 0);
      registrar("38 (excluir a ficha mantém a página e avisa)", marcada && aviso === 1, `marcada=${marcada}, aviso=${aviso}`);

      // 39. Registrar sessão à mão, com data passada.
      await menu(pn, "sessao");
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.waitForSelector('[data-testid="organizador-registrar-sessao"]', { timeout: 10000 });
      await pn.locator('[data-testid="organizador-reg-dia"]').fill("2026-11-20");
      await pn.locator('[data-testid="organizador-reg-confirmar"]').click();
      await pn.waitForSelector('[data-testid="organizador-registrar-sessao"]', { state: "detached", timeout: 10000 });
      const { data: sess } = await admin.from("campaign_online_sessions").select("id,manual,started_at,ended_at").eq("campaign_id", campaignId).eq("manual", true);
      const cabS = await pn.locator(`${J} .og-pagina .og-cab`, { hasText: "registrada à mão" }).first().textContent({ timeout: 10000 }).catch(() => "") ?? "";
      await cap(pn, "sessao");
      registrar("39 (registrar sessão à mão: encerrada, no dia escolhido, marcada como manual)",
        sess?.length === 1 && !!sess[0].ended_at && new Date(sess[0].started_at).toLocaleDateString("sv-SE") === "2026-11-20" && cabS.includes("registrada à mão"),
        `sessões manuais=${sess?.length}, início=${sess?.[0]?.started_at}, cab="${cabS.slice(0, 100)}"`);

      // 40. Não conta: sai da numeração.
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-nao-conta"]').click();
      await ate(async () => !!(await admin.from("campaign_narrative_entries").select("nao_conta").eq("online_session_id", sess![0].id).single()).data?.nao_conta);
      const selo = await pn.locator(`${J} .og-nao-conta`).first().waitFor({ timeout: 10000 }).then(() => 1).catch(() => 0);
      const lista = (await itens(pn).allTextContents()).join(" | ");
      registrar("40 (não conta: selo e fora da numeração)", selo > 0 && lista.includes("não conta"), `selo=${selo}, lista="${lista.slice(0, 120)}"`);
    }

    // 41–48. Handouts no Organizador (fase 6).
    {
      const H = '[data-testid="organizador-handout"]';
      const handout = async () => (await admin.from("campaign_narrative_entries").select("id,titulo,handout,versao")
        .eq("campaign_id", campaignId).eq("tipo", "handout").order("criado_em")).data ?? [];
      await menu(pn, "handout");
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.waitForSelector('[data-testid="organizador-novo-handout"]', { timeout: 10000 });
      await pn.locator('[data-testid="organizador-novo-handout-nome"]').fill("Carta de Vesna");
      await pn.locator('[data-testid="organizador-novo-handout-criar"]').click();
      await pn.waitForSelector(`${H}[data-pele="papel"]`, { timeout: 15000 });
      const [h1] = await handout();
      await cap(pn, "handout-papel");
      registrar("41 (novo handout: nome e pele; nasce em Papel)", h1?.titulo === "Carta de Vesna" && h1.handout?.pele === "papel",
        `titulo=${h1?.titulo}, pele=${h1?.handout?.pele}`);

      // 42. Escrever no próprio documento.
      const p0 = pn.locator(`${H} .blk p[contenteditable="true"]`).first();
      await p0.click();
      await pn.keyboard.press("ControlOrMeta+A");
      await pn.keyboard.type("Queime esta carta.");
      await pn.keyboard.press("Enter");
      await ate(async () => (await handout())[0]?.handout?.doc?.[0]?.x === "Queime esta carta.");
      const h2 = (await handout())[0];
      registrar("42 (texto se edita no documento e salva sozinho)", h2?.handout?.doc?.[0]?.x === "Queime esta carta.", `x=${h2?.handout?.doc?.[0]?.x}`);

      // 43. Adicionar parte.
      const antes = h2?.handout?.doc?.length ?? 0;
      await pn.locator(`${H} .addb`, { hasText: "Rasura" }).first().click();
      await ate(async () => ((await handout())[0]?.handout?.doc?.length ?? 0) === antes + 1);
      const h3 = (await handout())[0];
      registrar("43 (Adicionar insere a parte da pele)", (h3?.handout?.doc?.length ?? 0) === antes + 1 && h3!.handout.doc.some((b: { k: string }) => b.k === "tarja"),
        `partes ${antes}→${h3?.handout?.doc?.length}`);

      // 44. Trocar de pele só dentro da família.
      await pn.locator('[data-testid="organizador-trocar-pele"]').click();
      const fam = await pn.locator(`${H} [aria-label="Pele"] .jf-tile`).allTextContents();
      await pn.locator(`${H} [aria-label="Pele"] .jf-tile`, { hasText: "Terminal" }).click();
      await pn.waitForSelector(`${H}[data-pele="terminal"]`, { timeout: 10000 });
      await ate(async () => (await handout())[0]?.handout?.pele === "terminal");
      registrar("44 (trocar pele oferece só a família texto livre)",
        fam.length === 7 && !fam.some((t) => t.includes("Mensagem")) && (await handout())[0]?.handout?.pele === "terminal", `família=${fam.length}`);

      // 45. Entregar a um personagem, com a sessão ao vivo.
      const { data: viva } = await admin.from("campaign_online_sessions").insert({ campaign_id: campaignId, started_by: narrador.id, started_at: new Date().toISOString() }).select("id").single();
      await admin.rpc("garantir_entrada_de_sessao", { p_session_id: viva!.id });
      await pn.locator('[data-testid="organizador-entregar"]').click();
      await pn.locator('[data-testid="organizador-entregar-pessoas"]').click();
      await pn.locator('[data-testid="organizador-entregar-pj"]', { hasText: "Corvo Rubro" }).click();
      await pn.locator('[data-testid="organizador-entregar-confirmar"]').click();
      await ate(async () => ((await admin.from("campaign_handout_posse").select("character_id").eq("campaign_id", campaignId)).data ?? []).length === 1);
      const { data: ent } = await admin.from("campaign_handout_entregas").select("modo,session_id,personagens").eq("campaign_id", campaignId);
      await pn.waitForSelector('[data-testid="organizador-entregas"]', { timeout: 10000 });
      const linhas = await pn.locator(`${H} b`, { hasText: /^Entregue$/ }).first().waitFor({ timeout: 10000 }).then(() => 1).catch(() => 0);
      await cap(pn, "handout-entregue");
      registrar("45 (entregar grava quem tem, a sessão e aparece em Entregas)",
        ent?.length === 1 && ent[0].session_id === viva!.id && linhas >= 1, `entregas=${ent?.length}, sessão ok=${ent?.[0]?.session_id === viva!.id}, linhas=${linhas}`);

      // 46. Lista agrupa por quem tem.
      await pn.locator(`${J} .og-grupo`, { hasText: "Com o grupo" }).waitFor({ timeout: 10000 }).catch(() => undefined);
      const grupos = await pn.locator(`${J} .og-grupo`).allTextContents();
      registrar("46 (lista: 'Com o grupo' quando todos os PJs têm)", grupos.some((g) => g.includes("Com o grupo")), grupos.join(" | ").slice(0, 120));

      // 47. Modo Ver: sem controles nem edição.
      await pn.locator('[data-testid="organizador-modo-ver"]').click();
      const editaveis = await pn.locator(`${H} [contenteditable="true"]`).count();
      const barra = await pn.locator(`${H} .bar`).isVisible();
      await pn.locator('[data-testid="organizador-modo-editar"]').click();
      registrar("47 (Ver mostra o documento como o jogador recebe)", editaveis === 0 && !barra, `editáveis=${editaveis}, barra=${barra}`);

      // 48. Página da sessão lista o handout entregue.
      await menu(pn, "sessao");
      await itens(pn).filter({ hasText: "Ao vivo" }).first().click().catch(() => undefined);
      const { data: pgViva } = await admin.from("campaign_narrative_entries").select("id").eq("online_session_id", viva!.id).single();
      await itens(pn).nth(0).click();
      const naSessao = await pn.locator('[data-testid="organizador-handout-da-sessao"]', { hasText: "Carta de Vesna" }).waitFor({ timeout: 10000 }).then(() => 1).catch(() => 0);
      registrar("48 (seção Handouts da sessão se preenche sozinha)", naSessao === 1 && !!pgViva, `na sessão=${naSessao}`);

      // Captura de uma pele com estrutura, para conferir com a prancheta.
      await menu(pn, "handout");
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.locator('[data-testid="organizador-novo-handout-nome"]').fill("Conversa no celular do vigia");
      await pn.locator('[data-testid="organizador-pele-mensagem"]').click();
      await pn.locator('[data-testid="organizador-novo-handout-criar"]').click();
      await pn.waitForSelector(`${H}[data-pele="mensagem"]`, { timeout: 15000 });
      await cap(pn, "handout-mensagem");

      // ── Fase 7: handouts na mesa ──────────────────────────────────
      const T = '[data-testid="handout-na-tela"]';
      const capTela = async (pg: Page, nome: string) => { if (CAPTURA) { await pg.waitForTimeout(400); await pg.screenshot({ path: `/tmp/organizador-${nome}.png` }); } };
      const { page: pj, close: fecharPj } = await contextoDe(jogador.email, jogador.senha);
      fechar.push(fecharPj);

      // 49. Ao entrar: o que chegou enquanto estava fora.
      await pj.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
      const aoEntrar = await pj.locator('[data-testid="handout-ao-entrar"]', { hasText: "Carta de Vesna" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      await capTela(pj, "ao-entrar");
      await pj.locator('[data-testid="handout-ao-entrar-abrir"]').first().click();
      const leu = await pj.locator(T, { hasText: "Queime esta carta." }).waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
      await pj.locator('[data-testid="handout-na-tela-fechar"]').click();
      await ate(async () => ((await admin.from("campaign_handout_posse").select("visto_em").eq("campaign_id", campaignId)).data ?? []).every((x) => x.visto_em));
      const vistos = ((await admin.from("campaign_handout_posse").select("visto_em").eq("campaign_id", campaignId)).data ?? []).every((x) => x.visto_em);
      registrar("49 (ao entrar: 'Enquanto você estava fora' e Abrir lê o documento)", aoEntrar && leu && vistos, `aviso=${aoEntrar}, leu=${leu}, visto=${vistos}`);

      // 50. Mostrar ao grupo abre na tela do jogador.
      await pn.locator('[data-testid="organizador-entregar"]').click();
      await pn.locator('[data-testid="organizador-mostrar"]').click();
      await pn.locator('[data-testid="organizador-mostrar-agora"]').click();
      const mostrou = await pj.locator(`${T}[data-como="mostrado"]`, { hasText: "Conversa no celular do vigia" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      await capTela(pj, "mostrado");
      await pj.keyboard.press("Escape");
      const fechouJ = await pn.waitForSelector(J, { state: "detached", timeout: 5000 }).then(() => true).catch(() => false);
      const narradorVe = await pn.locator(`${T}[data-como="mostrado"]`).waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
      await pn.keyboard.press("Escape");
      registrar("50 (Mostrar ao grupo: abre no jogador, fecha a janela e o narrador vê igual)", mostrou && fechouJ && narradorVe, `abriu=${mostrou}, fechou=${fechouJ}, narrador vê=${narradorVe}`);
      await abrirOrganizador(pn);
      await menu(pn, "handout");

      // 51. Entregar avisa "Você recebeu".
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.locator('[data-testid="organizador-novo-handout-nome"]').fill("Log do cofre");
      await pn.locator('[data-testid="organizador-pele-terminal"]').click();
      await pn.locator('[data-testid="organizador-novo-handout-criar"]').click();
      await pn.waitForSelector(`${H}[data-pele="terminal"]`, { timeout: 15000 });
      const chipNinguem = await pn.locator(`${H} [aria-label="Quem tem"]`).count();
      await pn.locator('[data-testid="organizador-entregar"]').click();
      await pn.locator('[data-testid="organizador-entregar-pessoas"]:not(.off)').click();
      await pn.locator('[data-testid="organizador-entregar-pj"]', { hasText: "Corvo Rubro" }).click();
      await pn.locator('[data-testid="organizador-entregar-confirmar"]').click();
      const recebeu = await pj.locator('[data-testid="handout-voce-recebeu"]', { hasText: "Log do cofre" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      await capTela(pj, "voce-recebeu");
      await pj.locator('[data-testid="handout-voce-recebeu-abrir"]').click().catch(() => undefined);
      const abriuRec = await pj.locator(`${T}[data-como="entregue"]`).waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
      await pj.keyboard.press("Escape");
      registrar("51 (Entregar avisa 'Você recebeu' e Abrir mostra o documento; sem 'Ninguém ainda')", recebeu && abriuRec && chipNinguem === 0, `aviso=${recebeu}, abriu=${abriuRec}, chip=${chipNinguem}`);

      // 52. Arrastar da lista até a cena vira pino escondido.
      await pn.locator('[data-testid="organizador-novo"]').click();
      await pn.locator('[data-testid="organizador-novo-handout-nome"]').fill("Planta do Armazém 7");
      await pn.locator('[data-testid="organizador-novo-handout-criar"]').click();
      await pn.waitForSelector(`${H}[data-pele="papel"]`, { timeout: 15000 });
      // Arrasto com o mouse de verdade: a linha da lista até o ponto (300, 460) do mapa.
      const linhaP = itens(pn).filter({ hasText: "Planta do Armazém 7" }).first();
      const caixaL = (await linhaP.boundingBox())!;
      await pn.mouse.move(caixaL.x + 40, caixaL.y + caixaL.height / 2);
      await pn.mouse.down();
      await pn.mouse.move(caixaL.x + 60, caixaL.y + caixaL.height / 2 + 10, { steps: 4 });
      await pn.mouse.move(300, 460, { steps: 16 });
      await pn.waitForTimeout(250);
      const livre = await pn.evaluate(() => !document.elementFromPoint(300, 460)?.closest(".og-fundo"));
      await pn.mouse.up();
      await pn.waitForTimeout(300);
      const voltou = await pn.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".og-fundo"));
      const recuo = { livre, voltou };
      await ate(async () => ((await admin.from("vtt_handout_pinos").select("id").eq("campaign_id", campaignId)).data ?? []).length === 1);
      const { data: pinos } = await admin.from("vtt_handout_pinos").select("id,visivel").eq("campaign_id", campaignId);
      // Fecha o Organizador para ver o mapa.
      await pn.locator(`${J} .og-trilha`).click({ position: { x: 5, y: 5 } });
      await pn.keyboard.press("Escape");
      await pn.waitForSelector(J, { state: "detached", timeout: 5000 }).catch(() => undefined);
      const pinoN = await pn.locator('[data-testid="handout-pino"][data-visivel="nao"]').waitFor({ timeout: 10000 }).then(() => true).catch(() => false);
      await pj.waitForTimeout(1500);
      const pinoJ0 = await pj.locator('[data-testid="handout-pino"]').count();
      registrar("52 (arrastar da lista põe um pino escondido, só o narrador vê)", pinos?.length === 1 && pinos[0].visivel === false && pinoN && pinoJ0 === 0 && recuo.livre && recuo.voltou,
        `pinos=${pinos?.length}, narrador vê=${pinoN}, jogador vê=${pinoJ0}, janela saiu=${recuo.livre}, voltou=${recuo.voltou}`);

      // 53. Mostrar aos jogadores.
      await pn.locator('[data-testid="handout-pino"]').click();
      await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ timeout: 5000 });
      await capTela(pn, "pino-narrador");
      await pn.locator('[data-testid="handout-pino-alternar"]').click();
      await ate(async () => (await admin.from("vtt_handout_pinos").select("visivel").eq("campaign_id", campaignId).single()).data?.visivel === true);
      const pinoJ = await pj.locator('[data-testid="handout-pino"]').waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
      registrar("53 (Mostrar aos jogadores faz o pino aparecer para eles)", pinoJ, `jogador vê=${pinoJ}`);

      // 54. O jogador abre pelo pino e o personagem guarda.
      await pj.locator('[data-testid="handout-pino"]').hover();
      await capTela(pj, "pino-jogador");
      await pj.locator('[data-testid="handout-pino"]').click();
      const abriuPino = await pj.locator(`${T}[data-como="aberto"]`, { hasText: "Planta do Armazém 7" }).waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
      await capTela(pj, "encontrado");
      await pj.keyboard.press("Escape");
      const { data: planta } = await admin.from("campaign_narrative_entries").select("id").eq("campaign_id", campaignId).eq("titulo", "Planta do Armazém 7").single();
      const { data: posseP } = await admin.from("campaign_handout_posse").select("character_id").eq("entry_id", planta!.id);
      const { data: entP } = await admin.from("campaign_handout_entregas").select("modo").eq("entry_id", planta!.id);
      registrar("54 (abrir pelo pino: o personagem guarda, entrega 'aberto')", abriuPino && posseP?.length === 1 && entP?.[0]?.modo === "aberto",
        `abriu=${abriuPino}, posse=${posseP?.length}, modo=${entP?.[0]?.modo}`);

      // 55. Tirar do mapa não tira de quem abriu.
      if (!(await pn.locator('[data-testid="handout-pino-menu"]').isVisible())) await pn.locator('[data-testid="handout-pino"]').click();
      await pn.locator('[data-testid="handout-pino-tirar"]').click();
      await ate(async () => ((await admin.from("vtt_handout_pinos").select("id").eq("campaign_id", campaignId)).data ?? []).length === 0);
      const semPino = ((await admin.from("vtt_handout_pinos").select("id").eq("campaign_id", campaignId)).data ?? []).length === 0;
      const sumiuJ = await pj.locator('[data-testid="handout-pino"]').waitFor({ state: "detached", timeout: 15000 }).then(() => true).catch(() => false);
      const aindaTem = ((await admin.from("campaign_handout_posse").select("character_id").eq("entry_id", planta!.id)).data ?? []).length === 1;
      registrar("55 (tirar do mapa some para todos e quem abriu continua com ele)", semPino && sumiuJ && aindaTem, `sem pino=${semPino}, sumiu p/ jogador=${sumiuJ}, ainda tem=${aindaTem}`);

      // 56. Colocar no mapa: pino escondido no centro, janela fechada, menu do pino aberto.
      await abrirOrganizador(pn);
      await menu(pn, "handout");
      // 58. Botão direito na linha do handout: ações do ⋯ e do Entregar.
      await pn.locator('[data-testid="organizador-handout"]').waitFor({ timeout: 20000 });
      await itens(pn).filter({ hasText: "Log do cofre" }).first().click({ button: "right" });
      const ctxH = (await pn.locator('[data-testid="organizador-ctx"] .og-mi-t').allTextContents()).join(" | ");
      const rowB = (await itens(pn).filter({ hasText: "Log do cofre" }).first().boundingBox())!;
      const ctxB = (await pn.locator('[data-testid="organizador-ctx"]').boundingBox())!;
      const colado = Math.abs(ctxB.x - (rowB.x + rowB.width / 2)) < 8 && Math.abs(ctxB.y - (rowB.y + rowB.height / 2)) < 8;
      await capTela(pn, "ctx-menu");
      const pessoasOff = await pn.locator('[data-testid="organizador-ctx-pessoas"]').isDisabled();
      await pn.locator('[data-testid="organizador-ctx-mostrar"]').click();
      const abriuMostrar = await pn.locator('[data-testid="organizador-mostrar-agora"]').waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      const abriuPessoas = pessoasOff && abriuMostrar;
      await capTela(pn, "ctx-handout");
      await pn.keyboard.press("Escape");
      await pn.waitForTimeout(300);
      // Botão direito no menu da coluna: criar, importar, exportar.
      await pn.locator('[data-testid="organizador-menu-anotacao"]').click({ button: "right" });
      const ctxM = (await pn.locator('[data-testid="organizador-ctx"] .og-mi-t').allTextContents()).join(" | ");
      await pn.keyboard.press("Escape");
      const ctxFechou = await pn.locator('[data-testid="organizador-ctx"]').count() === 0 && await pn.locator(J).count() === 1;
      registrar("58 (botão direito: handout traz ⋯ + Entregar; menu da coluna traz criar/importar; Esc fecha só o menu)",
        ["Mostrar ao grupo…", "Entregar a personagens…", "Colocar no mapa", "Duplicar", "Mandar para a lixeira"].every((x) => ctxH.includes(x)) && abriuPessoas
        && ctxM.includes("Nova anotação") && ctxM.includes("Importar Markdown") && ctxFechou && colado,
        `colado no mouse=${colado}, handout="${ctxH}", entregar desligado=${pessoasOff}, mostrar abriu=${abriuMostrar}, menu="${ctxM}", esc=${ctxFechou}`);
      await itens(pn).filter({ hasText: "Log do cofre" }).first().click();
      await pn.waitForSelector(`${H}[data-pele="terminal"]`, { timeout: 15000 });
      await pn.locator('[data-testid="organizador-entregar"]').click();
      await pn.locator('[data-testid="organizador-deixar-mapa"]').click();
      const fechouM = await pn.waitForSelector(J, { state: "detached", timeout: 5000 }).then(() => true).catch(() => false);
      // O pino segue o mouse; o clique escolhe o ponto.
      await pn.locator('[data-testid="handout-colocar"]').waitFor({ state: "attached", timeout: 5000 });
      await pn.mouse.move(420, 380, { steps: 4 });
      await pn.mouse.wheel(0, -200);
      await pn.waitForTimeout(300);
      const zoomOk = await pn.locator('[data-testid="handout-colocar"]').count() === 1;
      await pn.mouse.move(420, 380, { steps: 6 });
      await capTela(pn, "colocar-escolhendo");
      await pn.mouse.click(420, 380);
      await ate(async () => ((await admin.from("vtt_handout_pinos").select("id").eq("campaign_id", campaignId)).data ?? []).length === 1);
      const pinoM = (await admin.from("vtt_handout_pinos").select("id,visivel").eq("campaign_id", campaignId)).data ?? [];
      const menuM = (await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ timeout: 10000 }).then(() => true).catch(() => false)) && zoomOk;
      await capTela(pn, "colocar-no-mapa");
      registrar("56 (Colocar no mapa: o clique escolhe o ponto, o pino nasce e o menu abre)", fechouM && pinoM.length === 1 && pinoM[0].visivel === false && menuM,
        `fechou=${fechouM}, pinos=${pinoM.length}, menu=${menuM}`);
      // 57. O narrador arrasta o pino para qualquer ponto (fora da grade); clicar sem mover abre o menu.
      await pn.keyboard.press("Escape");
      await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ state: "detached", timeout: 5000 }).catch(() => undefined);
      const antesP = (await admin.from("vtt_handout_pinos").select("q,r").eq("campaign_id", campaignId).single()).data!;
      const bx = (await pn.locator('[data-testid="handout-pino"]').boundingBox())!;
      const cx = bx.x + bx.width / 2, cy = bx.y + bx.height / 2;
      await pn.mouse.move(cx, cy);
      await pn.mouse.down();
      await pn.mouse.move(cx + 20, cy + 10, { steps: 4 });
      await pn.mouse.move(cx + 83, cy + 41, { steps: 10 });
      await pn.mouse.up();
      // Depois de soltar, o pino não pode voltar para onde estava (nem por um instante).
      const voltouAtras = await pn.evaluate(async ([ox, oy]) => {
        for (let i = 0; i < 60; i++) {
          const b = document.querySelector('[data-testid="handout-pino"]')?.getBoundingClientRect();
          if (b && Math.abs(b.x + b.width / 2 - ox) < 6 && Math.abs(b.y + b.height / 2 - oy) < 6) return true;
          await new Promise((r) => requestAnimationFrame(r));
          await new Promise((r) => setTimeout(r, 20));
        }
        return false;
      }, [cx, cy]);
      await ate(async () => { const d = (await admin.from("vtt_handout_pinos").select("q,r").eq("campaign_id", campaignId).single()).data; return !!d && (d.q !== antesP.q || d.r !== antesP.r); });
      const depoisP = (await admin.from("vtt_handout_pinos").select("q,r").eq("campaign_id", campaignId).single()).data!;
      const fora = !Number.isInteger(depoisP.q) || !Number.isInteger(depoisP.r);
      await pn.waitForTimeout(600);
      const bx2 = (await pn.locator('[data-testid="handout-pino"]').boundingBox())!;
      const seguiu = Math.abs(bx2.x + bx2.width / 2 - (cx + 83)) < 4 && Math.abs(bx2.y + bx2.height / 2 - (cy + 41)) < 4;
      const menuFechado = !(await pn.locator('[data-testid="handout-pino-menu"]').isVisible());
      await pn.locator('[data-testid="handout-pino"]').click({ button: "right" });
      const menuDireito = await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
      const menuMapa = await pn.locator(".rv-menu-contextual, [data-testid='menu-contextual']").count();
      await pn.keyboard.press("Escape");
      await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ state: "detached", timeout: 5000 }).catch(() => undefined);
      await pn.locator('[data-testid="handout-pino"]').click();
      const menuClique = (await pn.locator('[data-testid="handout-pino-menu"]').waitFor({ timeout: 5000 }).then(() => true).catch(() => false)) && menuDireito && menuMapa === 0;
      registrar("57 (narrador arrasta o pino para qualquer ponto, sem voltar atrás; clique sem mover abre o menu)", fora && seguiu && menuFechado && menuClique && !voltouAtras,
        `q=${depoisP.q.toFixed(2)}, r=${depoisP.r.toFixed(2)}, seguiu=${seguiu}, voltou atrás=${voltouAtras}, menu após arrasto=${!menuFechado}, menu no clique/direito=${menuClique}, menu do mapa=${menuMapa}`);
      await pn.locator('[data-testid="handout-pino-tirar"]').click().catch(() => undefined);

      await admin.from("campaign_online_sessions").update({ ended_at: new Date().toISOString() }).eq("id", viva!.id);
      await abrirOrganizador(pn);
    }

    // 14. Excluir de vez pede confirmação e apaga.
    {
      await menu(pn, "anotacao");
      // 14a. Ordenar alterna A–Z e a lista segue.
      const nomes = () => pn.locator(`${J} .og-itens [data-testid="organizador-item"] .og-row-nome`).allTextContents();
      const ordemAntes = (await pn.locator('[data-testid="organizador-ordem"]').getAttribute("data-on")) !== null;
      await pn.locator('[data-testid="organizador-ordem"]').click();
      await pn.waitForTimeout(300);
      const az = (await pn.locator('[data-testid="organizador-ordem"]').getAttribute("data-on")) !== null;
      const lista = await nomes();
      const ordenada = [...lista].sort((x, y) => x.localeCompare(y, "pt-BR"));
      if (ordemAntes === az) registrar("14a (ordenar alterna)", false, "o botão não mudou de estado");
      else registrar("14a (ordenar alterna A–Z e a lista segue)", !az || JSON.stringify(lista) === JSON.stringify(ordenada), `az=${az}, lista=${lista.join(" | ").slice(0, 120)}`);
      if (CAPTURA) { await pn.locator('[data-testid="organizador-novo"]').hover(); await pn.waitForTimeout(600); await cap(pn, "lista-cab"); }
      if (az !== ordemAntes) { await pn.locator('[data-testid="organizador-ordem"]').click(); await pn.waitForTimeout(300); }
      await itens(pn).filter({ hasText: "Karsa" }).first().click();
      await pn.waitForFunction(() => (document.querySelector('[data-testid="organizador-titulo"]') as HTMLTextAreaElement | null)?.value === "Karsa", null, { timeout: 10000 });
      await pn.locator('[aria-label="Mais ações"]').click();
      await pn.locator('[data-testid="organizador-excluir"]').click();
      await pn.waitForTimeout(500);
      await pn.locator('[data-testid="organizador-abrir-lixeira"]').click();
      // 14b. Botão direito na lixeira: Restaurar e Excluir de vez…; Esc fecha só o menu.
      await pn.locator('[data-testid="organizador-lixeira"] .og-row', { hasText: "Karsa" }).click({ button: "right" });
      const ctxL = (await pn.locator('[data-testid="organizador-ctx"] .og-mi-t').allTextContents()).join(" | ");
      await pn.keyboard.press("Escape");
      const lixAinda = await pn.locator('[data-testid="organizador-lixeira"]').count() === 1;
      await pn.locator('[data-testid="organizador-lixeira"] .og-row', { hasText: "Karsa" }).click({ button: "right" });
      await pn.locator('[data-testid="organizador-ctx-excluir-de-vez"]').click();
      const confirmaCtx = await pn.locator(".og-confirma").waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
      registrar("14b (botão direito na lixeira: Restaurar, Excluir de vez… com confirmação)", ctxL.includes("Restaurar") && ctxL.includes("Excluir de vez") && lixAinda && confirmaCtx,
        `menu="${ctxL}", lixeira ficou=${lixAinda}, confirmação=${confirmaCtx}`);
      await pn.waitForSelector(".og-confirma", { timeout: 10000 });
      const ainda = (await entradas(campaignId)).some((x) => x.titulo === "Karsa");
      await pn.locator(".og-btn-excluir").click();
      await pn.waitForSelector(".og-confirma", { state: "detached", timeout: 10000 });
      await pn.waitForTimeout(500);
      const depois = (await entradas(campaignId)).some((x) => x.titulo === "Karsa");
      registrar("14 (excluir de vez confirma antes e apaga)", ainda && !depois, `antes=${ainda}, depois=${depois}`);
    }

    // 15. Esc fecha a lixeira e depois a janela.
    {
      await pn.keyboard.press("Escape");
      await pn.waitForSelector('[data-testid="organizador-lixeira"]', { state: "detached", timeout: 5000 });
      await pn.locator(`${J} .og-trilha`).click({ position: { x: 5, y: 5 } });
      await pn.keyboard.press("Escape");
      const fechou = await pn.waitForSelector(J, { state: "detached", timeout: 5000 }).then(() => true).catch(() => false);
      registrar("15 (Esc sai da lixeira e depois fecha a janela)", fechou, `fechou=${fechou}`);
    }

    // 16. O jogador não tem o Organizador no menu.
    {
      const { page: pj, close } = await contextoDe(jogador.email, jogador.senha);
      fechar.push(close);
      await pj.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
      await pj.waitForSelector(".rv-ferramentas", { timeout: 20000 });
      await abrirMenu(pj);
      const m = (await pj.locator(".rv-menu-mesa").textContent()) ?? "";
      registrar("16 (o jogador não tem o Organizador)", !m.includes("Organizador"), `vê=${m.includes("Organizador")}`);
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
