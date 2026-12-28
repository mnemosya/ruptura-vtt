/**
 * Cada arma com a sua cena: a tabela cobre o catálogo, o registro chega a ela
 * e nenhuma cena deixa corpo, traço ou número fora do lugar.
 * Uso: npx tsx tests/unit/test-vtt-combate-armas.ts
 */
import { readFileSync } from "node:fs";
import type { TableLogEntry } from "../../src/lib/table";
import { categoriaDe, cenaDaArma, DE_LONGE, DE_PERTO, NA_DEFESA, pecaDe } from "../../src/features/vtt/combate/animacao/armas";
import { type CenaDeArma, FOGO, naMaoDe, NA_MAO, NO_CAMINHO } from "../../src/features/vtt/combate/animacao/cenas";
import { PECAS } from "../../src/features/vtt/combate/animacao/figuras";
import { type CenaDeAtaque, type CenaMontada, type Desfecho, montarCena, posesDaCena, RT } from "../../src/features/vtt/combate/animacao/motor";
import { criarFila } from "../../src/features/vtt/combate/animacao/relogio";
import { cenaDaTroca, type Contexto } from "../../src/features/vtt/combate/animacao/roteiro";
import { caixaDaCena, pintarCena, pintarChao, type Vista } from "../../src/features/vtt/combate/animacao/traco";
import { type ArmaUsada, DESARMADO, lerTrocas } from "../../src/features/vtt/combate/troca";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const usada = (slug: string, subtipo: string | null = null): ArmaUsada => ({ slug, subtipo, modo: null, propriedades: [] });

// ── O catálogo inteiro tem cena
interface Item { slug: string; nome: string; categoria: string; subtipo: string | null; estatisticas: unknown }
const doArquivo = (f: string) => (JSON.parse(readFileSync(f, "utf8")) as { itens: Item[] }).itens.filter((i) => i.categoria === "arma");
// O Arsenal 1.5 vale; as retiradas seguem com cena, porque há ataques gravados com elas.
const novas = doArquivo("content/v15/db_arsenal_v1_5.json"), armas = [...novas, ...doArquivo("content/v12/db_mercado_itens_v1_2.json").filter((a) => !novas.some((n) => n.slug === a.slug))], slugs = new Set([...armas.map((a) => a.slug), DESARMADO]);
const naTabela = (a: Item) => DE_PERTO.has(a.slug) || DE_LONGE.has(a.slug), soCategoria = armas.filter((a) => !naTabela(a));
igual(`as ${armas.length} armas do catálogo têm cena ou categoria`, armas.length > 50 && armas.filter((a) => !naTabela(a) && !categoriaDe(a.subtipo)).map((a) => a.nome), []);
console.log(`     só a da categoria: ${soCategoria.map((a) => a.nome).join(", ")}`);
igual("e a tabela só tem o que está no catálogo", [...DE_PERTO.keys(), ...DE_LONGE.keys(), ...NA_DEFESA.keys()].filter((s) => !slugs.has(s)), []);
igual("corpo a corpo e disparo não se confundem", armas.filter((a) => /FOGO|ENERGIA/.test(a.subtipo ?? "") && DE_PERTO.has(a.slug)).map((a) => a.nome), []);
igual("os nomes de categoria do banco e do content/", ["ARMAS BRANCAS", "ARMAS CORPO A CORPO", "corpo_a_corpo", "ARMAS DE ARREMESSO E DISPARO", "arremesso_disparo", "ARMAS DE DISPARO", "ARMAS DE FOGO", "ARMAS DE ENERGIA", "EXPLOSIVOS", null].map(categoriaDe), ["branca", "branca", "branca", "arremesso", "arremesso", "disparo", "fogo", "energia", null, null]);
igual("o identificador manda, não o nome", [cenaDaArma(usada("armas_bastao"), true), pecaDe(usada("armas_bastao")), pecaDe(usada("armas_espada_curta"))], ["marreta", "taco", "facao"]);
igual("a faca na mão e arremessada", [cenaDaArma(usada("armas_armas_corpo_a_corpo_faca"), true), cenaDaArma(usada("armas_armas_corpo_a_corpo_faca"), false)], ["estocada", "faca"]);
igual("desarmado", [cenaDaArma(usada(DESARMADO), true), pecaDe(usada(DESARMADO))], ["soco", "manopla"]);
igual("uma arma nova toca a da categoria", [cenaDaArma(usada("nova", "ARMAS DE FOGO"), false), cenaDaArma(usada("nova", "ARMAS DE ENERGIA"), false), cenaDaArma(usada("nova", "ARMAS BRANCAS"), true)], ["pesada", "feixe", "corte"]);
igual("quem tem Aparar tem figura na defesa", armas.filter((a) => /aparar/i.test(JSON.stringify(a.estatisticas)) && !pecaDe(usada(a.slug, a.subtipo))).map((a) => a.nome), []);

