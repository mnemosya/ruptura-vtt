/**
 * "Trazer existente" (aba Personagens do VTT) e entrada direta do
 * personagem sem campanha (migration 20261204150000).
 *
 * Um JOGADOR tem um personagem numa campanha que ele narra e outro sem
 * campanha. Na mesa de destino (narrada por outra conta) ele abre
 * "Adicionar personagem ▾ › Trazer existente", escolhe e traz a cópia:
 * o original fica onde estava, a cópia nasce no destino sob o controle
 * dele. Depois, o personagem sem campanha entra direto pela função nova.
 *
 * Uso: npx tsx tests/e2e/check-vtt-trazer-personagem.ts
 *      (precisa do `npm run dev` rodando). Screenshot em
 *      /tmp/... só se TRAZER_SHOT apontar um caminho.
 */

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { expandirPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { limparCampanhasDeTeste } from "../../scripts/dev/limparCampanhaDeTeste";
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

let passou = 0;
let falhou = 0;
function criterio(nome: string, ok: boolean, detalhe = "") {
  if (ok) { passou++; console.log(`  ok   ${nome}`); }
  else { falhou++; console.log(`  FALHA ${nome}${detalhe ? ` — ${detalhe}` : ""}`); }
}

const criados = { usuarios: [] as string[], campanhas: [] as string[] };
/** Personagens e arquivos que a limpeza por campanha não alcança (Nix solto, buckets). */
const personagens: string[] = [];
const objetos: [string, string][] = [];

async function criarConta(papel: string, senha: string) {
  const email = `check-trazer-${papel}-${Date.now()}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { display_name: papel },
  });
  if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
  criados.usuarios.push(data.user.id);
  return { id: data.user.id, email };
}

async function main() {
  const senha = randomUUID();
  const narrador = await criarConta("narradora", senha);
  const jogador = await criarConta("jogador", senha);

  const destino = randomUUID();
  const origem = randomUUID();
  criados.campanhas.push(destino, origem);
  await admin.from("campaigns").insert([
    { id: destino, name: "Rastro de Cobalto", owner_id: narrador.id },
    { id: origem, name: "Cinzas de Varre", owner_id: jogador.id },
  ]);
  await admin.from("campaign_members").insert({ campaign_id: destino, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes")
    .insert({ campaign_id: destino, nome: "Doca", largura: 14, altura: 14 }).select("id").single();
  await admin.from("vtt_campaign_stage").insert({ campaign_id: destino, presented_scene_id: cena!.id, updated_by: narrador.id });

  const iara = randomUUID();
  const nix = randomUUID();
  const r1 = await admin.from("characters").insert([
    { id: iara, campaign_id: origem, owner_id: jogador.id, name: "Iara Voss", payload: personagemV12("Iara Voss") },
    { id: nix, campaign_id: null, owner_id: jogador.id, name: "Nix", payload: personagemV12("Nix") },
  ]);
  if (r1.error) throw new Error(`Falha ao criar personagens: ${r1.error.message}`);

  // Avatares: Iara com imagem da biblioteca da origem; Nix com o avatar pessoal.
  const quadrado = (r: number, g: number, b: number) =>
    sharp({ create: { width: 64, height: 64, channels: 3, background: { r, g, b } } }).webp().toBuffer();
  const bytesIara = await quadrado(220, 60, 90);
  const sha = createHash("sha256").update(bytesIara).digest("hex");
  const caminhoIara = `${origem}/${sha}.webp`;
  const caminhoNix = `${jogador.id}/${nix}/${randomUUID()}.webp`;
  objetos.push(["vtt-imagens", caminhoIara], ["character-avatars", caminhoNix]);
  await admin.storage.from("vtt-imagens").upload(caminhoIara, bytesIara, { contentType: "image/webp" });
  await admin.storage.from("character-avatars").upload(caminhoNix, await quadrado(60, 200, 120), { contentType: "image/webp" });
  const { data: asset, error: erroAsset } = await admin.from("vtt_image_assets").insert({
    campaign_id: origem, storage_path: caminhoIara, sha256: sha, mime: "image/webp", bytes: bytesIara.length,
    width_px: 64, height_px: 64, estado: "ready", uploaded_by: jogador.id,
  }).select("id").single();
  if (erroAsset) throw new Error(`Falha ao criar a imagem: ${erroAsset.message}`);
  await admin.from("characters").update({ avatar_image_id: asset!.id }).eq("id", iara);
  await admin.from("characters").update({ avatar_path: caminhoNix }).eq("id", nix);
  personagens.push(iara, nix);

  const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: sessao } = await anon.auth.signInWithPassword({ email: jogador.email, password: senha });

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
  await ctx.addCookies([{
    name: "ruptura_auth",
    value: JSON.stringify({ access_token: sessao!.session!.access_token, refresh_token: sessao!.session!.refresh_token }),
    domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    expires: Math.floor(Date.now() / 1000) + 3600,
  }]);
  const page = await ctx.newPage();
  const errosConsole: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errosConsole.push(m.text().slice(0, 200)); });

  try {
    await page.goto(`${BASE_URL}/mesas/${destino}`, { waitUntil: "networkidle", timeout: 120000 });
    await expandirPainelDaSessao(page);
    await page.waitForSelector('[data-testid="painel-aba-personagens"]', { timeout: 30000 });
    // A cortina de entrada fica por cima até a mesa carregar.
    await page.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 30000 });
    await page.locator('[data-testid="painel-aba-personagens"]').click();
    await page.waitForSelector('[data-testid="painel-personagens-vazio"]', { timeout: 15000 });

    console.log("\n— Menu —");
    await page.locator('[data-testid="painel-personagens-vazio-criar"]').click();
    const itens = await page.locator('[data-testid="painel-personagens-vazio-criar-menu"] .rv-seletor-nome').allTextContents();
    criterio("o menu tem as três opções", itens.join("|") === "Forja de refratário|Em branco|Trazer existente", itens.join("|"));
    criterio("com o divisor antes de Trazer existente", (await page.locator(".rv-pn-menu-divisor").count()) === 1);
    await page.locator('[data-testid="painel-personagens-vazio-criar-trazer"]').click();

    console.log("\n— Janela —");
    const janela = page.locator('[data-testid="janela-trazer-personagem"]');
    await janela.waitFor({ timeout: 10000 });
    await page.waitForSelector('[data-testid="trazer-personagem-card"]', { timeout: 15000 });
    const nomes = await janela.locator(".rv-tp-nome").allTextContents();
    criterio("lista os dois personagens do jogador", nomes.length === 2 && nomes.includes("Iara Voss") && nomes.includes("Nix"), nomes.join("|"));
    const abas = await janela.locator(".rv-tp-aba").allTextContents();
    criterio("abas Todas, a campanha de origem e Sem campanha", abas.join("|") === "Todas2|Cinzas de Varre1|Sem campanha1", abas.join("|"));
    criterio("rodapé mostra o destino", (await janela.locator(".rv-tp-rota-destino").textContent()) === "Rastro de Cobalto");
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll<HTMLImageElement>(".rv-tp .rv-tp-avatar")];
      return imgs.length === 2 && imgs.every((i) => i.complete && i.naturalWidth > 0);
    }, null, { timeout: 15000 }).catch(() => {});
    const avatares = await janela.locator(".rv-tp-avatar").evaluateAll((els) =>
      (els as HTMLImageElement[]).map((i) => i.naturalWidth));
    criterio("os dois cards mostram o avatar (biblioteca e pessoal)", avatares.length === 2 && avatares.every((w) => w === 64), JSON.stringify(avatares));
    criterio("card com avatar não desenha a sigla", (await janela.locator(".rv-tp-sigla").count()) === 0);
    const caixa = await janela.boundingBox();
    criterio("janela no tamanho da prancheta (832×572)", !!caixa && Math.round(caixa.width) === 832 && Math.round(caixa.height) === 572, JSON.stringify(caixa));

    const busca = janela.locator('[data-testid="trazer-personagem-busca"]');
    criterio("a busca é a do painel e abre sem foco", await busca.evaluate((el) => el !== document.activeElement && el.classList.contains("rv-pn-busca-input")));
    await busca.fill("nix");
    criterio("a busca filtra pelo nome", (await janela.locator(".rv-tp-nome").allTextContents()).join("|") === "Nix");
    const linhasIara = await janela.locator(".rv-tp-card", { hasText: "Nix" }).locator(".rv-tp-classe").allInnerTexts();
    criterio("o card mostra classe e vertente com losango", linhasIara.length === 2 && (await janela.locator(".rv-tp-card").first().locator(".rv-tp-losango").count()) === 2, linhasIara.join("|"));
    await busca.fill("zzz");
    criterio("busca sem resultado avisa", (await janela.locator(".rv-tp-estado").textContent()) === "Nenhum personagem com esse nome.");
    await busca.fill("");

    await janela.locator(".rv-tp-aba", { hasText: "Cinzas de Varre" }).click();
    criterio("a aba filtra", (await janela.locator(".rv-tp-nome").allTextContents()).join("|") === "Iara Voss");
    const pressionadas = await janela.locator('.rv-tp-aba[aria-pressed="true"]').allTextContents();
    criterio("só a aba escolhida fica acesa", pressionadas.join("|") === "Cinzas de Varre1", pressionadas.join("|"));
    await page.waitForTimeout(400); // a cor troca com transição de 120ms
    const ranks = await janela.locator(".rv-tp-rank").allInnerTexts();
    criterio("o canto do card diz RANK e a letra", ranks.length > 0 && ranks.every((r) => /^RANK [A-Z]$/.test(r)), ranks.join("|"));
    const corTodas = await janela.locator(".rv-tp-aba").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    criterio("Todas apaga", corTodas !== "rgb(0, 212, 255)", corTodas);
    await janela.locator('[data-testid="trazer-personagem-card"]', { hasText: "Iara Voss" }).click();
    criterio("o rodapé mostra o avatar de quem foi escolhido", await janela.locator(".rv-tp-face img").evaluate((i) => (i as HTMLImageElement).naturalWidth === 64));
    if (process.env.TRAZER_SHOT) await page.screenshot({ path: process.env.TRAZER_SHOT });
    await janela.locator('[data-testid="trazer-personagem-confirmar"]').click();
    await janela.waitFor({ state: "detached", timeout: 15000 });

    console.log("\n— Cópia —");
    const { data: copias } = await admin.from("characters").select("id, name, owner_id").eq("campaign_id", destino);
    criterio("a cópia nasceu no destino", copias?.length === 1 && copias[0].name === "Iara Voss", JSON.stringify(copias));
    const { data: caraCopia } = await admin.from("characters").select("avatar_image_id").eq("id", copias?.[0]?.id ?? "").single();
    const { data: assetCopia } = caraCopia?.avatar_image_id
      ? await admin.from("vtt_image_assets").select("campaign_id, estado, storage_path").eq("id", caraCopia.avatar_image_id).single()
      : { data: null };
    if (assetCopia?.storage_path) objetos.push(["vtt-imagens", assetCopia.storage_path]);
    criterio("a cópia leva o avatar para a biblioteca do destino", assetCopia?.campaign_id === destino && assetCopia?.estado === "ready", JSON.stringify(assetCopia));
    const { data: original } = await admin.from("characters").select("campaign_id").eq("id", iara).single();
    criterio("o original continua na origem", original?.campaign_id === origem);
    const { data: controle } = await admin.from("character_controllers").select("user_id").eq("character_id", copias?.[0]?.id ?? "");
    criterio("o jogador controla a cópia", controle?.length === 1 && controle[0].user_id === jogador.id);
    await page.waitForSelector('[data-testid="painel-personagens-linha"]', { timeout: 15000 });
    const linhas = await page.locator('[data-testid="painel-personagens-linha"] .rv-pn-linha-nome').allTextContents();
    criterio("e aparece na aba Personagens", linhas.includes("Iara Voss"), linhas.join("|"));

    console.log("\n— Sem campanha entra direto —");
    const jogadorDb = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${sessao!.session!.access_token}` } },
    });
    const { error: erroEntrar } = await jogadorDb.rpc("entrar_personagem_na_campanha", { p_character_id: nix, p_campaign_id: destino });
    criterio("a função aceita", !erroEntrar, erroEntrar?.message);
    const { data: nixDepois } = await admin.from("characters").select("campaign_id, pending_campaign_id").eq("id", nix).single();
    criterio("Nix entrou sem pedido", nixDepois?.campaign_id === destino && nixDepois?.pending_campaign_id === null, JSON.stringify(nixDepois));

    criterio("sem erro no console", errosConsole.length === 0, errosConsole.join(" || "));
  } finally {
    await ctx.close().catch(() => {});
    await browser.close();
    // Antes da limpeza por campanha: Nix pode ter ficado solto, e sem dono depois que a conta sai.
    if (personagens.length) await admin.from("characters").delete().in("id", personagens);
    for (const [bucket, caminho] of objetos) await admin.storage.from(bucket).remove([caminho]);
    const { restos } = await limparCampanhasDeTeste(admin, { campanhas: criados.campanhas, usuarios: criados.usuarios });
    const { count: soltos } = await admin.from("characters").select("id", { count: "exact", head: true }).in("id", personagens.length ? personagens : [randomUUID()]);
    if (soltos) restos.push(`${soltos} personagem(ns) de teste ficaram`);
    criterio("Z (limpeza de fixtures)", restos.length === 0, restos.join("; "));
    console.log(`\n${passou} critérios ok, ${falhou} falhas`);
  }
  if (falhou > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
