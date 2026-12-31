/**
 * As habilidades de família do Arsenal 1.5 jogadas na mesa, com narrador e
 * jogador ao mesmo tempo: o jogador ataca pela tela, o narrador desfaz. Cada
 * parte monta a própria mesa.
 *
 * Uso: SO=flatline npx tsx tests/e2e/check-vtt-familias.ts   (as partes estão em PARTES; FOTOS=<pasta> guarda telas)
 */

import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local", quiet: true });
const env = (nome: string) => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345", PREFIXO = "zz_e2e_familias", FOTOS = process.env.FOTOS, SO = process.env.SO ?? "flatline";

let falhou = 0;
const registrar = (oque: string, ok: boolean, detalhe: unknown = "") => { if (!ok) falhou++; console[ok ? "log" : "error"](`${ok ? "ok" : "FALHA"} - ${oque}: ${typeof detalhe === "string" ? detalhe : JSON.stringify(detalhe)}`); };
const esperarAte = async (cond: () => Promise<boolean>, teto = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < teto) { if (await cond()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

type Casa = [number, number];
const L = "armas_", M = (slug: string, nome: string, mais: Record<string, unknown> = {}): [string, string, Record<string, unknown>] => [L + slug, nome, mais], TIROS = { municaoAtual: 20 };
/** O que o Corvo (casa 4, 9) empunha em cada parte e onde está cada um. */
const MONTAGEM: Record<string, { armas: [string, string, Record<string, unknown>][]; onde?: Record<string, Casa>; /** O que muda no token. */ token?: Record<string, Record<string, unknown>> }> = {
  sintonia: { armas: [M("fl_1_razor_adaga", "FL-1 Razor")], onde: { Sentinela: [5, 9] } },
  flatline: { armas: [M("fl_1_razor_adaga", "FL-1 Razor")], onde: { Sentinela: [5, 9] } },
  tesouras: { armas: [M("fl_1_scizzors_facas_de_combate", "FL-1 Scizzors"), M("fl_1_scizzors_facas_de_combate", "FL-1 Scizzors")], onde: { Sentinela: [5, 9] } },
  edgelord: { armas: [M("fl_2_edgelord_espada_longa", "FL-2 Edgelord")], onde: { Sentinela: [5, 9] } },
  guillotine: { armas: [M("fl_5_guillotine_machado_de_guerra", "FL-5 Guillotine")], onde: { Sentinela: [5, 9] } },
  revenant: { armas: [M("rv_4_shiv_faca", "RV-4 Shiv")], onde: { Sentinela: [8, 9], Vigia: [11, 5] } },
  revenant_fica: { armas: [M("rv_4_shiv_faca", "RV-4 Shiv")], onde: { Sentinela: [8, 9], Vigia: [6, 9] } },
  striker: { armas: [M("sk_24_blue_hawk_arco_composto", "SK-24 Blue Hawk", { municaoAtual: 1 })] },
  sidewinder: { armas: [M("sw_9_ghostline_pistola_pesada", "SW-9 Ghostline", TIROS)], onde: { Vigia: [11, 11] } },
  spiral: { armas: [M("sw_22_spiral_submetralhadora", "SW-22 Spiral", TIROS)], onde: { Vigia: [11, 11], Capanga: [12, 7] } },
  spiral_dividida: { armas: [M("sw_22_spiral_submetralhadora", "SW-22 Spiral", TIROS)], onde: { Vigia: [11, 9], Capanga: [12, 7] }, token: { Vigia: { direcao: 3, condicoes: ["inconsciente"] } } },
  aftershock: { armas: [M("as_10_overdrive_pistola_pesada", "AS-10 Overdrive", TIROS)], onde: { Sentinela: [16, 9] } },
  wrecker: { armas: [M("as_127_wrecker_rifle_antimaterial", "AS-127 Wrecker", TIROS)], onde: { Corvo: [1, 9], Sentinela: [33, 9] } },
  deadlock: { armas: [M("dl_21_reaper_submetralhadora", "DL-21 Reaper", TIROS)] },
  blackbloom: { armas: [M("bb_14_sprawl_espingarda", "BB-14 Sprawl", TIROS)], onde: { Sentinela: [7, 9], Vigia: [6, 10] } },
  concentrado: { armas: [M("bb_14_sprawl_espingarda", "BB-14 Sprawl", TIROS)], onde: { Sentinela: [7, 9] } },
  varredura: { armas: [M("ko_7_overreach_manoplas", "KO-7 Overreach")], onde: { Sentinela: [6, 9], Vigia: [7, 8] } },
  overreach: { armas: [M("ko_7_overreach_manoplas", "KO-7 Overreach")], onde: { Sentinela: [6, 9] } },
  ariete: { armas: [M("ko_18_jawbreaker_manoplas", "KO-18 Jawbreaker")], onde: { Sentinela: [5, 9] } },
  uppercut: { armas: [M("ko_18_jawbreaker_manoplas", "KO-18 Jawbreaker")], onde: { Sentinela: [5, 9] } },
  martelo: { armas: [M("ko_40_sledge_manoplas", "KO-40 Sledge")], onde: { Sentinela: [5, 9], Vigia: [5, 8] } },
  sismico: { armas: [M("ko_40_sledge_manoplas", "KO-40 Sledge")], onde: { Sentinela: [6, 9], Vigia: [7, 8] } },
  feixe: { armas: [M("carabina_de_feixe", "Carabina de Feixe", TIROS)] },
  neurochoque: { armas: [M("pistola_voltaica", "Pistola Voltaica", TIROS)], onde: { Sentinela: [7, 9] } },
  voltaica: { armas: [M("metralhadora_de_arco", "Metralhadora de Arco", TIROS)], onde: { Sentinela: [7, 9], Vigia: [7, 8] } },
  objeto: { armas: [M("as_127_wrecker_rifle_antimaterial", "AS-127 Wrecker", TIROS)], onde: { Corvo: [1, 9], Sentinela: [33, 9] } },
  chamada: { armas: [M("rv_4_shiv_faca", "RV-4 Shiv")], onde: { Sentinela: [8, 9], Vigia: [6, 9] } },
  vibora: { armas: [M("vibora_faca_de_combate", "Víbora (Faca de Combate)")], onde: { Sentinela: [5, 9] } },
  espectro: { armas: [M("espectro_pistola", "Espectro (Pistola)")] },
  frenesi: { armas: [M("frenesi_laminas_duplas", "Frenesi (Lâminas Duplas)"), M("frenesi_laminas_duplas", "Frenesi (Lâminas Duplas)")], onde: { Sentinela: [5, 9], Vigia: [9, 9] } },
  brasa: { armas: [M("brasa_facao", "Brasa (Facão)")], onde: { Sentinela: [5, 9], Vigia: [5, 8] } },
  labareda: { armas: [M("brasa_facao", "Brasa (Facão)")], onde: { Sentinela: [6, 9], Vigia: [7, 8] } },
  voragem: { armas: [M("voragem_machadinha", "Voragem (Machadinha)")], onde: { Sentinela: [5, 9] } },
  fulminante: { armas: [M("fulminante_lanca", "Fulminante (Lança)")], onde: { Sentinela: [5, 9] } },
  vigilia: { armas: [M("vigilia_arco_recurvo", "Vigília (Arco Recurvo)", { municaoAtual: 1 })] },
  sombra: { armas: [M("sombra_besta_composta", "Sombra (Besta Composta)", { municaoAtual: 1 })] },
  ruina: { armas: [M("ruina_katana", "Ruína (Katana)")], onde: { Sentinela: [5, 9] } },
  motosserra: { armas: [M("motosserra", "Motosserra", { municaoAtual: 1 }), ["ferramentas_e_utilidades_bateria_runica", "Bateria rúnica", { estado: "acesso_rapido", categoria: "ferramenta" }]], onde: { Sentinela: [5, 9] } },
  disruptor: { armas: [M("disruptor", "Disruptor", TIROS)], onde: { Sentinela: [7, 9] } },
};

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
  const sceneId = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: SO === "objeto" || SO === "wrecker" ? 48 : 24, altura: 18 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" }));
  const item = (itemSlug: string, itemNome: string, estado: string, mais: Record<string, unknown> = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria: itemSlug.startsWith("armas_") ? "arma" : "ferramenta", quantidade: 1, estado, adquiridoEm: "2026-12-01T00:00:00Z", ...mais });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) }));
    return id;
  };
  const montagem = MONTAGEM[SO];
  if (!montagem) throw new Error(`Parte desconhecida: ${SO}. Há: ${Object.keys(MONTAGEM).join(", ")}`);
  const corvoId = await ficha("Corvo", jogador.id, {
    atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: SO === "chamada" ? 12 : 3, luta: 3 }, recursos_atuais: { pv: 60 },
    inventario: montagem.armas.map(([slug, nome, mais]) => item(slug, nome, "empunhado", mais)),
  });
  await certo(admin.from("character_controllers").insert({ character_id: corvoId, campaign_id: campaignId, user_id: jogador.id }));
  const sentinelaId = await ficha("Sentinela", narrador.id, { niveis_vertente: {}, atributos: { corpo: 1 }, pericias: { reflexos: 1 }, recursos_atuais: { pv: 60 }, inventario: [] });
  const comum = { scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true };
  const ONDE: Record<string, [number, number]> = { Corvo: [4, 9], Sentinela: [10, 9], Vigia: [11, 9], Capanga: [17, 5], ...MONTAGEM[SO]?.onde };
  const tokens = await certo(admin.from("vtt_tokens").insert(Object.entries(ONDE).map(([nome, [q, r]]) => ({ ...comum, q, r, nome, sigla: nome.slice(0, 2).toUpperCase(), lado: nome === "Corvo" ? "pj" : "pn", character_id: nome === "Corvo" ? corvoId : nome === "Sentinela" ? sentinelaId : null, direcao: 0, condicoes: [], ...montagem.token?.[nome] }))).select("id, nome")) as { id: string; nome: string }[];
  const id = (nome: string) => tokens.find((x) => x.nome === nome)!.id;

  const logs = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at")).data ?? []).map((l) => l.payload as Record<string, unknown>);
  // A caixa que protege a Sentinela da Wrecker, a 30 m.
  const caixa = SO === "objeto" ? (await certo(admin.from("vtt_objects").insert({ scene_id: sceneId, campaign_id: campaignId, nome: "Caixa", preset: "caixa", grau_cobertura: "maior", categoria: "media", pd: 10, pd_max: 10 }).select("id").single()))!.id as string : null;
  if (caixa) await certo(admin.from("vtt_object_cells").insert({ object_id: caixa, scene_id: sceneId, q: 32, r: 9 }));
  type Conj = { id: string; magia: string; tipo: string; origem?: string | null; para: { nome: string } | null; lugar: { c: { q: number; r: number } } | null; fim: unknown; desfeita: boolean; escondida?: boolean; resposta: { passou: boolean } | null; jogada?: { total: number; desvio?: number } | null };
  /** O último estado de cada teste, na ordem em que nasceram. */
  const testes = async () => { const { data } = await admin.from("table_logs").select("payload, visibility").eq("campaign_id", campaignId).not("payload->conjuracao", "is", null).order("created_at"); const m = new Map<string, Conj & { visibility: string }>(); for (const l of data ?? []) { const c = (l.payload as { conjuracao: Conj }).conjuracao; m.set(c.id, { ...c, visibility: l.visibility as string }); } return [...m.values()]; };
  type Trilha = { rodada: number; efeitos?: { id: string; magia: string; em: string | null; lugar: unknown }[]; participantes: { id: string; paGasto: number; estado: { soltos?: { id: string; nome: string }[] } }[] };
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle()).data?.estado as Trilha | undefined;
  const efeitos = async (magia?: string) => ((await trilha())?.efeitos ?? []).filter((e) => !magia || e.magia === magia);
  const pv = async (nome: string) => { const c = nome === "Corvo" ? corvoId : sentinelaId; return ((await certo(admin.from("characters").select("payload").eq("id", c).single()))!.payload as { recursos_atuais: { pv: number } }).recursos_atuais.pv; };
  const quantos = async (slug: string) => ((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { inventario: { itemSlug: string; quantidade: number }[] }).inventario.filter((i) => i.itemSlug === slug).reduce((a, i) => a + i.quantidade, 0);
  const casa = async (nome: string) => { const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id(nome)).single(); return { q: data!.q as number, r: data!.r as number }; };
  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }), erros: string[] = [], rede: string[] = [];
  let paginas: Page[] = [];
  try {
    const abrir = async (quem: string, email: string) => {
      const { data, error } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password: SENHA });
      if (error || !data.session) throw new Error(`Falha ao logar ${quem}: ${error?.message}`);
      const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
      await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
      const p = await contexto.newPage();
      // Tudo o que a rede entrega ao jogador: o lugar da mina não pode estar aqui.
      if (quem === "jogador") {
        p.on("websocket", (w) => w.on("framereceived", (f) => { rede.push(String(f.payload)); }));
        p.on("response", (r) => { if (/text|json|component/.test(r.headers()["content-type"] ?? "") && !/\.(js|css)/.test(r.url())) void r.text().then((x) => { rede.push(x); }).catch(() => {}); });
      }
      p.on("response", (r) => { if (r.request().headers()["next-action"]) void r.text().then((x) => { const m = /"ok":false[^}]*/.exec(x); if (m) console.log(`   ${quem}: ${m[0].slice(0, 200)}`); }).catch(() => {}); });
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
      await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 75000 });
      await n.waitForTimeout(600);
    };
    /** A vez vai para alguém, com os PA inteiros e a rodada seguinte. */
    const vez = async (nome: string) => { await n.locator(`[data-testid="combate-placa-${id(nome)}"]`).click(); await n.waitForTimeout(1200); };
    const meio = async (p: Page, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    /** O ponto da tela numa casa do mapa. */
    const naCasa = async (p: Page, q: number, r: number) => { const a = await meio(p, "Capanga"), b = await meio(p, "Corvo"), A = ONDE.Capanga, B = await casa("Corvo"), passo = Math.abs(a.x - b.x) / Math.abs(A[0] + A[1] / 2 - B.q - B.r / 2); return { x: a.x + passo * (q + r / 2 - A[0] - A[1] / 2), y: a.y + passo * Math.sqrt(3) / 2 * (r - A[1]) }; };
    const clicar = async (p: Page, q: { x: number; y: number }) => { await p.mouse.move(q.x, q.y); await p.waitForTimeout(150); await p.mouse.click(q.x, q.y); await p.waitForTimeout(350); };
    const andar = async (nome: string, q: number, r: number) => { const a = await meio(n, nome), b = await naCasa(n, q, r); await n.mouse.move(a.x, a.y); await n.mouse.down(); for (let i = 1; i <= 12; i++) { await n.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); await n.waitForTimeout(25); } await n.mouse.up(); await n.waitForTimeout(1500); };
    /** A rodada termina e começa outra. */
    const virar = async () => { const era = (await trilha())!.rodada; for (let v = 0; v < 4 && (await trilha())!.rodada === era; v++) { const antes = JSON.stringify(await trilha()); await t(n, "combate-avancar").click(); await esperarAte(async () => JSON.stringify(await trilha()) !== antes, 15000); await n.waitForTimeout(1200); } };
    const escolher = async (p: Page, nome: RegExp) => { if (p === j) await p.keyboard.press("Escape"); await p.waitForTimeout(200); await t(p, "combate-magias-e-itens").click(); await p.waitForTimeout(250); await p.locator('.lsw [role="menuitem"]', { hasText: nome }).first().click(); await t(p, "combate-preparo").or(t(p, "combate-cartao")).first().waitFor(); };
    const abrir2 = async (p: Page, nome: string) => { await p.keyboard.press("Escape"); await p.waitForTimeout(250); const c = await meio(p, nome); await p.mouse.click(c.x, c.y, { button: "right" }); await t(p, "combate-cartao").waitFor(); await p.waitForTimeout(250); };
    const rolar = async (p: Page, qual: string) => {
      const alvo = t(p, qual).first(); await alvo.waitFor({ timeout: 45000 }); await esperarAte(() => alvo.isEnabled()); await p.waitForTimeout(250);
      const b = (await alvo.boundingBox())!;
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
    };
    const mais = async (p: Page, quanto: number) => { for (let i = 0; i < quanto; i++) await t(p, "combate-cartao").getByRole("button", { name: /Aumentar/ }).first().click(); };
    const magia = (p: Page, fase?: string) => p.locator(`[data-testid="combate-magia"]${fase ? `[data-fase="${fase}"]` : ""}`);
    /** O que o narrador vê: a faixa, aberta de novo se virou aba. */
    const desfazer = async () => {
      if (!(await t(n, "magia-desfazer").count())) await n.locator(".abas .aba").first().click({ timeout: 3000 }).catch(() => {});
      await t(n, "magia-desfazer").first().click();
    };
    const dizer = async (p: Page, qual: string) => (await t(p, qual).allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 260);

    const eu = async () => (await trilha())!.participantes.find((x) => x.id === id("Corvo"))!, danos = async () => (await logs("attack_damage_applied")).filter((l) => !l.desfeito);
    /** O jogador ataca pela tela, do cartão ao dano na ficha. */
    /** Cada página anota as cenas que mostrou: perguntar a uma não faz perder a da outra. */
    const anotar = () => Promise.all([n, j].map((p) => p.evaluate(() => {
      const w = window as unknown as { __cenas: string[]; __olho?: MutationObserver }; w.__cenas = []; w.__olho?.disconnect();
      w.__olho = new MutationObserver(() => { const e = document.querySelector<HTMLElement>(".cbt-etq"); if (e) w.__cenas.push(e.dataset.familia ?? "comum"); }); w.__olho.observe(document.body, { childList: true, subtree: true });
    })));
    const quemTocou = (p: Page) => p.evaluate(() => (window as unknown as { __cenas?: string[] }).__cenas?.[0] ?? null);
    const atacar = async (x: { alvo?: string; arma?: RegExp; marcar?: string[]; junto?: string[]; rajada?: boolean; /** Mais gente na mesma Rajada. */ repartir?: string[]; /** Com as Regiões à vista. */ noDano?: () => Promise<void>; /** Com o cartão pronto, antes de atacar. */ noCartao?: () => Promise<void>; /** Trajetória Serpentina: o que se faz no mapa depois de acertar. */ desvia?: () => Promise<void>; mudaDeIdeia?: boolean; /** Danos que o golpe faz. */ quantos?: number; foto?: string; /** A cena que tem que tocar. */ cena?: string } = {}) => {
      await abrir2(j, x.alvo ?? "Sentinela"); const arma = cartao.locator(".atk", { hasText: x.arma ?? new RegExp(montagem.armas[0][1].replace(/ \(.*/, "").split(" ").pop()!, "i") }).first();
      // Com a máquina ocupada, a ficha chega depois do mapa: o cartão enche quando ela chega.
      await arma.waitFor({ timeout: 60000 }); await arma.click({ position: { x: 24, y: 20 } });
      for (const m of x.marcar ?? []) await t(j, `combate-habilidade-${m}`).click();
      for (const nome of x.junto ?? []) await t(j, `combate-junto-${id(nome)}`).click();
      if (x.rajada) { await t(j, "combate-rajada").click(); for (const nome of x.repartir ?? []) await cartao.locator("button", { hasText: nome }).first().click(); }
      if (x.foto) await foto(`${SO}-${x.foto}-cartao-j`, j);
      await x.noCartao?.();
      await anotar();
      const lido = await texto(), quantosDanos = (await danos()).length;
      await t(j, "combate-ajustar").click(); for (let i = 0; i < 12; i++) await j.getByRole("button", { name: "Aumentar modificador" }).click();
      await rolar(j, "combate-atacar");
      if (x.desvia) {
        // Duas quedas de dados antes daqui: sem placa de vídeo, cada uma leva até 30 s.
        await t(j, "combate-desvio").waitFor({ timeout: 150000 });
        if (x.foto) { await foto(`${SO}-${x.foto}-desvio-j`, j); await foto(`${SO}-${x.foto}-desvio-n`, n); }
        // Não desviar tem volta: o mesmo passo abre de novo.
        if (x.mudaDeIdeia) { await t(j, "desvio-confirmar").click(); await t(j, "troca-mudar-desvio").waitFor({ timeout: 20000 }); await foto(`${SO}-naodesviou-j`, j); await t(j, "troca-mudar-desvio").click(); await t(j, "combate-desvio").waitFor({ timeout: 20000 }); }
        await x.desvia(); if (x.foto) await foto(`${SO}-${x.foto}-escolhido-j`, j);
        await t(j, "desvio-confirmar").click();
      }
      const rola = t(j, "troca-rolar-dano").first(), regiao = t(j, "troca-regiao-tronco").first();
      if (!(await esperarAte(async () => (await regiao.count()) + (await rola.count()) > 0, 150000))) throw new Error(`${SO}: o ataque não chegou ao dano`);
      if (await regiao.count()) await regiao.click();
      if (x.foto) await foto(`${SO}-${x.foto}-dano-j`, j);
      if (x.noDano) await x.noDano();
      if (x.desvia) registrar("com a defesa feita, o jogador não muda mais o desvio", (await t(j, "troca-mudar-desvio").count()) === 0);
      await rolar(j, "troca-rolar-dano");
      // Quem é atingido em separado tem o próprio dano.
      for (let feitos = 1; feitos < (x.quantos ?? 1); feitos++) {
        await esperarAte(async () => (await danos()).length >= quantosDanos + feitos, 30000);
        if ((await danos()).length >= quantosDanos + (x.quantos ?? 1)) break;
        const outra = t(j, "troca-regiao-tronco").first();
        if (!(await esperarAte(async () => (await outra.count()) + (await rola.count()) > 0, 8000))) break;
        if (await outra.count()) await outra.click();
        // O clique se perde enquanto os dados do primeiro ainda rolam: com o botão à vista, clica de novo.
        for (let v = 0; v < 3 && (await danos()).length < quantosDanos + feitos + 1; v++) { if (await rola.isEnabled({ timeout: 500 }).catch(() => false)) await rolar(j, "troca-rolar-dano"); await esperarAte(async () => (await danos()).length > quantosDanos + feitos, 9000); }
      }
      // A cena toca sozinha nas duas telas: a do jogador vira uma tira de quadros.
      const a = await meio(j, "Corvo"), b = await meio(j, x.alvo ?? "Sentinela"), clip = { x: Math.max(0, (a.x + b.x) / 2 - 280), y: Math.max(0, (a.y + b.y) / 2 - 190), width: 560, height: 380 };
      const quadros: Buffer[] = [], cenas = { n: null as string | null, j: null as string | null }, tocou = quemTocou;
      for (const t0 = Date.now(); Date.now() - t0 < 25000 && quadros.length < 14;) { cenas.j ??= await tocou(j); cenas.n ??= await tocou(n); if (cenas.j) quadros.push(await j.screenshot({ clip })); else await j.waitForTimeout(30); }
      await esperarAte(async () => !!((cenas.j ??= await tocou(j)) && (cenas.n ??= await tocou(n))), 20000);
      if (x.foto && FOTOS) quadros.forEach((q, i) => writeFileSync(`${FOTOS}/${SO}-${x.foto}-t${String(i).padStart(2, "0")}-j.png`, q));
      if (!(await esperarAte(async () => (await danos()).length >= quantosDanos + (x.quantos ?? 1), 30000))) {
        for (const tipo of ["attack_declared", "attack_defended", "attack_resolved", "attack_damage_applied"]) console.log(`   ${tipo}: ${JSON.stringify((await logs(tipo)).map((l) => [l.alvoNome, l.faixaMargem, l.dano, l.danoFormula, l.desfeito, String(l.workflowId).slice(0, 4)]))}`);
        throw new Error(`${SO}: o dano não entrou`);
      }
      return { cartao: lido, cenas, danos: (await danos()).slice(quantosDanos), golpe: (await logs("attack_declared")).at(-1)! };
    };
    /** O que se escolhe no próprio token: o que a arma deixou armado. */
    const daArma = async (nome: RegExp) => { await abrir2(j, "Corvo"); await cartao.getByRole("button", { name: nome }).or(cartao.locator("button", { hasText: nome })).first().click(); await j.waitForTimeout(400); };
    /** Do resultado à vista até o dano entrar. */
    const terminar = async () => { await anotar(); const rola = t(j, "troca-rolar-dano").first(), regiao = t(j, "troca-regiao-tronco").first(); await esperarAte(async () => (await regiao.count()) + (await rola.count()) > 0, 30000); if (await regiao.count()) await regiao.click(); if (await rola.count()) await rolar(j, "troca-rolar-dano"); };
    const assistir = async () => { const c = { n: null as string | null, j: null as string | null }, ler = quemTocou; for (const t0 = Date.now(); Date.now() - t0 < 20000 && !(c.n && c.j);) { c.j ??= await ler(j); c.n ??= await ler(n); await j.waitForTimeout(40); } return c; };
    /** O narrador desfaz o último golpe. */
    const desfazGolpe = async () => { const doMapa = t(n, "troca-desfazer").first(), b = await doMapa.waitFor({ timeout: 3000 }).then(() => doMapa, () => n.getByRole("button", { name: /^Desfazer/ }).first()); if (!(await b.count())) await n.locator(".abas .aba").first().click({ timeout: 3000 }).catch(() => {}); await b.click(); await n.waitForTimeout(800); };
    /** Desfeito, o ataque volta para antes do dano. Cancelado pela aba, devolve também o que gastou. */
    const cancelaGolpe = async () => {
      if (!(await t(n, "combate-aba").count())) await t(n, "faixa-fechar").first().click({ timeout: 5000 });
      await t(n, "combate-aba").first().click({ button: "right" }); await n.getByRole("menuitem", { name: /^Cancelar/ }).first().click(); await n.waitForTimeout(600);
    };
    const doGolpe = (l: Record<string, unknown>) => JSON.stringify({ hab: l.habilidade, extras: l.extras, custo: l.custoPa ?? l.pa }).slice(0, 300);
    /** Um ataque com a habilidade, a conta que se espera dele e o Desfazer. */
    const jogar = async (x: Parameters<typeof atacar>[0] & { nome: string; confere?: (r: Awaited<ReturnType<typeof atacar>>) => Promise<boolean> | boolean; pa?: number }) => {
      const vida = await pv("Sentinela"), pa = (await eu()).paGasto, r = await atacar({ foto: "1", ...x }), depois = await pv("Sentinela"), gasto = (await eu()).paGasto - pa;
      registrar(`${x.nome} (vale e tira vida)`, depois < vida && (x.pa === undefined || gasto === x.pa) && (await (x.confere?.(r) ?? true)), { vida, depois, gasto, golpe: doGolpe(r.golpe), cartao: r.cartao.slice(0, 200) });
      if (x.cena) registrar(`${x.nome} (a cena toca nas duas telas)`, r.cenas.j === x.cena && r.cenas.n === x.cena, r.cenas);
      await foto(`${SO}-fim-n`, n); await desfazGolpe();
      registrar(`${x.nome} (Desfazer devolve a vida)`, await esperarAte(async () => (await pv("Sentinela")) === vida, 20000), { vida, agora: await pv("Sentinela") });
      return r;
    };
    const lamina = async (nome: string, confere: (r: Awaited<ReturnType<typeof atacar>>) => boolean) => {
      await vez("Corvo"); await atacar();
      registrar(`${nome}: o primeiro golpe sintoniza`, await esperarAte(async () => (await efeitos()).some((e) => /sintonia/.test(e.magia) && e.em === id("Sentinela")), 10000), await efeitos());
      await vez("Sentinela"); await vez("Corvo");
      const vida = await pv("Sentinela"), r = await atacar({ foto: "2" });
      registrar(`${nome}: o segundo ressoa`, (await pv("Sentinela")) < vida && confere(r), { golpe: doGolpe(r.golpe), danos: r.danos.map((d) => [d.dano, d.danoBruto, JSON.stringify(d.extras ?? "")]), cartao: r.cartao.slice(0, 260) });
      await foto(`${SO}-fim-n`, n); await desfazGolpe();
      registrar(`${nome}: Desfazer o segundo devolve a vida e mantém a Sintonia`, await esperarAte(async () => (await pv("Sentinela")) === vida, 20000) && (await efeitos()).some((e) => /sintonia/.test(e.magia)), { vida, agora: await pv("Sentinela"), efeitos: (await efeitos()).map((e) => e.magia) });
    };
    /** Caído: na ficha de quem tem uma; nos outros, no combate. */
    const caido = async (nome: string) => /"(slug|id|nome|tipo)":"ca[ií]do"[^}]*"ativa":true|"ativa":true[^}]*"ca[ií]do"/i.test(JSON.stringify(((await certo(admin.from("characters").select("payload").eq("id", nome === "Corvo" ? corvoId : sentinelaId).single()))!.payload as { condicoes_ativas?: unknown }).condicoes_ativas ?? [])) || /"cond":\{[^}]*"caido":true/.test(JSON.stringify((await trilha())!.participantes.find((x) => x.id === id(nome))));
    const noMapa = async (nome: string) => { const q = await meio(j, nome); await j.mouse.move(q.x, q.y); await j.waitForTimeout(250); await j.mouse.click(q.x, q.y); await j.waitForTimeout(250); };
    const PARTES: Record<string, () => Promise<void>> = {
      striker: async () => { await vez("Corvo"); await jogar({ nome: "Sobretensão 1d10", marcar: ["sobretensao_1"], pa: 3, cena: "striker" }); },
      async sidewinder() {
        await vez("Corvo");
        const r = await jogar({ nome: "Ghostline desvia para o Vigia", desvia: () => noMapa("Vigia"), mudaDeIdeia: true, quantos: 2, cena: "serpentina", confere: async () => (await logs("attack_declared")).some((l) => (l.habilidade as { desvioDe?: string } | undefined)?.desvioDe) });
        registrar("um dano só no primeiro, metade no segundo", r.danos.length === 2, r.danos.map((d) => [(d.alvo as { nome?: string })?.nome, d.danoBruto, d.dano]));
      },
      async spiral() {
        await vez("Corvo");
        const botao = async () => (await t(j, "desvio-confirmar").innerText()).trim(), arcos = () => t(j, "desvio-arco").count();
        const r = await jogar({
          nome: "Spiral: três disparos, dois destinos", rajada: true, quantos: 3, cena: "serpentina",
          async desvia() {
            const antes = await botao();
            await noMapa("Vigia"); const um = [await botao(), await arcos()];
            await noMapa("Capanga"); await noMapa("Capanga"); const tres = await arcos(), calmo = await t(j, `desvio-pode-${id("Vigia")}`).count();
            await noMapa("Capanga"); const volta = await arcos();
            await noMapa("Capanga");
            registrar("escolher, desfazer e escolher de novo", /não desviar/i.test(antes) && /^desviar$/i.test(String(um[0])) && um[1] === 1 && tres === 3 && calmo === 0 && volta === 2 && (await arcos()) === 3, { antes, um, tres, calmo, volta });
          },
          confere: async () => (await logs("attack_declared")).filter((l) => (l.habilidade as { desvioDe?: string } | undefined)?.desvioDe).length === 2,
        });
        registrar("dois na mesma criatura somam num golpe só, com metade do dano", JSON.stringify((await logs("attack_damage_applied")).filter((l) => l.metade === true).map((l) => l.disparos).sort()) === "[1,2]", r.danos.map((d) => [(d.alvoOriginal as { nome?: string })?.nome, d.danoFormula, d.danoBruto, d.dano]));
      },
      async spiral_dividida() {
        await vez("Corvo");
        const r = await jogar({
          nome: "Spiral na Rajada dividida", rajada: true, repartir: ["Vigia"], quantos: 3, cena: "serpentina",
          // Dois disparos acertaram a Sentinela e um, o Vigia: um segue para o Capanga, e os outros dois trocam de alvo.
          async noCartao() {
            const chave = (nome: string) => t(j, `combate-cego-${id(nome)}`), marcada = async (nome: string) => ((await chave(nome).count()) ? await chave(nome).getAttribute("aria-pressed") : null);
            registrar("o outro alvo também fica marcado no mapa", (await t(j, `combate-tambem-${id("Vigia")}`).count()) === 1);
            const vi = (await j.locator(`.rv-token[data-token-id="${id("Vigia")}"]`).first().boundingBox())!, c = (await cartao.boundingBox())!;
            registrar("o cartão não cobre quem divide a Rajada", c.x >= vi.x + vi.width - 8, [vi.x + vi.width, c.x]);
            const antes = [await marcada("Sentinela"), await marcada("Vigia")]; await chave("Sentinela").click(); const sem = await marcada("Sentinela"); await chave("Sentinela").click();
            registrar("o Ponto cego é de cada um: só quem está de costas", JSON.stringify([antes, sem, await marcada("Sentinela")]) === '[["true",null],"false","true"]', { antes, sem });
          },
          async noDano() {
            const linhas = async (p: Page) => (await faixa(p).locator(".mrw").allInnerTexts()).map((x) => x.replace(/\s+/g, " ")), l = await linhas(j);
            registrar("a faixa diz de que disparo vem cada metade", /\+ metade do disparo 3/.test(l[0]) && /\+ metade do disparo 2/.test(l[1]) && /metade do disparo 1/.test(l[2]) && !/\+/.test(l[2].replace(/CD.*?\+/, "")), l);
            await n.getByRole("button", { name: /^Responder por/ }).first().click(); await n.waitForTimeout(400); await foto(`${SO}-responde-n`, n);
            const vaza = await faixa(n).locator(".mrw").evaluateAll((ls) => ls.flatMap((e) => { const a = e.querySelector(".nmx")!, b = e.querySelector(".sgr"), fim = Math.max(...[...a.querySelectorAll("*")].map((q) => q.getBoundingClientRect().right)); return b && fim > b.getBoundingClientRect().left ? [`${e.textContent} ${fim}`] : []; }));
            registrar("o nome, a CD e o desvio não encostam nas Regiões", vaza.length === 0, vaza);
          },
          async desvia() { for (const nome of ["Capanga", "Vigia"]) await noMapa(nome); const azul = await t(j, "desvio-sai").evaluate((e) => ({ l: e.getBoundingClientRect().left, fim: e.nextElementSibling === null || !e.nextElementSibling.matches(".cbt-alvo.al") })), v = (await j.locator(`.rv-token[data-token-id="${id("Vigia")}"]`).first().boundingBox())!;
            registrar("quem desvia agora fica azul mesmo tendo recebido um disparo", Math.abs(azul.l - v.x) < 16 && azul.fim, [azul, v.x]); await foto(`${SO}-azul-j`, j); await noMapa("Sentinela"); const n3 = await t(j, "desvio-arco").count(); registrar("um arco por disparo, cada um de quem ele acertou", n3 === 3, n3); },
          confere: async () => (await logs("attack_damage_applied")).filter((l) => ((l.extras ?? []) as { nome: string }[]).some((q) => q.nome === "Desvio")).length === 2,
        });
        const cegos = (await logs("attack_declared")).filter((l) => !(l.habilidade as { desvioDe?: string } | undefined)?.desvioDe).map((l) => [(l.alvoOriginal as { nome: string }).nome, l.pontoCego === true, ((l.ajustesAtaque ?? []) as { nome: string }[]).some((q) => q.nome === "Ponto cego")]);
        registrar("o +1 do Ponto cego entra só contra quem está de costas", JSON.stringify(cegos.slice(0, 2).sort((p, q) => String(p[0]).localeCompare(String(q[0])))) === '[["Sentinela",true,true],["Vigia",false,false]]', cegos);
        registrar("em quem já foi atingido o desvio soma no golpe", r.danos.length === 3, r.danos.map((d) => [(d.alvoOriginal as { nome?: string })?.nome, d.danoFormula, d.danoBruto, d.dano, JSON.stringify(d.extras ?? [])]));
      },
      aftershock: async () => { await vez("Corvo"); await jogar({ nome: "Overdrive a 12 m", cena: "aftershock", confere: (r) => /"acelera":true/.test(JSON.stringify(r.golpe)) && /1d12/.test(r.cartao) }); },
      deadlock: async () => { await vez("Corvo"); await jogar({ nome: "Reaper em Rajada", rajada: true, cena: "deadlock" }); },
      blackbloom: async () => { await vez("Corvo"); const r = await jogar({ nome: "Sprawl em cone", marcar: ["aberto"], quantos: 2, cena: "aberto" }); registrar("o Ponto cego fica na linha de cada um e sai da conta de baixo", /Sentinela Ponto cego \+1/.test(r.cartao) && !/1d10 .*Ponto cego/.test(r.cartao.replace(/\s+/g, " ")), r.cartao.replace(/\s+/g, " ").slice(-160)); registrar("um resultado por criatura no cone", r.danos.length === 2, r.danos.map((d) => [(d.alvo as { nome?: string })?.nome, d.dano])); },
      concentrado: async () => { await vez("Corvo"); await jogar({ nome: "Sprawl concentrado", cena: "concentrado" }); },
      varredura: async () => { await vez("Corvo"); const r = await jogar({ nome: "Varredura Extensível", marcar: ["varredura"], junto: ["Vigia"], quantos: 2, cena: "varredura", pa: 3 }); registrar("acerta as duas criaturas", r.danos.length === 2, r.danos.length); },
      overreach: async () => { await vez("Corvo"); await jogar({ nome: "Overreach a 2 m", cena: "punho" }); },
      async uppercut() {
        await vez("Corvo");
        await jogar({ nome: "Uppercut Propulsado", marcar: ["uppercut"], pa: 3, cena: "uppercut", confere: () => esperarAte(() => caido("Sentinela"), 8000) });
        registrar("Desfazer levanta o alvo", await esperarAte(async () => !(await caido("Sentinela")), 15000));
      },
      ariete: async () => { await vez("Corvo"); await jogar({ nome: "Punho-Aríete", marcar: ["ariete"], pa: 3, cena: "ariete", confere: (r) => /Aríete/.test(JSON.stringify(r.golpe.extras)) }); },
      async sismico() {
        await vez("Corvo");
        const r = await jogar({ nome: "Impacto Sísmico", marcar: ["sismico"], quantos: 2, pa: 3, cena: "sismico", confere: () => esperarAte(() => caido("Sentinela"), 8000) });
        registrar("os dois só puderam Resistir", (await logs("attack_defended")).every((l) => l.defesaNome === "Resistir"), (await logs("attack_defended")).map((l) => [l.defesaNome, l.parcelasDefesa]));
        registrar("dano 1d6 sem Corpo, dobrado no crítico", r.golpe.danoFormula === "1d6", r.danos.map((d) => [d.danoFormula, d.danoBruto, d.faixaMargem]));
        registrar("Desfazer levanta o alvo", await esperarAte(async () => !(await caido("Sentinela")), 15000));
      },
      martelo: async () => { await vez("Corvo"); await jogar({ nome: "Martelo Duplo", marcar: ["martelo"], cena: "martelo", confere: (r) => /Martelo/.test(JSON.stringify(r.golpe.extras)) }); },
      feixe: async () => { await vez("Corvo"); await jogar({ nome: "Feixe Concentrado", marcar: ["feixe"], pa: 3, cena: "feixe" }); },
      neurochoque: async () => { await vez("Corvo"); await jogar({ nome: "Neurochoque", marcar: ["neurochoque"], cena: "neurochoque", confere: (r) => /1d4/.test(r.cartao) }); },
      disruptor: async () => { await vez("Corvo"); await jogar({ nome: "Disruptor", cena: "disruptor" }); },
      async sintonia() {
        await vez("Corvo"); const sintonizada = async () => (await efeitos()).some((e) => /sintonia/.test(e.magia));
        await jogar({ nome: "Razor sintoniza", cena: "sintonia", confere: () => esperarAte(sintonizada, 8000) });
        registrar("Desfazer tira a Sintonia", await esperarAte(async () => !(await sintonizada()), 15000), await efeitos());
      },
      flatline: () => lamina("Razor", (r) => /Resson/.test(JSON.stringify(r.golpe))),
      tesouras: () => lamina("Scizzors", (r) => /Resson/.test(JSON.stringify(r.golpe))),
      edgelord: () => lamina("Edgelord", (r) => /ressoa/.test(JSON.stringify(r.golpe.habilidade))),
      guillotine: () => lamina("Guillotine", (r) => /ressoa/.test(JSON.stringify(r.golpe.habilidade))),
      async revenant() {
        await vez("Corvo");
        await jogar({ nome: "Shiv arremessada, volta na hora", cena: "revenant", confere: async () => !((await eu()).estado.soltos ?? []).length });
      },
      async chamada() {
        await vez("Corvo"); await atacar({ marcar: ["fica"] });
        await esperarAte(async () => ((await eu()).estado.soltos ?? []).length === 1, 15000);
        await vez("Sentinela"); await vez("Corvo");
        const antes = (await logs("attack_declared")).length;
        await daArma(/Chamar por dentro de Vigia/);
        // Entre a faca e a mão há o Vigia: um teste só, e o dano entra em quem ela atravessa.
        const passou = await esperarAte(async () => (await logs("attack_declared")).length > antes, 20000);
        registrar("a chamada ataca quem está no caminho", passou, (await logs("attack_declared")).slice(antes).map((l) => [l.alvoNome, l.habilidade]));
        registrar("a faca volta para a mão", await esperarAte(async () => !((await eu()).estado.soltos ?? []).length, 15000), (await eu()).estado.soltos);
        if (passou) { await terminar(); const c = await assistir(); registrar("a cena da chamada toca nas duas telas", c.j === "chamada" && c.n === "chamada", c); await desfazGolpe(); await cancelaGolpe(); registrar("cancelar devolve a faca ao chão", await esperarAte(async () => ((await eu()).estado.soltos ?? []).length === 1, 20000), (await eu()).estado.soltos); }
      },
      voltaica: async () => {
        await vez("Corvo");
        const marca = async () => JSON.stringify((await trilha())!.participantes.find((q) => q.id === id("Sentinela"))!.estado).includes("Varredura Voltaica");
        await jogar({ nome: "Metralhadora de Arco em Rajada", rajada: true, repartir: ["Vigia"], quantos: 2, cena: "voltaica", confere: () => esperarAte(marca, 8000) });
        registrar("Desfazer tira o –1 da defesa", await esperarAte(async () => !(await marca()), 15000));
      },
      async objeto() {
        await vez("Corvo"); const pd = async () => (await certo(admin.from("vtt_objects").select("pd").eq("id", caixa!).single()))!.pd as number;
        await abrir2(j, "Sentinela"); await cartao.locator(".atk", { hasText: /Wrecker/ }).first().click(); await foto("objeto-1-cartao-j", j); await rolar(j, "combate-atacar");
        // O narrador acerta a defesa até o tiro morrer na caixa.
        await t(n, "troca-corrigir").first().click({ timeout: 45000 }); await n.locator('[data-testid="combate-troca"]').getByRole("button", { name: "Ajustar rolagem" }).first().click({ timeout: 5000 });
        const golpe = async () => (await logs("attack_defended")).at(-1)!, coberto = async () => !!(await golpe()).naCobertura;
        for (let i = 0; i < 25 && !(await coberto()); i++) { const m = (await golpe()).margem as number; await n.locator('[data-testid="combate-troca"]').getByRole("button", { name: new RegExp(`${m >= 0 ? "Aumentar" : "Diminuir"} modificador`) }).first().click(); await esperarAte(async () => (await golpe()).margem !== m, 8000); }
        registrar("o tiro acerta a caixa, não a Sentinela", await coberto(), [(await golpe()).margem, (await golpe()).naCobertura]);
        await t(n, "troca-corrigida").click(); await anotar(); await rolar(j, "troca-rolar-dano");
        const caiu = await esperarAte(async () => (await pd()) === 0, 25000), feito = (await danos()).at(-1);
        registrar("segunda etapa: o dano na caixa dobra e ela cai", caiu, [await pd(), feito?.danoBruto, feito?.danoFormula, feito?.protecao, feito?.source, feito?.naCobertura, feito?.dobraPd, feito?.dano, feito?.acertou]);
        const c = await assistir(); registrar("a cena toca nas duas telas", c.j === "aftershock" && c.n === "aftershock", c);
        await j.waitForTimeout(2500); await foto("objeto-partido-j", j); await foto("objeto-partido-n", n);
        await desfazGolpe(); registrar("Desfazer devolve o PD da caixa", await esperarAte(async () => (await pd()) === 10, 20000), await pd()); await j.waitForTimeout(3000); await foto("objeto-inteiro-j", j);
      },
      wrecker: async () => { await vez("Corvo"); await jogar({ nome: "Wrecker a 32 m", cena: "aftershock", confere: (r) => /"acelera":true/.test(JSON.stringify(r.golpe)) }); },
      async vibora() {
        await vez("Corvo");
        await jogar({ nome: "Víbora", cena: "vibora", confere: () => esperarAte(async () => (await testes()).some((c) => /secrecao/.test(c.magia) && !c.desfeita), 8000) });
        registrar("Desfazer leva o teste de Vigor", await esperarAte(async () => (await testes()).filter((c) => /secrecao/.test(c.magia)).every((c) => c.desfeita || (c as { cancelada?: boolean }).cancelada), 15000), (await testes()).map((c) => [c.magia, c.desfeita]));
      },
      async espectro() {
        await vez("Corvo"); const resta = async () => (await efeitos("arma_fantasma"))[0] as unknown as { esferas: number } | undefined;
        await jogar({ nome: "Espectro", cena: "espectro", confere: () => esperarAte(async () => (await resta())?.esferas === 2, 8000) });
        await cancelaGolpe(); registrar("cancelar devolve o projétil", await esperarAte(async () => !(await resta()), 15000), await resta());
      },
      async frenesi() {
        await certo(admin.from("characters").update({ payload: personagemV12("Sentinela", { atributos: { corpo: 1 }, pericias: { reflexos: 1 }, recursos_atuais: { pv: 1 }, inventario: [] }) }).eq("id", sentinelaId));
        await n.reload({ waitUntil: "load" }); await n.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 }); await n.waitForTimeout(2500); await recolherPainelDaSessao(n);
        await vez("Corvo"); await atacar({ foto: "1" });
        registrar("incapacitar acende a outra lâmina", await esperarAte(async () => (await efeitos("arma_impulso")).length === 1, 15000), await efeitos());
        const era = await casa("Corvo"); await daArma(/Impulso até Vigia/);
        const risco = await esperarAte(async () => (await t(j, "combate-impulso").count()) > 0, 5000); if (FOTOS) await j.screenshot({ path: `${FOTOS}/frenesi-impulso-j.png` });
        registrar("o rastro do impulso aparece", risco);
        registrar("anda até 3 m, sem gastar PA", await esperarAte(async () => { const c = await casa("Corvo"); return c.q - era.q >= 2 && c.q - era.q <= 3; }, 10000) && (await eu()).paGasto === 2, [era, await casa("Corvo"), (await eu()).paGasto]);
      },
      async brasa() {
        await vez("Corvo"); await daArma(/Fio Flamejante/);
        registrar("acender custa 1 PA", await esperarAte(async () => (await efeitos("arma_fio_flamejante")).length === 1 && (await eu()).paGasto === 1, 10000), await efeitos());
        await jogar({ nome: "Brasa acesa", cena: "brasa", confere: (r) => /"lados":4/.test(JSON.stringify(r.golpe.extras)) });
      },
      async labareda() {
        await vez("Corvo"); await daArma(/Fio Flamejante/); await esperarAte(async () => (await efeitos("arma_fio_flamejante")).length === 1, 10000);
        const r = await jogar({ nome: "Corte de Labareda", marcar: ["labareda"], quantos: 2, cena: "labareda", confere: async () => !(await efeitos("arma_fio_flamejante")).length });
        registrar("2d6 ígneo em cada um", r.danos.length === 2 && r.golpe.danoFormula === "2d6", r.danos.map((d) => [d.danoFormula, d.dano]));
        await cancelaGolpe(); registrar("cancelar acende a lâmina de novo", await esperarAte(async () => (await efeitos("arma_fio_flamejante")).length === 1, 15000), await efeitos());
      },
      async voragem() {
        await vez("Corvo"); const cargas = async () => ((await efeitos("arma_colheita"))[0] as unknown as { esferas: number } | undefined)?.esferas ?? 0;
        await jogar({ nome: "Voragem", cena: "voragem", confere: () => esperarAte(async () => (await cargas()) === 1, 8000) });
        registrar("Desfazer tira a carga", await esperarAte(async () => (await cargas()) === 0, 15000), await cargas());
        await vez("Sentinela"); await vez("Corvo"); await atacar(); await esperarAte(async () => (await cargas()) === 1, 10000);
        await certo(admin.from("characters").update({ payload: { ...((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as object), recursos_atuais: { pv: 5 } } }).eq("id", corvoId));
        await j.waitForTimeout(1500); await daArma(/Sorver/); const rola = t(j, "magia-rolar").or(t(j, "magia-rolar-dano")).first(); if (await rola.waitFor({ timeout: 6000 }).then(() => true, () => false)) await rola.click();
        registrar("Sorver troca a carga por PV", await esperarAte(async () => (await cargas()) === 0 && (await pv("Corvo")) > 5, 20000), [await cargas(), await pv("Corvo")]);
      },
      async fulminante() {
        await vez("Corvo"); await atacar({ foto: "1" });
        registrar("a carga pode seguir depois do acerto", await esperarAte(async () => (await efeitos("arma_conducao")).length === 1, 10000), await efeitos());
        await daArma(/Condução Contínua/);
        registrar("Condução Contínua abre o teste de Vigor e custa 1 PA", await esperarAte(async () => (await testes()).some((c) => c.magia === "arma_conducao"), 15000) && (await eu()).paGasto === 3, [(await testes()).map((c) => c.magia), (await eu()).paGasto]);
        await j.waitForTimeout(2500); await foto("fulminante-conducao-n", n); await foto("fulminante-conducao-j", j);
        const teste = n.locator('[data-testid^="magia-teste-"]').first(); if (await teste.waitFor({ timeout: 8000 }).then(() => true, () => false)) await teste.click();
        const rola = t(j, "magia-dano").first(); if (await rola.waitFor({ timeout: 15000 }).then(() => true, () => false)) await rolar(j, "magia-dano");
        await j.waitForTimeout(3000); await foto("fulminante-depois-j", j); await desfazer();
        registrar("Desfazer a Condução devolve o PA e deixa tentar de novo", await esperarAte(async () => (await eu()).paGasto === 2 && !(await efeitos("arma_conducao"))[0]?.["feito" as never], 20000), [(await eu()).paGasto, await efeitos("arma_conducao")]);
      },
      async vigilia() {
        await vez("Corvo");
        const r = await jogar({ nome: "Pulso Batedor e Marca Rastreadora", marcar: ["pulso"], cena: "vigilia", confere: () => esperarAte(async () => (await efeitos("arma_rastreadora")).length === 1, 8000) });
        const pulso = await certo(admin.from("table_logs").select("visibility, character_id, payload").eq("campaign_id", campaignId).eq("type", "arma_pulso")) as { visibility: string; character_id: string; payload: { pontos: unknown[] } }[];
        registrar("o pulso fica só com quem atirou e o narrador", pulso.length === 1 && pulso[0].visibility === "gm" && pulso[0].character_id === corvoId && pulso[0].payload.pontos.length === 2, pulso);
        registrar("o registro de todos não traz os pontos", !JSON.stringify(r.golpe).includes("pontos"));
        registrar("Desfazer tira a Marca", await esperarAte(async () => !(await efeitos("arma_rastreadora")).length, 15000));
      },
      async sombra() {
        await vez("Corvo"); const espia = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
        const outro = await conta("outro"); await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: outro.id, role: "player", status: "active" }));
        await certo(espia.auth.signInWithPassword({ email: outro.email, password: SENHA }) as never);
        // O outro jogador também ouve o tempo real, que segue a mesma regra de quem pode ler.
        const ouviu: string[] = []; await espia.realtime.setAuth(); espia.channel(`espia-${campaignId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "table_logs", filter: `campaign_id=eq.${campaignId}` }, (x) => { ouviu.push(JSON.stringify(x.new)); }).subscribe(); await j.waitForTimeout(1500);
        await jogar({ nome: "Disparo Velado", cena: "sombra", confere: async () => (await logs("attack_defended")).every((l) => JSON.stringify(l.parcelasDefesa).includes("Disparo Velado")) });
        const { data: leu } = await espia.from("table_logs").select("type, payload").eq("campaign_id", campaignId), tudo = JSON.stringify(leu ?? []) + ouviu.join("");
        registrar("quem não deve ver o virote lê o ataque, mas não de que arma saiu", (leu ?? []).some((l) => l.type === "attack_declared") && !tudo.includes("sombra_besta") && !tudo.includes("arma_velada"), { registros: leu?.length, tempoReal: ouviu.length });
        registrar("quem atirou recebe o traço", rede.some((x) => x.includes("arma_velada")) && rede.some((x) => x.includes("sombra_besta")));
        await espia.removeAllChannels();
      },
      async ruina() {
        await vez("Corvo");
        await jogar({ nome: "Ruína", cena: "ruina", confere: () => esperarAte(async () => (await efeitos("arma_ferida")).length === 1, 8000) });
        registrar("Desfazer fecha a Ferida", await esperarAte(async () => !(await efeitos("arma_ferida")).length, 15000), await efeitos());
      },
      async motosserra() {
        const cargas = async () => ((await certo(admin.from("characters").select("payload").eq("id", corvoId).single()))!.payload as { inventario: { itemSlug: string; municaoAtual?: number; cargasAtual?: number }[] }).inventario;
        await vez("Corvo");
        await jogar({ nome: "Motosserra gasta 1 carga", confere: () => esperarAte(async () => (await cargas()).find((i) => /motosserra/.test(i.itemSlug))?.municaoAtual === 0, 8000) });
        await cancelaGolpe(); registrar("cancelar devolve a carga", await esperarAte(async () => (await cargas()).find((i) => /motosserra/.test(i.itemSlug))?.municaoAtual === 1, 15000), await cargas());
        await abrir2(j, "Sentinela"); await j.locator('[data-testid^="combate-municao-"]').first().click();
        registrar("1 carga da Bateria devolve as 6", await esperarAte(async () => { const l = await cargas(); return l.find((i) => /motosserra/.test(i.itemSlug))?.municaoAtual === 6 && l.find((i) => /bateria/.test(i.itemSlug))?.cargasAtual === 2; }, 15000), await cargas());
      },
      async revenant_fica() {
        await vez("Corvo"); await atacar({ marcar: ["fica"], foto: "2" });
        registrar("Shiv fica onde caiu", await esperarAte(async () => ((await eu()).estado.soltos ?? []).length === 1 && (await j.locator(".chao").count()) === 1, 15000), (await eu()).estado.soltos);
      },
    };
    await comecar(); await PARTES[SO]();
    registrar("fim (nenhum erro nas páginas)", erros.length === 0, erros.slice(0, 4));
  } catch (e) {
    if (FOTOS) for (const [i, p] of paginas.entries()) await p.screenshot({ path: `${FOTOS}/${SO}-erro-${i ? "j" : "n"}.png` }).catch(() => {});
    if (erros.length) console.error(erros.slice(0, 4).join("\n"));
    // Onde a troca parou, e a que horas: separa a mesa lenta do ataque que sumiu.
    const { data: ficou } = await admin.from("table_logs").select("type, created_at, payload").eq("campaign_id", campaignId).like("type", "attack_%").order("created_at");
    console.error(`parou às ${new Date().toISOString().slice(11, 19)}`);
    for (const l of ficou ?? []) { const q = l.payload as Record<string, unknown>; console.error(`   ${String(l.created_at).slice(11, 19)} ${l.type} ${(q.alvoOriginal as { nome?: string })?.nome} ${JSON.stringify(Object.fromEntries(["dadosAtaque", "totalAtaque", "totalDefesa", "margem", "acertou", "bloqueou", "naCobertura", "disparos", "grupoIndice", "grupoTamanho", "danosDoDesvio", "encerrado"].filter((k) => q[k] !== undefined && q[k] !== null).map((k) => [k, q[k]])))}`); }
    throw e;
  } finally { await browser.close(); await limpar(); }
}

main().then(() => { console.log(falhou ? `${falhou} falha(s).` : "Tudo certo."); process.exit(falhou ? 1 : 0); }, (e) => { console.error("check-vtt-familias FALHOU:", e instanceof Error ? e.message : e); process.exit(1); });
