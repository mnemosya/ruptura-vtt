/**
 * A releitura que cada aviso de token pede: poucos pedidos, nada escondido no
 * caminho, e resposta atrasada de uma cena não entra na outra.
 *
 * Uso: npx tsx tests/e2e/check-vtt-releitura-tokens.ts (servidor dev em localhost:PORTA, 3000 por padrão).
 */
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page, type Request } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
config({ path: ".env.local", quiet: true });
const url = process.env.SUPABASE_URL!, key = process.env.SUPABASE_ANON_KEY!, semSessao = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, semSessao);
const campanha = randomUUID(), alvo = randomUUID(), segredo = randomUUID(), outro = randomUUID(), usuarios: string[] = [];
const turma = Array.from({ length: 8 }, () => randomUUID());
const NOME_SECRETO = `Emboscada ${randomUUID().slice(0, 8)}`;
const browser = await chromium.launch({ headless: true });
let falhas = 0;
const ok = (cond: boolean, nome: string, detalhe = "") => { if (!cond) falhas++; console.log(`${cond ? "ok" : "FALHA"} - ${nome}${detalhe ? `: ${detalhe}` : ""}`); };
async function db(p: PromiseLike<{ error: unknown }>) { const r = await p; if (r.error) throw r.error; }
async function conta(nome: string) {
  const email = `releitura-${randomUUID()}@ruptura.dev`, password = randomUUID();
  const r = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: nome } });
  if (r.error) throw r.error;
  usuarios.push(r.data.user!.id);
  const banco = createClient(url, key, semSessao), s = (await banco.auth.signInWithPassword({ email, password })).data.session;
  if (!s) throw new Error(`sem sessão para ${nome}`);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
  return { id: r.data.user!.id, banco, page: await ctx.newPage() };
}
const token = (p: Page, id: string) => p.locator(`.rv-camada-tokens .rv-token[data-token-id="${id}"]`).first();
const some = (p: Page, id: string) => token(p, id).waitFor({ state: "detached", timeout: 25000 }).then(() => true, () => false);
const aparece = (p: Page, id: string) => token(p, id).waitFor({ state: "attached", timeout: 25000 }).then(() => true, () => false);
const abrir = async (p: Page) => {
  await p.goto(`${BASE_URL}/mesas/${campanha}`, { waitUntil: "domcontentloaded" });
  await p.waitForSelector(".rv-ferramentas", { timeout: 90000 });
  await p.getByText("Entrando na mesa").waitFor({ state: "hidden", timeout: 20000 }).catch(() => {});
};
const mudar = (id: string, campos: Record<string, unknown>) => db(admin.from("vtt_tokens").update(campos).eq("id", id));

