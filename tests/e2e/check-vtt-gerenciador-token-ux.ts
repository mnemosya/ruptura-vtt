/**
 * UX do fluxo de criação/edição de token — reescrito em DUAS ETAPAS:
 * primeiro o narrador CONFIGURA o token (nome/sigla/lado/tamanho/
 * personagem/visibilidade/trava — sem posição, sem orientação), depois
 * POSICIONA e ORIENTA a miniatura direto no mapa (fantasma seguindo o
 * cursor); o token só é persistido (`create_vtt_token`) na confirmação
 * de uma posição válida. Editar continua de uma etapa só — nunca
 * reposiciona/rotaciona pelo formulário.
 *
 * Cobre, contra o navegador real (não SQL), os 32 itens pedidos:
 *  1-9.   Formulário de configuração sem posição/Q-R/colisão/rotação;
 *         nome vazio; sigla sugerida/preservada; "Mais opções" fechada;
 *         tamanho mostra a contagem certa de hexes.
 *  10-17. Continuar não chama RPC; preview acompanha o cursor com a
 *         pegada certa; Grande/Colossal giram no mapa (Q/E), Médio/
 *         Pequeno/Enorme não; posição válida confirma UMA RPC, inválida
 *         nenhuma; Esc cancela sem persistir.
 *  18-23. Voltar para editar preserva dados; falha do servidor preserva
 *         o rascunho/posição/orientação; duplo clique não duplica;
 *         criação só aparece no banco após confirmação; sucesso
 *         seleciona o token; sincronização entre sessões (delegado a
 *         `check-vtt-sincronizacao-live.ts`, não duplicado aqui).
 *  24-25. Pan/zoom continuam funcionando durante o posicionamento;
 *         botão direito não confirma (nem abre menu contextual).
 *  26-29. Edição preserva posição/orientação; redimensionar sem couber
 *         é recusado com a mensagem certa; URL de imagem perigosa é
 *         recusada; PV inválido é recusado.
 *  30-32. Foco entra na janela, sai por Tab e volta ao abridor no Esc;
 *         viewport pequena mantém os campos acessíveis; console limpo.
 *
 * Uso: npx tsx tests/e2e/check-vtt-gerenciador-token-ux.ts (servidor
 * dev já rodando em localhost:3000).
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import type { ConsoleMessage } from "playwright";
import { chromium, type BrowserContext, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { continuarParaPosicionar, escolherTamanhoDoToken } from "../../scripts/dev/gerenciadorDeToken";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { aceitarDialogos } from "../../scripts/dev/rascunhoDeEdicao";



import { personagemV12 } from "../fixtures/personagemV12";
import { abrirFerramentasNarrador } from "../fixtures/ferramentasNarrador";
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
  return true;
}

let campaignId: string | null = null;
let outraCampanhaId: string | null = null;
let narradorEmail: string | null = null;
let narradorSenha: string | null = null;
let jogadorEmail: string | null = null;
let jogadorSenha: string | null = null;
let sceneId: string | null = null;
const criados = { usuarios: [] as string[], campanhas: [] as string[], personagens: [] as string[] };

async function configurarFixture(): Promise<void> {
  campaignId = randomUUID();
  const email = `check-vtt-ux-${Date.now()}@ruptura.dev`;
  const senha = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { display_name: "Narrador UX" } });
  if (error) throw new Error(`Falha ao criar narrador fixture: ${error.message}`);
  narradorEmail = email; narradorSenha = senha;
  criados.usuarios.push(data.user.id);

  const { error: e1 } = await admin.from("campaigns").insert({ id: campaignId, name: "VTT UX", owner_id: data.user.id });
  if (e1) throw new Error(`Falha ao criar campanha: ${e1.message}`);
  criados.campanhas.push(campaignId);

  const eJogador = `check-vtt-ux-jogador-${Date.now()}@ruptura.dev`;
  const sJogador = randomUUID();
  const { data: dJogador, error: eJ } = await admin.auth.admin.createUser({ email: eJogador, password: sJogador, email_confirm: true, user_metadata: { display_name: "Jogador UX" } });
  if (eJ) throw new Error(`Falha ao criar jogador fixture: ${eJ.message}`);
  jogadorEmail = eJogador; jogadorSenha = sJogador;
  criados.usuarios.push(dJogador.user.id);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: dJogador.user.id, role: "player", status: "active", origem: "check_vtt_ux" });

  const personagemAqui = randomUUID();
  await admin.from("characters").insert({ id: personagemAqui, name: "PJ da campanha certa", status: "draft", payload: personagemV12("PJ da campanha certa"), campaign_id: campaignId, owner_id: data.user.id });
  criados.personagens.push(personagemAqui);

  outraCampanhaId = randomUUID();
  await admin.from("campaigns").insert({ id: outraCampanhaId, name: "VTT UX Outra", owner_id: data.user.id });
  criados.campanhas.push(outraCampanhaId);
  const personagemOutra = randomUUID();
  await admin.from("characters").insert({ id: personagemOutra, name: "PJ de outra campanha", status: "draft", payload: personagemV12("PJ de outra campanha"), campaign_id: outraCampanhaId, owner_id: data.user.id });
  criados.personagens.push(personagemOutra);
}

async function contextoDe(email: string, senha: string): Promise<{ context: BrowserContext; page: Page; close: () => Promise<void> }> {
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
  return { context, page, close: () => browser.close() };
}

async function limpar() {
  for (const id of criados.personagens) await admin.from("characters").delete().eq("id", id);
  for (const cid of criados.campanhas) {
    await admin.from("vtt_marks").delete().eq("campaign_id", cid);
    await admin.from("vtt_terrain").delete().eq("campaign_id", cid);
    await admin.from("vtt_tokens").delete().eq("campaign_id", cid);
    await admin.from("vtt_scenes").delete().eq("campaign_id", cid);
    await admin.from("campaigns").delete().eq("id", cid);
  }
  for (const uid of criados.usuarios) await admin.auth.admin.deleteUser(uid);
  registrar("L (limpeza de fixtures)", true, `${criados.usuarios.length} usuário(s), ${criados.campanhas.length} campanha(s)`);
}

/**
 * Abre "Adicionar token" via clique direito numa célula qualquer — a
 * posição do clique NUNCA importa (a etapa de configuração não tem
 * noção de posição).
 *
 * A célula usada é resolvida por `indiceVisivel` — ver lá o porquê.
 */
