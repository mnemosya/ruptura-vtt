/**
 * Colar numa outra cena, sem grade, e pôr no mapa quem tem ficha arrastando do painel.
 *
 * Uso: PORTA=3000 FOTOS=<pasta> npx tsx tests/e2e/check-vtt-token-entre-cenas.ts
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
const campaignId = randomUUID(); let usuario: string | null = null;

async function principal() {
  const email = `zz_e2e_tokenc-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: "narrador" } });
  if (error || !data.user) throw new Error(error?.message);
  usuario = data.user.id;
  const s = (await novo("SUPABASE_ANON_KEY").auth.signInWithPassword({ email, password: SENHA })).data.session!;
  await certo(admin.from("campaigns").insert({ id: campaignId, name: "zz_e2e_tokenc_mesa", owner_id: usuario }));
  const cena = async (nome: string, ordem: number, camadas?: object) => (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome, ordem, largura: 24, altura: 18, ...(camadas ? { camadas } : {}) }).select("id").single()))!.id as string;
  const doca = await cena("Doca 9", 0), patio = await cena("Pátio", 1, { grade: { visivel: false, bloqueada: false } });
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: doca }, { onConflict: "campaign_id" }));
  const ficha = async (nome: string) => { const id = randomUUID(); await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: usuario, name: nome, payload: personagemV12(nome, { recursos_atuais: { pv: 9, pe: 7 } }) })); return id; };
  const iris = await ficha("Íris"); await ficha("Nora");
  const linha = (nome: string, q: number, r: number, mais: object) => ({ scene_id: doca, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: null, nome, sigla: nome.slice(0, 2).toUpperCase(), lado: "pn", q, r, pv_atual: 8, pv_max: 12, condicoes: ["caido"], ...mais });
  await certo(admin.from("vtt_tokens").insert([linha("Guarda 3", 8, 6, { tamanho: "grande" }), linha("Íris", 4, 7, { character_id: iris, lado: "pj", pv_atual: null, pv_max: null, condicoes: [] })]));
  const ler = async (c: string) => (await certo(admin.from("vtt_tokens").select("*").eq("scene_id", c))) as Record<string, unknown>[];

  const browser = await chromium.launch(), erros: string[] = [];
  try {
    const x = await browser.newContext({ viewport: { width: 1360, height: 850 } });
    await x.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
    const p = await x.newPage(); p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|DevTools/.test(m.text())) erros.push(m.text().slice(0, 300)); });
    await p.goto(`${BASE}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
    await p.waitForSelector(".rv-token", { timeout: 60000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
    const foto = async (n: string) => { if (FOTOS) { await p.waitForTimeout(300); await p.screenshot({ path: `${FOTOS}/${n}.png` }); } };

    // Nora tem ficha e não está no mapa: vem arrastada do painel.
    const expandir = p.locator('[data-testid="painel-expandir"]'), aba = p.locator('[data-testid="painel-aba-personagens"]');
    await aba.or(expandir).first().waitFor(); if (await expandir.count()) await expandir.click();
    await aba.click();
    const deNora = p.locator('[data-testid="painel-personagens-linha"]').filter({ hasText: "Nora" }).first(); await deNora.waitFor();
    await p.evaluate(([o, d]) => {
      const dt = new DataTransfer(), r = d!.getBoundingClientRect(), em = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + r.width * 0.45, clientY: r.top + r.height * 0.7 };
      o!.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: dt })); d!.dispatchEvent(new DragEvent("dragover", em)); d!.dispatchEvent(new DragEvent("drop", em)); o!.dispatchEvent(new DragEvent("dragend", { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, [await deNora.elementHandle(), await p.locator("svg.rv-mapa").first().elementHandle()] as const);
    registrar("D1 (quem tem ficha entra arrastado do painel)", await esperarAte(async () => (await ler(doca)).some((t) => t.nome === "Nora" && !!t.character_id)), (await ler(doca)).map((t) => t.nome));
    await recolherPainelDaSessao(p); await p.waitForTimeout(1200);

    const centro = async (c: string, nome: string) => { const id = (await ler(c)).find((t) => t.nome === nome)?.id, b = !id ? null : (await p.locator(`.rv-token[data-token-id="${id}"] [data-token-disco]`).first().boundingBox()); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; };
    const [g, i] = [(await centro(doca, "Guarda 3"))!, (await centro(doca, "Íris"))!];
    await p.mouse.click(g.x, g.y); await p.keyboard.down("Shift"); await p.mouse.click(i.x, i.y); await p.keyboard.up("Shift"); await p.waitForTimeout(200); await p.keyboard.press("ControlOrMeta+c");
    registrar("E1 (copia os dois)", await esperarAte(async () => /2 tokens copiados/.test(await p.locator('[data-testid="aviso-palco"]').innerText().catch(() => "")), 5000));

    await p.locator('[data-testid="cena-chip"]').click(); await p.locator('[data-testid="cenas-lista"]').waitFor();
    await p.locator('[data-testid="cena-cartao"]').filter({ hasText: "Pátio" }).locator('[data-testid="cena-abrir"]').click();
    await p.waitForFunction(() => document.querySelectorAll(".rv-camada-tokens .rv-token").length === 0, undefined, { timeout: 20000 }); await p.waitForTimeout(1200);
    const gaveta = p.locator('[data-testid="janela-cenas"]'); await p.mouse.move(690, 400, { steps: 3 }); await p.keyboard.press("ControlOrMeta+v"); await p.waitForTimeout(1500);
    registrar("E1b (com a gaveta de Cenas na frente, não cola escondido)", (await gaveta.count()) === 1 && (await ler(patio)).length === 0, (await ler(patio)).length);
    await gaveta.getByRole("button", { name: /^Fechar/ }).first().click(); await gaveta.waitFor({ state: "detached" }); await p.waitForTimeout(400);
    const ali = { x: 700, y: 380 }; await p.mouse.move(ali.x - 20, ali.y, { steps: 3 }); await p.mouse.move(ali.x, ali.y, { steps: 3 }); await p.keyboard.press("ControlOrMeta+v");
    registrar("E2 (cola na outra cena: nome igual, e a ficha vai junto)", await esperarAte(async () => { const l = await ler(patio); return l.length === 2 && l.some((t) => t.nome === "Guarda 3" && t.tamanho === "grande" && (t.condicoes as string[]).includes("caido")) && l.some((t) => t.nome === "Íris" && t.character_id === iris); }), (await ler(patio)).map((t) => [t.nome, t.character_id, t.tamanho])); await foto("e1-outra-cena");
    await p.waitForTimeout(600); const [g2, i2] = [await centro(patio, "Guarda 3"), await centro(patio, "Íris")];
    registrar("E3 (no ponto do mouse, com o mesmo arranjo)", !!g2 && !!i2 && Math.min(Math.hypot(g2.x - ali.x, g2.y - ali.y), Math.hypot(i2.x - ali.x, i2.y - ali.y)) < 60 && Math.hypot(g2.x - i2.x - (g.x - i.x), g2.y - i2.y - (g.y - i.y)) < 30, [ali, g, i, g2, i2]);
    await p.keyboard.press("ControlOrMeta+v"); await p.keyboard.press("ControlOrMeta+v");
    registrar("E4 (colar de novo no mesmo lugar põe ao lado, sem repetir nome nem ficha)", await esperarAte(async () => { const l = await ler(patio); return l.length === 6 && new Set(l.map((t) => t.nome)).size === 6 && l.filter((t) => t.character_id === iris).length === 1; }), (await ler(patio)).map((t) => [t.nome, t.character_id]));
    await p.waitForTimeout(800); await foto("e2-tres-vezes");
    const discos = await p.locator(".rv-camada-tokens .rv-token [data-token-disco]").evaluateAll((l) => l.map((d) => { const b = d.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, r: b.width / 2 }; }));
    registrar("E5 (nenhum por cima de outro)", discos.length === 6 && discos.every((a, m) => discos.every((b, n) => m >= n || Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 0.9)), discos);
    registrar("E6 (a cena de onde saiu não mudou)", (await ler(doca)).length === 3);
    registrar("Z1 (sem erros no console)", erros.length === 0, erros.slice(0, 4));
  } finally { await browser.close(); }
}
principal().catch((e) => { falhou++; console.error(e); }).finally(async () => {
  await admin.from("vtt_tokens").delete().eq("campaign_id", campaignId); await admin.from("characters").delete().eq("campaign_id", campaignId);
  await admin.from("vtt_campaign_stage").delete().eq("campaign_id", campaignId); await admin.from("vtt_scenes").delete().eq("campaign_id", campaignId); await admin.from("campaigns").delete().eq("id", campaignId);
  if (usuario) await admin.auth.admin.deleteUser(usuario);
  console.log(`\n${passou} ok, ${falhou} falhas`); process.exit(falhou ? 1 : 0);
});
