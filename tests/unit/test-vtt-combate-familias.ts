/**
 * As habilidades do Arsenal 1.5: o que se escolhe, a conta de cada uma, o que
 * fica depois do golpe e a cena que cada ataque gravado toca.
 * Uso: npx tsx tests/unit/test-vtt-combate-familias.ts
 */
import type { TableLogEntry } from "../../src/lib/table";
import { type CenaDeAtaque, type Desfecho, montarCena, posesDaCena } from "../../src/features/vtt/combate/animacao/motor";
import { cenaDaTroca, type Contexto } from "../../src/features/vtt/combate/animacao/roteiro";
import { objetoEntre } from "../../src/features/vtt/combate/cobertura";
import type { Character } from "../../src/lib/character";
import type { ItemContent } from "../../src/lib/character/inventory";
import { recarregar } from "../../src/features/vtt/combate/bolsa";
import { efeitoNovo, nomeDoEfeito, sinaisDosEfeitos, sobreASintonia } from "../../src/features/vtt/combate/efeitos";
import * as F from "../../src/features/vtt/combate/familias";
import { esquivouComFolga, lerTrocas, resistir } from "../../src/features/vtt/combate/troca";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const L = "armas_", BLUE = `${L}sk_24_blue_hawk_arco_composto`, OVERDRIVE = `${L}as_10_overdrive_pistola_pesada`, SPRAWL = `${L}bb_14_sprawl_espingarda`, SHIV = `${L}rv_4_shiv_faca`, GHOST = `${L}sw_9_ghostline_pistola_pesada`, REAPER = `${L}dl_21_reaper_submetralhadora`;

// ── O que se escolhe
const ids = (slug: string, longe = true) => F.escolhasDaArma(slug, longe).map((x) => x.id);
igual("cada arma só mostra o que ela tem", [ids(BLUE), ids(F.JAWBREAKER), ids(F.SLEDGE), ids(OVERDRIVE), ids("armas_pistola")], [["sobretensao_1", "sobretensao_2"], ["uppercut", "ariete"], ["martelo", "sismico"], [], []]);
igual("a Revenant só pergunta se fica quando é arremessada", [ids(SHIV), ids(SHIV, false)], [["fica"], []]);
igual("uma de cada grupo", F.escolhasValidas(F.JAWBREAKER, false, ["ariete", "uppercut", "varredura"]).map((x) => x.id), ["uppercut"]);
igual("marcar uma tira a outra do grupo, e marcar de novo solta", [F.alternar(BLUE, true, ["sobretensao_1"], "sobretensao_2"), F.alternar(BLUE, true, ["sobretensao_2"], "sobretensao_2")], [["sobretensao_2"], []]);
igual("o Impacto Sísmico é um cone de 3 m", F.coneDasEscolhas(F.escolhasValidas(F.SLEDGE, false, ["sismico"])), 3);

// ── A conta
const arma = (slug: string, danoBase = "1d8") => ({ slug, danoBase }), golpe = (slug: string, x: Partial<Parameters<typeof F.doGolpe>[0]> = {}) => F.doGolpe({ item: arma(slug), metros: 1, escolhas: [], mira: false, efeitos: [], de: "eu", alvo: "a", arma: "i1", ...x });
igual("a Sobretensão troca o dado", [F.dadoNoLugar(BLUE, 5, ["sobretensao_1"]), F.dadoNoLugar(BLUE, 5, ["sobretensao_2"]), F.dadoNoLugar(BLUE, 5)], ["1d10", "1d12", null]);
igual("a Overdrive acelera a partir de 10 m", [9, 10].map((m) => F.dadoNoLugar(OVERDRIVE, m)), [null, "1d12"]);
igual("a Wrecker a 30 m ignora 2 de MIT e dobra o dano na cobertura", [golpe(F.WRECKER, { metros: 30 }), golpe(F.WRECKER, { metros: 29 })].map((g) => [g.ignoraMit, g.dobraPd]), [[2, true], [null, false]]);
igual("as áreas têm dano próprio", [F.danoDaArea(["labareda"])?.dado, F.danoDaArea(["sismico"]), F.danoDaArea(["aberto"]), F.danoDaArea(undefined)], ["2d6", { dado: "1d6", tipo: "fisico", subtipo: "contundente" }, null, null]);
igual("só o Sísmico pede Resistir", [["sismico"], ["uppercut"]].map(F.soResiste), [true, false]);
igual("Resistir usa a melhor entre Vigor e Mobilidade", [resistir({ corpo: 2, vigor: 1, mobilidade: 3, incapaz: false }), resistir({ corpo: 2, vigor: 3, mobilidade: 3, incapaz: false }), resistir({ corpo: 2, vigor: 1, mobilidade: 0, incapaz: true })].map((l) => l.map((o) => [o.nome, o.parcelas.at(-1)?.nome, o.bonus])), [[["Resistir", "Mobilidade", 5]], [["Resistir", "Vigor", 5]], []]);

