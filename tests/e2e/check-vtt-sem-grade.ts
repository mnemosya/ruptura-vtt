/**
 * Cena SEM GRADE: nada encaixa, nada se mede em casas, nada desenha hexágono.
 *
 * Uso: npx tsx tests/e2e/check-vtt-sem-grade.ts (servidor dev em localhost:3000; SAIDA=pasta guarda capturas).
 */
import { BASE_URL } from "../../scripts/dev/authSession";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { hexParaPixel } from "../../src/lib/vtt/hex";
import { personagemV12 } from "../fixtures/personagemV12";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!;
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const campanha = randomUUID(), personagem = randomUUID(), raven = randomUUID(), bruto = randomUUID(), parede = randomUUID();
const usuarios: string[] = [];
const TAM = 26;
const browser = await chromium.launch({ headless: true });
let falhas = 0;
function ok(cond: boolean, nome: string, detalhe = "") {
  if (!cond) falhas++;
  console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`);
}
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `semgrade-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: nome } });
  if (r.error) throw r.error;
  usuarios.push(r.data.user!.id);
  const sess = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password });
  if (sess.error) throw sess.error;
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: sess.data.session!.access_token, refresh_token: sess.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  return { id: r.data.user!.id, page: await ctx.newPage() };
}
type P = { q: number; r: number };
/** Lugar exato de um token no banco: âncora + deslocamento. */
async function lugar(id: string) {
  const t = (await admin.from("vtt_tokens").select("q,r,offset_q,offset_r").eq("id", id).single()).data!;
  return { q: t.q + Number(t.offset_q ?? 0), r: t.r + Number(t.offset_r ?? 0), solto: Number(t.offset_q ?? 0) !== 0 || Number(t.offset_r ?? 0) !== 0 };
}
/** Espera a gravação aparecer no banco (até 10 s) em vez de um tempo fixo. */
async function ate<T>(ler: () => PromiseLike<T>, bom: (v: T) => boolean) {
  let v = await ler();
  for (let i = 0; i < 40 && !bom(v); i++) { await new Promise((r) => setTimeout(r, 250)); v = await ler(); }
  return v;
}
const mudou = (id: string, antes: P) => ate(() => lugar(id), (v) => Math.abs(v.q - antes.q) + Math.abs(v.r - antes.r) > 0.001);
const metros = (a: P, b: P) => { const x = hexParaPixel(a, 1), y = hexParaPixel(b, 1); return Math.hypot(x.x - y.x, x.y - y.y) / Math.sqrt(3); };
const mostra = (p: P) => `${p.q.toFixed(2)},${p.r.toFixed(2)}`;
/** Onde o token está desenhado, e quantos pixels de tela vale uma unidade do mapa. */
const naTela = (p: Page, id: string) => p.evaluate(`(() => { const m = document.querySelector('.rv-camada-tokens .rv-token[data-token-id="${id}"]').getScreenCTM(); return { x: m.e, y: m.f, k: m.a }; })()`) as Promise<{ x: number; y: number; k: number }>;
/** Ponto da tela a (dx, dy) metros do token. */
async function perto(p: Page, id: string, dx: number, dy: number) {
  const c = await naTela(p, id), u = c.k * TAM * Math.sqrt(3);
  return { c, fim: { x: c.x + dx * u, y: c.y + dy * u } };
}
async function foto(p: Page, nome: string) { if (process.env.SAIDA) await p.screenshot({ path: `${process.env.SAIDA}/${nome}.png` }); }
async function arrastar(p: Page, id: string, dx: number, dy: number, nome: string) {
  const antes = await lugar(id), { c, fim } = await perto(p, id, dx, dy);
  await p.mouse.move(c.x, c.y); await p.mouse.down();
  await p.mouse.move(fim.x, fim.y, { steps: 12 });
  await p.waitForTimeout(400);
  const visto = await p.evaluate(`(() => ({ rotulo: document.querySelector('[data-testid="vtt-rotulo-arrasto"]')?.textContent ?? "",
    circulos: document.querySelectorAll('[data-testid="vtt-destino-arrasto"] circle').length, hexes: document.querySelectorAll('[data-testid="vtt-destino-arrasto"] path').length }))()`) as { rotulo: string; circulos: number; hexes: number };
  await foto(p, nome);
  await p.mouse.up();
  const depois = await mudou(id, antes); await p.waitForTimeout(500);
  const a = hexParaPixel(antes, 1), m = { x: a.x + dx * Math.sqrt(3), y: a.y + dy * Math.sqrt(3) };
  const r = m.y / 1.5, alvo = { q: m.x / Math.sqrt(3) - r / 2, r };
  return { ...visto, antes, alvo, depois };
}
const ferramenta = (p: Page, nome: string) => p.locator(`.rv-ferramentas .rv-ferr-btn[aria-label^="${nome}"]`).click();
try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA sem grade temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await db(admin.from("characters").insert({ id: personagem, name: "Raven QA", status: "draft", campaign_id: campanha, owner_id: j.id,
    payload: personagemV12("Raven QA", { atributos: { corpo: 3, mente: 2, animo: 3 }, pericias: { luta: 2 } }) }));
  await db(admin.from("character_controllers").insert({ character_id: personagem, campaign_id: campanha, user_id: j.id }));
  const abrir = async (p: Page) => { await p.goto(`${BASE_URL}/mesas/${campanha}`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".rv-ferramentas", { timeout: 90000 });
    await p.getByText("Entrando na mesa").waitFor({ state: "hidden", timeout: 20000 }).catch(() => {}); await p.waitForTimeout(800); };
  await abrir(n.page);
  const cena = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await db(admin.from("vtt_tokens").insert([
    { id: raven, scene_id: cena, campaign_id: campanha, nome: "Raven QA", sigla: "RQ", q: 5, r: 6, visivel: true, character_id: personagem },
    { id: bruto, scene_id: cena, campaign_id: campanha, nome: "Bruto QA", sigla: "BQ", q: 4, r: 9, visivel: true },
  ]));
  await db(admin.from("vtt_scenes").update({ camadas: { grade: { visivel: false, bloqueada: false } } }).eq("id", cena));
  await Promise.all([abrir(n.page), abrir(j.page)]);
  await Promise.all([n.page, j.page].map((p) => p.locator(`.rv-token[data-token-id="${raven}"]`).first().waitFor()));

  const um = await arrastar(n.page, raven, 3.37, 1.21, "1-arrasto");
  ok(metros(um.depois, um.alvo) < 0.05, "o token fica onde foi solto", `${mostra(um.depois)}, mão em ${mostra(um.alvo)}`);
  ok(um.rotulo === "3,6 m", "a distância é a reta em metros", um.rotulo);
  ok(um.circulos === 1 && um.hexes === 0, "o destino é um círculo, sem hexágono");
  const visto = async (p: Page) => { const a = await naTela(p, raven), b = await naTela(p, bruto), o = hexParaPixel({ q: 4, r: 9 }, 1), d = hexParaPixel(um.depois, 1);
    return Math.hypot((a.x - b.x) / b.k / TAM - (d.x - o.x), (a.y - b.y) / b.k / TAM - (d.y - o.y)) / Math.sqrt(3); };
  const erro = await ate(() => visto(j.page), (v) => v < 0.05);
  ok(erro < 0.05, "o jogador vê o token no mesmo ponto", `${erro.toFixed(3)} m`);

  const pouco = await arrastar(n.page, raven, 0.31, -0.12, "2-pouco");
  ok(metros(pouco.depois, pouco.alvo) < 0.05, "mover 30 cm move 30 cm", mostra(pouco.depois));
  await n.page.keyboard.press("ControlOrMeta+z"); await mudou(raven, pouco.depois);
  ok(metros(await lugar(raven), pouco.antes) < 0.02, "desfazer volta ao ponto exato", mostra(await lugar(raven)));

  const p1 = await lugar(raven), b1 = await lugar(bruto);
  const vetor = { x: hexParaPixel(b1, 1).x - hexParaPixel(p1, 1).x, y: hexParaPixel(b1, 1).y - hexParaPixel(p1, 1).y };
  const cima = await arrastar(n.page, raven, vetor.x / Math.sqrt(3), vetor.y / Math.sqrt(3), "3-ocupado");
  const folga = metros(cima.depois, b1);
  ok(cima.rotulo.includes("Espaço ocupado"), "em cima de outro token avisa", cima.rotulo);
  ok(folga >= 0.79 && folga < 1.3, "e para encostado nele", `${folga.toFixed(2)} m`);

  // Grupo
  const cr = await naTela(n.page, raven), cb = await naTela(n.page, bruto);
  await n.page.mouse.click(cr.x, cr.y); await n.page.waitForTimeout(300); await n.page.keyboard.press("Escape");
  await n.page.mouse.click(cr.x, cr.y); await n.page.keyboard.down("Shift"); await n.page.mouse.click(cb.x, cb.y); await n.page.keyboard.up("Shift"); await n.page.waitForTimeout(300);
  const g0 = [await lugar(raven), await lugar(bruto)];
  const g = await arrastar(n.page, bruto, 2.43, -1.17, "4-grupo");
  await mudou(raven, g0[0]);
  const g1 = [await lugar(raven), await lugar(bruto)];
  ok(g.circulos === 2, "o grupo mostra dois círculos", String(g.circulos));
  ok(metros(g1[1], g.alvo) < 0.05 && Math.abs((g1[0].q - g1[1].q) - (g0[0].q - g0[1].q)) < 0.02 && Math.abs((g1[0].r - g1[1].r) - (g0[0].r - g0[1].r)) < 0.02,
    "o grupo anda inteiro, na mesma formação", `${mostra(g1[0])} e ${mostra(g1[1])}`);

  // Régua, marca, ping
  await ferramenta(n.page, "Medir");
  const reg = await perto(n.page, raven, -3.42, 0.4);
  await n.page.mouse.move(reg.c.x, reg.c.y); await n.page.mouse.down(); await n.page.mouse.move(reg.fim.x, reg.fim.y, { steps: 8 }); await n.page.waitForTimeout(300);
  const medida = await n.page.locator(".rv-camada-medicao").textContent();
  ok(!!medida?.includes("3,4 m"), "a régua mede do ponto ao ponto", medida ?? "");
  await foto(n.page, "5-regua"); await n.page.mouse.up(); await n.page.keyboard.press("Escape");
  await ferramenta(n.page, "Marcar");
  const mk = await perto(n.page, raven, -2.3, 1.37);
  await n.page.mouse.click(mk.fim.x, mk.fim.y);
  const marcas = async () => (await admin.from("vtt_marks").select("pontos").eq("scene_id", cena)).data ?? [];
  const marca = (await ate(marcas, (m) => m.length > 0))[0]?.pontos?.[0] as P | undefined;
  await n.page.locator(".rv-marca-ping").first().waitFor({ timeout: 8000 }).catch(() => {});
  const rv = await lugar(raven), ideal = { x: hexParaPixel(rv, 1).x - 2.3 * Math.sqrt(3), y: hexParaPixel(rv, 1).y + 1.37 * Math.sqrt(3) };
  ok(!!marca && Math.hypot(hexParaPixel(marca, 1).x - ideal.x, hexParaPixel(marca, 1).y - ideal.y) < 0.1, "a marca cai no ponto clicado", marca && mostra(marca));
  ok(await n.page.locator(".rv-marca-ping circle.rv-marca-hex").count() === 1 && await n.page.locator(".rv-marca-ping polygon").count() === 0, "a marca é redonda");
  await n.page.mouse.move(mk.fim.x + 200, mk.fim.y); await foto(n.page, "6-marca");
  await n.page.mouse.click(mk.fim.x, mk.fim.y);
  ok((await ate(marcas, (m) => m.length === 0)).length === 0, "clicar na marca apaga");
  await ferramenta(n.page, "Interagir");
  const pg = await perto(n.page, raven, -2, 2.3);
  await n.page.mouse.move(pg.fim.x, pg.fim.y); await n.page.mouse.down();
  await n.page.locator(".rv-ping").first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(await n.page.locator(".rv-ping").count() > 0, "segurar no mapa ainda dá ping"); await n.page.mouse.up();

  // Duplicar pelo menu
  const cd = await naTela(n.page, bruto);
  await n.page.mouse.click(cd.x, cd.y, { button: "right" });
  await n.page.getByTestId("combate-cartao").getByRole("button", { name: "Duplicar" }).click();
  const todos = await ate(async () => (await admin.from("vtt_tokens").select("id").eq("scene_id", cena)).data ?? [], (t) => t.length === 3);
  await n.page.waitForTimeout(2500);
  const copia = todos.find((t) => t.id !== raven && t.id !== bruto);
  const longe = copia ? metros(await lugar(copia.id), await lugar(bruto)) : -1;
  ok(longe > 0.99 && longe < 2, "a cópia nasce encostada no original", `${longe.toFixed(2)} m`);

  // Cena cheia: nada do que se desenha é hexágono.
  await db(admin.from("vtt_tokens").insert({ scene_id: cena, campaign_id: campanha, nome: "Ogro QA", sigla: "OG", q: 1, r: 12, offset_q: 0.3, offset_r: 0.2, visivel: true, tamanho: "grande" }));
  await db(admin.from("vtt_terrain").insert([[9, 9], [10, 9], [9, 10], [10, 10], [11, 9]].map(([q, r]) => ({ scene_id: cena, campaign_id: campanha, q, r, tipo: "dificil" }))));
  await db(admin.from("vtt_terrain").insert([[12, 4], [13, 4]].map(([q, r]) => ({ scene_id: cena, campaign_id: campanha, q, r, tipo: "bloqueado" }))));
  await db(admin.from("vtt_areas").insert({ scene_id: cena, campaign_id: campanha, tipo: "esfera", origem_q: 1.8, origem_r: 12.2, raio_m: 2.5, cor: "roxo", opacidade: 0.3, visivel: true, criador_id: n.id }));
  await abrir(n.page); await n.page.locator(".rv-camada-atingidos circle").first().waitFor({ timeout: 10000 }).catch(() => {});
  const conta2 = (sel: string) => n.page.locator(sel).count();
  ok(await conta2(".rv-token-pegada circle") === 1 && await conta2(".rv-token-pegada path") === 0, "o token grande ocupa um círculo");
  ok(await conta2(".rv-camada-atingidos circle") === 2 && await conta2(".rv-camada-atingidos path") === 0 && await conta2(".rv-area-celula") === 0, "a área marca o token, não células");
  ok(await conta2(".rv-terreno-real") === 2 && await conta2(".rv-terreno-real text") === 0, "o terreno é uma mancha por tipo, sem marca por célula");
  ok(await n.page.locator(".rv-camada-grade").evaluate((e) => getComputedStyle(e).opacity) === "0", "a grade não aparece");
  await foto(n.page, "10-cena-cheia");

  await db(admin.from("vtt_tokens").delete().eq("scene_id", cena).neq("id", raven));
  // Parede fora do eixo das células: o jogador para encostado nela.
  const o = await lugar(raven), ox = hexParaPixel(o, 1).x / Math.sqrt(3);
  const px = ox - 1.83, pt = (r: number) => ({ q: px - r / 2, r });
  await db(admin.from("vtt_walls").insert({ id: parede, scene_id: cena, campaign_id: campanha, tipo: "parede", pontos: [pt(-2), pt(30)], bloqueia_movimento: true }));
  await abrir(j.page); await j.page.locator(`.rv-token[data-token-id="${raven}"]`).first().waitFor();
  const barra = await arrastar(j.page, raven, -4, 0.3, "7-parede");
  const fx = hexParaPixel(barra.depois, 1).x / Math.sqrt(3);
  ok(barra.rotulo.includes("Parede no caminho") && fx > px && fx < px + 0.6, "a parede segura no ponto dela, não na célula", `${barra.rotulo}; a ${(fx - px).toFixed(2)} m da parede`);
  await foto(j.page, "8-jogador");

  // Religar a grade: volta tudo a encaixar.
  await db(admin.from("vtt_walls").delete().eq("id", parede));
  await db(admin.from("vtt_scenes").update({ camadas: {} }).eq("id", cena));
  await abrir(n.page); await n.page.locator(`.rv-token[data-token-id="${raven}"]`).first().waitFor();
  const com = await arrastar(n.page, raven, -2.2, 0.2, "9-com-grade");
  ok(!com.depois.solto && com.hexes === 1 && com.circulos === 0, "com grade, o token encaixa na célula", mostra(com.depois));
  assert.equal(falhas, 0, `${falhas} falha(s)`);
  console.log("tudo ok");
} finally {
  await browser.close();
  for (const t of ["character_controllers", "table_logs", "vtt_marks", "vtt_measurements", "vtt_areas", "vtt_terrain", "vtt_wall_openings", "vtt_walls", "vtt_tokens", "vtt_campaign_stage", "vtt_scenes", "campaign_members"]) await admin.from(t).delete().eq("campaign_id", campanha);
  await admin.from("campaigns").delete().eq("id", campanha);
  await admin.from("characters").delete().eq("id", personagem);
  for (const id of usuarios) await admin.auth.admin.deleteUser(id);
  console.log("Fixtures temporárias removidas.");
}