try {
  const [n, j] = await Promise.all([conta("Narrador QA"), conta("Jogador QA")]);
  await db(admin.from("campaigns").insert({ id: campanha, name: "QA releitura temporária", owner_id: n.id }));
  await db(admin.from("campaign_members").insert({ campaign_id: campanha, user_id: j.id, role: "player", status: "active" }));
  await abrir(n.page);
  const cena1 = (await admin.from("vtt_scenes").select("id").eq("campaign_id", campanha).single()).data!.id as string;
  await n.page.close();
  const cena2 = (await admin.from("vtt_scenes").insert({ campaign_id: campanha, nome: "Segunda", largura: 14, altura: 14 }).select("id").single()).data!.id as string;
  const base = { campaign_id: campanha, visivel: true };
  await db(admin.from("vtt_tokens").insert([
    { ...base, id: alvo, scene_id: cena1, nome: "Alvo QA", sigla: "A0", q: 5, r: 6 },
    { ...base, id: segredo, scene_id: cena1, nome: NOME_SECRETO, sigla: "EM", q: 7, r: 6, visivel: false },
    { ...base, id: outro, scene_id: cena2, nome: "Outro QA", sigla: "OU", q: 3, r: 3 },
    ...turma.map((id, i) => ({ ...base, id, scene_id: cena1, nome: `Turma ${i}`, sigla: "T0", q: 2 + i, r: 9 })),
  ]));

  // Tudo o que chega ao navegador do jogador, e quantas releituras ele pede.
  let pedidos = 0, noAr = 0, ultimo = Date.now(), vazou = false;
  const eLeitura = (r: Request) => r.method() === "POST" && !!r.headers()["next-action"];
  const acabou = (r: Request) => { if (eLeitura(r)) { noAr--; ultimo = Date.now(); } };
  j.page.on("request", (r) => { if (eLeitura(r)) { pedidos++; noAr++; ultimo = Date.now(); } });
  j.page.on("requestfinished", acabou); j.page.on("requestfailed", acabou);
  /** O Next manda uma de cada vez: só dá para contar depois que a fila esvazia. */
  const sossego = async () => { const teto = Date.now() + 40000; while (Date.now() < teto && (noAr > 0 || Date.now() - ultimo < 2000)) await j.page.waitForTimeout(100); };
  j.page.on("response", (r) => { if (r.url().startsWith(BASE_URL)) void r.text().then((t) => { if (t.includes(NOME_SECRETO)) vazou = true; }, () => {}); });
  await abrir(j.page);
  ok(await aparece(j.page, alvo), "o jogador vê o token visível");
  await sossego();

  // Uma escrita em oito tokens: oito avisos no mesmo instante, seja qual for a pressa da máquina.
  pedidos = 0; ultimo = Date.now();
  const inicio = Date.now();
  await db(admin.from("vtt_tokens").update({ sigla: "T1" }).in("id", turma));
  const todos = await Promise.all(turma.map((id) => token(j.page, id).getByText("T1").waitFor({ state: "attached", timeout: 25000 }).then(() => true, () => false)));
  await sossego();
  ok(todos.every(Boolean), "oito tokens mudados de uma vez: os oito chegam");
  ok(pedidos >= 1 && pedidos <= 2, "e viram uma releitura, no máximo duas", `${pedidos} para 8 avisos; a fila esvaziou em ${((ultimo - inicio) / 1000).toFixed(1)} s`);

  for (let i = 1; i <= 8; i++) await mudar(alvo, { sigla: `A${i}` });
  ok(await token(j.page, alvo).getByText("A8").waitFor({ state: "attached", timeout: 25000 }).then(() => true, () => false), "oito mudanças seguidas no mesmo token: fica a última");

  await mudar(alvo, { visivel: false });
  ok(await some(j.page, alvo), "esconder tira o token da tela do jogador");
  await mudar(alvo, { visivel: true });
  ok(await aparece(j.page, alvo), "revelar traz de volta");
  ok(!vazou && await j.page.locator(`[data-token-id="${segredo}"]`).count() === 0, "o token escondido nunca chega ao navegador do jogador");

  // A resposta da primeira cena fica presa até o jogador já estar na segunda.
  let segurou = false;
  await j.page.route("**/*", async (rota) => {
    const r = rota.request();
    if (segurou || r.method() !== "POST" || !r.headers()["next-action"]) return rota.fallback();
    segurou = true;
    const resposta = await rota.fetch();
    await new Promise((s) => setTimeout(s, 4000));
    await rota.fulfill({ response: resposta }).catch(() => {});
  });
  await mudar(alvo, { sigla: "XX" });
  await j.page.waitForTimeout(1200);
  await db(n.banco.rpc("move_players_to_scene", { p_campaign_id: campanha, p_user_ids: [j.id], p_scene_id: cena2 }));
  ok(await aparece(j.page, outro), "o jogador chega à segunda cena");
  await j.page.waitForTimeout(5000);
  ok(segurou && await token(j.page, alvo).count() === 0 && await token(j.page, outro).count() === 1, "a resposta atrasada da primeira cena não entra na segunda", `segurou=${segurou}`);

  const [antiga, atual] = await Promise.all([cena1, cena2].map((c) => j.banco.rpc("read_vtt_scene_tokens", { p_scene_id: c })));
  ok(!!antiga.error && !atual.error, "o banco recusa ao jogador a cena em que ele não está", antiga.error?.message ?? "sem recusa");
} catch (e) {
  falhas++; console.error("Erro fatal:", e);
} finally {
  await browser.close();
  for (const t of ["vtt_tokens", "vtt_player_scene_assignments", "vtt_campaign_stage", "vtt_scenes"]) await admin.from(t).delete().eq("campaign_id", campanha);
  const { error } = await admin.from("campaigns").delete().eq("id", campanha);
  for (const u of usuarios) await admin.auth.admin.deleteUser(u);
  console.log(error ? `limpeza incompleta: ${error.message}` : "limpeza ok");
}
console.log(falhas ? `${falhas} falha(s)` : "tudo ok");
process.exit(falhas ? 1 : 0);
