/**
 * O token pelo narrador: a lista da cena, criar um, o cartão, as condições, o editar, copiar e colar.
 *
 * Uso: PORTA=3000 FOTOS=<pasta> npx tsx tests/e2e/check-vtt-token-novo.ts
 */
import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page } from "playwright";
import { BASE_URL as BASE } from "../../scripts/dev/authSession";
import { comecarCombate } from "../../src/features/vtt/combate/modelo";
import { trilhaParaJson } from "../../src/features/vtt/combate/serializacao";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { abrirFerramentasNarrador } from "../fixtures/ferramentasNarrador";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
const env = (n: string): string => { const v = process.env[n]; if (!v) throw new Error(`${n} ausente no .env.local`); return v; };
const novo = (chave: string) => createClient(env("SUPABASE_URL"), env(chave), { auth: { persistSession: false, autoRefreshToken: false } });
const admin = novo("SUPABASE_SERVICE_ROLE_KEY"), SENHA = "Fixture#12345", FOTOS = process.env.FOTOS;
let falhou = 0, passou = 0;
const registrar = (c: string, ok: boolean, d: unknown = "") => { if (ok) { passou++; console.log(`ok - ${c}`); } else { falhou++; console.error(`FALHA - ${c}: ${JSON.stringify(d)}`); } };
const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
const esperarAte = async (f: () => Promise<boolean>, teto = 25000) => { const t = Date.now(); while (Date.now() - t < teto) { if (await f()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };
const campaignId = randomUUID(); let usuario: string | null = null;

async function principal() {
  const email = `zz_e2e_token-${Date.now()}@ruptura.dev`, { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: "narrador" } });
  if (error || !data.user) throw new Error(error?.message);
  usuario = data.user.id;
  const s = (await novo("SUPABASE_ANON_KEY").auth.signInWithPassword({ email, password: SENHA })).data.session!;
  await certo(admin.from("campaigns").insert({ id: campaignId, name: "zz_e2e_token_mesa", owner_id: usuario }));
  const cena = (await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18 }).select("id").single()))!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: cena }, { onConflict: "campaign_id" }));
  const ficha = async (nome: string) => { const id = randomUUID(); await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: usuario, name: nome, payload: personagemV12(nome, { recursos_atuais: { pv: 9, pe: 7 } }) })); return id; };
  const [iris] = await Promise.all([ficha("Íris"), ficha("Nora")]);
  const linha = (nome: string, sigla: string, q: number, r: number, mais: object) => ({ scene_id: cena, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: null, nome, sigla, lado: "pn", q, r, pv_atual: 8, pv_max: 12, condicoes: [], ...mais });
  await certo(admin.from("vtt_tokens").insert([linha("Guarda 1", "G1", 9, 5, {}), linha("Guarda 2", "G2", 9, 8, {}), linha("Íris", "ÍR", 3, 8, { character_id: iris, lado: "pj", pv_atual: null, pv_max: null })]));
  const ler = async () => (await certo(admin.from("vtt_tokens").select("*").eq("scene_id", cena))) as Record<string, unknown>[];
  const um = async (nome: string) => (await ler()).find((t) => t.nome === nome);
  const nivelNaFicha = async (slug: string) => { const { payload } = (await certo(admin.from("characters").select("payload").eq("id", iris).single())) as { payload: { condicoes_ativas?: { conditionId?: string; nivel?: number; ativa?: boolean }[] } }; return (payload.condicoes_ativas ?? []).find((x) => x.conditionId === slug && x.ativa !== false)?.nivel ?? null; };

  const browser = await chromium.launch(), erros: string[] = [];
  try {
    const x = await browser.newContext({ viewport: { width: 1360, height: 850 } });
    await x.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
    const p: Page = await x.newPage(); p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => erros.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/favicon|DevTools/.test(m.text())) erros.push(m.text().slice(0, 300)); });
    await p.goto(`${BASE}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
    await p.waitForSelector(".rv-token", { timeout: 60000 }); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
    await recolherPainelDaSessao(p); await p.waitForTimeout(1200); await abrirFerramentasNarrador(p); await p.waitForTimeout(400);
    const foto = async (n: string) => { if (FOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: `${FOTOS}/${n}.png` }); } };
    const id = async (nome: string) => (await um(nome))!.id as string;
    const centro = async (nome: string) => { const b = (await p.locator(`.rv-token[data-token-id="${await id(nome)}"]`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const [g1, g2] = [await centro("Guarda 1"), await centro("Guarda 2")], passo = (g2.y - g1.y) / 3 / 1.5 * Math.sqrt(3);
    const em = (dx: number, dy = 0) => ({ x: g1.x + dx * passo, y: g1.y + dy });
    const clicar = async (q: { x: number; y: number }) => { await p.mouse.move(q.x - 4, q.y - 2); await p.mouse.move(q.x, q.y, { steps: 3 }); await p.waitForTimeout(80); await p.mouse.click(q.x, q.y); };
    const botao = p.locator('[data-janela-id="token"]'), lista = p.locator('[data-testid="lista-de-tokens"]'), cartao = p.locator('[data-testid="combate-cartao"]');
    const abrir = async (nome: string) => { const c = await centro(nome); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao.waitFor(); };

    const tile = (n: string | RegExp) => cartao.getByRole("button", { name: n, exact: typeof n === "string" });
    const nomes = async () => (await ler()).map((t) => t.nome as string).sort(), quantos = async () => (await ler()).length;

    await botao.click(); await lista.waitFor(); await foto("1-lista");
    const textoDaLista = await lista.innerText(); registrar("C1 (a lista traz Novo e quem está nesta cena, um por um)", ["Novo", "Guarda 1", "Guarda 2", "Íris"].every((n) => textoDaLista.includes(n)) && !/Nora|pr[óo]ximo/i.test(textoDaLista), textoDaLista);
    await lista.getByRole("button", { name: /Guarda 2/ }).click(); await cartao.waitFor(); await foto("2-da-lista-para-editar");
    registrar("C2 (clicar num deles abre em Editar e não cria nada)", (await cartao.getByLabel("Nome", { exact: true }).inputValue()) === "Guarda 2" && (await lista.count()) === 0 && (await quantos()) === 3, await nomes());
    await p.keyboard.press("Escape"); await cartao.waitFor({ state: "detached" });

    await botao.click(); await lista.getByRole("button", { name: /Novo/ }).click(); await clicar(em(3, 4.5 * passo * .866));
    const campo = p.getByLabel("Nome do token"); await campo.waitFor(); registrar("N1 (nada é gravado antes do nome)", (await quantos()) === 3, await nomes());
    await campo.pressSequentially("Vigia", { delay: 20 }); await foto("3-nome"); await p.keyboard.press("Enter");
    registrar("N2 (entra um e a ferramenta se fecha)", await esperarAte(async () => !!(await um("Vigia")) && (await botao.getAttribute("aria-pressed")) === "false" && (await p.locator(".tk-dica").count()) === 0), await nomes());
    await clicar(em(5, 4.5 * passo * .866)); await p.waitForTimeout(1200); registrar("N3 (o clique seguinte não cria outro)", (await quantos()) === 4, await nomes());
    await botao.click(); await lista.getByRole("button", { name: /Novo/ }).click(); await clicar(em(5, 4.5 * passo * .866)); await campo.waitFor(); await campo.fill("vigia"); await p.keyboard.press("Enter");
    registrar("N4 (nome repetido ganha número)", await esperarAte(async () => !!(await um("vigia 2"))), await nomes()); await p.waitForTimeout(600);

    await abrir("Guarda 2"); await foto("4-cartao");
    await tile("Névoa").click(); await tile("Travado no lugar").click(); await tile("Visível aos jogadores").click(); await tile("PV à vista").click(); await tile("Vê no escuro").click(); await tile("Enxerga na fumaça e na névoa").click(); await tile("Lanterna").click();
    registrar("K1 (os ladrilhos gravam)", await esperarAte(async () => { const t = await um("Guarda 2"); return t?.bloqueado === true && t?.visivel === false && t?.pv_publico === true && JSON.stringify(t?.visibilidade) === '["nevoa"]'; }), await um("Guarda 2"));
    registrar("K2 (e ficam acesos)", await esperarAte(async () => (await cartao.locator('.tile[aria-pressed="true"]').count()) === 6), await cartao.locator('.tile[aria-pressed="true"]').allInnerTexts()); await foto("5-cartao-ligado");
    await tile("Visível aos jogadores").click(); await tile(/^Condições/).click(); await tile("Caído").click(); await tile("Sangrando").click();
    registrar("K3 (condições sem ficha)", await esperarAte(async () => { const c = (await um("Guarda 2"))?.condicoes as string[]; return c.includes("caido") && c.includes("sangrando"); }), (await um("Guarda 2"))?.condicoes); await foto("6-condicoes-sem-ficha");
    await p.getByRole("button", { name: "Voltar" }).click(); await tile(/^Editar/).click();
    await cartao.getByLabel("Nome", { exact: true }).fill("Capitã"); await cartao.getByLabel("PV máximo").fill("30"); await tile("Neutro").click(); await tile("Grande").click();
    registrar("K4 (nome, lado, tamanho e máximo, um atrás do outro, sem perder nenhum)", await esperarAte(async () => { const t = await um("Capitã"); return t?.lado === "neutro" && t?.tamanho === "grande" && t?.pv_max === 30; }), await ler().then((l) => l.map((t) => [t.nome, t.lado, t.tamanho, t.pv_max]))); await p.waitForTimeout(500); await foto("7-editar");
    await p.getByRole("button", { name: "Voltar" }).click(); await tile(/^Condições/).click(); await tile("Cego").click(); await p.getByRole("button", { name: "Voltar" }).click(); await tile(/^Editar/).click(); await tile("PN").click();
    registrar("K4b (editar logo depois de uma condição grava as duas)", await esperarAte(async () => { const t = await um("Capitã"); return t?.lado === "pn" && ["caido", "cego", "sangrando"].every((c) => (t?.condicoes as string[]).includes(c)); }), await um("Capitã"));
    await p.keyboard.press("Escape"); registrar("K5 (Esc fecha)", await esperarAte(async () => (await cartao.count()) === 0));
    await abrir("Vigia"); await tile("Duplicar").click(); registrar("K6 (a cópia ganha o próximo número)", await esperarAte(async () => !!(await um("Vigia 3"))), await nomes()); await p.waitForTimeout(600);

    // Copiar e colar: a Capitã tem um pouco de tudo.
    const atmosfera = async () => (((await certo(admin.from("vtt_scenes").select("camadas").eq("id", cena).single())) as { camadas: { atmosfera?: { veFumaca?: string[]; luz?: { runica?: string[]; veNoEscuro?: string[] } } } }).camadas.atmosfera);
    const config = (t?: Record<string, unknown>) => t && Object.fromEntries(["lado", "tamanho", "orientacao", "direcao", "visivel", "bloqueado", "pv_atual", "pv_max", "pv_publico", "condicoes", "visibilidade", "retrato_url", "vertente"].map((k) => [k, t[k]]));
    const teclar = (k: string) => p.keyboard.press(`ControlOrMeta+${k}`), escolher = async (nome: string, mais = false) => { const c = await centro(nome); if (mais) await p.keyboard.down("Shift"); await p.mouse.click(c.x, c.y); if (mais) await p.keyboard.up("Shift"); await p.waitForTimeout(150); };
    await escolher("Capitã"); await teclar("c"); registrar("V1 (avisa o que copiou)", await esperarAte(async () => /Copiado: Capitã/.test(await p.locator('[data-testid="aviso-palco"]').innerText().catch(() => "")), 4000)); await foto("7b-copiado");
    const ali = em(9, 1.5 * passo * .866 * 2); await p.mouse.move(ali.x, ali.y, { steps: 3 }); await teclar("v");
    registrar("V2 (cola embaixo do mouse)", await esperarAte(async () => !!(await um("Capitã 2"))) && await esperarAte(async () => { const c = await centro("Capitã 2").catch(() => null); return !!c && Math.hypot(c.x - ali.x, c.y - ali.y) < passo * 1.6; }, 6000), [await nomes(), ali, await centro("Capitã 2").catch(() => null)]); await foto("7c-colado");
    const [original, copia] = [await um("Capitã"), await um("Capitã 2")]; registrar("V3 (com todas as configurações)", JSON.stringify(config(original)) === JSON.stringify(config(copia)) && copia?.bloqueado === true && copia?.pv_max === 30, [config(original), config(copia)]);
    registrar("V4 (e com a luz e os sentidos)", await esperarAte(async () => { const a = await atmosfera(), c = copia?.id as string; return !!a?.veFumaca?.includes(c) && !!a.luz?.runica?.includes(c) && !!a.luz.veNoEscuro?.includes(c); }), await atmosfera());
    await teclar("z"); registrar("V5 (desfazer tira a cópia)", await esperarAte(async () => !(await um("Capitã 2"))), await nomes()); await p.waitForTimeout(500);
    await teclar("Shift+z"); registrar("V6 (refazer devolve igual)", await esperarAte(async () => !!(await um("Capitã 2"))) && await esperarAte(async () => JSON.stringify(config(await um("Capitã 2"))) === JSON.stringify(config(original))), [await nomes(), config(await um("Capitã 2"))]); await p.waitForTimeout(500);
    await teclar("z"); await esperarAte(async () => !(await um("Capitã 2"))); await p.waitForTimeout(500);

    await escolher("Vigia"); await escolher("Vigia 3", true); await teclar("c"); const la = em(-4, -1.5 * passo * .866 * 2); await p.mouse.move(la.x, la.y, { steps: 3 }); await teclar("v");
    registrar("V7 (dois juntos guardam o arranjo)", await esperarAte(async () => !!(await um("Vigia 4")) && !!(await um("Vigia 5"))) && await (async () => { const [a, b, c, d] = await Promise.all(["Vigia", "Vigia 3", "Vigia 4", "Vigia 5"].map(um)); const q = (x: typeof a, y: typeof a) => [(y!.q as number) - (x!.q as number), (y!.r as number) - (x!.r as number)].join(); return q(a, b) === q(c, d); })(), (await ler()).map((t) => [t.nome, t.q, t.r])); await foto("7d-dois");
    const antes = await quantos(); await abrir("Vigia"); await tile(/^Editar/).click(); await cartao.getByLabel("Nome", { exact: true }).click(); await teclar("v"); await p.waitForTimeout(1000);
    registrar("V8 (num campo de texto, cola o texto)", (await quantos()) === antes && /Vigia, Vigia 3/.test(await cartao.getByLabel("Nome", { exact: true }).inputValue()), [antes, await quantos()]);
    await cartao.getByLabel("Nome", { exact: true }).fill("Vigia"); await p.keyboard.press("Escape"); await cartao.waitFor({ state: "detached" });
    await escolher("Íris"); await teclar("c"); const ca = em(-6, 1.5 * passo * .866 * 4); await p.mouse.move(ca.x, ca.y, { steps: 3 }); await teclar("v");
    registrar("V9 (de quem tem ficha, na mesma cena, vai a aparência)", await esperarAte(async () => { const t = await um("Íris 2"); return !!t && t.character_id === null && t.lado === "pj"; }), [await nomes(), await um("Íris 2")]);
    await p.mouse.click(em(1, 7 * passo * .866).x, em(1, 7 * passo * .866).y, { button: "right" }); const colarNoMenu = p.getByRole("menuitem", { name: "Colar" }); await colarNoMenu.waitFor(); await foto("7e-menu-colar"); await colarNoMenu.click();
    registrar("V10 (Colar no menu do mapa)", await esperarAte(async () => !!(await um("Íris 3"))), await nomes()); await p.waitForTimeout(600);


    await abrir("Íris"); await tile(/^Condições/).click(); await cartao.getByRole("button", { name: "Sangrando 2" }).click();
    registrar("P1 (com ficha, o nível vai para a ficha)", await esperarAte(async () => (await nivelNaFicha("sangrando")) === 2), await nivelNaFicha("sangrando")); await p.waitForTimeout(900); await foto("8-pj-condicoes");
    { const c = await centro("Íris"); await p.keyboard.press("Escape"); await cartao.waitFor({ state: "detached" }); registrar("P1b (o botão direito não abre os recursos)", (await p.locator('[data-testid="combate-recursos"]').count()) === 0); await p.mouse.click(c.x, c.y); await p.locator('[data-testid="combate-recursos"]').waitFor(); await abrir("Íris"); await tile(/^Condições/).click(); }
    registrar("P2 (e aparece no cartão de recursos)", await esperarAte(async () => (await p.locator('[data-testid="combate-recursos"] .ch', { hasText: "Sangrando" }).getByRole("img", { name: "Nível 2 de 3" }).count()) === 1));
    await p.locator('[data-testid="combate-recursos"]').getByRole("button", { name: /^PV:/ }).click(); await p.keyboard.type("-4"); await p.keyboard.press("Enter");
    registrar("P3 (conta no PV, e o cartão continua aberto)", await esperarAte(async () => { const { payload } = (await certo(admin.from("characters").select("payload").eq("id", iris).single())) as { payload: { recursos_atuais: { pv: number } } }; return payload.recursos_atuais.pv === 5; }) && (await cartao.count()) === 1);
    await p.getByRole("button", { name: "Voltar" }).click(); await p.waitForTimeout(300); await foto("9-pj");
    await tile("Tirar do mapa").click(); await p.getByRole("alertdialog").waitFor(); registrar("P4 (tirar do mapa pergunta antes)", true);
    await p.keyboard.press("Escape");

    // Em combate, o cartão das ações vem primeiro; outro clique direito no mesmo lugar abre o do token.
    const inicio = comecarCombate((await ler()).map((t) => ({ id: t.id as string, nome: t.nome as string, lado: t.lado as "pj" | "pn" })), null);
    await certo(admin.from("vtt_turn_tracks").upsert({ scene_id: cena, campaign_id: campaignId, estado: trilhaParaJson(inicio) }, { onConflict: "scene_id" }));
    await p.goto(`${BASE}/mesas/${campaignId}`, { waitUntil: "load" }); await p.waitForSelector(".rv-token"); await p.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
    await recolherPainelDaSessao(p); await p.waitForTimeout(1500);
    const v = await centro("Vigia"); await p.mouse.click(v.x, v.y, { button: "right" }); await cartao.waitFor(); await p.waitForTimeout(200); await p.mouse.click(v.x, v.y, { button: "right" });
    registrar("G1 (dois cliques direitos abrem o cartão do token)", await esperarAte(async () => (await tile("Travado no lugar").count()) === 1)); await foto("10-em-combate");
    await tile(/^Condições/).click(); await tile("Caído").click();
    const noCombate = async () => ((await certo(admin.from("vtt_turn_tracks").select("estado").eq("scene_id", cena).single())) as { estado: { participantes: { nome: string; estado?: { cond?: Record<string, number> } }[] } }).estado.participantes.find((x) => x.nome === "Vigia")?.estado?.cond;
    registrar("G2 (a condição entra no combate e no token)", await esperarAte(async () => !!(await noCombate())?.caido && ((await um("Vigia"))?.condicoes as string[]).includes("caido")), await noCombate()); await foto("11-em-combate-condicoes");
    registrar("Z1 (sem erros no console)", erros.length === 0, erros.slice(0, 4));
  } finally { await browser.close(); }
}
principal().catch((e) => { falhou++; console.error(e); }).finally(async () => {
  await admin.from("vtt_tokens").delete().eq("campaign_id", campaignId); await admin.from("characters").delete().eq("campaign_id", campaignId);
  await admin.from("vtt_campaign_stage").delete().eq("campaign_id", campaignId); await admin.from("vtt_scenes").delete().eq("campaign_id", campaignId); await admin.from("campaigns").delete().eq("id", campaignId);
  if (usuario) await admin.auth.admin.deleteUser(usuario);
  console.log(`\n${passou} ok, ${falhou} falhas`); process.exit(falhou ? 1 : 0);
});
