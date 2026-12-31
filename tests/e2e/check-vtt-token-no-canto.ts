/**
 * Em combate, o token clicado aparece no canto, com as condições, e
 * nenhum balão abre em cima dele.
 *
 * Uso: PORTA=3000 FOTOS=<pasta> npx tsx tests/e2e/check-vtt-token-no-canto.ts
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { type Browser, chromium } from "playwright";
import { BASE_URL as BASE } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
const env = (n: string): string => { const v = process.env[n]; if (!v) throw new Error(`${n} ausente no .env.local`); return v; };
const novo = (chave: string) => createClient(env("SUPABASE_URL"), env(chave), { auth: { persistSession: false, autoRefreshToken: false } });
const admin = novo("SUPABASE_SERVICE_ROLE_KEY"), SENHA = "Fixture#12345", FOTOS = process.env.FOTOS;
let falhou = 0, passou = 0;
const registrar = (c: string, ok: boolean, d: unknown = "") => { if (ok) { passou++; console.log(`ok - ${c}`); } else { falhou++; console.error(`FALHA - ${c}: ${JSON.stringify(d)}`); } };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
const esperarAte = async (f: () => Promise<boolean>, teto = 12000) => { const t = Date.now(); while (Date.now() - t < teto) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const campaignId = randomUUID(), usuarios: string[] = [], erros: string[] = [];

async function conta(papel: string) {
  const email = `zz_e2e_canto-${papel}-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
  if (error || !data.user) throw new Error(error?.message);
  usuarios.push(data.user.id);
  return { id: data.user.id, email };
}

async function abrir(browser: Browser, email: string) {
  const s = (await novo("SUPABASE_ANON_KEY").auth.signInWithPassword({ email, password: SENHA })).data.session!;
  const x = await browser.newContext({ viewport: { width: 1360, height: 850 } });
  await x.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  const p = await x.newPage(); p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|DevTools|404|Failed to load/.test(m.text())) erros.push(m.text().slice(0, 300)); });
  await p.goto(`${BASE}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
  await p.waitForSelector(".rv-token", { timeout: 60000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
  await recolherPainelDaSessao(p); await p.waitForTimeout(1500);
  return p;
}

async function principal() {
  const [narrador, jogador] = await Promise.all(["narrador", "jogador"].map(conta));
  await certo(admin.from("campaigns").insert({ id: campaignId, name: "zz_e2e_canto_mesa", owner_id: narrador.id }));
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const cena = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 20, altura: 16 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: cena }, { onConflict: "campaign_id" }));
  const hilda = randomUUID(), bruto = randomUUID(), em = "2026-12-01T00:00:00Z";
  await certo(admin.from("characters").insert([
    { id: hilda, campaign_id: campaignId, owner_id: jogador.id, name: "Hilda", payload: personagemV12("Hilda") },
    { id: bruto, campaign_id: campaignId, owner_id: narrador.id, name: "Bruto", payload: { ...personagemV12("Bruto"), condicoes_ativas: [{ id: "c1", conditionId: "sangrando", nome: "Sangrando", nivel: 3, aplicadaEm: em, ativa: true }] } },
  ]));
  await certo(admin.from("character_controllers").insert({ character_id: hilda, campaign_id: campaignId, user_id: jogador.id }));
  const linha = (nome: string, q: number, r: number, mais: object) => ({ scene_id: cena, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: null, nome, sigla: nome.slice(0, 2).toUpperCase(), lado: "pn", condicoes: [], q, r, ...mais });
  const tokens = (await certo(admin.from("vtt_tokens").insert([linha("Hilda", 6, 7, { character_id: hilda, lado: "pj" }), linha("Bruto", 10, 5, { character_id: bruto }), linha("Guarda", 10, 9, { pv_atual: 8, pv_max: 10, condicoes: ["caido"] })]).select("id, nome"))) as { id: string; nome: string }[];
  const id = (n: string) => tokens.find((t) => t.nome === n)!.id;

  const browser = await chromium.launch();
  try {
    const [n, j] = await Promise.all([abrir(browser, narrador.email), abrir(browser, jogador.email)]);
    const canto = (p: typeof n) => p.locator('[data-testid="combate-recursos"]'), de = async (p: typeof n) => (await canto(p).count()) === 1 ? (await canto(p).getAttribute("aria-label"))?.replace("Recursos de ", "") : null;
    const clicar = async (p: typeof n, nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(nome)}"]`).first().boundingBox())!; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    const foto = async (p: typeof n, nome: string) => { if (FOTOS) { await p.waitForTimeout(400); await p.screenshot({ path: `${FOTOS}/${nome}.png` }); } };
    const semBalao = async (p: typeof n) => (await p.locator(".rv-cartao-token").count()) === 0;
    const texto = async (p: typeof n) => ((await canto(p).innerText().catch(() => "")) ?? "");

    await n.keyboard.press("l"); await n.locator('[data-testid="combate-comecar"]').click();
    const t0 = Date.now(); await j.waitForSelector('[data-testid="combate-mesa"]', { timeout: 40000 }); console.log(`combate no jogador em ${Date.now() - t0}ms`);
    registrar("1 (o canto começa com quem é do jogador)", await esperarAte(async () => (await de(j)) === "Hilda", 25000), await de(j));
    await clicar(j, "Bruto");
    registrar("2 (o clique troca o retrato, sem balão)", (await esperarAte(async () => (await de(j)) === "Bruto")) && (await semBalao(j)), await de(j));
    registrar("3 (com as condições do mapa e o nível)", await esperarAte(async () => (await canto(j).locator(".ch", { hasText: "Sangrando" }).getByRole("img", { name: "Nível 3 de 3" }).count()) === 1), await texto(j));
    await j.waitForTimeout(700); registrar("4 (os PV do PN continuam escondidos)", !/\bPV\b/.test(await texto(j)), await texto(j));
    { const r = (await canto(j).locator(".dg").first().evaluate((e) => { const n = e.previousSibling!, f = document.createRange(); f.selectNode(n); return [f.getBoundingClientRect().right, ...[...e.children].map((x) => x.getBoundingClientRect().left)].map(Math.round); }).catch(() => [])); registrar("3a (os traços do nível lado a lado, depois do nome)", r.length === 4 && r.every((x, i) => i === 0 || x > r[i - 1]), r); }
    const vao = async (p: typeof n, acima: string) => { const [x, y] = await Promise.all([canto(p).locator(acima).boundingBox(), canto(p).locator(".chs").boundingBox()]); return Math.round(y!.y - x!.y - x!.height); };
    { const v = await vao(j, ".no"); registrar("4a (as condições logo abaixo do nome)", v >= 4 && v <= 14, v); }
    const balao = async (p: typeof n, cond: RegExp) => { await canto(p).locator(".ch", { hasText: cond }).hover(); const b = p.locator(".rv-dica-frase"); await b.waitFor({ timeout: 3000 }).catch(() => {}); return (await b.count()) === 1 ? b.innerText() : ""; };
    { const b = await balao(j, /Sangrando/); registrar("4b (o balão diz o efeito do nível e como sai)", /1d10 de dano físico/.test(b) && /Recuperar PV/.test(b) && !/piora/.test(b), b); }
    registrar("5 (a barra continua de quem age)", (await j.locator('[data-testid="combate-barra"]').count()) === 1); await foto(j, "jogador-bruto");
    await clicar(j, "Guarda"); registrar("6 (de um token para outro)", await esperarAte(async () => (await de(j)) === "Guarda" && /Caído/i.test(await texto(j))), await texto(j)); await foto(j, "jogador-guarda");
    await j.keyboard.press("Escape"); registrar("7 (Esc volta para o do jogador)", await esperarAte(async () => (await de(j)) === "Hilda"), await de(j));
    await clicar(j, "Bruto"); await esperarAte(async () => (await de(j)) === "Bruto"); await clicar(j, "Hilda");
    registrar("8 (clicar no dele também)", await esperarAte(async () => (await de(j)) === "Hilda"), await de(j)); await foto(j, "jogador-hilda");

    await n.keyboard.press("Escape"); if (await n.locator('[data-testid="combate-comecar"]').count()) await n.keyboard.press("Escape");
    for (const [quem, cond] of [["Bruto", /Sangrando/], ["Guarda", /Caído/]] as const) {
      await clicar(n, quem); const tirar = canto(n).getByRole("button", { name: new RegExp(`Tirar ${cond.source}`) });
      registrar(`9 (o narrador vê ${quem} com PV e a condição)`, await esperarAte(async () => (await de(n)) === quem && /PV/.test(await texto(n)) && (await tirar.count()) === 1), await texto(n)); await foto(n, `narrador-${quem.toLowerCase()}`);
      if (quem === "Guarda") { const v = await vao(n, ".z.pv"); registrar("9a (só com PV, logo abaixo deles)", v >= 4 && v <= 14, v); }
      { const b = await balao(n, cond); registrar(`9b (o narrador também lê o balão de ${quem})`, b.length > 20, b); await foto(n, `balao-${quem.toLowerCase()}`); }
      if (await tirar.count()) await tirar.click(); registrar(`10 (e tira a de ${quem})`, await esperarAte(async () => !cond.test(await texto(n))), await texto(n));
    }
    registrar("11 (sem erro na página)", !erros.length, erros);
  } finally { await browser.close(); }
}

principal().catch((e) => { falhou++; console.error("check-vtt-token-no-canto FALHOU:\n", e instanceof Error ? e.message : e); }).finally(async () => {
  await admin.from("characters").delete().eq("campaign_id", campaignId);
  const { error } = await admin.from("campaigns").delete().eq("id", campaignId);
  if (error) console.log(`AVISO: campanha de teste não foi apagada: ${error.message}`);
  for (const u of usuarios) await admin.auth.admin.deleteUser(u).catch(() => {});
  console.log(`${passou} ok, ${falhou} falha(s).`); process.exit(falhou ? 1 : 0);
});