// ── Sintonia
const navalha = { id: "i1", nome: "Razor" }, s1 = F.sintonizar([], { id: "e1", de: "eu", alvo: "a", golpeou: "i1", fica: navalha })!;
igual("o primeiro acerto sintoniza", [s1.em, s1.arma?.id], ["a", "i1"]);
igual("contra o mesmo alvo, ressoa: +1d4", golpe(F.RAZOR, { efeitos: [s1] }).extras.map((e) => [e.nome, e.lados]), [["Ressonância", 4]]);
igual("contra outro, não", golpe(F.RAZOR, { efeitos: [s1], alvo: "b" }).extras, []);
igual("acertar o mesmo de novo não muda nada", F.sintonizar([s1], { id: "e2", de: "eu", alvo: "a", golpeou: "i1", fica: navalha }), null);
const s2 = F.sintonizar([s1], { id: "e2", de: "eu", alvo: "b", golpeou: "i1", fica: navalha })!;
igual("acertar outro passa a Sintonia e guarda a de antes, para o Desfazer", [s2.em, s2.antes?.map((e) => e.id)], ["b", ["e1"]]);
igual("a Guillotine gasta 3 de MIT quando ressoa", golpe(F.GUILLOTINE, { efeitos: [s1] }).gastaMit, 3);
const faca = (id: string, x: Partial<Parameters<typeof efeitoNovo>[0]> = {}) => efeitoNovo({ id, magia: "arma_sintonia", de: "eu", em: "a", vertente: 0, arma: { id, nome: "FL-1 Scizzors (Facas de Combate)" }, texto: "até acertar outra criatura", ...x });
igual("as duas facas do par são um sinal só, e o balão diz só o nome", sinaisDosEfeitos([faca("f1"), faca("f2")], 1).map((s) => [s.id, s.dica]), [["f1", "Alvo da Scizzors"]]);
igual("o selo diz de qual lâmina a pessoa é alvo, e o balão, o que ela faz", ["FL-1 Scizzors (Facas de Combate)", "FL-2 Razor (Facão)", "FL-3 Edgelord (Katana)", "FL-5 Guillotine (Lâmina Pesada)", "Outra (Faca)"].map((nome) => { const e = faca("f", { arma: { id: "f", nome } }); return [nomeDoEfeito(e), !!sobreASintonia(e)?.faz]; }), [["Alvo da Scizzors", true], ["Alvo da Razor", true], ["Alvo da Edgelord", true], ["Alvo da Guillotine", true], ["Alvo de Outra", false]]);
igual("a Sintonia de outra pessoa continua à parte", sinaisDosEfeitos([faca("f1"), faca("f2", { de: "b" })], 1).length, 2);

// ── Revenant
const peca = (id: string, q: number, r = 0) => ({ id, nome: "Shiv", para: { q, r } });
igual("só as três últimas, até 30 m", F.vinculadas([peca("a", 1), peca("b", 2), peca("c", 40), peca("d", 3), peca("e", 4)], () => true, { q: 0, r: 0 }).map((x) => x.id), ["b", "d", "e"]);
igual("volta em linha reta: só quem está no caminho", F.atravessam([peca("a", 6), peca("b", 0, 6)], { q: 0, r: 0 }, { q: 3, r: 0 }, 0.6).map((x) => x.id), ["a"]);