// ── Do registro à cena
let k = 0;
const mara = { tokenId: "m", characterId: "cm", nome: "Mara", pn: false }, vosek = { tokenId: "v", characterId: "cv", nome: "Vosek", pn: true };
const ler = (p: Record<string, unknown>) => lerTrocas([{ id: `t${++k}`, campaign_id: "c", character_id: null, type: "attack_defended", visibility: "public", created_at: new Date(1e6 + k * 1000).toISOString(), payload: {
  troca: true, sceneId: "s", workflowId: "w1", grupoId: "g1", grupoIndice: 0, grupoTamanho: 1, atacante: mara, alvoOriginal: vosek, armaNome: "Arma", corpoACorpo: false, dadosAtaque: [8], dadoNormal: 8, parcelasAtaque: [], ajustesAtaque: [], totalAtaque: 11,
  dadoSobrecarga: null, sobrecarga: null, disparos: 1, danoFormula: "1d8", paGasto: 2, defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [4], totalDefesa: 6, margem: 5, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], usouReacao: true, ...p,
} } as unknown as TableLogEntry], "s")[0];
const mesa: Contexto = { mapa: new Map([["m", { centro: { q: 0, r: 0 }, raio: RT, visto: true }], ["v", { centro: { q: 1, r: 0 }, raio: RT, visto: true }]]), objetos: [], paredes: [], antes: () => null };
const cena = (p: Record<string, unknown>) => { const c = cenaDaTroca(ler(p), mesa)!; return [c.arma, c.linhas[0].fim, c.linhas[0].apara]; };
const aparou = { corpoACorpo: true, defesaTipo: "aparar", acertou: false, margem: -2, regioesPermitidas: [] };
igual("a arma gravada toca a sua cena", cena({ armaUsada: usada("armas_revolver", "ARMAS DE FOGO") }), ["revolver", "acerta", null]);
igual("ataque antigo toca o traço comum", cena({}), [null, "acerta", null]);
igual("na defesa, a arma de quem apara", cena({ ...aparou, armaUsada: usada("armas_machado_de_guerra"), armaDaDefesa: usada("armas_tonfa") }), ["corte", "apara", "tonfa"]);
igual("e sem ela, a lâmina de antes", cena({ ...aparou, armaUsada: usada("armas_machado_de_guerra") }), ["corte", "apara", null]);

