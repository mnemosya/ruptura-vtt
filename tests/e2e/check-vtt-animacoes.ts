/**
 * As ANIMAÇÕES de ataque na mesa, com narrador e jogador ao mesmo tempo.
 *
 * Uso: SO=<parte> npx tsx tests/e2e/check-vtt-animacoes.ts   (FOTOS=<pasta> guarda telas)
 *      SO=troca    um ataque de verdade: segue a correção do narrador, a faixa fecha no dano, a barra desce no impacto, o número entra e o Desfazer volta tudo
 *      SO=cenas e SO=defesas  cada desfecho, com o registro escrito direto no banco: as duas telas param no mesmo instante
 *      SO=armas e SO=golpes  a cena de cada arma nas duas telas; dois alvos, a machadinha cravada e um Aparar de verdade, com as duas armas no registro
 *      SO=criticos o sucesso crítico: as oito propriedades, provocadas de verdade, tocadas nas duas telas e desfeitas
 *      SO=fila     ataques seguidos, cancelado no meio, só do narrador, e recarregar sem ver o que é velho
 *      SO=visao    parede e escuro: quem joga só vê o traço por onde enxerga
 *      SO=magias   as dezoito magias, a Rajada Elemental e as Esferas nas duas telas: começo, o que fica, o fim, desfazer, Discrição e recarregar (CASO=barreira,troca só estas; CASO=resto o que vem depois delas)
 *      SO=reacoes  Hesitação e Pacote usados na faixa de um ataque, desfeitos e cancelados
 *      SO=consequencias  a chave do Ruído, o Isolar, o Pacote sem PA para pagar e a ação do Último Ciclo
 *      SO=escolhas o foco do Túnel no cartão e o marcador do Enlace no mapa
 *      SO=cognitiva3 e SO=sinaptica3  as magias de nível 3 ou mais conjuradas de verdade, com o efeito, o que elas pedem a quem as carrega e o Desfazer
 *                  (CASO=grito, veu, gaiola, manada, comando, nublar, marionete, assombrar; e maquina, blackout, isolar, redline, laplace, usurpacao, substituir, desfecho)
 *      SO=fluidez  clima, luz e visão ligados: quanto leva cada quadro
 *                  (CASO=cena, campo, esferas, juntas, ruido ou tunel)
 * Sem SO, uma parte depois da outra. Cada parte tem a própria campanha: podem correr duas por vez. Com mais, a máquina atrasa e o teste
 * acusa o que não é; a fluidez corre sozinha.
 */

import { randomUUID } from "node:crypto";
import { config as loadDotenv } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { chromium, type Browser, type Page } from "playwright";
import { BASE_URL } from "../../scripts/dev/authSession";
import { recolherPainelDaSessao } from "../../scripts/dev/painelDaSessao";
import { deMetros, emMetros } from "../../src/features/vtt/combate/area";
import { efeitoNovo, type Efeito } from "../../src/features/vtt/combate/efeitos";
import { coneDaMagia } from "../../src/features/vtt/combate/mira";
import { personagemV12 } from "../fixtures/personagemV12";

loadDotenv({ path: ".env.local" });
const env = (nome: string): string => { const v = process.env[nome]; if (!v) throw new Error(`${nome} ausente no .env.local`); return v; };
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const SENHA = "Fixture#12345", PREFIXO = "zz_e2e_animacoes", FOTOS = process.env.FOTOS;

let passou = 0, falhou = 0;
function registrar(criterio: string, ok: boolean, detalhe = "") {
  if (ok) { passou++; console.log(`ok - ${criterio}${detalhe && `: ${detalhe}`}`); } else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}
const criados = { usuarios: [] as string[], campanhas: [] as string[] };
async function limpar() {
  for (const id of criados.campanhas) {
    await admin.from("characters").delete().eq("campaign_id", id);
    const { error } = await admin.from("campaigns").delete().eq("id", id);
    if (error) console.log(`AVISO: campanha ${id} não foi apagada: ${error.message}`);
  }
  for (const id of criados.usuarios) await admin.auth.admin.deleteUser(id).catch(() => {});
}
async function esperarAte(cond: () => Promise<boolean>, teto = 10000): Promise<number | null> {
  const t0 = Date.now();
  while (Date.now() - t0 < teto) { if (await cond()) return Date.now() - t0; await new Promise((r) => setTimeout(r, 100)); }
  return null;
}

// ── O que corre dentro da página ────────────────────────────────────

interface Vista { em: number; ate: number | null; rotulos: string[]; /** Onde pegou, entre parênteses na etiqueta. */ regioes: string[]; /** O dano ao lado da palavra. */ numeros: string[]; mexeu: string[] }
interface Maquina { ritmo: (k: number) => void; parar: (s: number) => Promise<number | null>; vistas: Vista[]; quadros: number[]; /** Quanto o pintor dos ataques levou em cada quadro. */ pintor: number[]; /** A fase da faixa e as barras de vida, a cada mudança. */ passos: { em: number; que: string; vale: string }[]; medindo: boolean }
/** Um relógio que se pode deixar lento ou parar, e um olho em tudo o que a animação mostrou. */
const NA_PAGINA = () => {
  const raf = window.requestAnimationFrame.bind(window), agora = performance.now.bind(performance);
  let real = 0, virtual = 0, lento = 1, antes = 0, aberta: Vista | null = null, espera: { s: number; ok: (parou: number | null) => void } | null = null;
  const v = (t: number) => virtual + (t - real) / lento;
  performance.now = () => v(agora());
  const doPintor = new WeakMap<FrameRequestCallback, boolean>();
  window.requestAnimationFrame = (f) => raf((t) => {
    if (!m.medindo) return f(v(t));
    if (!doPintor.has(f)) doPintor.set(f, /guardarTelas/.test(f.toString()));
    const t0 = agora();
    f(v(t));
    if (doPintor.get(f)) m.pintor.push(agora() - t0);
  });
  const m: Maquina = {
    vistas: [], quadros: [], pintor: [], passos: [], medindo: false,
    ritmo: (k) => { const t = agora(); virtual = v(t); real = t; lento = k; },
    parar: (s) => new Promise((ok) => { espera = { s, ok }; setTimeout(() => ok(null), 25000); }),
  };
  (window as unknown as { __m: Maquina }).__m = m;
  const ultimo = new Map<string, string>();
  const olhar = (t: number) => {
    raf(olhar);
    if (m.medindo && antes) m.quadros.push(t - antes);
    antes = t;
    const textos = [...document.querySelectorAll<HTMLElement>(".cbt-etq")].filter((e) => Number(e.style.opacity) > 0.5).map((e) => [...e.childNodes].filter((x) => x.nodeType === 3).map((x) => x.nodeValue).join(""));
    const rotulos = textos.map((x) => x.split(" (")[0]), regioes = textos.flatMap((x) => /\((.+)\)/.exec(x)?.[1] ?? []);
    const numeros = [...document.querySelectorAll<HTMLElement>(".cbt-etq b")].filter((e) => Number(e.parentElement!.style.opacity) > 0.5).map((e) => e.textContent ?? "");
    const mexeu = [...document.querySelectorAll(".rv-token-avatar[transform]")].map((e) => e.closest<HTMLElement>("[data-token-id]")?.dataset.tokenId ?? "?");
    const ver = (que: string, vale: string) => { if (ultimo.get(que) !== vale) { ultimo.set(que, vale); m.passos.push({ em: v(agora()), que, vale }); } };
    if (!m.medindo) {
      ver("fase", document.querySelector<HTMLElement>('[data-testid="combate-troca"]')?.dataset.fase ?? "");
      for (const b of document.querySelectorAll(".rv-token-pv")) ver(b.closest<HTMLElement>("[data-token-id]")!.dataset.tokenId!, b.lastElementChild!.getAttribute("width") ?? "");
    }
    const em = !!document.querySelector(".cbt-frente[data-em-cena]") || rotulos.length > 0;
    if (em && !aberta) { aberta = { em: v(agora()), ate: null, rotulos: [], regioes: [], numeros: [], mexeu: [] }; m.vistas.push(aberta); if (espera) m.ritmo(6); }
    if (!em && aberta) { aberta.ate = v(agora()); aberta = null; }
    if (aberta) { for (const r of regioes) if (!aberta.regioes.includes(r)) aberta.regioes.push(r); for (const r of rotulos) if (!aberta.rotulos.includes(r)) aberta.rotulos.push(r); for (const r of numeros) if (!aberta.numeros.includes(r)) aberta.numeros.push(r); for (const id of mexeu) if (!aberta.mexeu.includes(id)) aberta.mexeu.push(id); }
    if (aberta && espera && (v(agora()) - aberta.em) / 1000 >= espera.s) { espera.ok((v(agora()) - aberta.em) / 1000); m.ritmo(1e9); espera = null; }
  };
  raf(olhar);
};
const maquina = <T,>(p: Page, f: (m: Maquina) => T) => p.evaluate(`(${f})(window.__m)`) as Promise<Awaited<T>>;
const sobras = (p: Page) => p.evaluate(() => ({
  emCena: !!document.querySelector("[data-em-cena]"), etiquetas: document.querySelectorAll(".cbt-etq").length, corpos: document.querySelectorAll(".rv-token-avatar[transform], .rv-token-corpo[transform]").length,
  objetos: [...document.querySelectorAll<SVGGElement>(".rv-objeto")].filter((o) => o.style.translate).length, telas: [...document.querySelectorAll<HTMLCanvasElement>(".rv-ataques canvas")].filter((c) => c.width).length,
}));
const limpa = (s: Awaited<ReturnType<typeof sobras>>) => !s.emCena && !s.etiquetas && !s.corpos && !s.objetos && !s.telas;

// ── A mesa ──────────────────────────────────────────────────────────

const LUGARES = { Corvo: [6, 9], Bento: [6, 11], Sentinela: [11, 8], Vigia: [11, 10], Capanga: [5, 9] } as const;
type Nome = keyof typeof LUGARES;
/** No crítico, os dois alvos encostam em quem ataca: a Sentinela tem para onde ser empurrada; a Vigia, uma parede às costas. */
const LUGARES_DO_CRITICO: Record<Nome, readonly [number, number]> = { Corvo: [8, 9], Bento: [6, 14], Sentinela: [9, 9], Vigia: [7, 9], Capanga: [14, 4] };
/** Nas fichas, com o nome de antes do Arsenal 1.5; na mesa, com o de agora. */
const ARMAS_DO_CRITICO = [["armas_adaga", "Adaga"], ["armas_incinerador", "Incinerador"], ["armas_ofuscador", "Ofuscador"], ["armas_arco_curto", "Arco curto"], ["armas_martelo_pesado", "Martelo pesado"], ["armas_corrente_leve", "Corrente leve"]] as const;

