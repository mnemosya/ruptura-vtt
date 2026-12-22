/**
 * Browser check da animação de movimento de token no VTT — mouse real
 * do Playwright, banco real, duas sessões reais (narrador + jogador).
 *
 * Cobre os itens da validação obrigatória que exigem browser (os itens
 * puramente matemáticos — duração ponderada por terreno, limites
 * mínimo/máximo, easing, interpolação, adjacência da rota expandida —
 * já têm prova unitária em `tests/unit/test-vtt-animacao.ts`; rodar os
 * dois é o par completo):
 *
 *  1.   Token NA MÃO: a cópia segue o ponteiro, o original fica apagado
 *       na origem e o hex de destino acende.
 *  2.   Soltou: o token só assenta (encaixe curto), sem refazer a rota.
 *  3.   Arrasto em L AO VIVO: quem assiste vê o token no cotovelo
 *       enquanto a mão está lá, com a distância na ponta.
 *  4/5. Arrasto rápido (poucos `steps` de mouse) ainda produz um
 *       movimento ACEITO pelo servidor — prova indireta de que a rota
 *       enviada foi expandida e é adjacente (senão a migration 0069
 *       rejeitaria com "rota não é contínua").
 *  8.   Termina EXATAMENTE no centro do hex de destino.
 *  9.   O eco Realtime da própria ação não reinicia a animação —
 *       posição estável depois de assentar.
 *  10.  Outro cliente vê o arrasto ao vivo: o token já está no destino
 *       antes de a mão soltar, e termina exato nele.
 *  11.  Sem broadcast (mudança direta no banco via service role,
 *       simulando um evento perdido), o eco do banco ainda reconcilia
 *       o destino.
 *  12.  Rejeição do servidor (permissão revogada em pleno arrasto)
 *       devolve o token suavemente à origem, sem persistir nada.
 *  13/14. Undo percorre a rota inversa, redo percorre a original.
 *  15.  Pan continua funcionando logo depois de soltar.
 *  16.  O token que ainda assenta pode ser pego no ar.
 *  17.  Outro token continua interativo durante a animação do primeiro.
 *  18.  `prefers-reduced-motion` pula direto pro destino.
 *  1a.  Apertar sem mover já ergue o token; 23. soltar sem mover o desce.
 *  24.  Visão ligada: ao soltar longe por uma rota em zigue-zague, a luz corre
 *       com o token sem tremer, e quem assiste só a vê sair depois de soltar.
 *  22.  Token oculto: nem a rota nem o arrasto ao vivo saem pelo canal.
 *  19.  Uma única escrita no banco por movimento confirmado (revisão
 *       sobe exatamente 1, nunca uma sequência de intermediárias).
 *
 * Regressão geral (seleção, medição, hints, terrenos, undo/redo do
 * jeito de sempre) fica pro `check-vtt-integracao.ts` — não duplicado
 * aqui.
 *
 * Uso: npx tsx tests/e2e/check-vtt-animacao-movimento.ts (servidor
 * dev já rodando em localhost:3000).
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import type { ConsoleMessage } from "playwright";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { hexParaPixel } from "../../src/lib/vtt/hex";
import { TAM } from "../../src/features/vtt/mapa/MapaHex";
import { garantirTokenAlcancavel, recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";

import { personagemV12 } from "../fixtures/personagemV12";
loadDotenv({ path: ".env.local" });

function requireEnv(nome: string): string {
  const v = process.env[nome];
  if (!v) { console.error(`Variável de ambiente ausente: ${nome}`); process.exit(1); }
  return v;
}
const admin = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const anonKey = requireEnv("SUPABASE_ANON_KEY");
const supabaseUrl = requireEnv("SUPABASE_URL");

let passou = 0;
let falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe: string) {
  if (ok) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}
function erroRelevante(msg: ConsoleMessage): boolean {
  if (msg.type() !== "error") return false;
  const t = msg.text();
  if (t.includes("favicon") || t.includes("Download the React DevTools")) return false;
  // Mesma exclusão documentada em `check-vtt-integracao.ts`: corrida
  // pré-existente entre a atualização otimista de apagar marcação e o
  // próprio eco Realtime — não relacionada a esta rodada.
  if (t.includes("Cannot update a component") && t.includes("while rendering a different component")) return false;
  return true;
}

let campaignId: string | null = null;
let sceneId: string | null = null;
let jogadorId: string | null = null;
let jogadorEmail: string | null = null;
let jogadorSenha: string | null = null;
let characterId: string | null = null;
let narradorEmail: string | null = null;
let narradorSenha: string | null = null;
const criados = { usuarios: [] as string[], campanhas: [] as string[] };

async function donoAtual(): Promise<string> {
  const email = `check-vtt-anim-narrador-${Date.now()}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { display_name: "Narrador Anim" } });
  if (error) throw new Error(`Falha ao criar narrador fixture: ${error.message}`);
  criados.usuarios.push(data.user.id);
  narradorEmail = email; narradorSenha = senha;
  return data.user.id;
}

async function configurarFixture(): Promise<void> {
  campaignId = randomUUID();
  const { error: e1 } = await admin.from("campaigns").insert({ id: campaignId, name: "VTT Animação", owner_id: await donoAtual() });
  if (e1) throw new Error(`Falha ao criar campanha: ${e1.message}`);
  criados.campanhas.push(campaignId);

  const email = `check-vtt-anim-jogador-${Date.now()}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { display_name: "Jogador Anim" } });
  if (error) throw new Error(`Falha ao criar jogador fixture: ${error.message}`);
  jogadorId = data.user.id; jogadorEmail = email; jogadorSenha = senha;
  criados.usuarios.push(jogadorId);

  const { error: e2 } = await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogadorId, role: "player", status: "active", origem: "fixture_vtt_anim" });
  if (e2) throw new Error(`Falha ao adicionar jogador: ${e2.message}`);

  const novoId = randomUUID();
  const { error: e3 } = await admin.from("characters").insert({
    id: novoId, name: "PJ do teste de animação", owner_label: null, status: "draft",
    payload: personagemV12("PJ do teste de animação"), campaign_id: campaignId, owner_id: jogadorId,
  });
  if (e3) throw new Error(`Falha ao criar personagem: ${e3.message}`);
  characterId = novoId;
  const { error: e4 } = await admin.from("character_controllers").insert({ character_id: characterId, campaign_id: campaignId, user_id: jogadorId });
  if (e4) throw new Error(`Falha ao conceder controle: ${e4.message}`);
}

async function contextoDe(email: string, senha: string): Promise<{ browser: Browser; context: BrowserContext; page: Page; close: () => Promise<void> }> {
  const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password: senha });
  if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 950 } });
  await context.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  }]);
  const page = await context.newPage();
  return { browser, context, page, close: () => browser.close() };
}

async function limpar() {
  if (characterId) await admin.from("character_controllers").delete().eq("character_id", characterId);
  if (characterId) await admin.from("characters").delete().eq("id", characterId);
  for (const cid of criados.campanhas) {
    await admin.from("vtt_marks").delete().eq("campaign_id", cid);
    await admin.from("vtt_terrain").delete().eq("campaign_id", cid);
    await admin.from("vtt_tokens").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("campaign_members").delete().eq("campaign_id", cid);
    await admin.from("campaigns").delete().eq("id", cid);
  }
  for (const uid of criados.usuarios) await admin.auth.admin.deleteUser(uid);
  registrar("L (limpeza de fixtures)", true, `${criados.usuarios.length} usuário(s), ${criados.campanhas.length} campanha(s)`);
}

/** Lê o `transform="translate(x y)"` do `<g>` do token pela SIGLA, via `page.evaluate` — sem depender de `data-testid` que não existe nesta camada. */
/** Posição (pixels do mundo) da cópia do token NA MÃO — `null` quando nada está na mão. */
async function lerMao(page: Page): Promise<{ x: number; y: number } | null> {
  const t = await page.evaluate(() => {
    const g = document.querySelector('[data-testid="vtt-token-na-mao"]');
    return g && g.childElementCount > 0 ? g.getAttribute("transform") : null;
  });
  const m = t?.match(/translate\(\s*(-?[\d.e+-]+)[\s,]+(-?[\d.e+-]+)/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

async function lerTransformToken(page: Page, sigla: string): Promise<{ x: number; y: number } | null> {
  const transform: string | null = await page.evaluate((sig) => {
    const els = Array.from(document.querySelectorAll(".rv-camada-tokens .rv-token text.rv-token-sigla"));
    const el = els.find((e) => e.textContent === sig);
    // `.closest(".rv-token")`, NÃO `.closest("g")` — desde a pegada
    // multicelular, o `<text>` da sigla mora DENTRO de um `<g>` interno
    // (`translate(origemLocal)`, a origem mecânica LOCAL relativa à
    // âncora — sempre `(0,0)` pra tokens de 1 célula, por isso todo
    // read caía em zero) que é FILHO do `<g class="rv-token">` raiz —
    // o `translate` animado por `useAnimacaoToken` fica no raiz, não
    // no interno.
    return el ? el.closest(".rv-token")?.getAttribute("transform") ?? null : null;
  }, sigla);
  if (!transform) return null;
  const m = transform.match(/translate\(([-\d.]+)\s+([-\d.]+)\)/);
  if (!m) return null;
  return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
}

function distancia(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function perto(a: { x: number; y: number }, b: { x: number; y: number }, eps = 0.5): boolean {
  return distancia(a, b) < eps;
}

/**
 * Dimensão da cena DESTA fixture — a própria suíte grava estes valores
 * em `vtt_scenes` antes de medir qualquer coisa (ver `main`). Já foram
 * "a mesma dimensão da `CENA_DEMO`", o que amarrava o script a um dado
 * de semente que mudou por baixo dele.
 */
// Pequena de propósito: os critérios arrastam com o MOUSE sobre a
// tela, então tudo que participa precisa estar dentro do que a câmera
// mostra. Uma cena de 26 colunas é mais larga que a viewport do teste,
// e metade dos destinos caía fora — o gesto acontecia no vazio e o
// token não saía do lugar.
// A largura é o que aperta: o palco perde a barra de ferramentas à
// esquerda e o painel de sessão à direita, então sobra bem menos que a
// viewport. Célula fora da área visível não é alcançável pelo mouse —
// o `mouse.move` é limitado à janela — e o arrasto termina onde não
// devia. 12 colunas cabem com folga, e ainda deixam espaço pros
// deslocamentos de até 6 células que os critérios fazem.
const LARGURA_CENA = 12;
const ALTURA_CENA = 12;

/**
 * Centro de tela (CSS px) de UMA célula (q,r) — via `boundingBox()` do
 * `<path>` real da grade, nunca calculando a conversão mundo→tela na
 * mão. A geometria da SVG (`viewBox` vs. tamanho renderido) tem um
 * fator de escala que NÃO é necessariamente 1:1 mesmo com zoom=1 —
 * medir a caixa de verdade no DOM evita ter que reproduzir essa
 * conta (achado real: um mouse.move com delta em unidades de MUNDO
 * aplicado direto em pixels de TELA supera ou fica aquém do alvo).
 */
async function boxDaCelula(page: Page, hex: { q: number; r: number }): Promise<{ x: number; y: number } | null> {
  const qRaw = hex.q + Math.floor(hex.r / 2);
  const indice = hex.r * LARGURA_CENA + qRaw;
  const box = await page.locator(".rv-camada-grade path").nth(indice).boundingBox();
  return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
}

/** Centro de tela (CSS px) do `<g>` de UM token, pela sigla — mesma técnica: `getBoundingClientRect()` real, nunca calculado. */
async function boxDoToken(page: Page, sigla: string): Promise<{ x: number; y: number } | null> {
  return page.evaluate((sig) => {
    const els = Array.from(document.querySelectorAll(".rv-camada-tokens .rv-token text.rv-token-sigla"));
    const el = els.find((e) => e.textContent === sig)?.closest("g");
    const r = el?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, sigla);
}

/**
 * Espera o BANCO refletir o gesto antes de afirmar sobre ele.
 *
 * Os critérios abaixo já esperam a ANIMAÇÃO terminar, e por muito tempo
 * isso serviu como espera da gravação também — mas são coisas
 * diferentes: a animação é local e a gravação é uma ida ao servidor,
 * que sob carga chega depois. Ler o banco logo após o `mouse.up()` é
 * uma corrida, e ela falhava de forma intermitente (reproduzido: mesmo
 * arrasto, mesma rota, ora persistido ora "não persistido" — a
 * diferença era só o instante da leitura).
 *
 * Espera CONDIÇÃO, nunca tempo. Devolve a última linha lida mesmo se a
 * condição não se cumprir, pra que a mensagem de falha mostre o que o
 * banco de fato tinha em vez de "undefined".
 */
async function esperarNoBanco<T extends Record<string, unknown>>(
  tokenId: string,
  colunas: string,
  condicao: (linha: T | null) => boolean,
  timeoutMs = 10000,
): Promise<T | null> {
  const limite = Date.now() + timeoutMs;
  let ultima: T | null = null;
  for (;;) {
    const { data } = await admin.from("vtt_tokens").select(colunas).eq("id", tokenId).maybeSingle();
    ultima = (data as T | null) ?? null;
    if (condicao(ultima)) return ultima;
    if (Date.now() > limite) return ultima;
    await new Promise((r) => setTimeout(r, 150));
  }
}

/**
 * Espera a ANIMAÇÃO pousar antes de afirmar sobre a posição na tela.
 *
 * Irmã de `esperarNoBanco`, e necessária pelo mesmo motivo invertido:
 * a gravação e a animação terminam em instantes diferentes, e esperar
 * uma não espera a outra. Quando as esperas eram `waitForTimeout` fixos
 * os dois lados cabiam por sorte na mesma margem; trocar só a do banco
 * por condição deixou a leitura visual acontecer no MEIO do
 * deslizamento (sintoma real: banco na origem, tela ainda no destino).
 *
 * Espera CONDIÇÃO: a posição chegar perto do alvo. Devolve a última
 * lida de qualquer forma, pra que a falha mostre onde o token parou.
 */
async function esperarVisual(
  page: Page,
  sigla: string,
  alvo: { x: number; y: number },
  tolerancia: number,
  timeoutMs = 6000,
): Promise<{ x: number; y: number } | null> {
  const limite = Date.now() + timeoutMs;
  let ultima: { x: number; y: number } | null = null;
  for (;;) {
    ultima = await lerTransformToken(page, sigla);
    if (ultima && perto(ultima, alvo, tolerancia)) return ultima;
    if (Date.now() > limite) return ultima;
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function main() {
  await configurarFixture();
  registrar("0 (fixture: campanha + narrador + jogador com 1 personagem controlado)", true, `campanha=${campaignId}`);

  const { page: narradorPage, close: closeNarrador } = await contextoDe(narradorEmail!, narradorSenha!);
  const errosNarrador: string[] = [];
  narradorPage.on("console", (m) => { if (erroRelevante(m)) errosNarrador.push(m.text().slice(0, 400)); });
  // Tudo o que o navegador do narrador manda pelo Realtime — o critério 22
  // procura aqui um aviso de movimento de token oculto.
  const enviadosNarrador: string[] = [];
  narradorPage.on("websocket", (ws) => ws.on("framesent", (f) => {
    // O broadcast do Supabase vai em frame binário; evento e conteúdo seguem legíveis como texto.
    enviadosNarrador.push(typeof f.payload === "string" ? f.payload : Buffer.from(f.payload).toString("utf8"));
  }));

  await narradorPage.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
  await narradorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
  // O painel da sessão flutua sobre o mapa: sem recolher, um token à
  // direita fica debaixo dele e o `pointerdown` do arraste vai parar no
  // chat. Medido aqui: a origem do arraste do critério 4/5 caía em
  // `pn-composer-campo`.
  await recolherPainelDaSessao(narradorPage);
  {
    const { data } = await admin.from("vtt_scenes").select("id").eq("campaign_id", campaignId).maybeSingle();
    sceneId = data?.id ?? null;
  }
  // A cena semente nasce 20×20; este script mede células pelo ÍNDICE do
  // `<path>` na grade (`boxDaCelula`) e escolhe direção de arrasto por
  // `LARGURA_CENA`/`ALTURA_CENA`, dois números herdados da `CENA_DEMO`.
  // Em vez de perseguir o padrão da semente — que pode mudar de novo —
  // a fixture FIXA a dimensão que ela mesma assume. Assim os dois lados
  // da conta vêm do mesmo lugar.
  if (sceneId) {
    await admin.from("vtt_scenes").update({ largura: LARGURA_CENA, altura: ALTURA_CENA }).eq("id", sceneId);
    await narradorPage.reload({ waitUntil: "networkidle" });
    await narradorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
    await recolherPainelDaSessao(narradorPage);
  // O painel da sessão flutua sobre o mapa: sem recolher, um token à
  // direita fica debaixo dele e o `pointerdown` do arraste vai parar no
  // chat. Medido aqui: a origem do arraste do critério 4/5 caía em
  // `pn-composer-campo`.
  await recolherPainelDaSessao(narradorPage);
  }
  registrar("0b (cena semeada e dimensionada pra fixture)", !!sceneId, `sceneId=${sceneId}, ${LARGURA_CENA}x${ALTURA_CENA}`);

  const { page: jogadorPage, close: closeJogador } = await contextoDe(jogadorEmail!, jogadorSenha!);
  const errosJogador: string[] = [];
  jogadorPage.on("console", (m) => { if (erroRelevante(m)) errosJogador.push(m.text().slice(0, 400)); });

  // O token pj é CRIADO pela fixture, não procurado na cena.
  //
  // Antes isto pegava "o primeiro token pj que existisse" — e existia,
  // porque a cena semente vinha com elenco de exemplo. Ela passou a
  // nascer EM BRANCO (`garantirCenaSemente`: "sem elenco, objeto ou
  // terreno fictício", e o narrador povoa com as ferramentas reais), e
  // o script ficou dependendo de um dado que o produto não produz mais.
  // Criar o próprio token é o que torna esta suíte independente de
  // qualquer coisa que a semente resolva fazer amanhã.
  //
  // Vinculado ao personagem do jogador desde o insert: é isso que dá a
  // ele um token que pode arrastar de verdade pela UI, que é o que os
  // critérios de rejeição/undo/redo exigem.
  const tokenPjId = randomUUID();
  const { error: erroTokenPj } = await admin.from("vtt_tokens").insert({
    id: tokenPjId, campaign_id: campaignId, scene_id: sceneId, character_id: characterId,
    nome: "Alvo de Animação", sigla: "AA", lado: "pj", vertente: "nenhuma",
    // Centro do mapa e numa fileira que nenhum figurante ocupa — o
    // jogador arrasta este token de verdade, pelo mouse, e precisa dele
    // dentro do que a câmera mostra.
    q: -1 + 8, r: 2, tamanho: "medio", orientacao: 0,
  });
  const { data: tokenJogador } = await admin
    .from("vtt_tokens").select("id,sigla,q,r,revision").eq("id", tokenPjId).maybeSingle();
  if (erroTokenPj || !tokenJogador) {
    registrar("0c (token pj da fixture criado e vinculado)", false, erroTokenPj?.message ?? "insert não devolveu a linha");
    await closeNarrador(); await closeJogador(); await limpar(); process.exit(1);
  }
  // As duas páginas precisam ENXERGAR o token: a do narrador carregou
  // antes de ele existir.
  await narradorPage.reload({ waitUntil: "networkidle" });
  await narradorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
  // O painel da sessão flutua sobre o mapa: sem recolher, um token à
  // direita fica debaixo dele e o `pointerdown` do arraste vai parar no
  // chat. Medido aqui: a origem do arraste do critério 4/5 caía em
  // `pn-composer-campo`.
  await recolherPainelDaSessao(narradorPage);
  await jogadorPage.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
  await jogadorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
  // Mesma razão da sessão do narrador: o jogador também arrasta o
  // próprio token (critério 13a), e também o fazia por cima do painel.
  await recolherPainelDaSessao(jogadorPage);
  registrar("0c (token pj da fixture criado e vinculado)", true, `sigla=${tokenJogador.sigla}, pos=(${tokenJogador.q},${tokenJogador.r})`);

  const siglaJogador = tokenJogador.sigla;

  // Um token DISTINTO por critério — a fixture CRIA os seis, ordenados
  // de forma estável, e cada bloco abaixo consome um índice fixo. Evita
  // qualquer chance de dois critérios pegarem sem querer o MESMO token.
  //
  // Antes eles vinham da cena semente, que trazia elenco de exemplo.
  // Ela nasce em branco desde `garantirCenaSemente` — criar aqui é o
  // que desacopla esta suíte do que a semente resolva fazer.
  //
  // Ficam numa fileira afastada do token do jogador (linha r=6): os
  // critérios arrastam por cima do mapa e dois tokens vizinhos demais
  // fariam um gesto terminar em cima do outro.
  // Um por FILEIRA, e cada um com pelo menos 6 células livres dos dois
  // lados: os critérios arrastam até 6 células no eixo Q e um deles
  // mexe ±1 no eixo R. Empilhados na mesma fileira, um gesto terminaria
  // em cima do vizinho e a colisão de pegada recusaria o movimento —
  // que foi exatamente o que aconteceu na primeira tentativa.
  //
  // `qMin` depende da fileira (a grade é axial, cada linha "anda" meia
  // célula), então a coluna é calculada a partir dele, nunca fixa.
  const SIGLAS_NARRADOR = ["N1", "N2", "N3", "N4", "N5", "N6"];
  // Fileiras CENTRAIS, não as das bordas: os critérios arrastam com o
  // mouse sobre a tela, e um token perto da borda do mapa cai fora do
  // que a câmera mostra — o gesto acontece no vazio e o token não sai
  // do lugar. Coluna central pelo mesmo motivo.
  // Faixa CENTRAL do mapa. As fileiras extremas (0 e 11) ficam nas
  // bordas do palco, e uma célula fora da área visível não é alcançável
  // pelo mouse — o arrasto termina onde não devia e o token não sai do
  // lugar. Só o critério da janela de turno mexe no eixo R (±1), e as
  // fileiras vizinhas usam colunas diferentes, então adjacência aqui
  // não gera colisão.
  // A ORDEM importa: `tokE` (N5) é o único que se desloca no eixo R
  // (+1), e `tokF` (N6) é o que faz o arrasto mais longo (6 células).
  // Com eles em fileiras vizinhas, o destino de um caía no CAMINHO do
  // outro e o pathfinding parava na colisão — o token chegava a meio
  // percurso e o critério reprovava por um motivo que não é o dele.
  // N5 vai pra fileira 9 (desce pra 10, vazia) e N6 fica sozinho na 7.
  const FILEIRAS_NARRADOR = [3, 4, 5, 6, 9, 7];
  const COLUNA_NARRADOR = 2;
  const { error: erroNarradorOnly } = await admin.from("vtt_tokens").insert(
    SIGLAS_NARRADOR.map((sigla, i) => {
      const r = FILEIRAS_NARRADOR[i];
      const qMin = -Math.floor(r / 2);
      return {
        id: randomUUID(), campaign_id: campaignId, scene_id: sceneId, character_id: null,
        nome: `Figurante ${sigla}`, sigla, lado: "pn", vertente: "nenhuma",
        q: qMin + COLUNA_NARRADOR, r, tamanho: "medio", orientacao: 0,
      };
    }),
  );
  if (erroNarradorOnly) {
    registrar("0d (tokens narrador-only da fixture criados)", false, erroNarradorOnly.message);
    await closeNarrador(); await closeJogador(); await limpar(); process.exit(1);
  }
  await narradorPage.reload({ waitUntil: "networkidle" });
  await narradorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
  // O painel da sessão flutua sobre o mapa: sem recolher, um token à
  // direita fica debaixo dele e o `pointerdown` do arraste vai parar no
  // chat. Medido aqui: a origem do arraste do critério 4/5 caía em
  // `pn-composer-campo`.
  await recolherPainelDaSessao(narradorPage);

  const { data: todosNarrador } = await admin.from("vtt_tokens").select("id,sigla,q,r,revision").eq("campaign_id", campaignId).is("character_id", null).order("sigla", { ascending: true });
  if (!todosNarrador || todosNarrador.length < 6) {
    registrar("0d (tokens narrador-only da fixture criados)", false, `esperado >= 6, achou ${todosNarrador?.length ?? 0}`);
    await closeNarrador(); await closeJogador(); await limpar(); process.exit(1);
  }
  registrar("0d (tokens narrador-only da fixture criados)", true, `${todosNarrador.length} disponíveis: ${todosNarrador.map((t) => t.sigla).join(" ")}`);
  const [tokA, tokB, tokC, tokD, tokE, tokF] = todosNarrador;

  // --- 1/2/8. Movimento reto de vários hexes: não salta, passa por posição intermediária, termina exato no destino ---
  {
    await narradorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    const tokenNarrador = tokA;
    {
      const box = await boxDoToken(narradorPage, tokenNarrador.sigla);
      // Destino 4 células a leste, em linha reta — NÃO 5: a cena demo
      // tem "Carregador blindado" (CB, pegada "grande" multicelular)
      // ancorado em (20,8), cuja pegada projetada inclui (20,9). B1
      // (tokA) começa em (15,9); 5 células a leste caía EXATAMENTE
      // nessa célula ocupada, e o pathfinding recusa corretamente
      // (regra de destino ocupado) — o passo confirmado nunca passava
      // de 2 células, sobrando como um "congelamento" que na verdade
      // era o produto se comportando certo com um alvo de teste ruim.
      // Achado com instrumentação direta em `moverDestino`/`mover()`
      // (ver `__DIAG_MOVER_PONTEIRO__`, já removida) — confirmado que
      // em cada pointermove sucessivo `caudaValida` virava `false`
      // assim que o hex-alvo alcançava a célula ocupada, mesmo com a
      // camada 2 do pathfinding (ignora bloqueio de TERRENO — nunca
      // ocupação) ativa. 4 células a leste fica em (19,9), livre.
      const destinoHex = { q: tokenNarrador.q + 4 * direcaoQSegura(tokenNarrador, 4), r: tokenNarrador.r };
      const pDestinoMundo = hexParaPixel(destinoHex, TAM);
      const pOrigemMundo = hexParaPixel({ q: tokenNarrador.q, r: tokenNarrador.r }, TAM);
      const boxDestino = await boxDaCelula(narradorPage, destinoHex);
      if (box && boxDestino) {
        await narradorPage.mouse.move(box.x, box.y);
        await narradorPage.mouse.down();
        // APERTOU, JÁ SUBIU: sem mover nada, o token já está na mão,
        // erguido, no lugar de onde saiu.
        await narradorPage.waitForTimeout(200);
        const maoParada = await lerMao(narradorPage);
        const erguida = await narradorPage.locator('[data-testid="vtt-token-na-mao"].is-erguida').count();
        registrar(
          "1a (apertar sem mover: o token já sobe, no lugar)",
          !!maoParada && perto(maoParada, pOrigemMundo, 0.5) && erguida === 1,
          `mão=${JSON.stringify(maoParada)}, origem=${JSON.stringify(pOrigemMundo)}, erguida=${erguida}`,
        );
        await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 10 });
        await narradorPage.waitForTimeout(120);

        // TOKEN NA MÃO: a cópia segue o ponteiro guardando o ponto onde
        // foi pega (o centro da caixa do token não é a âncora: o nome e
        // as barras ficam embaixo), então fica a menos de meio hex do
        // destino; o original fica apagado na origem.
        const mao = await lerMao(narradorPage);
        const original = await lerTransformToken(narradorPage, tokenNarrador.sigla);
        const opacidadeOriginal = await narradorPage.evaluate((sig) => {
          const el = Array.from(document.querySelectorAll(".rv-camada-tokens .rv-token text.rv-token-sigla")).find((e) => e.textContent === sig);
          return el?.closest(".rv-token")?.getAttribute("opacity") ?? null;
        }, tokenNarrador.sigla);
        const destinoAceso = await narradorPage.locator('[data-testid="vtt-destino-arrasto"] path').count();
        registrar(
          "1 (na mão: a cópia do token segue o ponteiro, o original fica apagado na origem, o destino acende)",
          !!mao && perto(mao, pDestinoMundo, TAM * 0.6) && !!original && perto(original, pOrigemMundo, 0.5) && opacidadeOriginal === "0.35" && destinoAceso > 0,
          `mão=${JSON.stringify(mao)}, original=${JSON.stringify(original)} opacidade=${opacidadeOriginal}, destino aceso=${destinoAceso}`,
        );
        await narradorPage.mouse.up();

        // ENCAIXE CURTO: quem arrastou já viu o caminho — o token só
        // assenta dali (140 ms), nunca refaz a rota desde a origem.
        await narradorPage.waitForTimeout(260);
        const fim = await lerTransformToken(narradorPage, tokenNarrador.sigla);
        const terminouExato = fim && perto(fim, pDestinoMundo, 0.5);
        const maoDepois = await lerMao(narradorPage);
        registrar(
          "2 (soltou: o token assenta no destino em menos de 260 ms e a cópia some)",
          !!terminouExato && maoDepois === null,
          `aos 260 ms=${JSON.stringify(fim)}, destino=${JSON.stringify(pDestinoMundo)}, mão=${JSON.stringify(maoDepois)}`,
        );
        registrar("8 (movimento termina EXATAMENTE no centro do hex de destino)", !!terminouExato, `fim=${JSON.stringify(fim)}, destinoEsperado=${JSON.stringify(pDestinoMundo)}`);

        const linhaFinal = await esperarNoBanco<{ q: number; r: number; revision: number }>(
          tokenNarrador.id, "q,r,revision", (l) => l?.revision === tokenNarrador.revision + 1);
        registrar("19 (uma única escrita no banco por movimento — revisão sobe exatamente 1)", linhaFinal?.revision === tokenNarrador.revision + 1, `revisão antes=${tokenNarrador.revision}, depois=${linhaFinal?.revision}`);

        // --- 9. Eco Realtime da própria ação não reinicia a animação ---
        await narradorPage.waitForTimeout(400);
        const estavel1 = await lerTransformToken(narradorPage, tokenNarrador.sigla);
        await narradorPage.waitForTimeout(400);
        const estavel2 = await lerTransformToken(narradorPage, tokenNarrador.sigla);
        registrar("9 (eco Realtime da própria ação não reinicia/faz piscar a animação)", !!estavel1 && !!estavel2 && perto(estavel1, estavel2, 0.5) && perto(estavel1, pDestinoMundo, 0.5), `${JSON.stringify(estavel1)} → ${JSON.stringify(estavel2)}`);
      } else {
        registrar("1/2/8 (movimento reto não salta e termina no destino)", false, "token narrador sem bounding box");
      }
    }
  }

  // --- 3. Arrasto em L: a rota segue o caminho da mão, não a reta direta ---
  {
    const tokenNarrador2 = tokB;
    {
      const box = await boxDoToken(narradorPage, tokenNarrador2.sigla);
      const origem = { q: tokenNarrador2.q, r: tokenNarrador2.r };
      const cotovelo = { q: origem.q + 4 * direcaoQSegura(origem, 4), r: origem.r };
      const destino = { q: cotovelo.q, r: cotovelo.r + 4 * direcaoRSegura(cotovelo, 4) };
      const pOrigemMundo = hexParaPixel(origem, TAM);
      const pCotoveloMundo = hexParaPixel(cotovelo, TAM);
      const pDestinoMundo = hexParaPixel(destino, TAM);
      const boxCotovelo = await boxDaCelula(narradorPage, cotovelo);
      const boxDestino3 = await boxDaCelula(narradorPage, destino);
      if (box && boxCotovelo && boxDestino3) {
        await jogadorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
        await narradorPage.mouse.move(box.x, box.y);
        await narradorPage.mouse.down();
        // Perna 1: reto até o cotovelo — e PARA ali, ainda na mão.
        await narradorPage.mouse.move(boxCotovelo.x, boxCotovelo.y, { steps: 8 });
        // AO VIVO: quem assiste vê o token chegar ao cotovelo antes de a
        // mão soltar — não fica parado na origem esperando o fim.
        await jogadorPage.waitForTimeout(900);
        const meio = await lerTransformToken(jogadorPage, tokenNarrador2.sigla);
        const rotuloAlheio = await jogadorPage.locator('[data-testid="vtt-rotulo-arrasto-alheio"]').textContent().catch(() => null);
        // Perna 2: dobra e desce até o destino.
        await narradorPage.mouse.move(boxDestino3.x, boxDestino3.y, { steps: 8 });
        await narradorPage.mouse.up();
        await narradorPage.waitForTimeout(700);

        const distDoCotovelo = meio ? distancia(meio, pCotoveloMundo) : Infinity;
        // Reta direta origem→destino passaria bem mais longe do cotovelo real.
        const distRetaDiretaDoCotovelo = distanciaPontoReta(pCotoveloMundo, pOrigemMundo, pDestinoMundo);
        registrar(
          "3 (arrasto em L, ao vivo: quem assiste vê o token no cotovelo enquanto a mão está lá, com a distância)",
          !!meio && distDoCotovelo < TAM * 0.5 && rotuloAlheio === "4 m",
          `jogador viu=${JSON.stringify(meio)}, dist do cotovelo=${distDoCotovelo.toFixed(1)}px (esperado < ${(TAM * 0.5).toFixed(0)}px; a reta direta passaria a ${distRetaDiretaDoCotovelo.toFixed(1)}px), etiqueta="${rotuloAlheio}"`,
        );

        const linhaFinal = await esperarNoBanco<{ q: number; r: number }>(
          tokenNarrador2.id, "q,r", (l) => l?.q === destino.q && l?.r === destino.r);
        registrar("3b (arrasto em L chega no destino certo, não no atalho reto)", linhaFinal?.q === destino.q && linhaFinal?.r === destino.r, `chegou em (${linhaFinal?.q},${linhaFinal?.r}), esperado (${destino.q},${destino.r})`);
      } else {
        registrar("3 (rota com curva)", false, "token sem bounding box");
      }
    }
  }

  // --- 4/5. Arrasto com poucos `steps` (evento de ponteiro "rápido") ainda é aceito pelo servidor ---
  {
    const tokenNarrador3 = tokC;
    {
      const box = await boxDoToken(narradorPage, tokenNarrador3.sigla);
      const destino = { q: tokenNarrador3.q + 6 * direcaoQSegura(tokenNarrador3, 6), r: tokenNarrador3.r };
      const boxDestino4 = await boxDaCelula(narradorPage, destino);
      if (box && boxDestino4) {
        await narradorPage.mouse.move(box.x, box.y);
        await narradorPage.mouse.down();
        // `steps: 1` = um ÚNICO evento de pointermove pulando direto pro
        // destino — o rastro bruto NUNCA passa pelas células
        // intermediárias. Se `expandirRota` não existisse (ou não
        // fosse usada pro envio ao servidor), a migration 0069
        // rejeitaria por falta de adjacência.
        await narradorPage.mouse.move(boxDestino4.x, boxDestino4.y, { steps: 1 });
        await narradorPage.mouse.up();
        await narradorPage.waitForTimeout(1200);
        const linhaFinal = await esperarNoBanco<{ q: number; r: number }>(
          tokenNarrador3.id, "q,r", (l) => l?.q === destino.q && l?.r === destino.r);
        const erroVisivel = await narradorPage.locator(".rv-erro-acao").textContent().catch(() => null);
        registrar(
          "4/5 (ponteiro rápido/poucos steps: rota expandida ainda é aceita pelo servidor)",
          linhaFinal?.q === destino.q && linhaFinal?.r === destino.r,
          `chegou em (${linhaFinal?.q},${linhaFinal?.r}), esperado (${destino.q},${destino.r}), erro="${erroVisivel}"`,
        );
      } else {
        registrar("4/5 (ponteiro rápido ainda é aceito)", false, "token sem bounding box");
      }
    }
  }

  // --- 10. Outro cliente (jogador, que não iniciou o movimento) reproduz a MESMA animação via broadcast ---
  {
    await jogadorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    const box = await boxDoToken(narradorPage, tokD.sigla);
    const destino = { q: tokD.q + 5 * direcaoQSegura(tokD, 5), r: tokD.r };
    const pOrigemMundo = hexParaPixel({ q: tokD.q, r: tokD.r }, TAM);
    const pDestinoMundo = hexParaPixel(destino, TAM);
    const boxDestino = await boxDaCelula(narradorPage, destino);
    if (box && boxDestino) {
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      // Devagar: um aviso por hex, e quem assiste desliza atrás deles.
      await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 40 });
      await jogadorPage.waitForTimeout(900);
      const naMaoJogador = await lerTransformToken(jogadorPage, tokD.sigla);
      await narradorPage.mouse.up();
      await narradorPage.waitForTimeout(700);
      const fimJogador = await lerTransformToken(jogadorPage, tokD.sigla);

      registrar(
        "10 (outro cliente vê o arrasto AO VIVO: o token já está no destino antes de a mão soltar)",
        !!naMaoJogador && perto(naMaoJogador, pDestinoMundo, TAM * 0.5),
        `jogador com a mão ainda no ar=${JSON.stringify(naMaoJogador)}, destino=${JSON.stringify(pDestinoMundo)}, origem=${JSON.stringify(pOrigemMundo)}`,
      );
      registrar("10b (outro cliente termina no destino certo)", !!fimJogador && perto(fimJogador, pDestinoMundo, 0.5), `fim (jogador)=${JSON.stringify(fimJogador)}, destinoEsperado=${JSON.stringify(pDestinoMundo)}, origem=${JSON.stringify(pOrigemMundo)}, tokD=${JSON.stringify({ q: tokD.q, r: tokD.r })}, destinoHex=${JSON.stringify(destino)}`);
    } else {
      registrar("10 (broadcast pra outro cliente)", false, "token/célula sem bounding box");
    }
  }

  // --- 11. Sem broadcast (mudança direta no banco via service role), o eco do banco ainda reconcilia o destino ---
  {
    const destino = { q: tokE.q + 3 * direcaoQSegura(tokE, 3), r: tokE.r + 1 * direcaoRSegura(tokE, 1) };
    await admin.from("vtt_tokens").update({ q: destino.q, r: destino.r, revision: tokE.revision + 1 }).eq("id", tokE.id);

    // Ninguém animou isto localmente (foi uma escrita direta) — nenhum
    // dos dois clientes tem `movimentosConhecidosRef` pra esta
    // mudança. Espera o eco do `postgres_changes` chegar e reconciliar
    // (via fallback reto curto, já que o deslocamento é pequeno).
    // Orçamento: este é o caminho LENTO de propósito — não há broadcast
    // do app, então depende do eco do `postgres_changes` chegar, o
    // cliente reler os tokens e só então animar. Medido: ~1,75 s até o
    // token começar a se mover, mais a animação. Os 3 s de antes (20 ×
    // 150 ms) cobriam isso por pouco e reprovavam sob qualquer carga.
    // O caminho NORMAL continua instantâneo — é o que os critérios 10 e
    // 10b provam, pelo broadcast do próprio app.
    const pDestinoMundo = hexParaPixel(destino, TAM);
    const ultimaLeitura = await esperarVisual(narradorPage, tokE.sigla, pDestinoMundo, 0.5, 10000);
    const reconciliado = !!ultimaLeitura && perto(ultimaLeitura, pDestinoMundo, 0.5);
    registrar("11 (sem broadcast conhecido, o eco do banco ainda reconcilia o destino)", reconciliado, `posição final=${JSON.stringify(ultimaLeitura)}, destinoEsperado=${JSON.stringify(pDestinoMundo)}`);
  }

  // --- 13/14. Undo percorre a rota inversa, redo percorre a rota original (token do JOGADOR, com controle) ---
  {
    await jogadorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    const { data: antes } = await admin.from("vtt_tokens").select("q,r,revision").eq("id", tokenJogador.id).maybeSingle();
    const origem = { q: antes!.q, r: antes!.r };
    const destino = { q: origem.q + 4 * direcaoQSegura(origem, 4), r: origem.r };
    const pOrigemMundo = hexParaPixel(origem, TAM);
    const pDestinoMundo = hexParaPixel(destino, TAM);
    // RESTAURA A VISTA do jogador antes de medir as caixas.
    //
    // A esta altura o mapa dele está deslocado — medido:
    // `translate(369.8 241)` com escala 1 —, e o token em (7,2), que a
    // fixture posiciona no centro da cena de propósito, cai em x≈1489
    // numa viewport de 1280. Fora da tela. O `mouse.move` é limitado à
    // janela, então o arrasto acontecia no vazio e o token não saía do
    // lugar; a falha aparecia como "o jogador não move o próprio
    // token", que sugere autorização e não enquadramento.
    //
    // Recarregar é o reset: zoom e pan vivem em estado de React e não
    // são persistidos. O painel volta aberto, então recolhe de novo.
    await jogadorPage.reload({ waitUntil: "networkidle" });
    await jogadorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
    await recolherPainelDaSessao(jogadorPage);
    // AFASTA ATÉ O TOKEN CABER NA TELA.
    //
    // O enquadramento inicial do jogador não mostra a coluna 7, onde a
    // fixture põe o token dele — medido: caixa em x≈1489 numa viewport
    // de 1280, com o mapa em `translate(369.8 241)` e escala 1. Fora da
    // tela, e o `mouse.move` é limitado à janela: o arrasto acontecia no
    // vazio e o token não saía do lugar. A falha aparecia como "o
    // jogador não move o próprio token", que sugere autorização.
    //
    // Recolher o painel não resolve (medido: a caixa não muda) e
    // recarregar também não — não é estado herdado, é enquadramento.
    // Afastar traz o mapa inteiro para dentro; a condição de parada é o
    // token estar alcançável, não um número fixo de cliques.
    for (let i = 0; i < 5; i++) {
      const b = await boxDoToken(jogadorPage, siglaJogador);
      const vp = jogadorPage.viewportSize()!;
      if (b && b.x > 0 && b.x < vp.width && b.y > 0 && b.y < vp.height) break;
      await jogadorPage.locator('.rv-zoom button[aria-label="Afastar"]').click();
      await jogadorPage.waitForTimeout(120);
    }
    const box = await boxDoToken(jogadorPage, siglaJogador);
    const boxDestino = await boxDaCelula(jogadorPage, destino);
    if (box && boxDestino) {
      await jogadorPage.mouse.move(box.x, box.y);
      await jogadorPage.mouse.down();
      await jogadorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 8 });
      await jogadorPage.mouse.up();
      await jogadorPage.waitForTimeout(700);
      const apMove = await esperarNoBanco<{ q: number; r: number }>(
        tokenJogador.id, "q,r", (l) => l?.q === destino.q && l?.r === destino.r);
      registrar("13a (jogador move o próprio token normalmente, antes do undo)", apMove?.q === destino.q && apMove?.r === destino.r, `pos=(${apMove?.q},${apMove?.r})`);

      // A ANIMAÇÃO do movimento precisa pousar antes do Ctrl+Z. Desfazer
      // no meio do deslizamento põe dois movimentos do mesmo token em
      // voo, e o desempate entre eles é justamente o que os critérios
      // 13/14 querem observar depois — não antes.
      await esperarVisual(jogadorPage, siglaJogador, pDestinoMundo, 0.5);

      // Undo — precisa focar fora de qualquer campo editável antes do Ctrl+Z (mesmo padrão de `check-vtt-integracao.ts`).
      await jogadorPage.locator(".rv-mesa").click({ position: { x: 5, y: 5 } });
      await jogadorPage.keyboard.press("Control+z");
      await jogadorPage.waitForTimeout(150); // duração esperada do undo: 4 hexes × 110ms = 440ms — margem generosa dos dois lados
      const meioUndo = await lerTransformToken(jogadorPage, siglaJogador);
      await jogadorPage.waitForTimeout(500);
      const apUndo = await esperarNoBanco<{ q: number; r: number }>(
        tokenJogador.id, "q,r", (l) => l?.q === origem.q && l?.r === origem.r);
      const fimUndo = await esperarVisual(jogadorPage, siglaJogador, pOrigemMundo, 0.5);
      registrar(
        "13 (undo: passa por posição intermediária — percorre a rota inversa, não salta)",
        !!meioUndo && !perto(meioUndo, pDestinoMundo, 3) && !perto(meioUndo, pOrigemMundo, 3),
        `meio=${JSON.stringify(meioUndo)}`,
      );
      registrar("13b (undo: banco e visual voltam pra origem exata)", apUndo?.q === origem.q && apUndo?.r === origem.r && !!fimUndo && perto(fimUndo, pOrigemMundo, 0.5), `banco=(${apUndo?.q},${apUndo?.r}), visual=${JSON.stringify(fimUndo)}`);

      // Redo
      await jogadorPage.keyboard.press("Control+Shift+z");
      await jogadorPage.waitForTimeout(150); // duração esperada do redo: 4 hexes × 110ms = 440ms — margem generosa dos dois lados
      const meioRedo = await lerTransformToken(jogadorPage, siglaJogador);
      await jogadorPage.waitForTimeout(500);
      const apRedo = await esperarNoBanco<{ q: number; r: number }>(
        tokenJogador.id, "q,r", (l) => l?.q === destino.q && l?.r === destino.r);
      const fimRedo = await esperarVisual(jogadorPage, siglaJogador, pDestinoMundo, 0.5);
      registrar(
        "14 (redo: passa por posição intermediária — percorre a rota original, não salta)",
        !!meioRedo && !perto(meioRedo, pOrigemMundo, 3) && !perto(meioRedo, pDestinoMundo, 3),
        `meio=${JSON.stringify(meioRedo)}`,
      );
      registrar("14b (redo: banco e visual voltam pro destino exato)", apRedo?.q === destino.q && apRedo?.r === destino.r && !!fimRedo && perto(fimRedo, pDestinoMundo, 0.5), `banco=(${apRedo?.q},${apRedo?.r}), visual=${JSON.stringify(fimRedo)}`);
    } else {
      registrar("13/14 (undo/redo)", false, "token/célula sem bounding box");
    }
  }

  // --- 15/16. O token que acabou de assentar pode ser pego no ar; o pan continua funcionando logo depois ---
  {
    await narradorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    await garantirTokenAlcancavel(narradorPage, tokF.sigla);
    const box = await boxDoToken(narradorPage, tokF.sigla);
    const dir = direcaoQSegura(tokF, 6);
    const destino = { q: tokF.q + 6 * dir, r: tokF.r };
    const destino2 = { q: destino.q - 2 * dir, r: tokF.r };
    const pDestino2Mundo = hexParaPixel(destino2, TAM);
    const boxDestino = await boxDaCelula(narradorPage, destino);
    const boxDestino2 = await boxDaCelula(narradorPage, destino2);
    if (box && boxDestino && boxDestino2) {
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 10 });
      await narradorPage.mouse.up();
      // Na hora, ainda assentando: pega de novo e leva duas casas de volta.
      await narradorPage.mouse.down();
      await narradorPage.mouse.move(boxDestino2.x, boxDestino2.y, { steps: 6 });
      const pegou = (await lerMao(narradorPage)) !== null;
      await narradorPage.mouse.up();
      registrar("16 (pegar no ar: o token que ainda assentava volta pra mão)", pegou, `cópia na mão durante o segundo gesto=${pegou}`);

      // Pan por botão direito logo depois de soltar.
      const gAntes = await narradorPage.locator("svg.rv-mapa > g").getAttribute("transform");
      const centro = { x: 640, y: 475 };
      await narradorPage.mouse.move(centro.x, centro.y);
      await narradorPage.mouse.down({ button: "right" });
      await narradorPage.mouse.move(centro.x + 40, centro.y + 25, { steps: 5 });
      await narradorPage.mouse.up({ button: "right" });
      await narradorPage.waitForTimeout(50);
      const gDepois = await narradorPage.locator("svg.rv-mapa > g").getAttribute("transform");
      registrar("15 (pan continua funcionando logo depois de soltar um token)", gAntes !== gDepois, `antes="${gAntes}" depois="${gDepois}"`);

      const linhaFinal = await esperarNoBanco<{ q: number; r: number; revision: number }>(
        tokF.id, "q,r,revision", (l) => l?.q === destino2.q && l?.r === destino2.r);
      const fimVisual = await esperarVisual(narradorPage, tokF.sigla, pDestino2Mundo, 0.5);
      registrar(
        "16b (os dois gestos valem: o token fica no destino do segundo, duas escritas no banco)",
        linhaFinal?.q === destino2.q && linhaFinal?.r === destino2.r && linhaFinal?.revision === tokF.revision + 2 && !!fimVisual && perto(fimVisual, pDestino2Mundo, 0.5),
        `banco=(${linhaFinal?.q},${linhaFinal?.r}) rev ${tokF.revision}→${linhaFinal?.revision}, esperado=(${destino2.q},${destino2.r}), visual=${JSON.stringify(fimVisual)}`,
      );
    } else {
      registrar("15/16 (pegar no ar + pan)", false, "token/célula sem bounding box");
    }
  }

  // --- 17. Outro token continua interativo enquanto o primeiro anima ---
  {
    const { data: tokAAtual } = await admin.from("vtt_tokens").select("id,sigla,q,r,revision").eq("id", tokA.id).maybeSingle();
    await garantirTokenAlcancavel(narradorPage, tokAAtual!.sigla);
    const box = await boxDoToken(narradorPage, tokAAtual!.sigla);
    // 1 célula a OESTE, não a leste: a essa altura (após 1/2/8/9), tokA
    // está em (19,9) — a leste fica (20,9), ocupada pela pegada
    // triangular do "Carregador blindado" ((20,8) ancorado, mais
    // (21,8) e (20,9) — ver `PEGADA_GRANDE`). A oeste é sempre livre:
    // é literalmente a célula de onde tokA acabou de vir.
    const destino = { q: tokAAtual!.q - 1, r: tokAAtual!.r };
    const boxDestino = await boxDaCelula(narradorPage, destino);
    if (box && boxDestino) {
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 6 });
      await narradorPage.mouse.up();
      await narradorPage.waitForTimeout(500);
      const apos = await esperarNoBanco<{ q: number; r: number; revision: number }>(
        tokAAtual!.id, "q,r,revision", (l) => (l?.revision ?? 0) > tokAAtual!.revision);
      registrar("17 (outro token continua interativo)", apos?.q === destino.q && apos?.r === destino.r && apos?.revision === tokAAtual!.revision + 1, `pos=(${apos?.q},${apos?.r}), revisão ${tokAAtual!.revision}→${apos?.revision}`);
    } else {
      registrar("17 (outro token continua interativo)", false, "token/célula sem bounding box");
    }
  }

  // --- 12. Rejeição do servidor (permissão revogada em pleno arrasto) devolve o token suavemente à origem ---
  {
    await jogadorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    const { data: antes } = await admin.from("vtt_tokens").select("q,r,revision").eq("id", tokenJogador.id).maybeSingle();
    const origem = { q: antes!.q, r: antes!.r };
    const destino = { q: origem.q + 4 * direcaoQSegura(origem, 4), r: origem.r };
    const pOrigemMundo = hexParaPixel(origem, TAM);
    // RESTAURA A VISTA do jogador antes de medir as caixas.
    //
    // A esta altura o mapa dele está deslocado — medido:
    // `translate(369.8 241)` com escala 1 —, e o token em (7,2), que a
    // fixture posiciona no centro da cena de propósito, cai em x≈1489
    // numa viewport de 1280. Fora da tela. O `mouse.move` é limitado à
    // janela, então o arrasto acontecia no vazio e o token não saía do
    // lugar; a falha aparecia como "o jogador não move o próprio
    // token", que sugere autorização e não enquadramento.
    //
    // Recarregar é o reset: zoom e pan vivem em estado de React e não
    // são persistidos. O painel volta aberto, então recolhe de novo.
    await jogadorPage.reload({ waitUntil: "networkidle" });
    await jogadorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
    await recolherPainelDaSessao(jogadorPage);
    // AFASTA ATÉ O TOKEN CABER NA TELA.
    //
    // O enquadramento inicial do jogador não mostra a coluna 7, onde a
    // fixture põe o token dele — medido: caixa em x≈1489 numa viewport
    // de 1280, com o mapa em `translate(369.8 241)` e escala 1. Fora da
    // tela, e o `mouse.move` é limitado à janela: o arrasto acontecia no
    // vazio e o token não saía do lugar. A falha aparecia como "o
    // jogador não move o próprio token", que sugere autorização.
    //
    // Recolher o painel não resolve (medido: a caixa não muda) e
    // recarregar também não — não é estado herdado, é enquadramento.
    // Afastar traz o mapa inteiro para dentro; a condição de parada é o
    // token estar alcançável, não um número fixo de cliques.
    for (let i = 0; i < 5; i++) {
      const b = await boxDoToken(jogadorPage, siglaJogador);
      const vp = jogadorPage.viewportSize()!;
      if (b && b.x > 0 && b.x < vp.width && b.y > 0 && b.y < vp.height) break;
      await jogadorPage.locator('.rv-zoom button[aria-label="Afastar"]').click();
      await jogadorPage.waitForTimeout(120);
    }
    const box = await boxDoToken(jogadorPage, siglaJogador);
    const boxDestino = await boxDaCelula(jogadorPage, destino);
    if (box && boxDestino) {
      await jogadorPage.mouse.move(box.x, box.y);
      await jogadorPage.mouse.down();
      await jogadorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 8 });
      // Revoga o controle do personagem ANTES de soltar — a rota já foi
      // validada no cliente (permissão otimista), mas o servidor vai
      // recusar de verdade quando `moverTokenAction` rodar.
      await admin.from("character_controllers").delete().eq("character_id", characterId!);
      await jogadorPage.mouse.up();

      await jogadorPage.waitForTimeout(150);
      const erroVisivel = await jogadorPage.locator(".rv-erro-acao").textContent().catch(() => null);
      // Duração de retração é curta (DURACAO_RECONCILIACAO=200ms) — espera passar dela.
      await jogadorPage.waitForTimeout(500);
      const { data: apos } = await admin.from("vtt_tokens").select("q,r,revision").eq("id", tokenJogador.id).maybeSingle();
      const fimVisual = await lerTransformToken(jogadorPage, siglaJogador);
      registrar("12 (servidor recusa: nada persiste no banco)", apos?.q === origem.q && apos?.r === origem.r && apos?.revision === antes!.revision, `banco=(${apos?.q},${apos?.r}), revisão ${antes!.revision}→${apos?.revision}`);
      registrar("12b (servidor recusa: erro visível)", !!erroVisivel, `erro="${erroVisivel}"`);
      registrar("12c (servidor recusa: token volta suavemente pra origem visual)", !!fimVisual && perto(fimVisual, pOrigemMundo, 0.5), `visual final=${JSON.stringify(fimVisual)}`);

      // Restaura o controle — necessário pro teste 20 (dois tokens
      // simultâneos) logo abaixo, que volta a arrastar o token do
      // jogador. Espera o cliente do jogador de fato PROCESSAR essa
      // restauração via Realtime (`character_controllers`) antes de
      // prosseguir — sem isso, o próximo arrasto corre risco real de
      // rodar contra `controlledCharacterIds` ainda desatualizado
      // (revogado), sendo recusado pelo servidor por um motivo que não
      // tem nada a ver com o que o teste seguinte investiga.
      await admin.from("character_controllers").insert({ character_id: characterId!, campaign_id: campaignId!, user_id: jogadorId! });
      // Nudge explícito (mesmo padrão de "focus dispara `carregarControle`"
      // já usado pelo próprio app) — não troca o tempo fixo abaixo por
      // uma condição 100% observável (não há seletor de DOM pra "controle
      // já sincronizado"), mas reduz a dependência de só esperar o
      // Realtime se resolver sozinho dentro da janela de espera.
      await jogadorPage.evaluate(() => { window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); });
      await jogadorPage.waitForTimeout(1500);
    } else {
      registrar("12 (rejeição do servidor)", false, "token/célula sem bounding box");
    }
  }

  // --- 20. Dois tokens diferentes animando ao mesmo tempo — concluir
  // um não remove nem altera o outro. Arrasto de mouse é inerentemente
  // serial NUMA página (um único `arrasto` de estado, um único
  // ponteiro do SO) — a única forma real de duas animações
  // concorrentes de tokens DIFERENTES é DUAS SESSÕES movendo cada uma
  // o seu, o que também é o cenário real de mesa (narrador e jogador
  // mexendo em tokens diferentes ao mesmo tempo). As duas gestos
  // disparam em paralelo (`Promise.all`, sem aguardar um terminar
  // antes do outro começar) — cada `onAnimacaoConcluida` só apaga sua
  // PRÓPRIA entrada do `Map` (chaveado por tokenId), então este teste
  // prova essa isolação com concorrência real, não só por leitura de
  // código. ---
  {
    const { data: tokAAtual } = await admin.from("vtt_tokens").select("id,sigla,q,r,revision").eq("id", tokA.id).maybeSingle();
    const { data: tokJogAtual } = await admin.from("vtt_tokens").select("id,q,r,revision").eq("id", tokenJogador.id).maybeSingle();
    await narradorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    await jogadorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();

    // tokA a essa altura (após 1/2/8/9 e 17) está bem a oeste da pegada
    // ocupada do "Carregador blindado" ((20,8)/(21,8)/(20,9)) — 2
    // células a OESTE (de volta pro caminho já percorrido) evita
    // repetir a mesma colisão de fixture, sem depender de
    // `direcaoQSegura`, que prefere leste e voltaria a mirar nela.
    const destinoA = { q: tokAAtual!.q - 2, r: tokAAtual!.r };
    const destinoJog = { q: tokJogAtual!.q + 2 * direcaoQSegura(tokJogAtual!, 2), r: tokJogAtual!.r };
    const pDestinoA = hexParaPixel(destinoA, TAM);
    const pDestinoJog = hexParaPixel(destinoJog, TAM);

    const boxA = await boxDoToken(narradorPage, tokAAtual!.sigla);
    const boxDestinoA = await boxDaCelula(narradorPage, destinoA);
    const boxJog = await boxDoToken(jogadorPage, siglaJogador);
    const boxDestinoJog = await boxDaCelula(jogadorPage, destinoJog);

    if (boxA && boxDestinoA && boxJog && boxDestinoJog) {
      async function arrastar(page: Page, de: { x: number; y: number }, para: { x: number; y: number }) {
        await page.mouse.move(de.x, de.y);
        await page.mouse.down();
        await page.mouse.move(para.x, para.y, { steps: 8 });
        await page.mouse.up();
      }
      // Ambos disparados SEM esperar um terminar — sobreposição real.
      await Promise.all([
        arrastar(narradorPage, boxA, boxDestinoA),
        arrastar(jogadorPage, boxJog, boxDestinoJog),
      ]);

      let bancoJog = await esperarNoBanco<{ q: number; r: number; revision: number }>(
        tokJogAtual!.id, "q,r,revision", (l) => l?.q === destinoJog.q && l?.r === destinoJog.r);
      // Defesa contra a MESMA corrida documentada acima (sincronização
      // de `controlledCharacterIds` via Realtime, não instantânea): se
      // ainda não moveu, não é o que este teste investiga — tenta o
      // arrasto do jogador MAIS UMA VEZ antes de reprovar por um motivo
      // alheio à isolação entre tokens que é o objeto real do teste.
      if (bancoJog?.q !== destinoJog.q || bancoJog?.r !== destinoJog.r) {
        await arrastar(jogadorPage, boxJog, boxDestinoJog);
        bancoJog = await esperarNoBanco<{ q: number; r: number; revision: number }>(
          tokJogAtual!.id, "q,r,revision", (l) => l?.q === destinoJog.q && l?.r === destinoJog.r);
      }
      const bancoA = await esperarNoBanco<{ q: number; r: number; revision: number }>(
        tokAAtual!.id, "q,r,revision", (l) => l?.q === destinoA.q && l?.r === destinoA.r);
      // Visual lido NA PÁGINA DO NARRADOR pros dois — o seu próprio
      // token (A, otimista) E o do jogador, que ele só vê via
      // broadcast (`receberMovimentoRemoto`/`onAnimacaoConcluida`) —
      // exatamente o caminho que o bug de "salto pra origem" afetava.
      const visualA = await esperarVisual(narradorPage, tokAAtual!.sigla, pDestinoA, 0.5);
      const visualJog = await esperarVisual(narradorPage, siglaJogador, pDestinoJog, 0.5);

      registrar(
        "20a (token A termina no próprio destino — banco e visual)",
        bancoA?.q === destinoA.q && bancoA?.r === destinoA.r && !!visualA && perto(visualA, pDestinoA, 0.5),
        `banco=(${bancoA?.q},${bancoA?.r}), destinoEsperado=(${destinoA.q},${destinoA.r}), visual=${JSON.stringify(visualA)}, destinoVisual=${JSON.stringify(pDestinoA)}`,
      );
      registrar(
        "20b (token do jogador termina no próprio destino — banco e visual, visto via broadcast pelo narrador)",
        bancoJog?.q === destinoJog.q && bancoJog?.r === destinoJog.r && !!visualJog && perto(visualJog, pDestinoJog, 0.5),
        `banco=(${bancoJog?.q},${bancoJog?.r}), destinoEsperado=(${destinoJog.q},${destinoJog.r}), visual=${JSON.stringify(visualJog)}, destinoVisual=${JSON.stringify(pDestinoJog)}`,
      );
    } else {
      registrar("20 (dois tokens simultâneos)", false, "token/célula sem bounding box");
    }
  }

  // --- 18. `prefers-reduced-motion`: pula direto pro destino, sem percorrer a rota ---
  {
    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: sessao } = await anon.auth.signInWithPassword({ email: narradorEmail!, password: narradorSenha! });
    const browserReduzido = await chromium.launch({ headless: true });
    const contextoReduzido = await browserReduzido.newContext({ viewport: { width: 1280, height: 950 }, reducedMotion: "reduce" });
    await contextoReduzido.addCookies([{
      name: "ruptura_auth",
      value: JSON.stringify({ access_token: sessao!.session!.access_token, refresh_token: sessao!.session!.refresh_token }),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    }]);
    const pageReduzido = await contextoReduzido.newPage();
    await pageReduzido.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
    await pageReduzido.waitForSelector(".rv-ferramentas", { timeout: 15000 });
    await pageReduzido.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();

    const { data: tokAAtual } = await admin.from("vtt_tokens").select("id,sigla,q,r").eq("id", tokA.id).maybeSingle();
    const destino = { q: tokAAtual!.q + 5 * direcaoQSegura(tokAAtual!, 5), r: tokAAtual!.r };
    const pDestinoMundo = hexParaPixel(destino, TAM);
    // Mesma garantia das outras sessões: esta página é NOVA (contexto
    // próprio, com `prefers-reduced-motion`), então nasce com o painel
    // aberto e o enquadramento padrão — as duas coisas que tiram o
    // token do alcance do mouse.
    await garantirTokenAlcancavel(pageReduzido, tokAAtual!.sigla);
    const box = await boxDoToken(pageReduzido, tokAAtual!.sigla);
    const boxDestino = await boxDaCelula(pageReduzido, destino);
    if (box && boxDestino) {
      await pageReduzido.mouse.move(box.x, box.y);
      await pageReduzido.mouse.down();
      await pageReduzido.mouse.move(boxDestino.x, boxDestino.y, { steps: 10 });
      await pageReduzido.mouse.up();
      // Sem movimento reduzido, esta rota levaria ~550ms. Com
      // `prefers-reduced-motion`, o destino deve aparecer quase
      // instantaneamente — checa bem antes disso.
      await pageReduzido.waitForTimeout(80);
      const posicao = await lerTransformToken(pageReduzido, tokAAtual!.sigla);
      registrar("18 (prefers-reduced-motion: pula direto pro destino, sem percorrer a rota)", !!posicao && perto(posicao, pDestinoMundo, 0.5), `posição a 80ms=${JSON.stringify(posicao)}, destino=${JSON.stringify(pDestinoMundo)}`);
    } else {
      registrar("18 (prefers-reduced-motion)", false, "token/célula sem bounding box");
    }
    await browserReduzido.close();
  }

  // --- 22. Token OCULTO: o narrador move, mas nem a rota nem o arrasto ao vivo saem pelo canal da campanha ---
  {
    const { data: tokCAtual } = await admin.from("vtt_tokens").select("id,sigla,q,r,revision").eq("id", tokC.id).maybeSingle();
    await admin.from("vtt_tokens").update({ visivel: false }).eq("id", tokC.id);
    // O eco do banco marca o token como oculto nesta tela; sem ele, a tela ainda o tem por visível.
    await narradorPage.locator(`.rv-camada-tokens .rv-token.is-oculto[data-token-id="${tokC.id}"]`).waitFor({ state: "attached", timeout: 15000 });
    await garantirTokenAlcancavel(narradorPage, tokCAtual!.sigla);
    const box = await boxDoToken(narradorPage, tokCAtual!.sigla);
    const destino = { q: tokCAtual!.q - 2, r: tokCAtual!.r };
    const boxDestino = await boxDaCelula(narradorPage, destino);
    if (box && boxDestino) {
      const desde = enviadosNarrador.length;
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 10 });
      await narradorPage.mouse.up();
      const apos = await esperarNoBanco<{ q: number; r: number }>(tokC.id, "q,r", (l) => l?.q === destino.q && l?.r === destino.r);
      await narradorPage.waitForTimeout(400);
      const vazou = enviadosNarrador.slice(desde).filter((f) => f.includes(tokC.id) && /token_move|token_drag/.test(f));
      // Controle: o mesmo canal ainda transmitiu movimentos de token visível nesta sessão.
      const controle = enviadosNarrador.slice(0, desde).some((f) => f.includes("token_move"));
      registrar(
        "22 (token oculto: o movimento vale, mas nenhum aviso com a rota ou o arrasto sai pelo canal)",
        apos?.q === destino.q && apos?.r === destino.r && vazou.length === 0 && controle,
        `banco=(${apos?.q},${apos?.r}) esperado=(${destino.q},${destino.r}), avisos com o token oculto=${vazou.length}, canal transmitia antes=${controle}`,
      );
    } else {
      registrar("22 (token oculto não vai pro canal)", false, "token/célula sem bounding box");
    }
  }

  // --- 23. Clique sem mover: sobe no aperto, desce ao soltar, nada vai pro banco ---
  {
    await narradorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    const { data: antes } = await admin.from("vtt_tokens").select("q,r,revision,sigla").eq("id", tokE.id).single();
    await garantirTokenAlcancavel(narradorPage, antes!.sigla);
    const box = await boxDoToken(narradorPage, antes!.sigla);
    if (box) {
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      await narradorPage.waitForTimeout(150);
      const subiu = (await lerMao(narradorPage)) !== null;
      await narradorPage.mouse.up();
      await narradorPage.waitForTimeout(300);
      const desceu = (await lerMao(narradorPage)) === null;
      const { data: depois } = await admin.from("vtt_tokens").select("q,r,revision").eq("id", tokE.id).single();
      await narradorPage.keyboard.press("Escape");
      registrar(
        "23 (clique sem mover: sobe no aperto, desce ao soltar, nada é gravado)",
        subiu && desceu && depois?.revision === antes?.revision,
        `subiu=${subiu}, desceu=${desceu}, revisão ${antes?.revision}→${depois?.revision}`,
      );
    } else {
      registrar("23 (clique sem mover)", false, "token sem bounding box");
    }
  }

  // --- 24. Visão ligada: a luz anda junto com o token, sem tremer ---
  {
    const { data: aa } = await admin.from("vtt_tokens").select("q,r,sigla").eq("id", tokenJogador.id).single();
    // Reto na tela é zigue-zague na grade: uma luz que varresse a rota
    // faria a sombra das paredes ir e voltar.
    const sobe = aa!.r >= 6 ? -1 : 1;
    const destino = { q: aa!.q - 2 * sobe, r: aa!.r + 4 * sobe };
    const lado = (r: number, x: number) => ({ q: aa!.q - (r - aa!.r) / 2 + x, r });
    const meio = aa!.r + 2.5 * sobe;
    const { error: erroParede } = await admin.from("vtt_walls").insert([
      [lado(meio, -6), lado(meio, -0.9)], [lado(meio, 0.9), lado(meio, 6)], [lado(aa!.r + sobe, 1.5), lado(aa!.r + sobe, 2)],
    ].map((pontos) => ({ campaign_id: campaignId, scene_id: sceneId, tipo: "parede", bloqueia_movimento: false, pontos })));
    // A parede entra pela recarga; a visão, pelo botão do narrador (a carga da cena vem do cache do servidor).
    await narradorPage.reload({ waitUntil: "networkidle" });
    await narradorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });
    await narradorPage.locator('[data-testid="visao-chip"]').click();
    await narradorPage.locator('[data-testid="visao-menu"]').getByText("Ligar a visão").click();
    await narradorPage.waitForSelector('[data-testid="vtt-visao"] canvas', { state: "attached", timeout: 15000 });
    await jogadorPage.reload({ waitUntil: "networkidle" });
    await jogadorPage.waitForSelector('[data-testid="vtt-visao"] canvas', { state: "attached", timeout: 15000 });
    await narradorPage.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
    await garantirTokenAlcancavel(narradorPage, aa!.sigla);
    const box = await boxDoToken(narradorPage, aa!.sigla);
    const boxDestino = await boxDaCelula(narradorPage, destino);
    if (box && boxDestino && !erroParede) {
      await narradorPage.mouse.move(box.x, box.y);
      await narradorPage.mouse.down();
      await narradorPage.mouse.move(boxDestino.x, boxDestino.y, { steps: 12 });
      await narradorPage.waitForTimeout(150);
      // Grava a luz de cada quadro nas duas telas. Como texto: o tsx embrulha
      // funções nomeadas num `__name` que não existe na página.
      const gravar = `(() => {
        window.__luz = [];
        const mini = document.createElement("canvas"); mini.width = 40; mini.height = 30;
        const x = mini.getContext("2d", { willReadFrequently: true });
        const quadro = () => {
          const tela = document.querySelector('[data-testid="vtt-visao"] canvas');
          x.clearRect(0, 0, 40, 30); x.drawImage(tela, 0, 0, 40, 30);
          const d = x.getImageData(0, 0, 40, 30).data, escuro = [];
          for (let i = 3; i < d.length; i += 4) escuro.push(d[i]);
          window.__luz.push([Date.now(), escuro]);
          requestAnimationFrame(quadro);
        };
        requestAnimationFrame(quadro);
      })()`;
      await narradorPage.evaluate(gravar);
      await jogadorPage.evaluate(gravar);
      await narradorPage.waitForTimeout(400); // o arrasto ao vivo já chegou no jogador
      const solto = Date.now();
      await narradorPage.mouse.up();
      await narradorPage.waitForTimeout(1800);
      for (const [quem, pagina] of [["quem move", narradorPage], ["quem assiste", jogadorPage]] as const) {
        const quadros = (await pagina.evaluate("window.__luz")) as [number, number[]][];
        const r = medirLuz(quadros, solto);
        registrar(
          `24 (visão ligada, ${quem}: a luz corre com o token, sem tremer)`,
          r.mudou > 50 && r.tremem === 0 && r.antesDeSoltar === 0 && r.quadros >= 12 && r.metade < 350 && r.fim < 1000,
          `${r.mudou} de ${r.pontos} pontos mudaram, ${r.tremem} tremeram, ${r.antesDeSoltar} mudaram antes de soltar, `
            + `${r.quadros} quadros, metade em ${r.metade} ms, assentou em ${r.fim} ms`,
        );
      }
    } else {
      registrar("24 (visão ligada: a luz troca sem piscar)", false, `bbox=${!!box}/${!!boxDestino}, parede=${erroParede?.message ?? "ok"}`);
    }
    await admin.from("vtt_scenes").update({ visao_ligada: false }).eq("id", sceneId);
  }

  registrar("21 (console limpo — narrador)", errosNarrador.length === 0, JSON.stringify(errosNarrador));
  registrar("21b (console limpo — jogador)", errosJogador.length === 0, JSON.stringify(errosJogador));

  await closeNarrador();
  await closeJogador();
  await limpar();

  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  if (falhou > 0) process.exit(1);
}

