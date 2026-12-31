/**
 * Fora do ataque, os dados também caem na mesa e respondem à força do clique:
 * o Surto pelo chat, o dano do Combatente e o Reparar do Técnico na ficha.
 *
 * Uso: npx tsx tests/e2e/check-vtt-forca.ts   (servidor de desenvolvimento em localhost:3000)
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../fixtures/personagemV12";

config({ path: ".env.local" });
const env = (n: string) => process.env[n] ?? (() => { throw new Error(`${n} ausente`); })();
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const anon = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false } });
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let ok = 0, falhas = 0;
const registrar = (o: string, passou: boolean, detalhe = "") => { if (passou) ok++; else falhas++; console.log(`${passou ? "ok" : "FALHA"} - ${o}${detalhe ? `: ${detalhe}` : ""}`); };
const ate = async (f: () => Promise<boolean>, teto = 12000) => { const t = Date.now(); while (Date.now() - t < teto) { if (await f().catch(() => false)) return Date.now() - t; await new Promise((r) => setTimeout(r, 80)); } return null; };

async function main() {
  const email = `zz_e2e_forca_${Date.now()}@example.com`, senha = "Fixture#12345";
  const { data: u, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) throw error;
  const dono = u.user.id, campanha = randomUUID(), cena = randomUUID(), pj = randomUUID();
  const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const erros: string[] = [];
  try {
    const cria = async (t: string, linha: Record<string, unknown>) => { const r = await admin.from(t).insert(linha); if (r.error) throw new Error(`${t}: ${r.error.message}`); };
    await cria("campaigns", { id: campanha, name: "Força", owner_id: dono });
    const base = personagemV12("Mara", { atributos: { corpo: 3, mente: 2, animo: 2 } }) as unknown as Record<string, Record<string, unknown>>;
    await cria("characters", { id: pj, name: "Mara", status: "draft", campaign_id: campanha, owner_id: dono,
      payload: { ...base, niveis_vertente: { cinetica: 1 }, progressao: { ...base.progressao, classe_id: "combatente", subclasse_id: "brutalista", ranking: "E" } } });
    await cria("vtt_scenes", { id: cena, campaign_id: campanha, nome: "Cena", largura: 20, altura: 16, ativa: true });
    await cria("vtt_tokens", { id: randomUUID(), scene_id: cena, campaign_id: campanha, character_id: pj, nome: "Mara", sigla: "MA", lado: "pj", vertente: "nenhuma", q: 8, r: 6, tamanho: "medio", orientacao: 0, visivel: true });
    const s = await anon.auth.signInWithPassword({ email, password: senha });
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
    await ctx.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.data.session!.access_token, refresh_token: s.data.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
    const p: Page = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(`${BASE}/mesas/${campanha}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    const arenas = () => p.locator('[data-testid="physics-dice-arena"]').count();
    const foto = async (n: string) => { if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${n}.png` }); };

    // 1. O Surto pelo chat (`/s`).
    const campo = p.locator('[data-testid="chat-texto"], .pn-chat textarea, textarea').first();
    await campo.waitFor({ timeout: 30000 });
    await p.waitForTimeout(2500);
    await p.getByRole("button", { name: /falar como/i }).first().click();
    await p.waitForTimeout(300); await foto("forca-falar"); await p.getByTestId("painel-composer-menu-autoria").getByText(/^mara$/i).first().click();
    await campo.fill(process.env.COMANDO ?? "/s Surto de Energia");
    await campo.press("Escape"); await campo.press("Enter");
    const caiu = await ate(async () => (await arenas()) > 0);
    await foto("forca-surto");
    let surto: Record<string, unknown> | undefined;
    await ate(async () => { surto = (await admin.from("table_logs").select("payload").eq("campaign_id", campanha).eq("type", "overload_surge_used")).data?.[0]?.payload; return !!surto; });
    registrar("1 (o Surto pelo chat joga o dado na mesa)", caiu !== null && !!surto, JSON.stringify({ caiu, dano: surto?.danoPsiquico }));
    await foto("forca-surto-2");
    await ate(async () => (await arenas()) === 0);

    // 2. O dano do Combatente, segurando o botão.
    await p.goto(`${BASE}/mesas/${campanha}?ficha=${pj}`, { waitUntil: "domcontentloaded" });
    await p.getByRole("tab", { name: "Classe" }).or(p.getByRole("button", { name: "Classe", exact: true })).first().click({ timeout: 40000 });
    await p.getByRole("button", { name: /Dano do Ataque/i }).first().click({ timeout: 15000 });
    const rolar = p.locator(".ca-raiz .botao", { hasText: /^ROLAR$/ });
    await rolar.waitFor({ timeout: 10000 });
    const b = (await rolar.boundingBox())!;
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(1300);
    registrar("2a (segurar acende o botão)", (await rolar.getAttribute("class"))?.includes("na-mao") === true, "");
    await foto("forca-botao");
    await p.mouse.up();
    const caiuDano = await ate(async () => (await arenas()) > 0);
    await foto("forca-dano");
    const dados = p.locator(".ca-ddado:not([data-extra])");
    const pousou = await ate(async () => (await dados.count()) === 2);
    registrar("2b (o dano do Combatente cai na mesa e entra na bandeja)", caiuDano !== null && pousou !== null, (await dados.allTextContents()).join(" | "));
    await foto("forca-dano-2");
    await ate(async () => (await arenas()) === 0);

    // 3. A Negociação do Face.
    const { data: ficha } = await admin.from("characters").select("payload").eq("id", pj).single();
    await admin.from("characters").update({ payload: { ...ficha!.payload, progressao: { ...ficha!.payload.progressao, classe_id: "face", subclasse_id: "mercador" }, metadados: { ...ficha!.payload.metadados, classe_v12: {} } } }).eq("id", pj);
    await p.goto(`${BASE}/mesas/${campanha}?ficha=${pj}`, { waitUntil: "domcontentloaded" });
    await p.getByRole("tab", { name: "Classe" }).or(p.getByRole("button", { name: "Classe", exact: true })).first().click({ timeout: 40000 });
    await p.getByText("NEGOCIAÇÃO", { exact: true }).first().click({ timeout: 15000 });
    await p.waitForTimeout(400); await foto("forca-face");
    const negociar = p.locator(".fr-raiz .botao", { hasText: /^ROLAR \d+D8$/ }).first();
    await negociar.click({ timeout: 10000 });
    const caiuFace = await ate(async () => (await arenas()) > 0);
    const guardou = await ate(async () => {
      const r = await admin.from("characters").select("payload").eq("id", pj).single();
      return JSON.stringify(r.data?.payload.metadados?.classe_v12 ?? {}).includes("dados");
    });
    registrar("3 (a Negociação do Face joga os d8 na mesa)", caiuFace !== null && guardou !== null, JSON.stringify({ caiuFace, guardou }));
    await foto("forca-face-2");
  } finally {
    await browser.close();
    await admin.from("campaigns").delete().eq("id", campanha);
    await admin.from("characters").delete().eq("id", pj);
    await admin.auth.admin.deleteUser(dono);
  }
  registrar("9 (nenhum erro na página)", erros.length === 0, erros[0] ?? "");
  console.log(`\n${ok} ok, ${falhas} falha(s).`);
  process.exit(falhas ? 1 : 0);
}
void main().catch((e) => { console.error(e); process.exit(1); });