const DE_NIVEL_3 = {
  cognitiva3: ["grito_psiquico", "assombrar", "gaiola_de_pesadelos", "manada", "veu", "nublar", "comando", "marionete"].map((x) => `cognitiva_${x}`),
  sinaptica3: ["blackout", "redline", "usurpacao", "laplace", "isolar", "ultimo_ciclo"].map((x) => `sinaptica_${x}`),
};
async function montarMesa(browser: Browser, parte: string) {
  const conta = async (papel: string) => {
    const email = `${PREFIXO}-${papel}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@ruptura.dev`;
    const { data, error } = await admin.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { display_name: papel } });
    if (error || !data.user) throw new Error(`Falha ao criar ${papel}: ${error?.message}`);
    criados.usuarios.push(data.user.id);
    return { id: data.user.id, email };
  };
  const [narrador, jogador] = await Promise.all([conta("narrador"), conta("jogador")]), campaignId = randomUUID();
  const certo = async <T,>(q: PromiseLike<{ data: T; error: { message: string } | null }>) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };
  await certo(admin.from("campaigns").insert({ id: campaignId, name: `${PREFIXO}_${parte}`, owner_id: narrador.id }));
  criados.campanhas.push(campaignId);
  await certo(admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: jogador.id, role: "player", status: "active" }));
  const escuro = parte === "visao" || parte === "fluidez";
  const atmosfera = {
    ...(parte === "fluidez" ? { clima: { chuva: true, nivelDaChuva: 3, pocas: true, quantasPocas: 3, tempestade: true, nivelArcano: 3, vento: 2, claroes: true, nevoeiro: false, densidade: 1, cobertas: [] } } : {}),
    ...(escuro ? { luz: { energia: true, emergencia: false, salas: [], fora: { nivel: 0, cor: "branca" }, focos: [{ id: "f1", formato: "redondo", pontos: [{ q: 11, r: 8 }], raio: 3, direcao: 0, abertura: 45, nivel: 2, cor: "ambar", falhando: false, eletrico: true, token: null }], runica: [], tatica: [], veNoEscuro: [] } } : {}),
  };
  const cena = await certo(admin.from("vtt_scenes").insert({ campaign_id: campaignId, nome: "Doca 9", largura: 24, altura: 18, visao_ligada: escuro, ...(escuro ? { camadas: { atmosfera } } : {}) }).select("id").single());
  const sceneId = cena!.id as string;
  await certo(admin.from("vtt_campaign_stage").upsert({ campaign_id: campaignId, presented_scene_id: sceneId }, { onConflict: "campaign_id" }));
  const item = (itemSlug: string, itemNome: string, categoria: string, extra: object = {}) => ({ id: randomUUID(), itemSlug, itemNome, categoria, quantidade: 1, estado: "empunhado", adquiridoEm: "2026-12-01T00:00:00Z", ...extra });
  const metralhadora = () => item("armas_metralhadora", "Metralhadora", "arma", { municaoAtual: 100, municaoMax: 100 });
  const ficha = async (nome: string, dono: string, extra: Record<string, unknown>) => {
    const id = randomUUID();
    await certo(admin.from("characters").insert({ id, campaign_id: campaignId, owner_id: dono, name: nome, payload: personagemV12(nome, extra) }));
    if (dono === jogador.id) await certo(admin.from("character_controllers").insert({ character_id: id, campaign_id: campaignId, user_id: dono }));
    return id;
  };
  const aprendidas = (...slugs: string[]) => slugs.map((spellSlug) => ({ id: randomUUID(), spellSlug, aprendidaEm: "2026-12-01T00:00:00Z" }));
  const nivel3 = parte in DE_NIVEL_3;
  const fichas: Partial<Record<Nome, string>> = {
    Corvo: await ficha("Corvo", jogador.id, { atributos: { corpo: 3, mente: 3 }, pericias: { pontaria: 3, reflexos: 1, ...(parte === "criticos" ? { luta: 3 } : {}) }, recursos_atuais: { pv: 60 }, inventario: parte === "criticos" ? ARMAS_DO_CRITICO.map(([s, nome]) => item(s, nome, "arma", { municaoAtual: 20, municaoMax: 20 })) : [parte === "golpes" ? item("armas_tonfa", "Tonfa", "arma") : metralhadora()], ...(parte === "escolhas" ? { niveis_vertente: { cognitiva: 5, sinaptica: 5 }, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: aprendidas("cognitiva_tunel_atencional", "sinaptica_enlace") } : {}), ...(nivel3 ? { atributos: { corpo: 3, mente: 4 }, pericias: { pontaria: 3, reflexos: 1, tecnomagia: 3 }, niveis_vertente: { cognitiva: 5, sinaptica: 5 }, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: aprendidas(...DE_NIVEL_3[parte as "cognitiva3"]) } : {}) }),
    ...(parte === "golpes" ? { Capanga: await ficha("Capanga", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: 13 }, inventario: [item("armas_espada_longa", "Espada longa", "arma")] }) } : {}),
    Sentinela: await ficha("Sentinela", narrador.id, { niveis_vertente: {}, recursos_atuais: { pv: parte === "criticos" || nivel3 ? 60 : 13 }, pericias: { pontaria: 3, reflexos: 1 }, inventario: [metralhadora(), ...(parte === "criticos" ? [item("armas_espada_longa", "Espada longa", "arma")] : [])], ...(parte === "reacoes" || parte === "consequencias" ? { atributos: { corpo: 1, mente: 4 }, pericias: { reflexos: 1, tecnomagia: 3 }, niveis_vertente: { cognitiva: 5, sinaptica: 5 }, recursos_atuais: { pv: 60, mana: 60 }, magias_aprendidas: aprendidas("cognitiva_hesitacao", "sinaptica_pacote") } : {}) }),
  };
  const lugares = parte === "criticos" ? LUGARES_DO_CRITICO : LUGARES;
  const nomes = Object.keys(LUGARES) as Nome[], ehPj = (n: Nome) => n === "Corvo" || n === "Bento";
  const tokens = await certo(admin.from("vtt_tokens").insert(nomes.map((n) => ({
    scene_id: sceneId, campaign_id: campaignId, vertente: "nenhuma", tamanho: "medio", orientacao: 0, visivel: true, character_id: fichas[n] ?? null, nome: n, sigla: n.slice(0, 2).toUpperCase(), lado: ehPj(n) ? "pj" : "pn", q: lugares[n][0], r: lugares[n][1], ...(parte === "criticos" && !fichas[n] ? { pv_atual: 40, pv_max: 40 } : {}),
  }))).select("id, nome")) as { id: string; nome: Nome }[];
  const id = (n: Nome) => tokens.find((t) => t.nome === n)!.id;
  const caixa = await certo(admin.from("vtt_objects").insert({ scene_id: sceneId, campaign_id: campaignId, nome: "Caixa", preset: "caixa", grau_cobertura: "maior", categoria: "media", pd: 10, pd_max: 10 }).select("id").single()) as { id: string };
  await certo(admin.from("vtt_object_cells").insert({ object_id: caixa.id, scene_id: sceneId, q: 10, r: 10 }));
  // Uma parede entre a Vigia e o resto.
  if (escuro) await certo(admin.from("vtt_walls").insert({ id: randomUUID(), scene_id: sceneId, campaign_id: campaignId, tipo: "parede", pontos: [{ q: 7.5, r: 9.5 }, { q: 13.5, r: 9 }], bloqueia_movimento: true }));

  // Um metro atrás da Vigia, de cima a baixo.
  if (parte === "criticos") await certo(admin.from("vtt_walls").insert({ id: randomUUID(), scene_id: sceneId, campaign_id: campaignId, tipo: "parede", pontos: [{ q: 6, r: 8 }, { q: 5, r: 10 }], bloqueia_movimento: true }));

  const errosDePagina: string[] = [];
  /** A cortina de entrada cobre a mesa até ela estar pronta. */
  const entrar = async (page: Page) => {
    await page.goto(`${BASE_URL}/mesas/${campaignId}`, { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector(".rv-ferramentas", { timeout: 40000 });
    await page.waitForSelector('[data-testid="cortina-da-mesa"]', { state: "detached", timeout: 40000 });
  };
  const abrir = async (quem: string, email: string): Promise<Page> => {
    const { data, error } = await createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email, password: SENHA });
    if (error || !data.session) throw new Error(`Falha ao logar ${email}: ${error?.message}`);
    const contexto = await browser.newContext({ viewport: { width: 1400, height: 850 } });
    await contexto.addCookies([{ name: "ruptura_auth", value: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: Math.floor(Date.now() / 1000) + 604800 }]);
    // O tsx envolve função nomeada em `__name`, que não existe na página.
    await contexto.addInitScript({ content: `window.__name = (f) => f; (${NA_PAGINA})()` });
    const page = await contexto.newPage();
    page.on("pageerror", (e) => errosDePagina.push(`${quem}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load/.test(m.text())) errosDePagina.push(`${quem}: ${m.text().slice(0, 300)}`); });
    page.setDefaultTimeout(9000);
    await entrar(page);
    return page;
  };
  const [n, j] = await Promise.all([abrir("narrador", narrador.email), abrir("jogador", jogador.email)]);
  await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
  await n.waitForTimeout(2500);
  await Promise.all([recolherPainelDaSessao(n), recolherPainelDaSessao(j)]);
  await n.keyboard.press("l");
  await n.locator('[data-testid="combate-comecar"]').click();
  await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 25000 }).catch(async (e) => {
    if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/comeco-n.png` }), j.screenshot({ path: `${FOTOS}/comeco-j.png` })]);
    console.error(`O combate não começou. Erros nas páginas: ${errosDePagina.slice(0, 5).join(" | ") || "nenhum"}`);
    throw e;
  });
  await n.waitForTimeout(600);

  /** Um ataque já decidido, escrito no registro como a mesa escreve. */
  const lutador = (q: Nome) => ({ tokenId: id(q), characterId: fichas[q] ?? null, nome: q, pn: !ehPj(q) });
  const gravar = async (de: Nome, ate: Nome | Nome[], muda: Record<string, unknown> = {}, { tipo = "", grupoId = randomUUID() as string, so = "public" } = {}) => {
    // Quem acerta ou é bloqueado só acaba com o dano aplicado.
    const alvos = [ate].flat(), comDano = muda.acertou !== false || muda.bloqueou === true;
    await certo(admin.from("table_logs").insert(alvos.map((a, i) => ({
      campaign_id: campaignId, character_id: fichas[de] ?? null, type: tipo || (comDano ? "attack_damage_applied" : "attack_defended"), visibility: so, created_by_user_id: narrador.id,
      payload: {
        troca: true, sceneId, grupoId, workflowId: `${grupoId.slice(0, 35)}${i}`, grupoIndice: i, grupoTamanho: alvos.length, rodada: 1, atacante: lutador(de), alvoOriginal: lutador(a), armaNome: "Metralhadora", corpoACorpo: false, projetil: true,
        disparos: 1, dadosAtaque: [8], totalAtaque: 15, paGasto: 2, danoFormula: "1d8", tipoDano: "fisico", subtipoDano: "perfurante", defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [3], totalDefesa: 9, usouReacao: true,
        margem: 6, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], ...(comDano ? { regiao: "tronco", dano: 4, danoBruto: 4, danoAplicado: true } : {}), ...muda,
      },
    }))));
    return grupoId;
  };
  /** Uma magia já decidida, com o efeito que ela deixa na trilha. */
  const conjurar = async (magia: string, x: { id?: string; de?: Nome; mae?: Record<string, unknown>; filhas?: [Nome, Record<string, unknown>][]; efeito?: Partial<Efeito> | null }) => {
    const mae = x.id ?? randomUUID(), base = {
      id: mae, passo: 1, sceneId, rodada: 1, tipo: "conjurar", de: lutador(x.de ?? "Corvo"), para: null, magia, escolha: 0, nivel: 1, vertente: 1, cd: 8, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null,
      origem: null, teste: null, testada: null, resposta: null, freio: 0, liberada: true, dados: [], custo: { pa: 0, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, ...x.mae,
    };
    if (x.efeito) await naTrilha((l) => [...l, efeitoNovo({ id: mae, magia, escolha: base.escolha, de: id(x.de ?? "Corvo"), lugar: base.lugar, ...x.efeito })]);
    const linhas = [base, ...(x.filhas ?? []).map(([q, muda]) => ({ ...base, id: randomUUID(), tipo: "atingir", grupo: mae, origem: mae, atingidos: undefined, juntos: undefined, lugar: null, para: lutador(q), ...muda }))];
    await certo(admin.from("table_logs").insert(linhas.map((c) => ({ campaign_id: campaignId, character_id: null, type: "magia_passo", visibility: "public", created_by_user_id: narrador.id, payload: { workflowId: c.id, conjuracao: c } }))));
    return { id: mae, base };
  };
  const naTrilha = async (muda: (l: Efeito[]) => Efeito[]) => {
    const { estado, revision } = (await certo(admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single())) as { estado: { efeitos?: Efeito[] }; revision: number };
    await certo(admin.from("vtt_turn_tracks").update({ estado: { ...estado, efeitos: muda(estado.efeitos ?? []) }, revision: revision + 1 }).eq("scene_id", sceneId));
  };
  const quieta = async () => (await esperarAte(async () => limpa(await sobras(n)) && limpa(await sobras(j)), 15000)) !== null;
  const doMapa = async (p: Page) => {
    const c = await Promise.all((["Capanga", "Sentinela", "Vigia", "Bento"] as Nome[]).map((q) => p.locator(`.rv-token[data-token-id="${id(q)}"]`).first().boundingBox({ timeout: 800 }).catch(() => null)));
    const b = c.filter((x) => x !== null), lugar = (v: number[], folga: number, ate: number) => Math.min(ate, Math.max(0, (v.length ? Math.min(...v) : ate / 2) - folga));
    return { x: lugar(b.map((x) => x.x), 60, 780), y: lugar(b.map((x) => x.y), 90, 520), width: 620, height: 330 };
  };
  /** Toca e para as duas telas no mesmo instante da cena. */
  const parados = async (nome: string, s: number, tocar: () => Promise<unknown>) => {
    let gravado = 0;
    const espera = Promise.all([n, j].map((p) => p.evaluate((x) => (window as unknown as { __m: Maquina }).__m.parar(x), s).then((parou) => (parou === null ? null : { parou, chegou: Date.now() - gravado - parou * 6000 }))));
    await tocar(); gravado = Date.now();
    const [vn, vj] = await espera;
    if (FOTOS) await Promise.all(([["n", n], ["j", j]] as const).map(async ([q, p]) => p.screenshot({ path: `${FOTOS}/${nome}-${q}.png`, clip: await doMapa(p) })));
    await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(1))));
    return { viram: vn !== null && vj !== null, chegou: `${[vn, vj].map((x) => (x === null ? "—" : `chegou em ${(x.chegou / 1000).toFixed(1)} s, parou em ${x.parou.toFixed(3)}`)).join(" | ")}` };
  };
  const vistas = async (p: Page) => maquina(p, (m) => m.vistas.splice(0));
  /** O registro escrito antes de o canal assinar se perde: ataca até as duas telas mostrarem. */
  const aquecer = async () => {
    for (let i = 0; i < 4; i++) {
      await gravar("Corvo", "Sentinela");
      const chegou = await esperarAte(async () => (await maquina(n, (m) => m.vistas.length)) > 0 && (await maquina(j, (m) => m.vistas.length)) > 0, 8000);
      await quieta();
      const viu = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.length);
      if (chegou === null) continue;
      // Com o banco lento, o ataque de antes ainda pode chegar: só começa com as telas paradas.
      const tarde = [0, 0];
      for (let k = 0; k < 6; k++) {
        await n.waitForTimeout(2000); await quieta();
        const mais = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.length);
        if (!mais.some(Boolean)) break;
        mais.forEach((x, q) => { tarde[q] += x; });
      }
      // Cada ataque toca no máximo uma vez em cada tela.
      if (i || tarde.some(Boolean)) console.log(`     aquecimento: ${i + 1} ataques, vistos ${viu.join(" e ")}, atrasados ${tarde.join(" e ")}`);
      if (viu.some((x, q) => x + tarde[q] > i + 1)) registrar("aquecimento (nenhum ataque toca duas vezes)", false, JSON.stringify([i + 1, viu, tarde]));
      return;
    }
    throw new Error("As telas não receberam nenhum ataque.");
  };
  return { n, j, id, lutador, entrar, gravar, conjurar, naTrilha, quieta, parados, vistas, aquecer, errosDePagina, campaignId, sceneId };
}
type Mesa = Awaited<ReturnType<typeof montarMesa>>;

// ── As partes ───────────────────────────────────────────────────────

const t = (p: Page, qual: string) => p.locator(`[data-testid="${qual}"]`);
const rolar = async (p: Page, qual: string) => {
  const b = (await t(p, qual).boundingBox())!;
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
};
/** Começado o combate, a janela do narrador se fecha sozinha, às vezes no meio do clique. */
const semJanela = async (p: Page) => { const x = t(p, "combate-janela-narrador"); if (await x.count()) await x.getByRole("button", { name: "Fechar" }).click({ timeout: 2000 }).catch(() => {}); await x.waitFor({ state: "detached" }); };
/** Um ataque pela interface, com o modificador no fim da escala: para cima acerta, para baixo erra. */
async function atacarCom(p: Page, { id }: Mesa, de: Nome, ate: Nome, arma: string, modificador: "Aumentar" | "Diminuir") {
  await semJanela(p);
  await t(p, `combate-placa-${id(de)}`).click();
  await p.waitForTimeout(900);
  const b = (await p.locator(`.rv-token[data-token-id="${id(ate)}"]`).first().boundingBox())!;
  await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" });
  await t(p, "combate-cartao").waitFor();
  await t(p, "combate-cartao").locator('.atk:not([data-testid*="secundario"])', { hasText: arma }).click();
  await t(p, "combate-ajustar").click();
  for (let i = 0; i < 12; i++) await p.getByRole("button", { name: `${modificador} modificador` }).click();
  await rolar(p, "combate-atacar");
}