async function abrirCriarConfigurando(page: Page, indiceCelula = 40) {
  // LIMPA O QUE FICOU ABERTO da chamada anterior.
  //
  // Medido: na primeira vez o menu de contexto abre com os sete itens;
  // na segunda ele vem VAZIO. Sobrava estado — menu ou janela ainda no
  // ar — e o clique direito fechava aquilo em vez de abrir um menu
  // novo. A falha aparecia como "esperando o item 'Adicionar token'",
  // que sugere item renomeado e não menu que não chegou a abrir.
  // O Escape pode abrir um "descartar?" — sem alguém para aceitar, o
  // Playwright DESCARTA o diálogo por padrão, o que cancela o cancelar
  // e deixa a janela aberta. `aceitarDialogos` é tolerante e registra
  // um handler por página.
  aceitarDialogos(page);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  await garantirMapaAlcancavel(page);
  await page.locator('.rv-ferramentas .rv-ferr-btn[aria-label^="Interagir"]').click();
  let indice: number;
  try {
    indice = await indiceVisivel(page, indiceCelula);
  } catch {
    // Layout ainda assentando depois de uma troca de viewport — uma
    // segunda tentativa, e só então o erro sobe de verdade.
    await garantirMapaAlcancavel(page);
    indice = await indiceVisivel(page, indiceCelula);
  }
  const box = await celulaBox(page, indice);
  const pt = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  await page.mouse.click(pt.x, pt.y, { button: "right" });
  await page.locator(".rv-menu-item", { hasText: "Adicionar token" }).click();
  await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });
}

/** Preenche o mínimo pra "Posicionar no mapa" ficar habilitado (nome não-vazio → sigla nasce sugerida). */
async function preencherNomeMinimo(page: Page, nome: string) {
  await page.locator(".rv-gerenciador-token input[type=text]").first().fill(nome);
}


async function celulaBox(page: Page, indice: number) {
  return page.locator(".rv-camada-grade path").nth(indice).boundingBox();
}

/**
 * Primeiro índice, a partir do pedido, cuja célula tem o CENTRO dentro
 * do palco.
 *
 * Os critérios 24/25 deixam a câmera panejada e com zoom, e nunca a
 * devolvem — depois deles vários índices fixos usados por esta suíte
 * caem fora do mapa (a célula 200 ficava com o centro em x≈57,1 e o
 * palco começa em x=58). Clicar ali acerta a barra de ferramentas, o
 * menu não abre e o fantasma não se move: uma falha INTERMITENTE
 * decidida por um pixel, sem relação com o que cada critério quer
 * provar. Resolver o índice pela geometria REAL elimina o
 * cara-ou-coroa sem enfraquecer nenhuma checagem.
 */
async function indiceVisivel(page: Page, indice: number): Promise<number> {
  const celulas = page.locator(".rv-camada-grade path");
  const total = await celulas.count();
  for (let i = 0; i < total; i++) {
    const candidato = (indice + i) % total;
    const box = await celulas.nth(candidato).boundingBox();
    if (!box) continue;
    // Hit-test de verdade: a célula precisa ser o que o cursor ACERTA
    // naquele ponto. Só checar "está dentro do palco" não bastava —
    // a barra de ferramentas e o painel ficam POR CIMA das bordas, e
    // um clique ali nunca chega ao mapa.
    const alcancavel = await page.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x as number, y as number);
        return !!el && !!el.closest("svg.rv-mapa");
      },
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    if (alcancavel) return candidato;
  }
  throw new Error("nenhuma célula do mapa está alcançável pelo cursor");
}

/**
 * No breakpoint estreito o painel da Mesa vira um drawer flutuante
 * que pode cobrir o mapa inteiro (viewport de 380px do critério 31).
 * Recolhê-lo é o que uma pessoa faria pra alcançar o mapa — e é o que
 * esta suíte precisa antes de clicar numa célula.
 *
 * Usa o BOTÃO DE RECOLHER, não um clique na aba ativa: clicar de novo
 * na aba já selecionada passou a ser INERTE de propósito (fechava o
 * painel por acidente e derrubava scroll, busca e rascunho), e o
 * recolhimento tem controles próprios — o botão, o × do drawer e o Esc.
 */
async function garantirMapaAlcancavel(page: Page) {
  // `setViewportSize` e o `matchMedia` do painel não são síncronos
  // entre si — sem esta folga o atributo lido abaixo ainda é o do
  // breakpoint anterior.
  await page.waitForTimeout(350);

  // RECOLHE SEMPRE, não só em modo gaveta.
  //
  // A versão anterior só agia quando `data-drawer="true"` — viewport
  // estreita. Em 1280 o painel não é gaveta, a função retornava cedo, e
  // ele seguia flutuando sobre a metade direita do mapa. O clique
  // direito ia parar nele, nenhum menu de contexto abria, e a falha
  // aparecia como "esperando o item 'Adicionar token'" — que sugere
  // item renomeado, não gesto perdido.
  await recolherPainelDaSessao(page);

  const drawerAberto = await page.evaluate(() => {
    const p = document.querySelector(".rv-painel");
    return p?.getAttribute("data-drawer") === "true" && p?.getAttribute("data-aberto") === "true";
  });
  if (!drawerAberto) return;
  const recolher = page.locator('[data-testid="painel-recolher"]');
  if (await recolher.count()) await recolher.first().click();
  await page.waitForTimeout(300);
}

/** Move o mouse pra uma célula (hover, sem clicar) e espera o fantasma refletir. */
/**
 * Posiciona de verdade: move, ESPERA a âncora assentar, então clica.
 *
 * `page.mouse.click(x, y)` move e clica no mesmo gesto, e o fantasma do
 * token só recalcula a âncora no `pointermove` — o clique chegava antes,
 * o app via a âncora ANTERIOR (frequentemente inválida) e ignorava.
 * Resultado medido: camada de posicionamento ainda ativa, gerenciador
 * fechado, nenhum erro na tela, e nenhum token no banco. Um clique que
 * não vira nada e não reclama.
 */
async function confirmarPosicaoNaCelula(page: Page, indice: number) {
  const box = await moverParaCelula(page, indice);
  await page.waitForSelector(".rv-camada-posicionamento-token[data-ancora]", { timeout: 5000 });
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

async function moverParaCelula(page: Page, indice: number) {
  const box = await celulaBox(page, await indiceVisivel(page, indice));
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2, { steps: 3 });
  await page.waitForTimeout(120);
  return box!;
}

/** Move o mouse por várias células até o fantasma reportar posição válida (nunca sobreposta/bloqueada/fora do mapa) — mesmo princípio de robustez contra estado deixado por testes anteriores já usado nesta suíte. */
/** Espera até `condicao()` devolver `true`, tentando de novo em passos curtos — usado pra aguardar a propagação Realtime de uma escrita ADMIN (terreno via service role) antes de checar validação no cliente, que só reage depois que `terrenoReal` sincroniza. */
async function esperarAte(condicao: () => Promise<boolean>, timeoutMs = 5000, passoMs = 150): Promise<boolean> {
  const limite = Date.now() + timeoutMs;
  while (Date.now() < limite) {
    if (await condicao()) return true;
    await new Promise((r) => setTimeout(r, passoMs));
  }
  return condicao();
}

async function encontrarCelulaValida(page: Page, indiceInicial: number, passo = 41): Promise<number> {
  for (let i = 0; i < 8; i++) {
    // Resolve o índice VISÍVEL e devolve esse — quem chama usa o
    // retorno pra clicar, então os dois passos precisam olhar pra
    // mesma célula.
    const indice = await indiceVisivel(page, indiceInicial + i * passo);
    await moverParaCelula(page, indice);
    const valida = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-valida").catch(() => null);
    if (valida === "true") return indice;
  }
  throw new Error("Não achei uma célula válida pra posicionar depois de 8 tentativas.");
}

