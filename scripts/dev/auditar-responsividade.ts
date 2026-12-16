/**
 * Auditoria de responsividade — área de autenticação e área autenticada.
 *
 * Fotografa cada tela em vários tamanhos de janela e mede o que a foto
 * sozinha não acusa: rolagem horizontal, elementos que vazam da janela,
 * alvos de toque pequenos e texto que encolheu demais.
 *
 * Conta descartável criada com service role (como `check-casca-autenticada`)
 * e uma mesa de fixture com o prefixo `zz_e2e_mesa_` (varrida pelos
 * limpadores de resíduo); as duas são apagadas no fim, passe ou falhe.
 *
 * Uso:
 *   BASE_URL=http://localhost:3108 npx tsx scripts/dev/auditar-responsividade.ts [saída]
 *   (saída padrão: work/responsividade)
 */

import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { chromium, type Page } from "playwright";
import { personagemV12 } from "../../tests/fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
function req(n: string): string {
  const v = process.env[n];
  if (!v) { console.error(`Variável ausente: ${n}`); process.exit(1); }
  return v;
}

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SAIDA = process.argv[2] ?? "work/responsividade";
const SO = (process.env.SO ?? "").split(",").filter(Boolean);

const supabaseUrl = req("SUPABASE_URL"), anonKey = req("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, req("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

export const TAMANHOS = [
  { nome: "320x568", w: 320, h: 568, mobile: true },
  { nome: "390x844", w: 390, h: 844, mobile: true },
  { nome: "844x390", w: 844, h: 390, mobile: true },
  { nome: "768x1024", w: 768, h: 1024, mobile: true },
  { nome: "1024x768", w: 1024, h: 768, mobile: false },
  { nome: "1280x720", w: 1280, h: 720, mobile: false },
  { nome: "1920x1080", w: 1920, h: 1080, mobile: false },
];

interface Tela { nome: string; url: string; auth: boolean; esperar?: string; acao?: (p: Page) => Promise<void> }

async function medir(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const doc = document.scrollingElement!;
    const vazam: string[] = [], toques: string[] = [], miudos: string[] = [];
    const rotulo = (el: Element) => {
      const c = typeof (el as HTMLElement).className === "string" ? (el as HTMLElement).className.split(" ").filter(Boolean).slice(0, 2).join(".") : "";
      const t = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
      return `${el.tagName.toLowerCase()}${c ? "." + c : ""}${t ? ` "${t}"` : ""}`;
    };
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Vaza para a direita/esquerda sem um ancestral que corte.
      if (r.right > vw + 1 || r.left < -1) {
        let cortado = false;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          const o = getComputedStyle(a);
          if (o.overflowX !== "visible" || o.position === "fixed" && (o.overflow === "hidden")) { cortado = true; break; }
        }
        if (!cortado && cs.position !== "fixed" && vazam.length < 12) vazam.push(`${rotulo(el)} [${Math.round(r.left)}→${Math.round(r.right)}]`);
      }
      const interativo = el.matches("a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab]");
      if (interativo && r.top < vh * 3 && (r.width < 24 || r.height < 24) && toques.length < 15) toques.push(`${rotulo(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (el.childNodes.length && Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())) {
        const fs = parseFloat(cs.fontSize);
        if (fs < 11 && miudos.length < 10) miudos.push(`${rotulo(el)} ${fs}px`);
      }
    }
    return {
      rolagemHorizontal: doc.scrollWidth > vw + 1 ? `${doc.scrollWidth} > ${vw}` : null,
      alturaDoc: doc.scrollHeight, vh,
      vazam, toques, miudos,
    };
  });
}

async function main() {
  mkdirSync(SAIDA, { recursive: true });
  const email = `resp-${Date.now()}@ruptura.dev`, senha = randomUUID();
  const { data: u, error } = await admin.auth.admin.createUser({
    email, password: senha, email_confirm: true, user_metadata: { display_name: "Responsividade Teste" } });
  if (error) throw new Error(error.message);
  const userId = u.user.id;

  const db = new Client({ connectionString: req("SUPABASE_DB_URL"), ssl: { rejectUnauthorized: false } });
  await db.connect();
  let campanhaId = "";
  try {
    const nomes = ["zz_e2e_mesa_resp_As Cinzas de Vastra Sobre o Rio", "zz_e2e_mesa_resp_Curta"];
    for (const n of nomes) {
      const c = await db.query<{ id: string }>("insert into campaigns (name, owner_id) values ($1, $2) returning id", [n, userId]);
      campanhaId ||= c.rows[0].id;
      await db.query(`insert into characters (name, campaign_id, owner_id, payload) values ($1, $2, $3, $4::jsonb)`,
        ["Personagem Com Um Nome Bem Comprido", c.rows[0].id, userId, JSON.stringify(personagemV12("Personagem Com Um Nome Bem Comprido"))]);
    }

    const anon = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data: sess } = await anon.auth.signInWithPassword({ email, password: senha });
    const cookie = { name: "ruptura_auth", value: JSON.stringify({ access_token: sess!.session!.access_token, refresh_token: sess!.session!.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" as const, expires: Math.floor(Date.now() / 1000) + 86400 };

    const telas: Tela[] = [
      { nome: "login", url: "/login", auth: false, esperar: "form" },
      { nome: "login-criar", url: "/login", auth: false, esperar: "form", acao: async (p: Page) => { await p.getByRole("button", { name: "Criar conta" }).click(); await p.waitForTimeout(700); } },
      { nome: "login-recuperar", url: "/login", auth: false, esperar: "form", acao: async (p: Page) => { await p.getByRole("button", { name: "RECUPERAR SENHA" }).click(); await p.waitForTimeout(700); } },
      { nome: "redefinir-senha", url: "/redefinir-senha", auth: false },
      { nome: "join-invalido", url: "/join/token-que-nao-existe", auth: false },
      { nome: "join-invalido-logado", url: "/join/token-que-nao-existe", auth: true },
      { nome: "mesas", url: "/mesas", auth: true, esperar: ".v1-cab" },
      { nome: "mesas-criar", url: "/mesas?novo=1", auth: true, esperar: ".v1-modal" },
      { nome: "mesas-convites", url: "/mesas", auth: true, esperar: ".v1-cab", acao: async (p: Page) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.getByRole("button", { name: /convidar para a mesa/i }).first().click(); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(800); } },
      { nome: "mesas-menu-perfil", url: "/mesas", auth: true, esperar: ".v1-perfil", acao: async (p: Page) => { await p.locator(".v1-perfil").first().click(); await p.waitForTimeout(500); } },
      { nome: "personagens", url: "/mesas/personagens", auth: true, esperar: ".v1-cab" },
      { nome: "conta", url: "/mesas/conta", auth: true, esperar: ".v1-cab" },
      { nome: "compendio", url: "/mesas/compendio", auth: true },
      { nome: "perfil", url: `/perfil?userId=${userId}`, auth: true },
      { nome: "perfil-modal", url: "/mesas", auth: true, esperar: ".v1-cab", acao: async (p: Page) => { await p.evaluate(() => window.scrollTo(0, 0)); await p.locator(`[data-testid=rede-pessoa-eu], a[href^="/perfil?userId="]`).first().click(); await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(1500); } },
      { nome: "mesa-nao-encontrada", url: "/mesas/00000000-0000-0000-0000-000000000000", auth: true },
    ].filter((t) => !SO.length || SO.includes(t.nome));

    const relatorio: Record<string, Record<string, unknown>> = {};
    const b = await chromium.launch({ headless: true });
    try {
      for (const tam of TAMANHOS.filter((x) => !process.env.TAM || process.env.TAM.split(",").includes(x.nome))) {
        for (const auth of [false, true]) {
          const ctx = await b.newContext({ viewport: { width: tam.w, height: tam.h }, isMobile: tam.mobile, hasTouch: tam.mobile, deviceScaleFactor: 1, reducedMotion: "reduce" });
          // O tsx (esbuild) injeta `__name(...)` nas funções passadas ao `evaluate`.
          await ctx.addInitScript("window.__name = (f) => f");
          if (auth) await ctx.addCookies([cookie]);
          const page = await ctx.newPage();
          for (const t of telas.filter((x) => x.auth === auth)) {
            try {
              await page.goto(`${BASE}${t.url}`, { waitUntil: "load", timeout: 60000 });
              if (t.esperar) await page.waitForSelector(t.esperar, { timeout: 20000 }).catch(() => {});
              await page.waitForTimeout(1500);
              // Sem cursor/partículas: geometria estável entre rodadas.
              await page.mouse.move(0, 0).catch(() => {});
              if (t.acao) await t.acao(page).catch((e) => console.error(`ação ${t.nome}: ${e.message}`));
              const m = await medir(page);
              (relatorio[t.nome] ??= {})[tam.nome] = m;
              // Geometria de cada elemento visível: comparar duas rodadas
              // (antes/depois) prova que um tamanho não mudou — sem depender
              // de pixel, que as partículas e o fundo animado sujam.
              const geom = await page.evaluate(() => {
                const out: string[] = [];
                const caminho = (el: Element): string => {
                  const partes: string[] = [];
                  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
                    const i = e.parentElement ? Array.prototype.indexOf.call(e.parentElement.children, e) : 0;
                    partes.unshift(`${e.tagName.toLowerCase()}${i}`);
                  }
                  return partes.join(">");
                };
                for (const el of Array.from(document.body.querySelectorAll("*"))) {
                  if (el.closest("canvas, [data-nextjs-toast], nextjs-portal")) continue;
                  const r = el.getBoundingClientRect();
                  if (!r.width && !r.height) continue;
                  const cs = getComputedStyle(el);
                  out.push(`${caminho(el)} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} ${cs.fontSize} ${cs.display} ${cs.visibility}`);
                }
                return out.join("\n");
              });
              writeFileSync(join(SAIDA, `${t.nome}__${tam.nome}.geom.txt`), geom);
              await page.screenshot({ path: join(SAIDA, `${t.nome}__${tam.nome}.png`), fullPage: !/^mesas-|^compendio|^perfil-modal/.test(t.nome) });
              console.log(`ok ${t.nome} @ ${tam.nome}${m.rolagemHorizontal ? ` ROLAGEM-H ${m.rolagemHorizontal}` : ""}`);
            } catch (e) {
              console.error(`FALHA ${t.nome} @ ${tam.nome}: ${(e as Error).message}`);
            }
          }
          await ctx.close();
        }
      }
    } finally {
      await b.close();
    }
    writeFileSync(join(SAIDA, `relatorio${process.env.TAM ? "-" + process.env.TAM : ""}.json`), JSON.stringify(relatorio, null, 2));
    console.log(`\nrelatório: ${join(SAIDA, "relatorio.json")} (campanha ${campanhaId})`);
  } finally {
    await db.query("delete from campaigns where owner_id = $1 and name like 'zz_e2e_mesa_resp_%'", [userId]).catch(() => {});
    await db.end();
    await admin.auth.admin.deleteUser(userId).catch(() => {});
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
