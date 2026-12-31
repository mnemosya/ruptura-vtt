/** Ações menores, Sacar, Recarregar e armas leves: as regras puras. */
import assert from "node:assert/strict";
import { ehLeve, motivoSemRecarga, paDeSacar, recarregar, sacarNaFicha, trocaDeMao } from "../../src/features/vtt/combate/bolsa";
import { aplicarComando, comecarCombate, receberDaFicha } from "../../src/features/vtt/combate/modelo";
import { desfazerRecarga, itensMexidos, refazerRecarga, type ReciboDeRecarga } from "../../src/features/vtt/combate/recarga";
import { trilhaDeJson, trilhaParaJson } from "../../src/features/vtt/combate/serializacao";
import { ESTADO_LIMPO, marcaNova, type EstadoDoCorpo } from "../../src/features/vtt/combate/estado";
import {
  ESCAPA_LIVRE, NA_CENA, ajustesDaProva, comODado, conseguiu, dadosDoEstrangular, faseDaProva, fimDe, lerProvas, margemDe, metrosDaFalha, paDeEscapar, pontoEm, provaEspera, quemEscolheODado, recuo, semODado, semResposta, textoDaProva, type Prova, type Rival,
} from "../../src/features/vtt/combate/prova";
import { metrosEntre } from "../../src/features/vtt/combate/area";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log(`ok - ${nome}`); };
const quem = (tokenId: string, pn = false) => ({ tokenId, characterId: null, nome: tokenId, pn });
const rival = (id: string, total: number | null, x: Partial<Rival> = {}): Rival => ({ quem: quem(id, true), resposta: "esquivar", dado: 5, parcelas: [], total, respondeu: true, reacao: true, ...x });
const prova = (x: Partial<Prova>): Prova => ({
  id: "p", passo: 0, sceneId: "s", rodada: 1, acao: "mirar", de: quem("a"), para: quem("b", true), nome: "", dado: 5, parcelas: [], total: 10, cd: null, rivais: [], item: null, caminho: null, muda: NA_CENA,
  custo: { pa: 1, abriu: false, mov: null }, liberada: false, dados: [], fim: null, cancelada: false, desfeita: false, ...x,
});
const estado = (x: Partial<EstadoDoCorpo> = {}): EstadoDoCorpo => ({ ...ESTADO_LIMPO, ...x });