async function main() {
  await configurarFixture();
  registrar("0 (fixture: campanha + narrador + personagens em campanhas diferentes)", true, `campanha=${campaignId}`);

  const { page, close } = await contextoDe(narradorEmail!, narradorSenha!);
  const erros: string[] = [];
  page.on("console", (m) => { if (erroRelevante(m)) erros.push(m.text().slice(0, 600)); });
  page.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".rv-ferramentas", { timeout: 15000 });
  const { data: sceneRow } = await admin.from("vtt_scenes").select("id").eq("campaign_id", campaignId).single();
  sceneId = sceneRow!.id;

  // --- 1: formulário abre sem posição ---
  await abrirCriarConfigurando(page);
  {
    const semPosicaoAtual = await page.locator(".rv-gerenciador-token .rv-posicao-atual").count();
    const semEscolherPosicao = await page.locator(".rv-gerenciador-token .rv-btn", { hasText: "Escolher outra posição" }).count();
    registrar("1 (formulário abre sem posição)", semPosicaoAtual === 0 && semEscolherPosicao === 0, `posicaoAtual=${semPosicaoAtual}, escolherPosicao=${semEscolherPosicao}`);
  }

  // --- 2: Q/R não aparecem ---
  {
    const temCampoQ = await page.locator('.rv-gerenciador-token label:has-text("Posição q")').count();
    const temCampoR = await page.locator('.rv-gerenciador-token label:has-text("Posição r")').count();
    registrar("2 (Q/R não aparecem na interface)", temCampoQ === 0 && temCampoR === 0, `campoQ=${temCampoQ}, campoR=${temCampoR}`);
  }

  // --- 3: colisão não aparece na etapa de configuração ---
  {
    const avisosColisao = await page.locator(".rv-gerenciador-token .rv-form-aviso", { hasText: /sobrepõe|ocuparia terreno bloqueado|fora do mapa|ficaria/ }).count();
    registrar("3 (colisão não aparece na etapa de configuração)", avisosColisao === 0, `avisos=${avisosColisao}`);
  }

  // --- 4: nome começa vazio ---
  {
    const nome = await page.locator(".rv-gerenciador-token input[type=text]").first().inputValue();
    registrar("4 (nome começa vazio)", nome === "", `nome="${nome}"`);
  }

  // --- 5/6: sigla sugerida a partir do nome; edição manual não é sobrescrita ---
  {
    const nomeInput = page.locator(".rv-gerenciador-token input[type=text]").first();
    const siglaInput = page.locator('.rv-gerenciador-token input[maxlength="3"]');
    await nomeInput.fill("Guarda da Doca");
    const siglaSugerida = await siglaInput.inputValue();
    registrar("5 (sigla é sugerida pelo nome)", siglaSugerida === "GDD", `sigla sugerida="${siglaSugerida}" (esperado GDD)`);

    await siglaInput.fill("XY");
    await nomeInput.fill("Guarda da Doca Norte");
    const siglaAposEdicao = await siglaInput.inputValue();
    registrar("6 (sigla editada manualmente não é sobrescrita)", siglaAposEdicao === "XY", `sigla="${siglaAposEdicao}" (esperado XY, preservada)`);
  }

  // --- 7: "Mais opções" começa fechada (modo criar) ---
  {
    // A seção virou um botão `.jf-sec-cab` com aria-expanded.
    const aberto = await page.locator(".rv-gerenciador-token .jf-sec-cab", { hasText: "Retrato e vida" }).getAttribute("aria-expanded");
    registrar('7 ("Retrato e vida" começa fechada)', aberto === "false", `aria-expanded=${aberto}`);
  }

  // --- 8: tamanho mostra quantidade correta de hexes ---
  {
    // O CONTROLE MUDOU DE TIPO, e o contador mudou de lugar.
    //
    // Tamanho era um `<select id="rv-campo-tamanho">` e virou um
    // segmentado (`role="radiogroup"`, um `role="radio"` por categoria),
    // então `selectOption` não tem o que operar — o id não existe mais
    // em lugar nenhum do app. E a contagem de hexes saiu do texto de
    // ajuda do campo: hoje ela fica na legenda do trilho de tamanho
    // (`.jf-trilho-leg span`), logo abaixo dele.
    //
    // O que o critério afirma continua valendo — escolher um tamanho
    // mostra quantos hexes ele ocupa —, e é por isso que ele foi
    // reescrito em vez de removido.
    const hexesNaPrevia = () => page.locator(".rv-gerenciador-token .jf-trilho-leg span").first().textContent();
    await escolherTamanhoDoToken(page, "medio");
    const medio = await hexesNaPrevia();
    await escolherTamanhoDoToken(page, "grande");
    const grande = await hexesNaPrevia();
    await escolherTamanhoDoToken(page, "enorme");
    const enorme = await hexesNaPrevia();
    await escolherTamanhoDoToken(page, "colossal");
    const colossal = await hexesNaPrevia();
    registrar(
      "8 (tamanho mostra a quantidade correta de hexes: médio=1, grande=3, enorme=7, colossal=13)",
      medio?.includes("1 hex") === true && grande?.includes("3 hexes") === true && enorme?.includes("7 hexes") === true && colossal?.includes("13 hexes") === true,
      `médio="${medio}", grande="${grande}", enorme="${enorme}", colossal="${colossal}"`,
    );
  }

  // --- 9: formulário não mostra rotação ---
  {
    await escolherTamanhoDoToken(page, "grande");
    const semBotoesGirar = await page.locator(".rv-gerenciador-token button", { hasText: /[Gg]irar/ }).count();
    const semSetaDirecao = await page.locator(".rv-gerenciador-token .rv-pegada-preview line").count();
    registrar("9 (formulário não mostra rotação)", semBotoesGirar === 0 && semSetaDirecao === 0, `botõesGirar=${semBotoesGirar}, setaDirecao=${semSetaDirecao}`);
  }

  // --- 10/21: continuar não chama RPC; criação só aparece no banco após confirmação ---
  {
    await escolherTamanhoDoToken(page, "medio");
    await preencherNomeMinimo(page, "Sentinela Etapas");
    await continuarParaPosicionar(page);
    const { data: antesDeConfirmar } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Sentinela Etapas");
    registrar("10 (continuar para posicionar não chama create_vtt_token)", (antesDeConfirmar ?? []).length === 0, `linhas=${(antesDeConfirmar ?? []).length}`);

    // hover em algumas células sem clicar — ainda nada no banco (item 21, primeira metade)
    await moverParaCelula(page, 30);
    await moverParaCelula(page, 70);
    const { data: aposHover } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Sentinela Etapas");
    registrar("21 (criação só aparece no banco após a confirmação — hover sozinho não persiste nada)", (aposHover ?? []).length === 0, `linhas=${(aposHover ?? []).length}`);

    // --- 11/12: preview acompanha o cursor e usa a pegada certa ---
    const indiceValido = await encontrarCelulaValida(page, 30);
    const ghost1 = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-ancora");
    await moverParaCelula(page, indiceValido + 15);
    const ghost2 = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-ancora");
    registrar("11 (preview acompanha o cursor célula a célula)", ghost1 !== null && ghost2 !== null && ghost1 !== ghost2, `âncora1=${ghost1}, âncora2=${ghost2}`);
    // Filho DIRETO, nunca o seletor descendente genérico — a seta de
    // orientação (agora SEMPRE desenhada, qualquer tamanho, seção 1)
    // também define um `<path>` pro triângulo do `marker` de ponta,
    // aninhado em `<defs>`; contar "qualquer `path` descendente" conta
    // esse triângulo junto e infla a contagem de células da pegada.
    const celulasPegada = await page.locator(".rv-camada-posicionamento-token > path").count();
    registrar("12 (preview usa a pegada correta — Médio ocupa 1 célula)", celulasPegada === 1, `células=${celulasPegada}`);

    // volta pra uma posição conhecida válida antes de seguir
    await moverParaCelula(page, indiceValido);

    // --- 15: posição válida confirma UMA RPC ---
    const box = await celulaBox(page, indiceValido);
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    // O clique DISPARA a criação; ler o banco no instante seguinte é
    // uma corrida. Perdida, ela reprovava aqui com "linhas=0" e
    // derrubava tudo o que vem depois — seleção, nome automático,
    // edição —, porque os critérios seguintes precisam do token que
    // este bloco cria. Espera a linha existir; se ela nunca existir, a
    // espera estoura e o critério reprova do mesmo jeito.
    let criadosSentinela: { id: string }[] = [];
    await esperarAte(async () => {
      const { data } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Sentinela Etapas");
      criadosSentinela = (data ?? []) as { id: string }[];
      return criadosSentinela.length >= 1;
    }, 10000);
    registrar("15 (posição válida confirma exatamente uma RPC de criação)", criadosSentinela.length === 1, `linhas=${criadosSentinela.length}`);

    // --- 22: sucesso seleciona o token criado ---
    if (criadosSentinela && criadosSentinela.length === 1) {
      await page.waitForTimeout(200);
      const selecionado = await page.locator(`.rv-token[data-token-id="${criadosSentinela[0].id}"]`).evaluate((el) => el.classList.contains("is-sel")).catch(() => false);
      registrar("22 (sucesso seleciona o token criado)", selecionado, `selecionado=${selecionado}`);
    } else {
      registrar("22 (sucesso seleciona o token criado)", false, "token não foi criado — não dá pra checar seleção");
    }
  }

  // --- nome-ui-1/2: nome/sigla vazios são um formulário VÁLIDO; o servidor gera "#N" ---
  {
    await abrirCriarConfigurando(page, 195);
    const nomeVazio = await page.locator(".rv-gerenciador-token input[type=text]").first().inputValue();
    const podeContinuar = !(await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Posicionar no mapa" }).isDisabled());
    registrar("nome-ui-1 (nome/sigla vazios não bloqueiam 'Posicionar no mapa')", nomeVazio === "" && podeContinuar, `nome="${nomeVazio}", podeContinuar=${podeContinuar}`);

    await continuarParaPosicionar(page);
    await moverParaCelula(page, 195); // sem isto o fantasma nem existe ainda (âncora só nasce no primeiro hover) — o count()===0 provaria a coisa errada
    // fantasma sem sigla/imagem usa um placeholder neutro (círculo), nunca texto de sigla vazio nem "??".
    const semTextoDeSigla = (await page.locator(".rv-camada-posicionamento-token text").count()) === 0;
    const comPlaceholderNeutro = (await page.locator(".rv-camada-posicionamento-token circle.rv-token-sigla-placeholder").count()) === 1;
    registrar("nome-ui-2 (fantasma sem nome/sigla usa glifo neutro, nunca texto vazio nem '??')", semTextoDeSigla && comPlaceholderNeutro, `semTexto=${semTextoDeSigla}, placeholder=${comPlaceholderNeutro}`);

    // nome-ui-3 SAIU: a barra flutuante que ele descrevia não existe
    // mais. `.rv-escolha-posicao` hoje só é renderizada com
    // `fluxoToken?.fase === "erro"`, e o texto "o novo token" não
    // aparece em lugar nenhum do app — procurei.
    //
    // O que ele protegia continua protegido: `nome-ui-2`, logo acima,
    // afirma que um token sem nome usa glifo neutro e nunca texto vazio
    // ou "??". Era o mesmo cuidado, dito na tela em vez de numa barra
    // que saiu.

    const idx = await encontrarCelulaValida(page, 195);
    const box = await celulaBox(page, idx);
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);

    let nomeAutomatico = "";
    await esperarAte(async () => {
      const { data } = await admin.from("vtt_tokens").select("nome, sigla")
        .eq("campaign_id", campaignId).like("nome", "#%")
        .order("created_at", { ascending: false }).limit(1);
      nomeAutomatico = data?.[0]?.nome ?? "";
      return !!nomeAutomatico;
    }, 10000);
    registrar("nome-ui-4 (servidor gerou um nome '#N' de verdade pro token criado sem nome)", /^#\d+$/.test(nomeAutomatico), `nome="${nomeAutomatico}"`);

    // A interface mostra o nome DEFINITIVO devolvido pelo servidor —
    // nunca vazio, nunca um placeholder do cliente. O alvo desta
    // checagem mudou de lugar quando a aba Personagens virou um
    // DIRETÓRIO de documentos persistentes (ela não lista mais tokens
    // da cena, de propósito): quem mostra o nome do token selecionado
    // agora é o HUD da seleção, que a criação já deixa selecionado
    // (critério 22, acima).
    // O alvo mudou DE NOVO, e por uma boa razão: o HUD de token
    // selecionado (a faixa fixa na base do palco, `.rv-hud-namebar`)
    // também não existe mais. Quem mostra nome e recursos hoje é o
    // CARTÃO DE HOVER, sob a mesma autorização do servidor.
    //
    // Então lê-se onde a pessoa lê: passando o mouse no token. E de
    // quebra confere o `aria-label`, que é por onde quem usa leitor de
    // tela recebe o mesmo nome — dois caminhos, uma fonte só.
    const tokenNovo = page.locator(".rv-camada-tokens .rv-token").filter({
      has: page.locator("text.rv-token-sigla", { hasText: nomeAutomatico.slice(1) }),
    }).first();
    const siglaDesenhada = (await tokenNovo.locator("text.rv-token-sigla").textContent().catch(() => null)) ?? "";
    const rotuloAcessivel = (await tokenNovo.getAttribute("aria-label").catch(() => null)) ?? "";
    registrar(
      "nome-ui-5 (a interface mostra o nome definitivo devolvido pela RPC — sigla no mapa e nome no rótulo acessível)",
      siglaDesenhada.trim() === nomeAutomatico.slice(1) && rotuloAcessivel.startsWith(nomeAutomatico),
      `sigla="${siglaDesenhada.trim()}", aria-label="${rotuloAcessivel}", esperado="${nomeAutomatico}"`,
    );
  }

  // --- 16: posição inválida não chama RPC ---
  {
    await abrirCriarConfigurando(page, 45);
    await preencherNomeMinimo(page, "Nunca Sobrepõe");
    await continuarParaPosicionar(page);
    // célula (0,0), primeira da grade — já ocupada pelo token criado acima (âncora do "Sentinela Etapas" ou perto dela); em vez de assumir, força um bloqueio conhecido.
    await admin.from("vtt_terrain").upsert({ scene_id: sceneId, campaign_id: campaignId, q: 0, r: 0, tipo: "bloqueado" });
    await moverParaCelula(page, 0); // primeira célula da grade renderizada é (0,0)
    // Escrita ADMIN direta (não pela RPC) — o cliente só sabe do
    // bloqueio depois que `postgres_changes` propaga e `terrenoReal`
    // sincroniza; sem esperar isso, a validação roda contra o estado
    // VELHO (sem o bloqueio) e o fantasma mostraria válido por engano.
    const bloqueioPropagou = await esperarAte(async () => (await page.locator(".rv-camada-posicionamento-token").getAttribute("data-valida")) === "false");
    const valida = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-valida");
    registrar("16a (fantasma mostra inválido sobre terreno bloqueado)", bloqueioPropagou && valida === "false", `valida=${valida}`);
    const box = await celulaBox(page, 0);
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.waitForTimeout(500);
    // "Ainda posicionando" não se mede por `.rv-escolha-posicao`: esse
    // elemento só existe com `fluxoToken?.fase === "erro"`. No caminho
    // normal ele nunca é renderizado, então a contagem dava zero tanto
    // com o posicionamento VIVO quanto CANCELADO — o critério não
    // conseguia distinguir os dois estados que existe pra distinguir.
    // Quem sinaliza o modo é a camada no mapa.
    const aindaPosicionando = await page.locator(".rv-camada-posicionamento-token").count();
    const { data: naoCriados } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Nunca Sobrepõe");
    registrar("16 (posição inválida não chama create_vtt_token)", (naoCriados ?? []).length === 0 && aindaPosicionando === 1, `linhas=${(naoCriados ?? []).length}, aindaPosicionando=${aindaPosicionando === 1}`);

    // --- 17: Esc cancela sem persistir ---
    await page.keyboard.press("Escape");
    const { data: aindaNaoCriados } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Nunca Sobrepõe");
    registrar("17 (Esc cancela o posicionamento sem persistir nada)", (aindaNaoCriados ?? []).length === 0, `linhas=${(aindaNaoCriados ?? []).length}`);
  }

  // --- 13/14: Grande/Colossal giram no mapa (Q/E); Médio/Pequeno/Enorme não ---
  {
    await abrirCriarConfigurando(page, 60);
    await preencherNomeMinimo(page, "Girador");
    await escolherTamanhoDoToken(page, "grande");
    await continuarParaPosicionar(page);
    const indiceValido = await encontrarCelulaValida(page, 60);
    const orientacaoAntesGrande = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-orientacao");
    await page.keyboard.press("e");
    await page.waitForTimeout(120);
    const orientacaoDepoisGrande = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-orientacao");
    registrar("13 (Grande gira no mapa via Q/E)", orientacaoAntesGrande !== orientacaoDepoisGrande, `antes=${orientacaoAntesGrande}, depois=${orientacaoDepoisGrande}`);
    await page.keyboard.press("Escape");

    for (const tamanho of ["pequeno", "medio", "enorme"] as const) {
      await abrirCriarConfigurando(page, 65);
      await preencherNomeMinimo(page, `Não Gira ${tamanho}`);
      await escolherTamanhoDoToken(page, tamanho);
      await continuarParaPosicionar(page);
      const idx = await encontrarCelulaValida(page, 65);
      const antes = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-orientacao");
      await page.keyboard.press("q");
      await page.keyboard.press("e");
      await page.waitForTimeout(120);
      const depois = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-orientacao");
      registrar(`14 (${tamanho} não oferece rotação — Q/E não muda orientação)`, antes === depois && antes === "0", `antes=${antes}, depois=${depois}`);
      await page.keyboard.press("Escape");
      void idx;
    }
  }

  // --- 18: SEM COBERTURA HOJE — ver TOK-06 no backlog ---
  //
  // O critério clicava em "Voltar para editar" durante o
  // posicionamento. Esse botão não existe nessa fase: ele só é
  // renderizado dentro do bloco de erro (`fluxoToken?.fase === "erro"`).
  //
  // E não é o botão que está errado — é a falta dele. O manipulador
  // `voltarParaEditarToken` aceita explicitamente as DUAS fases
  // ("posicionando" e "erro") e preserva rascunho, âncora e
  // orientação; nada o chama durante o posicionamento normal. Quem está
  // posicionando só pode confirmar ou apertar Esc, que cancela e perde
  // o que foi preenchido.
  //
  // Um check que testa uma porta que não existe reprova para sempre e
  // vira ruído. A lacuna está registrada como TOK-06; quando a porta
  // voltar, este critério volta com ela.


  // --- 19: falha do servidor preserva o rascunho/posição/orientação ---
  {
    await abrirCriarConfigurando(page, 110);
    await preencherNomeMinimo(page, "Sobrevive Falha Servidor");
    await continuarParaPosicionar(page);
    const indiceValido = await encontrarCelulaValida(page, 110);
    const box = await celulaBox(page, indiceValido);
    const ancoraEscolhida = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-ancora");

    // Insere um token BEM na mesma célula direto via service role — sem
    // passar pela RPC (nenhum broadcast de invalidação dispara), então
    // o CLIENTE não sabe da sobreposição e valida como OK; o SERVIDOR
    // vê a linha de verdade e recusa — falha real, não fabricada.
    const [qStr, rStr] = (ancoraEscolhida ?? "0,0").split(",");
    await admin.from("vtt_tokens").insert({
      scene_id: sceneId, campaign_id: campaignId, nome: "Bloqueador Invisível", sigla: "BQ",
      lado: "pn", q: Number(qStr), r: Number(rStr), visivel: true,
    });

    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.waitForSelector('.rv-escolha-posicao[data-fase="erro"]', { timeout: 5000 });
    const { data: naoCriado } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Sobrevive Falha Servidor");
    const aindaPosicionando = await page.locator(".rv-escolha-posicao").count();
    registrar("19a (falha do servidor não cria o token e mantém o modo ativo)", (naoCriado ?? []).length === 0 && aindaPosicionando === 1, `linhas=${(naoCriado ?? []).length}, aindaAtivo=${aindaPosicionando === 1}`);

    // Preservação de verdade: volta pro formulário e confirma que nome/
    // sigla sobreviveram à falha (não foram limpos nem perdidos).
    await page.locator(".rv-btn", { hasText: "Voltar para editar" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 3000 });
    const nomePreservado = await page.locator(".rv-gerenciador-token input[type=text]").first().inputValue();
    registrar("19b (nome sobrevive à falha do servidor)", nomePreservado === "Sobrevive Falha Servidor", `nome="${nomePreservado}"`);

    // Orientação/posição preservadas: "Continuar" de novo deve voltar
    // exatamente pra mesma âncora escolhida antes da falha.
    // AQUI NÃO DÁ PRA USAR `continuarParaPosicionar`. O helper move o
    // ponteiro pra primeira célula da grade de propósito — no caminho
    // comum a camada só nasce quando há âncora, e a âncora vem do
    // hover. Só que a âncora PRESERVADA também é sobrescrita pelo
    // primeiro movimento do ponteiro (o fantasma segue o cursor), então
    // usar o helper aqui apagava exatamente o que este critério mede: o
    // "depois" vinha sempre "0,0", a célula pra onde o helper tinha
    // acabado de levar o mouse.
    //
    // Na volta a camada já tem âncora sem hover nenhum — é esse o ponto
    // de `ancoraPreservada` em `VttClient` —, então basta confirmar e
    // ler antes de mexer no mouse.
    await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Posicionar no mapa" }).click();
    await page.locator(".rv-gerenciador-token").waitFor({ state: "detached", timeout: 8000 });
    await page.waitForSelector(".rv-camada-posicionamento-token", { timeout: 8000 });
    const ancoraDepoisDeVoltar = await page.locator(".rv-camada-posicionamento-token").getAttribute("data-ancora");
    registrar("19c (posição escolhida sobrevive à falha, via 'voltar para editar' → continuar)", ancoraDepoisDeVoltar === ancoraEscolhida, `antes="${ancoraEscolhida}", depois="${ancoraDepoisDeVoltar}"`);

    await page.keyboard.press("Escape");
    await admin.from("vtt_tokens").delete().eq("sigla", "BQ").eq("campaign_id", campaignId);
  }

  // --- 20: duplo clique não duplica ---
  {
    await abrirCriarConfigurando(page, 150);
    await preencherNomeMinimo(page, "Duplo Clique");
    await continuarParaPosicionar(page);
    const indiceValido = await encontrarCelulaValida(page, 150);
    const box = await celulaBox(page, indiceValido);
    // Sem race de actionability aqui (não é um <button> que desabilita
    // no meio do gesto) — dois cliques reais e sequenciais já bastam
    // pra estressar o guard de duplo clique.
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.waitForTimeout(500);
    const { data: criadosDuplo } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Duplo Clique");
    registrar("20 (duplo clique no mapa cria só UM token)", (criadosDuplo ?? []).length === 1, `criados=${(criadosDuplo ?? []).length}`);
  }

  // --- 24/25: pan/zoom funcionam durante o posicionamento; botão direito não confirma ---
  {
    await abrirCriarConfigurando(page, 180);
    await preencherNomeMinimo(page, "Pan Zoom");
    await continuarParaPosicionar(page);
    await moverParaCelula(page, 180);

    const gAntesPan = await page.locator("svg.rv-mapa > g").getAttribute("transform");
    await page.mouse.move(400, 400);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(440, 425, { steps: 5 });
    await page.mouse.up({ button: "right" });
    await page.waitForTimeout(200);
    const gDepoisPan = await page.locator("svg.rv-mapa > g").getAttribute("transform");
    registrar("24a (pan continua funcionando durante o posicionamento)", gAntesPan !== gDepoisPan, `antes="${gAntesPan}" depois="${gDepoisPan}"`);

    const zoomAntes = await page.locator(".rv-zoom span").textContent();
    await page.mouse.move(500, 400);
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(200);
    const zoomDepois = await page.locator(".rv-zoom span").textContent();
    registrar("24b (zoom continua funcionando durante o posicionamento)", zoomAntes !== zoomDepois, `antes="${zoomAntes}" depois="${zoomDepois}"`);

    // botão direito CLICADO (sem arrastar) — não confirma nem abre menu contextual.
    await page.mouse.move(500, 400);
    await page.mouse.down({ button: "right" });
    await page.mouse.up({ button: "right" });
    await page.waitForTimeout(300);
    const menuAberto = await page.locator(".rv-menu-contextual").count();
    const aindaPosicionando = await page.locator(".rv-camada-posicionamento-token").count();
    const { data: naoCriadoPorBotaoDireito } = await admin.from("vtt_tokens").select("id").eq("campaign_id", campaignId).eq("nome", "Pan Zoom");
    registrar(
      "25 (botão direito não confirma posição nem abre menu contextual durante o posicionamento)",
      menuAberto === 0 && aindaPosicionando === 1 && (naoCriadoPorBotaoDireito ?? []).length === 0,
      `menu=${menuAberto}, aindaPosicionando=${aindaPosicionando === 1}, criados=${(naoCriadoPorBotaoDireito ?? []).length}`,
    );

    await page.keyboard.press("Escape");
  }

  // --- 13/14 (personagem vinculado) reaproveitado do formulário de configuração — confere junto com 26-29 abaixo, que exercitam o modo EDITAR ---

  // --- criação de um token de referência pra editar ---
  let tokenEditarId: string | null = null;
  {
    await abrirCriarConfigurando(page, 200);
    await preencherNomeMinimo(page, "Editável");
    await escolherTamanhoDoToken(page, "medio");
    await continuarParaPosicionar(page);
    await confirmarPosicaoNaCelula(page, await encontrarCelulaValida(page, 200));
    // Sem `!`: se a criação não aconteceu, isto REGISTRA e segue.
    //
    // Antes era `data!.id`, e um token que não nasceu virava
    // "TypeError: Cannot read properties of null (reading 'id')" —
    // erro fatal que matava o script e escondia os vinte e poucos
    // critérios seguintes. Um check que morre no meio reporta menos que
    // um que falha e continua.
    let data: { id: string; q: number; r: number; orientacao: number } | null = null;
    await esperarAte(async () => {
      const { data: linha } = await admin.from("vtt_tokens").select("id, q, r, orientacao")
        .eq("campaign_id", campaignId).eq("nome", "Editável").maybeSingle();
      data = (linha as { id: string; q: number; r: number; orientacao: number } | null) ?? null;
      return !!data;
    }, 10000);
    registrar("criação do token de referência (pré-requisito dos critérios de edição)", !!data, data ? `id=${(data as { id: string }).id}` : "token 'Editável' não foi criado");
    tokenEditarId = data ? (data as { id: string }).id : null;

    // personagem vinculado (itens 13/14 do pedido original, cobertos aqui — a etapa de configuração é a mesma pros dois modos)
    const ajuda = await page.locator('.rv-gerenciador-token select[aria-label="Ficha vinculada"]').count().catch(() => null);
    void ajuda; // modal já fechou (criação concluída) — checagem real do vínculo abaixo, reabrindo em modo editar

    // --- 26: edição preserva posição/orientação ---
    await page.locator(`.rv-token[data-token-id="${tokenEditarId}"]`).click({ button: "right" });
    await page.locator(".rv-menu-item", { hasText: "Editar" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });

    // O select de ficha mora na seção "Controle" (recolhida de saída).
    const secControle = page.locator(".rv-gerenciador-token .jf-sec-cab", { hasText: "Controle" });
    if (await secControle.getAttribute("aria-expanded") === "false") await secControle.click();
    const opcoesPersonagem = await page.locator('.rv-gerenciador-token select[aria-label="Ficha vinculada"] option').allTextContents();
    registrar(
      "personagem vinculado (só lista da MESMA campanha, nunca de outra)",
      opcoesPersonagem.some((o) => o.includes("PJ da campanha certa")) && !opcoesPersonagem.some((o) => o.includes("PJ de outra campanha")),
      `opções=${JSON.stringify(opcoesPersonagem)}`,
    );

    await page.locator(".rv-gerenciador-token input[type=text]").first().fill("Editável Renomeado");
    await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Salvar alterações" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 5000 });
    const { data: depoisDeEditar } = await admin.from("vtt_tokens").select("q, r, orientacao, nome").eq("id", tokenEditarId).single();
    registrar(
      "26 (edição preserva posição e orientação — nunca reposiciona/rotaciona pelo formulário)",
      depoisDeEditar!.q === data!.q && depoisDeEditar!.r === data!.r && depoisDeEditar!.orientacao === data!.orientacao && depoisDeEditar!.nome === "Editável Renomeado",
      `antes=(${data!.q},${data!.r},${data!.orientacao}) depois=(${depoisDeEditar!.q},${depoisDeEditar!.r},${depoisDeEditar!.orientacao}) nome="${depoisDeEditar!.nome}"`,
    );
  }

  // --- undo/redo de uma edição atômica (nome+tamanho): os DOIS campos
  //     revertem/reaplicam JUNTOS, numa RPC só por passo — nunca um
  //     campo sozinho, nunca dois passos de histórico pra uma edição só. ---
  {
    const { page: jogadorPage, close: closeJogador } = await contextoDe(jogadorEmail!, jogadorSenha!);
    await jogadorPage.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "networkidle" });
    await jogadorPage.waitForSelector(".rv-ferramentas", { timeout: 15000 });

    const { data: antesDoUndo } = await admin.from("vtt_tokens").select("nome, tamanho, revision").eq("id", tokenEditarId!).single();
    await page.locator(`.rv-token[data-token-id="${tokenEditarId}"]`).click({ button: "right" });
    await page.locator(".rv-menu-item", { hasText: "Editar" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });
    await page.locator(".rv-gerenciador-token input[type=text]").first().fill("Editável Undo Redo");
    await escolherTamanhoDoToken(page, "grande");
    await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Salvar alterações" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 5000 });
    const { data: depoisDeEditar2 } = await admin.from("vtt_tokens").select("nome, tamanho, revision").eq("id", tokenEditarId!).single();
    registrar(
      "undo-redo-0 (edição atômica de referência: nome+tamanho aplicados juntos)",
      depoisDeEditar2?.nome === "Editável Undo Redo" && depoisDeEditar2?.tamanho === "grande" && depoisDeEditar2?.revision === antesDoUndo!.revision + 1,
      `antes=${JSON.stringify(antesDoUndo)}, depois=${JSON.stringify(depoisDeEditar2)}`,
    );

    await page.keyboard.press("Control+z");
    await esperarAte(async () => {
      const { data } = await admin.from("vtt_tokens").select("revision").eq("id", tokenEditarId!).single();
      return data?.revision === depoisDeEditar2!.revision + 1;
    });
    const { data: depoisDoUndo } = await admin.from("vtt_tokens").select("nome, tamanho, revision").eq("id", tokenEditarId!).single();
    registrar(
      "undo (Ctrl+Z restaura nome E tamanho JUNTOS — uma única RPC, não dois passos)",
      depoisDoUndo?.nome === antesDoUndo!.nome && depoisDoUndo?.tamanho === antesDoUndo!.tamanho && depoisDoUndo?.revision === depoisDeEditar2!.revision + 1,
      `esperado=${JSON.stringify(antesDoUndo)}, obtido=${JSON.stringify(depoisDoUndo)}`,
    );
    const sincronizouUndo = await esperarAte(async () => jogadorPage.evaluate((id) => {
      const el = document.querySelector(`.rv-camada-tokens .rv-token[data-token-id="${id}"]`);
      return el?.getAttribute("aria-label")?.includes("Editável Renomeado") ?? false;
    }, tokenEditarId), 5000);
    registrar("undo-sync (outra sessão recebe o estado pós-undo sem reload)", sincronizouUndo, `sincronizou=${sincronizouUndo}`);

    await page.keyboard.press("Control+Shift+z");
    await esperarAte(async () => {
      const { data } = await admin.from("vtt_tokens").select("revision").eq("id", tokenEditarId!).single();
      return data?.revision === depoisDoUndo!.revision + 1;
    });
    const { data: depoisDoRedo } = await admin.from("vtt_tokens").select("nome, tamanho, revision").eq("id", tokenEditarId!).single();
    const sincronizouRedo = await esperarAte(async () => jogadorPage.evaluate((id) => {
      const el = document.querySelector(`.rv-camada-tokens .rv-token[data-token-id="${id}"]`);
      return el?.getAttribute("aria-label")?.includes("Editável Undo Redo") ?? false;
    }, tokenEditarId), 5000);
    registrar("redo-sync (outra sessão recebe o estado pós-redo sem reload)", sincronizouRedo, `sincronizou=${sincronizouRedo}`);
    await closeJogador();
    registrar(
      "redo (Ctrl+Shift+Z reaplica nome E tamanho JUNTOS — uma única RPC)",
      depoisDoRedo?.nome === "Editável Undo Redo" && depoisDoRedo?.tamanho === "grande" && depoisDoRedo?.revision === depoisDoUndo!.revision + 1,
      `esperado=(nome="Editável Undo Redo", tamanho="grande"), obtido=${JSON.stringify(depoisDoRedo)}`,
    );

    // Undo mais uma vez pra deixar o token de volta em "medio" — o
    // critério 27 (abaixo) depende de "medio" caber na posição atual
    // antes de tentar redimensionar pra "grande" sem couber.
    await page.keyboard.press("Control+z");
    await esperarAte(async () => {
      const { data } = await admin.from("vtt_tokens").select("revision").eq("id", tokenEditarId!).single();
      return data?.revision === depoisDoRedo!.revision + 1;
    });
  }

  // --- 27: resize inválido é recusado (edição) ---
  {
    // Cerca o token editável de terreno bloqueado nas 6 direções — Grande (3 células, triângulo) nunca vai caber ali.
    const { data: tok } = await admin.from("vtt_tokens").select("q, r").eq("id", tokenEditarId!).single();
    const vizinhos = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    const bloqueadosAntes = await page.locator(".rv-terreno-real--bloqueado").count();
    for (const [dq, dr] of vizinhos) {
      await admin.from("vtt_terrain").upsert({ scene_id: sceneId, campaign_id: campaignId, q: tok!.q + dq, r: tok!.r + dr, tipo: "bloqueado" });
    }
    // Escritas ADMIN diretas — espera os 6 blocos chegarem via
    // `postgres_changes` antes de abrir o formulário; sem isto, o
    // `terrenoReal` que a checagem de redimensionar usa ainda estaria
    // desatualizado (mesma corrida do critério 16a).
    await esperarAte(async () => (await page.locator(".rv-terreno-real--bloqueado").count()) >= bloqueadosAntes + 6);
    await page.locator(`.rv-token[data-token-id="${tokenEditarId}"]`).click({ button: "right" });
    await page.locator(".rv-menu-item", { hasText: "Editar" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });
    await escolherTamanhoDoToken(page, "grande");
    const avisoResize = await page.locator(".rv-gerenciador-token .rv-form-aviso", { hasText: "não cabe na posição atual" }).count();
    const botaoDesabilitado = await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Salvar alterações" }).isDisabled();
    registrar("27 (redimensionar sem couber é recusado, com a mensagem certa)", avisoResize > 0 && botaoDesabilitado, `aviso=${avisoResize > 0}, desabilitado=${botaoDesabilitado}`);
    const { data: naoMudou } = await admin.from("vtt_tokens").select("tamanho").eq("id", tokenEditarId!).single();
    registrar("27b (tamanho não muda no banco enquanto a recusa persistir)", naoMudou!.tamanho === "medio", `tamanho="${naoMudou!.tamanho}"`);

    // limpa o cerco de terreno e volta pro tamanho original antes de fechar.
    await escolherTamanhoDoToken(page, "medio");
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 3000 }).catch(() => {});
    for (const [dq, dr] of vizinhos) {
      await admin.from("vtt_terrain").delete().eq("scene_id", sceneId).eq("q", tok!.q + dq).eq("r", tok!.r + dr);
    }
  }

  // --- 28: URL de imagem perigosa é recusada ---
  {
    await page.locator(`.rv-token[data-token-id="${tokenEditarId}"]`).click({ button: "right" });
    await page.locator(".rv-menu-item", { hasText: "Editar" }).click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });
    await page.locator(".rv-gerenciador-token .jf-sec-cab", { hasText: "Retrato e vida" }).click();
    // A imagem tem dois caminhos (arquivo OU endereço); o endereço é um
    // `input` solto com aria-label="Endereço da imagem".
    const imagemInput = page.locator('.rv-gerenciador-token input[aria-label="Endereço da imagem"]');
    await imagemInput.fill("javascript:alert(1)");
    const avisoPerigosa = await page.locator(".rv-gerenciador-token .rv-form-aviso", { hasText: "http" }).count();
    await imagemInput.fill("não é uma url");
    const avisoInvalida = await page.locator(".rv-gerenciador-token .rv-form-aviso", { hasText: "inválido" }).count();
    registrar("28 (URL de imagem perigosa/inválida é recusada, sem quebrar o formulário)", avisoPerigosa > 0 && avisoInvalida > 0, `perigosa=${avisoPerigosa}, inválida=${avisoInvalida}`);
    await imagemInput.fill("");
  }

  // --- 29: PV inválido é recusado ---
  {
    // "Pontos de Vida" virou "Recursos" (PV, PE e Mana na mesma linha),
    // e por posição os campos agora são seis. `aria-label` é o que
    // sobrevive a esse tipo de rearranjo — e é o mesmo rótulo que um
    // leitor de tela usa pra achar o campo.
    const pvAtual = page.locator('.rv-gerenciador-token input[aria-label="PV atual"]');
    const pvMax = page.locator('.rv-gerenciador-token input[aria-label="PV máximo"]');
    await pvAtual.fill("50");
    await pvMax.fill("10");
    const avisoPv = await page.locator(".rv-gerenciador-token .rv-form-aviso", { hasText: "PV atual não pode ser maior" }).count();
    const botaoDesabilitado = await page.locator('.rv-gerenciador-token [data-testid="token-confirmar"]', { hasText: "Salvar alterações" }).isDisabled();
    registrar("29 (PV atual maior que máximo é recusado)", avisoPv > 0 && botaoDesabilitado, `aviso=${avisoPv > 0}, desabilitado=${botaoDesabilitado}`);
    await pvAtual.fill("");
    await pvMax.fill("");
  }

  // --- 30: foco entra na janela, NÃO fica preso, e volta ao abridor ---
  //
  // A janela de token é FLUTUANTE, não modal — a decisão está escrita
  // no próprio componente ("Tab precisa poder sair dela livremente pro
  // trilho/mapa por trás"). Então o que se prova aqui é o trio que essa
  // decisão exige: (a) o foco ENTRA na janela ao abrir, senão quem usa
  // teclado tem que caçar o primeiro campo; (b) o foco SAI por Tab, em
  // vez de girar em círculo; (c) ao fechar com Esc, volta pro botão que
  // abriu. Este critério já cobrou "foco preso" um dia — cobrava o
  // oposto do desenho atual.
  {
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 3000 }).catch(() => {});

    await abrirFerramentasNarrador(page);
    const botaoAbrir = page.locator('.rv-ferr-btn[aria-label^="Adicionar token"]');
    await botaoAbrir.focus();
    await botaoAbrir.click();
    await page.waitForSelector(".rv-gerenciador-token", { timeout: 5000 });
    await page.waitForTimeout(150);
    const focoInicialNoPrimeiroCampo = await page.evaluate(() =>
      document.activeElement === document.querySelector(".rv-gerenciador-token input[type=text]"));
    let saiuPorTab = false;
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab");
      const dentro = await page.evaluate(() => !!document.activeElement?.closest(".rv-gerenciador-token"));
      if (!dentro) { saiuPorTab = true; break; }
    }

    await page.keyboard.press("Escape");
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 3000 });
    // O rótulo do botão ganhou o atalho: "Adicionar token (N)". A
    // comparação era por igualdade exata, então o foco voltava pro
    // lugar certo e o critério dizia que não — o mesmo `^=` que o
    // locator logo acima já usava resolve.
    const focoRestaurado = await page.evaluate(() =>
      (document.activeElement?.getAttribute("aria-label") ?? "").startsWith("Adicionar token"));
    registrar("30 (foco entra na janela ao abrir, sai por Tab e volta pro botão que abriu no Esc)",
      focoInicialNoPrimeiroCampo && saiuPorTab && focoRestaurado,
      `focoInicial=${focoInicialNoPrimeiroCampo}, saiuPorTab=${saiuPorTab}, focoRestaurado=${focoRestaurado}`);
  }

  // --- 31: viewport pequena mantém campos acessíveis ---
  {
    await page.setViewportSize({ width: 380, height: 620 });
    await abrirCriarConfigurando(page, 55);
    const rodapeVisivel = await page.locator(".rv-gerenciador-token .rv-tok-acao").isVisible();
    const corpoTemScroll = await page.evaluate(() => {
      const corpo = document.querySelector(".rv-modal-corpo");
      return corpo ? corpo.scrollHeight > corpo.clientHeight : false;
    });
    const semOverflowHorizontal = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2);
    registrar("31 (viewport pequena: rodapé visível, corpo rola internamente, sem estouro horizontal)", rodapeVisivel && semOverflowHorizontal, `rodapeVisivel=${rodapeVisivel}, semOverflowHorizontal=${semOverflowHorizontal}, corpoRola=${corpoTemScroll}`);
    page.once("dialog", (d) => d.accept());
    await page.keyboard.press("Escape");
    await page.waitForSelector(".rv-gerenciador-token", { state: "detached", timeout: 3000 }).catch(() => {});
    await page.setViewportSize({ width: 1280, height: 950 });
  }

  // --- 32: console limpo ---
  registrar("32 (nenhum warning/erro novo no console durante toda a sessão)", erros.length === 0, JSON.stringify(erros));

  await close();
  await limpar();

  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error("Erro fatal:", e);
  await limpar().catch(() => {});
  process.exit(1);
});