// ── Projéteis da Espectro e cargas da Motosserra
const espectro = (esferas: number) => efeitoNovo({ id: "f", magia: "arma_fantasma", de: "eu", em: "eu", vertente: 0, arma: { id: "p", nome: "Espectro" }, esferas });
igual("o turno que abre recupera 1 projétil", [F.projeteisDe([espectro(1)], "eu", true), F.projeteisDe([espectro(1)], "eu", false), F.projeteisDe([espectro(2)], "eu", false)], [{ p: 1 }, { p: 2 }, {}]);
igual("ninguém mais recupera por ele", F.recuperaFantasma([espectro(0)], "a").map((e) => e.esferas), [0]);
igual("a Motosserra nasce com 6 cargas, e só ela conta assim", [F.autonomiaDe({ itemSlug: F.MOTOSSERRA }), F.autonomiaDe({ itemSlug: F.MOTOSSERRA, municaoAtual: 2 }), F.autonomiaDe({ itemSlug: F.RUINA })], [6, 2, null]);
{
  const bolsa = (estado: string, mais = {}) => ({ inventario: [{ id: "m", itemSlug: F.MOTOSSERRA, itemNome: "Motosserra", quantidade: 1, estado: "empunhado", municaoAtual: 1 }, { id: "b", itemSlug: "ferramentas_e_utilidades_bateria_runica", itemNome: "Bateria rúnica", quantidade: 1, estado, ...mais }] }) as unknown as Character;
  const r = (c: Character) => { const x = recarregar(c, "m", { slug: F.MOTOSSERRA } as ItemContent, []); return x && [x.pa, x.ficha.inventario!.map((i) => i.municaoAtual ?? i.cargasAtual ?? null)]; };
  igual("1 carga da Bateria devolve as 6; do Acesso Rápido 1 PA, da Mochila 2", [r(bolsa("acesso_rapido")), r(bolsa("mochila", { cargasAtual: 2 }))], [[1, [6, 2]], [2, [6, 1]]]);
  igual("a última carga acaba com a Bateria, e sem ela não recarrega", [r(bolsa("mochila", { cargasAtual: 1 })), r(bolsa("mochila", { cargasAtual: 0 }))], [[2, [6]], null]);
}

// ── O objeto destruído não protege mais ninguém
const caixa = { id: "o", nome: "Caixa", pontos: [{ q: 2, r: 0 }], pd: 5, grande: false, grau: 1 as const };
igual("a 0 PD, sai do caminho", [objetoEntre({ q: 0, r: 0 }, { q: 4, r: 0 }, [caixa])?.id, objetoEntre({ q: 0, r: 0 }, { q: 4, r: 0 }, [{ ...caixa, pd: 0 }])?.id ?? null], ["o", null]);