// ── A tela de mentira: mede até onde o traço foi e com que força, e recusa número quebrado
function telaQueMede() {
  type M = [number, number, number, number, number, number];
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, forte: 0, defeito: "", abertos: 0 };
  let e = { m: [1, 0, 0, 1, 0, 0] as M, globalAlpha: 1, strokeStyle: "" as unknown, fillStyle: "" as unknown, lineWidth: 1, lineCap: "", lineJoin: "", shadowBlur: 0, shadowColor: "" }, pontos: number[][] = [];
  const pilha: typeof e[] = [], certo = (onde: string, ...ns: number[]) => { if (!ns.every(Number.isFinite)) r.defeito ||= `${onde}(${ns})`; };
  const vezes = ([A, B, C, D, E, F]: M) => { const [a, b, c, d, x, y] = e.m; e.m = [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + x, b * E + d * F + y]; };
  const por = (x: number, y: number, raio = 0) => { const [a, b, c, d, f, h] = e.m; pontos.push([a * x + c * y + f, b * x + d * y + h, raio * Math.hypot(a, b)]); };
  const alfaDe = (c: unknown): number => { if (typeof c === "object" && c && "cores" in c) return Math.max(0, ...(c as { cores: unknown[] }).cores.map(alfaDe)); const t = String(c); if (/NaN|undefined|null|Infinity/.test(t)) r.defeito ||= `cor ${t}`; const p = /^rgba\((.+)\)$/.exec(t)?.[1].split(","); return p ? Number(p[3]) : 1; };
  const pinta = (tinta: unknown, folga: number) => {
    const alfa = alfaDe(tinta) * e.globalAlpha;
    certo("alfa", alfa, e.lineWidth);
    if (alfa < 0.004) return;
    r.forte = Math.max(r.forte, alfa);
    for (const [x, y, raio] of pontos) { const f = raio + folga + e.shadowBlur / 2; r.x0 = Math.min(r.x0, x - f); r.y0 = Math.min(r.y0, y - f); r.x1 = Math.max(r.x1, x + f); r.y1 = Math.max(r.y1, y + f); }
  };
  const degrade = (...raios: number[]) => { if (raios.some((n) => n < 0)) r.defeito ||= `degradê ${raios}`; const cores: unknown[] = []; return { cores, addColorStop(a: number, c: string) { if (!(a >= 0 && a <= 1)) r.defeito ||= `parada ${a}`; cores.push(c); } }; };
  const g = {
    save() { pilha.push({ ...e }); r.abertos++; }, restore() { e = pilha.pop() ?? e; r.abertos--; }, translate(x: number, y: number) { certo("translate", x, y); vezes([1, 0, 0, 1, x, y]); }, rotate(a: number) { certo("rotate", a); vezes([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); }, scale(x: number, y: number) { certo("scale", x, y); vezes([x, 0, 0, y, 0, 0]); },
    beginPath() { pontos = []; }, closePath() {}, clip() {}, moveTo(x: number, y: number) { certo("moveTo", x, y); por(x, y); }, lineTo(x: number, y: number) { certo("lineTo", x, y); por(x, y); }, quadraticCurveTo(a: number, b: number, x: number, y: number) { certo("curva", a, b, x, y); por(a, b); por(x, y); },
    arc(x: number, y: number, raio: number, a: number, b: number) { certo("arc", x, y, raio, a, b); if (raio < 0) r.defeito ||= `raio ${raio}`; por(x, y, raio); }, ellipse(x: number, y: number, rx: number, ry: number, ...z: number[]) { certo("ellipse", x, y, rx, ry, ...z); if (rx < 0 || ry < 0) r.defeito ||= `raio ${rx} ${ry}`; por(x, y, Math.max(rx, ry)); },
    rect(x: number, y: number, l: number, a: number) { certo("rect", x, y, l, a); por(x, y); por(x + l, y); por(x, y + a); por(x + l, y + a); }, roundRect(x: number, y: number, l: number, a: number) { g.rect(x, y, l, a); }, fillRect(x: number, y: number, l: number, a: number) { pontos = []; g.rect(x, y, l, a); pinta(e.fillStyle, 0); },
    stroke() { pinta(e.strokeStyle, e.lineWidth / 2 * Math.hypot(e.m[0], e.m[1])); }, fill() { pinta(e.fillStyle, 0); }, setLineDash() {},
    createLinearGradient(...n: number[]) { certo("linear", ...n); return degrade(); }, createRadialGradient(...n: number[]) { certo("radial", ...n); return degrade(n[2], n[5]); },
  };
  for (const c of ["globalAlpha", "strokeStyle", "fillStyle", "lineWidth", "lineCap", "lineJoin", "shadowBlur", "shadowColor"] as const) Object.defineProperty(g, c, { get: () => e[c], set: (v) => { (e as Record<string, unknown>)[c] = v; } });
  return { g: g as unknown as CanvasRenderingContext2D, r };
}

