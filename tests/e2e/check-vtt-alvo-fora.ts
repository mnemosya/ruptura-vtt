/**
 * O BOTÃO DIREITO NUM INIMIGO, SEM COMBATE: o cartão do alvo com ataques,
 * magias, Mirar, Fintar e manobras; o que fica guardado até ser usado, solto
 * ou levado para o combate que começar.
 *
 * Uso: PORTA=3100 PARTE=mira|manobra|arma|ficha npx tsx tests/e2e/check-vtt-alvo-fora.ts   (FOTOS=<pasta> guarda telas)
 * As partes não dependem uma da outra.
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
  const fotos = process.env.FOTOS, parte = process.env.PARTE ?? "";
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_alvo`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria: "arma", quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const armas = () => [item("armas_metralhadora", "Metralhadora", { municaoAtual: 100, municaoMax: 100 }), item("armas_armas_corpo_a_corpo_faca", "Faca")];
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const magias = ["biotica_febre"].map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" }));
  const corvoId = await ficha("Corvo", jogador.id, { ...(parte === "ficha" ? { progressao: { classe_id: "combatente", subclasse_id: "dissecador", ranking: "C" } } : {}), atributos: { corpo: 3, mente: 3 }, niveis_vertente: { biotica: 1 }, magias_aprendidas: magias, recursos_atuais: { pv: 60, mana: 60 }, inventario: armas() });
  const bentoId = await ficha("Bento", narrador.id, { inventario: [] });
  const guardaId = await ficha("Guarda", narrador.id, { atributos: { corpo: 1 }, recursos_atuais: { pv: 60 }, inventario: armas() });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 7, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 5, r: 12 },
    { ...comum, character_id: guardaId, nome: "Guarda", sigla: "GU", lado: "pn", q: parte === "mira" ? 12 : 8, r: parte === "mira" ? 8 : 9 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  type Ficha = { estado_jogo?: { pa_gastos?: number; reacoes_usadas?: number }; condicoes_ativas?: { conditionId?: string; ativa?: boolean }[] };
  const payload = async (characterId: string) => (await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as Ficha;
  const tem = async (characterId: string, ...slugs: string[]) => ((await payload(characterId)).condicoes_ativas ?? []).some((x) => x.ativa !== false && slugs.includes(x.conditionId ?? ""));
  type Corpo = { marcas?: { id: string }[]; agarra?: string | null; caidas?: string[] };
  /** O último valor guardado de cada um. */
  const guardado = async (nome: string): Promise<Corpo> => (await logs()).filter((l) => l.type === "magia_fora" && l.payload.corpos).reduce((x, l) => ({ ...x, ...(l.payload.corpos as Record<string, Corpo>)[id(nome)] }), {} as Corpo);
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as { participantes: { id: string; estado: Corpo }[] } | undefined;

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(12000); j.setDefaultTimeout(12000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const cartao = (p: Page) => t(p, "combate-cartao"), prova = (p: Page) => t(p, "combate-prova"), junto = (x: string) => x.replace(/\s+/g, " ");
    const botao = (p: Page, nome: RegExp) => cartao(p).getByRole("button", { name: nome }), /** A primeira é o golpe; a Faca também pode ser arremessada. */ arma = (p: Page, nome: RegExp) => cartao(p).locator(".atk", { hasText: nome }).first();
    const semPa = (x: string) => !/\bPA\b|Livre|Reação/.test(x);
    const direito = async (p: Page, nome: string) => { await p.keyboard.press("Escape"); await p.waitForTimeout(800); const c = await meio(p, nome); 
      // A cena pode ainda estar chegando: o clique só conta depois que ela responde.
      for (let i = 0; i < 4; i++) {
        await p.mouse.click(c.x, c.y, { button: "right" });
        const abriu = await esperarAte(async () => (await cartao(p).count()) > 0, 3000);
        if (process.env.CONTAR) { const viu: number[] = []; for (let k = 0; k < 12; k++) { viu.push(await cartao(p).count()); await p.waitForTimeout(150); } console.log(`  ${nome} clique ${i + 1}: abriu em ${abriu} ms, depois ${viu.join("")}`); }
        if (abriu !== null) return;
      }
    };
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>) => {
      await esperarAte(() => alvo.isEnabled(), 12000);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
    };
    const forte = async (p: Page, qual: string, mais = 15) => { await t(p, "combate-ajustar").click(); for (let i = 0; i < mais; i++) await p.getByRole("button", { name: "Aumentar modificador" }).click(); await rolar(p, t(p, qual)); };
    const acaba = async (acao: string) => esperarAte(async () => (await prova(j).getAttribute("data-fase", { timeout: 500 }).catch(() => null)) === "fim" && (await prova(j).getAttribute("data-acao", { timeout: 500 }).catch(() => null)) === acao, 45000);
    const canto = (p: Page) => t(p, "combate-recursos");
    const escolher = async (p: Page, nome: string) => { await p.keyboard.press("Escape"); const c = await meio(p, nome); await p.mouse.click(c.x, c.y); await canto(p).waitFor({ timeout: 15000 }); };

    if (!parte || parte === "mira") {
      await direito(j, "Guarda"); await arma(j, /Metralhadora/).waitFor({ timeout: 25000 }); await foto("a1-longe", j);
      const x = junto(await cartao(j).innerText());
      registrar("A1 (sem escolher o token, abre o cartão do alvo)", /Metralhadora/.test(x) && /Febre/i.test(x) && /Mirar/.test(x) && /Usar Perícia/.test(x) && !/Fintar|Manobras|Marcar alvo/i.test(x) && semPa(x), x);
      await j.keyboard.press("Escape"); { const c = await meio(j, "Guarda"); await j.keyboard.down("ControlOrMeta"); await j.mouse.click(c.x, c.y); await j.keyboard.up("ControlOrMeta"); }
      registrar("A2 (⌘ clique marca, e o narrador vê)", (await esperarAte(async () => (await n.locator(`.rv-token[data-token-id="${id("Guarda")}"] .rv-token-alvo`).count()) > 0, 12000)) !== null, "");
      await direito(j, "Guarda");
      await arma(j, /Febre/i).click(); await foto("a3-magia", j);
      registrar("A3 (a magia abre no próprio cartão)", semPa(junto(await cartao(j).innerText())), junto(await cartao(j).innerText()));
      await direito(j, "Guarda"); if (!(await cartao(j).count())) await direito(j, "Guarda");
      await botao(j, /Mirar/).click(); await foto("a4-mirar", j); await forte(j, "combate-tentar", 8);
      await t(n, "prova-cds").waitFor({ timeout: 25000 });
      await t(n, "prova-cds").locator("button").first().click(); await t(n, "prova-liberar").click();
      registrar("A4 (Mirar corre sem combate)", (await acaba("mirar")) !== null && semPa(junto(await prova(j).innerText())), junto((await prova(j).allInnerTexts()).join(" ")));
      registrar("A5 (a Mira fica guardada)", (await esperarAte(async () => ((await guardado("Corvo")).marcas ?? []).some((m) => m.id.startsWith("mira:")), 15000)) !== null, JSON.stringify(await guardado("Corvo")));
      await escolher(j, "Corvo");
      registrar("A6 (e aparece no cartão do personagem)", (await esperarAte(async () => /Mira/.test(await canto(j).innerText()), 15000)) !== null, junto(await canto(j).innerText())); await foto("a6-canto", j);
      await direito(j, "Guarda"); await arma(j, /Metralhadora/).click(); await foto("a7-conta", j);
      registrar("A7 (entra na conta do ataque)", /Mira/.test(await cartao(j).innerText()), junto(await cartao(j).innerText()));
      await rolar(j, t(j, "combate-atacar"));
      registrar("A8 (o ataque gasta a Mira)", (await esperarAte(async () => (await guardado("Corvo")).marcas?.length === 0, 25000)) !== null, JSON.stringify(await guardado("Corvo")));
      await j.keyboard.press("Escape"); await j.waitForTimeout(800); { const c = await meio(j, "Bento"); await j.mouse.click(c.x, c.y, { button: "right" }); } await j.waitForTimeout(1500);
      registrar("A9 (num aliado sem retrato, nada abre)", (await cartao(j).count()) === 0 && (await j.locator(".rv-menu-contextual").count()) === 0, junto((await cartao(j).allInnerTexts()).join(" ")));
      await direito(n, "Guarda"); await foto("a10-narrador", n);
      registrar("A10 (o narrador continua com o cartão do token)", (await esperarAte(async () => /Condições/i.test((await cartao(n).allInnerTexts()).join(" ")), 12000)) !== null, junto((await cartao(n).allInnerTexts()).join(" ")).slice(0, 160));
      registrar("A11 (nenhum combate, nenhum PA)", (await trilha()) === undefined && !(await payload(corvoId)).estado_jogo?.pa_gastos, "");
    }

    if (parte === "ficha") {
      await direito(j, "Corvo"); await botao(j, /^Abrir ficha/).click();
      await j.getByRole("tab", { name: "Classe" }).first().click({ timeout: 30000 });
      const lista = j.locator(".ca-avatar");
      registrar("F1 (a ficha lista o inimigo sem marcar nada)", (await esperarAte(async () => (await lista.count()) === 1 && /Guarda/.test((await lista.first().getAttribute("aria-label")) ?? ""), 15000)) !== null, String(await lista.count())); await foto("f1-ficha", j);
      await lista.first().click(); await j.waitForTimeout(600); await foto("f2-ponto", j);
    }

    if (!parte || parte === "manobra") {
      await direito(j, "Guarda"); await arma(j, /Faca/).waitFor({ timeout: 25000 }); await foto("b1-perto", j);
      const x = junto(await cartao(j).innerText());
      registrar("B1 (ao lado: Fintar e as manobras)", /Fintar/.test(x) && /Agarrar/i.test(x) && /Desarmar/i.test(x) && semPa(x), x);
      await t(j, "combate-manobra-agarrar").click(); await foto("b2-agarrar", j); await forte(j, "combate-tentar");
      registrar("B2 (Agarrar prende)", (await acaba("agarrar")) !== null && (await tem(guardaId, "agarrado", "imobilizado")), junto((await prova(j).allInnerTexts()).join(" ")));
      registrar("B3 (fica guardado quem segura quem)", (await esperarAte(async () => (await guardado("Corvo")).agarra === id("Guarda"), 12000)) !== null, JSON.stringify(await guardado("Corvo")));
      await escolher(j, "Corvo");
      registrar("B4 (Agarrando aparece no personagem)", (await esperarAte(async () => /Agarrando/.test(await canto(j).innerText()), 15000)) !== null, junto(await canto(j).innerText())); await foto("b4-canto", j);
      await direito(j, "Guarda");
      registrar("B5 (preso com folga, dá para Estrangular)", (await esperarAte(async () => (await t(j, "combate-manobra-estrangular").count()) > 0, 12000)) !== null, JSON.stringify([await guardado("Guarda"), await tem(guardaId, "imobilizado")])); await foto("b5-preso", j);
      await escolher(j, "Corvo"); await canto(j).getByRole("button", { name: /Agarrando/ }).click();
      registrar("B6 (soltar tira a condição)", (await esperarAte(async () => !(await tem(guardaId, "agarrado", "imobilizado")) && !(await guardado("Corvo")).agarra, 25000)) !== null, JSON.stringify(await guardado("Corvo")));
      // Derrubar: o jogador passa a ver o +1, e o Caído que sai pela ficha some daqui.
      await direito(j, "Guarda"); await t(j, "combate-manobra-derrubar").click(); await forte(j, "combate-tentar");
      const fimDerrubar = await acaba("derrubar"), caiu = await esperarAte(() => tem(guardaId, "caido"), 8000);
      registrar("B6a (Derrubar põe Caído)", fimDerrubar !== null && caiu !== null, `faixa ${fimDerrubar} ms, ficha ${caiu} ms; ${junto((await prova(j).allInnerTexts()).join(" "))}`);
      await direito(j, "Guarda"); await arma(j, /Faca/).click(); await foto("b6-caido", j);
      registrar("B6b (e o próximo golpe ganha Alvo Caído)", (await esperarAte(async () => /Alvo Caído/.test(await cartao(j).innerText()), 12000)) !== null, junto(await cartao(j).innerText()));
      await admin.from("characters").update({ payload: { ...(await payload(guardaId)), condicoes_ativas: [] } }).eq("id", guardaId);
      registrar("B6c (levantou pela ficha: o +1 sai)", (await esperarAte(async () => !/Alvo Caído/.test(await cartao(j).innerText()), 25000)) !== null, junto(await cartao(j).innerText()));
    }

    if (!parte || parte === "arma") {
      await direito(j, "Guarda"); await arma(j, /Faca/).waitFor({ timeout: 25000 }); await t(j, "combate-manobra-desarmar").click(); await forte(j, "combate-tentar");
      if ((await esperarAte(async () => (await t(n, "prova-liberar").count()) > 0, 6000)) !== null) await t(n, "prova-liberar").click();
      registrar("B7 (Desarmar derruba a arma)", (await acaba("desarmar")) !== null && (await esperarAte(async () => (await guardado("Guarda")).caidas?.length === 1, 12000)) !== null, JSON.stringify(await guardado("Guarda")));
      await t(n, "prova-desfazer").click();
      registrar("B8 (o narrador desfaz)", (await esperarAte(async () => (await guardado("Guarda")).caidas?.length === 0, 20000)) !== null, JSON.stringify(await guardado("Guarda")));
      await direito(j, "Guarda"); await t(j, "combate-manobra-agarrar").click(); await forte(j, "combate-tentar"); await acaba("agarrar");
      await direito(j, "Guarda"); await botao(j, /Fintar/).click(); await forte(j, "combate-tentar");
      await t(n, "prova-resposta-percepcao").waitFor({ timeout: 25000 }); await rolar(n, t(n, "prova-resposta-percepcao"));
      if ((await esperarAte(async () => (await t(n, "prova-liberar").count()) > 0, 5000)) !== null) await t(n, "prova-liberar").click();
      registrar("B9 (Fintar guarda o bônus)", (await acaba("fintar")) !== null && (await esperarAte(async () => ((await guardado("Corvo")).marcas ?? []).some((m) => m.id.startsWith("finta:")), 12000)) !== null, JSON.stringify(await guardado("Corvo")));
      await direito(j, "Guarda"); await arma(j, /Faca/).click(); await foto("b10-finta", j);
      registrar("B10 (entra na conta do ataque)", /Finta/.test(await cartao(j).innerText()), junto(await cartao(j).innerText()));
      await rolar(j, t(j, "combate-atacar"));
      await t(n, "troca-comecar-combate").waitFor({ timeout: 25000 }); await t(n, "troca-comecar-combate").click();
      registrar("B11 (o combate que começa sabe quem segura quem)", (await esperarAte(async () => (await trilha())?.participantes.find((p) => p.id === id("Corvo"))?.estado.agarra === id("Guarda"), 25000)) !== null, JSON.stringify((await trilha())?.participantes.map((p) => p.estado.agarra)));
      await n.waitForTimeout(1500); await foto("b11-combate", n);
      registrar("B12 (e o registro de fora fica limpo)", !(await guardado("Corvo")).agarra, JSON.stringify(await guardado("Corvo")));
    }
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