// ── Do golpe gravado à cena
const quem = (id: string, pn = true) => ({ tokenId: id, characterId: null, nome: id, pn }), lugar = (q: number, r = 0) => ({ centro: { q, r }, raio: 0.45, visto: true });
const ONDE: [string, ReturnType<typeof lugar>][] = [["eu", lugar(0)], ["a", lugar(4)], ["b", lugar(4, 2)], ["perto", lugar(1)], ["dois", lugar(2)]];
const ctx = (mais: Partial<Contexto> = {}): Contexto => ({ mapa: new Map(ONDE), objetos: [], paredes: [], antes: () => null, ...mais });
type P = Record<string, unknown>;
let n = 0;
/** Um golpe já resolvido em cada um destes alvos. */
function cena(slug: string, x: { alvos?: P[]; p?: P; c?: Partial<Contexto> } = {}): CenaDeAtaque | null {
  const g = `g${++n}`, alvos = x.alvos ?? [{}];
  const logs = alvos.map((a, i) => ({ id: `l${n}-${i}`, campaign_id: "c", character_id: null, type: "attack_damage_applied", visibility: "public", created_at: new Date(1e6 + n * 1000 + i).toISOString(), payload: {
    troca: true, sceneId: "s", workflowId: `${g}w${i}`, grupoId: g, grupoIndice: i, grupoTamanho: alvos.length, atacante: quem("eu", false), alvoOriginal: quem("a"), armaNome: "x", corpoACorpo: false, dadosAtaque: [8], dadoNormal: 8, parcelasAtaque: [], ajustesAtaque: [], totalAtaque: 11,
    dadoSobrecarga: null, sobrecarga: null, disparos: 1, danoFormula: "1d8", defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [4], totalDefesa: 6, margem: 5, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], regiao: "tronco", dano: 5, danoAplicado: true, armaUsada: { slug, subtipo: null, modo: null, propriedades: [] }, ...x.p, ...a,
  } }) as unknown as TableLogEntry);
  const t = lerTrocas(logs.reverse(), "s")[0];
  return t ? cenaDaTroca(t, ctx(x.c)) : null;
}
const com = (...escolhas: string[]) => ({ habilidade: { escolhas } }), familia = (slug: string, x?: Parameters<typeof cena>[1]) => cena(slug, x)?.familia?.nome ?? null, junto = { corpoACorpo: true, alvoOriginal: quem("perto") };
igual("sem habilidade à vista, vale a cena comum", [familia("armas_pistola"), familia(F.RAZOR, { p: junto }), familia(REAPER), familia(OVERDRIVE)], [null, null, null, null]);
const TODAS: [string, string, Parameters<typeof cena>[1]?][] = [
  ["sintonia", F.RAZOR, { p: { ...junto, habilidade: { escolhas: [], sintoniza: navalha } } }], ["revenant", SHIV], ["chamada", SHIV, { p: { habilidade: { escolhas: [], chamada: [{ q: 8, r: 0 }] } } }], ["striker", BLUE, { p: com("sobretensao_1") }],
  ["serpentina", GHOST, { alvos: [{}, { alvoOriginal: quem("b"), habilidade: { escolhas: [], desvioDe: "w0" } }] }], ["aftershock", OVERDRIVE, { p: { habilidade: { escolhas: [], acelera: true } } }],
  ["deadlock", REAPER, { p: { disparos: 3 } }], ["aberto", SPRAWL, { p: com("aberto"), alvos: [{}, { alvoOriginal: quem("b") }] }], ["concentrado", SPRAWL], ["punho", F.OVERREACH, { p: { corpoACorpo: true, alvoOriginal: quem("dois") } }],
  ["varredura", F.OVERREACH, { p: { corpoACorpo: true, ...com("varredura") }, alvos: [{ alvoOriginal: quem("dois") }, { alvoOriginal: quem("perto") }] }], ["uppercut", F.JAWBREAKER, { p: { ...junto, ...com("uppercut") } }], ["ariete", F.JAWBREAKER, { p: { ...junto, ...com("ariete") } }],
  ["martelo", F.SLEDGE, { p: { ...junto, ...com("martelo") } }], ["sismico", F.SLEDGE, { p: com("sismico"), alvos: [{ alvoOriginal: quem("dois") }, { alvoOriginal: quem("perto") }] }], ["feixe", F.FEIXE, { p: com("feixe") }], ["disruptor", "armas_disruptor"], ["voltaica", F.ARCO_VOLTAICO, { p: { disparos: 3 } }],
  ["neurochoque", F.VOLTAICA, { p: com("neurochoque") }], ["vibora", F.VIBORA, { p: junto }], ["espectro", F.ESPECTRO], ["brasa", F.BRASA, { p: { ...junto, habilidade: { escolhas: [], acesa: true } } }], ["labareda", F.BRASA, { p: com("labareda") }], ["voragem", F.VORAGEM, { p: junto, c: { cargas: () => 2 } }],
  ["fulminante", F.FULMINANTE, { p: junto }], ["vigilia", F.VIGILIA, { p: com("pulso"), c: { pulso: () => [{ q: 5, r: 1 }] } }], ["sombra", F.SOMBRA], ["ruina", F.RUINA, { p: junto }],
];
igual("cada habilidade gravada toca a própria cena", TODAS.map(([, slug, x]) => familia(slug, x)), TODAS.map(([f]) => f));
igual("golpe comum da Overreach ao lado não estica o braço", familia(F.OVERREACH, { p: junto }), null);
igual("a flecha especial leva a cena dela", familia(BLUE, { p: { armaUsada: { slug: BLUE, subtipo: "arco", modo: null, propriedades: [], flecha: "armas_arpao" } } }), null);
const cobra = cena(GHOST, TODAS.find(([f]) => f === "serpentina")![2])!;
const besta = { slug: F.SOMBRA, subtipo: null, modo: null, propriedades: [] }, velado = { p: { armaUsada: { ...besta, slug: F.VELADA } } };
igual("sem o registro à parte, o Disparo Velado só mostra o ferimento", [cena(F.SOMBRA, velado)!.familia, cena(F.SOMBRA, { ...velado, c: { velada: () => besta } })!.familia], [{ nome: "sombra", velado: true }, { nome: "sombra" }]);
igual("o segundo impacto da Serpentina sai do primeiro alvo", cobra.linhas.map((l) => [l.alvo.id, l.vemDe?.id ?? null]), [["a", null], ["b", "a"]]);
igual("o Caído do Uppercut e do Sísmico segue a faixa", [["uppercut", 5], ["uppercut", 1], ["sismico", 5], ["ariete", 5]].map(([e, margem]) => cena(F.JAWBREAKER, { p: { ...junto, margem, ...com(e as string) } })!.linhas[0].fica?.slug ?? null), ["caido", null, "caido", null]);
igual("quem só pode Resistir não ganha a esquiva crítica", ["Esquivar", "Resistir"].map((defesaNome) => { const c = { defesaNome, acertou: false, margem: -9, regioesPermitidas: [], usouReacao: true }; return [cena(F.SLEDGE, { p: { ...com("sismico"), ...c } })!.linhas[0].rotulo?.texto, esquivouComFolga({ defesa: { tipo: "esquivar", nome: defesaNome }, fase: "fim", margem: -9 } as never)]; }), [["Esquivou", true], ["Resistiu", false]]);

