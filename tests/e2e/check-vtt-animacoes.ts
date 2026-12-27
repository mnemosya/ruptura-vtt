/**
 * As ANIMAÇÕES de ataque na mesa, com narrador e jogador ao mesmo tempo.
 *
 * Uso: SO=<parte> npx tsx tests/e2e/check-vtt-animacoes.ts   (FOTOS=<pasta> guarda telas)
 *      SO=troca    um ataque de verdade: toca nas duas telas, segue a correção do narrador e some ao recusar
 *      SO=cenas    cada desfecho, com o registro escrito direto no banco: as duas telas param no mesmo instante
 *      SO=fila     ataques seguidos, cancelado no meio, só do narrador, e recarregar sem ver o que é velho
 *      SO=visao    parede e escuro: quem joga só vê o traço por onde enxerga
 *      SO=fluidez  clima, luz e visão ligados: quanto leva cada quadro
 * Sem SO, uma parte depois da outra. Cada parte tem a própria campanha: podem correr duas por vez. Com mais, a máquina atrasa e o teste
 * acusa o que não é; a fluidez corre sozinha.
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
const env = (nome: string): string => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345", PREFIXO = "zz_e2e_animacoes", FOTOS = process.env.FOTOS;

let passou = 0, falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe = "") {
  if (ok) { passou++; console.log(`ok - ${criterio}${detalhe && `: ${detalhe}`}`); } else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}
const criados = { usuarios: [] as string[], campanhas: [] as string[] };
async function limpar() {
  for (const id of criados.campanhas) {
    await admin.from("characters").delete().eq("campaign_id", id);
    const { error } = await admin.from("campaigns").delete().eq("id", id);
    if (error) console.log(`AVISO: campanha ${id} não foi apagada: ${error.message}`);
  }
  for (const id of criados.usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}
async function esperarAte(cond: () => Promise<boolean>, teto = 10000): Promise<number | null> {
  const t0 = Date.now();
  while (Date.now() - t0 < teto) { if (await cond()) return Date.now() - t0; await new Promise((r) => setTimeout(r, 100)); }
  return null;
}

// ── O que corre dentro da página ────────────────────────────────────

interface Vista { em: number; ate: number | null; rotulos: string[]; mexeu: string[] }
interface Maquina { ritmo: (k: number) => void; parar: (s: number) => Promise<number | null>; vistas: Vista[]; quadros: number[]; /** Quanto o pintor dos ataques levou em cada quadro. */ pintor: number[]; medindo: boolean }
/** Um relógio que se pode deixar lento ou parar, e um olho em tudo o que a animação mostrou. */
const NA_PAGINA = () => {
  const raf = window.requestAnimationFrame.bind(window), agora = performance.now.bind(performance);
  let real = 0, virtual = 0, lento = 1, antes = 0, aberta: Vista | null = null, espera: { s: number; ok: (parou: number | null) => void } | null = null;
  const v = (t: number) => virtual + (t - real) / lento;
  performance.now = () => v(agora());
  const doPintor = new WeakMap<FrameRequestCallback, boolean>();
  window.requestAnimationFrame = (f) => raf((t) => {
    if (!m.medindo) return f(v(t));
    if (!doPintor.has(f)) doPintor.set(f, /guardarTelas/.test(f.toString()));
    const t0 = agora();
    f(v(t));
    if (doPintor.get(f)) m.pintor.push(agora() - t0);
  });
  const m: Maquina = {
    vistas: [], quadros: [], pintor: [], medindo: false,
    ritmo: (k) => { const t = agora(); virtual = v(t); real = t; lento = k; },
    parar: (s) => new Promise((ok) => { espera = { s, ok }; setTimeout(() => ok(null), 25000); }),
  };
  (window as unknown as { __m: Maquina }).__m = m;
  const olhar = (t: number) => {
    raf(olhar);
    if (m.medindo && antes) m.quadros.push(t - antes);
    antes = t;
    const rotulos = [...document.querySelectorAll<HTMLElement>(".cbt-etq")].filter((e) => Number(e.style.opacity) > 0.5).map((e) => e.textContent ?? "");
    const mexeu = [...document.querySelectorAll(".rv-token-avatar[transform]")].map((e) => e.closest<HTMLElement>("[data-token-id]")?.dataset.tokenId ?? "?");
    const em = !!document.querySelector(".cbt-frente[data-em-cena]") || rotulos.length > 0;
    if (em && !aberta) { aberta = { em: v(agora()), ate: null, rotulos: [], mexeu: [] }; m.vistas.push(aberta); if (espera) m.ritmo(6); }
    if (!em && aberta) { aberta.ate = v(agora()); aberta = null; }
    if (aberta) { for (const r of rotulos) if (!aberta.rotulos.includes(r)) aberta.rotulos.push(r); for (const id of mexeu) if (!aberta.mexeu.includes(id)) aberta.mexeu.push(id); }
    if (aberta && espera && (v(agora()) - aberta.em) / 1000 >= espera.s) { espera.ok((v(agora()) - aberta.em) / 1000); m.ritmo(1e9); espera = null; }
  };
  raf(olhar);
};
const maquina = <T,>(p: Page, f: (m: Maquina) => T) => p.evaluate(`(${f})(window.__m)`) as Promise<Awaited<T>>;
const sobras = (p: Page) => p.evaluate(() => ({
  emCena: !!document.querySelector("[data-em-cena]"), etiquetas: document.querySelectorAll(".cbt-etq").length, corpos: document.querySelectorAll(".rv-token-avatar[transform], .rv-token-corpo[transform]").length,
  objetos: [...document.querySelectorAll<SVGGElement>(".rv-objeto")].filter((o) => o.style.translate).length, telas: [...document.querySelectorAll<HTMLCanvasElement>(".rv-ataques canvas")].filter((c) => c.width).length,
}));
const limpa = (s: Awaited<ReturnType<typeof sobras>>) => !s.emCena && !s.etiquetas && !s.corpos && !s.objetos && !s.telas;