teste("contra a CD: o narrador escolhe, o empate passa e o crítico dobra a Mira", () => {
  assert.equal(faseDaProva(prova({})), "cd");
  assert.equal(conseguiu(prova({ cd: 10 })), true);
  assert.equal(conseguiu(prova({ cd: 11 })), false);
  assert.equal(fimDe(prova({ cd: 9 })).bonus, 1);
  assert.equal(fimDe(prova({ cd: 4, total: 11 })).bonus, 2);
});
teste("contra alguém: espera a resposta, depois o narrador libera", () => {
  const p = prova({ acao: "empurrar", rivais: [rival("b", null, { respondeu: false })] });
  assert.equal(faseDaProva(p), "resposta");
  const r = { ...p, rivais: [rival("b", 6)] };
  assert.equal(faseDaProva(r), "liberar");
  assert.equal(margemDe(r), 4);
  assert.equal(faseDaProva({ ...r, liberada: true }), "aplicar");
  assert.equal(fimDe(r).metros, 4);
  assert.deepEqual([recuo(0), recuo(2), recuo(3), recuo(9)], [1, 1, 3, 5]);
});
teste("contra quem não responde: CD 4, e o narrador muda", () => {
  const p = prova({ acao: "empurrar", rivais: [rival("b", null, { resposta: null, dado: null })] });
  assert.deepEqual([semResposta(p), faseDaProva(p)], [true, "liberar"]);
  assert.deepEqual([null, 9, 0, -3].map((cd) => margemDe({ ...p, cd })), [6, 1, 10, 13]);
  assert.equal(conseguiu({ ...p, cd: 30 }), true);
  assert.equal(margemDe({ ...p, cd: 30, rivais: [rival("b", 6)] }), 4);
  assert.deepEqual([semResposta({ ...p, rivais: [rival("b", 6)] }), semResposta({ ...p, acao: "esconder" }), semResposta(prova({}))], [false, false, false]);
});
const par = (dado: number, estado: "pendente" | "normal" | "usada" = "pendente") => ({ sobrecarga: { dado, estado } });
const escolhe = (p: Prova) => quemEscolheODado(p)?.tokenId ?? null;
teste("Dado de Sobrecarga: a escolha vem com o resultado à vista e antes de valer", () => {
  const p = prova({ acao: "agarrar", dado: 2, total: 5, ...par(9), rivais: [rival("b", 8)] });
  assert.equal(faseDaProva(p), "liberar");
  const q = { ...p, liberada: true };
  assert.deepEqual([faseDaProva(q), escolhe(q), conseguiu(q)], ["sobrecarga", "a", false]);
  const usou = comODado(q, "a");
  assert.deepEqual([usou.dado, usou.total, margemDe(usou), usou.sobrecarga!.estado, faseDaProva(usou)], [9, 12, 4, "usada", "aplicar"]);
  const ficou = semODado(q, "a");
  assert.deepEqual([ficou.total, faseDaProva(ficou), conseguiu(ficou)], [5, "aplicar", false]);
});
teste("Dado de Sobrecarga: só pergunta quando a troca muda alguma coisa", () => {
  const p = prova({ acao: "agarrar", dado: 5, total: 5, liberada: true, rivais: [rival("b", 20)] });
  assert.deepEqual([4, 5].map((d) => escolhe({ ...p, ...par(d) })), [null, null]);
  assert.equal(escolhe({ ...p, ...par(9, "normal") }), null);
  assert.equal(faseDaProva(prova({ cd: 10, liberada: true })), "aplicar");
  assert.equal(escolhe({ ...p, ...par(10), engasgou: true }), null);
});
teste("Dado de Sobrecarga: quem agiu decide primeiro, depois quem respondeu", () => {
  const p = prova({ acao: "agarrar", dado: 5, total: 10, ...par(6), liberada: true, rivais: [rival("b", 8, { dado: 3, ...par(10) })] });
  assert.equal(escolhe(p), "a");
  const a = semODado(p, "a");
  assert.equal(escolhe(a), "b");
  const b = comODado(a, "b");
  assert.deepEqual([b.rivais[0].total, conseguiu(b), faseDaProva(b), escolhe(b)], [15, false, "aplicar", null]);
  assert.equal(escolhe({ ...p, rivais: [rival("b", 8, { dado: 3, ...par(10, "usada") })] }), null);
});
teste("Dado de Sobrecarga: esconder-se pergunta a cada um que ainda pode achar", () => {
  const p = prova({ acao: "esconder", para: null, total: 11, liberada: true, rivais: [rival("x", 7, { dado: 2, ...par(9) }), rival("y", 7, { dado: 2, ...par(3) }), rival("z", 8, { dado: 1, ...par(8) })] });
  assert.equal(escolhe(p), "x");
  const x = comODado(p, "x");
  assert.equal(escolhe(x), "z");
  assert.deepEqual(fimDe(semODado(x, "z")).oculto, ["y", "z"]);
});
teste("Dado de Sobrecarga: a faixa espera por quem escolhe", () => {
  const p = prova({ acao: "agarrar", dado: 2, total: 5, ...par(9), liberada: true, rivais: [rival("b", 8)] });
  assert.deepEqual([provaEspera(p, false, (l) => l.tokenId === "a"), provaEspera(p, true, (l) => l.pn), provaEspera({ ...p, liberada: false }, true, () => false)], [true, false, true]);
});
teste("estrangular pede o dano que a margem dá", () => {
  const p = prova({ acao: "estrangular", total: 13, rivais: [rival("b", 6)], liberada: true });
  assert.equal(faseDaProva(p), "dano");
  assert.equal(dadosDoEstrangular(2), 0);
  assert.equal(fimDe({ ...p, dados: [3, 4] }).dano, 7);
  assert.equal(fimDe(p).rodadas, 5);
});
teste("esconder-se é contra cada um", () => {
  const p = prova({ acao: "esconder", para: null, total: 11, rivais: [rival("x", 12), rival("y", 7), rival("z", 11)] });
  assert.deepEqual(fimDe(p).oculto, ["y", "z"]);
  assert.equal(textoDaProva(p).texto, "Fica Oculto para y e z");
});
teste("falhar ao manobrar anda metade do máximo; o salto, metade do que tentou", () => {
  assert.equal(metrosDaFalha("manobrar", 12, 13), 6);
  assert.equal(metrosDaFalha("manobrar", 4, 13), 4);
  assert.equal(metrosDaFalha("saltar", 5, 13), 2);
  const a = { q: 0, r: 0 }, b = { q: 6, r: 0 }, c = { q: 6, r: 6 }, m = pontoEm([a, b, c], metrosEntre(a, b) + 1);
  assert.ok(Math.abs(metrosEntre(b, m) - 1) < 1e-6);
});
teste("a manobra não gasta a Mira nem a Finta; o bônus de Escapar conta", () => {
  const e = estado({ marcas: [marcaNova({ id: "finta:b", nome: "Finta", valor: 1, onde: "perto", contra: "b", ate: 1 })] }), x = { pericia: "luta", atributo: "corpo", quemId: "a", alvoId: "b", rodada: 1 };
  assert.deepEqual(ajustesDaProva(e, estado(), { ...x, acao: "agarrar" }), { ajustes: [], marcas: [] });
  const preso = estado({ marcas: [marcaNova({ id: "agarrao", nome: "Agarrão", valor: -2, onde: "escapar", ate: 99, fica: true })] });
  assert.equal(ajustesDaProva(preso, estado(), { ...x, acao: "escapar" }).ajustes.find((a) => a.nome === "Agarrão")?.valor, -2);
  assert.equal(paDeEscapar(preso), 2);
  assert.equal(paDeEscapar(estado({ marcas: [marcaNova({ id: ESCAPA_LIVRE, nome: "Escapar", valor: 0, onde: "escapar", ate: 1 })] })), 0);
});
teste("duas respostas ao mesmo tempo não se perdem", () => {
  const p = prova({ acao: "esconder", rivais: [rival("x", null, { respondeu: false }), rival("y", null, { respondeu: false })] });
  const log = (passo: number, rivais: Rival[]) => ({ id: `l${passo}${rivais[0].total}`, type: "prova_passo", created_at: "2026-12-26T00:00:00Z", payload: { prova: { ...p, passo, rivais } } }) as never;
  const [r] = lerProvas([log(0, p.rivais), log(1, [rival("x", 8), p.rivais[1]]), log(1, [p.rivais[0], rival("y", 9)])], "s");
  assert.deepEqual(r.rivais.map((q) => q.total), [8, 9]);
});

