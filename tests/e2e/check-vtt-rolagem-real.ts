/**
 * Browser check da ROLAGEM REAL na mesa — a ferramenta "Rolar Dados"
 * usando a FICHA do personagem e gravando no `table_logs`.
 *
 * Existe porque o rolador do VTT nasceu maquete: cinco atributos
 * inventados, seis perícias fixas, resultado que morria no estado do
 * componente. Cada critério abaixo trava um pedaço dessa correção.
 *
 *  1  o seletor de atributo mostra os atributos REAIS da ficha
 *     (Corpo/Mente/Ânimo com os valores do banco), não os inventados
 *  2  o seletor de perícia mostra as perícias da ficha
 *  3  a conta mostra d10 + (atributo + perícia + mod) e a faixa possível
 *  4  rolar GRAVA em `table_logs` como `rolagem_pericia`
 *  5  o payload gravado tem os números da ficha (não os do cliente) e
 *     a regra do cap. 13 (1d10 + atributo + perícia + mod)
 *  6  com CD, o servidor classifica a margem nas SEIS faixas reais
 *  7  a rolagem aparece no Chat da mesa, com a régua das dez faces
 *  7c teste contestado (VS) grava o total do oponente no lugar da CD
 *  8  a rolagem livre (Bandeja de Dados do Chat) grava como `rolagem_expressao`
 *  9  sem token selecionado, a janela já abre no primeiro personagem
 *  J  abrir não pula, reabrir não recarrega, a lista de identidade abre para cima
 * 10  console limpo
 *
 * Uso: npx tsx tests/e2e/check-vtt-rolagem-real.ts
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type ConsoleMessage, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { expandirPainelDaSessao, garantirAlcancavel } from "../../scripts/dev/painelDaSessao";

import { personagemV12 } from "../fixtures/personagemV12";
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

/** Diretório local de capturas, configurável por ARTEFATOS. */
const ARTEFATOS = process.env.ARTEFATOS ?? "scripts/dev/.artefatos-visuais";