// ── Toda cena, em todo desfecho e a toda distância
const TODAS = [...Object.keys(FOGO), ...Object.keys(NO_CAMINHO), ...Object.keys(NA_MAO), "corte"] as CenaDeArma[], FINS: Desfecho[] = ["acerta", "bloqueia", "erra", "esquiva", "apara", "cobre"], figuras = Object.keys(PECAS) as (keyof typeof PECAS)[];
const ruins: Record<string, string[]> = { numero: [], volta: [], pulo: [], caixa: [], sobra: [], ordem: [] };
let cenas = 0;
const anotar = (onde: string, c: CenaDeAtaque, m: CenaMontada, extra = "") => { if (ruins[onde].length < 4) ruins[onde].push(`${c.arma} ${c.linhas[0].fim} a ${c.linhas[0].alvo.em.x} m, ${c.linhas[0].disparos}×, ${c.linhas.length} alvo(s)${extra ? `: ${extra}` : ""}`); };
const VEZES = [[1, false], [3, false], [2, true]] as const, QUADROS = 14;
for (const arma of TODAS) for (const fim of FINS) for (const d of fim === "acerta" ? [0.6, 1, 6, 40] : [1, 6]) for (const [disparos, dois] of fim === "acerta" ? VEZES : VEZES.slice(0, 2)) {
  const golpe = arma === "corte" || !!naMaoDe(arma);
  if ((golpe && (d > 6 || disparos > 2)) || (!golpe && fim === "apara")) continue;
  const linha = (id: string, x: number, y: number, raio: number) => ({ alvo: { id, em: { x, y }, raio }, fim, disparos: golpe ? 1 : disparos, lado: 1 as const, rotulo: null, cobertura: fim === "cobre" ? { ponto: { x: x / 2, y: y / 2 }, objeto: null } : null, apara: figuras[cenas % figuras.length] });
  const c: CenaDeAtaque = { id: "c", golpe, arma, de: { id: "a", em: { x: 0, y: 0 }, raio: RT }, linhas: [linha("b", d, 0, RT), ...(dois ? [linha("x", d * 0.7, d * 0.7, RT * 2)] : [])] }, m = montarCena(c);
  cenas++;
  if (!(m.inicio <= 0 && m.linhas.every((l) => l.tiros.every((h) => h.t1 >= h.t0 && h.t1 <= m.assenta)) && m.assenta <= m.limpo + 1e-9 && m.quieto >= m.inicio && m.quieto < m.limpo)) anotar("ordem", c, m, `${m.inicio} ${m.quieto} ${m.assenta} ${m.limpo}`);
  const corpos = (s: number) => [...posesDaCena(m, s).corpos].flatMap(([, p]) => [p.dx, p.dy, p.esc - 1, p.tinta, p.anel]);
  if ([m.inicio, m.assenta].some((s) => corpos(s).some((n) => !(Math.abs(n) <= 0.004)))) anotar("volta", c, m);
  let antes: ReturnType<typeof posesDaCena>["corpos"] | null = null;
  for (let s = m.inicio; s < m.assenta; s += 1 / 240) {
    const { corpos: agora } = posesDaCena(m, s);
    // O mais rápido das pranchetas é o bote da motosserra, no instante do golpe.
    for (const [id, p] of agora) { const q = antes?.get(id); if (q && !(Math.hypot(p.dx - q.dx, p.dy - q.dy) < 0.09)) { anotar("pulo", c, m, `${id} em ${s.toFixed(3)}: ${Math.hypot(p.dx - q.dx, p.dy - q.dy).toFixed(3)} m`); break; } }
    antes = agora;
  }
  const px = [12, 64, 150][cenas % 3], v: Vista = { k: px, P: (p) => [300 + p.x * px, 200 + p.y * px], dpr: 2 }, caixa = caixaDaCena(m, v);
  for (let i = 0; i <= QUADROS; i++) {
    const s = i === QUADROS ? m.limpo - 0.004 : m.inicio + (m.limpo - m.inicio) * Math.pow(i / QUADROS, 1.6), { g, r } = telaQueMede();
    pintarCena(g, m, s, v); pintarChao(g, m, s, v);
    if (r.defeito || r.abertos) anotar("numero", c, m, `${r.defeito} em ${s.toFixed(3)}`);
    if (r.x0 < caixa.x || r.y0 < caixa.y || r.x1 > caixa.x + caixa.l || r.y1 > caixa.y + caixa.a) anotar("caixa", c, m, `em ${s.toFixed(3)}, ${px} px/m, sobra ${[caixa.x - r.x0, caixa.y - r.y0, r.x1 - caixa.x - caixa.l, r.y1 - caixa.y - caixa.a].map((n) => Math.round(n))}`);
    if (((i === 0 && m.inicio < 0) || i === QUADROS) && r.forte > 0.12) anotar("sobra", c, m, `${r.forte.toFixed(2)} em ${s.toFixed(3)}`);
  }
}
igual(`${cenas} cenas: os tempos em ordem`, ruins.ordem, []);
igual("todos parados no começo e de volta no fim", ruins.volta, []);
igual("ninguém salta de um quadro para o outro", ruins.pulo, []);
igual("nenhum número quebrado", ruins.numero, []);
igual("o traço cabe na parte da tela que se limpa", ruins.caixa, []);
igual("o preparo começa do nada e a cena acaba sem corte seco", ruins.sobra, []);

// ── A vez de cada uma, com o preparo antes do disparo
const ataque = (id: string, arma: CenaDeArma, de: string, em: string) => montarCena({ id, golpe: !!naMaoDe(arma), arma, de: { id: de, em: { x: 0, y: 0 }, raio: RT }, linhas: [{ alvo: { id: em, em: { x: 4, y: 0 }, raio: RT }, fim: "acerta", disparos: 1, lado: 1, rotulo: null }] });
{
  const f = criarFila(), mira = ataque("1", "precisao", "a", "b"), no = (t: number) => Number(f.noAr(t)[0].s.toFixed(4));
  f.por(mira, 0);
  igual("a mira vem antes do tiro, sem pular o começo", [no(0), no(-mira.inicio)], [mira.inicio, 0]);
}
{
  const f = criarFila(), crava = ataque("1", "machadinha", "a", "b");
  f.por(crava, 0); f.por(ataque("2", "revolver", "c", "b"), 0.1);
  igual("a machadinha cravada não segura a fila", [f.noAr(crava.assenta - crava.inicio - 0.01).length, f.noAr(crava.assenta - crava.inicio + 0.01).length, crava.limpo > crava.assenta + 1], [1, 2, true]);
  f.tirar("1");
  igual("e some com o ataque desfeito", f.noAr(crava.assenta - crava.inicio + 0.05).map((x) => x.m.cena.id), ["2"]);
}

console.log(falhas ? `\n${falhas} de ${total} falharam` : `\n${total} de ${total} ok`);
process.exit(falhas ? 1 : 0);