// Toda cena monta, acaba e não quebra, seja qual for o desfecho.
// Rajada dividida: cada desvio sai de quem aquele disparo acertou.
const dividida = cena(F.SPIRAL, { alvos: [{}, { alvoOriginal: quem("b") }, { alvoOriginal: quem("dois"), habilidade: { escolhas: [], desvioDe: "g", origens: [{ tokenId: "b", disparos: 1 }] } }] })!;
igual("na Rajada dividida, o desvio sai de quem o disparo acertou", dividida.linhas.map((l) => [l.alvo.id, l.vemDe?.id ?? null]), [["a", null], ["b", null], ["dois", "b"]]);
const FINS: Desfecho[] = ["acerta", "erra", "esquiva", "bloqueia", "apara", "cobre", "desvia"], quebras: string[] = [];
for (const [nome, slug, x] of TODAS) for (const fim of FINS) {
  const base = cena(slug, x)!, c: CenaDeAtaque = { ...base, linhas: base.linhas.map((l) => ({ ...l, fim, cobertura: fim === "cobre" ? { ponto: { x: l.alvo.em.x - 1, y: l.alvo.em.y }, objeto: null } : null })) };
  try {
    const m = montarCena(c);
    if (!(Number.isFinite(m.fim) && m.fim < 8 && m.inicio <= 0)) quebras.push(`${nome}/${fim}: acaba em ${m.fim}`);
    for (let s = -0.5; s < 3; s += 0.07) for (const p of posesDaCena(m, s).corpos.values()) if (![p.dx, p.dy, p.esc].every(Number.isFinite)) { quebras.push(`${nome}/${fim}: pose em ${s}`); break; }
  } catch (e) { quebras.push(`${nome}/${fim}: ${(e as Error).message}`); }
}
igual(`${TODAS.length} cenas nos ${FINS.length} desfechos`, quebras, []);
const efeitoSolto = efeitoNovo({ id: "x", magia: "arma_rastreadora", de: "eu", em: "a", vertente: 0 });
igual("a Marca Rastreadora é de quem atirou", [F.rastreadoPor([efeitoSolto], "eu")?.em, F.rastreadoPor([efeitoSolto], "a")], ["a", null]);

console.log(falhas ? `${falhas} de ${total} falharam.` : `${total} ok.`);
process.exit(falhas ? 1 : 0);