/**
 * O escuro (0 a 255) de cada ponto de uma malha, quadro a quadro. Passar
 * acende e apaga um ponto uma vez; ir e voltar mais que isso é tremer.
 */
function medirLuz(quadros: [number, number[]][], solto: number) {
  const n = quadros[0][1].length;
  const r = { pontos: n, mudou: 0, tremem: 0, antesDeSoltar: 0, quadros: 0, metade: 0, fim: 0 };
  const passos = quadros.map(() => 0);
  for (let i = 0; i < n; i++) {
    let base = quadros[0][1][i], sentido = 0, viradas = 0, antes = false, mudou = false;
    for (let k = 1; k < quadros.length; k++) {
      const v = quadros[k][1][i], d = v - base;
      passos[k] += Math.abs(v - quadros[k - 1][1][i]);
      if (Math.abs(d) < 25) continue; // um décimo do escuro: menos que isso não se vê
      if (sentido && Math.sign(d) !== sentido) viradas++;
      sentido = Math.sign(d); base = v; mudou = true;
      if (quadros[k][0] < solto) antes = true;
    }
    if (mudou) r.mudou++;
    if (viradas > 2) r.tremem++;
    if (antes) r.antesDeSoltar++;
  }
  const total = passos.reduce((a, p) => a + p, 0);
  let soma = 0;
  passos.forEach((p, k) => {
    if (p > total * 0.002) r.quadros++;
    soma += p;
    if (!r.metade && soma >= total / 2) r.metade = quadros[k][0] - solto;
    if (!r.fim && soma >= total * 0.95) r.fim = quadros[k][0] - solto;
  });
  return r;
}