// ── A mesa ──────────────────────────────────────────────────────────

const LUGARES = { Corvo: [6, 9], Bento: [6, 11], Sentinela: [11, 8], Vigia: [11, 10], Capanga: [5, 9] } as const;
type Nome = keyof typeof LUGARES;

async function montarMesa(browser: Browser, parte: string) {
  const conta = async (papel: string) => {
    const email = `${PREFIXO}-${papel}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@ruptura.dev`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
    if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
    criados.usuarios.push(data.user.id);
    return { id: data.user.id, email };
  };
  const [narrador, jogador] = await Promise.all([conta("narrador"), conta("jogador")]), campaignId = randomUUID();
  const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
  await certo(admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_${parte}`, owner_id: narrador.id }));
  criados.campanhas.push(campaignId);
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const escuro = parte === "visao" || parte === "fluidez";
  const atmosfera = {
    ...(parte === "fluidez" ? { clima: { chuva: true, nivelDaChuva: 3, pocas: true, quantasPocas: 3, tempestade: true, nivelArcano: 3, vento: 2, claroes: true, nevoeiro: false, densidade: 1, cobertas: [] } } : {}),
    ...(escuro ? { luz: { energia: true, emergencia: false, salas: [], fora: { nivel: 0, cor: "branca" }, focos: [{ id: "f1", formato: "redondo", pontos: [{ q: 11, r: 8 }], raio: 3, direcao: 0, abertura: 45, nivel: 2, cor: "ambar", falhando: false, eletrico: true, token: null }], runica: [], tatica: [], veNoEscuro: [] } } : {}),
  };
  const cena = await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18, visao_ligada: escuro, ...(escuro ? { camadas: { atmosfera } } : {}) }).select("id").single());
  const sceneId = cena!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" }));
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) }));
    if (dono === jogador.id) await certo(admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono }));
    return id;
  };
  const fichas: Partial<Record<Nome, string>> = {
    Corvo: await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { balistica: 3, reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [metralhadora()] }),
    Sentinela: await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 60 }, pericias: { balistica: 3, reflexos: 1 }, inventario: [metralhadora()] }),
  };
  const nomes = Object.keys(LUGARES) as Nome[], ehPj = (n: Nome) => n === "Corvo" || n === "Bento";
  const tokens = await certo(admin.from("vtt_tokens").insert(nomes.map((n) => ({
    scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: fichas[n] ?? null, nome: n, sigla: n.slice(0, 2).toUpperCase(), lado: ehPj(n) ? "pj" : "pn", q: LUGARES[n][0], r: LUGARES[n][1],
  }))).select("id, nome")) as { id: string; nome: Nome }[];
  const id = (n: Nome) => tokens.find((t) => t.nome === n)!.id;
  const caixa = await certo(admin.from("vtt_objects").insert({ scene_id: sceneId, campaign_id: campaignId, nome: "Caixa", preset: "caixa", grau_cobertura: "maior", categoria: "media", pd: 10, pd_max: 10 }).select("id").single()) as { id: string };
  await certo(admin.from("vtt_object_cells").insert({ object_id: caixa.id, scene_id: sceneId, q: 10, r: 10 }));
  // Uma parede entre a Vigia e o resto.
  if (escuro) await certo(admin.from("vtt_walls").insert({ id: randomUUID(), scene_id: sceneId, campaign_id: campaignId, tipo: "parede", pontos: [{ q: 7.5, r: 9.5 }, { q: 13.5, r: 9 }], bloqueia_movimento: true }));

  const errosDePagina: string[] = [];
  /** A cortina de entrada cobre a mesa até ela estar pronta. */
  const entrar = async (page: Page) => {
    await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector(".rv-ferramentas", { timeout: 40000 });
    await page.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
  };
  const abrir = async (quem: string, email: string): Promise<Page> => {
    const { data, error } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password: SENHA });
    if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
    const contexto = await browser.newContext({ viewport: { width: 1400, height: 850 } });
    await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
    // O tsx envolve função nomeada em `__name`, que não existe na página.
    await contexto.addInitScript({ content: `window.__name = (f) => f; (${NA_PAGINA})()` });
    const page = await contexto.newPage();
    page.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    page.setDefaultTimeout(9000);
    await entrar(page);
    return page;
  };
  const [n, j] = await Promise.all([abrir("narrador", narrador.email), abrir("jogador", jogador.email)]);
  await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
  await n.waitForTimeout(2500);
  await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
  await n.keyboard.press("l");
  await n.locator('[data-testid="combate-comecar"]').click();
  await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 });
  await n.waitForTimeout(600);

  /** Um ataque já decidido, escrito no registro como a mesa escreve. */
  const lutador = (q: Nome) => ({ tokenId: id(q), characterId: fichas[q] ?? null, nome: q, pn: !ehPj(q) });
  const gravar = async (de: Nome, ate: Nome | Nome[], muda: Record<string, unknown> = {}, { tipo = "attack_defended", grupoId = randomUUID() as string, so = "public" } = {}) => {
    const alvos = [ate].flat();
    await certo(admin.from("table_logs").insert(alvos.map((a, i) => ({
      campaign_id: campaignId, character_id: fichas[de] ?? null, type: tipo, visibility: so, created_by_user_id: narrador.id,
      payload: {
        troca: true, sceneId, grupoId, workflowId: `${grupoId.slice(0, 35)}${i}`, grupoIndice: i, grupoTamanho: alvos.length, rodada: 1, atacante: lutador(de), alvoOriginal: lutador(a), armaNome: "Metralhadora", corpoACorpo: false, projetil: true,
        disparos: 1, dadosAtaque: [8], totalAtaque: 15, paGasto: 2, danoFormula: "1d8", tipoDano: "fisico", subtipoDano: "perfurante", defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [3], totalDefesa: 9, usouReacao: true,
        margem: 6, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], ...muda,
      },
    }))));
    return grupoId;
  };
  const quieta = async () => (await esperarAte(async () => limpa(await sobras(n)) && limpa(await sobras(j)), 15000)) !== null;
  const doMapa = async (p: Page) => {
    const c = await Promise.all((["Capanga", "Sentinela", "Vigia", "Bento"] as Nome[]).map((q) => p.locator(`.rv-token[data-token-id="${id(q)}"]`).first().boundingBox({ timeout: 800 }).catch(() => null)));
    const b = c.filter((x) => x !== null), lugar = (v: number[], folga: number, ate: number) => Math.min(ate, Math.max(0, (v.length ? Math.min(...v) : ate / 2) - folga));
    return { x: lugar(b.map((x) => x.x), 60, 780), y: lugar(b.map((x) => x.y), 90, 520), width: 620, height: 330 };
  };
  /** Toca e para as duas telas no mesmo instante da cena. */
  const parados = async (nome: string, s: number, tocar: () => Promise<unknown>) => {
    let gravado = 0;
    const espera = Promise.all([n, j].map((p) => p.evaluate((x) => (window as unknown as { __m: Maquina }).__m.parar(x), s).then((parou) => (parou === null ? null : { parou, chegou: Date.now() - gravado - parou * 6000 }))));
    await tocar(); gravado = Date.now();
    const [vn, vj] = await espera;
    if (FOTOS) await Promise.all(([["n", n], ["j", j]] as const).map(async ([q, p]) => p.screenshot({ path: `${FOTOS}/${nome}-${q}.png`, clip: await doMapa(p) })));
    await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(1))));
    return { viram: vn !== null && vj !== null, chegou: `${[vn, vj].map((x) => (x === null ? "—" : `chegou em ${(x.chegou / 1000).toFixed(1)} s, parou em ${x.parou.toFixed(3)}`)).join(" | ")}` };
  };
  const vistas = async (p: Page) => maquina(p, (m) => m.vistas.splice(0));
  /** O registro escrito antes de o canal assinar se perde: ataca até as duas telas mostrarem. */
  const aquecer = async () => {
    for (let i = 0; i < 4; i++) {
      await gravar("Corvo", "Sentinela");
      const chegou = await esperarAte(async () => (await maquina(n, (m) => m.vistas.length)) > 0 && (await maquina(j, (m) => m.vistas.length)) > 0, 8000);
      await quieta();
      await Promise.all([vistas(n), vistas(j)]);
      if (chegou !== null) return;
    }
    throw new Error("As telas não receberam nenhum ataque.");
  };
  return { n, j, id, entrar, gravar, quieta, parados, vistas, aquecer, errosDePagina, campaignId, sceneId };
}
type Mesa = Awaited<ReturnType<typeof montarMesa>>;

// ── As partes ───────────────────────────────────────────────────────

/** Um ataque pela interface, do clique ao fim. */
async function troca({ n, j, id, quieta, vistas, errosDePagina }: Mesa) {
  const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`), faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
  if (await t(n, "combate-janela-narrador").count()) await t(n, "combate-janela-narrador").getByRole("button", { name: "Fechar" }).click();
  const atacar = async () => {
    await j.locator(`[data-testid="combate-placa-${id("Corvo")}"]`).click();
    await j.waitForTimeout(900);
    const b = (await j.locator(`.rv-token[data-token-id="${id("Sentinela")}"]`).first().boundingBox())!;
    await j.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
    await t(j, "combate-cartao").waitFor();
    await t(j, "combate-cartao").locator(".atk", { hasText: "Metralhadora" }).click();
    await t(j, "combate-ajustar").click();
    for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
    const a = (await t(j, "combate-atacar").boundingBox())!;
    await j.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await j.mouse.down(); await j.waitForTimeout(60); await j.mouse.up();
  };
  await atacar();
  const saiu = await Promise.all([n, j].map((p) => esperarAte(async () => (await faixa(p, "regiao").count()) > 0, 25000)));
  await n.waitForTimeout(300);
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/troca-n.png` }), j.screenshot({ path: `${FOTOS}/troca-j.png` })]);
  const limpou = await quieta(), [vn, vj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("T1 (um ataque de verdade toca uma vez em cada tela)", saiu.every((x) => x !== null) && vn.length === 1 && vj.length === 1, JSON.stringify([vn, vj].map((v) => v.map((x) => x.rotulos))));
  registrar("T2 (as duas mostram a palavra da faixa)", [vn, vj].every((v) => v[0]?.rotulos.join() === "Atingido"), "");
  registrar("T3 (os dois corpos se mexem)", [vn, vj].every((v) => v[0]?.mexeu.includes(id("Corvo")) && v[0]?.mexeu.includes(id("Sentinela"))), "");
  registrar("T4 (no fim não sobra nada)", limpou, JSON.stringify([await sobras(n), await sobras(j)]));

  await t(n, "troca-corrigir").click();
  await t(n, "combate-troca").getByRole("button", { name: "Ajustar rolagem" }).click();
  await t(n, "troca-cobertura-3").click();
  const cobriu = await esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 9000);
  await n.waitForTimeout(500); await quieta();
  const [cn, cj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("T5 (a defesa corrigida toca a cena do novo resultado)", cobriu !== null && [cn, cj].every((v) => v.length === 1 && v[0].rotulos.join() === "Coberto"), JSON.stringify([cn, cj].map((v) => v.map((x) => x.rotulos))));

  // Volta a acertar e, com a cena no ar, o narrador recusa.
  await t(n, "troca-cobertura-0").click();
  await esperarAte(async () => (await maquina(n, (m) => m.vistas.length)) > 0, 9000);
  await t(n, "combate-troca").getByRole("button", { name: "Recusar" }).click();
  const tirou = await esperarAte(async () => limpa(await sobras(j)) && (await faixa(j).count()) === 0, 9000);
  registrar("T6 (recusar tira tudo da tela)", tirou !== null && limpa(await sobras(n)), `${tirou}ms`);

  registrar("T7 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** Cada desfecho, parado no mesmo instante nas duas telas. */
async function cenas({ n, j, gravar, quieta, parados, vistas, aquecer, errosDePagina }: Mesa) {
  await aquecer();
  const errou = { acertou: false, margem: -2, totalDefesa: 17, regioesPermitidas: [], sobrecarga: "normal" };
  const LISTA: [string, number, string, () => Promise<unknown>][] = [
    ["acerta", 0.12, "Atingido", () => gravar("Corvo", "Sentinela")],
    ["esquiva", 0.16, "Esquivou", () => gravar("Corvo", "Sentinela", errou)],
    ["erra", 0.12, "Escapou", () => gravar("Corvo", "Sentinela", { ...errou, usouReacao: false })],
    ["bloqueia", 0.14, "Bloqueou", () => gravar("Sentinela", "Corvo", { ...errou, bloqueou: true, defesaTipo: "bloquear", defesaNome: "Bloquear" })],
    ["cobre", 0.13, "Coberto", () => gravar("Corvo", "Vigia", { ...errou, defesaNome: "Cobertura Total", defesaTipo: null })],
    ["rajada", 0.2, "Atingido", () => gravar("Corvo", "Sentinela", { disparos: 3 })],
    ["golpe", 0.13, "Atingido", () => gravar("Capanga", "Corvo", { corpoACorpo: true, projetil: false, armaNome: "Faca" })],
    ["apara", 0.12, "Aparou", () => gravar("Corvo", "Capanga", { ...errou, corpoACorpo: true, projetil: false, armaNome: "Faca", defesaTipo: "aparar", defesaNome: "Aparar" })],
    ["dois", 0.3, "Atingido", () => gravar("Corvo", ["Sentinela", "Vigia"])],
  ];
  for (const [nome, s, palavra, tocar] of LISTA) {
    const { viram, chegou } = await parados(`cena-${nome}`, s, tocar), limpou = await quieta(), [vn, vj] = await Promise.all([vistas(n), vistas(j)]);
    registrar(`C ${nome} (igual nas duas telas e some)`, viram && limpou && [vn, vj].every((v) => v.length === 1 && v[0].rotulos.join() === palavra), `${chegou} ${JSON.stringify([vn, vj].map((v) => v.map((x) => x.rotulos)))}${limpou ? "" : ` sobrou ${JSON.stringify([await sobras(n), await sobras(j)])}`}`);
  }
  registrar("C erros (nenhum nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** O que não é desenho: a fila, o que se desfaz, o que é só do narrador e o que é velho. */
async function fila({ n, j, gravar, quieta, vistas, aquecer, errosDePagina }: Mesa) {
  await aquecer();
  const ordem = () => Promise.all([n, j].map((p) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".rv-token[data-token-id]")].map((e) => e.dataset.tokenId).join())));
  const errou = { acertou: false, margem: -2, totalDefesa: 17, regioesPermitidas: [] }, daFrente = await ordem(), rotulos = async (p: Page) => maquina(p, (m) => m.vistas.flatMap((x) => x.rotulos));
  await gravar("Corvo", "Sentinela"); await gravar("Bento", "Sentinela", errou);
  await esperarAte(async () => (await rotulos(j)).length > 1 && (await rotulos(n)).length > 1, 15000);
  await quieta();
  const [fn, fj] = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.flatMap((x) => x.rotulos).join());
  registrar("L1 (dois ataques no mesmo alvo: um depois do outro)", fn === "Atingido,Esquivou" && fj === fn, `${fn} | ${fj}`);

  const grupoId = await gravar("Capanga", "Corvo", { corpoACorpo: true, projetil: false, armaNome: "Faca" });
  await esperarAte(async () => (await sobras(j)).emCena, 15000);
  await gravar("Capanga", "Corvo", {}, { tipo: "attack_cancelled", grupoId });
  const t0 = Date.now(), sumiu = await quieta();
  registrar("L2 (cancelado com a cena no ar: sai da tela)", sumiu, `${Date.now() - t0}ms ${sumiu ? "" : JSON.stringify([await sobras(n), await sobras(j)])}`);
  registrar("L3 (os tokens voltam à ordem deles)", JSON.stringify(await ordem()) === JSON.stringify(daFrente));

  await Promise.all([vistas(n), vistas(j)]);
  await gravar("Sentinela", "Corvo", {}, { so: "gm" });
  await esperarAte(async () => (await rotulos(n)).length > 0, 15000);
  await n.waitForTimeout(1500); await quieta();
  const [gn, gj] = await Promise.all([rotulos(n), rotulos(j)]);
  registrar("L4 (registro só do narrador toca só para ele)", gn.join() === "Atingido" && gj.length === 0, JSON.stringify([gn, gj]));

  await j.reload({ waitUntil: "load", timeout: 30000 });
  await j.waitForSelector('[data-testid="combate-troca"]', { timeout: 30000 });
  await j.waitForTimeout(2500);
  registrar("L5 (quem recarrega não vê ataque antigo)", (await vistas(j)).length === 0);
  await gravar("Corvo", "Sentinela");
  registrar("L6 (e vê o próximo)", (await esperarAte(async () => (await rotulos(j)).join() === "Atingido", 15000)) !== null);
  registrar("L7 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** A Vigia está atrás da parede, no escuro; a Sentinela, sob uma luz. */
async function visao({ n, j, id, gravar, quieta, parados, vistas, errosDePagina }: Mesa) {
  const ve = (nome: Nome) => j.locator(`.rv-token[data-token-id="${id(nome)}"]`).count();
  registrar("V0 (o jogador vê a Sentinela e não vê a Vigia)", (await ve("Sentinela")) === 1 && (await ve("Vigia")) === 0, "");
  await n.waitForTimeout(500);
  const passo = async (nome: string, s: number, tocar: () => Promise<unknown>) => { await parados(`visao-${nome}`, s, tocar); await quieta(); return Promise.all([vistas(n), vistas(j)]); };
  const [an, aj] = await passo("visto", 0.12, () => gravar("Corvo", "Sentinela"));
  registrar("V1 (alvo à vista: as duas telas)", [an, aj].every((v) => v[0]?.rotulos.join() === "Atingido"), JSON.stringify([an, aj].map((v) => v.map((x) => x.rotulos))));
  const [bn, bj] = await passo("alvo-escondido", 0.12, () => gravar("Corvo", "Vigia"));
  registrar("V2 (alvo escondido: só o narrador lê a etiqueta)", bn[0]?.rotulos.join() === "Atingido" && bj.every((x) => !x.rotulos.length && !x.mexeu.includes(id("Vigia"))), JSON.stringify([bn, bj].map((v) => v.map((x) => x.rotulos))));
  const [cn, cj] = await passo("vem-do-escuro", 0.12, () => gravar("Vigia", "Corvo"));
  registrar("V3 (tiro que vem do escuro: o jogador vê chegar)", [cn, cj].every((v) => v[0]?.rotulos.join() === "Atingido") && !cj[0]?.mexeu.includes(id("Vigia")), "");
  // As mesas de verdade abrem assim: o combate já começado e a visão ligada.
  let inteiras = 0;
  for (let i = 0; i < 2; i++) inteiras += (await Promise.all([n, j].map(async (p) => {
    await p.reload({ waitUntil: "load", timeout: 30000 });
    return p.waitForSelector(`.rv-token[data-token-id="${id("Corvo")}"]`, { timeout: 20000 }).then(() => p.waitForTimeout(1200)).then(() => 1, () => 0);
  }))).reduce((a, b) => a + b, 0);
  registrar("V4 (abrir do zero com combate e visão ligados)", inteiras === 4, `${inteiras} de 4`);
  await gravar("Corvo", "Sentinela");
  registrar("V5 (e o próximo ataque toca)", (await esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 15000)) !== null);
  registrar("V6 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** Com chuva, tempestade, luz e visão: o ritmo dos quadros parado, com a faixa da troca e sem cena, e com a cena. */
async function fluidez({ n, j, entrar, gravar }: Mesa) {
  const resumo = (l: number[]) => { const q = [...l].sort((a, b) => a - b), de = (x: number) => +(q[Math.min(q.length - 1, Math.floor(q.length * x))] ?? 0).toFixed(1); return { quadros: q.length, meio: de(0.5), p95: de(0.95), pior: de(1) }; };
  const medir = async (p: Page, durante: () => Promise<void>) => {
    await maquina(p, (m) => { m.quadros.length = m.pintor.length = 0; m.medindo = true; });
    await durante();
    const r = await maquina(p, (m) => { m.medindo = false; return { quadros: m.quadros.slice(), pintor: m.pintor.slice() }; });
    return { ritmo: resumo(r.quadros), pintor: resumo(r.pintor) };
  };
  const atacar = (p: Page, arma: string) => async () => { for (let i = 0; i < 3; i++) { await gravar("Corvo", "Sentinela", { disparos: 3, armaNome: arma }); await p.waitForTimeout(1300); } };
  // Uma mesa por vez, como na máquina de cada pessoa.
  await n.goto("about:blank");
  for (const [quem, p, outra] of [["jogador", j, n], ["narrador", n, j]] as const) {
    await outra.goto("about:blank");
    if (p === n) await entrar(p);
    await p.waitForTimeout(1500);
    const parado = await medir(p, () => p.waitForTimeout(3000)), faixa = await medir(p, atacar(p, "Esferas de Impacto"));
    await p.waitForTimeout(1000);
    const cena = await medir(p, atacar(p, "Metralhadora"));
    registrar(`F ${quem} (a cena não muda o ritmo)`, cena.ritmo.meio <= faixa.ritmo.meio * 1.2 + 1 && cena.ritmo.p95 <= faixa.ritmo.p95 * 1.2 + 8, JSON.stringify({ parado: parado.ritmo, "só a faixa": faixa.ritmo, "com a cena": cena.ritmo }));
    registrar(`F ${quem} (o desenho cabe folgado no quadro)`, cena.pintor.quadros > 30 && faixa.pintor.quadros === 0 && cena.pintor.p95 < 4, `ms por quadro ${JSON.stringify(cena.pintor)}`);
  }
}

const PARTES = { troca, cenas, fila, visao, fluidez };
async function main() {
  const so = process.env.SO as keyof typeof PARTES | undefined;
  for (const parte of so ? [so] : (Object.keys(PARTES) as (keyof typeof PARTES)[])) {
    const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
    let mesa: Mesa | null = null;
    try { mesa = await montarMesa(browser, parte); await PARTES[parte](mesa); }
    catch (e) {
      if (FOTOS) await Promise.all([mesa?.n.screenshot({ path: `${FOTOS}/erro-${parte}-n.png` }), mesa?.j.screenshot({ path: `${FOTOS}/erro-${parte}-j.png` })]).catch(() => {});
      console.error(mesa?.errosDePagina.slice(0, 5).join("\n") ?? "");
      throw e;
    } finally { await browser.close(); }
  }
}
main().catch((e) => { falhou++; console.error("\ncheck-vtt-animacoes FALHOU:\n", e instanceof Error ? e.message : e); }).finally(async () => {
  await limpar().catch(() => {});
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
});
