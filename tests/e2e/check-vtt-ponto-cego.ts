/**
 * O PONTO CEGO na mesa: pelas costas do alvo ele entra sozinho no cartão, o
 * arco acende no mapa, e o token vira ao andar e ao atacar.
 *
 * Uso: npx tsx tests/e2e/check-vtt-ponto-cego.ts   (FOTOS=<pasta> guarda telas)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { createInitialCharacter } from "../../src/lib/character/createCharacter";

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
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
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

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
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
  const fotos = process.env.FOTOS;
  const narrador = await criarConta("narrador"), jogador = await criarConta("jogador");
  const campaignId = randomUUID(), personagemId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_ponto_cego`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string) => ({ id: randomUUID(), itemSlug, itemNome, categoria: "arma", quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z" });
  const { error: e1 } = await admin.from("characters").insert({
    id: personagemId, campaign_id: campaignId, owner_id: jogador.id, name: "Corvo",
    payload: { ...personagemV12("Corvo"), inventario: [item("armas_armas_corpo_a_corpo_faca", "Faca")] },
  });
  if (e1) throw new Error(e1.message);
  await admin.from("character_controllers").insert({ character_id: personagemId, campaign_id: campaignId, user_id: jogador.id });
  // Corvo no meio. Vigia olha para a direita e Sentinela para a esquerda: os dois de costas para ele. Batedor olha para ele.
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: personagemId, nome: "Corvo", sigla: "CO", lado: "pj", q: 9, r: 9, direcao: 2 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 10, r: 9, direcao: 0 },
    { ...comum, character_id: null, nome: "Sentinela", sigla: "SE", lado: "pn", q: 8, r: 9, direcao: 3 },
    { ...comum, character_id: null, nome: "Batedor", sigla: "BA", lado: "pn", q: 9, r: 10, direcao: 2 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const linha = async (nome: string) => (await admin.from("vtt_tokens").select("q, r, direcao, revision").eq("id", id(nome)).single()).data!;
  const virar = async (nome: string, direcao: number) => { const { revision } = await linha(nome); await admin.from("vtt_tokens").update({ direcao, revision: revision + 1 }).eq("id", id(nome)); };

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.setDefaultTimeout(6000);
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    const foto = async (nome: string) => { if (fotos) { await j.waitForTimeout(350); await j.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    const caixa = async (nome: string) => (await j.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!;
    const meio = async (nome: string) => { const b = await caixa(nome); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    await n.keyboard.press("l");
    await n.locator('[data-testid="combate-comecar"]').click();
    await j.waitForSelector('[data-testid="combate-recursos"]', { timeout: 20000 });

    const abrir = async (nome: string) => {
      if (await j.getByTestId("combate-cartao").count()) { await j.keyboard.press("Escape"); await j.waitForTimeout(800); }
      const c = await meio(nome);
      await j.mouse.click(c.x, c.y, { button: "right" });
      await j.waitForSelector('[data-testid="combate-cartao"]');
      await j.mouse.move(c.x, c.y - 260);
    };
    const faca = () => j.getByTestId("combate-cartao").locator(".atk", { hasText: "Faca" }).first().click();
    const chave = j.getByTestId("combate-pelas-costas"), arco = j.getByTestId("combate-arco-das-costas"), noAjuste = j.getByTestId("combate-ponto-cego");
    const conta = async () => ((await j.locator(".cbt .ctz .fm").textContent()) ?? "").replace(/\s+/g, " ");
    const aceso = async () => (await arco.getAttribute("data-aceso")) === "true";

    // 1. Pelas costas.
    await abrir("Vigia"); await faca();
    registrar("1a (pelas costas a linha vem ligada, com o +1 na conta e o arco aceso)", (await chave.getAttribute("aria-pressed")) === "true" && /Ponto cego \+1/.test(await conta()) && await aceso(), await conta());
    await foto("1-costas");
    await chave.click(); await j.mouse.move(700, 80);
    registrar("1b (um clique tira o +1, apaga o arco e a linha fica)", (await chave.getAttribute("aria-pressed")) === "false" && !/Ponto cego/.test(await conta()) && !(await aceso()), await conta());
    await foto("2-desligado");
    await chave.click();

    // 2. O alvo vira com o cartão aberto.
    await virar("Vigia", 3);
    registrar("2a (o alvo se vira: a linha some e o arco apaga)", (await esperarAte(async () => (await chave.count()) === 0 && !(await aceso()))) !== null, await conta());
    await j.getByTestId("combate-ajustar").click(); await noAjuste.click();
    registrar("2b (de frente, dá para ligar à mão no ajuste)", /Ponto cego \+1/.test(await conta()) && !(await aceso()), await conta());
    await foto("3-frente");
    await noAjuste.click(); await virar("Vigia", 0);
    registrar("2c (de costas de novo, a linha volta e sai do ajuste)", (await esperarAte(async () => (await chave.count()) === 1 && (await noAjuste.count()) === 0)) !== null, "");

    // 3. O lado do cartão.
    await abrir("Vigia");
    const direita = (await j.getByTestId("combate-cartao").boundingBox())!.x > (await caixa("Vigia")).x;
    await abrir("Sentinela"); await faca();
    const c = (await j.getByTestId("combate-cartao").boundingBox())!;
    registrar("3 (o cartão abre do lado oposto a quem ataca)", direita && c.x + c.width < (await meio("Sentinela")).x && await aceso(), `${Math.round(c.x + c.width)}`);
    await foto("4-esquerda");

    // 4. De frente, e uma manobra.
    await abrir("Batedor"); await faca();
    registrar("4a (quem olha para o atacante não tem a linha)", (await chave.count()) === 0 && !(await aceso()), await conta());
    await abrir("Vigia"); await j.getByTestId("combate-manobra-derrubar").click();
    registrar("4b (a manobra pelas costas também conta)", (await chave.count()) === 1 && /Ponto cego \+1/.test(await conta()), await conta());
    await foto("5-manobra");

    // 5. Atacar vira o token, e o servidor recebe o Ponto cego.
    await abrir("Vigia"); await faca();
    await j.getByTestId("combate-atacar").click();
    registrar("5a (quem ataca vira para o alvo)", (await esperarAte(async () => (await linha("Corvo")).direcao === 0)) !== null, `${(await linha("Corvo")).direcao}`);
    const ataque = async () => (await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_declared").limit(1)).data?.[0]?.payload as { pontoCego?: boolean; ajustesAtaque?: { nome: string; valor: number }[] } | undefined;
    await esperarAte(async () => !!(await ataque()), 20000);
    const a = await ataque();
    registrar("5b (o +1 entra no teste e o escudo não cobre)", a?.pontoCego === true && !!a.ajustesAtaque?.some((x) => x.nome === "Ponto cego" && x.valor === 1), JSON.stringify(a?.ajustesAtaque));

    // 6. Andar vira o token, e desfazer devolve o olhar.
    await n.waitForTimeout(500);
    const naTela = async () => n.locator(`.rv-token[data-token-id="${id("Batedor")}"]`).first().boundingBox();
    await n.keyboard.press("Escape"); await n.keyboard.press("Escape");
    const b = (await naTela())!, x = b.x + b.width / 2, y = b.y + b.height / 2, passo = (await meio("Vigia")).x - (await meio("Corvo")).x;
    await n.mouse.move(x, y); await n.mouse.down(); await n.mouse.move(x + passo, y, { steps: 6 }); await n.mouse.move(x + passo * 3, y, { steps: 6 }); await n.mouse.up();
    registrar("6a (andar para a direita termina olhando para a direita)", (await esperarAte(async () => { const l = await linha("Batedor"); return l.q === 12 && l.direcao === 0; }, 20000)) !== null, JSON.stringify(await linha("Batedor")));
    await n.waitForTimeout(900); await n.keyboard.press("Control+z");
    registrar("6b (um desfazer volta o lugar e o olhar)", (await esperarAte(async () => { const l = await linha("Batedor"); return l.q === 9 && l.direcao === 2; })) !== null, JSON.stringify(await linha("Batedor")));
    registrar("7 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 3).join(" | ") || "nenhum");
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
  console.error("\ncheck-vtt-ponto-cego FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
