/**
 * O ARSENAL 1.5 na mesa, com narrador e jogador ao mesmo tempo: a Rajada por
 * disparo, a Dispersão nos dois alcances, uma arma nova, uma renomeada e a compra.
 *
 * Uso: npx tsx tests/e2e/check-vtt-arsenal.ts   (FOTOS=<pasta> guarda telas; SO=rajada, dispersao, armas, modo, dividida ou mercado roda só essa parte; separe por vírgula)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local", quiet: true });
const env = (nome: string) => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345", PREFIXO = "zz_e2e_arsenal", FOTOS = process.env.FOTOS;

let falhou = 0;
const registrar = (oque: string, ok: boolean, detalhe: unknown = "") => { if (!ok) falhou++; console[ok ? "log" : "error"](`${ok ? "ok" : "FALHA"} - ${oque}: ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe)}`); };
const esperarAte = async (cond: () => Promise<boolean>, teto = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < teto) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

const usuarios: string[] = [], campaignId = randomUUID();
async function limpar() {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha ${campaignId} não foi apagada: ${error.message}`);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}

async function main() {
  const conta = async (papel: string) => {
    const email = `${PREFIXO}-${papel}-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
    if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
    usuarios.push(data.user.id);
    return { id: data.user.id, email };
  };
  const [narrador, jogador] = await Promise.all([conta("narrador"), conta("jogador")]);
  await certo(admin.from("campaigns").insert({ id: campaignId, name: PREFIXO, owner_id: narrador.id }));
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const sceneId = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" }));
  const arma = (itemSlug: string, itemNome: string, municaoAtual: number) => ({ id: randomUUID(), itemSlug: `armas_${itemSlug}`, itemNome, categoria: "arma", quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", municaoAtual });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) }));
    return id;
  };
  const corvoId = await ficha("Corvo", jogador.id, {
    atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, finesse: 3, luta: 3 }, recursos_atuais: { pv: 60 }, carteira: { aretz_informal: 9000, cdi: 0, cdi_craqueada: 0 },
    // O Arco foi comprado antes da troca de nome.
    inventario: [arma("metralhadora", "Metralhadora", 100), arma("dl_8_cry_havoc_pistola_automatica", "DL-8 Cry Havoc (Pistola automática)", 18), arma("escopeta_curta", "Escopeta curta", 6), arma("arco_curto", "Arco curto", 1), arma("arco_composto", "Arco Composto", 1), arma("facas_de_arremesso", "Facas de Arremesso", 0)],
  });
  await certo(admin.from("character_controllers").insert({ character_id: corvoId, campaign_id: campaignId, user_id: jogador.id }));
  // A 3, 8 e 12 m de quem atira. A mureta está colada na Sentinela, e no caminho dos outros dois.
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, r: 9 };
  const tokens = await certo(admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 3 }, { ...comum, character_id: null, nome: "Sentinela", sigla: "SE", lado: "pn", q: 6 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 11 }, { ...comum, character_id: null, nome: "Capanga", sigla: "CA", lado: "pn", q: 15 },
  ]).select("id, nome")) as { id: string; nome: string }[];
  const id = (nome: string) => tokens.find((x) => x.nome === nome)!.id;
  const mureta = (await certo(admin.from("vtt_objects").insert({ scene_id: sceneId, campaign_id: campaignId, nome: "Mureta", preset: "caixa", grau_cobertura: "parcial", categoria: "media", pd: 10, pd_max: 10 }).select("id").single()))!.id;
  await certo(admin.from("vtt_object_cells").insert({ object_id: mureta, scene_id: sceneId, q: 5, r: 9 }));

  const logs = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at")).data ?? []).map((l) => l.payload as Record<string, unknown>);
  const doCorvo = async () => (await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { carteira: { aretz_informal: number }; inventario: { itemSlug: string; itemNome: string; quantidade: number }[] };
  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), erros: string[] = [];
  let paginas: Page[] = [];
  try {
    const abrir = async (quem: string, email: string) => {
      const { data, error } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password: SENHA });
      if (error || !data.session) throw new Error(`Falha ao logar ${quem}: ${error?.message}`);
      const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
      await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
      const p = await contexto.newPage();
      p.on("pageerror", (e) => erros.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) erros.push(`${quem}: ${m.text().slice(0, 300)}`); });
      p.setDefaultTimeout(10000);
      await p.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
      await p.waitForSelector(".rv-ferramentas", { timeout: 60000 });
      await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
      return p;
    };
    const [n, j] = paginas = await Promise.all([abrir("narrador", narrador.email), abrir("jogador", jogador.email)]);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`), foto = async (nome: string, p: Page) => { if (FOTOS) { await p.waitForTimeout(350); await p.screenshot({ path: `${FOTOS}/${nome}.png` }); } };
    const cartao = t(j, "combate-cartao"), faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const texto = async (p = cartao) => (await p.innerText()).replace(/\s+/g, " ");

    const comecar = async () => {
      await n.keyboard.press("l"); await t(n, "combate-comecar").click();
      await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 });
      await n.waitForTimeout(600);
    };
    /** A vez volta a ser de Corvo, com os PA inteiros. */
    const vez = async () => { for (const nome of ["Sentinela", "Corvo"]) { await n.locator(`[data-testid="combate-placa-${id(nome)}"]`).click(); await n.waitForTimeout(900); } };
    const mirar = async (alvo: string, qual: RegExp) => {
      if (await cartao.count()) { await j.keyboard.press("Escape"); await j.keyboard.press("Escape"); await cartao.waitFor({ state: "detached" }); }
      const b = (await j.locator(`.rv-token[data-token-id="${id(alvo)}"]`).first().boundingBox())!;
      await j.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
      await cartao.waitFor();
      const nomes = await texto();
      await cartao.locator(".atk", { hasText: qual }).locator(".nm b").click();
      return nomes;
    };
    const rolar = async (p: Page, qual: string) => {
      const alvo = t(p, qual); await esperarAte(() => alvo.isEnabled());
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
    };
    /** Com +12, sempre acerta. Devolve o que o ataque gravou. */
    const atacar = async () => {
      const antes = (await logs("attack_declared")).length;
      await t(j, "combate-ajustar").click();
      for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
      await rolar(j, "combate-atacar");
      const t0 = Date.now();
      // Com a máquina ocupada, o dado da defesa leva mais de 25 s para parar.
      const chegou = await esperarAte(async () => (await faixa(j, "regiao").count()) > 0 && (await faixa(n, "regiao").count()) > 0, 60000);
      console.log(`   (ataque até a Região: ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      if (!chegou) throw new Error(`o ataque não chegou à Região: ${await faixa(j).innerText().catch(() => "sem faixa")}`);
      return (await logs("attack_declared"))[antes];
    };
    const recusar = async () => {
      if ((await faixa(n).getByRole("button", { name: "Recusar" }).count()) === 0) await t(n, "troca-corrigir").click();
      await faixa(n).getByRole("button", { name: "Recusar" }).click();
      await esperarAte(async () => (await faixa(n).count()) + (await faixa(j).count()) === 0);
    };
    const rolarDano = async () => {
      const antes = (await logs("attack_resolved")).length;
      await t(j, "troca-regiao-pernas").click(); await rolar(j, "troca-rolar-dano");
      await esperarAte(async () => (await logs("attack_resolved")).length > antes, 20000);
      const p = (await logs("attack_resolved"))[antes] as { dano: number; dadosDano: number[]; dadosExtras?: number[] }, dados = [...p.dadosDano, ...(p.dadosExtras ?? [])];
      await esperarAte(async () => (await logs("attack_damage_applied")).length > antes && (await faixa(j).count()) + (await faixa(n).count()) === 0, 20000);
      return { dano: p.dano, dados, soma: dados.reduce((a, b) => a + b, 0) };
    };
    /** Quanto o texto do cartão diz que a Rajada custa. */
    const custo = async () => { const r = t(j, "combate-rajada-regra"); return (await r.count()) ? (await r.innerText()).replace(/\s+/g, " ").trim() : ""; };

    /** Muda a coluna de alguns tokens e reabre a mesa nas duas telas. */
    const por = async (onde: Record<string, number>) => {
      for (const [nome, q] of Object.entries(onde)) await certo(admin.from("vtt_tokens").update({ q }).eq("id", id(nome)).select("id"));
      await Promise.all([n, j].map(async (p) => { await p.reload({ waitUntil: "load", timeout: 90000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 60000 }); await p.waitForSelector(`[data-testid="combate-placa-${id("Corvo")}"]`, { timeout: 25000 }); }));
      await n.waitForTimeout(2500); await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    };
    /** Os últimos ataques gravados, por alvo: o total e o que veio da distância. */
    const porAlvo = async (n: number) => Object.fromEntries((await logs("attack_declared")).slice(-n).map((p) => [p.alvoNome as string, { total: p.totalAtaque as number, dado: (p.dadosAtaque as number[])[0], ajustes: (p.ajustesAtaque as { nome: string; valor: number }[]).filter((x) => x.nome !== "Ajuste" && x.nome !== "Ponto cego").map((x) => `${x.nome} ${x.valor}`).join(", ") }]));

    const PARTES: Record<string, () => Promise<void>> = {
      async rajada() {
        await vez();
        await mirar("Vigia", /Metralhadora/); await t(j, "combate-rajada").click();
        const custos = [await custo()];
        for (let i = 0; i < 2; i++) { await cartao.getByRole("button", { name: "Diminuir disparos" }).click(); custos.push(await custo()); }
        registrar("R1 (a 8 m, –1 por disparo além do primeiro: 4, 3 e 2)", /^[−–-]3/.test(custos[0]) && /^[−–-]2/.test(custos[1]) && /^[−–-]1/.test(custos[2]), custos);
        await cartao.getByRole("button", { name: "Aumentar disparos" }).click(); await foto("r1-longe", j);
        const longe = await atacar();
        registrar("R2 (três disparos gravam –2, 3d8 e o total com a desvantagem)", longe.disparos === 3 && longe.danoFormula === "3d8" && JSON.stringify(longe.ajustesAtaque).includes("-2"), { ajustes: longe.ajustesAtaque, parcelas: longe.parcelasAtaque, total: longe.totalAtaque, dano: longe.danoFormula });
        await foto("r2-faixa", j); await recusar();
        await mirar("Sentinela", /Metralhadora/); await t(j, "combate-rajada").click();
        registrar("R3 (a 3 m, sem desvantagem)", !/[−–-]\d/.test(await custo()), await custo());
        await mirar("Vigia", /Cry Havoc/); await t(j, "combate-rajada").click();
        registrar("R4 (Controle Deadlock a 8 m: sem desvantagem e +1 por disparo)", /Controle Deadlock/i.test(await custo()) && /2d6\+2/.test(await texto(t(j, "combate-dano"))), [await custo(), await texto(t(j, "combate-dano"))]);
        await foto("r4-deadlock", j);
        const cry = await atacar();
        registrar("R5 (e o ataque grava 2d6+2, sem desvantagem)", cry.danoFormula === "2d6+2" && !/"valor":-1/.test(JSON.stringify(cry.ajustesAtaque)), cry.ajustesAtaque);
        await recusar();
        await mirar("Capanga", /Cry Havoc/); await t(j, "combate-rajada").click();
        registrar("R6 (a 12 m, o Controle não vale: –1)", /^[−–-]1/.test(await custo()) && /2d6(?!\+)/.test(await texto(t(j, "combate-dano"))), [await custo(), await texto(t(j, "combate-dano"))]);
      },
      async dispersao() {
        await vez();
        await mirar("Sentinela", /Escopeta/);
        registrar("D1 (no alcance eficaz, nada de metade)", !/metade/i.test(await texto(t(j, "combate-dano"))), await texto(t(j, "combate-dano")));
        const perto = await atacar();
        await t(n, "troca-corrigir").click(); await faixa(n).getByRole("button", { name: "Ajustar rolagem" }).click();
        const grau = async () => { for (const g of [0, 1, 2, 3]) if ((await t(n, `troca-cobertura-${g}`).getAttribute("aria-pressed")) === "true") return g; return null; };
        const total = async () => (await logs("attack_defended")).at(-1)!.totalDefesa as number;
        const [nasceu, antes] = [await grau(), await total()];
        registrar("D2 (a cobertura parcial colada no alvo não conta)", perto.dispersao === "perto" && nasceu === 0, { dispersao: perto.dispersao, nasceu }); await foto("d2-sem-cobertura", n);
        await t(n, "troca-cobertura-1").click();
        registrar("D3 (o narrador recoloca, e a defesa sobe 1)", await esperarAte(async () => (await total()) === antes + 1 && (await grau()) === 1), [antes, await total()]); await foto("d3-recolocada", n);
        await t(n, "troca-corrigida").click();
        const d = await rolarDano();
        registrar("D4 (dano inteiro)", d.dano === d.soma, d);

        await vez();
        await mirar("Vigia", /Escopeta/);
        registrar("D5 (além dele, o cartão diz metade)", /metade ?Dispersão/i.test(await texto(t(j, "combate-dano"))), await texto(t(j, "combate-dano"))); await foto("d5-cartao", j);
        const longe = await atacar();
        registrar("D6 (a faixa também diz, antes de rolar)", longe.dispersao === "longe" && /metade pela Dispersão/i.test(await texto(faixa(j))), await texto(faixa(j))); await foto("d6-faixa", j);
        await t(n, "troca-corrigir").click(); await faixa(n).getByRole("button", { name: "Ajustar rolagem" }).click();
        registrar("D7 (longe, a cobertura do caminho vale)", (await grau()) === 1, `${await grau()}`);
        await t(n, "troca-corrigida").click();
        const m = await rolarDano();
        registrar("D8 (metade do dano, para baixo)", m.dano === Math.floor(m.soma / 2), m);
        await t(n, "painel-expandir").click(); const c = n.getByTestId("painel-feed-ataque").last(), conta = c.getByTestId("painel-feed-conta-do-dano"); await c.waitFor(); await esperarAte(async () => !/Aplicando|Aguardando/i.test(await texto(c))); await c.getByTestId("painel-cartao-expandir").click(); await conta.waitFor(); await foto("d8-chat", n);
        registrar("D9 (a conta no chat mostra a metade)", /Dispersão ?metade/i.test(await texto(conta)), await texto(conta));
        await recolherPainelDaSessao(n);
      },
      async armas() {
        await vez();
        const lista = await mirar("Vigia", /Arco Composto/i);
        registrar("A1 (quem comprou antes vê o nome novo)", /Arco Recurvo/i.test(lista) && !/Arco curto/i.test(lista), lista.slice(0, 260)); await foto("a1-nova", j);
        const nova = await atacar();
        registrar("A2 (arma nova: Arco Composto, 1d8 + Corpo)", /Arco Composto/i.test(String(nova.armaNome)) && nova.danoFormula === "1d8+3", [nova.armaNome, nova.danoFormula]);
        const d = await rolarDano();
        registrar("A3 (no crítico, a Precisão soma +2 dados no total)", d.dados.length === 3 && d.dano === d.soma + 3, d);
        await vez();
        await mirar("Capanga", /Arco Recurvo/i); // a Vigia pode ter saído Atordoada do crítico, sem defesa para corrigir
        const velha = await atacar();
        registrar("A4 (arma renomeada: Arco Recurvo, 1d6 + Corpo)", /Arco Recurvo/i.test(String(velha.armaNome)) && velha.danoFormula === "1d6+3", [velha.armaNome, velha.danoFormula]);
        await recusar();
      },
      async modo() {
        await por({ Sentinela: 4, Vigia: 11 }); await vez();
        const lista = await mirar("Sentinela", /Facas de Arremesso/), mao = t(j, "combate-modo-corpo_a_corpo"), solta = t(j, "combate-modo-arremesso");
        registrar("O1 (ao lado, a faca é uma linha só)", lista.match(/Facas de Arremesso/gi)?.length === 1 && !/, (arremesso|corpo a corpo)/i.test(lista), lista.slice(0, 300));
        const linha = () => texto(cartao.locator(".atw.on .atk"));
        registrar("O2 (abre no corpo a corpo: Luta, 1d4+3, sem Rajada)", (await mao.getAttribute("aria-pressed")) === "true" && /Arremesso \+6 /.test(await linha()) && !/Corpo|Luta/.test(await linha()) && /1d4\+3/.test(await linha()) && (await t(j, "combate-rajada").count()) === 0, await linha()); await foto("o2-mao", j);
        await solta.click();
        registrar("O3 (Arremesso: Pontaria, 1d6+3 e a Rajada)", (await solta.getAttribute("aria-pressed")) === "true" && /Arremesso \+6 /.test(await linha()) && !/Corpo|Pontaria/.test(await linha()) && /1d6\+3/.test(await linha()) && (await t(j, "combate-rajada").count()) === 1, await linha()); await foto("o3-arremesso", j);
        const longe = await atacar(); registrar("O4 (o servidor grava o arremesso)", longe.corpoACorpo === false && longe.projetil === true && longe.danoFormula === "1d6+3" && longe.periciaAtaque === "Pontaria", [longe.danoFormula, longe.periciaAtaque, longe.projetil]); await recusar();
        await vez(); await mirar("Sentinela", /Facas de Arremesso/); const perto = await atacar();
        registrar("O5 (e o corpo a corpo)", perto.corpoACorpo === true && perto.danoFormula === "1d4+3" && perto.periciaAtaque === "Luta", [perto.danoFormula, perto.periciaAtaque]); await recusar();
        await vez(); await mirar("Vigia", /Facas de Arremesso/);
        registrar("O6 (de longe, só o arremesso, sem os botões)", (await mao.count()) + (await solta.count()) === 0 && /1d6\+3/.test(await linha()), await linha()); await foto("o6-longe", j);
      },
      async dividida() {
        await por({ Vigia: 8, Capanga: 9 }); await vez();
        const dividir = async (qual: RegExp) => { await mirar("Vigia", qual); await t(j, "combate-rajada").click(); await cartao.locator(".rjd button", { hasText: "Capanga" }).click(); return (await cartao.locator(".rjl").allInnerTexts()).map((x) => x.replace(/\s+/g, " ")); };
        const linhas = await dividir(/Metralhadora/); await foto("v1-cartao", j);
        registrar("V1 (a 5 e a 6 m: só o segundo leva a desvantagem)", linhas.length === 2 && !/Rajada/i.test(linhas[0]) && /Rajada [–-]3/i.test(linhas[1]), linhas);
        await atacar(); const a = await porAlvo(2);
        registrar("V2 (um dado, dois totais)", a.Vigia.dado === a.Capanga.dado && a.Vigia.total - a.Capanga.total === 3 && a.Vigia.ajustes === "" && a.Capanga.ajustes === "Rajada -3", a);
        const totais = async (p: Page) => (await p.locator('[data-testid="troca-total-do-alvo"]').allInnerTexts()).map(Number);
        registrar("V3 (a faixa mostra o total de cada um, nas duas telas)", JSON.stringify(await totais(j)) === JSON.stringify([a.Vigia.total, a.Capanga.total]) && JSON.stringify(await totais(n)) === JSON.stringify(await totais(j)), [await totais(j), await totais(n)]); await foto("v3-jogador", j); await foto("v3-narrador", n);
        const margens = (await logs("attack_defended")).slice(-2).map((p) => [p.alvoNome, (p.totalAtaque as number) - (p.totalDefesa as number), p.margem]);
        registrar("V4 (a margem sai do total de cada um)", margens.length === 2 && margens.every(([, conta, margem]) => conta === margem), margens);
        await recusar();
        await por({ Vigia: 13, Capanga: 14 }); await vez();
        const facas = await dividir(/Facas de Arremesso/); await foto("v5-cartao", j);
        registrar("V5 (a 10 e a 11 m, –2 só além do alcance eficaz)", !/Distância/i.test(facas[0]) && /Distância [–-]2/i.test(facas[1]), facas);
        await atacar(); const b = await porAlvo(2);
        registrar("V6 (e o servidor grava igual)", b.Vigia.total - b.Capanga.total === 2 && b.Vigia.ajustes === "Rajada -1" && b.Capanga.ajustes === "Distância -2, Rajada -1", b); await foto("v6-faixa", j);
        await recusar();
      },
      async mercado() {
        await j.getByRole("button", { name: /menu da mesa/i }).first().click();
        await j.getByRole("menuitem", { name: "Mercado" }).or(j.getByRole("button", { name: "Mercado", exact: true })).first().click();
        const busca = j.getByLabel("Buscar mercadoria"); await busca.waitFor({ timeout: 40000 });
        await j.getByRole("button", { name: /^Comprador/i }).click(); await j.getByRole("menuitemradio", { name: /Corvo/ }).or(j.getByRole("menuitem", { name: /Corvo/ })).first().click();
        const comprar = async (nome: string) => {
          await busca.fill(nome); await j.locator(".hm-cartao", { hasText: nome }).first().locator("button").first().click(); await foto(`m-${nome}`, j);
          const b = j.getByRole("button", { name: "Comprar", exact: true }); await b.click();
          await j.getByText("✓ Comprado").waitFor({ timeout: 20000 });
        };
        await comprar("Víbora"); await j.waitForTimeout(2500); await comprar("Scizzors");
        const c = await doCorvo(), tem = c.inventario.filter((i) => /vibora|scizzors/.test(i.itemSlug));
        registrar("M1 (Víbora entra uma vez, e o par de Scizzors, como duas)", tem.filter((i) => /vibora/.test(i.itemSlug)).length === 1 && tem.filter((i) => /scizzors/.test(i.itemSlug)).length === 2, tem.map((i) => i.itemNome));
        registrar("M2 (o saldo cai 1.800 e 1.400)", c.carteira.aretz_informal === 9000 - 1800 - 1400, `${c.carteira.aretz_informal}`);
        await busca.fill("Arco Recurvo"); await j.waitForTimeout(400); const achou = (await j.locator(".hm-cartao").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
        registrar("M3 (a loja usa o nome novo)", achou.some((x) => /^Arco Recurvo Ⱥ 200/i.test(x)), achou);
      },
    };
    const so = process.env.SO;
    if (so !== "mercado") await comecar();
    for (const [nome, parte] of Object.entries(PARTES)) if (!so || so.split(",").includes(nome)) await parte();
    registrar("fim (nenhum erro nas páginas)", erros.length === 0, erros.slice(0, 4));
  } catch (e) {
    if (FOTOS) for (const [i, p] of paginas.entries()) await p.screenshot({ path: `${FOTOS}/erro-${i ? "j" : "n"}.png` }).catch(() => {});
    if (erros.length) console.error(erros.slice(0, 4).join("\n"));
    throw e;
  } finally { await browser.close(); await limpar(); }
}

main().then(() => { console.log(falhou ? `${falhou} falha(s).` : "Tudo certo."); process.exit(falhou ? 1 : 0); }, (e) => { console.error("check-vtt-arsenal FALHOU:", e instanceof Error ? e.message : e); process.exit(1); });
