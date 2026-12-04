/**
 * Mede os saltos de layout (CLS) da autenticação e da área logada com o
 * script da skill `fix-layout-shift` (skills/skills-emilkowalski): rede
 * Slow 4G, cache desligado, 390px (CPU 4× mais lenta) e 1440px, com um
 * vídeo por tela marcando em vermelho cada elemento que se moveu.
 *
 * Conta descartável e mesas `zz_e2e_mesa_saltos_` criadas aqui e apagadas
 * no fim, passe ou falhe. A sessão vai para `.auth/` (ignorada pelo git).
 *
 * Meça num build de produção (`next build --webpack && next start -p 3200`):
 * o servidor de dev carrega outro JS e outro CSS e mede saltos que o
 * usuário não vê.
 *
 * Uso:
 *   BASE_URL=http://localhost:3200 npx tsx scripts/dev/medir-saltos.ts antes
 *   ... corrige ...
 *   BASE_URL=http://localhost:3200 npx tsx scripts/dev/medir-saltos.ts depois
 *   (cd work/saltos && node ../../skills/skills-emilkowalski/skills/fix-layout-shift/scripts/shifts.cjs compare antes-logada depois-logada)
 *
 * SO=anon ou SO=logada mede só uma das metades.
 */

import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { personagemV12 } from "./fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
function req(n: string): string {
  const v = process.env[n];
  if (!v) { console.error(`Variável ausente: ${n}`); process.exit(1); }
  return v;
}

const BASE = process.env.BASE_URL ?? "http://localhost:3200";
const ROTULO = process.argv[2];
if (!ROTULO) { console.error("uso: medir-saltos.ts <rótulo>"); process.exit(1); }
const SO = process.env.SO;

const RAIZ = resolve("work/saltos");
const SHIFTS = resolve("skills/skills-emilkowalski/skills/fix-layout-shift/scripts/shifts.cjs");
const CHROME = process.env.CHROME_PATH ?? join(homedir(), "Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing");