/** Um ataque pela interface, do clique ao fim. */
async function troca(mesa: Mesa) {
  const { n, j, id, quieta, vistas, errosDePagina, campaignId } = mesa, faixa = (p: Page, fase?: string) => p.locator(`[data-testid="combate-troca"]${fase ? `[data-fase="${fase}"]` : ""}`);
  await semJanela(n);
  const naFase = (fase: string, teto = 25000) => Promise.all([n, j].map((p) => esperarAte(async () => (await faixa(p, fase).count()) > 0, teto)));
  const tocou = () => esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 12000);
  await atacarCom(j, mesa, "Corvo", "Sentinela", "Metralhadora", "Aumentar");
  const saiu = await naFase("regiao");
  await n.waitForTimeout(2500);
  const cedo = await Promise.all([vistas(n), vistas(j)]);
  registrar("T1 (com a região e o dano por escolher, nada toca)", saiu.every((x) => x !== null) && cedo.every((v) => !v.length), JSON.stringify(cedo.map((v) => v.length)));

  await t(n, "troca-corrigir").click();
  await t(n, "combate-troca").getByRole("button", { name: "Ajustar rolagem" }).click();
  await t(n, "troca-cobertura-3").click();
  const cobriu = await tocou();
  await quieta();
  const [cn, cj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("T2 (corrigida para Cobertura Total: acabou, toca)", cobriu !== null && [cn, cj].every((v) => v.length === 1 && v[0].rotulos.join() === "Coberto"), JSON.stringify([cn, cj].map((v) => v.map((x) => x.rotulos))));

  // Volta a acertar e quem atacou rola o dano.
  await t(n, "troca-cobertura-0").click();
  await naFase("regiao", 9000);
  await Promise.all([n, j].map((p) => maquina(p, (m) => { m.passos.length = m.vistas.length = 0; })));
  await rolar(j, "troca-rolar-dano");
  const fechou = await Promise.all([n, j].map((p) => esperarAte(async () => (await faixa(p).count()) === 0, 5000)));
  const jaCaiu = ((await admin.from("table_logs").select("id").eq("campaign_id", campaignId).eq("type", "attack_resolved")).data ?? []).length;
  const bateu = await esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 25000), comecou = Date.now();
  await esperarAte(async () => (await Promise.all([n, j].map((p) => maquina(p, (m) => m.vistas.at(-1)?.numeros.length ?? 0)))).every((x) => x > 0), 4000);
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/troca-n.png` }), j.screenshot({ path: `${FOTOS}/troca-j.png` })]);
  await t(n, "troca-desfazer").waitFor({ timeout: 4000 }).catch(() => {});
  const comBotao = [await t(n, "troca-desfazer").count(), await t(j, "troca-desfazer").count()], semFaixa = [await faixa(n).count(), await faixa(j).count()];
  // Com o ponteiro em cima, o botão espera.
  await t(n, "troca-desfazer").hover();
  const limpou = await quieta(), passos = await Promise.all([n, j].map((p) => maquina(p, (m) => m.passos.slice()))), [vn, vj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("T3 (com o dano aplicado, toca uma vez em cada tela)", bateu !== null && [vn, vj].every((v) => v.length === 1 && v[0].rotulos[0] === "Atingido" && v[0].rotulos.every((x) => /^(Atingido|Sangrando)$/.test(x)) && v[0].mexeu.includes(id("Corvo")) && v[0].mexeu.includes(id("Sentinela"))), JSON.stringify([vn, vj].map((v) => v.map((x) => x.rotulos))));
  const depois = [vn, vj].map((v, i) => Math.round((v[0]?.em ?? 0) - (passos[i].filter((x) => x.que === "fase" && x.vale === "" && x.em < (v[0]?.em ?? 0)).at(-1)?.em ?? Infinity)));
  // O teto conta do resultado gravado: antes dele o dado ainda rola, e isso depende da máquina.
  const caiu = (await admin.from("table_logs").select("created_at").eq("campaign_id", campaignId).eq("type", "attack_resolved").limit(1)).data?.[0], doDado = caiu ? comecou - new Date(caiu.created_at).getTime() : Infinity;
  const voltas = passos.map((l) => l.filter((x) => x.que === "fase").map((x) => x.vale).join("›"));
  registrar("T4 (a faixa fecha com o dado de dano ainda no ar, não volta, e a cena vem depois)", fechou.every((x) => x !== null && x < 1500) && jaCaiu === 0 && voltas.every((x) => /^(regiao›)?$/.test(x)) && semFaixa.join() === "0,0" && depois.every((x) => x >= 900) && doDado <= 9000, JSON.stringify([fechou, jaCaiu, voltas, depois, doDado]));
  const desceu = passos[0].filter((x) => x.que === id("Sentinela")).map((x) => Math.round(x.em - (vn[0]?.em ?? 0)));
  registrar("T5 (a barra do alvo desce no impacto, não antes)", desceu.length === 1 && desceu[0] >= 0 && desceu[0] < 1500, `${JSON.stringify(desceu)} ms depois de a cena começar`);
  registrar("T6 (a etiqueta fica 3,5 s e no fim não sobra nada)", limpou && [vn, vj].every((v) => v[0] && v[0].ate! - v[0].em > 3500 && v[0].ate! - v[0].em < 4400), JSON.stringify([vn, vj].map((v) => Math.round((v[0]?.ate ?? 0) - (v[0]?.em ?? 0)))));

  // O número: ao narrador, o que saiu da vida do PN; ao jogador, o que foi rolado.
  const registro = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at", { ascending: false })).data ?? []).map((l) => l.payload as Record<string, unknown>);
  const vida = async () => (await admin.from("characters").select("payload").eq("campaign_id", campaignId).eq("name", "Sentinela").single()).data!.payload.recursos_atuais.pv as number;
  const comSinal = (x: unknown) => (Number(x) > 0 ? `–${x}` : "0"), [golpe] = await registro("attack_damage_applied"), ferida = await vida();
  registrar("T8 (a etiqueta diz a região e o número)", [vn, vj].every((v) => v[0]?.regioes.join() === "Tronco") && vn[0]?.numeros.join() === comSinal(golpe.dano) && vj[0]?.numeros.join() === comSinal(golpe.danoBruto) && ferida === 13 - Number(golpe.dano), JSON.stringify([vn[0]?.regioes, vj[0]?.regioes, vn[0]?.numeros, vj[0]?.numeros, golpe.dano, golpe.danoBruto, ferida]));

  await t(n, "troca-desfazer").click();
  const voltou = await naFase("regiao", 12000);
  registrar("T9 (só o narrador desfaz: a vida volta e o ataque espera de novo)", comBotao.join() === "1,0" && voltou.every((x) => x !== null) && (await vida()) === 13 && (await esperarAte(async () => (await t(n, "troca-corrigir").count()) === 1 && (await t(n, "troca-desfazer").count()) === 0, 5000)) !== null, JSON.stringify([comBotao, voltou, await vida()]));
  if (FOTOS) await n.screenshot({ path: `${FOTOS}/troca-voltou-n.png` });
  await vistas(n); await vistas(j);
  const antes = (await registro("attack_defended")).length;
  await t(n, "troca-corrigir").click(); await t(n, "troca-reacao").click();
  const corrigiu = await esperarAte(async () => (await registro("attack_defended")).length > antes, 9000);
  await t(n, "troca-corrigida").click();
  await n.waitForTimeout(800);
  await rolar(j, "troca-rolar-dano");
  const deNovo = await tocou(), outraVez = await t(n, "troca-desfazer").waitFor({ timeout: 6000 }).then(() => true, () => false); await quieta();
  const [outro, ...velhos] = await registro("attack_damage_applied"), [wn, wj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("T10 (corrigida a defesa, o dano rola de novo, toca uma vez e pode ser desfeito)", corrigiu !== null && outraVez && deNovo !== null && velhos.length === 1 && outro.voltouDe === golpe.workflowId && (await vida()) === Math.max(0, 13 - Number(outro.dano)) && [wn, wj].every((v) => v.length === 1 && v[0].rotulos[0] === "Atingido" && v[0].rotulos.every((x) => /^(Atingido|Sangrando)$/.test(x))), JSON.stringify([corrigiu, outro.dano, await vida(), [wn, wj].map((v) => v.map((x) => [x.rotulos, x.numeros]))]));

  registrar("T7 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** Cada propriedade provocada pela interface, tocada nas duas telas e desfeita pelo narrador. */
async function criticos(mesa: Mesa) {
  const { n, j, id, quieta, vistas, errosDePagina, campaignId, sceneId } = mesa, faixa = (p: Page, fase: string) => p.locator(`[data-testid="combate-troca"][data-fase="${fase}"]`);
  await semJanela(n);
  const lerToken = async (q: Nome) => (await admin.from("vtt_tokens").select("*").eq("id", id(q)).single()).data as Record<string, unknown>;
  const lerFicha = async () => (await admin.from("characters").select("payload").eq("campaign_id", campaignId).eq("name", "Sentinela").single()).data!.payload as { condicoes_ativas?: { conditionId: string; nivel?: number; ativa?: boolean }[]; recursos_atuais: { pv: number } };
  const noCombate = async (q: Nome) => { const { data } = await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).maybeSingle(); return ((data?.estado as { participantes: { id: string; estado: Record<string, unknown> }[] })?.participantes ?? []).find((x) => x.id === id(q))?.estado ?? {}; };
  /** O que o alvo tem agora: vida, condições, lugar e o que está no chão. */
  const como = async (q: Nome) => {
    const [tk, c] = await Promise.all([lerToken(q), noCombate(q)]), f = q === "Sentinela" ? await lerFicha() : null;
    const cond = f ? (f.condicoes_ativas ?? []).filter((x) => x.ativa !== false).map((x) => x.conditionId) : ((tk.condicoes ?? []) as (string | { id?: string; slug?: string; conditionId?: string })[]).map((x) => (typeof x === "string" ? x : x.conditionId ?? x.slug ?? x.id ?? "?"));
    return { pv: f ? f.recursos_atuais.pv : tk.pv_atual, cond: cond.sort().join(), lugar: [Number(tk.q) + Number(tk.offset_q ?? 0), Number(tk.r) + Number(tk.offset_r ?? 0)].map((x) => x.toFixed(2)).join(), chao: ((c.soltos ?? []) as { nome: string }[]).map((x) => x.nome).join(), por: (c.condDe ?? {}) as Record<string, string> };
  };
  const ultimo = async (type: string) => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", type).order("created_at", { ascending: false }).limit(1)).data ?? [])[0]?.payload as Record<string, unknown> | undefined;
  const semTempo = (x: Awaited<ReturnType<typeof como>>) => JSON.stringify({ ...x, por: undefined });
  /** Tira o ataque da mesa sem machucar ninguém, com o cancelamento que a mesa escreve. */
  const encerrar = async () => {
    const { data } = await admin.from("table_logs").select("character_id, payload").eq("campaign_id", campaignId).eq("type", "attack_defended").order("created_at", { ascending: false }).limit(1).single();
    const { error } = await admin.from("table_logs").insert({ campaign_id: campaignId, character_id: data!.character_id, type: "attack_cancelled", visibility: "public", payload: data!.payload });
    if (error) throw new Error(error.message);
    await esperarAte(async () => (await t(n, "combate-troca").count()) === 0 && (await t(j, "combate-troca").count()) === 0, 9000);
    await quieta(); await vistas(n); await vistas(j);
  };
  /** Devolve os Pontos de Ação: são muitos ataques na mesma rodada. */
  const descansar = async () => {
    const { data } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single(), estado = data!.estado as { participantes: { id: string; paGasto: number }[] };
    if (!estado.participantes.find((x) => x.id === id("Corvo"))?.paGasto) return;
    await admin.from("vtt_turn_tracks").update({ estado: { ...estado, participantes: estado.participantes.map((x) => (x.id === id("Corvo") ? { ...x, paGasto: 0 } : x)) }, revision: data!.revision + 1 }).eq("scene_id", sceneId).eq("revision", data!.revision);
    await n.waitForTimeout(1200);
  };

  type Caso = [nome: string, arma: string, alvo: Nome, s: number, condicoes: string, palavras: string[]];
  const todos: Caso[] = [
    ["sangramento", "Faca de Combate", "Sentinela", 1.6, "sangrando", ["Atingido", "Sangrando"]],
    ["queimadura", "Incinerador", "Sentinela", 1.4, "queimando", ["Atingido", "Queimando"]],
    ["ofuscamento", "Ofuscador", "Sentinela", 0.95, "ofuscado", ["Atingido", "Ofuscado"]],
    ["precisao", "Arco Recurvo", "Sentinela", 0.3, "", ["Atingido"]],
    ["martelo", "Marreta", "Sentinela", 0.75, "atordoado,contundido", ["Atingido", "Contundido e Atordoado"]],
    ["desarme", "Nunchaku", "Sentinela", 0.95, "", ["Atingido"]],
    ["sem-ficha", "Marreta", "Vigia", 0.75, "atordoado,contundido", ["Atingido", "Contundido e Atordoado"]],
    ["prazo", "Ofuscador", "Sentinela", 0.95, "ofuscado", ["Atingido", "Ofuscado"]],
  ], casos = process.env.CASO ? todos.filter((c) => process.env.CASO!.split(",").includes(c[0])) : todos;
  for (const [nome, arma, alvo, s, condicoes, palavras] of casos) {
    const antes = await como(alvo);
    let critico: Record<string, unknown> | undefined;
    for (let vez = 0; vez < 4; vez++) {
      await descansar();
      await atacarCom(j, mesa, "Corvo", alvo, arma, "Aumentar");
      // Os dados 3D param antes de a faixa contar o resultado, e isso depende da máquina.
      const inicio = Date.now(), chegou = await Promise.all([n, j].map((p) => faixa(p, "regiao").waitFor({ timeout: 60000 }).then(() => Date.now() - inicio)));
      if (Math.max(...chegou) > 15000) console.log(`     ${nome}: a faixa levou ${chegou.join(" e ")} ms (narrador e jogador)`);
      critico = await ultimo("attack_defended");
      if (Number(critico?.margem) >= 7) break;
      console.log(`     ${nome}: margem ${critico?.margem}, ataca de novo`);
      await encerrar();
    }
    await Promise.all([vistas(n), vistas(j)]);
    const testa = nome === "martelo" || nome === "desarme" || nome === "sem-ficha";
    const rolarDano = async () => {
      const p = Promise.all([n, j].map((x) => x.evaluate((em) => (window as unknown as { __m: Maquina }).__m.parar(em), s)));
      p.catch(() => {});
      await rolar(j, "troca-rolar-dano");
      return { p };
    };
    let paradas = (await rolarDano()).p;
    if (testa) {
      const magia = t(n, "combate-magia"), abriu = await magia.waitFor({ timeout: 15000 }).then(() => true, () => false);
      const cedo = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.length);
      registrar(`C ${nome} (abre o teste de Vigor e a cena espera)`, abriu && cedo.join() === "0,0" && /Vigor/.test(await magia.innerText()), JSON.stringify(cedo));
      if (!abriu) { const { dadosDano: _d, parcelasAtaque: _a, parcelasDefesa: _p, dadosAtaque: _x, ...resto } = (await ultimo("attack_damage_applied")) ?? {}; console.log(`     o golpe: ${JSON.stringify(resto)} erros: ${errosDePagina.slice(0, 3).join(" | ")}`); }
      if (FOTOS && abriu) await n.screenshot({ path: `${FOTOS}/critico-${nome}-teste.png` });
      // O PN rola o Vigor sozinho. Se resistir, a cena toca sem a condição; desfaz e rola de novo.
      type Teste = { id: string; resposta: { passou: boolean | null } | null };
      const jaVisto = new Set<string>(), respondeu = async () => { let r: Teste | null = null; await esperarAte(async () => { const c = (await ultimo("magia_passo"))?.conjuracao as Teste | undefined; r = c?.resposta && !jaVisto.has(c.id) ? c : null; return !!r; }, 20000); return r as Teste | null; };
      for (let vez = 0, r = await respondeu(); vez < 6 && r?.resposta?.passou; vez++) {
        jaVisto.add(r.id);
        void t(n, "troca-desfazer").hover({ timeout: 20000 }).catch(() => {});
        await paradas;
        await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(1))));
        await quieta();
        const viu = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.map((x) => x.rotulos.join())), agora = await como(alvo);
        registrar(`C ${nome} (resistiu: sem o efeito do teste)`, viu.every((v) => v.length === 1 && !/Atordoado/.test(v[0])) && !/atordoado/.test(agora.cond) && !agora.chao, JSON.stringify([viu, agora.cond]));
        await t(n, "troca-desfazer").click({ timeout: 4000 });
        await faixa(j, "regiao").waitFor({ timeout: 15000 }); await n.waitForTimeout(700);
        paradas = (await rolarDano()).p;
        r = await respondeu();
      }
      if (nome === "desarme") {
        await t(j, "critico-item").first().waitFor({ timeout: 9000 });
        if (FOTOS) await j.screenshot({ path: `${FOTOS}/critico-item-j.png` });
        registrar("C desarme (quem atacou escolhe entre o que está na mão)", (await t(j, "critico-item").allInnerTexts()).join().toLowerCase() === "metralhadora,katana" && (await t(n, "critico-item").count()) === 0, JSON.stringify(await t(j, "critico-item").allInnerTexts()));
        await t(j, "critico-item").last().click();
      }
    }
    // O botão some sozinho; com o ponteiro em cima, espera.
    void t(n, "troca-desfazer").hover({ timeout: 20000 }).catch(() => {});
    const parou = await paradas;
    if (FOTOS) await Promise.all(([["n", n], ["j", j]] as const).map(([q, p]) => p.screenshot({ path: `${FOTOS}/critico-${nome}-${q}.png` })));
    await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(1))));
    // O Incinerador deixa o chão em chamas: ali o mapa só fica limpo depois do Desfazer.
    const deixaFogo = nome === "queimadura", limpou = (await quieta()) !== deixaFogo, [vn, vj] = await Promise.all([vistas(n), vistas(j)]), depois = await como(alvo);
    registrar(`C ${nome} (toca uma vez, igual nas duas telas)`, parou.every((x) => x !== null) && limpou && [vn, vj].every((v) => v.length === 1 && v[0].rotulos.join() === palavras.join()), JSON.stringify([parou, limpou, [vn, vj].map((v) => v.map((x) => x.rotulos))]));
    registrar(`C ${nome} (o alvo ficou como a regra manda)`, depois.cond === condicoes && (alvo === "Vigia" || Number(depois.pv) < Number(antes.pv)) && depois.cond.split(",").filter(Boolean).every((x) => depois.por[x] === id("Corvo")), JSON.stringify({ antes, depois }));
    if (nome === "precisao") { const p = await ultimo("attack_resolved") ?? await ultimo("attack_damage_applied"); registrar("C precisao (rolou um dado a mais, com o nome dela)", JSON.stringify(p).includes('"Precisão"'), JSON.stringify(p?.dadosDano ?? p?.danoParcelas ?? null)); }
    if (nome === "martelo") registrar("C martelo (empurra 2 m para longe)", depois.lugar === "11.00,9.00", depois.lugar);
    if (nome === "sem-ficha") registrar("C sem-ficha (a parede para o corpo)", Number(depois.lugar.split(",")[0]) > 5.5 && Number(depois.lugar.split(",")[0]) < 7, depois.lugar);
    if (nome === "desarme") {
      const chao = [await t(n, "item-no-chao").count(), await t(j, "item-no-chao").count()];
      if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/critico-chao-n.png` }), j.screenshot({ path: `${FOTOS}/critico-chao-j.png` })]);
      registrar("C desarme (a espada está no chão, nas duas telas)", depois.chao === "Katana" && chao.join() === "1,1", JSON.stringify([depois.chao, chao]));
    }
    if (nome === "prazo") {
      await n.mouse.move(700, 300); await n.waitForTimeout(3500);
      await t(n, `combate-placa-${id(alvo)}`).click();
      await t(n, "combate-encerrar-turno").click();
      const acabou = await esperarAte(async () => { const x = await como(alvo); return !x.cond && !x.por.ofuscado; }, 15000), fim = await como(alvo);
      registrar("C prazo (Ofuscado acaba no fim do próximo turno do alvo, na ficha também)", acabou !== null && fim.pv === depois.pv, JSON.stringify(fim));
      continue;
    }
    await t(n, "troca-desfazer").click({ timeout: 4000 });
    if (deixaFogo) registrar("C queimadura (o chão em chamas sai com o Desfazer)", await quieta(), "");
    const voltou = await esperarAte(async () => semTempo(await como(alvo)) === semTempo(antes) && (await faixa(n, "regiao").count()) === 1 && (await faixa(j, "regiao").count()) === 1 && (await t(n, "item-no-chao").count()) === 0, 15000);
    registrar(`C ${nome} (desfeito: vida, condição, lugar e item voltam)`, voltou !== null, JSON.stringify({ antes, agora: await como(alvo) }));
    await n.waitForTimeout(700);
    await encerrar();
  }
  registrar("C (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

type Passo = [nome: string, s: number, palavra: string, tocar: () => Promise<unknown>];
/** Para as duas telas no mesmo instante da cena, contado de quando ela aparece, e depois a deixa correr até o fim, quatro vezes mais depressa. */
async function conferir({ n, j, quieta, parados, vistas }: Mesa, letra: string, [nome, s, palavra, tocar]: Passo) {
  const ritmo = (k: number) => Promise.all([n, j].map((p) => p.evaluate((x) => (window as unknown as { __m: Maquina }).__m.ritmo(x), k)));
  const { viram, chegou } = await parados(`cena-${nome}`, s, tocar);
  await ritmo(0.25);
  const limpou = await quieta(), [vn, vj] = await Promise.all([vistas(n), vistas(j)]);
  await ritmo(1);
  registrar(`${letra} ${nome} (igual nas duas telas e some)`, viram && limpou && [vn, vj].every((v) => v.length === 1 && v[0].rotulos.join() === palavra), `${chegou} ${JSON.stringify([vn, vj].map((v) => v.map((x) => x.rotulos)))}${limpou ? "" : ` sobrou ${JSON.stringify([await sobras(n), await sobras(j)])}`}`);
}
const ERROU = { acertou: false, margem: -2, totalDefesa: 17, regioesPermitidas: [], sobrecarga: "normal" };

/** Cada desfecho, parado no mesmo instante nas duas telas. */
const cenas = (mesa: Mesa) => desfechos(mesa, ["acerta", "cobre", "rajada", "golpe", "dois"]), defesas = (mesa: Mesa) => desfechos(mesa, ["esquiva", "erra", "bloqueia", "apara"]);
async function desfechos(mesa: Mesa, quais: string[]) {
  const { gravar, aquecer, errosDePagina } = mesa, errou = ERROU;
  await aquecer();
  const LISTA: Passo[] = [
    ["acerta", 0.12, "Atingido", () => gravar("Corvo", "Sentinela")],
    ["esquiva", 0.16, "Esquivou", () => gravar("Corvo", "Sentinela", errou)],
    ["erra", 0.12, "Escapou", () => gravar("Corvo", "Sentinela", { ...errou, usouReacao: false })],
    ["bloqueia", 0.14, "Bloqueou", () => gravar("Sentinela", "Corvo", { ...errou, bloqueou: true, defesaTipo: "bloquear", defesaNome: "Bloquear" })],
    ["cobre", 0.13, "Coberto", () => gravar("Corvo", "Vigia", { ...errou, defesaNome: "Cobertura Total", defesaTipo: null })],
    ["rajada", 0.2, "Atingido", () => gravar("Corvo", "Sentinela", { disparos: 3 })],
    ["golpe", 0.13, "Atingido", () => gravar("Capanga", "Corvo", { corpoACorpo: true, projetil: false, armaNome: "Faca" })],
    ["apara", 0.12, "Aparou", () => gravar("Corvo", "Capanga", { ...errou, corpoACorpo: true, projetil: false, armaNome: "Faca", defesaTipo: "aparar", defesaNome: "Aparar" })],
    ["dois", 0.3, "Atingido", () => gravar("Corvo", ["Sentinela", "Vigia"])],
  ];
  for (const passo of LISTA.filter(([x]) => quais.includes(x))) await conferir(mesa, "C", passo);
  registrar("C erros (nenhum nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

const usada = (slug: string) => ({ slug, subtipo: null, modo: null, propriedades: [] });
const COM_A_MAO = { corpoACorpo: true, projetil: false };

/** O que atira, no instante do disparo: a arma que mira antes conta também esse tempo. */
async function armas(mesa: Mesa) {
  const { n, j, gravar, quieta, parados, vistas, aquecer, errosDePagina } = mesa;
  await aquecer();
  const tiro = (slug: string, muda = {}) => () => gravar("Corvo", "Sentinela", { armaUsada: usada(slug), ...muda });
  for (const passo of [
    ["revolver", 0.03, "Atingido", tiro("armas_revolver")],
    ["precisao", 0.45, "Atingido", tiro("armas_rifle_de_precisao")],
    ["feixe", 0.05, "Atingido", tiro("armas_carabina_de_feixe")],
    ["descarga", 0.05, "Escapou", tiro("armas_pistola_voltaica", { ...ERROU, usouReacao: false })],
    ["flecha", 0.06, "Atingido", tiro("armas_arco_longo")],
  ] as Passo[]) await conferir(mesa, "A", passo);

  await parados("cena-dois-alvos", 0.35, () => gravar("Corvo", ["Sentinela", "Vigia"], { armaUsada: usada("armas_metralhadora"), disparos: 2 }));
  const cobertas = await Promise.all([n, j].map((p) => p.evaluate(() => {
    const caixas = (q: string) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()), etiquetas = caixas(".cbt-etq"), tokens = caixas(".rv-token-corpo");
    return { etiquetas: etiquetas.length, cobrem: etiquetas.filter((a) => [...etiquetas, ...tokens].some((b) => a !== b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length };
  })));
  registrar("A dois alvos (uma etiqueta não cobre a outra nem um token)", cobertas.every((x) => x.etiquetas === 2 && x.cobrem === 0) && (await quieta()), JSON.stringify(cobertas));
  await Promise.all([vistas(n), vistas(j)]);
  registrar("A erros (nenhum nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** O que sai da mão ou fica nela, e a arma de quem apara. */
async function golpes(mesa: Mesa) {
  const { n, j, gravar, quieta, parados, vistas, aquecer, errosDePagina, campaignId } = mesa;
  await aquecer();
  for (const passo of [
    ["faca-arremessada", 0.17, "Atingido", () => gravar("Corvo", "Sentinela", { armaUsada: usada("armas_facas_de_arremesso") })],
    ["alabarda", 0.38, "Atingido", () => gravar("Corvo", "Capanga", { ...COM_A_MAO, armaUsada: usada("armas_alabarda") })],
    ["aparar", 0.1, "Aparou", () => gravar("Capanga", "Corvo", { ...ERROU, ...COM_A_MAO, armaUsada: usada("armas_espada_longa"), defesaTipo: "aparar", defesaNome: "Aparar", armaDaDefesa: usada("armas_tonfa") })],
  ] as Passo[]) await conferir(mesa, "G", passo);

  // Cravada, ela fica depois de o corpo parar. O relógio quase parado prova que foi o desfazer que a tirou.
  const grupoId = randomUUID(), machadinha = { armaUsada: usada("armas_armas_corpo_a_corpo_machado_de_mao") };
  await parados("cena-machadinha", 1.1, () => gravar("Corvo", "Sentinela", machadinha, { grupoId }));
  await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(20))));
  const cravada = await Promise.all([sobras(n), sobras(j)]), t0 = Date.now();
  await gravar("Corvo", "Sentinela", machadinha, { tipo: "attack_cancelled", grupoId });
  const saiu = await quieta(), ms = Date.now() - t0;
  await Promise.all([n, j].map((p) => maquina(p, (m) => m.ritmo(1))));
  registrar("G machadinha (cravada com o corpo no lugar, sai ao desfazer)", cravada.every((x) => x.corpos === 0 && x.telas > 0) && saiu, `${ms} ms ${JSON.stringify(saiu ? cravada : [await sobras(n), await sobras(j)])}`);
  await Promise.all([vistas(n), vistas(j)]);

  await atacarCom(n, mesa, "Capanga", "Corvo", "Katana", "Diminuir");
  await t(j, "troca-aparar").waitFor({ timeout: 15000 });
  await rolar(j, "troca-aparar");
  const tocou = await esperarAte(async () => (await Promise.all([n, j].map((p) => maquina(p, (m) => m.vistas.length)))).every((x) => x > 0), 15000);
  await quieta();
  const [vn, vj] = await Promise.all([vistas(n), vistas(j)]);
  registrar("G Aparar pela interface (toca uma vez em cada tela)", tocou !== null && [vn, vj].every((v) => v.length === 1 && v[0].rotulos.join() === "Aparou"), JSON.stringify([vn, vj].map((v) => v.map((x) => x.rotulos))));
  const { data } = await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defended").order("created_at", { ascending: false }).limit(1).single();
  const { armaUsada, armaDaDefesa } = data!.payload as Record<string, { slug: string; propriedades: string[] } | undefined>;
  registrar("G registro (guarda a arma do ataque e a de quem apara)", armaUsada?.slug === "armas_espada_longa" && armaDaDefesa?.slug === "armas_tonfa" && armaDaDefesa.propriedades.includes("aparar"), JSON.stringify([armaUsada, armaDaDefesa]));
  registrar("G erros (nenhum nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** O que não é desenho: a fila, o que se desfaz, o que é só do narrador e o que é velho. */
async function fila({ n, j, gravar, quieta, vistas, aquecer, errosDePagina }: Mesa) {
  await aquecer();
  const ordem = () => Promise.all([n, j].map((p) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".rv-token[data-token-id]")].map((e) => e.dataset.tokenId).join())));
  const errou = { acertou: false, margem: -2, totalDefesa: 17, regioesPermitidas: [] }, daFrente = await ordem(), rotulos = async (p: Page) => maquina(p, (m) => m.vistas.flatMap((x) => x.rotulos));
  await gravar("Corvo", "Sentinela"); await gravar("Bento", "Sentinela", errou);
  await esperarAte(async () => (await rotulos(j)).length > 1 && (await rotulos(n)).length > 1, 15000);
  await quieta();
  const [fn, fj] = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.flatMap((x) => x.rotulos).join());
  registrar("L1 (dois ataques no mesmo alvo: um depois do outro)", fn === "Atingido,Esquivou" && fj === fn, `${fn} | ${fj}`);

  const grupoId = await gravar("Capanga", "Corvo", { corpoACorpo: true, projetil: false, armaNome: "Faca" });
  await esperarAte(async () => (await sobras(j)).emCena, 15000);
  await gravar("Capanga", "Corvo", {}, { tipo: "attack_cancelled", grupoId });
  const t0 = Date.now(), sumiu = await quieta();
  registrar("L2 (cancelado com a cena no ar: sai da tela)", sumiu, `${Date.now() - t0}ms ${sumiu ? "" : JSON.stringify([await sobras(n), await sobras(j)])}`);
  registrar("L3 (os tokens voltam à ordem deles)", JSON.stringify(await ordem()) === JSON.stringify(daFrente));

  await Promise.all([vistas(n), vistas(j)]);
  await gravar("Sentinela", "Corvo", {}, { so: "gm" });
  await esperarAte(async () => (await rotulos(n)).length > 0, 15000);
  await n.waitForTimeout(1500); await quieta();
  const [gn, gj] = await Promise.all([rotulos(n), rotulos(j)]);
  registrar("L4 (registro só do narrador toca só para ele)", gn.join() === "Atingido" && gj.length === 0, JSON.stringify([gn, gj]));

  await j.reload({ waitUntil: "load", timeout: 30000 });
  await j.waitForSelector('[data-testid="combate-barra"]', { timeout: 30000 });
  await j.waitForTimeout(2500);
  registrar("L5 (quem recarrega não vê ataque antigo)", (await vistas(j)).length === 0);
  await gravar("Corvo", "Sentinela");
  registrar("L6 (e vê o próximo)", (await esperarAte(async () => (await rotulos(j)).join() === "Atingido", 15000)) !== null);

  // A tela do narrador é quem aplica o dano. Fechada, o ataque acaba no dano rolado.
  await quieta(); await vistas(j);
  await n.goto("about:blank");
  await j.waitForTimeout(4000);
  const rolou = Date.now();
  await gravar("Corvo", "Sentinela", { danoAplicado: false }, { tipo: "attack_resolved" });
  const sozinho = await esperarAte(async () => (await rotulos(j)).join() === "Atingido", 12000);
  registrar("L7 (sem o narrador na mesa, o dano rolado basta)", sozinho !== null && Date.now() - rolou < 5000, `${Date.now() - rolou} ms`);
  registrar("L8 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** A Vigia está atrás da parede, no escuro; a Sentinela, sob uma luz. */
async function visao({ n, j, id, gravar, conjurar, naTrilha, quieta, parados, vistas, errosDePagina }: Mesa) {
  const ve = (nome: Nome) => j.locator(`.rv-token[data-token-id="${id(nome)}"]`).count();
  registrar("V0 (o jogador vê a Sentinela e não vê a Vigia)", (await ve("Sentinela")) === 1 && (await ve("Vigia")) === 0, "");
  await n.waitForTimeout(500);
  const passo = async (nome: string, s: number, tocar: () => Promise<unknown>) => { await parados(`visao-${nome}`, s, tocar); await quieta(); return Promise.all([vistas(n), vistas(j)]); };
  const [an, aj] = await passo("visto", 0.12, () => gravar("Corvo", "Sentinela"));
  registrar("V1 (alvo à vista: as duas telas)", [an, aj].every((v) => v[0]?.rotulos.join() === "Atingido"), JSON.stringify([an, aj].map((v) => v.map((x) => x.rotulos))));
  const [bn, bj] = await passo("alvo-escondido", 0.12, () => gravar("Corvo", "Vigia"));
  registrar("V2 (alvo escondido: só o narrador lê a etiqueta)", bn[0]?.rotulos.join() === "Atingido" && bj.every((x) => !x.rotulos.length && !x.mexeu.includes(id("Vigia"))), JSON.stringify([bn, bj].map((v) => v.map((x) => x.rotulos))));
  const [cn, cj] = await passo("vem-do-escuro", 0.12, () => gravar("Vigia", "Corvo"));
  registrar("V3 (tiro que vem do escuro: o jogador vê chegar)", [cn, cj].every((v) => v[0]?.rotulos.join() === "Atingido") && !cj[0]?.mexeu.includes(id("Vigia")), "");
  // Uma magia que fica, onde o jogador não enxerga: gelo no chão e barreira em pé, em volta da Vigia.
  const b = (await n.locator(`.rv-token[data-token-id="${id("Vigia")}"]`).first().boundingBox())!, clip = { x: b.x - 60, y: b.y - 10, width: b.width + 120, height: b.height + 60 };
  const retrato = async () => Promise.all([n, j].map(async (p) => sharp(await p.screenshot({ clip })).removeAlpha().raw().toBuffer())), antes = await retrato();
  const { data: vi } = await admin.from("vtt_tokens").select("q, r").eq("id", id("Vigia")).single(), c = emMetros(vi as { q: number; r: number }), ali = (dx: number, dy: number) => deMetros({ x: c.x + dx, y: c.y + dy });
  await conjurar("energetica_crioforma", { mae: { lugar: { c: ali(0, 0.5), forma: "quadrado", tam: 2 }, escolha: 4 }, efeito: { pd: 5, pdMax: 5 } });
  await conjurar("biotica_esporos", { mae: { lugar: { c: ali(0, 0.5), forma: "circulo", tam: 2 } }, efeito: {} });
  await n.waitForTimeout(6000);
  const depois = await retrato(), mudou = antes.map((x, i) => { let s = 0; for (let k = 0; k < x.length; k++) s += Math.abs(x[k] - depois[i][k]); return +(s / x.length).toFixed(2); });
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/visao-magia-n.png` }), j.screenshot({ path: `${FOTOS}/visao-magia-j.png` })]);
  registrar("V7 (magia onde o jogador não enxerga: ele só vê o pino)", mudou[0] > 5 && mudou[1] < 4, JSON.stringify(mudou));
  await naTrilha(() => []); await quieta(); await Promise.all([vistas(n), vistas(j)]);
  // As mesas de verdade abrem assim: o combate já começado e a visão ligada.
  let inteiras = 0;
  for (let i = 0; i < 2; i++) inteiras += (await Promise.all([n, j].map(async (p) => {
    await p.reload({ waitUntil: "load", timeout: 30000 });
    return p.waitForSelector(`.rv-token[data-token-id="${id("Corvo")}"]`, { timeout: 20000 }).then(() => p.waitForTimeout(1200)).then(() => 1, () => 0);
  }))).reduce((a, b) => a + b, 0);
  registrar("V4 (abrir do zero com combate e visão ligados)", inteiras === 4, `${inteiras} de 4`);
  // O que é gravado enquanto a tela ainda abre conta como antigo: aí vale o seguinte.
  const tocaNasDuas = async () => { await gravar("Corvo", "Sentinela"); return (await esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 9000)) !== null; };
  registrar("V5 (e o próximo ataque toca)", (await tocaNasDuas()) || (await tocaNasDuas()), JSON.stringify(await Promise.all([n, j].map((p) => maquina(p, (m) => m.vistas.length)))));
  registrar("V6 (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** As magias de verdade são conferidas em `check-vtt-magias`; aqui, o que cada tela mostra delas. */
async function magias({ n, j, id, lutador, gravar, conjurar, naTrilha, quieta, vistas, aquecer, errosDePagina }: Mesa) {
  await aquecer();
  const daMagia = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLCanvasElement>(".rv-ataques canvas")].some((c) => c.width > 0)), nasDuas = (qual: boolean, teto = 9000) => esperarAte(async () => (await Promise.all([n, j].map(daMagia))).every((x) => x === qual), teto);
  const contornos = () => Promise.all([n, j].map((p) => p.locator("svg.cbt-caminho polygon, svg.cbt-caminho path").count()));
  const lugarDe = async (q: Nome) => { const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id(q)).single(); return emMetros(data as { q: number; r: number }); };
  const de = Object.fromEntries(await Promise.all((Object.keys(LUGARES) as Nome[]).map(async (q) => [q, await lugarDe(q)]))) as Record<Nome, { x: number; y: number }>, em = (q: Nome, dx = 0, dy = 0) => deMetros({ x: de[q].x + dx, y: de[q].y + dy });
  const foto = async (nome: string) => { if (FOTOS) await Promise.all(([["n", n], ["j", j]] as const).map(([q, p]) => p.screenshot({ path: `${FOTOS}/magia-${nome}-${q}.png` }))); };
  const falha = (teste: string, mais = {}) => ({ teste, testada: teste === "Resistir" ? "Vigor" : teste, resposta: { dado: 2, parcelas: [], total: 5, passou: false, reacao: false }, ...mais }), passa = (teste: string, mais = {}) => falha(teste, { resposta: { dado: 9, parcelas: [], total: 14, passou: true, reacao: false }, ...mais });
  const dano = (d: number, metros: number | null = null) => ({ dados: [d], fim: { dano: d, feito: [], metros } });
  const muro = { c: em("Corvo", 2, 0), forma: "parede" as const, tam: 3, a: em("Corvo", 2, -1.5), b: em("Corvo", 2, 1.5) }, circulo = (q: Nome, tam: number) => ({ c: em(q), forma: "circulo" as const, tam });
  type Caso = [nome: string, palavras: string, foto: number, magia: string, x: Parameters<typeof conjurar>[1]];
  const casos: Caso[] = [
    ["barreira", "", 2200, "material_barreira", { mae: { lugar: muro }, efeito: { pd: 5, pdMax: 5 } }],
    ["crioforma", "", 2200, "energetica_crioforma", { mae: { lugar: { c: em("Bento", 2.5, 0), forma: "quadrado", tam: 2 }, escolha: 4 }, efeito: { pd: 5, pdMax: 5 } }],
    ["campo", "Insaturado", 1600, "energetica_campo_de_saturacao", { mae: { lugar: circulo("Vigia", 3), escolha: 1 }, efeito: {} }],
    ["esporos", "Atingido,Ofuscado,Resistiu", 1700, "biotica_esporos", { mae: { lugar: circulo("Vigia", 4), atingidos: [id("Vigia"), id("Sentinela")] }, filhas: [["Vigia", falha("Resistir", dano(4))], ["Sentinela", passa("Resistir", dano(4))]], efeito: {} }],
    ["giratoria", "Atingido,Caído", 1400, "cinetica_barreira_giratoria", { de: "Capanga", mae: { atingidos: [id("Corvo")] }, filhas: [["Corvo", falha("Resistir", dano(4))]], efeito: { em: id("Capanga"), lugar: null } }],
    ["estase", "Agarrado", 1500, "cinetica_estase", { mae: { para: lutador("Sentinela"), ...falha("Resistir") }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["estilhacar", "Atingido,Sangrando,Esquivou", 1000, "material_estilhacar", { mae: { lugar: coneDaMagia(em("Corvo", 1, 0), em("Sentinela", 0, (de.Vigia.y - de.Sentinela.y) / 2), 6, []), atingidos: [id("Sentinela"), id("Vigia")] }, filhas: [["Sentinela", falha("Esquivar", { ...dano(6), resposta: { dado: 1, parcelas: [], total: 1, passou: false, reacao: false } })], ["Vigia", passa("Esquivar", dano(6))]] }],
    ["enterrada", "Atingido,Caído", 1500, "cinetica_enterrada", { mae: { para: lutador("Vigia"), ...falha("Resistir", dano(5, 4)), destino: em("Vigia", 4, 0) } }],
    ["troca", "", 250, "cinetica_troca", { mae: { juntos: [id("Bento"), id("Capanga")], atingidos: [id("Capanga")] }, filhas: [["Capanga", falha("Resistir")]] }],
    ["fantasma", "Atingido", 1000, "cognitiva_ataque_fantasma", { mae: { para: lutador("Sentinela"), ...falha("Vontade", dano(4)) } }],
    ["fantasma-resistiu", "Resistiu", 800, "cognitiva_ataque_fantasma", { mae: { para: lutador("Sentinela"), ...passa("Vontade", dano(2)) } }],
    ["hesitacao", "Hesitação", 800, "cognitiva_hesitacao", { mae: { para: lutador("Sentinela"), ...falha("Vontade"), naAcao: { tipo: "troca", id: randomUUID() } } }],
    ["pacote", "Pacote", 1300, "sinaptica_pacote", { mae: { para: lutador("Sentinela"), ...passa("Tecnomagia"), naAcao: { tipo: "troca", id: randomUUID() } } }],
    ["tunel", "Túnel Atencional", 1800, "cognitiva_tunel_atencional", { mae: { para: lutador("Sentinela"), quem: id("Vigia"), ...falha("Vontade") }, efeito: { em: id("Sentinela"), lugar: null, quem: id("Vigia") } }],
    ["muralha", "Muralha Mental", 1000, "cognitiva_muralha_mental", { mae: { para: lutador("Bento") }, efeito: { em: id("Bento"), lugar: null } }],
    ["ruido", "", 2500, "sinaptica_ruido", { mae: { lugar: circulo("Sentinela", 5) }, efeito: {} }],
    ["isolar", "Isolar", 1800, "sinaptica_isolar", { mae: { para: lutador("Sentinela"), ...passa("Tecnomagia") }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["ciclo", "Último Ciclo", 1300, "sinaptica_ultimo_ciclo", { mae: { para: lutador("Bento") }, efeito: { em: id("Bento"), lugar: null } }],
    ["enlace", "Enlace", 900, "sinaptica_enlace", { mae: { juntos: [id("Corvo"), id("Bento")] } }],
    ["grito", "Atingido,Resistiu", 900, "cognitiva_grito_psiquico", { mae: { juntos: [id("Sentinela"), id("Vigia")], atingidos: [id("Sentinela"), id("Vigia")] }, filhas: [["Sentinela", falha("Vontade", dano(6))], ["Vigia", passa("Vontade", dano(3))]] }],
    ["assombrar", "Atingido", 1800, "cognitiva_assombrar", { mae: { para: lutador("Sentinela"), ...falha("Vontade", dano(4)) }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["gaiola", "Atordoado", 1800, "cognitiva_gaiola_de_pesadelos", { mae: { para: lutador("Sentinela"), ...falha("Vontade") }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["marionete", "Marionete", 1800, "cognitiva_marionete", { mae: { para: lutador("Sentinela"), ...falha("Vontade") }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["marionete-resistiu", "Resistiu", 800, "cognitiva_marionete", { mae: { para: lutador("Sentinela"), ...passa("Vontade") } }],
    ["veu", "Véu", 2200, "cognitiva_veu", { mae: { juntos: [id("Corvo"), id("Bento")] }, efeito: { em: id("Bento"), lugar: null } }],
    ["nublar", "", 3000, "cognitiva_nublar", { mae: { juntos: [id("Corvo"), id("Bento")] }, efeito: { em: id("Corvo"), lugar: null } }],
    ["blackout", "", 2500, "sinaptica_blackout", { mae: { lugar: circulo("Sentinela", 15) }, efeito: {} }],
    ["redline", "Redline", 1800, "sinaptica_redline", { mae: { para: lutador("Sentinela") }, efeito: { em: id("Sentinela"), lugar: null } }],
    ["laplace", "", 2000, "sinaptica_laplace", { mae: {}, efeito: { em: id("Corvo"), lugar: null } }],
    ["usurpacao", "Usurpação", 2200, "sinaptica_usurpacao", { mae: { para: lutador("Sentinela"), quem: id("Vigia"), ...passa("Tecnomagia"), naAcao: { tipo: "troca", id: randomUUID() } } }],
  ];
  const semNumero = (l: string[]) => l.join();
  const quais = process.env.CASO?.split(","), faz = (x: string) => !quais || quais.includes(x);
  for (const [nome, palavras, quando, magia, x] of casos) {
    if (!faz(nome)) continue;
    const { id: qual } = await conjurar(magia, x), tocou = await nasDuas(true);
    // A que passa logo sai em vários quadros seguidos.
    if (FOTOS && !x.efeito) for (let i = 0; i < 12; i++) await j.screenshot({ path: `${FOTOS}/magia-${nome}-${i}.png`, clip: { x: 540, y: 280, width: 460, height: 300 } });
    else { await n.waitForTimeout(quando); await foto(nome); }
    if (palavras) await esperarAte(async () => (await Promise.all([n, j].map((p) => maquina(p, (m) => m.vistas.flatMap((v) => v.rotulos).length)))).every((k) => k >= palavras.split(",").length), 3000);
    const lidas = await Promise.all([n, j].map((p) => maquina(p, (m) => m.vistas.flatMap((v) => v.rotulos))));
    let ficou = true;
    if (x.efeito) { ficou = (await nasDuas(true, 200)) !== null && (await contornos()).join() === "0,0"; await n.waitForTimeout(300); await naTrilha((l) => l.filter((e) => e.id !== qual)); }
    const saiu = await quieta();
    await Promise.all([vistas(n), vistas(j)]);
    registrar(`M ${nome} (toca nas duas telas${x.efeito ? ", fica sem o contorno" : ""} e sai no fim)`, tocou !== null && ficou && saiu && lidas.every((l) => semNumero([...l].sort()) === palavras.split(",").filter(Boolean).sort().join()), JSON.stringify({ tocou, ficou, saiu, lidas, contornos: await contornos() }));
  }
  if (faz("enterrada") && faz("troca")) {
    const vigia = await lugarDe("Vigia"), bento = await lugarDe("Bento"), capanga = await lugarDe("Capanga"), perto = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 0.8;
    registrar("M (a Enterrada levou a Vigia e a Troca trocou os dois)", vigia.x > de.Vigia.x + 2 && perto(bento, de.Capanga) && perto(capanga, de.Bento), JSON.stringify([vigia, bento, capanga]));
  }
  if (faz("marcador")) {
    // O marcador do Enlace fica onde a pessoa foi vista; quem chega depois já o encontra pronto.
    const grupo = randomUUID(), feito = { magia: "sinaptica_enlace", de: id("Corvo"), feito: true };
    await naTrilha(() => [efeitoNovo({ ...feito, id: grupo, em: id("Corvo"), marca: { c: em("Sentinela", 0, -2), token: id("Sentinela"), giro: 180 } }), efeitoNovo({ ...feito, id: `${grupo}:1`, em: id("Bento"), marca: { c: em("Bento", 2, 2), token: null, giro: 0 } })]);
    const pos = await nasDuas(true); await n.waitForTimeout(1200); await foto("marcador");
    await j.reload({ waitUntil: "load", timeout: 30000 });
    const voltou = await esperarAte(() => daMagia(j), 20000); await j.waitForTimeout(400); await foto("marcador-recarregou");
    await naTrilha(() => []);
    registrar("M marcador (nas duas telas, continua ao recarregar e sai)", pos !== null && voltou !== null && (await quieta()), JSON.stringify([pos, voltou]));
  }
  if (faz("tunel-ataque")) {
    const t = await conjurar("cognitiva_tunel_atencional", { mae: { para: lutador("Sentinela"), quem: id("Vigia"), ...falha("Vontade") }, efeito: { em: id("Sentinela"), lugar: null, quem: id("Vigia") } });
    await nasDuas(true); await n.waitForTimeout(2000);
    const claro = (q: Nome) => Promise.all([n, j].map((p) => p.locator(`.rv-token[data-token-id="${id(q)}"] .rv-token-corpo`).first().evaluate((el) => { let o = 1; for (let e: Element | null = el; e && !e.matches("svg.rv-mapa"); e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return +o.toFixed(2); })));
    const antes = [await claro("Capanga"), await claro("Vigia"), await claro("Sentinela")];
    await gravar("Capanga", "Sentinela"); await n.waitForTimeout(6000); await foto("tunel-ataque");
    const depois = await claro("Capanga");
    await naTrilha((l) => l.filter((e) => e.id !== t.id)); const saiu = await quieta(), fim = await claro("Capanga");
    await Promise.all([vistas(n), vistas(j)]);
    registrar("M túnel (só o foco e quem ameaça ficam inteiros)", antes[0].every((x) => x < 0.4) && [antes[1], antes[2], depois, fim].every((l) => l.every((x) => x > 0.95)) && saiu, JSON.stringify({ antes, depois, fim }));
  }
  if (faz("resto")) {

    // Desfazer, com a magia no mapa.
    const uma = await conjurar("material_barreira", { mae: { lugar: muro }, efeito: { pd: 5, pdMax: 5 } });
    await nasDuas(true); await n.waitForTimeout(1500);
    await conjurar("material_barreira", { id: uma.id, mae: { lugar: muro, passo: 2, desfeita: true } });
    const t0 = Date.now(), limpou = await nasDuas(false, 4000);
    registrar("M desfazer (some das duas telas)", limpou !== null, `${Date.now() - t0} ms`);
    await naTrilha(() => []);

    // Discrição: nada toca, e a parede fica marcada como antes.
    await conjurar("material_barreira", { mae: { lugar: muro, discreta: true }, efeito: { pd: 5, pdMax: 5, discreta: true } });
    const marcou = await esperarAte(async () => (await contornos()).every((x) => x > 0), 8000); await n.waitForTimeout(1200);
    registrar("M discrição (nada toca, fica o contorno)", marcou !== null && (await Promise.all([n, j].map(daMagia))).every((x) => !x), JSON.stringify(await contornos()));
    await naTrilha(() => []);

    // A Rajada Elemental e as Esferas chegam como ataque.
    for (const [escolha, nome] of ["ignea", "gelida", "eletrica"].entries()) {
      await gravar("Corvo", "Sentinela", { armaNome: "Rajada Elemental", rajadaElemental: { escolha } });
      const tocou = await nasDuas(true); await n.waitForTimeout(700); await foto(nome); const saiu = await quieta(), l = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.flatMap((x) => x.rotulos).join());
      registrar(`M ${nome} (como ataque, nas duas telas)`, tocou !== null && saiu && l.join("|") === "Atingido|Atingido", JSON.stringify(l));
  }
  const orbe = randomUUID();
  await naTrilha(() => [efeitoNovo({ id: orbe, magia: "cinetica_esferas_de_impacto", de: id("Corvo"), em: id("Corvo"), esferas: 3 })]);
  const emVolta = await nasDuas(true); await n.waitForTimeout(500); await foto("esferas-orbita");
  await naTrilha((l) => l.map((e) => ({ ...e, esferas: 1 })));
  await gravar("Corvo", "Sentinela", { armaNome: "Esferas de Impacto", esferasId: orbe, disparos: 2 });
  await esperarAte(async () => (await maquina(j, (m) => m.vistas.length)) > 0 && (await maquina(n, (m) => m.vistas.length)) > 0, 9000); await n.waitForTimeout(150); await foto("esferas-batida");
  await n.waitForTimeout(4500);
  const l = (await Promise.all([vistas(n), vistas(j)])).map((v) => v.flatMap((x) => x.rotulos).join()), sobrou = await Promise.all([n, j].map(daMagia));
  await j.reload({ waitUntil: "load", timeout: 30000 });
  const voltou = await esperarAte(() => daMagia(j), 20000); await j.waitForTimeout(500); await foto("esferas-recarregou");
  await naTrilha(() => []);
  registrar("M esferas (em volta, duas saem e batem, a outra fica)", emVolta !== null && sobrou.every(Boolean) && l.every((x) => /^Atingido/.test(x)), JSON.stringify([l, sobrou]));
  registrar("M recarregar (quem abre a mesa já vê o que está valendo, e o fim limpa)", voltou !== null && (await quieta()), `${voltou} ms ${JSON.stringify([await sobras(n), await sobras(j)])}`);
  }
  registrar("M (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** Hesitação e Pacote de verdade, dentro da faixa do ataque: a conta muda, o Desfazer devolve e cancelar devolve tudo. */
async function reacoes(mesa: Mesa) {
  const { n, j, id, sceneId, campaignId, quieta, vistas, errosDePagina } = mesa, faixa = (p: Page) => t(p, "combate-troca");
  await semJanela(n);
  type Part = { id: string; paGasto: number; reacoesGastas?: number };
  const parte = async (q: Nome) => ((await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado as { participantes: Part[] }).participantes.find((x) => x.id === id(q))!;
  const manaDele = async () => ((await admin.from("characters").select("payload").eq("campaign_id", campaignId).eq("name", "Sentinela").single()).data!.payload as { recursos_atuais: { mana: number } }).recursos_atuais.mana;
  const ultimaTroca = async () => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).like("type", "attack%").order("created_at", { ascending: false }).limit(1)).data ?? [])[0]?.payload as { totalAtaque: number; parcelasAtaque?: { nome: string; valor: number }[] } | undefined;
  const reagiu = (p: Page, magia: string, pegou?: boolean) => p.locator(`[data-testid="reacao-na-acao"][data-magia="${magia}"]${pegou === undefined ? "" : `[data-pegou="${pegou}"]`}`);
  const antes = { mana: await manaDele(), dele: await parte("Sentinela"), corvo: await parte("Corvo") };
  await atacarCom(j, mesa, "Corvo", "Sentinela", "Metralhadora", "Aumentar");
  await t(n, `magia-hesitacao:${id("Sentinela")}`).waitFor({ timeout: 25000 }); await n.waitForTimeout(1500);
  const total = (await ultimaTroca())!.totalAtaque, doCorvo = (await parte("Corvo")).paGasto;
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/reacoes-oferta-n.png` }), j.screenshot({ path: `${FOTOS}/reacoes-oferta-j.png` })]);
  registrar("X1 (o narrador vê as duas Reações; quem atacou, não)", (await t(n, `magia-pacote:${id("Sentinela")}`).count()) === 1 && (await j.locator('[data-testid^="magia-hesitacao"], [data-testid^="magia-pacote"]').count()) === 0, "");
  /** Resistiu: tenta de novo, com outra Reação. */
  const ate = async (magia: string, botao: string) => {
    for (let vez = 1; vez <= 4; vez++) {
      await rolar(n, `${botao}:${id("Sentinela")}`);
      const vieram = await esperarAte(async () => (await reagiu(n, magia).count()) >= vez && (await reagiu(j, magia).count()) >= vez, 20000);
      if (vieram === null || (await reagiu(n, magia, true).count()) > 0) return vieram !== null;
      await n.waitForTimeout(1500);
    }
    return false;
  };
  const hesitou = await ate("cognitiva_hesitacao", "magia-hesitacao"); await n.waitForTimeout(1200);
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/reacoes-hesitou-n.png` }), j.screenshot({ path: `${FOTOS}/reacoes-hesitou-j.png` })]);
  const comMenos = await ultimaTroca(), dono = await parte("Sentinela");
  registrar("X2 (Hesitação: –2 no teste, uma Reação e 3 de Mana)", hesitou && comMenos!.totalAtaque === total - 2 && (dono.reacoesGastas ?? 0) > (antes.dele.reacoesGastas ?? 0) && (await manaDele()) < antes.mana, JSON.stringify({ total, veio: comMenos?.totalAtaque, dono, mana: [antes.mana, await manaDele()] }));
  await reagiu(n, "cognitiva_hesitacao", true).getByTestId("reacao-desfazer").click();
  const voltou = await esperarAte(async () => (await reagiu(j, "cognitiva_hesitacao", true).count()) === 0 && (await ultimaTroca())!.totalAtaque === total, 12000);
  registrar("X3 (desfeita, o –2 sai)", voltou !== null, JSON.stringify((await ultimaTroca())?.totalAtaque));
  const travou = await ate("sinaptica_pacote", "magia-pacote"); await n.waitForTimeout(1200);
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/reacoes-pacote-n.png` }), j.screenshot({ path: `${FOTOS}/reacoes-pacote-j.png` })]);
  const comPacote = (await parte("Corvo")).paGasto;
  registrar("X4 (Pacote: a ação custa 1 PA a mais)", travou && comPacote === doCorvo + 1, JSON.stringify([doCorvo, comPacote]));
  await t(n, "troca-corrigir").click(); await faixa(n).getByRole("button", { name: "Recusar" }).click();
  const devolveu = await esperarAte(async () => (await parte("Corvo")).paGasto === antes.corvo.paGasto && (await faixa(n).count()) + (await faixa(j).count()) === 0, 12000);
  if (devolveu === null && FOTOS) await n.screenshot({ path: `${FOTOS}/reacoes-cancelou-n.png` });
  registrar("X5 (cancelado, o PA volta inteiro)", devolveu !== null, JSON.stringify([antes.corvo.paGasto, (await parte("Corvo")).paGasto]));
  await quieta(); await Promise.all([vistas(n), vistas(j)]);
  registrar("X (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** O que as magias mudam na conta de quem joga, pela interface: ninguém digita nada. */
async function consequencias(mesa: Mesa) {
  const { n, j, id, sceneId, campaignId, naTrilha, errosDePagina } = mesa, cartao = t(j, "combate-cartao"), faixa = (p: Page) => t(p, "combate-troca");
  await semJanela(n);
  const trilha = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado as { participantes: { id: string; paGasto: number; paTotal: number }[]; efeitos?: Efeito[] };
  const gasto = async () => (await trilha()).participantes.find((x) => x.id === id("Corvo"))!.paGasto, ciclo = async () => (await trilha()).efeitos?.find((e) => e.magia === "sinaptica_ultimo_ciclo");
  const ultimo = async (tipo: string) => ((await admin.from("table_logs").select("type, payload").eq("campaign_id", campaignId).like("type", tipo).order("created_at", { ascending: false }).limit(1)).data ?? [])[0] as { type: string; payload: Record<string, unknown> } | undefined;
  const foto = (nome: string) => (FOTOS ? Promise.all([n, j].map((p, i) => p.screenshot({ path: `${FOTOS}/conseq-${nome}-${"nj"[i]}.png` }))) : null);
  const pericia = async () => {
    await j.keyboard.press("Escape"); await j.waitForTimeout(300);
    const b = (await j.locator(`.rv-token[data-token-id="${id("Sentinela")}"]`).first().boundingBox())!; await j.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: "right" }); await cartao.waitFor(); await j.waitForTimeout(250);
    await cartao.getByText("Usar Perícia").first().click(); await j.waitForTimeout(250); await cartao.locator(".pgr").getByText("Percepção").first().click(); await j.waitForTimeout(300);
  };
  const efeito = (magia: string, em: Nome | null, mais: object = {}) => efeitoNovo({ id: randomUUID(), magia, de: id("Corvo"), ...(em ? { em: id(em) } : {}), ...mais });

  // Assistente e Ruído valendo; depois o Isolar corta só o Assistente.
  await naTrilha(() => [efeito("sinaptica_assistente", "Corvo"), efeito("sinaptica_ruido", null, { lugar: { c: { q: 13, r: 6 }, forma: "circulo", tam: 5 } })]); await j.waitForTimeout(4000);
  await t(j, `combate-placa-${id("Corvo")}`).click(); await j.waitForTimeout(700); await pericia().catch(async (e) => { await foto("sem-cartao"); throw e; });
  const antes = [await t(j, "combate-chave-assistente").count(), await t(j, "combate-chave-ruido").count()], conta = (await cartao.locator(".pf .fm").allInnerTexts()).join(" ");
  await t(j, "combate-chave-ruido").click(); const comRuido = await cartao.locator(".pf .fm").innerText(); await foto("ruido");
  await naTrilha((l) => [...l, efeito("sinaptica_isolar", "Corvo")]);
  const cortou = await esperarAte(async () => (await t(j, "combate-chave-assistente").count()) === 0, 9000);
  registrar("Q1 (o Isolar corta o Assistente e deixa a chave do Ruído)", antes.join() === "1,1" && cortou !== null && (await t(j, "combate-chave-ruido").count()) === 1, JSON.stringify(antes));
  await j.waitForTimeout(1200); await rolar(j, "combate-tentar");
  const provaFeita = await esperarAte(async () => !!(await ultimo("prova%")), 40000), p = (await ultimo("prova%"))?.payload;
  registrar("Q2 (o –2 do Ruído entra na conta e vai no registro)", !/Ruído/i.test(conta) && /Ruído/i.test(comRuido) && provaFeita !== null && /"Ruído","valor":-2/.test(JSON.stringify(p)), `${comRuido.replace(/\s+/g, " ")} | ${JSON.stringify(p).slice(0, 200)}`);
  await t(n, "prova-cd-10").click({ timeout: 15000 }); await t(n, "prova-liberar").click();
  await esperarAte(async () => (await n.locator('[data-testid^="prova-"]').count()) === 0, 12000);
  await naTrilha(() => []); await j.waitForTimeout(1500);

  // Sobram 2 PA: o ataque leva os dois e falta o do Pacote.
  const ja = await gasto(), pacote = `magia-pacote:${id("Sentinela")}`, pegou = n.locator('[data-testid="reacao-na-acao"][data-magia="sinaptica_pacote"][data-pegou="true"]');
  await atacarCom(j, mesa, "Corvo", "Sentinela", "Metralhadora", "Aumentar"); await t(n, pacote).waitFor({ timeout: 25000 }); await n.waitForTimeout(1500);
  const noAtaque = await gasto();
  for (let v = 0; v < 4 && !(await pegou.count()); v++) { await rolar(n, pacote); await n.waitForTimeout(6000); }
  await n.waitForTimeout(1500); await foto("engasgou");
  const falhou = (await ultimo("attack%"))!;
  registrar("Q3 (sem PA para o Pacote, o ataque falha e gasta o que já custava)", ja === 1 && noAtaque === 3 && (await gasto()) === 3 && falhou.type === "attack_defended" && falhou.payload.acertou === false && falhou.payload.defesaNome === "Pacote", JSON.stringify([ja, noAtaque, await gasto(), falhou.type, falhou.payload.defesaNome]));
  const desfaz = pegou.getByTestId("reacao-desfazer"), dava = await desfaz.count();
  if (dava) await desfaz.click();
  const voltou = await esperarAte(async () => (await ultimo("attack%"))!.payload.defesaNome !== "Pacote", 12000); await n.waitForTimeout(2500); await foto("voltou");
  registrar("Q4 (desfeito o Pacote, o ataque volta a valer)", dava === 1 && voltou !== null && (await gasto()) === 3, JSON.stringify([dava, voltou, await gasto()]));
  await t(n, "troca-corrigir").click({ timeout: 15000 }); await faixa(n).getByRole("button", { name: "Recusar" }).click();
  const limpo = await esperarAte(async () => (await gasto()) === ja && (await faixa(n).count()) + (await faixa(j).count()) === 0, 12000);

  await naTrilha(() => [efeito("sinaptica_ultimo_ciclo", "Corvo")]); await t(j, "combate-ultimo-ciclo").waitFor({ timeout: 12000 }); await foto("ciclo");
  await atacarCom(j, mesa, "Corvo", "Sentinela", "Metralhadora", "Aumentar"); await t(n, "troca-corrigir").waitFor({ timeout: 25000 }); await n.waitForTimeout(1000);
  registrar("Q5 (a ação do Último Ciclo não gasta PA e só vale uma vez)", limpo !== null && (await gasto()) === ja && (await ciclo())?.feito === true && (await t(j, "combate-ultimo-ciclo").count()) === 0, JSON.stringify([limpo, await gasto(), (await ciclo())?.feito]));
  await t(n, "troca-corrigir").click(); await faixa(n).getByRole("button", { name: "Recusar" }).click();
  registrar("Q6 (cancelada a ação, o Último Ciclo volta)", (await esperarAte(async () => !(await ciclo())?.feito && (await t(j, "combate-ultimo-ciclo").count()) === 1, 12000)) !== null && (await gasto()) === ja, JSON.stringify([(await ciclo())?.feito, await gasto()]));
  registrar("Q (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** O foco do Túnel no cartão e o marcador do Enlace no mapa, pela interface do jogador. */
async function escolhas({ n, j, id, sceneId, campaignId, naTrilha, errosDePagina }: Mesa) {
  await semJanela(n);
  const doEfeito = async (magia: string) => (((await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado as { efeitos?: Efeito[] }).efeitos ?? []).filter((e) => e.magia === magia);
  const meio = async (q: Nome) => { const b = (await j.locator(`.rv-token[data-token-id="${id(q)}"] .rv-token-corpo`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const menu = async (q: Nome) => { await j.keyboard.press("Escape"); await j.waitForTimeout(250); const c = await meio(q); await j.mouse.click(c.x, c.y, { button: "right" }); await t(j, "combate-cartao").waitFor(); await j.waitForTimeout(250); };
  await menu("Sentinela");
  await t(j, "combate-cartao").getByText("Túnel Atencional").first().click(); await j.waitForTimeout(300);
  const foco = t(j, "combate-cartao").locator('[aria-label="Foco"]'), nomes = await foco.innerText();
  await foco.getByRole("button", { name: "Bento" }).click();
  await j.mouse.move(5, 5); await j.waitForTimeout(400);
  if (FOTOS) await j.screenshot({ path: `${FOTOS}/escolhas-foco-j.png` });
  registrar("E1 (o foco: outra coisa ou quem está à vista, menos o alvo)", /Outra coisa/i.test(nomes) && ["Corvo", "Bento", "Vigia", "Capanga"].every((q) => new RegExp(q, "i").test(nomes)) && !/Sentinela/i.test(nomes), nomes.replace(/\n/g, ", "));
  await rolar(j, "combate-conjurar");
  const lida = async () => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).in("type", ["spell_cast", "magia_passo"]).order("created_at", { ascending: false }).limit(1)).data?.[0]?.payload as { conjuracao?: { quem?: string; alvo?: string } } | undefined)?.conjuracao;
  await esperarAte(async () => !!(await lida()), 12000);
  const c = await lida();
  registrar("E2 (o foco vai no registro)", c?.quem === id("Bento") && c?.alvo === "Bento", JSON.stringify([c?.quem, c?.alvo]));

  await naTrilha(() => [efeitoNovo({ id: randomUUID(), magia: "sinaptica_enlace", de: id("Corvo"), em: id("Corvo") })]); await j.waitForTimeout(5000);
  await menu("Corvo"); await t(j, "combate-cartao").getByText("Pôr um marcador").click();
  await t(j, "combate-mira").waitFor(); const v = await meio("Vigia"); await j.mouse.move(v.x, v.y); await j.waitForTimeout(300);
  if (FOTOS) await j.screenshot({ path: `${FOTOS}/escolhas-mira-j.png` });
  await j.mouse.click(v.x, v.y);
  const pos = await esperarAte(async () => (await doEfeito("sinaptica_enlace"))[0]?.marca?.token === id("Vigia"), 9000); await j.waitForTimeout(1500);
  if (FOTOS) await Promise.all([n.screenshot({ path: `${FOTOS}/escolhas-marcador-n.png` }), j.screenshot({ path: `${FOTOS}/escolhas-marcador-j.png` })]);
  registrar("E3 (um clique em alguém põe o marcador)", pos !== null && (await t(j, "combate-mira").count()) === 0, JSON.stringify((await doEfeito("sinaptica_enlace"))[0]?.marca));
  await menu("Corvo"); await t(j, "combate-cartao").getByText("Tirar o marcador").click();
  registrar("E4 (tirar limpa)", (await esperarAte(async () => { const e = (await doEfeito("sinaptica_enlace"))[0]; return !!e && !e.feito && !e.marca; }, 9000)) !== null, "");
  await menu("Corvo"); await t(j, "combate-cartao").getByText("Pôr um marcador").click(); await t(j, "combate-mira").waitFor(); await j.keyboard.press("Escape"); await j.waitForTimeout(500);
  registrar("E5 (Esc larga sem pôr nada)", (await t(j, "combate-mira").count()) === 0 && !(await doEfeito("sinaptica_enlace"))[0]?.marca, "");
  registrar("E (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

/** Com chuva, tempestade, luz e visão: o ritmo dos quadros parado, com a faixa da troca e sem cena, e com a cena. */
async function fluidez({ n, j, id, entrar, gravar, naTrilha }: Mesa) {
  const resumo = (l: number[]) => { const q = [...l].sort((a, b) => a - b), de = (x: number) => +(q[Math.min(q.length - 1, Math.floor(q.length * x))] ?? 0).toFixed(1); return { quadros: q.length, meio: de(0.5), p95: de(0.95), pior: de(1) }; };
  const medir = async (p: Page, durante: () => Promise<void>) => {
    await maquina(p, (m) => { m.quadros.length = m.pintor.length = 0; m.medindo = true; });
    await durante();
    const r = await maquina(p, (m) => { m.medindo = false; return { quadros: m.quadros.slice(), pintor: m.pintor.slice() }; });
    return { ritmo: resumo(r.quadros), pintor: resumo(r.pintor) };
  };
  const atacar = (p: Page, arma: string, mais = {}) => async () => { for (let i = 0; i < 3; i++) { await gravar("Corvo", "Sentinela", { disparos: 3, armaNome: arma, armaUsada: usada("armas_metralhadora"), ...mais }); await p.waitForTimeout(1300); } await p.waitForTimeout(1500); };
  // Uma mesa por vez, como na máquina de cada pessoa.
  await n.goto("about:blank");
  for (const [quem, p, outra] of [["jogador", j, n], ["narrador", n, j]] as const) {
    await outra.goto("about:blank");
    if (p === n) await entrar(p);
    await p.waitForTimeout(1500);
    const faz = (x: string) => !process.env.CASO || process.env.CASO.split(",").includes(x);
    const parado = await medir(p, () => p.waitForTimeout(3000));
    if (faz("cena")) {
      const faixa = await medir(p, atacar(p, "Metralhadora", { discreta: true }));
      await p.waitForTimeout(1000);
      const cena = await medir(p, atacar(p, "Metralhadora"));
      registrar(`F ${quem} (a cena não muda o ritmo)`, cena.ritmo.meio <= faixa.ritmo.meio * 1.2 + 1 && cena.ritmo.p95 <= faixa.ritmo.p95 * 1.2 + 8, JSON.stringify({ parado: parado.ritmo, "só a faixa": faixa.ritmo, "com a cena": cena.ritmo }));
      registrar(`F ${quem} (o desenho cabe folgado no quadro)`, cena.pintor.quadros > 30 && faixa.pintor.quadros === 0 && cena.pintor.p95 < 4, `ms por quadro ${JSON.stringify(cena.pintor)}`);
    }
    // As mais pesadas redesenham o mapa em volta a cada quadro, e ficam na tela.
    const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id("Sentinela")).single();
    const campo = () => efeitoNovo({ id: randomUUID(), magia: "energetica_campo_de_saturacao", de: id("Corvo"), lugar: { c: data as { q: number; r: number }, forma: "circulo", tam: 8 } });
    const orbita = () => efeitoNovo({ id: randomUUID(), magia: "cinetica_esferas_de_impacto", de: id("Corvo"), em: id("Corvo"), esferas: 6 });
    const ruido = () => efeitoNovo({ id: randomUUID(), magia: "sinaptica_ruido", de: id("Corvo"), lugar: { c: data as { q: number; r: number }, forma: "circulo", tam: 5 } });
    const tunel = () => efeitoNovo({ id: randomUUID(), magia: "cognitiva_tunel_atencional", de: id("Corvo"), em: id("Sentinela") });
    for (const [nome, oque] of [["campo", () => [campo()]], ["esferas", () => [orbita()]], ["juntas", () => [campo(), orbita()]], ["ruido", () => [ruido()]], ["tunel", () => [tunel()]]] as const) {
      if (!faz(nome)) continue;
      await naTrilha(oque); await p.waitForTimeout(4500);
      const magia = await medir(p, () => p.waitForTimeout(3000));
      registrar(`F ${quem} (${nome} na tela)`, magia.pintor.quadros > 30 && magia.pintor.p95 < 9 && magia.ritmo.meio <= parado.ritmo.meio * 1.3 + 2, JSON.stringify({ parado: parado.ritmo, "com a magia": magia.ritmo, "ms por quadro": magia.pintor }));
      if (FOTOS) await p.screenshot({ path: `${FOTOS}/fluidez-${nome}-${quem}.png` }).catch(() => console.log(`     ${nome}: a foto não saiu`));
      await naTrilha(() => []); await p.waitForTimeout(1500);
    }
  }
}

/** Tudo o que as duas partidas de nível 3 repetem: conjurar pela interface, responder pelo narrador e desfazer. */
function deNivel3(mesa: Mesa, k: string) {
  const { n, j, id, sceneId, campaignId, naTrilha, quieta } = mesa, cartao = (p: Page) => t(p, "combate-cartao");
  type Part = { id: string; paGasto: number; paTotal: number; reacoesGastas: number; maquina?: { cd: number | null }; cond?: Record<string, boolean> };
  type Conj = { id: string; magia: string; tipo: string; fim: { dano: number | null } | null; desfeita: boolean; quem?: string | null };
  const estado = async () => (await admin.from("vtt_turn_tracks").select("estado").eq("scene_id", sceneId).single()).data!.estado as { rodada: number; participantes: Part[]; efeitos?: Efeito[] };
  const parte = async (q: Nome): Promise<Part> => { const x = (await estado()).participantes.find((y) => y.id === id(q))! as Part & { estado?: Partial<Part> }; return { ...x.estado, ...x }; }, efeitos = async (magia: string) => ((await estado()).efeitos ?? []).filter((e) => e.magia === magia);
  const conjuracoes = async () => (((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).in("type", ["spell_cast", "magia_passo"]).order("created_at", { ascending: false }).limit(12)).data ?? []) as { payload: { conjuracao?: Conj } }[]).flatMap((x) => x.payload.conjuracao ?? []);
  const recurso = async (nome: string, qual: "mana" | "pv") => ((await admin.from("characters").select("payload").eq("campaign_id", campaignId).eq("name", nome).single()).data!.payload as { recursos_atuais: Record<string, number> }).recursos_atuais[qual];
  const casa = async (q: Nome) => { const { data } = await admin.from("vtt_tokens").select("q, r").eq("id", id(q)).single(); return emMetros(data as { q: number; r: number }); };
  const condicoes = async (nome: string) => JSON.stringify(((await admin.from("characters").select("payload").eq("campaign_id", campaignId).eq("name", nome).single()).data!.payload as { condicoes_ativas?: unknown[] }).condicoes_ativas ?? []).slice(0, 200);
  const meio = async (p: Page, q: Nome) => { const b = (await p.locator(`.rv-token[data-token-id="${id(q)}"] .rv-token-corpo`).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const foto = (nome: string) => (FOTOS ? Promise.all([n, j].map((p, i) => p.screenshot({ path: `${FOTOS}/${k}-${nome}-${"nj"[i]}.png` }))) : null);
  /** Turno aberto de novo para todos: ninguém fica sem PA nem Reação no meio do teste. */
  const folego = async () => {
    const { data } = await admin.from("vtt_turn_tracks").select("estado, revision").eq("scene_id", sceneId).single(), e = data!.estado as { participantes: Part[] };
    for (const x of e.participantes) { x.paGasto = 0; x.reacoesGastas = 0; }
    await admin.from("vtt_turn_tracks").update({ estado: e, revision: (data!.revision as number) + 1 }).eq("scene_id", sceneId); await j.waitForTimeout(900);
  };
  const largar = async (p: Page) => { for (let v = 0; v < 4 && (await cartao(p).count()) + (await t(p, "combate-preparo").count()) > 0; v++) { await p.keyboard.press("Escape"); await p.waitForTimeout(200); } };
  const escolher = async (p: Page, q: Nome) => { await largar(p); await t(p, `combate-placa-${id(q)}`).click(); await p.waitForTimeout(800); };
  const menu = async (p: Page, q: Nome) => { await largar(p); const c = await meio(p, q); await p.mouse.click(c.x, c.y, { button: "right" }); await cartao(p).waitFor(); await p.waitForTimeout(250); };
  const clicar = async (q: Nome) => { const c = await meio(j, q); await j.mouse.move(c.x, c.y); await j.waitForTimeout(120); await j.mouse.click(c.x, c.y); await j.waitForTimeout(300); };
  /** Quem carrega a magia abre o próprio cartão: lá estão as linhas dela. */
  const linha = async (q: Nome, texto: RegExp) => { await escolher(n, q); await menu(n, q); return cartao(n).locator("button", { hasText: texto }).first(); };
  /** Conjura e responde por quem o narrador comanda, até a magia se resolver. */
  const conjurar = async (nome: string, slug: string, mirar: () => Promise<unknown>, em: Nome = "Corvo") => {
    await folego(); await escolher(j, "Corvo"); await menu(j, em); if (em === "Corvo" && (await t(j, "combate-magias").count())) { await t(j, "combate-magias").click(); await j.waitForTimeout(200); }
    await cartao(j).locator("button", { hasText: new RegExp(nome, "i") }).first().click(); await j.waitForTimeout(300); await mirar();
    await esperarAte(() => t(j, "combate-conjurar").isEnabled(), 6000); await foto(`${slug}-cartao`); await rolar(j, "combate-conjurar");
    await esperarAte(async () => (await conjuracoes()).some((c) => c.magia === slug), 20000);
    const foi = await esperarAte(async () => {
      for (const p of [n, j]) for (const q of ["magia-teste-vontade", "magia-rolar-teste", "magia-dano"]) { const b = t(p, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) { await rolar(p, q).catch(() => {}); await p.waitForTimeout(500); } }
      if (await t(j, "magia-aceitar").count()) await t(j, "magia-aceitar").click({ timeout: 1500 }).catch(() => {});
      const l = await conjuracoes(), ult = new Map<string, Conj>(); for (const c of l) if (!ult.has(c.id)) ult.set(c.id, c);
      const dela = [...ult.values()].filter((c) => c.magia === slug); return dela.length > 0 && dela.every((c) => c.fim !== null || c.desfeita);
    }, 45000);
    // O resultado fica 9 s na faixa, com o Desfazer: sem fotos, sobra tempo.
    if (FOTOS) { await j.waitForTimeout(1200); await foto(slug); }
    if (foi === null) console.log(`     ${nome} parou em: ${JSON.stringify((await conjuracoes()).filter((c) => c.magia === slug).slice(0, 2)).slice(0, 1500)}`);
    return foi !== null;
  };
  /** Desfaz pela faixa do narrador; `limpou` diz se o que ela mudou voltou. */
  const desfazer = async (limpou: () => Promise<boolean>) => {
// A faixa se fecha sozinha: se já virou aba, abre de novo.
    const b = t(n, "magia-desfazer").first(), clicou = await esperarAte(async () => {
      if (!(await b.isVisible().catch(() => false))) { await t(n, "combate-aba-encerrada").first().click({ timeout: 800 }).catch(() => {}); return false; }
      return b.click({ timeout: 1500 }).then(() => true, () => false);
    }, 15000);
    if (clicou === null) { console.log("     sem o botão Desfazer na tela do narrador"); await foto("sem-desfazer"); return false; }
    const foi = await esperarAte(limpou, 15000); await n.waitForTimeout(600); return foi !== null;
  };
  const fim = async () => { for (const p of [n, j]) { const x = t(p, "faixa-fechar").first(); if (await x.isVisible().catch(() => false)) await x.click({ timeout: 1000 }).catch(() => {}); } await naTrilha(() => []); await quieta(); };
  const quais = process.env.CASO?.split(","), faz = (x: string) => !quais || quais.includes(x);
  return { estado, parte, efeitos, conjuracoes, recurso, condicoes, casa, meio, foto, folego, largar, escolher, menu, clicar, linha, conjurar, desfazer, fim, faz, cartao };
}

async function cognitiva3(mesa: Mesa) {
  const { n, j, id, errosDePagina } = mesa, x = deNivel3(mesa, "cog"), { clicar } = x;
  await semJanela(n);
  const mana0 = async () => x.recurso("Corvo", "mana"), volta = (antes: number, magia: string) => async () => (await mana0()) === antes && (await x.efeitos(magia)).length === 0;
  if (x.faz("grito")) {
    const m = await mana0(), pv = await x.recurso("Sentinela", "pv"), foi = await x.conjurar("Grito", "cognitiva_grito_psiquico", async () => { await clicar("Sentinela"); await clicar("Vigia"); });
    const pv1 = await x.recurso("Sentinela", "pv"), m1 = await mana0();
    registrar("C1 (Grito em dois: dano e 5 de Mana)", foi && pv1 < pv && m1 === m - 5, JSON.stringify([foi, pv, pv1, m, m1]));
    registrar("C1b (desfeito, o dano volta; a Mana é da magia inteira)", await x.desfazer(async () => (await x.recurso("Sentinela", "pv")) === pv), JSON.stringify([await x.recurso("Sentinela", "pv"), await mana0()])); await x.fim();
  }
  if (x.faz("veu")) {
    const m = await mana0(), foi = await x.conjurar("Véu", "cognitiva_veu", () => clicar("Bento")), l = await x.efeitos("cognitiva_veu");
    registrar("C2 (Véu em quem conjurou e em Bento)", foi && l.map((e) => e.em).sort().join() === [id("Corvo"), id("Bento")].sort().join(), JSON.stringify(l.map((e) => e.id.slice(-3))));
    registrar("C2b (desfeito, sai dos dois)", await x.desfazer(volta(m, "cognitiva_veu")), ""); await x.fim();
  }
  if (x.faz("gaiola")) {
    const m = await mana0(), foi = await x.conjurar("Gaiola", "cognitiva_gaiola_de_pesadelos", async () => {}, "Sentinela"), l = await x.efeitos("cognitiva_gaiola_de_pesadelos"), dela = async () => (await x.parte("Sentinela")).cond?.atordoado;
    registrar("C3 (Gaiola: Atordoado)", foi && l.length === 1 && (await esperarAte(async () => !!(await dela()), 9000)) !== null, JSON.stringify([foi, l.length, await dela()]));
    registrar("C3b (desfeita, Atordoado sai)", await x.desfazer(async () => (await volta(m, "cognitiva_gaiola_de_pesadelos")()) && !(await dela())), JSON.stringify([await dela(), m, await mana0(), await x.condicoes("Sentinela")]));
    await mesa.naTrilha(() => [efeitoNovo({ ...l[0] })]); await n.waitForTimeout(1500);
    const rep = await x.linha("Sentinela", /Repetir Vontade/i), tem = await rep.count(); await x.foto("gaiola-repetir"); await x.largar(n);
    registrar("C3c (o teste se repete por um botão no cartão de quem está preso)", tem === 1, `${tem}`); await x.fim();
  }
  if (x.faz("manada")) {
    const foi = await x.conjurar("Manada", "cognitiva_manada", async () => {
      await clicar("Sentinela"); const op = x.cartao(j).locator(".opl, button", { hasText: /Atração/ }).first(); if (await op.count()) await op.click(); await j.waitForTimeout(200);
    }), l = await x.efeitos("cognitiva_manada");
    await x.folego(); const ir = await x.linha("Sentinela", /Aproximar-se de/i), tem = await ir.count(), antes = await x.casa("Sentinela"), fonte = (["Capanga", "Vigia"] as const).find((q) => id(q) === l[0]?.quem) ?? "Capanga", c = await x.casa(fonte); await x.foto("manada-atrair");
    if (tem) await ir.click(); const d = (a: { x: number; y: number }) => Math.hypot(a.x - c.x, a.y - c.y);
    const andou = tem ? await esperarAte(async () => d(await x.casa("Sentinela")) < d(antes) - 0.5, 15000) : null; await x.foto("manada-andou");
    registrar("C4 (Manada, Atração: o primeiro PA leva para perto da fonte)", foi && l.length >= 1 && andou !== null && (await x.parte("Sentinela")).paGasto === 1, JSON.stringify([foi, fonte, l.map((e) => [e.escolha, e.em === id("Sentinela")]), tem, d(antes), d(await x.casa("Sentinela")), (await x.parte("Sentinela")).paGasto])); await x.fim();
  }
  if (x.faz("comando")) {
    const foi = await x.conjurar("Comando", "cognitiva_comando", () => clicar("Sentinela")), l = await x.efeitos("cognitiva_comando"), ok = await x.linha("Sentinela", /Ordem cumprida/i), tem = await ok.count(); await x.foto("comando-ordem");
    if (tem) await ok.click();
    registrar("C5 (Comando: fica até a ordem ser cumprida)", foi && l.length === 1 && tem === 1 && (await esperarAte(async () => (await x.efeitos("cognitiva_comando")).length === 0, 9000)) !== null, JSON.stringify([foi, l.length, tem])); await x.fim();
  }
  if (x.faz("nublar")) {
    const m = await mana0(), claro = () => Promise.all([n, j].map((p) => p.locator(`.rv-token[data-token-id="${id("Bento")}"] .rv-token-corpo`).first().evaluate((el) => { let o = 1; for (let e: Element | null = el; e && !e.matches("svg.rv-mapa"); e = e.parentElement) o *= +getComputedStyle(e).opacity; return +o.toFixed(2); })));
    const foi = await x.conjurar("Nublar", "cognitiva_nublar", () => clicar("Bento")), l = await x.efeitos("cognitiva_nublar"), some = await esperarAte(async () => (await claro()).every((v) => v < 0.7), 9000);
    registrar("C6 (Nublar: quem está protegido esmaece nas duas telas)", foi && l.length >= 2 && some !== null, JSON.stringify([foi, l.length, await claro()]));
    // O Desfazer da faixa é de uma pessoa; o da aura inteira é a etiqueta de quem conjurou.
    const antes = l.length; registrar("C6b (desfeito em uma pessoa, ela volta a notar)", await x.desfazer(async () => (await x.efeitos("cognitiva_nublar")).length === antes - 1), `${antes} → ${(await x.efeitos("cognitiva_nublar")).length} mana ${m} → ${await mana0()}`);
    await mesa.naTrilha((e) => e.filter((q) => q.magia !== "cognitiva_nublar"));
    registrar("C6c (acabou, todos voltam a aparecer)", (await esperarAte(async () => (await claro()).every((v) => v > 0.95), 9000)) !== null, JSON.stringify(await claro())); await x.fim();
  }
  if (x.faz("marionete")) {
    const m = await mana0(), foi = await x.conjurar("Marionete", "cognitiva_marionete", async () => {}, "Sentinela"), l = await x.efeitos("cognitiva_marionete");
    registrar("C7 (Marionete em Sentinela)", foi && l.length === 1 && l[0].em === id("Sentinela") && (await mana0()) === m - 15, JSON.stringify([foi, l.length, m, await mana0()]));
    registrar("C7b (desfeita, sai)", await x.desfazer(volta(m, "cognitiva_marionete")), ""); await x.fim();
  }
  if (x.faz("assombrar")) {
    const m = await mana0(), foi = await x.conjurar("Assombrar", "cognitiva_assombrar", async () => {}, "Sentinela"), l = await x.efeitos("cognitiva_assombrar");
    registrar("C8 (Assombrar: a sombra fica com Sentinela)", foi && l.length === 1, JSON.stringify([foi, l.length]));
    registrar("C8b (desfeito, sai)", await x.desfazer(volta(m, "cognitiva_assombrar")), ""); await x.fim();
    // A sombra de novo, sem o Desfazer da magia no meio: o lado, as três respostas e a volta de cada uma.
    const { rodada } = await x.estado(); await x.folego(); await mesa.naTrilha(() => [efeitoNovo({ ...l[0], ate: { rodada: rodada + 3, janela: "rapidos" }, susto: null as never })]);
    const susto = async () => (await x.efeitos("cognitiva_assombrar"))[0]?.susto ?? null, casa0 = await x.casa("Sentinela"), longe = async () => { const c = await x.casa("Sentinela"); return Math.hypot(c.x - casa0.x, c.y - casa0.y); };
    const pediu = await t(j, "assombrar-lado").waitFor({ timeout: 15000 }).then(() => true, () => false), c = await x.meio(j, "Sentinela");
    await j.mouse.move(c.x + 60, c.y - 60); await j.waitForTimeout(400); await x.foto("assombrar-1"); await j.mouse.click(c.x + 60, c.y - 60);
    registrar("C8c (quem conjurou clica o lado no mapa)", pediu && (await esperarAte(async () => Math.abs(((await susto())?.rumo ?? 0) - 315) < 4, 9000)) !== null, JSON.stringify([pediu, await susto()]));
    await x.escolher(n, "Sentinela"); const veio = await t(n, "assombrar-resposta").waitFor({ timeout: 9000 }).then(() => true, () => false); await n.waitForTimeout(2500); await x.foto("assombrar-2");
    const texto = (await t(n, "assombrar-resposta").innerText().catch(() => "")).replace(/\s+/g, " ");
    registrar("C8d (no turno do alvo, as três respostas à vista)", veio && /nordeste/.test(texto) && /Fugir/i.test(texto) && /Confrontar 1 PA (\d+\+?|–)/i.test(texto) && /1d6\+\d/i.test(texto) && (await t(j, "assombrar-resposta").count()) === 0, texto);
    await t(n, "assombrar-ignorar").click(); const ign = await esperarAte(async () => (await susto())?.resposta === "ignorar" && (await t(n, "assombrar-desfazer").count()) === 1, 9000); await n.waitForTimeout(600); await x.foto("assombrar-3");
    await t(n, "assombrar-desfazer").click(); registrar("C8e (Ignorar, e desfeito)", ign !== null && (await esperarAte(async () => (await susto())?.resposta === null && (await t(n, "assombrar-resposta").count()) === 1, 9000)) !== null, JSON.stringify([ign, await susto()]));
    await t(n, "assombrar-fugir").click(); await n.waitForTimeout(300); const s = await x.meio(n, "Sentinela"); await n.mouse.move(s.x + 60, s.y - 50); await n.waitForTimeout(150); await n.mouse.click(s.x + 60, s.y - 50); await n.waitForTimeout(900);
    const parada = (await susto())?.resposta === null && (await longe()) < 0.3; await n.mouse.move(s.x - 60, s.y + 50); await n.waitForTimeout(300); await x.foto("assombrar-fuga"); await n.mouse.click(s.x - 60, s.y + 50);
    const correu = await esperarAte(async () => (await longe()) > 4 && (await x.parte("Sentinela")).paGasto === 1, 12000), metros = await longe(); await n.waitForTimeout(800); await x.foto("assombrar-fugiu");
    registrar("C8f (Fugir: só para longe, o Andar inteiro, 1 PA)", parada && correu !== null, JSON.stringify([parada, metros, (await x.parte("Sentinela")).paGasto]));
    await t(n, "assombrar-desfazer").click(); registrar("C8g (desfeito, volta ao lugar e o PA volta)", (await esperarAte(async () => (await longe()) < 0.4 && (await x.parte("Sentinela")).paGasto === 0 && (await susto())?.resposta === null, 12000)) !== null, JSON.stringify([await longe(), (await x.parte("Sentinela")).paGasto]));
    await rolar(n, "assombrar-confrontar"); const feito = async () => (await x.conjuracoes()).find((q) => q.magia === "cognitiva_assombrar" && q.tipo === "repetir");
    const rolou = await esperarAte(async () => { for (const q of ["magia-dano"]) for (const p of [n, j]) if (await t(p, q).first().isVisible().catch(() => false)) await rolar(p, q).catch(() => {}); return (await feito())?.fim != null; }, 30000), pagou = (await x.parte("Sentinela")).paGasto; await n.waitForTimeout(900); await x.foto("assombrar-confrontou");
    registrar("C8h (Confrontar paga e rola num clique)", rolou !== null && pagou === 1, JSON.stringify([rolou, pagou, (await feito())?.fim]));
    registrar("C8i (desfeito pelo narrador, a sombra espera de novo e o PA volta)", await x.desfazer(async () => (await susto())?.resposta === null && (await x.parte("Sentinela")).paGasto === 0), JSON.stringify([await susto(), (await x.parte("Sentinela")).paGasto])); await x.fim();
  }
  registrar("C (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

async function sinaptica3(mesa: Mesa) {
  const { n, j, id, campaignId, naTrilha, errosDePagina } = mesa, x = deNivel3(mesa, "sin"), mana = () => x.recurso("Corvo", "mana");
  await semJanela(n);
  const faixa = (p: Page) => t(p, "combate-troca"), reagiu = (p: Page, magia: string, pegou?: boolean) => p.locator(`[data-testid="reacao-na-acao"][data-magia="${magia}"]${pegou === undefined ? "" : `[data-pegou="${pegou}"]`}`);
  const ultimaTroca = async () => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).like("type", "attack%").order("created_at", { ascending: false }).limit(6)).data ?? []).find((l) => typeof (l.payload as { totalAtaque?: number }).totalAtaque === "number")?.payload as { totalAtaque: number; alvoOriginal?: { nome: string } } | undefined;
  /** Antes da defesa o Recusar já está na faixa; depois dela, fica dentro de Corrigir defesa. */
  const recusar = async () => {
    const b = faixa(n).getByRole("button", { name: "Recusar" });
    await esperarAte(async () => { if (await b.count()) return true; await t(n, "troca-corrigir").click({ timeout: 800 }).catch(() => {}); return false; }, 25000);
    await b.click(); return (await esperarAte(async () => (await faixa(n).count()) + (await faixa(j).count()) === 0, 12000)) !== null;
  };
  await x.escolher(n, "Sentinela"); await x.menu(n, "Sentinela"); await t(n, "combate-maquina-autonoma").click();
  const marcou = await esperarAte(async () => (await x.parte("Sentinela")).maquina?.cd === 10, 9000); await n.waitForTimeout(500); await x.foto("maquina"); await x.largar(n);
  if (x.faz("maquina")) registrar("Y1 (o narrador marca a máquina autônoma, com CD 10)", marcou !== null, JSON.stringify((await x.parte("Sentinela")).maquina));
  const laplace = async () => { await naTrilha((l) => [...l, efeitoNovo({ id: randomUUID(), magia: "sinaptica_laplace", de: id("Corvo"), em: id("Corvo"), vertente: 5 })]); await j.waitForTimeout(2500); };
  if (x.faz("blackout")) {
    const m = await mana(), foi = await x.conjurar("Blackout", "sinaptica_blackout", () => x.clicar("Sentinela")), l = await x.efeitos("sinaptica_blackout");
    registrar("Y2 (Blackout: uma área de 15 m)", foi && l.length === 1 && l[0].lugar?.tam === 15 && (await mana()) === m - 6, JSON.stringify([foi, l[0]?.lugar?.tam, m, await mana()]));
    registrar("Y2b (desfeito, sai)", await x.desfazer(async () => (await x.efeitos("sinaptica_blackout")).length === 0 && (await mana()) === m), ""); await x.fim();
  }
  if (x.faz("isolar")) {
    const foi = await x.conjurar("Isolar", "sinaptica_isolar", async () => {}, "Sentinela"), l = await x.efeitos("sinaptica_isolar"), c = (await x.conjuracoes()).find((q) => q.magia === "sinaptica_isolar") as unknown as { resposta: { total: number; passou: boolean } | null };
    registrar("Y3 (Isolar contra a CD do sistema: conclui sem ninguém responder)", foi && !!c?.resposta && c.resposta.passou === (c.resposta.total >= 10) && l.length === (c.resposta.passou ? 1 : 0), JSON.stringify([foi, c?.resposta, l.length])); await x.fim();
  }
  if (x.faz("redline")) {
    const pv = (await x.parte("Bento")).paTotal, foi = await x.conjurar("Redline", "sinaptica_redline", async () => {}, "Bento"), l = await x.efeitos("sinaptica_redline");
    registrar("Y4 (Redline fica na máquina)", foi && l.length === 1 && l[0].em === id("Bento"), JSON.stringify([foi, l.length, pv]));
    await naTrilha((q) => q.filter((e) => e.magia !== "sinaptica_redline"));
    const cobrou = await esperarAte(async () => (await x.conjuracoes()).some((c) => c.magia === "sinaptica_redline" && c.tipo === "sofrer" && c.fim !== null), 20000); await x.foto("redline-fim");
    registrar("Y4b (acabou: 1d6 na máquina, sozinho)", cobrou !== null, JSON.stringify((await x.conjuracoes())[0]?.fim)); await x.fim();
  }
  if (x.faz("laplace")) {
    const m = await mana(), foi = await x.conjurar("Laplace", "sinaptica_laplace", async () => {}), l = await x.efeitos("sinaptica_laplace");
    registrar("Y5 (Laplace em quem conjura)", foi && l.length === 1 && l[0].em === id("Corvo") && (await mana()) === m - 9, JSON.stringify([foi, l.length, m, await mana()]));
    await x.folego(); await atacarCom(n, mesa, "Sentinela", "Corvo", "Metralhadora", "Aumentar");
    const oferta = t(j, `magia-antecipa:${id("Corvo")}`), veio = await oferta.waitFor({ timeout: 45000 }).then(() => true, () => false); await j.waitForTimeout(1200); await x.foto("laplace-oferta");
    if (veio) await oferta.click();
    const age = await esperarAte(async () => (await reagiu(j, "sinaptica_laplace", true).count()) > 0 && (await reagiu(n, "sinaptica_laplace", true).count()) > 0, 20000); await j.waitForTimeout(1500); await x.foto("laplace-antecipa");
    const barra = await t(j, "combate-ultimo-ciclo").first().innerText({ timeout: 3000 }).catch(() => "");
    registrar("Y6 (Antecipação: uma ação de 1 PA sem custo, antes do ataque)", veio && age !== null && /Antecipação/i.test(barra) && (await x.efeitos("sinaptica_laplace")).some((e) => e.livre === 1), JSON.stringify([veio, age, barra]));
    await reagiu(n, "sinaptica_laplace", true).getByTestId("reacao-desfazer").click();
    registrar("Y6b (desfeita, a ação e a Reação voltam)", (await esperarAte(async () => !(await x.efeitos("sinaptica_laplace")).some((e) => e.livre) && (await x.parte("Corvo")).reacoesGastas === 0, 12000)) !== null, JSON.stringify((await x.parte("Corvo")).reacoesGastas));
    await recusar(); await x.fim();
  }
  if (x.faz("desfecho")) {
    await laplace(); await x.folego(); await atacarCom(j, mesa, "Corvo", "Sentinela", "Metralhadora", "Aumentar");
    await t(n, "troca-corrigir").waitFor({ timeout: 60000 }); const refaz = t(j, "magia-desfecho:ataque"), tem = await esperarAte(async () => {
      for (const q of ["troca-ficar", "troca-liberar"]) { const b = t(n, q).first(); if (await b.isVisible().catch(() => false) && await b.isEnabled().catch(() => false)) await rolar(n, q).catch(() => {}); }
      return (await refaz.count()) > 0;
    }, 25000);
    const antes = (await ultimaTroca())!.totalAtaque; await x.foto("desfecho-oferta"); if (tem !== null) await rolar(j, "magia-desfecho:ataque");
    const dois = await esperarAte(async () => (await t(j, "desfecho-1").count()) > 0, 20000); await j.waitForTimeout(800); await x.foto("desfecho-dois");
    const totais: number[] = [], qualVale = async (q: string) => (await t(j, q).getAttribute("aria-pressed").catch(() => null)) === "true";
    for (const q of ["desfecho-0", "desfecho-1"]) {
      if (dois === null) break;
      if (!(await qualVale(q))) { const eram = (await ultimaTroca())!.totalAtaque; await t(j, q).click(); await esperarAte(async () => (await qualVale(q)) && (await ultimaTroca())!.totalAtaque !== eram, 25000); }
      await x.foto(q); totais.push((await ultimaTroca())!.totalAtaque);
    }
    const dados = await Promise.all(["desfecho-0", "desfecho-1"].map(async (q) => parseInt(await t(j, q).locator("em").innerText().catch(() => "0"), 10)));
    registrar("Y7 (Segundo Desfecho: escolher o dado muda o total)", tem !== null && dois !== null && totais.length === 2 && totais[1] - totais[0] === dados[1] - dados[0] && totais[0] === antes, JSON.stringify({ antes, dados, totais }));
    if (await recusar()) await x.fim();
  }
  if (x.faz("usurpacao")) {
    const m = await mana(); await x.folego(); await atacarCom(n, mesa, "Sentinela", "Corvo", "Metralhadora", "Aumentar");
    const veio = await t(j, "magia-usurpacao").waitFor({ timeout: 25000 }).then(() => true, () => false); await j.waitForTimeout(1200); await x.foto("usurpacao-oferta");
    for (let v = 1; v <= 5 && veio && !(await reagiu(j, "sinaptica_usurpacao", true).count()); v++) { await rolar(j, "magia-usurpacao"); await esperarAte(async () => (await reagiu(j, "sinaptica_usurpacao").count()) >= v, 15000); await x.folego(); }
    await x.foto("usurpacao-pegou"); await t(j, "usurpacao-redirecionar").click({ timeout: 6000 }).catch(() => {}); const alvos = await t(j, "usurpacao-alvo").allInnerTexts(); await x.foto("usurpacao-alvos");
    await t(j, "usurpacao-alvo").filter({ hasText: "Vigia" }).click({ timeout: 6000 }).catch(() => {});
    const foi = await esperarAte(async () => (await ultimaTroca())?.alvoOriginal?.nome === "Vigia", 15000); await j.waitForTimeout(2500); await x.foto("usurpacao-vigia");
    registrar("Y8 (Usurpação: a máquina passa a atacar Vigia)", veio && foi !== null && !alvos.includes("Corvo") && !alvos.includes("Sentinela"), JSON.stringify([veio, alvos, (await ultimaTroca())?.alvoOriginal?.nome]));
    await reagiu(n, "sinaptica_usurpacao", true).getByTestId("reacao-desfazer").click();
    registrar("Y8b (desfeita, o ataque volta para Corvo)", (await esperarAte(async () => (await ultimaTroca())?.alvoOriginal?.nome === "Corvo", 12000)) !== null, JSON.stringify([(await ultimaTroca())?.alvoOriginal?.nome, m, await mana()]));
    await recusar(); await x.fim();
  }
  if (x.faz("substituir")) {
    await x.folego(); await atacarCom(n, mesa, "Sentinela", "Corvo", "Metralhadora", "Aumentar");
    const veio = await t(j, "magia-usurpacao").waitFor({ timeout: 25000 }).then(() => true, () => false);
    for (let v = 1; v <= 6 && veio && !(await reagiu(j, "sinaptica_usurpacao", true).count()); v++) { await rolar(j, "magia-usurpacao"); await esperarAte(async () => (await reagiu(j, "sinaptica_usurpacao").count()) >= v, 15000); await x.folego(); }
    const abrir = async () => { await t(j, "usurpacao-substituir").click({ timeout: 9000 }); await x.cartao(j).waitFor({ timeout: 20000 }); await j.waitForTimeout(500); }, ultimo = async () => (await admin.from("table_logs").select("type, payload").eq("campaign_id", campaignId).like("type", "attack_%").order("created_at", { ascending: false }).limit(1)).data![0] as { type: string; payload: { atacante: { nome: string }; alvoOriginal: { nome: string }; grupoId: string } };
    const casa0 = await x.casa("Sentinela"), longe = async () => { const c = await x.casa("Sentinela"); return Math.hypot(c.x - casa0.x, c.y - casa0.y); }, pa0 = (await x.parte("Sentinela")).paGasto, grupo = (await ultimo()).payload.grupoId;
    await x.foto("substituir-1"); await abrir(); await x.foto("substituir-2"); const nomes = await x.cartao(j).locator(".lg b").allInnerTexts();
    registrar("Y9 (as ações da máquina que cabem no PA)", ["Metralhadora", "Mirar", "Andar"].every((q) => nomes.includes(q)), JSON.stringify(nomes));
    await x.cartao(j).locator(".lg", { hasText: "Andar" }).click(); await j.waitForTimeout(300); const s = await x.meio(j, "Sentinela"); await j.mouse.move(s.x, s.y + 110); await j.waitForTimeout(300); await x.foto("substituir-andar"); await j.mouse.click(s.x, s.y + 110);
    const andou = await esperarAte(async () => (await longe()) > 1, 15000), linha = await t(j, "substituir-feito").waitFor({ timeout: 12000 }).then(() => true, () => false); await j.waitForTimeout(700); await x.foto("substituir-3");
    registrar("Y10 (Andar no lugar do ataque: anda sem gastar mais PA)", andou !== null && linha && (await ultimo()).type === "attack_cancelled" && (await x.parte("Sentinela")).paGasto === pa0, JSON.stringify([andou, linha, await longe(), pa0, (await x.parte("Sentinela")).paGasto, await t(j, "substituir-feito").innerText().catch(() => "")]));
    await t(j, "substituir-desfazer").click(); const voltou = await esperarAte(async () => (await longe()) < 0.4 && (await ultimo()).type === "attack_declared" && (await t(j, "usurpacao-substituir").count()) === 1, 20000); await x.foto("substituir-voltou");
    registrar("Y11 (desfeito: a máquina volta e o ataque espera de novo)", voltou !== null, JSON.stringify([voltou, await longe(), (await ultimo()).type]));
    await abrir(); await x.cartao(j).locator(".lg", { hasText: "Metralhadora" }).first().click(); await j.waitForTimeout(300); await x.clicar("Vigia");
    const outro = await esperarAte(async () => { const u = await ultimo(); return u.type === "attack_declared" && u.payload.grupoId !== grupo && u.payload.alvoOriginal.nome === "Vigia"; }, 25000); await j.waitForTimeout(1500); await x.foto("substituir-arma");
    registrar("Y12 (outra arma: a máquina ataca Vigia, sem mais PA)", outro !== null && (await x.parte("Sentinela")).paGasto === pa0, JSON.stringify([outro, (await ultimo()).payload.alvoOriginal.nome, (await x.parte("Sentinela")).paGasto]));
    await t(j, "substituir-desfazer").first().click({ timeout: 8000 }).catch(() => {}); const deVolta = await esperarAte(async () => (await t(j, "usurpacao-substituir").count()) === 1 && !(await x.efeitos("sinaptica_usurpacao")).some((e) => e.livre), 20000); await x.foto("substituir-arma-voltou");
    registrar("Y13 (desfeito com o ataque novo aberto: ele sai e o primeiro volta)", deVolta !== null, JSON.stringify([deVolta, (await x.efeitos("sinaptica_usurpacao")).map((e) => e.livre)]));
    if (deVolta !== null) { await abrir(); await x.cartao(j).locator(".lg", { hasText: "Mirar" }).click(); await j.waitForTimeout(300); await x.clicar("Bento"); const mirou = await esperarAte(async () => ((await admin.from("table_logs").select("payload").eq("campaign_id", campaignId).order("created_at", { ascending: false }).limit(8)).data ?? []).some((q) => JSON.stringify(q.payload).includes('"acao":"mirar"')), 20000); await j.waitForTimeout(900); await x.foto("substituir-mirar"); registrar("Y14 (Mirar no lugar do ataque)", mirou !== null, `${mirou}`); }
    await x.fim();
  }
  registrar("Y (nenhum erro nas páginas)", errosDePagina.length === 0, errosDePagina.slice(0, 4).join(" | ") || "nenhum");
}

const PARTES = { troca, cenas, defesas, armas, golpes, criticos, fila, visao, magias, reacoes, consequencias, escolhas, cognitiva3, sinaptica3, fluidez };
async function main() {
  const so = process.env.SO as keyof typeof PARTES | undefined;
  for (const parte of so ? [so] : (Object.keys(PARTES) as (keyof typeof PARTES)[])) {
    const browser = await chromium.launch({ headless: true, channel: "chromium", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
    let mesa: Mesa | null = null;
    try { mesa = await montarMesa(browser, parte); await PARTES[parte](mesa); }
    catch (e) {
      if (FOTOS) await Promise.all([mesa?.n.screenshot({ path: `${FOTOS}/erro-${parte}-n.png` }), mesa?.j.screenshot({ path: `${FOTOS}/erro-${parte}-j.png` })]).catch(() => {});
      console.error(mesa?.errosDePagina.slice(0, 5).join("\n") ?? "");
      throw e;
    } finally { await browser.close(); }
  }
}
main().catch((e) => { falhou++; console.error("\ncheck-vtt-animacoes FALHOU:\n", e instanceof Error ? e.message : e); }).finally(async () => {
  await limpar().catch(() => {});
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou > 0 ? 1 : 0);
});