let passou = 0;
let falhou = 0;
function ok(criterio: string, cond: boolean, detalhe: string) {
  if (cond) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

function erroRelevante(msg: ConsoleMessage): boolean {
  if (msg.type() !== "error") return false;
  const t = msg.text();
  if (t.includes("favicon") || t.includes("Download the React DevTools")) return false;
  if (t.includes("Cannot update a component") && t.includes("while rendering a different component")) return false;
  return true;
}

const criados = { usuarios: [] as string[], campanhas: [] as string[] };

// Valores da FICHA — os números que o servidor tem que usar, e que o
// cliente não pode inventar.
const CORPO = 4;
const MENTE = 2;
const ANIMO = 3;
const PERICIA_SLUG = "balistica"; // slug REAL do catálogo publicado (`regras_personagem`)
const PERICIA_VALOR = 3;

let campaignId = "";
let narradorEmail = "";
let narradorSenha = "";
let narradorId = "";
let personagemId = "";

async function configurarFixture() {
  const email = `check-rolagem-${Date.now()}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { display_name: "Narradora Gabs" },
  });
  if (error || !data.user) throw new Error(`criar conta: ${error?.message}`);
  narradorId = data.user.id;
  narradorEmail = email;
  narradorSenha = senha;
  criados.usuarios.push(narradorId);

  campaignId = randomUUID();
  const { error: e1 } = await admin.from("campaigns").insert({ id: campaignId, name: "Rolagem real", owner_id: narradorId });
  if (e1) throw new Error(`criar campanha: ${e1.message}`);
  criados.campanhas.push(campaignId);

  personagemId = randomUUID();
  const { error: e2 } = await admin.from("characters").insert({
    id: personagemId,
    name: "Mara Venn",
    status: "draft",
    campaign_id: campaignId,
    owner_id: narradorId,
    // Magista (nível numa vertente): rola também o Dado de Sobrecarga.
    payload: { ...personagemV12("Mara Venn", { atributos: { corpo: CORPO, mente: MENTE, animo: ANIMO },
      pericias: { [PERICIA_SLUG]: PERICIA_VALOR } }), niveis_vertente: { cinetica: 1 } },
  });
  if (e2) throw new Error(`criar personagem: ${e2.message}`);

  const sceneId = randomUUID();
  const { error: e3 } = await admin.from("vtt_scenes").insert({
    id: sceneId, campaign_id: campaignId, nome: "Cena Rolagem", largura: 20, altura: 16, ativa: true,
  });
  if (e3) throw new Error(`criar cena: ${e3.message}`);

  const { error: e4 } = await admin.from("vtt_tokens").insert({
    id: randomUUID(), scene_id: sceneId, campaign_id: campaignId, character_id: personagemId,
    nome: "Mara Venn", sigla: "MV", lado: "pj", vertente: "nenhuma",
    q: 8, r: 6, tamanho: "medio", orientacao: 0, visivel: true,
  });
  if (e4) throw new Error(`criar token: ${e4.message}`);
}

async function limpar() {
  for (const cid of criados.campanhas) {
    await admin.from("table_logs").delete().eq("campaign_id", cid);
    await admin.from("vtt_tokens").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("characters").delete().eq("campaign_id", cid);
    await admin.from("campaign_members").delete().eq("campaign_id", cid);
    await admin.from("campaigns").delete().eq("id", cid);
  }
  for (const uid of criados.usuarios) await admin.auth.admin.deleteUser(uid);
  ok("L (limpeza de fixtures)", true, `${criados.usuarios.length} conta(s), ${criados.campanhas.length} campanha(s)`);
}

async function contextoDe(email: string, senha: string) {
  const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password: senha });
  if (error || !data.session) throw new Error(`login: ${error?.message}`);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await context.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  }]);
  const page = await context.newPage();
  return { page, close: () => browser.close() };
}

/** Espera até `cond` virar verdade (ou estourar) — o log chega por Server Action + Realtime. */
async function esperarAte(cond: () => Promise<boolean>, ms = 12000): Promise<boolean> {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function logsDoTipo(tipo: string) {
  const { data } = await admin.from("table_logs").select().eq("campaign_id", campaignId).eq("type", tipo);
  return data ?? [];
}

/** Abre a ferramenta de dados (atalho R) e espera a janela. */
async function abrirRolador(page: Page) {
  // O atalho alterna: com a janela já aberta, apertar de novo fecharia.
  if (await page.locator('[data-testid="painel-dados"]').isVisible()) return;
  await page.keyboard.press("r");
  await page.locator('[data-testid="painel-dados"]').waitFor({ timeout: 8000 });
}

async function main() {
  await configurarFixture();
  const { page, close } = await contextoDe(narradorEmail, narradorSenha);
  const errosConsole: string[] = [];
  page.on("console", (m) => { if (erroRelevante(m)) errosConsole.push(m.text()); });

  try {
    await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
    await expandirPainelDaSessao(page);
    await page.waitForSelector('[data-testid="painel-vtt"]', { timeout: 20000 });

    // ── J — abrir não pula, reabrir não recarrega ──────────────────
    const janela = page.locator('[data-testid="painel-dados"]');
    await page.keyboard.press("r");
    await janela.waitFor({ timeout: 8000 });
    // A linha já está lá na primeira abertura, zerada, sem texto de carregando.
    const linhaNaHora = await janela.locator('[data-testid="rolador-formula"]').isVisible();
    ok("J0 (a primeira abertura já mostra a linha, sem 'carregando')",
      linhaNaHora && (await janela.getByText(/carregando/i).count()) === 0, `linha=${linhaNaHora}`);
    const tops: number[] = [];
    const fimAmostra = Date.now() + 2500;
    while (Date.now() < fimAmostra) {
      const b = await janela.boundingBox();
      if (b && (await janela.evaluate((e) => getComputedStyle(e).visibility !== "hidden"))) tops.push(Math.round(b.y));
      await page.waitForTimeout(40);
    }
    ok("J1 (a janela abre no lugar e não sobe quando a ficha chega)", tops.length > 0 && Math.max(...tops) - Math.min(...tops) <= 1,
      `topo ${Math.min(...tops)}–${Math.max(...tops)} em ${tops.length} amostras`);
    await janela.locator('[data-testid="rolador-atributo"]').waitFor({ timeout: 30000 });
    await janela.locator('button[aria-label="Fechar ferramenta Rolar Dados"]').click();
    await janela.waitFor({ state: "detached", timeout: 5000 });
    const t0 = Date.now();
    await page.keyboard.press("r");
    await janela.locator('[data-testid="rolador-atributo"]').waitFor({ timeout: 10000 });
    const reabriu = Date.now() - t0;
    ok("J2 (reabrir mostra os personagens e a ficha na hora, sem recarregar)", reabriu < 400 && (await janela.getByText(/carregando/i).count()) === 0, `${reabriu}ms`);
    await janela.locator('[data-testid="rolador-identidade"]').click();
    const pop = page.locator(".re-cab-janela .rv-rf-pop");
    const caixaPop = await pop.boundingBox();
    const caixaGat = await janela.locator('[data-testid="rolador-identidade"]').boundingBox();
    ok("J3 (a lista de Rolando como abre para cima)", !!caixaPop && !!caixaGat && caixaPop.y + caixaPop.height <= caixaGat.y,
      `lista ${caixaPop?.y}+${caixaPop?.height} · gatilho ${caixaGat?.y}`);
    await page.screenshot({ path: `${ARTEFATOS}/rolagem-real-identidade.png` });
    await page.keyboard.press("Escape");

    // J4 — mesmo respiro até a barra que as outras janelas (Medir).
    const folgaAteBarra = async () => page.evaluate(() => {
      const barra = document.querySelector(".rv-ferramentas")?.getBoundingClientRect();
      const jan = [...document.querySelectorAll<HTMLElement>(".rv-fp--f")].find((e) => getComputedStyle(e).visibility !== "hidden");
      const b = jan?.getBoundingClientRect();
      return barra && b ? Math.round(barra.top - b.bottom) : null;
    });
    await page.waitForTimeout(600);
    const folgaDados = await folgaAteBarra();
    ok("J4 (Rolar Dados abre a 12px da barra, a âncora comum das janelas)", folgaDados === 12, `folga=${folgaDados}px`);

    // ── 9 — sem token selecionado, rola pelo primeiro personagem ────
    await abrirRolador(page);
    const nomeIdent = (await janela.locator('[data-testid="rolador-identidade"]').textContent()) ?? "";
    ok("9 (sem token selecionado, a janela já traz a ficha do primeiro personagem)",
      /Mara Venn/.test(nomeIdent) && (await janela.getByText("Sem personagem").count()) === 0, nomeIdent.trim());

    // ── seleciona o token do personagem ────────────────────────────
    // O token pode nascer fora da viewport, e aí `locator.click()` fica
    // 30s esperando "visible, enabled and stable" e mata a suíte sem
    // dizer que o problema é de enquadramento — todos os critérios
    // abaixo dependem deste clique. `garantirAlcancavel` recolhe o
    // painel, afasta o zoom até caber, e remede a cada tentativa
    // (afastar move tudo).
    const pontoToken = await garantirAlcancavel(page, async () => {
      const b = await page.locator(".rv-token").first().boundingBox();
      return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
    });
    ok("9b (o token do personagem está ao alcance do ponteiro)", pontoToken !== null,
      pontoToken ? "" : "coberto pelo painel ou fora da viewport");
    await page.mouse.click(pontoToken!.x, pontoToken!.y);
    // Espera a FICHA chegar, não um relógio: `lerContextoRolagemAction`
    // é uma ida ao servidor, e o seletor de atributo só existe com ela.
    await janela.locator('[data-testid="rolador-atributo"]').waitFor({ timeout: 30000 });

    const opcoesDe = async (testId: string) => {
      await janela.locator(`[data-testid="${testId}"]`).click();
      const textos = await janela.locator(".rv-rf-pop .rv-rf-opt").allTextContents();
      return textos;
    };

    // ── 1/2 — os seletores mostram a FICHA, não a maquete ───────────
    const opcoesAtributo = await opcoesDe("rolador-atributo");
    await page.keyboard.press("Escape");
    const temReais = opcoesAtributo.some((o) => /corpo/i.test(o)) && opcoesAtributo.some((o) => /mente/i.test(o)) && opcoesAtributo.some((o) => /ânimo|animo/i.test(o));
    const temFalsos = opcoesAtributo.some((o) => /potência|reflexos|intelecto|presença/i.test(o));
    ok("1 (atributos são os REAIS da ficha, e os inventados sumiram)", temReais && !temFalsos, opcoesAtributo.join(" | "));
    const valorCorpo = opcoesAtributo.find((o) => /corpo/i.test(o)) ?? "";
    ok("1b (o atributo traz o valor do banco, como bônus)", valorCorpo.includes(`+${CORPO}`), valorCorpo);

    const opcoesPericia = await opcoesDe("rolador-pericia");
    // O catálogo publicado nomeia as perícias; a FICHA dá o valor.
    const balistica = opcoesPericia.find((o) => /bal[íi]stica/i.test(o)) ?? "";
    ok(
      "2 (perícias vêm do catálogo com o valor da ficha)",
      balistica.includes(`+${PERICIA_VALOR}`) && opcoesPericia.some((o) => /arcanismo/i.test(o)),
      `${balistica} · total=${opcoesPericia.length}`,
    );
    await janela.locator(".rv-rf-pop .rv-rf-opt").filter({ hasText: /bal[íi]stica/i }).first().click();

    // ── 3 — a conta: d10 + (atributo + perícia + mod) ───────────────
    const base = CORPO + PERICIA_VALOR;
    const formula = (await janela.locator('[data-testid="rolador-formula"]').textContent()) ?? "";
    ok("3 (a conta anuncia d10 + base e a faixa possível)", formula.includes("d10") && formula.includes(String(base)) && formula.includes(`${base + 1}–${base + 10}`), formula);

    // ── 4/5/6 — rola com CD e confere o que foi GRAVADO ────────────
    await janela.locator('[data-testid="rolador-alvo"]').fill("12");
    await page.waitForTimeout(150);
    await janela.screenshot({ path: `${ARTEFATOS}/rolagem-real-janela.png` });

    // A dica do "quem vê" abre à direita, opaca, com o estado atual.
    await janela.locator('[data-testid="rolador-visibilidade"]').hover();
    const dica = page.locator(".rv-dica--portal");
    await dica.waitFor({ timeout: 3000 });
    const dicaTexto = (await dica.textContent()) ?? "";
    const caixaDica = await dica.boundingBox();
    const caixaBotao = await janela.locator('[data-testid="rolador-visibilidade"]').boundingBox();
    ok("3b (a dica do quem-vê diz o estado e abre à direita do botão)",
      /mesa/i.test(dicaTexto) && !!caixaDica && !!caixaBotao && caixaDica.x >= caixaBotao.x + caixaBotao.width,
      `"${dicaTexto}" x=${caixaDica?.x} botão até ${caixaBotao ? caixaBotao.x + caixaBotao.width : "?"}`);
    await page.screenshot({ path: `${ARTEFATOS}/rolagem-real-dica.png` });
    await page.mouse.move(10, 10);

    const botaoRolar = janela.locator("button").filter({ hasText: /^Rolar$/ }).first();
    await botaoRolar.click();
    const gravou = await esperarAte(async () => (await logsDoTipo("rolagem_pericia")).length > 0, 15000);
    ok("4 (rolar grava `rolagem_pericia` no table_logs)", gravou, gravou ? "1 linha" : "nenhuma linha em 15s");

    const linhas = await logsDoTipo("rolagem_pericia");
    const p = (linhas[0]?.payload ?? {}) as Record<string, unknown>;
    const dados = Array.isArray(p.dados) ? (p.dados as number[]) : [];
    const d10 = typeof p.dadoEscolhido === "number" ? p.dadoEscolhido : -1;
    const total = typeof p.total === "number" ? p.total : -1;
    const periciaValor = typeof p.periciaValor === "number" ? p.periciaValor : -1;
    const regraOk =
      p.regra === "1d10" && p.faces === 10 &&
      dados.length === 1 && Number.isInteger(dados[0]) && dados[0] >= 1 && dados[0] <= 10 &&
      d10 === dados[0] &&
      p.atributoValor === CORPO &&
      periciaValor === PERICIA_VALOR &&
      total === d10 + CORPO + PERICIA_VALOR + 0;
    ok(
      "5 (payload usa os números da FICHA e a regra do cap. 13: d10 + atributo + perícia + mod)",
      regraOk,
      `regra=${p.regra} dados=${JSON.stringify(dados)} atributo=${p.atributoValor} pericia=${periciaValor} total=${total}`,
    );
    const sob = p.dadoSobrecarga;
    ok("5c (magista grava o Dado de Sobrecarga, sem mudar o total)", typeof sob === "number" && sob >= 1 && sob <= 10, `dadoSobrecarga=${sob}`);
    ok("5b (autoria é o personagem, resolvida no servidor)", p.characterNome === "Mara Venn" && p.characterId === personagemId, `${p.characterNome}`);

    const faixas = ["falha_critica", "falha_padrao", "falha_limitada", "sucesso_limitado", "sucesso_padrao", "sucesso_critico"];
    const classificacao = typeof p.classificacaoMargem === "string" ? p.classificacaoMargem : "";
    const margem = typeof p.margem === "number" ? p.margem : NaN;
    ok(
      "6 (margem classificada nas SEIS faixas reais, e coerente com total − CD)",
      faixas.includes(classificacao) && margem === total - 12 && p.cd === 12,
      `cd=${p.cd} margem=${margem} faixa=${classificacao}`,
    );

    // ── 7 — a rolagem aparece no Chat, com a régua ─────────────────
    await page.locator('[data-testid="painel-aba-chat"]').click();
    const apareceu = await esperarAte(async () => (await page.locator('[data-testid="painel-feed-rolagem"]').count()) > 0, 12000);
    ok("7 (a rolagem vira card no Chat da mesa)", apareceu, apareceu ? "card presente" : "nenhum card em 12s");
    const regua = await page.locator('[data-testid="painel-feed-regua"]').count();
    ok("7b (o card traz a régua das dez faces)", regua > 0, `réguas=${regua}`);
    const losango = await page.locator('[data-testid="painel-feed-regua-sobrecarga"]').count();
    const par = await page.locator('[data-testid="painel-feed-par"]').innerText().catch(() => "");
    ok("7d (o card mostra o losango da Sobrecarga e o par Normal/Sobrecarga)", losango > 0 && /Normal/i.test(par) && /Sobrecarga/i.test(par), `losango=${losango} par="${par.replace(/\s+/g, " ")}"`);
    await page.screenshot({ path: `${ARTEFATOS}/rolagem-real-chat.png` });

    // ── 7e/7f — usar o Dado de Sobrecarga e desfazer (cap. 18, proposta E) ──
    const pontos = async () => {
      const { data } = await admin.from("characters").select("payload").eq("id", personagemId).single();
      return ((data?.payload ?? {}) as Record<string, unknown>).sobrecarga_usada_dia ?? 0;
    };
    const pontosAntes = await pontos();
    const tTroca = Date.now();
    await page.locator('[data-testid="painel-feed-usar-sobrecarga"]').first().click();
    await page.locator('[data-testid="painel-feed-troca"]').first().waitFor({ timeout: 3000 }).catch(() => {});
    const msTroca = Date.now() - tTroca;
    ok("7h (o cartão troca na hora do clique, sem esperar o servidor)", msTroca < 400, `${msTroca}ms`);
    const tConfirma = Date.now();
    const confirmou = await esperarAte(async () => (await page.locator('[data-testid="painel-feed-consequencia"]').first().innerText().catch(() => "")).trim() !== "", 12000);
    ok("7i (o servidor confirma a troca e o preço chega)", confirmou, `${Date.now() - tConfirma}ms depois`);
    const trocou = await esperarAte(async () => (await page.locator('[data-testid="painel-feed-troca"]').count()) > 0, 12000);
    const totalTroca = (await page.locator('[data-testid="painel-feed-resultado"]').first().innerText().catch(() => "")).trim();
    const esperado = String((typeof p.dadoSobrecarga === "number" ? p.dadoSobrecarga : 0) + CORPO + PERICIA_VALOR);
    const pontosDepois = await pontos();
    const consequencia = await page.locator('[data-testid="painel-feed-consequencia"]').first().innerText().catch(() => "");
    ok("7e (usar o Sobrecarga troca o total, cobra +1 na ficha e mostra o preço)",
      trocou && totalTroca === esperado && pontosDepois === Number(pontosAntes) + 1 && (await logsDoTipo("sobrecarga_troca")).length === 1,
      `total=${totalTroca} (esperado ${esperado}) sobrecarga ${pontosAntes}→${pontosDepois} preço="${consequencia}"`);
    const chip = (await page.locator('[data-testid="painel-feed-dados"]').first().innerText().catch(() => "")).replace(/\s+/g, " ");
    ok("7g (depois da troca, a ficha do dado embaixo mostra o de Sobrecarga)", chip.includes(` ${p.dadoSobrecarga} `) || chip.includes(`${p.dadoSobrecarga} +`), `"${chip}"`);
    await page.screenshot({ path: `${ARTEFATOS}/rolagem-real-troca.png` });
    // Clicar no Normal também desfaz.
    await page.locator('[data-testid="painel-feed-voltar-normal"]').first().click();
    const desfez = await esperarAte(async () => (await page.locator('[data-testid="painel-feed-troca"]').count()) === 0, 12000);
    const tDesfaz = Date.now();
    await esperarAte(async () => (await pontos()) === pontosAntes, 12000);
    const msDesfaz = Date.now() - tDesfaz;
    const pontosFinal = await pontos();
    const totalFinal = (await page.locator('[data-testid="painel-feed-resultado"]').first().innerText().catch(() => "")).trim();
    ok("7f (clicar no Normal desfaz: devolve o ponto e o total do Normal)", desfez && pontosFinal === pontosAntes && totalFinal === String(total),
      `sobrecarga=${pontosFinal} total=${totalFinal} · servidor ${msDesfaz}ms`);

    // ── 7c — contestado: o total do oponente no lugar da CD ────────
    await abrirRolador(page);
    await janela.locator('[data-testid="rolador-alvo-tipo"]').click();
    await janela.locator('[data-testid="rolador-alvo"]').fill("9");
    await page.waitForTimeout(150);
    await janela.locator("button").filter({ hasText: /^Rolar$/ }).first().click();
    const gravouVs = await esperarAte(async () => (await logsDoTipo("rolagem_pericia")).length > 1, 15000);
    const vs = ((await logsDoTipo("rolagem_pericia")).find((l) => (l.payload as Record<string, unknown>)?.oponenteResultado != null)?.payload ?? {}) as Record<string, unknown>;
    const vsTotal = typeof vs.total === "number" ? vs.total : NaN;
    ok(
      "7c (VS grava o oponente, sem CD, com margem = total − oponente)",
      gravouVs && vs.oponenteResultado === 9 && vs.cd == null && vs.margem === vsTotal - 9,
      `oponente=${vs.oponenteResultado} cd=${vs.cd} total=${vsTotal} margem=${vs.margem} empate=${vs.empate}`,
    );

    // ── 8 — rolagem livre grava como expressão ─────────────────────
    // A janela Rolar Dados é só o teste; a livre mora na Bandeja do Chat.
    ok("8a (a janela não tem mais abas: só o teste)", (await janela.getByRole("tab").count()) === 0, "sem abas");
    await page.locator('[data-testid="painel-aba-chat"]').click();
    const bandeja = page.locator(".rv-bandeja-casca");
    const gatilhoBandeja = page.locator('[data-testid="painel-bandeja-dados"]');
    if ((await gatilhoBandeja.getAttribute("aria-expanded")) !== "true") await gatilhoBandeja.click();
    await bandeja.locator('button[aria-label="Adicionar d8"]').click();
    await page.waitForTimeout(200);
    await bandeja.screenshot({ path: `${ARTEFATOS}/rolagem-real-livre.png` });
    const rolarLivre = bandeja.locator("button").filter({ hasText: /^Rolar \d/ }).first();
    await rolarLivre.click();
    const gravouLivre = await esperarAte(async () => (await logsDoTipo("rolagem_expressao")).length > 0, 15000);
    ok("8 (rolagem livre grava `rolagem_expressao`)", gravouLivre, gravouLivre ? "1 linha" : "nenhuma linha em 15s");

    // 8c — modo padrão da bandeja livre é SOMAR: no Chat, nenhum dado
    // pode sair destacado (todos entram na soma, nenhum "venceu").
    await page.locator('[data-testid="painel-aba-chat"]').click();
    await page.waitForTimeout(600);
    const cartaoLivre = page.locator('[data-testid="painel-feed-rolagem"]').first();
    const chipsDestacados = await cartaoLivre.locator('.pn-chip[data-acento="cy"]').count();
    await page.screenshot({ path: `${ARTEFATOS}/rolagem-livre-somar-chat.png` });
    ok("8c (modo Somar não destaca dado nenhum no card do Chat)", chipsDestacados === 0, `chips destacados=${chipsDestacados}`);
    if (gravouLivre) {
      const pl = ((await logsDoTipo("rolagem_expressao"))[0]?.payload ?? {}) as Record<string, unknown>;
      ok("8b (expressão canônica e dados numéricos no payload)", typeof pl.expressao === "string" && /\d+d\d+/.test(pl.expressao as string) && Array.isArray(pl.dados), `${pl.expressao} ${JSON.stringify(pl.dados)}`);
    }

    // ── 9-d100 — um d100 são DOIS d10 na mesa ──────────────────────
    //
    // Não existe peça de cem faces: percentil se rola com um d10 de
    // dezenas (00…90) e um d10 comum (1…10). A mesa lança os DOIS
    // corpos, e a janela mostra UMA peça com a soma — o número de 1 a
    // 100 que a pessoa pediu.
    //
    // O que se prova: o log guarda `1d100` com UM valor, dentro de
    // 1–100. A primeira tentativa usava um corpo só, com faces 00…90:
    // registrava 0 e nunca alcançava 91–100 — um erro que passaria
    // despercebido por muitas rolagens antes de alguém desconfiar.
    {
      await page.locator('[data-testid="painel-aba-chat"]').click();
      if ((await gatilhoBandeja.getAttribute("aria-expanded")) !== "true") await gatilhoBandeja.click();
      // Bandeja limpa: o conjunto da rolagem anterior ainda está lá, e
      // a expressão sairia "1d8+1d100".
      const limpar = bandeja.locator("button").filter({ hasText: /^Limpar$/i });
      if (await limpar.count()) await limpar.first().click();
      await bandeja.locator('button[aria-label="Adicionar d100"]').click();
      await page.waitForTimeout(200);
      await bandeja.locator("button").filter({ hasText: /^Rolar \d/ }).first().click();

      const achar = async () => {
        const linhas = await logsDoTipo("rolagem_expressao");
        return linhas.find((l) => (l.payload as Record<string, unknown>)?.expressao === "1d100") ?? null;
      };
      const gravou = await esperarAte(async () => (await achar()) !== null, 15000);
      const pl = ((await achar())?.payload ?? {}) as Record<string, unknown>;
      const dados = Array.isArray(pl.dados) ? (pl.dados as number[]) : [];
      const valor = dados[0];
      ok(
        "9-d100 (um d100 vira UMA leitura de 1 a 100, somando dezena e unidade)",
        gravou && dados.length === 1 && Number.isInteger(valor) && valor >= 1 && valor <= 100,
        `expressao=${String(pl.expressao)} dados=${JSON.stringify(dados)} total=${String(pl.total)}`,
      );
    }

    // ── 11 — mesa sem personagem: rola como a conta, tudo em 0 ─────
    {
      const vazia = randomUUID();
      const { error: eV } = await admin.from("campaigns").insert({ id: vazia, name: "Sem personagem", owner_id: narradorId });
      if (eV) throw new Error(`criar campanha vazia: ${eV.message}`);
      criados.campanhas.push(vazia);
      await admin.from("vtt_scenes").insert({ id: randomUUID(), campaign_id: vazia, nome: "Cena vazia", largura: 20, altura: 16, ativa: true });
      await page.goto(`${BASE_URL}/mesas/${vazia}`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-testid="painel-vtt"]', { timeout: 30000 });
      await abrirRolador(page);
      await janela.locator('[data-testid="rolador-atributo"]').waitFor({ timeout: 30000 });
      const formulaVazia = (await janela.locator('[data-testid="rolador-formula"]').textContent()) ?? "";
      const seletor = await janela.locator('[data-testid="rolador-identidade"]').count();
      await janela.screenshot({ path: `${ARTEFATOS}/rolagem-real-sem-personagem.png` });
      ok("11 (sem personagem a janela abre com tudo em 0 e sem seletor de identidade)",
        seletor === 0 && formulaVazia.includes("1–10"), `seletor=${seletor} · ${formulaVazia}`);
      await janela.locator("button").filter({ hasText: /^Rolar$/ }).first().click();
      const achar = async () => {
        const { data } = await admin.from("table_logs").select().eq("campaign_id", vazia).eq("type", "rolagem_pericia");
        return data?.[0] ?? null;
      };
      const gravouVazia = await esperarAte(async () => (await achar()) !== null, 15000);
      const pv = ((await achar())?.payload ?? {}) as Record<string, unknown>;
      ok("11b (a rolagem sem personagem grava no nome da conta, com d10 + 0)",
        gravouVazia && pv.autorNome === "Narrador" && pv.characterId == null && pv.total === pv.dadoEscolhido,
        `autor=${pv.autorNome} total=${pv.total} d10=${pv.dadoEscolhido}`);
    }

    ok("10 (console sem erro novo)", errosConsole.length === 0, errosConsole.slice(0, 2).join(" | ") || "limpo");
  } finally {
    await close();
    await limpar();
  }

  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  if (falhou > 0) process.exit(1);
}

main().catch(async (e) => { console.error(e); await limpar(); process.exit(1); });
