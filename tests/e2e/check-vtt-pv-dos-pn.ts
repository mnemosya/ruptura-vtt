/**
 * Quem vê os PV e os PE no mapa.
 *
 * Uso: SO=banco npx tsx tests/e2e/check-vtt-pv-dos-pn.ts   o que o banco entrega a cada conta, sem abrir página
 *      SO=mesa  npx tsx tests/e2e/check-vtt-pv-dos-pn.ts   o menu do narrador, a barra, a marca e o Desfazer na tela (FOTOS=<pasta>)
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { ESTADO_LIMPO } from "../../src/features/vtt/combate/estado";
import { comecarCombate } from "../../src/features/vtt/combate/modelo";
import { trilhaParaJson } from "../../src/features/vtt/combate/serializacao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
const env = (n: string): string => { const v = process.env[n]; if (!v) throw new Error(`${n} ausente no .env.local`); return v; };
const novo = (chave: string) => createClient(env("SUPABASE_URL"), env(chave), { auth: { persistSession: false, autoRefreshToken: false } });
const admin = novo("SUPABASE_SERVICE_ROLE_KEY"), SENHA = "Fixture#12345", PREFIXO = "zz_e2e_pv", FOTOS = process.env.FOTOS, SO = process.env.SO;
let falhou = 0, passou = 0;
const registrar = (c: string, ok: boolean, d: unknown = "") => { if (ok) { passou++; console.log(`ok - ${c}`); } else { falhou++; console.error(`FALHA - ${c}: ${JSON.stringify(d)}`); } };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
const esperarAte = async (f: () => Promise<boolean>, teto = 15000) => { const t = Date.now(); while (Date.now() - t < teto) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };

const usuarios: string[] = [], campaignId = randomUUID();
interface Conta { id: string; email: string; cliente: SupabaseClient; sessao: { access_token: string; refresh_token: string } }
async function conta(papel: string): Promise<Conta> {
  const email = `${PREFIXO}-${papel}-${Date.now()}@ruptura.dev`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
  if (error || !data.user) throw new Error(error?.message);
  usuarios.push(data.user.id);
  const cliente = novo("SUPABASE_ANON_KEY"), s = await cliente.auth.signInWithPassword({ email, password: SENHA });
  if (!s.data.session) throw new Error(s.error?.message);
  return { id: data.user.id, email, cliente, sessao: s.data.session };
}

type Linha = Record<"pv_atual" | "pv_max" | "pv_parte" | "pv_metade" | "pe_atual" | "pv_publico", unknown> & { id: string };

async function principal() {
  const [narrador, vitalista, terapeuta, assassino] = await Promise.all(["narrador", "vitalista", "terapeuta", "assassino"].map(conta));
  await certo(admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_mesa`, owner_id: narrador.id }));
  await certo(admin.from("campaign_members").insert([vitalista, terapeuta, assassino].map((c) => ({ campaign_id: campaignId, user_id: c.id, role: "player", status: "active" }))));
  const cena = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 20, altura: 16 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: cena }, { onConflict: "campaign_id" }));
  const ficha = async (nome: string, dono: string, progressao: object | null, extra: object = {}) => {
    const id = randomUUID(), payload = personagemV12(nome, { recursos_atuais: { pv: 9, pe: 7 }, ...extra }) as unknown as Record<string, unknown>;
    if (progressao) payload.progressao = { ...(payload.progressao as object | undefined), ...progressao };
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload }));
    if (dono !== narrador.id) await certo(admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono }));
    return id;
  };
  const fichas: Record<string, string | null> = {
    Vita: await ficha("Vita", vitalista.id, { classe_id: "ancora", subclasse_id: "vitalista", ranking: "E" }),
    Tera: await ficha("Tera", terapeuta.id, { classe_id: "ancora", subclasse_id: "terapeuta", ranking: "E" }),
    Assa: await ficha("Assa", assassino.id, { classe_id: "cacador", subclasse_id: "assassino", ranking: "C" }),
    Guarda: await ficha("Guarda", narrador.id, null), Capanga: null, Vigia: null,
  };
  const lugar: Record<string, [number, number]> = { Vita: [6, 9], Tera: [6, 11], Assa: [8, 7], Guarda: [11, 6], Capanga: [11, 9], Vigia: [11, 12] };
  const tokens = (await certo(admin.from("vtt_tokens").insert(Object.keys(lugar).map((n) => ({
    scene_id: cena, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: fichas[n], nome: n, sigla: n.slice(0, 2).toUpperCase(),
    lado: ["Vita", "Tera", "Assa"].includes(n) ? "pj" : "pn", q: lugar[n][0], r: lugar[n][1], pv_atual: fichas[n] ? null : 20, pv_max: fichas[n] ? null : 20, pe_atual: fichas[n] ? null : 5, pe_max: fichas[n] ? null : 10, condicoes: [],
  }))).select("id, nome"))) as { id: string; nome: string }[];
  const id = (n: string) => tokens.find((t) => t.nome === n)!.id;
  const ler = async (c: Conta) => { const l = (await certo(c.cliente.rpc("read_vtt_scene_tokens", { p_scene_id: cena }))) as Linha[]; return (n: string) => l.find((x) => x.id === id(n))!; };
  const cartao = async (c: Conta, n: string) => ((await certo(c.cliente.rpc("read_vtt_token_hud", { p_token_id: id(n) }))) as { resources?: Record<string, unknown> } | null)?.resources ?? null;
  const mostrar = (n: string, v: boolean, c = narrador) => c.cliente.rpc("set_vtt_token_resource_visibility", { p_token_id: id(n), p_resource: "pv", p_public: v });
  /** O combate como a mesa grava, com o Capanga sangrando por causa de alguém. */
  const sangra = async (por: string | null, nivel = 1) => {
    const inicio = comecarCombate(tokens.map((t) => ({ id: t.id, nome: t.nome, lado: ["Vita", "Tera", "Assa"].includes(t.nome) ? "pj" : "pn" })), null);
    const estado = trilhaParaJson({ ...inicio, participantes: inicio.participantes.map((p) => (p.id === id("Capanga") ? { ...p, estado: { ...ESTADO_LIMPO, cond: nivel ? { sangrando: nivel } : {}, condEm: nivel ? { sangrando: 1 } : {}, condDe: por ? { sangrando: id(por) } : {} } } : p)) });
    await certo(admin.from("vtt_turn_tracks").upsert({ scene_id: cena, campaign_id: campaignId, estado }, { onConflict: "scene_id" }));
  };
  const comPv = (pv: number) => certo(admin.from("vtt_tokens").update({ pv_atual: pv }).eq("id", id("Capanga")));
  const comRank = async (ranking: string) => { const { payload } = (await certo(admin.from("characters").select("payload").eq("id", fichas.Assa!).single())) as { payload: { progressao: object } }; await certo(admin.from("characters").update({ payload: { ...payload, progressao: { ...payload.progressao, ranking } } }).eq("id", fichas.Assa!)); };

  if (SO !== "mesa") {
    const [n, v, t, a] = await Promise.all([ler(narrador), ler(vitalista), ler(terapeuta), ler(assassino)]);
    registrar("B1 (narrador lê PV e PE de todos)", ["Vita", "Guarda", "Capanga"].every((x) => n(x).pv_max !== null && n(x).pe_atual !== null), n("Guarda"));
    registrar("B2 (Vitalista lê os PV dos aliados e nada dos PN)", v("Assa").pv_max !== null && [v("Guarda"), v("Capanga")].every((x) => x.pv_atual === null && x.pv_max === null && x.pv_parte === null && x.pv_metade === null), [v("Assa"), v("Guarda"), v("Capanga")]);
    registrar("B3 (Terapeuta lê os PE dos aliados e nada dos PN)", t("Assa").pe_atual !== null && t("Assa").pv_max === null && t("Guarda").pe_atual === null && t("Capanga").pe_atual === null, [t("Assa"), t("Guarda")]);
    registrar("B4 (cada um lê o próprio)", a("Assa").pv_max !== null && a("Vita").pv_max === null, [a("Assa"), a("Vita")]);
    const [vp, va, tp, ta] = await Promise.all([cartao(vitalista, "Guarda"), cartao(vitalista, "Assa"), cartao(terapeuta, "Guarda"), cartao(terapeuta, "Assa")]);
    registrar("B5 (o cartão do token segue a mesma regra)", !vp?.pv && !!va?.pv && !tp?.pe && !!ta?.pe, [vp, va, tp, ta]);
    registrar("B6 (jogador não liga a chave de um PN)", !!(await mostrar("Capanga", true, assassino)).error);
    await comPv(5); await Promise.all(["Guarda", "Capanga"].map((x) => mostrar(x, true)));
    const [v2, a2, hud] = await Promise.all([ler(vitalista), ler(assassino), cartao(assassino, "Capanga")]);
    registrar("B7 (ligada, vai a barra sem o número)", [v2, a2].every((f) => Number(f("Capanga").pv_parte) === 0.25 && f("Capanga").pv_atual === null && f("Capanga").pv_max === null && Number(f("Guarda").pv_parte) > 0) && !hud?.pv && a2("Vigia").pv_parte === null, [a2("Capanga"), a2("Guarda"), hud]);
    await mostrar("Capanga", false);
    registrar("B8 (desligada, some)", (await ler(assassino))("Capanga").pv_parte === null);
    const metade = async (c: Conta) => (await ler(c))("Capanga").pv_metade;
    await sangra("Assa");
    registrar("B9 (o Assassino sabe da própria presa, os outros não)", (await metade(assassino)) === true && (await metade(vitalista)) === null && (await ler(assassino))("Vigia").pv_metade === null);
    await comPv(10); const igual = await metade(assassino); await comPv(11);
    registrar("B10 (exatamente a metade conta, acima não)", igual === true && (await metade(assassino)) === false, igual);
    await comPv(5); await sangra("Vita"); const alheia = await metade(assassino); await sangra("Assa", 0); const seca = await metade(assassino);
    registrar("B11 (sangrando por outro, ou sem sangrar, não conta)", alheia === null && seca === null, [alheia, seca]);
    await sangra("Assa"); await comRank("D"); const d = await metade(assassino); await comRank("S+");
    registrar("B12 (só do Rank C em diante)", d === null && (await metade(assassino)) === true, d);
    const direto = await assassino.cliente.rpc("vtt_e_presa_de_quem_ve", { p_token_id: id("Capanga") });
    registrar("B13 (a função interna não abre para o navegador)", !!direto.error);
  }
  if (SO !== "banco") {
    await Promise.all([comPv(8), mostrar("Capanga", false), mostrar("Guarda", false)]);
    const browser = await chromium.launch(), erros: string[] = [];
    try {
      const abrir = async (c: Conta) => {
        const x = await browser.newContext({ viewport: { width: 1200, height: 800 } });
        await x.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: c.sessao.access_token, refresh_token: c.sessao.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
        const p = await x.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => erros.push(e.message));
        await p.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
        await p.waitForSelector(".rv-token", { timeout: 40000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
        await recolherPainelDaSessao(p); await p.waitForTimeout(1500); return p;
      };
      await sangra(null, 0);
      const n = await abrir(narrador), a = await abrir(assassino);
      const tk = (p: Page, q: string) => p.locator(`.rv-token[data-token-id="${id(q)}"]`).first(), barra = (p: Page, q: string) => tk(p, q).locator(".rv-token-pv").count(), marca = (p: Page) => tk(p, "Capanga").locator('[data-marca="metade"]').count();
      const foto = async (p: Page, nome: string, q = "Capanga") => { if (!FOTOS) return; const b = (await tk(p, q).boundingBox())!; await p.screenshot({ path: `${FOTOS}/${nome}.png`, clip: { x: Math.max(0, b.x - 130), y: Math.max(0, b.y - 100), width: 420, height: 320 } }); };
      registrar("M1 (narrador vê a barra do PN, o jogador não)", (await barra(n, "Capanga")) === 1 && (await barra(a, "Capanga")) === 0 && (await marca(a)) === 0 && (await barra(a, "Assa")) === 1);
      const clicar = async () => { const b = (await tk(n, "Capanga").boundingBox())!; await n.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" }); const i = n.getByRole("button", { name: "PV à vista" }); await i.waitFor(); if (FOTOS) await n.screenshot({ path: `${FOTOS}/menu.png` }); await i.click(); };
      await clicar();
      registrar("M2 (ligou no menu: a barra aparece para o jogador)", await esperarAte(async () => (await barra(a, "Capanga")) === 1));
      const nome = await tk(a, "Capanga").getAttribute("aria-label"); await foto(a, "barra-jogador");
      registrar("M3 (sem número para o jogador)", !/PV \d/.test(nome ?? ""), nome);
      await n.keyboard.press("Escape"); await n.keyboard.press("ControlOrMeta+z");
      registrar("M4 (Desfazer esconde de novo)", await esperarAte(async () => (await barra(a, "Capanga")) === 0));
      // Um golpe do Assassino, como a mesa grava, e depois o narrador põe Sangrando no alvo.
      const doAlvo = async () => ((await certo(admin.from("vtt_turn_tracks").select("estado").eq("scene_id", cena).single())) as { estado: { participantes: { id: string; estado: { ferido?: { por: string } | null; condDe?: Record<string, string> } }[] } }).estado.participantes.find((p) => p.id === id("Capanga"))!.estado;
      const quem = (q: string) => ({ tokenId: id(q), characterId: fichas[q], nome: q, pn: q !== "Assa" }), golpe = randomUUID();
      await certo(admin.from("table_logs").insert({ campaign_id: campaignId, character_id: fichas.Assa, type: "attack_resolved", visibility: "public", created_by_user_id: assassino.id, payload: {
        troca: true, source: "vtt_ataque_contestado", danoDireto: true, sceneId: cena, grupoId: golpe, workflowId: golpe, grupoIndice: 0, grupoTamanho: 1, rodada: 1, atacante: quem("Assa"), atacanteCharacterId: fichas.Assa, atacanteNome: "Assa", actorTokenId: id("Assa"),
        alvoOriginal: quem("Capanga"), alvoNome: "Capanga", armaNome: "Faca", corpoACorpo: true, projetil: false, disparos: 1, dadosAtaque: [9], totalAtaque: 17, paGasto: 2, danoFormula: "1d6", tipoDano: "fisico", subtipoDano: "cortante",
        defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [2], totalDefesa: 8, usouReacao: true, margem: 9, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], regiao: "tronco", dano: 4, danoBruto: 4 } }));
      // O dano espera o Assassino dizer que não usa Golpe Preciso.
      const passos = async () => ((await certo(admin.from("table_logs").select("id, type").eq("campaign_id", campaignId).eq("payload->>workflowId", golpe))) as { id: string; type: string }[]);
      registrar("M5 (o golpe espera a decisão do Golpe Preciso)", await esperarAte(async () => (await passos()).some((x) => x.type === "attack_damage_waiting")));
      await certo(admin.from("table_logs").insert({ campaign_id: campaignId, character_id: fichas.Assa, type: "attack_ability_declined", visibility: "public", created_by_user_id: assassino.id, payload: { workflowId: golpe, ataqueLogId: (await passos()).find((x) => x.type === "attack_resolved")!.id } }));
      registrar("M5a (o golpe fica no nome do Assassino)", await esperarAte(async () => (await doAlvo()).ferido?.por === id("Assa"), 20000), await doAlvo());
      registrar("M5b (ferido e sem sangrar, sem marca)", (await marca(a)) === 0);
      const antes = (await certo(admin.from("vtt_tokens").select("pv_atual").eq("id", id("Capanga")).single())) as { pv_atual: number }; if (antes.pv_atual * 2 > 20) await comPv(8);
      const rev = (await certo(narrador.cliente.rpc("read_vtt_token_hud", { p_token_id: id("Capanga") }))) as { tokenRevision: number };
      await certo(narrador.cliente.rpc("mutate_unlinked_vtt_token_hud", { p_token_id: id("Capanga"), p_kind: "condition_add", p_value: "sangrando", p_expected_revision: rev.tokenRevision }));
      registrar("M5c (o Sangrando que o narrador põe é do Assassino)", await esperarAte(async () => (await doAlvo()).condDe?.sangrando === id("Assa")), await doAlvo());
      registrar("M5d (a marca aparece para o Assassino, não para o narrador)", (await esperarAte(async () => (await marca(a)) === 1)) && (await marca(n)) === 0);
      await foto(a, "marca-assassino");
      await tk(a, "Capanga").click(); const cartaoA = a.locator('[data-testid="combate-recursos"]');
      registrar("M6 (o cartão diz)", await esperarAte(async () => /Metade dos PV ou menos/.test((await cartaoA.textContent({ timeout: 500 }).catch(() => "")) ?? "")));
      await foto(a, "marca-cartao");
      registrar("M7 (sem erro na página)", !erros.length, erros);
    } finally { await browser.close(); }
  }
}

principal().catch((e) => { falhou++; console.error("check-vtt-pv-dos-pn FALHOU:\n", e instanceof Error ? e.message : e); }).finally(async () => {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha de teste não foi apagada: ${error.message}`);
  for (const u of usuarios) await admin.auth.admin.deleteUser(u).catch(() => {});
  console.log(`${passou} ok, ${falhou} falha(s).`); process.exit(falhou ? 1 : 0);
});