/**
 * Direção segura pra deslocar `magnitude` células no eixo Q sem sair
 * do mapa (`LARGURA_CENA` colunas — `dentroDoMapa`, `_dominio/
 * movimento.ts`) — achado real: um token já perto da borda direita
 * (inclusive um REUSADO por um critério anterior, que já o moveu pra
 * lá) mais um offset positivo fixo saía dos limites; a célula-alvo
 * calculada caía numa linha/coluna ERRADA (o índice da grade "vazava"
 * pra outra fileira), e o arrasto acabava clicando em outro lugar,
 * não o pretendido.
 */
function direcaoQSegura(hex: { q: number; r: number }, magnitude: number): 1 | -1 {
  const qMin = -Math.floor(hex.r / 2);
  const qMax = qMin + LARGURA_CENA - 1;
  if (hex.q + magnitude <= qMax) return 1;
  if (hex.q - magnitude >= qMin) return -1;
  return 1; // mapa menor que 2×magnitude nesta fileira — não deveria acontecer nesta cena, mas nunca lança.
}
function direcaoRSegura(hex: { q: number; r: number }, magnitude: number): 1 | -1 {
  if (hex.r + magnitude <= ALTURA_CENA - 1) return 1;
  if (hex.r - magnitude >= 0) return -1;
  return 1;
}

function distanciaPontoReta(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const comprimento2 = dx * dx + dy * dy;
  if (comprimento2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / comprimento2));
  const proj = { x: a.x + t * dx, y: a.y + t * dy };
  return Math.hypot(p.x - proj.x, p.y - proj.y);
}

main().catch(async (e) => {
  console.error("Erro fatal:", e);
  await limpar().catch(() => {});
  process.exit(1);
});