const supabaseUrl = req("SUPABASE_URL"), anonKey = req("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, req("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

/**
 * As telas e os fluxos ficam num .cjs porque é o formato do script da
 * skill. Dados da conta chegam por variável de ambiente, nunca escritos
 * no arquivo.
 */
const CONFIG_ANON = `
const base = { baseURL: ${JSON.stringify(BASE)}, network: "slow4g", settle: 3000,
  widths: { mobile: [390, 844], desktop: [1440, 900] } };
module.exports = { ...base,
  routes: ["/login", "/redefinir-senha", "/join/token-que-nao-existe"],
  flows: {
    "login-criar": { route: "/login", steps: async (p) => { await p.getByTestId("login-mode-cadastrar").click(); await p.waitForTimeout(1500); } },
    "login-recuperar": { route: "/login", steps: async (p) => { await p.getByRole("button", { name: /recuperar senha/i }).click(); await p.waitForTimeout(1500); } },
    "login-erro": { route: "/login", steps: async (p) => {
      await p.getByRole("textbox", { name: "E-MAIL" }).fill("nao-e-email");
      await p.getByTestId("login-submit").click(); await p.waitForTimeout(1500);
      await p.getByRole("textbox", { name: "E-MAIL" }).fill("ninguem@ruptura.dev");
      await p.locator("input[type=password]").first().fill("senha-errada-123");
      await p.getByTestId("login-submit").click(); await p.waitForTimeout(4000);
    } },
    // Link de redefinição válido (tokens de uma sessão da conta descartável
    // no hash, como o e-mail do Supabase entrega): o caminho de verdade.
    "redefinir-link-valido": { route: "/login", steps: async (p) => {
      await p.goto(new URL("/redefinir-senha#access_token=" + process.env.SALTOS_AT + "&refresh_token=" + process.env.SALTOS_RT + "&type=recovery", base.baseURL).href);
      await p.waitForTimeout(6000);
    } },
    "login-entrar": { route: "/login", steps: async (p) => {
      await p.getByRole("textbox", { name: "E-MAIL" }).fill(process.env.SALTOS_EMAIL);
      await p.locator("input[type=password]").first().fill(process.env.SALTOS_SENHA);
      await p.getByTestId("login-submit").click();
      await p.waitForURL(/\\/mesas/, { timeout: 60000 }).catch(() => {});
      await p.waitForTimeout(4000);
    } },
  },
};
`;

const CONFIG_LOGADA = `
const base = { baseURL: ${JSON.stringify(BASE)}, network: "slow4g", settle: 3000,
  widths: { mobile: [390, 844], desktop: [1440, 900] }, storageState: process.env.SALTOS_SESSAO };
module.exports = { ...base,
  routes: ["/mesas", "/mesas/personagens", "/mesas/conta", "/mesas/compendio",
    "/perfil?userId=" + process.env.SALTOS_USER_ID,
    "/mesas/00000000-0000-0000-0000-000000000000", "/join/token-que-nao-existe"],
  flows: {
    "mesas-criar": { route: "/mesas", steps: async (p) => { await p.goto(new URL("/mesas?novo=1", base.baseURL).href); await p.waitForTimeout(3000); } },
    "mesas-convites": { route: "/mesas", steps: async (p) => { await p.getByRole("button", { name: /convidar para a mesa/i }).first().click(); await p.waitForTimeout(3000); } },
    "mesas-menu-perfil": { route: "/mesas", steps: async (p) => { await p.locator(".v1-perfil").first().click(); await p.waitForTimeout(1500); } },
    "mesas-perfil-modal": { route: "/mesas", steps: async (p) => { await p.locator('[data-testid=rede-pessoa-eu], a[href^="/perfil?userId="]').first().click(); await p.waitForTimeout(4000); } },
    "mesas-para-personagens": { route: "/mesas", steps: async (p) => { await p.locator('.v1-nav a[href="/mesas/personagens"]').first().click(); await p.waitForTimeout(4000); } },
    "personagens-filtros": { route: "/mesas/personagens", steps: async (p) => {
      const abas = p.locator('[role=tab], .v1-filtro, .v1-filtros button');
      const n = Math.min(await abas.count(), 4);
      for (let i = 0; i < n; i++) { await abas.nth(i).click().catch(() => {}); await p.waitForTimeout(1200); }
    } },
  },
};
`;

function rodar(nome: string, config: string, env: Record<string, string>) {
  const arq = join(RAIZ, `saltos-${nome}.config.cjs`);
  writeFileSync(arq, config);
  const r = spawnSync("node", [SHIFTS, "run", arq, `${ROTULO}-${nome}`], {
    cwd: RAIZ, stdio: "inherit", env: { ...process.env, ...env, CHROME_PATH: CHROME },
  });
  if (r.status !== 0) console.error(`shifts.cjs saiu com ${r.status} (${nome})`);
}

async function main() {
  mkdirSync(RAIZ, { recursive: true });
  mkdirSync(".auth", { recursive: true });
  const email = `saltos-${Date.now()}@ruptura.dev`, senha = randomUUID();
  const { data: u, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { display_name: "Saltos Teste" } });
  if (error) throw new Error(error.message);
  const userId = u.user.id;
  const sessao = resolve(".auth/saltos.json");

  const db = new Client({ connectionString: req("SUPABASE_DB_URL"), ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    for (const n of ["zz_e2e_mesa_saltos_As Cinzas de Vastra Sobre o Rio", "zz_e2e_mesa_saltos_Curta"]) {
      const c = await db.query<{ id: string }>("insert into campaigns (name, owner_id) values ($1, $2) returning id", [n, userId]);
      await db.query(`insert into characters (name, campaign_id, owner_id, payload) values ($1, $2, $3, $4::jsonb)`,
        ["Personagem Com Um Nome Bem Comprido", c.rows[0].id, userId, JSON.stringify(personagemV12("Personagem Com Um Nome Bem Comprido"))]);
    }

    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data: sess, error: e2 } = await anon.auth.signInWithPassword({ email, password: senha });
    if (e2) throw new Error(e2.message);
    const host = new URL(BASE).hostname;
    writeFileSync(sessao, JSON.stringify({ cookies: [{
      name: "ruptura_auth",
      value: JSON.stringify({ access_token: sess.session!.access_token, refresh_token: sess.session!.refresh_token }),
      domain: host, path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      expires: Math.floor(Date.now() / 1000) + 86400,
    }], origins: [] }));

    // Segunda sessão só para o link de redefinição (a primeira vira o cookie).
    const { data: sess2, error: e3 } = await anon.auth.signInWithPassword({ email, password: senha });
    if (e3) throw new Error(e3.message);
    const env = { SALTOS_EMAIL: email, SALTOS_SENHA: senha, SALTOS_USER_ID: userId, SALTOS_SESSAO: sessao,
      SALTOS_AT: sess2.session!.access_token, SALTOS_RT: sess2.session!.refresh_token };
    if (SO !== "logada") rodar("anon", CONFIG_ANON, env);
    if (SO !== "anon") rodar("logada", CONFIG_LOGADA, env);
  } finally {
    await db.query("delete from campaigns where owner_id = $1 and name like 'zz_e2e_mesa_saltos_%'", [userId]).catch(() => {});
    await db.end();
    await admin.auth.admin.deleteUser(userId).catch(() => {});
    try { writeFileSync(sessao, "{}"); } catch { /* nada */ }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
