/** Rajada na janela Atacar: escolher disparos, gastar munição, –1 por distância e dano somado no chat. */
import { BASE_URL } from "../../scripts/dev/authSession";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";
import { expandirPainelDaSessao, recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!, FOTOS = process.env.FOTOS;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), personagem = randomUUID(), ator = randomUUID(), longe = randomUUID(), perto = randomUUID();
let usuario: string | null = null, pagina: Page | null = null;
const browser = await chromium.launch({ headless: true, args: process.platform === "darwin" ? ["--use-angle=metal"] : [] }) /* dados 3D na placa: por software a física leva mais de 20 s */;
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
const arma = (id: string, itemSlug: string, itemNome: string, municaoAtual: number) =>
  ({ id, itemSlug, itemNome, categoria: "arma", quantidade: 1, estado: "empunhado", municaoAtual });
try {
  const email = `rajada-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const novo = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "Narrador QA" } });
  if (novo.error) throw novo.error;
  usuario = novo.data.user!.id;
  const cliente = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const sess = await cliente.auth.signInWithPassword({ email, password });
  if (sess.error) throw sess.error;
  await db(admin.from("campaigns").insert({ id: campanha, name: "zz_e2e_rajada", owner_id: usuario }));
  await db(admin.from("characters").insert({ id: personagem, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: usuario,
    payload: personagemV12("Raven QA", { inventario: [
      arma("w-metra", "armas_metralhadora", "Metralhadora", 80),
      arma("w-cry", "armas_dl_8_cry_havoc_pistola_automatica", "DL-8 Cry Havoc (Pistola automática)", 18),
      arma("w-pouca", "armas_metralhadora", "Metralhadora com pouca", 14),
      arma("w-uma", "armas_metralhadora", "Metralhadora no fim", 9),
      arma("w-nada", "armas_metralhadora", "Metralhadora sem um disparo", 4),
    ] }) }));
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 980 }, deviceScaleFactor: FOTOS ? 2 : 1 });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: sess.data.session!.access_token, refresh_token: sess.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  const p = await ctx.newPage();
  const erros: string[] = [];
  pagina = p;
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(`${BASE_URL}/mesas/${campanha}`, { waitUntil: "domcontentloaded" });
  await p.waitForSelector(".rv-ferramentas", { timeout: 60000 });
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id;
  for (const [id, nome, q, character_id] of [[ator, "Raven QA", 0, personagem], [longe, "Longe QA", 8, null], [perto, "Perto QA", -5, null]] as const)
    await db(admin.from("vtt_tokens").insert({ id, scene_id: cena, campaign_id: campanha, nome, sigla: nome.slice(0, 2), q, r: 0, visivel: true, character_id }));
  // Marcar alvo pelo mapa é do check-vtt-targets; aqui os alvos já entram marcados.
  for (const id of [longe, perto]) await db(cliente.rpc("set_vtt_target", { p_scene_id: cena, p_token_id: id, p_selected: true }));
  await p.reload({ waitUntil: "domcontentloaded" });
  const abrirMenu = async (id: string) => {
    const disco = p.locator(`.rv-token[data-token-id="${id}"] [data-token-disco]`);
    const b = (await disco.boundingBox())!;
    await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
  };
  for (const id of [longe, perto]) await p.locator(`.rv-token[data-token-id="${id}"] .rv-token-alvo`).waitFor({ state: "attached", timeout: 30000 });
  await p.waitForTimeout(800); // a câmera assenta

  const painel = p.getByTestId("token-acao-painel"), gaveta = p.getByTestId("token-acao-rajada"), chave = p.getByTestId("token-acao-rajada-chave");
  const abrir = async () => {
    await abrirMenu(ator);
    await p.getByTestId("combate-cartao").getByRole("button", { name: /^Ações rápidas/ }).click();
    await p.getByTestId("token-acoes-radial").getByRole("button", { name: "Atacar", exact: true }).click();
    await painel.waitFor({ timeout: 30000 });
  };
  const alternar = () => gaveta.getByText("Rajada", { exact: true }).click();
  const texto = async () => (await painel.innerText()).replace(/\s+/g, " ");
  const tem = async (re: RegExp, oque: string) => { assert.match(await texto(), re, oque); console.log(`ok - ${oque}`); };
  const foto = async (nome: string) => { if (FOTOS) { await p.waitForTimeout(250); await painel.screenshot({ path: `${FOTOS}/${nome}.png` }); } };
  const mirar = (nome: string) => painel.getByRole("button", { name: new RegExp(nome) }).click();
  // Confirmar já rola: a janela de ação some e nenhuma janela de rolagem aparece.
  const rolou = async () => {
    await painel.waitFor({ state: "detached", timeout: 20000 });
    assert.equal(await p.getByRole("button", { name: /^Rolar ?1d10/i }).count(), 0, "confirmar não abre a janela de rolagem");
  };
  const declarados = async (n: number) => {
    for (let i = 0; i < 100; i++) {
      const r = await admin.from("table_logs").select("payload").eq("campaign_id", campanha).eq("type", "attack_declared").order("created_at");
      if ((r.data?.length ?? 0) >= n) return r.data![n - 1].payload as Record<string, unknown>;
      await p.waitForTimeout(200);
    }
    throw new Error("ataque não chegou ao chat");
  };
  // Defesa 0 → sempre acerta; o atacante escolhe a região e rola o dano de todos os disparos.
  const rolarDano = async (n: number, dados: number, bonus: number) => {
    await p.getByLabel("Total da defesa").last().fill("0");
    await p.getByRole("button", { name: "Usar total" }).last().click();
    const passo = p.getByTestId("painel-feed-regiao").last();
    await passo.waitFor({ timeout: 20000 });
    await passo.getByRole("radio").first().click();
    await passo.getByRole("button", { name: /Rolar dano/ }).click();
    for (let i = 0; i < 100; i++) {
      const r = await admin.from("table_logs").select("payload").eq("campaign_id", campanha).eq("type", "attack_resolved").order("created_at");
      if ((r.data?.length ?? 0) >= n) {
        const d = r.data![n - 1].payload as { dadosDano: number[]; danoBrutoRolado: number; faixaMargem: string };
        assert.equal(d.dadosDano.length, dados + (d.faixaMargem === "critical" ? 1 : 0));
        assert.equal(d.danoBrutoRolado, d.dadosDano.slice(0, dados).reduce((a, b) => a + b, 0) + bonus);
        console.log(`ok - o dano rola ${dados} dados${bonus ? ` e soma +${bonus}` : ""}: ${d.dadosDano.join(", ")} → ${d.danoBrutoRolado}`);
        return;
      }
      await p.waitForTimeout(200);
    }
    throw new Error("dano não foi rolado");
  };
  const municaoNoBanco = async (id: string) => ((await admin.from("characters").select("payload").eq("id", personagem).single()).data!.payload.inventario as { id: string; municaoAtual: number }[]).find((i) => i.id === id)!.municaoAtual;

  // Metralhadora: X = 4, 5 balas por disparo.
  await abrir();
  assert(await painel.getByRole("button", { name: /sem um disparo/ }).isDisabled(), "4 balas não pagam um disparo de 5");
  await painel.getByRole("button", { name: /^Metralhadora 1d8|^Metralhadora\s*Bal/i }).first().click();
  await mirar("Longe QA");
  await tem(/Rajada até 4 disparos/i, "desligada: diz até quantos disparos");
  await tem(/1d8/i, "desligada: dano de um disparo");
  await foto("1-desligada");
  await alternar();
  await tem(/4d8.*−3 no teste.*Munição 80 → 60.*Confirmar rajada/i, "ligada: 4 disparos, –3 e 20 balas");
  await gaveta.getByRole("button", { name: "Um disparo a menos" }).click();
  await tem(/3d8.*−2 no teste.*Munição 80 → 65/i, "3 de 4: a quantidade é escolha de quem ataca");
  await foto("2-rajada");
  await mirar("Perto QA");
  await tem(/3d8.*À queima-roupa Munição/i, "alvo a 5 m: sem o –1");
  await mirar("Longe QA");
  await alternar();
  await tem(/1d8.*Confirmar ataque/i, "desligar volta ao disparo simples");
  await alternar();
  await tem(/3d8/i, "religar lembra a quantidade");
  // Ajustar abre a janela sem gastar; fechar volta para o ataque montado.
  await painel.getByRole("button", { name: "Ajustar rolagem" }).click();
  const janela = p.getByRole("button", { name: /^Rolar ?1d10/i }).last();
  await janela.waitFor({ timeout: 20000 });
  assert.equal(await painel.count(), 0);
  assert.equal(await municaoNoBanco("w-metra"), 80);
  await p.getByRole("button", { name: /^Fechar/ }).last().click();
  await painel.waitFor({ timeout: 10000 });
  await tem(/3d8.*Confirmar rajada/i, "fechar o ajuste volta ao ataque sem gastar nada");
  // Segurar carrega o lançamento; soltar rola.
  const largura = await painel.getByRole("button", { name: /Confirmar rajada/ }).evaluate((e) => (e as HTMLElement).offsetWidth);
  const b1 = (await painel.getByRole("button", { name: /Confirmar rajada/ }).boundingBox())!;
  await p.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(900);
  const carregando = painel.getByRole("button", { name: /Solte para lançar/ });
  assert.equal(await carregando.evaluate((e) => (e as HTMLElement).offsetWidth), largura, "o botão não muda de largura ao carregar");
  await foto("6-carregando");
  await p.mouse.up();
  await rolou();
  console.log("ok - segurar carrega, soltar rola direto");
  const a = await declarados(1);
  assert.deepEqual([a.disparos, a.danoFormula, a.modificadorAtaque], [3, "3d8", -2]);
  assert.equal(await municaoNoBanco("w-metra"), 65);
  assert.equal(await municaoNoBanco("w-pouca"), 14);
  console.log("ok - chat recebe 3d8 com –2 e a arma fica com 65 balas");
  // A mesa abre com o painel recolhido, e é nele que está o chat.
  await expandirPainelDaSessao(p);
  await p.getByTestId("painel-feed-ataque").first().waitFor({ timeout: 20000 });
  assert.match(await p.getByTestId("painel-feed-ataque").first().innerText(), /3d8 · rajada de 3/i);
  if (FOTOS) await p.getByTestId("painel-feed-ataque").first().screenshot({ path: `${FOTOS}/chat.png` });
  console.log("ok - o cartão do ataque diz que foi rajada de 3");
  await rolarDano(1, 3, 0);
  await p.waitForTimeout(900);
  await recolherPainelDaSessao(p);

  // Pouca munição: 14 balas pagam 2; 9 pagam 1.
  await abrir();
  await painel.getByRole("button", { name: /com pouca/ }).click();
  await alternar();
  await tem(/2d8.*Munição 14 → 4/i, "14 balas: no máximo 2 disparos");
  assert(await gaveta.getByRole("button", { name: "Um disparo a mais" }).isDisabled());
  await foto("4-pouca");
  await painel.getByRole("button", { name: "Trocar" }).click();
  await painel.getByRole("button", { name: /no fim/ }).click();
  await tem(/munição para 1 disparo/i, "9 balas: sem rajada");
  assert(await chave.isDisabled());
  await foto("5-uma");

  // Cry Havoc: X = 2 e Controle Deadlock até 10 m.
  await painel.getByRole("button", { name: "Trocar" }).click();
  await painel.getByRole("button", { name: /Cry Havoc/ }).click();
  await tem(/Confirmar ataque/i, "trocar de arma começa em disparo simples");
  await mirar("Longe QA");
  await alternar();
  await tem(/2d6\+2.*2 disparos.*Controle Deadlock Munição 18 → 16/i, "Controle Deadlock a 8 m: sem –1 e +2 de dano");
  await foto("3-cry-havoc");
  await gaveta.getByText("Controle Deadlock").hover();
  const balao = p.getByRole("tooltip", { includeHidden: true }).filter({ hasText: "até 10 m" });
  await p.waitForTimeout(250);
  assert.equal(await balao.count(), 0, "a dica espera o mouse parar, como as outras");
  await balao.waitFor({ timeout: 5000 });
  console.log("ok - a dica só abre depois da espera");
  await p.waitForTimeout(300);
  if (FOTOS) await p.screenshot({ path: `${FOTOS}/7-dica.png` });
  await p.mouse.move(5, 5);
  // Pelo ajuste: +1 no modificador, e a munição só sai ao rolar.
  await painel.getByRole("button", { name: "Ajustar rolagem" }).click();
  await p.getByRole("button", { name: "Aumentar modificador" }).click();
  await p.getByRole("button", { name: /^Rolar ?1d10/i }).last().click();
  const b = await declarados(2);
  assert.deepEqual([b.disparos, b.danoFormula, b.modificadorAtaque], [2, "2d6+2", 1]);
  assert.equal(await municaoNoBanco("w-cry"), 16);
  await expandirPainelDaSessao(p);
  console.log("ok - Cry Havoc pelo ajuste (+1) chega ao chat com 2d6+2, sem –1, e gasta 2 balas");
  await rolarDano(2, 2, 2);
  assert.deepEqual(erros, []);
  console.log("PASSOU: rajada na janela Atacar");
} catch (e) {
  if (FOTOS) await pagina?.screenshot({ path: `${FOTOS}/falha.png` }).catch(() => {});
  throw e;
} finally {
  await browser.close();
  for (const t of ["table_logs", "vtt_tokens", "characters", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  if (usuario) await admin.auth.admin.deleteUser(usuario);
  console.log("Fixtures temporárias removidas.");
}
