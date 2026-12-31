/**
 * Ferramenta Ambiente com narrador e jogador logados: o que o narrador liga é
 * salvo, chega ao jogador na hora e a névoa limita o que ele vê.
 *
 * Uso: npx tsx tests/e2e/check-vtt-ambiente.ts [pasta das fotos] (servidor dev em localhost:3000).
 * Cria duas contas e uma campanha temporárias e apaga tudo no final.
 */
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!, fotos = process.argv[2];
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), ficha = randomUUID(), [meu, perto, longe] = [randomUUID(), randomUUID(), randomUUID()], usuarios: string[] = [];
const browser = await chromium.launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let falhas = 0;
function ok(cond: boolean, nome: string, detalhe = "") { if (!cond) falhas++; console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`); }
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `ambiente-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: nome } });
  if (r.error) throw r.error;
  usuarios.push(r.data.user!.id);
  const s = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.data.session!.access_token, refresh_token: s.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  return { id: r.data.user!.id, page: await ctx.newPage() };
}
const ate = async (f: () => Promise<boolean>, ms = 10000) => { for (const fim = Date.now() + ms; Date.now() < fim;) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const abrir = async (p: Page) => { await p.goto(`http://localhost:3000/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 }); await p.waitForSelector(".rv-ferramentas", { timeout: 60000 }); await p.waitForTimeout(3000); };
const foto = async (p: Page, n: string) => { if (fotos) await p.screenshot({ path: `${fotos}/${n}.jpg`, type: "jpeg", quality: 85 }); };
try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA ambiente temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: ficha, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id, payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: ficha, campaign_id: campanha, user_id: j.id }));
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  const tk = (id: string, nome: string, q: number, extra = {}) => ({ id, scene_id: cena, campaign_id: campanha, nome, sigla: nome.slice(0, 2).toUpperCase(), q, r: 6, visivel: true, ...extra });
  await db(admin.from("vtt_tokens").insert(tk(meu, "Raven QA", 3, { character_id: ficha, lado: "pj" })));
  await db(admin.from("vtt_tokens").insert([tk(perto, "Perto QA", 5), tk(longe, "Longe QA", 10)]));
  await db(admin.from("vtt_scenes").update({ visao_ligada: true }).eq("id", cena));

  const m = n.page, p = j.page, erros: string[] = [];
  for (const [quem, x] of [["narrador", m], ["jogador", p]] as const) {
    x.on("pageerror", (e) => erros.push(`${quem}: ${e.message}`));
    x.on("console", (c) => { if (c.type() === "error") console.log(`   (console ${quem}: ${c.text().slice(0, 160)})`); });
  }
  await Promise.all([abrir(m), abrir(p)]);
  const ve = (id: string) => p.locator(`.rv-token[data-token-id="${id}"]`).count().then((c) => c > 0);
  const ar = async () => ((await admin.from("vtt_scenes").select("camadas").eq("id", cena).single()).data!.camadas as { atmosfera?: { clima: Record<string, unknown>; efeitos: Record<string, { tipo: string }>; nevoaDaCena: unknown } }).atmosfera;
  /** O que o mapa do jogador mostra mudou desde a última foto. */
  const quadro = async () => (await p.locator("svg.rv-mapa").screenshot()).length;
  const liga = (k: string) => m.getByTestId(`ambiente-ligar-${k}`).click({ timeout: 8000 });

  ok(await ate(async () => await ve(meu) && await ve(perto) && await ve(longe)), "sem névoa, o jogador vê os dois inimigos");
  await p.keyboard.press("b");
  ok(await p.getByTestId("ferramenta-ambiente").count() === 0, "o jogador não tem a ferramenta");
  await foto(p, "r0-jogador");

  await m.keyboard.press("b"); const seco = await quadro();
  await liga("chuva"); await liga("tempestade"); const t0 = Date.now();
  ok(await ate(async () => await quadro() > seco * 1.15, 8000), "chuva e tempestade aparecem ao vivo no jogador", `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok(await ate(async () => { const c = (await ar())?.clima; return c?.chuva === true && c.tempestade === true; }), "os dois ficam salvos juntos");
  await m.getByTestId("ambiente-abrir-tempestade").click();
  const nivel = m.getByRole("slider", { name: "Intensidade da tempestade" });
  await nivel.focus(); for (const t of ["ArrowLeft", "ArrowLeft", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight"]) await nivel.press(t);
  ok(await ate(async () => (await ar())?.clima.nivelArcano === 4), "mudanças rápidas de intensidade gravam a última");
  ok(await m.getByText("Não foi possível salvar").count() === 0, "sem aviso de erro ao narrador");
  await p.waitForTimeout(1500); await Promise.all([foto(m, "r1-narrador"), foto(p, "r1-jogador")]);

  await liga("nevoeiro"); await m.getByTestId("ambiente-abrir-nevoeiro").click();
  await m.getByRole("slider", { name: "Densidade do nevoeiro" }).press("ArrowRight");
  ok(await ate(async () => !(await ve(longe))) && await ve(perto), "nevoeiro denso: some quem está a 7 m, fica quem está a 2 m");
  await p.waitForTimeout(800); await foto(p, "r2-jogador");
  await liga("nevoeiro");
  ok(await ate(() => ve(longe)), "desligar o nevoeiro devolve o inimigo distante");

  await m.getByTestId("ambiente-nevoa").click(); await m.getByTestId("area-cena-inteira").click(); await m.getByTestId("efeito-manter").click();
  ok(await ate(async () => !(await ve(longe))) && await ve(perto), "névoa espessa na cena inteira limita a 3 m");
  await m.locator(".rv-etiqueta.is-alto button").first().click(); await m.getByTestId("efeito-excluir").click();
  ok(await ate(() => ve(longe)), "excluir a névoa devolve a vista");

  // Fumaça entre os dois: 2 m de raio no meio do caminho do inimigo distante.
  await m.getByTestId("ambiente-fumaca").click(); await m.getByTestId("area-tipo-esfera").click();
  const lugar = async (id: string) => (await m.locator(`.rv-token[data-token-id="${id}"] circle`).first().boundingBox())!;
  const a = await lugar(perto), b = await lugar(longe), metro = (b.x - a.x) / 5, x0 = a.x + a.width / 2 + metro * 2.5, y0 = a.y + a.height / 2;
  await m.mouse.move(x0, y0); await m.mouse.down(); await m.mouse.move(x0 + metro, y0, { steps: 4 }); await m.mouse.move(x0 + metro * 2, y0, { steps: 4 }); await m.mouse.up();
  await m.getByTestId("efeito-manter").click({ timeout: 8000 });
  const areas = async () => (await admin.from("vtt_areas").select("id, tipo, raio_m").eq("scene_id", cena)).data ?? [];
  ok(await ate(async () => { const l = await areas(); return l.length === 1 && (await ar())?.efeitos[l[0].id]?.tipo === "fumaca"; }), "a fumaça fica salva como área", JSON.stringify(await areas()));
  ok(await ate(async () => !(await ve(longe))) && await ve(perto), "a fumaça no caminho esconde o inimigo de trás");
  await p.waitForTimeout(1200); await Promise.all([foto(m, "r3-narrador"), foto(p, "r3-jogador")]);

  await Promise.all([abrir(m), abrir(p)]);
  const c = (await ar())?.clima;
  ok(c?.chuva === true && c.tempestade === true && c.nevoeiro === false && await m.getByTestId("etiqueta-de-efeito").count() === 1, "recarregar mantém clima e fumaça");
  ok(!(await ve(longe)) && await ve(perto), "e o jogador continua sem ver atrás da fumaça");
  await foto(p, "r4-jogador");
  await m.getByTestId("etiqueta-de-efeito").getByRole("button").first().click(); await m.getByTestId("efeito-excluir").click();
  ok(await ate(async () => (await areas()).length === 0 && Object.keys((await ar())!.efeitos).length === 0) && await ate(() => ve(longe)), "excluir a fumaça limpa o banco e a vista");
  await m.getByTestId("ambiente-ligar-chuva").click(); await liga("tempestade");
  ok(await ate(async () => { const z = (await ar())?.clima; return z?.chuva === false && z.tempestade === false; }), "desligar tudo fica salvo");
  ok(erros.length === 0, "nenhum erro nas duas telas", erros.join(" | "));
} catch (e) { falhas++; console.log("PAROU", e); for (const [i, c] of browser.contexts().entries()) for (const x of c.pages()) await foto(x, `parou-${i}`).catch(() => {}); }
finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_areas", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) { const r = await admin.from(t).delete().eq("campaign_id", campanha); if (r.error) console.log("limpeza", t, r.error.message); }
  for (const r of [await admin.from("campaigns").delete().eq("id", campanha), await admin.from("characters").delete().eq("id", ficha)]) if (r.error) console.log("limpeza", r.error.message);
  for (const id of usuarios) { const r = await admin.auth.admin.deleteUser(id); if (r.error) console.log("limpeza conta", r.error.message); }
  const [x, y] = [await admin.from("campaigns").select("id").eq("id", campanha), await admin.from("characters").select("id").eq("id", ficha)];
  const vivas = (await Promise.all(usuarios.map((id) => admin.auth.admin.getUserById(id)))).filter((r) => r.data.user).length;
  console.log(`Sobrou: ${x.data?.length} campanha, ${y.data?.length} ficha, ${vivas} conta.`);
  process.exitCode = falhas ? 1 : 0;
}
