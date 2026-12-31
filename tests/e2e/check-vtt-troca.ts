/**
 * A TROCA de ataque e defesa, com narrador e jogador ao mesmo tempo: o cartão
 * de ataque, o Dado de Sobrecarga, a defesa automática e o Liberar, a Região,
 * o dano, a defesa do jogador, a Rajada dividida e a Liberação automática.
 *
 * Uso: npx tsx tests/e2e/check-vtt-troca.ts   (FOTOS=<pasta> guarda telas)
 *      SO=direto roda só a Liberação automática: o tempo e a correção do narrador. SO=sem-atacante e SO=sem-narrador, a mesa sem uma das telas.
 *      SO=varios ataca dois alvos: a região e a defesa de cada um à vista, e o Rolar o dano segurado.
 *      SO=tempo faz três ataques seguidos e mostra quanto cada pedaço levou.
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
  const fotos = process.env.FOTOS;
  const [narrador, jogador] = await Promise.all([criarConta("narrador"), criarConta("jogador")]);
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_troca`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single();
  const sceneId = cena!.id as string;
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: sceneId, updated_by: narrador.id });
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) });
    if (error) throw new Error(error.message);
    if (dono === jogador.id) await admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono });
    return id;
  };
  const corvoId = await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [metralhadora(), item("armas_armas_corpo_a_corpo_faca", "Faca", "arma")] });
  const bentoId = await ficha("Bento", jogador.id, { pericias: { reflexos: 3 }, inventario: [item("armaduras_e_escudos_escudo_tatico_leve", "Escudo tático leve", "escudo", { equipadoDefensivo: true, equipamentoSlot: "escudo" })] });
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 60 }, pericias: { pontaria: 3, reflexos: 1 }, inventario: [metralhadora(), ...(process.env.SO === "varios" ? [item("armaduras_e_escudos_escudo_tatico_leve", "Escudo tático leve", "escudo", { equipadoDefensivo: true, equipamentoSlot: "escudo" })] : [])] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const { data: tokens, error: e2 } = await admin.from("vtt_tokens").insert([
    { ...comum, character_id: corvoId, nome: "Corvo", sigla: "CO", lado: "pj", q: 6, r: 9 },
    { ...comum, character_id: bentoId, nome: "Bento", sigla: "BE", lado: "pj", q: 6, r: 10 },
    { ...comum, character_id: sentinelaId, nome: "Sentinela", sigla: "SE", lado: "pn", q: 11, r: 8 },
    { ...comum, character_id: null, nome: "Vigia", sigla: "VI", lado: "pn", q: 11, r: 9 },
    { ...comum, character_id: null, nome: "Capanga", sigla: "CA", lado: "pn", q: 5, r: 9 },
  ]).select("id, nome");
  if (e2) throw new Error(e2.message);
  const id = (nome: string) => tokens!.find((t) => t.nome === nome)!.id as string;
  const logs = async () => ((await admin.from("table_logs").select("type, visibility, payload").eq("campaign_id", campaignId).order("created_at", { ascending: true })).data ?? []) as Linha[];
  const pv = async (characterId: string) => ((await admin.from("characters").select("payload").eq("id", characterId).single()).data!.payload as { recursos_atuais: { pv: number } }).recursos_atuais.pv;
  const no = async (nome: string) => {
    const { data } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle();
    return (data?.estado as { participantes: { id: string; paGasto: number; reacoesGastas?: number }[] } | undefined)?.participantes.find((p) => p.id === id(nome));
  };

  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", ...(process.env.P3 ? ["--force-color-profile=display-p3-d65"] : [])] });
  let N: Sessao | null = null, J: Sessao | null = null;
  const errosDePagina: string[] = [];
  try {
    [N, J] = await Promise.all([abrirSessao(browser, narrador.email, campaignId), abrirSessao(browser, jogador.email, campaignId)]);
    const n = N.page, j = J.page;
    n.setDefaultTimeout(9000); j.setDefaultTimeout(9000);
    for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    }
    // TEMPOS=1 mostra quanto cada passo levou no servidor e quando chegou aos outros.
    const t0 = Date.now(), anotar = (o: string) => { if (process.env.TEMPOS) console.log(`   ${((Date.now() - t0) / 1000).toFixed(1)}s ${o}`); };
    if (process.env.TEMPOS) for (const [quem, p] of [["narrador", n], ["jogador", j]] as const) {
      p.on("requestfinished", (r) => { if (r.method() === "POST" && r.headers()["next-action"]) anotar(`${quem} ${r.headers()["next-action"].slice(0, 6)} ${Math.round(r.timing().responseEnd)}ms ${(r.postData() ?? "").slice(0, 60)}`); });
    }
    const foto = async (nome: string, p: Page) => { if (fotos) { await p.waitForTimeout(350); await p.screenshot({ path: `${fotos}/${nome}.png` }); } };
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    await n.waitForTimeout(2500);
    // Numa página lenta, a preferência guardada chega depois e reabre o painel.
    await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
    const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
    const espera = async (p: Page, fase: string, teto = 15000) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto);
    /** Aperta, segura e solta: é assim que se rola. */
    const rolar = async (p: Page, alvo: ReturnType<Page["locator"]>, ms = 60) => {
      await esperarAte(() => alvo.isEnabled(), 9000);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up();
    };
    const fecharJanela = () => t(n, "combate-janela-narrador").getByRole("button", { name: "Fechar" }).click();
    const abrirAlvo = async (p: Page, nome: string) => { const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await p.waitForSelector('[data-testid="combate-cartao"]'); };
    const arma = (p: Page, nome: RegExp) => t(p, "combate-cartao").locator(".atk", { hasText: nome }).locator(".nm b"); // no nome: o meio da linha pode ser o botão de munição

    /** O que a tela mostrou, e quando, em ms desde o clique. */
    const cronometrar = (p: Page) => p.evaluate(() => {
      const w = window as unknown as { __linha: [number, string][]; __rel?: number }, t0 = performance.now(), vistos = new Set<string>();
      w.__linha = []; clearInterval(w.__rel);
      w.__rel = window.setInterval(() => {
        const f = document.querySelector('[data-testid="combate-troca"]')?.getAttribute("data-fase");
        for (const x of [f && `faixa:${f}`, document.querySelector('[data-testid="arena-da-mao"]') && "dado do ataque", document.querySelector('[data-testid="physics-dice-arena"]') && "dado da defesa"]) if (x && !vistos.has(x)) { vistos.add(x); w.__linha.push([Math.round(performance.now() - t0), x]); }
      }, 30);
    });
    const linha = (p: Page) => p.evaluate(() => (window as unknown as { __linha: [number, string][] }).__linha);
    /** O ataque de Corvo na Sentinela, com +12: sempre acerta. */
    const atacarForte = async () => {
      await abrirAlvo(j, "Sentinela");
      await arma(j, /Metralhadora/).click();
      await t(j, "combate-ajustar").click();
      for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
      await rolar(j, t(j, "combate-atacar"));
    };
    const defesas = async () => (await logs()).filter((l) => l.type === "attack_defended");
    /** Com dano, a faixa fecha nas duas telas: a conta fica no chat. */
    // O dano novo: a faixa já fecha no lançamento, então conta o que entrou desde a última vez.
    let jaEntraram = 0;
    const entrou = async () => {
      const quantos = async (type: string) => (await logs()).filter((l) => l.type === type).length;
      const ms = await esperarAte(async () => { const n1 = await quantos("attack_damage_applied"); return (await faixa(j).count()) + (await faixa(n).count()) === 0 && n1 > jaEntraram && n1 >= (await quantos("attack_resolved")); }, 20000);
      jaEntraram = await quantos("attack_damage_applied");
      return ms;
    };
    async function direto(): Promise<void> {
      const numeros = async () => { const p = (await defesas()).at(-1)!.payload as Record<string, number>; return { total: p.totalDefesa, margem: p.margem, dado: (p.dadosDefesa as unknown as number[])[0] }; };
      await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
      await j.waitForTimeout(900);

      // a. Sem ninguém clicar, a defesa cai e o resultado sai.
      await cronometrar(j); await cronometrar(n);
      await atacarForte();
      registrar("Da (a defesa sai sem clique)", (await espera(j, "regiao", 20000)) !== null, JSON.stringify(await linha(j)));
      registrar("Db (e chega ao narrador)", (await espera(n, "regiao", 8000)) !== null, JSON.stringify(await linha(n)));
      registrar("Dc (quem rolou foi a tela de quem atacou, uma vez só)", (await defesas()).length === 1 && (await logs()).filter((l) => l.type === "attack_defense_proposed").every((l) => l.visibility === "gm"), `${(await defesas()).length}`);
      registrar("Dd (a Reação do PN foi gasta)", (await no("Sentinela"))?.reacoesGastas === 1, JSON.stringify(await no("Sentinela")));
      await foto("d1-regiao", j); await foto("d1-narrador", n);

      // b. O narrador corrige com o mesmo dado.
      const antes = await numeros();
      await t(n, "troca-corrigir").click();
      await foto("d2-corrigindo", n);
      await t(n, "troca-reacao").click();
      registrar("De (sem Reação: –2, mesmo dado)", (await esperarAte(async () => { const x = await numeros(); return x.total === antes.total - 2 && x.margem === antes.margem + 2 && x.dado === antes.dado; })) !== null, JSON.stringify([antes, await numeros()]));
      registrar("Df (a Reação volta)", (await esperarAte(async () => !(await no("Sentinela"))?.reacoesGastas)) !== null, "");
      registrar("Dg (o jogador vê a conta nova)", (await esperarAte(async () => ((await faixa(j).textContent()) ?? "").includes("Sem Reação"), 8000)) !== null, "");
      await t(n, "combate-troca").getByRole("button", { name: "Ajustar rolagem" }).click();
      await foto("d3-cobertura", n);
      await t(n, "troca-cobertura-3").click();
      registrar("Dh (Cobertura Total encerra o ataque para o jogador)", (await espera(j, "fim", 8000)) !== null, "");
      await foto("d4-coberto", n);
      await t(n, "troca-cobertura-0").click();
      registrar("Di (e volta à defesa que o PN fez)", (await espera(j, "regiao", 8000)) !== null && (await esperarAte(async () => { const x = await numeros(); return x.total === antes.total && x.margem === antes.margem; })) !== null, JSON.stringify([antes, await numeros()]));
      registrar("Dj (o jogador não tem como corrigir)", (await t(j, "troca-corrigir").count()) === 0 && (await logs()).length > 0, "");
      await t(n, "combate-troca").getByRole("button", { name: "Recusar" }).click();
      registrar("Dk (recusar depois da defesa devolve os PA)", (await esperarAte(async () => (await no("Corvo"))?.paGasto === 0)) !== null && (await esperarAte(async () => (await faixa(j).count()) === 0, 8000)) !== null, JSON.stringify(await no("Corvo")));
      registrar("D (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
    }
    async function varios(): Promise<void> {
      const linha = (p: Page, nome: string) => faixa(p).locator(".mrw", { hasText: nome }), nas = async () => (await defesas()).map((l) => (l.payload as Record<string, number>).totalDefesa);
      const mao = (p: Page) => p.locator('[data-testid="arena-da-mao"][data-fase="na-mao"]').count();
      const dividir = async () => {
        await abrirAlvo(j, "Sentinela"); await arma(j, /Metralhadora/).click(); await t(j, "combate-rajada").click();
        await t(j, "combate-cartao").locator(".rjd button", { hasText: "Vigia" }).click(); await t(j, "combate-ajustar").click();
        for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
        await rolar(j, t(j, "combate-atacar"));
      };
      await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click(); await j.waitForTimeout(900);
      await dividir();
      registrar("Va (dois alvos: as quatro regiões de cada um à vista)", (await espera(j, "regiao", 60000)) !== null && (await linha(j, "Sentinela").locator(".sgr .u").count()) === 4 && (await linha(j, "Vigia").locator(".sgr .u").count()) === 4, (await faixa(j).innerText()).replace(/\s+/g, " "));
      await espera(n, "regiao", 9000); await foto("v1-regiao", j); await foto("v1-narrador", n);

      await t(n, "troca-corrigir").click(); await foto("v2-corrigindo", n);
      const antes = await nas(), dele = linha(n, "Sentinela");
      await dele.getByRole("button", { name: "Reação" }).click();
      registrar("Vb (sem Reação, só a defesa dele cai 2)", (await esperarAte(async () => { const x = await nas(); return x.length === antes.length + 1 && x.at(-1) === antes[0] - 2; })) !== null, JSON.stringify([antes, await nas()]));
      await dele.getByRole("button", { name: /Bloquear/ }).click();
      registrar("Vc (a defesa escolhida fica marcada)", (await esperarAte(async () => (await dele.getByRole("button", { name: /Bloquear/ }).getAttribute("aria-pressed")) === "true")) !== null, (await dele.innerText()).replace(/\s+/g, " "));
      await foto("v3-corrigida", n);
      // A linha mais cheia: três defesas não podem vazar.
      const vaza = await dele.evaluate((el) => { const g = el.querySelector(".sgd")!; g.classList.add("tres"); const b = g.lastElementChild!.cloneNode(true) as HTMLElement; b.firstChild!.textContent = "Aparar"; g.append(b); g.querySelectorAll("em").forEach((e) => { e.textContent = "12"; }); const r = [el.scrollWidth - el.clientWidth, el.querySelector(".nmx")!.scrollWidth - el.querySelector(".nmx")!.clientWidth]; return r; });
      await foto("v3-tres", n); await dele.evaluate((el) => el.querySelector(".sgd")!.lastElementChild!.remove());
      registrar("Vd (cabem três defesas na linha)", vaza.every((v) => v <= 0), JSON.stringify(vaza));
      await dele.getByRole("button", { name: /Esquivar/ }).click(); await t(n, "troca-corrigida").click();

      await linha(j, "Vigia").getByRole("button", { name: "Pernas" }).click();
      const b = (await t(j, "troca-rolar-dano").boundingBox())!;
      await j.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await j.mouse.down();
      registrar("Ve (segurar o Rolar o dano tira os dados da mão nas duas telas)", (await esperarAte(async () => (await mao(j)) > 0 && (await mao(n)) > 0, 3000)) !== null, `${await mao(j)} ${await mao(n)}`);
      await j.waitForTimeout(700); if (fotos) await j.screenshot({ path: `${fotos}/v4-segurando.png` });
      const folga = await t(j, "troca-rolar-dano").evaluate((el) => { const c = document.createElement("canvas").getContext("2d")!, e = getComputedStyle(el, "::after"); c.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`; c.letterSpacing = e.letterSpacing; return Math.round(el.clientWidth - c.measureText("SOLTE PARA LANÇAR!").width); });
      registrar("Ve2 (a frase de soltar cabe com folga)", folga >= 32, `${folga}px`);
      await j.mouse.up();
      registrar("Vf (soltar rola o dano dos dois, e a faixa fecha)", (await entrou()) !== null && (await logs()).filter((l) => l.type === "attack_resolved").some((l) => l.payload.regiao === "pernas" || JSON.stringify(l.payload).includes('"pernas"')), "");
      registrar("Vg (só o narrador pode desfazer, no mapa)", (await esperarAte(async () => (await t(n, "troca-desfazer").count()) === 1, 4000)) !== null && (await t(j, "troca-desfazer").count()) === 0, "");
      await foto("v5-fim", j); await foto("v5-fim-narrador", n);

      // Sem a Liberação automática, o narrador confere antes de liberar.
      await n.waitForTimeout(6000);
      if ((await t(n, "combate-janela-narrador").count()) === 0) await n.keyboard.press("l");
      await t(n, "combate-chave-liberacao").click(); await n.waitForTimeout(800); await fecharJanela();
      await dividir();
      registrar("Vh (conferindo, as defesas também ficam à vista)", (await esperarAte(async () => (await t(n, "troca-liberar").count()) > 0 && (await linha(n, "Sentinela").locator(".sgd .u").count()) === 2 && (await linha(n, "Vigia").locator(".sgd .u").count()) > 0, 25000)) !== null, (await faixa(n).innerText()).replace(/\s+/g, " "));
      await foto("v6-confere", n);
      await linha(n, "Sentinela").getByRole("button", { name: /Bloquear/ }).click();
      registrar("Vi (a escolhida fica marcada antes de liberar)", (await linha(n, "Sentinela").getByRole("button", { name: /Bloquear/ }).getAttribute("aria-pressed")) === "true", "");
      await t(n, "troca-liberar").click();
      registrar("Vj (liberado, chega a quem atacou)", (await esperarAte(async () => (await faixa(j, "defesa").count()) === 0 && (await faixa(j).count()) > 0, 15000)) !== null, "");
      registrar("V (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
    }
    async function tempo(): Promise<void> {
      await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
      await j.waitForTimeout(900);
      for (let k = 1; k <= 3; k++) {
        await cronometrar(j);
        await atacarForte();
        await espera(j, "regiao", 25000);
        const l = Object.fromEntries((await linha(j)).map(([ms, x]) => [x, ms])), seg = (a: string, b: string) => `${((l[b] - l[a]) / 1000).toFixed(1)}s`;
        registrar(`T${k}`, l["faixa:regiao"] > 0, `ataque no ar ${seg("dado do ataque", "faixa:defesa")}, até a defesa cair ${seg("faixa:defesa", "dado da defesa")}, até o resultado ${seg("dado da defesa", "faixa:regiao")}`);
        await espera(n, "regiao", 9000);
        await t(n, "troca-corrigir").click();
        await t(n, "combate-troca").getByRole("button", { name: "Recusar" }).click();
        await esperarAte(async () => (await faixa(j).count()) === 0, 8000);
      }
    }
    async function semAtacante(): Promise<void> {
      await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
      await j.waitForTimeout(900);
      // c. Quem atacou fecha a página com o dado no ar: a tela do narrador assume.
      await atacarForte();
      await espera(j, "defesa", 9000);
      await j.goto("about:blank");
      const assumiu = await espera(n, "regiao", 30000);
      registrar("Dl (quem atacou saiu: o narrador rola pelo PN)", assumiu !== null, `${assumiu}ms`);
    }
    async function semNarrador(): Promise<void> {
      // d. Sem a tela do narrador, a mesa responde do mesmo jeito.
      await n.goto("about:blank");
      await j.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load" });
      await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 30000 });
      await j.waitForTimeout(2000);
      await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
      await j.waitForTimeout(900);
      await cronometrar(j);
      await atacarForte();
      registrar("Dm (sem a tela do narrador)", (await espera(j, "regiao", 20000)) !== null, JSON.stringify(await linha(j)));
      registrar("D2 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
    }

    await n.keyboard.press("l");
    await n.locator('[data-testid="combate-comecar"]').click();
    await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 });
    // Começar fecha a janela: só depois disso o atalho a abre de novo.
    await t(n, "combate-chave-defesa").or(t(n, "combate-comecar")).first().waitFor({ state: "hidden" });
    await n.waitForTimeout(300);
    await n.keyboard.press("l");
    await t(n, "combate-chave-defesa").waitFor();
    await foto("0-janela", n);
    registrar("0 (as duas chaves nascem ligadas)", (await t(n, "combate-chave-defesa").getAttribute("aria-pressed")) === "true" && (await t(n, "combate-chave-liberacao").getAttribute("aria-pressed")) === "true", "");
    if (process.env.SO) { await fecharJanela(); await ({ "sem-atacante": semAtacante, "sem-narrador": semNarrador, tempo, varios }[process.env.SO] ?? direto)(); return; }
    await t(n, "combate-chave-liberacao").click();
    await n.waitForTimeout(800);
    await fecharJanela();
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(900);

    // 1. O cartão de ataque.
    await abrirAlvo(j, "Sentinela");
    await foto("1-lista", j);
    await arma(j, /Metralhadora/).click();
    await foto("1-escolhida", j);
    await t(j, "combate-ajustar").click();
    await foto("1-ajuste", j);
    await t(j, "combate-ajustar").click();
    await t(j, "combate-rajada").click();
    await foto("1-rajada", j);
    await t(j, "combate-rajada").click();
    registrar("1a (escolhida a arma, sobra só ela e o Atacar)", (await t(j, "combate-cartao").locator(".atk").count()) === 1 && await t(j, "combate-atacar").isVisible(), "");

    // 2. Atacar, com os dados na mão, e o Dado de Sobrecarga.
    const b = (await t(j, "combate-atacar").boundingBox())!;
    await j.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await j.mouse.down();
    const mao = (p: Page) => p.locator('[data-testid="arena-da-mao"][data-fase="na-mao"]').count();
    registrar("2c (segurar tira os dados da mão nas duas telas)", (await esperarAte(async () => (await mao(j)) > 0 && (await mao(n)) > 0, 3000)) !== null, `${await mao(j)} ${await mao(n)}`);
    await j.keyboard.press("Escape");
    registrar("2d (Esc guarda os dados, sem gastar nada)", (await esperarAte(async () => (await mao(j)) + (await mao(n)) === 0, 2000)) !== null && (await no("Corvo"))?.paGasto === 0 && await t(j, "combate-atacar").isVisible(), "");
    await j.mouse.up();
    await j.waitForTimeout(300);
    /** Uma foto atrás da outra, sem esperar: é o movimento que se quer ver. */
    const quadro = async (nome: string) => { if (fotos) await Promise.all([j.screenshot({ path: `${fotos}/${nome}-j.png` }), n.screenshot({ path: `${fotos}/${nome}-n.png` })]); };
    await j.mouse.down();
    await j.waitForTimeout(900); await quadro("q1-metade");
    await j.waitForTimeout(1200); await quadro("q2-cheio");
    await j.mouse.up();
    for (let i = 3; i < 8; i++) await quadro(`q${i}-solto`);
    registrar("2a (o ataque vai direto para a defesa, sem esperar o Dado de Sobrecarga)", (await espera(j, "defesa")) !== null && (await espera(n, "defesa")) !== null && (await t(j, "troca-sobrecarga").count()) === 0, "");
    registrar("2b (gastou 2 PA)", (await no("Corvo"))?.paGasto === 2, JSON.stringify(await no("Corvo")));

    // A faixa se arrasta por qualquer ponto livre e lembra o lugar na troca seguinte.
    const caixa = async () => (await faixa(n).boundingBox())!;
    const arrastar = async (dx: number, dy: number) => {
      const b = await caixa(), x = b.x + b.width / 2, y = b.y + 60;
      await n.mouse.move(x, y); await n.mouse.down(); await n.mouse.move(x + dx, y + dy, { steps: 8 }); await n.mouse.up();
    };
    const nasceu = await caixa();
    await arrastar(-90, -260);
    const levada = await caixa();
    registrar("2e (a faixa vai com o ponteiro)", Math.abs(levada.x - nasceu.x + 90) < 2 && Math.abs(levada.y + levada.height - nasceu.y - nasceu.height + 260) < 2, JSON.stringify([nasceu, levada]));
    await foto("2-arrastada", n);
    await arrastar(-3000, -3000);
    const presa = await caixa();
    registrar("2f (não sai da mesa)", presa.x >= 0 && presa.y >= 0, JSON.stringify(presa));

    // 3. O PN rola a própria defesa e só o narrador vê.
    const conferir = await esperarAte(async () => (await t(n, "troca-liberar").count()) > 0, 15000);
    registrar("3a (a defesa automática espera o narrador)", conferir !== null, `${conferir}ms`);
    await foto("3-confere", n); await foto("3-aguardando", j);
    registrar("3b (o jogador não vê a defesa)", ((await faixa(j).textContent()) ?? "").includes("Aguardando o narrador"), (await faixa(j).textContent()) ?? "");
    const propostas = (await logs()).filter((l) => l.type === "attack_defense_proposed");
    registrar("3c (a proposta é só do narrador)", propostas.length === 1 && propostas[0].visibility === "gm", propostas.map((l) => l.visibility).join());
    await t(n, "troca-reacao").click();
    await foto("3-sem-reacao", n);
    await t(n, "troca-liberar").click();
    const livre = await esperarAte(async () => (await faixa(j, "regiao").count()) + (await faixa(j, "sobrecarga").count()) > 0, 20000);
    registrar("3d (liberado, o jogador vê o resultado)", livre !== null, `${livre}ms`);
    registrar("3e (sem Usar Reação, a Reação do PN não é gasta)", !(await no("Sentinela"))?.reacoesGastas, JSON.stringify(await no("Sentinela")));

    // 3f. Com o resultado à vista, quem atacou troca o dado; a mesa refaz a conta.
    await foto("3-trocar-o-dado", j); await foto("3-trocar-o-dado-narrador", n);
    registrar("3f (só quem atacou vê a troca do dado)", (await t(j, "troca-sobrecarga").count()) === 1 && (await t(n, "troca-sobrecarga").count()) === 0 && (await faixa(n, "sobrecarga").count()) === 0, "");
    const antesDaTroca = (await logs()).filter((l) => l.type === "attack_defended").at(-1)!.payload as Record<string, number>;
    await t(j, "troca-sobrecarga").click();
    const usada = await esperarAte(async () => (await logs()).some((l) => l.type === "attack_defended" && l.payload.sobrecarga === "usada"), 12000);
    const depoisDaTroca = (await logs()).filter((l) => l.type === "attack_defended").at(-1)!.payload as Record<string, number>;
    registrar("3g (o total e a margem mudam, a defesa é a mesma)", usada !== null && depoisDaTroca.totalAtaque === antesDaTroca.totalAtaque - antesDaTroca.dadoNormal + antesDaTroca.dadoSobrecarga
      && depoisDaTroca.totalDefesa === antesDaTroca.totalDefesa && depoisDaTroca.margem === depoisDaTroca.totalAtaque - depoisDaTroca.totalDefesa, JSON.stringify([antesDaTroca.margem, depoisDaTroca.margem]));
    await esperarAte(async () => (await t(j, "troca-sobrecarga").count()) === 0 && (await faixa(j, "regiao").count()) + (await faixa(j, "fim").count()) > 0, 9000);

    // 4. A Região e o dano. O ataque soma 6 contra no máximo 9 da defesa: quase sempre acerta.
    if ((await faixa(j, "regiao").count()) > 0) {
      await foto("4-regiao", j); await foto("4-regiao-narrador", n);
      const antes = await pv(sentinelaId);
      await t(j, "troca-regiao-tronco").click(); await rolar(j, t(j, "troca-rolar-dano"));
      registrar("4a (o dano entra sozinho, e a faixa fecha)", (await entrou()) !== null, "");
      await foto("4-fim", j); await foto("4-fim-narrador", n);
      const depois = await pv(sentinelaId);
      // A proteção pode zerar um golpe fraco: aí o PV fica e não há o que desfazer.
      const nada = Number((await logs()).filter((l) => l.type === "attack_damage_applied").at(-1)!.payload.dano) === 0;
      registrar("4b (o PV caiu)", nada ? depois === antes : depois < antes, `${antes} → ${depois}`);
      await t(n, "troca-desfazer").click();
      registrar("4d (o narrador desfaz: o PV volta e o ataque espera o dano de novo)", (await esperarAte(async () => (await pv(sentinelaId)) === antes)) !== null && (await espera(j, "regiao", 12000)) !== null, `${await pv(sentinelaId)}`);
      registrar("4e (e pode corrigir a defesa)", (await t(n, "troca-corrigir").count()) === 1, "");
      await t(j, "troca-regiao-tronco").click(); await rolar(j, t(j, "troca-rolar-dano"));
      registrar("4f (o dano novo entra)", (await entrou()) !== null && (await logs()).filter((l) => l.type === "attack_damage_applied").length === 2, "");
    } else console.log("(o PN escapou: sem Região desta vez)");

    // 5. O PN ataca; o jogador defende.
    await n.locator(`[data-testid="combate-placa-${id("Sentinela")}"]`).click();
    await n.waitForTimeout(900);
    await abrirAlvo(n, "Corvo");
    await arma(n, /Metralhadora/).click();
    await rolar(n, t(n, "combate-atacar"));
    await n.waitForTimeout(500);
    // Depois da entrada; a faixa mais alta (a de escolher o dado) encosta no mesmo topo.
    await esperarAte(async () => Math.abs((await caixa()).y - presa.y) < 2, 5000);
    const outra = await caixa();
    registrar("5a0 (a faixa da troca seguinte nasce onde ele deixou)", Math.abs(outra.x - presa.x) < 2 && Math.abs(outra.y - presa.y) < 2, JSON.stringify(outra));
    await n.mouse.dblclick(outra.x + outra.width / 2, outra.y + 60);
    registrar("5a1 (dois cliques devolvem ao centro)", Math.abs((await caixa()).x - nasceu.x) < 2, JSON.stringify(await caixa()));
    registrar("5a (o ataque do PN pede a defesa ao jogador)", (await esperarAte(async () => (await t(j, "troca-esquivar").count()) > 0, 15000)) !== null, "");
    await j.waitForTimeout(600);
    await foto("5-defesa", j); await foto("5-defesa-narrador", n);
    registrar("5b (o aliado com escudo pode bloquear)", (await t(j, "troca-proteger").count()) === 1, `${await t(j, "troca-proteger").count()}`);
    // PROTEGER=1: quem entra na frente falha com o Dado Normal, fica com ele, e a defesa volta ao alvo.
    if (process.env.PROTEGER) {
      await j.route("**/mesas/**", (r) => { const b = r.request().method() === "POST" ? r.request().postData() ?? "" : ""; return /"dadoSobrecarga":\d+/.test(b) ? r.fallback({ postData: b.replace(/"dado":\d+/, '"dado":1').replace(/"dadoSobrecarga":\d+/, '"dadoSobrecarga":10') }) : r.fallback(); });
      await rolar(j, t(j, "troca-proteger"));
      registrar("5p (quem protege escolhe o dado antes de falhar)", (await esperarAte(async () => (await t(j, "defesa-sobrecarga").count()) === 1, 20000)) !== null && (await t(j, "troca-esquivar").count()) === 0, (await t(j, "combate-troca").innerText()).replace(/\s+/g, " ")); await foto("5p-protege", j);
      await t(j, "defesa-ficar").click();
      registrar("5q (ficou e falhou: o alvo se defende, e ninguém mais entra na frente)", (await esperarAte(async () => (await t(j, "troca-esquivar").count()) > 0, 20000)) !== null && (await t(j, "troca-proteger").count()) === 0, (await t(j, "combate-troca").innerText()).replace(/\s+/g, " ")); await foto("5q-alvo", j);
    }
    await rolar(j, t(j, "troca-esquivar"));
    // O Corvo é magista: se o outro dado muda o resultado, ele escolhe antes.
    const respondeu = await esperarAte(async () => { if ((await t(j, "defesa-ficar").count()) > 0) await t(j, "defesa-ficar").click().catch(() => {}); return (await faixa(n, "regiao").count()) + (await faixa(n, "fim").count()) > 0; }, 15000);
    registrar("5c (a defesa chega ao narrador)", respondeu !== null, `${respondeu}ms`);
    registrar("5d (a defesa gastou a Reação)", (await no("Corvo"))?.reacoesGastas === 1, JSON.stringify(await no("Corvo")));
    if ((await faixa(n, "regiao").count()) > 0) { await t(n, "troca-regiao-tronco").click(); await rolar(n, t(n, "troca-rolar-dano")); registrar("5e (o dano do PN entra)", (await entrou()) !== null, ""); await foto("5-fim", j); }

    // 6. Rajada dividida, com a Liberação automática de volta.
    await n.keyboard.press("Escape");
    if ((await t(n, "combate-janela-narrador").count()) === 0) await n.keyboard.press("l");
    await t(n, "combate-chave-liberacao").click();
    await n.waitForTimeout(800);
    await fecharJanela();
    await abrirAlvo(j, "Sentinela");
    await arma(j, /Metralhadora/).click();
    await t(j, "combate-rajada").click();
    await t(j, "combate-cartao").locator(".rjd button", { hasText: "Vigia" }).click();
    await foto("6-dividida", j);
    await rolar(j, t(j, "combate-atacar"));
    const foiDireto = await esperarAte(async () => (await faixa(j, "regiao").count()) + (await faixa(j, "sobrecarga").count()) > 0, 20000);
    registrar("6a (com a Liberação automática vai direto)", foiDireto !== null, `${foiDireto}ms`);
    await foto("6-varios", j); await foto("6-varios-narrador", n);
    if ((await t(j, "troca-rolar-dano").count()) > 0) { await rolar(j, t(j, "troca-rolar-dano")); registrar("6b (um clique rola o dano de todos)", (await entrou()) !== null, ""); await foto("6-fim", j); }

    else await t(j, "troca-ficar").click();

    // 7. O atalho espera o alvo.
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(500);
    await j.keyboard.press("1");
    const s = await meio(j, "Vigia");
    await j.mouse.move(s.x - 40, s.y, { steps: 3 }); await j.mouse.move(s.x, s.y, { steps: 4 });
    await foto("7-mirando", j);
    await j.mouse.click(s.x, s.y);
    registrar("7 (o atalho espera o alvo e abre a arma escolhida)", (await esperarAte(async () => (await t(j, "combate-atacar").count()) > 0)) !== null, "");

    // 7b. Desarmado: Corpo sem dado, e no crítico 1d4 que cai na mesa dos dois.
    await j.keyboard.press("Escape");
    await abrirAlvo(j, "Capanga");
    await arma(j, /Desarmado/).click();
    await t(j, "combate-ajustar").click();
    for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
    await rolar(j, t(j, "combate-atacar"));
    await t(j, "troca-regiao-cabeca").waitFor({ timeout: 20000 });
    await j.waitForTimeout(3500);
    const arenas = (p: Page) => p.locator('[data-testid="physics-dice-arena"], [data-testid="arena-da-mao"]').count();
    const vazia = (await arenas(j)) === 0;
    await t(j, "troca-regiao-cabeca").click(); await rolar(j, t(j, "troca-rolar-dano"));
    const nosDois = await esperarAte(async () => (await arenas(j)) > 0 && (await arenas(n)) > 0, 6000);
    await foto("7-desarmado", j);
    await entrou();
    const golpe = (await logs()).filter((l) => l.type === "attack_resolved").at(-1)!.payload as { dano: number; dadosDano: number[] };
    registrar("7b (o d4 do crítico desarmado cai na mesa dos dois)", vazia && nosDois !== null && golpe.dadosDano.length === 1 && golpe.dano === 3 + golpe.dadosDano[0], `${vazia} ${nosDois}ms ${JSON.stringify(golpe.dadosDano)} = ${golpe.dano}`);

    registrar("8 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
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
}

main().then(() => {
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
}).catch(async (e) => {
  console.error("\ncheck-vtt-troca FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
