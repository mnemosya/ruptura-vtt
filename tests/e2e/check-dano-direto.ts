/**
 * O DANO QUE ENTRA SOZINHO — narrador e jogador na mesma mesa, sem reload.
 *
 * Sem habilidade disponível, o PV cai sem clique. Com habilidade, o card
 * espera quem decide; usar ou dispensar solta o dano. O narrador desfaz e
 * aplica de novo. Alvo sem ficha termina no dano rolado.
 *
 * Uso: npm run check:dano-direto   (FOTOS=<pasta> guarda os cards)
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";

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
const PREFIXO = "zz_e2e_dano_direto";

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
  const contexto = await browser.newContext({ viewport: { width: 1600, height: 950 } });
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

  await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".rv-ferramentas", { timeout: 30000 });
  return { page, errosDeCanal, fechar: () => contexto.close() };
}

/** O PV canônico do personagem, lido do banco — a verdade contra a qual as telas são medidas. */
async function pvNoBanco(personagemId: string): Promise<number | null> {
  const { data } = await admin.from("characters").select("payload").eq("id", personagemId).single();
  const p = (data?.payload ?? {}) as { recursos_atuais?: { pv?: number } };
  return p.recursos_atuais?.pv ?? null;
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

type Ficha = { classe: string; sub: string; rank: string; estado?: Record<string, unknown> };

async function main(): Promise<void> {
  const narrador = await criarConta("narrador");
  const jogador = await criarConta("jogador");
  const campaignId = randomUUID();
  await admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_mesa`, owner_id: narrador.id });
  criados.campanhas.push(campaignId);
  await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" });
  const { data: cena } = await admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Dano direto", largura: 14, altura: 14 }).select("id").single();
  await admin.from("vtt_scene_presentation").insert({ campaign_id: campaignId, presented_scene_id: cena!.id, updated_by: narrador.id });
  const natsu = randomUUID(), rival = randomUUID();
  for (const [id, nome] of [[natsu, "Natsu"], [rival, "Gravenight"]]) {
    const base = personagemV12(nome);
    const payload = id === rival ? { ...base, metadados: { ...base.metadados, tipo_personagem: "pn" } } : base;
    const { error } = await admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: narrador.id, name: nome, payload });
    if (error) throw new Error(error.message);
  }
  await admin.from("character_controllers").insert({ character_id: natsu, campaign_id: campaignId, user_id: jogador.id });

  const ler = async (id: string) => (await admin.from("characters").select("payload").eq("id", id).single()).data!.payload as Record<string, any>;
  const preparar = async (f: Ficha | null, corpo = 3) => {
    const p = await ler(natsu);
    const classe = f ? { progressao: { ...p.progressao, classe_id: f.classe, subclasse_id: f.sub, ranking: f.rank } } : {};
    await admin.from("characters").update({ payload: { ...p, ...classe, atributos: { ...p.atributos, corpo }, recursos_atuais: { ...p.recursos_atuais, pv: 12 },
      metadados: { ...p.metadados, classe_v12: f?.estado ? { [f.classe]: f.estado } : {} } } }).eq("id", natsu);
    const r = await ler(rival);
    await admin.from("characters").update({ payload: { ...r, recursos_atuais: { ...r.recursos_atuais, pv: 12 } } }).eq("id", rival);
  };
  const atacar = async (extra: Record<string, unknown>) => {
    const { error } = await admin.from("table_logs").insert({ campaign_id: campaignId, type: "attack_resolved", visibility: "public", character_id: extra.atacanteCharacterId, payload: {
      workflowId: randomUUID(), source: "vtt_ataque_contestado", danoDireto: true, momento: "1:1", armaNome: "Cutelo", danoFormula: "1d6", acertou: true,
      totalAtaque: 11, totalDefesa: 7, margem: 4, faixaMargem: "standard", regiao: "pernas", regiaoRotulo: "Pernas", dadosDano: [5], danoBrutoRolado: 5, ajusteMargem: 0, dano: 5, ...extra } });
    if (error) throw new Error(error.message);
  };
  const contra = { atacanteNome: "Gravenight", atacanteCharacterId: rival, atacanteEhPn: true, alvoNome: "Natsu", alvoCharacterId: natsu };
  const deNatsu = { atacanteNome: "Natsu", atacanteCharacterId: natsu, atacanteEhPn: false, alvoNome: "Gravenight", alvoCharacterId: rival };

  await preparar(null);
  const browser = await chromium.launch({ headless: true });
  let N: Sessao | null = null, J: Sessao | null = null;
  try {
    N = await abrirSessao(browser, narrador.email, campaignId);
    J = await abrirSessao(browser, jogador.email, campaignId);
    await new Promise((r) => setTimeout(r, 4000));
    const n = N.page, j = J.page;
    const ultimo = (p: Page) => p.locator('[data-testid="painel-feed-ataque"]').last();
    const estado = async (p: Page) => ultimo(p).getAttribute("data-estado").catch(() => null);
    const tem = (p: Page, id: string) => ultimo(p).locator(`[data-testid="${id}"]`);
    const cartoes = async (p: Page, q: number) => (await esperarAte(async () => (await p.locator('[data-testid="painel-feed-ataque"]').count()) >= q, 15000)) !== null;
    const foto = async (p: Page, nome: string) => {
      if (!process.env.FOTOS) return;
      await p.mouse.move(5, 5);
      await p.waitForTimeout(400);
      await ultimo(p).screenshot({ path: `${process.env.FOTOS}/${nome}.png` });
    };
    const pv = (id: string, v: number) => esperarAte(async () => (await pvNoBanco(id)) === v, 20000);

    await atacar(contra); await cartoes(j, 1); await cartoes(n, 1);
    registrar("1 (sem habilidade, o PV cai sem clique)", (await pv(natsu, 7)) !== null, `PV ${await pvNoBanco(natsu)}; narrador: ${await ultimo(n).textContent().catch(() => "sem card")}`);
    if (falhou) throw new Error("O dano não entrou sozinho; o resto depende disso.");
    registrar("2 (o card do jogador resolve)", (await esperarAte(async () => (await estado(j)) === "resolvido")) !== null, String(await estado(j)));
    registrar("3 (só o narrador vê Desfazer)", (await esperarAte(async () => (await tem(n, "painel-feed-desfazer-dano").count()) === 1)) !== null && (await tem(j, "painel-feed-desfazer-dano").count()) === 0, "");
    await foto(n, "narrador-aplicado");
    await tem(n, "painel-feed-desfazer-dano").click();
    registrar("4 (desfazer devolve o PV)", (await pv(natsu, 12)) !== null, `PV ${await pvNoBanco(natsu)}`);
    registrar("5 (o jogador vê o dano desfeito)", (await esperarAte(async () => ((await ultimo(j).textContent()) ?? "").includes("Dano desfeito"))) !== null, "");
    await esperarAte(async () => ((await tem(n, "painel-feed-desfazer-dano").textContent()) ?? "").includes("Aplicar de novo"));
    await foto(n, "narrador-desfeito");
    await tem(n, "painel-feed-desfazer-dano").click();
    registrar("6 (aplicar de novo)", (await pv(natsu, 7)) !== null, `PV ${await pvNoBanco(natsu)}`);

    await preparar({ classe: "vanguarda", sub: "colosso", rank: "E" });
    // Um golpe antes não dá Ímpeto aqui: a reserva é posta à mão na ficha.
    const recurso = async (v: number, extra: Record<string, unknown> = {}) => {
      const p = await ler(natsu);
      const { readClassPlay } = await import("../../src/lib/character/classManagement");
      const st = { ...readClassPlay(p as never), resource: v, ...extra };
      await admin.from("characters").update({ payload: { ...p, metadados: { ...p.metadados, classe_v12: { [p.progressao.classe_id]: st } } } }).eq("id", natsu);
    };
    await recurso(1);
    await atacar(contra); await cartoes(j, 2); await cartoes(n, 2);
    registrar("7 (Absorver Impacto segura o dano e o jogador decide)", (await esperarAte(async () => (await tem(j, "painel-feed-usar-absorver_impacto").count()) === 1, 20000)) !== null && (await pvNoBanco(natsu)) === 12, `PV ${await pvNoBanco(natsu)}`);
    await esperarAte(async () => (await tem(n, "painel-feed-espera").count()) === 1);
    registrar("8 (o narrador vê de quem é a vez)", ((await ultimo(n).textContent()) ?? "").includes("Natsu pode reduzir o dano"), "");
    const coberto = await j.evaluate(() => {
      const nao = [...document.querySelectorAll('[data-testid="painel-feed-nao-usar"]')].pop()?.getBoundingClientRect();
      return !nao || !document.elementFromPoint(nao.left + nao.width / 2, nao.bottom - 4)?.closest('[data-testid="painel-feed-nao-usar"]');
    });
    registrar("8b (os botões que chegam depois ficam à vista, acima da bandeja)", !coberto, "");
    await foto(j, "jogador-absorver"); await foto(n, "narrador-espera");
    await tem(j, "painel-feed-usar-absorver_impacto").click();
    registrar("9 (usar solta o dano já reduzido: 5 − Corpo 3)", (await pv(natsu, 10)) !== null, `PV ${await pvNoBanco(natsu)}`);
    await esperarAte(async () => (await estado(j)) === "resolvido"); await foto(j, "jogador-absorveu");

    await preparar({ classe: "combatente", sub: "brutalista", rank: "E" });
    await atacar({ ...deNatsu, faixaMargem: "critical", margem: 8, dadosDano: [2, 4], danoBrutoRolado: 2, ajusteMargem: 4, dano: 6 }); await cartoes(j, 3); await cartoes(n, 3);
    registrar("10 (Rerrolar Dano: um botão por dado)", (await esperarAte(async () => (await tem(j, "painel-feed-usar-rerrolar_dano-1").count()) === 1, 20000)) !== null, "");
    await foto(j, "jogador-rerrolar");
    await tem(j, "painel-feed-nao-usar").click();
    registrar("11 (\"Não usar\" aplica o dano como está)", (await pv(rival, 6)) !== null, `PV ${await pvNoBanco(rival)}`);

    await preparar({ classe: "cacador", sub: "assassino", rank: "E" });
    await atacar(deNatsu); await cartoes(j, 4); await cartoes(n, 4);
    await esperarAte(async () => (await tem(j, "painel-feed-usar-golpe_preciso").count()) === 1, 20000); await foto(j, "jogador-golpe");
    await tem(j, "painel-feed-usar-golpe_preciso").click();
    registrar("12 (Golpe Preciso soma 1d4 e o dano entra)", (await esperarAte(async () => { const v = await pvNoBanco(rival); return v != null && v >= 3 && v <= 6; }, 20000)) !== null, `PV ${await pvNoBanco(rival)}`);

    await preparar({ classe: "combatente", sub: "dissecador", rank: "C" });
    await atacar(deNatsu); await cartoes(j, 5); await cartoes(n, 5);
    registrar("13 (Marcar Ponto Fraco não segura o dano)", (await pv(rival, 7)) !== null, `PV ${await pvNoBanco(rival)}`);
    await esperarAte(async () => (await tem(j, "painel-feed-usar-marcar_ponto_fraco").count()) === 1, 20000); await foto(j, "jogador-marcar");
    await tem(j, "painel-feed-usar-marcar_ponto_fraco").click();
    registrar("14 (a marca vai para a ficha e para o card)", (await esperarAte(async () => JSON.stringify((await ler(natsu)).metadados.classe_v12 ?? {}).includes('"regiao":"pernas"'), 15000)) !== null
      && (await esperarAte(async () => ((await ultimo(n).textContent()) ?? "").includes("Região marcada"))) !== null, "");
    await atacar(deNatsu); await cartoes(j, 6); await cartoes(n, 6);
    registrar("15 (região já marcada: Comprometer segura o dano)", (await esperarAte(async () => (await tem(j, "painel-feed-usar-comprometer_regiao").count()) === 1, 20000)) !== null && (await pvNoBanco(rival)) === 7, "");
    await foto(j, "jogador-comprometer");
    await tem(n, "painel-feed-aplicar-dano").click();
    registrar("16 (o narrador aplica sem esperar)", (await pv(rival, 2)) !== null, `PV ${await pvNoBanco(rival)}`);

    await preparar(null);
    await atacar({ ...contra, alvoNome: "Porta", alvoCharacterId: null }); await cartoes(n, 7);
    registrar("17 (alvo sem ficha termina no dano rolado)", (await esperarAte(async () => (await ultimo(n).locator('[data-testid="painel-feed-ataque-resolvido"]').count()) > 0, 15000)) !== null, String(await estado(n)));
    await foto(n, "narrador-sem-ficha");

    await preparar({ classe: "vanguarda", sub: "berserker", rank: "C" });
    await recurso(2, { vanguarda: { registro: [], furia: true } });
    await atacar(contra); await cartoes(j, 8); await cartoes(n, 8);
    registrar("18 (Negar a Dor segura o dano)", (await esperarAte(async () => (await tem(j, "painel-feed-usar-negar_a_dor").count()) === 1, 20000)) !== null && (await pvNoBanco(natsu)) === 12, "");
    await foto(j, "jogador-negar");
    const usando = Number(((await ultimo(j).locator(".pn-ataque-previa-usando dd").textContent()) ?? "").split("→")[1]);
    await tem(j, "painel-feed-usar-negar_a_dor").click();
    registrar("19 (o PV fica igual ao da prévia)", usando > 7 && usando < 12 && (await pv(natsu, usando)) !== null, `prévia ${usando}, PV ${await pvNoBanco(natsu)}`);
  } finally {
    await N?.fechar(); await J?.fechar(); await browser.close(); await limpar();
  }
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
}

main().catch(async (e) => {
  console.error("\ncheck-dano-direto FALHOU:\n", e instanceof Error ? e.message : e);
  await limpar().catch(() => {});
  process.exit(1);
});