// ── Bolsa ──
const arma = (slug: string, x: object = {}) => ({ slug, nome: slug, categoria: "arma", maos: 1, espacosTexto: "1", classePorte: null, municaoMax: null, municaoCompativelSlug: null, ammoFamilia: null, ammoArmasCompativeis: [], propertySlugs: [], regioes: [], ...x });
const cat = new Map([arma("armas_tonfa"), arma("armas_rifle", { maos: 2, espacosTexto: "3", municaoMax: 6, municaoCompativelSlug: "rifle" }), arma("armas_espada_longa"), arma("bala", { categoria: "municao", ammoFamilia: "rifle" })].map((i) => [i.slug, i])) as never as Parameters<typeof sacarNaFicha>[2];
const inst = (id: string, itemSlug: string, estado: string, x: object = {}) => ({ id, itemSlug, itemNome: itemSlug, categoria: "arma", quantidade: 1, estado, ...x });
const ficha = (...inventario: object[]) => ({ inventario }) as never as Parameters<typeof sacarNaFicha>[0];
const ondeEsta = (c: { inventario?: { id: string; estado: string }[] }) => Object.fromEntries((c.inventario ?? []).map((i) => [i.id, i.estado]));

teste("as armas leves são as das tabelas do livro, e o porte da ficha manda", () => {
  assert.equal(ehLeve({ slug: "armas_tonfa", classePorte: null }), true);
  assert.equal(ehLeve({ slug: "armas_espada_longa", classePorte: null }), false);
  assert.equal(ehLeve({ slug: "armas_tonfa", classePorte: "media" }), false);
  assert.equal(ehLeve(null), false);
});
teste("sacar ocupa a mão livre ou troca com o que estava nela", () => {
  assert.deepEqual([paDeSacar("acesso_rapido"), paDeSacar("mochila")], [1, 2]);
  const c = ficha(inst("e", "armas_espada_longa", "empunhado", { encaixeEscolhido: "arma_primaria" }), inst("t", "armas_tonfa", "acesso_rapido", { encaixeEscolhido: "acesso_rapido_1" }), inst("r", "armas_rifle", "mochila"));
  assert.equal(trocaDeMao(c, "t", cat), false);
  assert.deepEqual(ondeEsta(sacarNaFicha(c, "t", cat)), { e: "empunhado", t: "empunhado", r: "mochila" });
  assert.equal(trocaDeMao(c, "r", cat), true);
  assert.deepEqual(ondeEsta(sacarNaFicha(c, "r", cat)), { e: "mochila", t: "acesso_rapido", r: "empunhado" });
  // Com as duas mãos ocupadas, a que sai vai para o Acesso Rápido que vagou.
  const d = ficha(inst("r", "armas_rifle", "empunhado"), inst("t", "armas_tonfa", "acesso_rapido", { encaixeEscolhido: "acesso_rapido_2" }));
  assert.deepEqual(ondeEsta(sacarNaFicha(d, "t", cat)), { r: "mochila", t: "empunhado" });
  const f = ficha(inst("e", "armas_espada_longa", "empunhado", { encaixeEscolhido: "arma_primaria" }), inst("x", "armas_tonfa", "empunhado", { encaixeEscolhido: "arma_secundaria" }), inst("t", "armas_tonfa", "acesso_rapido", { encaixeEscolhido: "acesso_rapido_2" }));
  assert.deepEqual(ondeEsta(sacarNaFicha(f, "t", cat)), { e: "acesso_rapido", x: "empunhado", t: "empunhado" });
});
teste("recarregar custa pelo lugar da munição", () => {
  const perfis = [{ slug: "bala", nome: "Bala", familia: "rifle", armasCompativeis: [], kitQuantidade: null }], rifle = cat.get("armas_rifle")!;
  const com = (onde: string, atual = 2) => recarregar(ficha(inst("r", "armas_rifle", "empunhado", { municaoAtual: atual }), inst("b", "bala", onde, { quantidade: 10, categoria: "municao" })), "r", rifle, perfis);
  assert.equal(com("acesso_rapido")?.pa, 1);
  assert.equal(com("mochila")?.pa, 2);
  assert.deepEqual(com("mochila")?.ficha.inventario?.map((i) => (i.id === "r" ? i.municaoAtual : i.quantidade)), [6, 6]);
  assert.equal(com("mochila", 6), null);
  assert.equal(com("abrigo"), null);
});
teste("a recarga diz de onde a munição sai, e por que não dá", () => {
  const perfis = [{ slug: "bala", nome: "Bala", familia: "rifle", armasCompativeis: [], kitQuantidade: null }], rifle = cat.get("armas_rifle")!, arma = inst("r", "armas_rifle", "empunhado", { municaoAtual: 2 });
  const bala = (onde: string) => inst("b", "bala", onde, { quantidade: 10, categoria: "municao" }), suporte = (onde: string, quantidade = 9, tipo = "cartucheira") => inst("s", "suporte", onde, { aljava: { tipo, capacidade: 50, autoalimentadora: false, stacks: quantidade ? [{ contentSlug: "bala", nome: "Bala", quantidade }] : [] } });
  const origem = (...itens: ReturnType<typeof inst>[]) => recarregar(ficha(arma, ...itens), "r", rifle, perfis)?.origem, motivo = (...itens: ReturnType<typeof inst>[]) => motivoSemRecarga(ficha(arma, ...itens), "r", rifle, perfis);
  assert.deepEqual([origem(bala("acesso_rapido")), origem(bala("mochila")), origem(suporte("equipado")), origem(suporte("equipado", 9, "aljava"))], ["do Acesso Rápido", "da mochila", "da cartucheira", "da aljava"]);
  assert.equal(origem(bala("mochila"), suporte("equipado")), "da cartucheira");
  assert.equal(origem(bala("mochila"), suporte("mochila")), "da mochila");
  assert.equal(origem(suporte("mochila")), undefined);
  assert.deepEqual([motivo(suporte("mochila")), motivo(suporte("mochila", 9, "aljava")), motivo(suporte("mochila", 0)), motivo(suporte("abrigo")), motivo()], ["Cartucheira não equipada", "Aljava não equipada", "Sem munição no inventário", "Sem munição no inventário", "Sem munição no inventário"]);
});
// O banco guarda as chaves noutra ordem.
const noBanco = <T,>(v: T): T => (Array.isArray(v) ? v.map(noBanco) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? 1 : -1)).filter(([, x]) => x !== undefined).map(([k, x]) => [k, noBanco(x)])) : v) as T;
teste("desfazer a recarga devolve a munição ao lugar", () => {
  const perfis = [{ slug: "bala", nome: "Bala", familia: "rifle", armasCompativeis: [], kitQuantidade: null }], rifle = cat.get("armas_rifle")!;
  const casos = [
    ficha(inst("r", "armas_rifle", "empunhado", { municaoAtual: 2 }), inst("b", "bala", "mochila", { quantidade: 10, categoria: "municao" })),
    // A pilha acaba e some da ficha.
    ficha(inst("b", "bala", "acesso_rapido", { quantidade: 3, categoria: "municao" }), inst("r", "armas_rifle", "empunhado", { municaoAtual: 0 })),
    ficha(inst("r", "armas_rifle", "empunhado", { municaoAtual: 1 }), inst("s", "cartucheira", "equipado", { aljava: { tipo: "cartucheira", capacidade: 20, autoalimentadora: false, stacks: [{ contentSlug: "bala", nome: "Bala", quantidade: 9 }] } })),
  ];
  for (const c of casos) {
    const depois = recarregar(c, "r", rifle, perfis)!.ficha, itens = noBanco(itensMexidos(c, depois));
    assert.deepEqual(noBanco(refazerRecarga(c, itens)), noBanco(depois));
    assert.deepEqual(noBanco(desfazerRecarga(depois, itens)), noBanco(c));
    // Já atirou: não volta.
    assert.equal(desfazerRecarga({ ...depois, inventario: depois.inventario!.map((i) => (i.id === "r" ? { ...i, municaoAtual: i.municaoAtual! - 1 } : i)) }, itens), null);
  }
});
teste("trocar a célula de energia também se desfaz", () => {
  const arma = { ...cat.get("armas_rifle")!, slug: "armas_feixe", municaoMax: 6, municaoCompativelSlug: "celula_energia" }, perfis = [{ slug: "celula", nome: "Célula", familia: "celula_energia", armasCompativeis: ["armas_feixe"], kitQuantidade: null }];
  const c = ficha(inst("f", "armas_feixe", "empunhado", { municaoAtual: 1 }), inst("c", "celula", "mochila", { quantidade: 2, categoria: "municao" })), r = recarregar(c, "f", arma, perfis)!;
  const itens = noBanco(itensMexidos(c, r.ficha));
  assert.equal(r.origem, "da mochila");
  assert.equal(r.ficha.inventario!.length, 3);
  assert.deepEqual(noBanco(desfazerRecarga(r.ficha, itens)), noBanco(c));
});
teste("o recibo da recarga dura até a próxima ação", () => {
  const recarga: ReciboDeRecarga = { arma: "r", itens: [{ id: "r", ordem: 0, antes: { municaoAtual: 0 }, depois: { municaoAtual: 6 } }], pa: 1, abriu: true, mudou: null, tirou: null };
  const e = aplicarComando(aplicarComando(comecarCombate([{ id: "a", nome: "A", lado: "pj" }, { id: "b", nome: "B", lado: "pn" }], null), { t: "acao", id: "a", pa: 1 }), { t: "mudarEstado", id: "a", mudar: { recarga } });
  const de = (x: typeof e) => x.participantes.find((p) => p.id === "a")!;
  assert.deepEqual(de(trilhaDeJson(noBanco(trilhaParaJson(e)))!).estado.recarga, recarga);
  assert.deepEqual(de(aplicarComando(e, { t: "acao", id: "b", pa: 1 })).estado.recarga, recarga);
  for (const c of [{ t: "acao", id: "a", pa: 1 }, { t: "mover", id: "a", metros: 3 }, { t: "encerrar", id: "a" }, { t: "pa", id: "a", gasto: 0 }, { t: "rodada" }] as const) assert.equal(de(aplicarComando(e, c)).estado.recarga, null, c.t);
  const daFicha = (paGasto: number, reacoesGastas = 0) => de(receberDaFicha(e, "a", { paTotal: de(e).paTotal, paGasto, reacoesTotal: 2, reacoesGastas, desloc: 10 }, true)).estado.recarga;
  assert.deepEqual([daFicha(1, 1), daFicha(0)], [recarga, null]);
  const volta = de(aplicarComando(e, { t: "devolverAcao", id: "a", pa: 1, fecha: true }));
  assert.deepEqual([volta.paGasto, volta.aberto], [0, false]);
});
console.log(`${n} de ${n} ok`);
