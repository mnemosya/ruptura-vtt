/**
 * O cartão do token pelo jogador: no que é dele e no que não é.
 *
 * Uso: PORTA=3000 FOTOS=<pasta> npx tsx tests/e2e/check-vtt-token-do-jogador.ts
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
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
const esperarAte = async (f: () => Promise<boolean>, teto = 20000) => { const t = Date.now(); while (Date.now() - t < teto) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const campaignId = randomUUID(), usuarios: string[] = [];

async function conta(papel: string) {
  const email = `zz_e2e_tokenj-${papel}-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
  if (error || !data.user) throw new Error(error?.message);
  usuarios.push(data.user.id);
  return { id: data.user.id, email };
}

async function principal() {
  const [narrador, jogador] = await Promise.all(["narrador", "jogador"].map(conta));
  const s = (await novo("SUPABASE_ANON_KEY").auth.signInWithPassword({ email: jogador.email, password: SENHA })).data.session!;
  await certo(admin.from("campaigns").insert({ id: campaignId, name: "zz_e2e_tokenj_mesa", owner_id: narrador.id }));
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const cena = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 20, altura: 16 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: cena }, { onConflict: "campaign_id" }));
  const natsu = randomUUID(), payload = { ...personagemV12("Natsu", { recursos_atuais: { pv: 9, pe: 7 } }), inventario: [{ id: "l", itemSlug: "utilidade_lanterna_runica", itemNome: "Lanterna Rúnica", quantidade: 1 }] };
  await certo(admin.from("characters").insert({ id: natsu, campaign_id: campaignId, owner_id: jogador.id, name: "Natsu", payload }));
  await certo(admin.from("character_controllers").insert({ character_id: natsu, campaign_id: campaignId, user_id: jogador.id }));
  const linha = (nome: string, q: number, r: number, mais: object) => ({ scene_id: cena, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: null, nome, sigla: nome.slice(0, 2).toUpperCase(), lado: "pn", q, r, pv_atual: 8, pv_max: 12, condicoes: [], ...mais });
  const tokens = (await certo(admin.from("vtt_tokens").insert([linha("Natsu", 6, 7, { character_id: natsu, lado: "pj", pv_atual: null, pv_max: null }), linha("Guarda", 11, 6, {})]).select("id, nome"))) as { id: string; nome: string }[];
  const id = (n: string) => tokens.find((t) => t.nome === n)!.id;
  const ficha = async () => ((await certo(admin.from("characters").select("payload").eq("id", natsu).single())) as { payload: { recursos_atuais: { pv: number }; condicoes_ativas?: { conditionId?: string; ativa?: boolean }[] } }).payload;

  const browser = await chromium.launch(), erros: string[] = [];
  try {
    const x = await browser.newContext({ viewport: { width: 1360, height: 850 } });
    await x.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
    const p = await x.newPage(); p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|DevTools/.test(m.text())) erros.push(m.text().slice(0, 300)); });
    await p.goto(`${BASE}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
    await p.waitForSelector(".rv-token", { timeout: 60000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
    await recolherPainelDaSessao(p); await p.waitForTimeout(1500);
    const foto = async (n: string) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/${n}.png` }); } };
    const centro = async (n: string) => { const b = (await p.locator(`.rv-token[data-token-id="${id(n)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const cartao = p.locator('[data-testid="combate-cartao"]'), recursos = p.locator('[data-testid="combate-recursos"]'), botao = (n: string | RegExp) => cartao.getByRole("button", { name: n, exact: typeof n === "string" });
    const abrir = async (n: string) => { const c = await centro(n); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao.waitFor(); };

    const clicar = async (n: string) => { const c = await centro(n); await p.mouse.click(c.x, c.y); };
    await abrir("Natsu"); await p.waitForTimeout(900); registrar("J0a (o botão direito não abre os recursos)", (await recursos.count()) === 0); await p.keyboard.press("Escape"); await cartao.waitFor({ state: "detached" });
    await clicar("Natsu"); registrar("J0b (o clique abre no canto, sem balão)", await esperarAte(async () => { const b = await recursos.boundingBox(); return !!b && b.x < 5 && b.y < 5; }) && (await p.locator(".rv-cartao-token").count()) === 0); await p.waitForTimeout(500); await foto("j0-canto");
    { const c = await centro("Natsu"); await p.mouse.click(c.x, c.y + 230); } registrar("J0c (clicar no mapa vazio fecha)", await esperarAte(async () => (await recursos.count()) === 0));
    await clicar("Guarda"); await recursos.waitFor(); await p.waitForTimeout(400); registrar("J0d (o dos outros não mostra PV)", !/PV|Mana/i.test(await recursos.innerText()), await recursos.innerText()); await foto("j0-alheio"); await p.keyboard.press("Escape"); registrar("J0e (Esc fecha)", await esperarAte(async () => (await recursos.count()) === 0));
    await clicar("Natsu"); await recursos.waitFor(); await abrir("Natsu"); await p.waitForTimeout(900); await foto("j1-meu");
    const meu = (await cartao.innerText()).toLowerCase();
    registrar("J1 (no meu: ações, condições, ficha e luz)", ["Ações rápidas", "Condições", "Abrir ficha", "No canto", "Lanterna rúnica"].every((n) => meu.includes(n.toLowerCase())), meu);
    registrar("J2 (sem o que é do narrador)", !/Editar|Copiar|Duplicar|Tirar do mapa|Remover|Visível|Travado|Vê no escuro/i.test(meu), meu);
    await botao(/Lanterna rúnica/).click(); registrar("J3 (acendo a minha lanterna)", await esperarAte(async () => (await botao(/Lanterna rúnica/).getAttribute("aria-pressed")) === "true" && !!((await certo(admin.from("vtt_scenes").select("camadas").eq("id", cena).single())) as { camadas: { atmosfera?: { luz?: { runica?: string[] } } } }).camadas.atmosfera?.luz?.runica?.includes(id("Natsu"))));
    await botao(/^Condições/).click(); await botao("Caído").click();
    registrar("J4 (mudo a minha condição)", await esperarAte(async () => ((await ficha()).condicoes_ativas ?? []).some((c) => c.conditionId === "caido" && c.ativa !== false)), (await ficha()).condicoes_ativas); await foto("j2-condicoes");
    await recursos.getByRole("button", { name: /^PV:/ }).click(); await p.keyboard.type("-4"); await p.keyboard.press("Enter");
    registrar("J5 (e os meus PV)", await esperarAte(async () => (await ficha()).recursos_atuais.pv === 5), (await ficha()).recursos_atuais);
    await p.getByRole("button", { name: "Voltar" }).click(); await botao("Abrir ficha").click();
    registrar("J6 (abrir ficha)", await p.locator(".rc-folha, .rc-console, [data-testid=\"console-mesa\"], .cf-console, [role=dialog]").first().waitFor({ timeout: 20000 }).then(() => true, () => false)); await foto("j3-ficha");
    await p.reload({ waitUntil: "load" }); await p.waitForSelector(".rv-token"); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 }); await recolherPainelDaSessao(p); await p.waitForTimeout(1500);

    await abrir("Guarda"); await p.waitForTimeout(1200); await foto("j4-alheio"); const alheio = await cartao.innerText();
    registrar("J7 (num inimigo, o cartão do alvo; sem PV)", /Usar Perícia/i.test(alheio) && !/Marcar alvo|Condições|Ações rápidas|Editar|Copiar|ficha|PV/i.test(alheio) && (await recursos.count()) === 0, [alheio, await recursos.count()]); await p.keyboard.press("Escape");
    { const c = await centro("Guarda"); await p.keyboard.down("ControlOrMeta"); await p.mouse.click(c.x, c.y); await p.keyboard.up("ControlOrMeta"); }
    registrar("J8 (⌘ clique marca o alvo)", await p.locator(`.rv-token[data-token-id="${id("Guarda")}"] .rv-token-alvo`).waitFor({ state: "attached", timeout: 12000 }).then(() => true, () => false), [(await admin.from("vtt_targets").select("*").eq("scene_id", cena)).data, await p.locator("[role=alert]").allInnerTexts()]);
    const c = await centro("Natsu"); await p.mouse.click(c.x, c.y); await p.keyboard.press("ControlOrMeta+c"); await p.mouse.move(c.x + 200, c.y + 150, { steps: 3 }); await p.keyboard.press("ControlOrMeta+v"); await p.waitForTimeout(1500);
    registrar("J9 (copiar e colar é do narrador)", ((await certo(admin.from("vtt_tokens").select("id").eq("scene_id", cena))) as unknown[]).length === 2);
    registrar("Z1 (sem erros no console)", erros.length === 0, erros.slice(0, 4));
  } finally { await browser.close(); }
}
principal().catch((e) => { falhou++; console.error(e); }).finally(async () => {
  await admin.from("vtt_tokens").delete().eq("campaign_id", campaignId); await admin.from("characters").delete().eq("campaign_id", campaignId);
  await admin.from("vtt_campaign_stage").delete().eq("campaign_id", campaignId); await admin.from("vtt_scenes").delete().eq("campaign_id", campaignId); await admin.from("campaign_members").delete().eq("campaign_id", campaignId); await admin.from("campaigns").delete().eq("id", campaignId);
  await Promise.all(usuarios.map((u) => admin.auth.admin.deleteUser(u)));
  console.log(`\n${passou} ok, ${falhou} falhas`); process.exit(falhou ? 1 : 0);
});
