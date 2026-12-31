/** Colapso, condições, Ferimentos, cobertura e turno preparado: as regras puras. */
import assert from "node:assert/strict";
import {
  ESTADO_LIMPO, ajustesDeQuemAtaca, ajustesDeQuemDefende, ajustesDoGolpe, ajustesDoTeste, deslocamento, ehMassivo, espelhar, espelhoDaFicha, estaForaDeAcao, estadoDeJson, ferimentosPossiveis, marcaNova, marcasDe,
  dadoDoFim, golpeEmQuemCaiu, mesmoEspelho, pendenteNoFim, movimentoDaQueda, nomeDoFerimento, quedasDe, semLutar, semMarcas, testaNoFim, testarQueda, ultimoTeste, type EstadoDoCorpo, type Queda,
} from "../../src/features/vtt/combate/estado";
import { acertaCobertura, ajusteDaCobertura, objetoEntre } from "../../src/features/vtt/combate/cobertura";
import { aplicarComando, comecarCombate, custoDeMover, saldoDePa, tetoDePa, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";
import { trilhaDeJson, trilhaParaJson } from "../../src/features/vtt/combate/serializacao";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log(`ok - ${nome}`); };
const estado = (x: Partial<EstadoDoCorpo> = {}): EstadoDoCorpo => ({ ...ESTADO_LIMPO, ...x });
const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0);
const base = () => comecarCombate([{ id: "a", nome: "A", lado: "pj", paTotal: 4 }, { id: "b", nome: "B", lado: "pn", paTotal: 3 }], null);
const de = (e: EstadoTrilha, id: string) => e.participantes.find((p) => p.id === id)!;
const cond = (slug: string, nivel = 1) => ({ id: slug, conditionId: slug, nome: slug, aplicadaEm: "x", ativa: true, nivel });
const CORPO3 = { corpo: 3, mente: 1 } as never;
const colapso = (x: object = {}) => ({ colapso: { ativo: true, tipo: "pv" as const, segmentos: 0, estabilizado: false, iniciadoEm: "t1", ...x }, condicoes_ativas: [{ ...cond("morrendo"), origem: "Colapso físico" }], atributos: CORPO3 });
const cair = (e: EstadoTrilha, x = {}) => aplicarComando(e, { t: "espelhar", id: "a", espelho: espelhoDaFicha(colapso(x)) });

teste("cair fecha o turno e liga o marcador só no PJ", () => {
  let e = aplicarComando(base(), { t: "acao", id: "a", pa: 2 });
  e = cair(e);
  assert.equal(de(e, "a").aberto, false);
  assert.equal(de(e, "a").incapaz?.motivo, "Morrendo");
  assert.equal(de(e, "a").estado.queda?.marcador, true);
  assert.equal(testaNoFim(de(e, "a").estado.queda, 1), false);
  assert.equal(testaNoFim(de(e, "a").estado.queda, 2), true);
  const pn = aplicarComando(base(), { t: "espelhar", id: "b", espelho: espelhoDaFicha(colapso()) });
  assert.equal(testaNoFim(de(pn, "b").estado.queda, 2), false);
});
teste("cair na rodada, mesmo com o fim dela aberto, só testa na próxima", () => {
  const e = cair(aplicarComando(base(), { t: "abrirFim" })), q = de(e, "a").estado.queda;
  assert.equal(testaNoFim(q, 1), false);
  assert.equal(testaNoFim(q, 2), true);
});
teste("teste de Colapso: 8 segura, menos avança; cheio, só o 10", () => {
  const q = de(cair(base()), "a").estado.queda!;
  assert.equal(testarQueda(q, 5, 1).seg, 0);
  const falhou = testarQueda(q, 4, 1);
  assert.equal(falhou.seg, 1);
  assert.equal(testaNoFim(falhou, 1), false);
  const cheia: Queda = { ...q, seg: 3 };
  assert.equal(ultimoTeste(cheia), true);
  const viveu = testarQueda(cheia, 10, 1);
  assert.equal(ultimoTeste(viveu), false);
  assert.equal(testaNoFim(viveu, 2), true);
  assert.equal(testarQueda(cheia, 9, 1).fim, "morte");
  assert.equal(testarQueda({ ...cheia, dim: "mente" }, 9, 1).fim, "coma");
});
teste("mais dano com o marcador cheio pede outro último teste", () => {
  let e = cair(base(), { segmentos: 2 });
  e = aplicarComando(e, { t: "queda", id: "a", queda: { ...de(e, "a").estado.queda!, seg: 3, resistiu: true } });
  assert.equal(ultimoTeste(de(e, "a").estado.queda), false);
  const estavel = aplicarComando(e, { t: "queda", id: "a", queda: { ...de(e, "a").estado.queda!, estavel: true } });
  assert.equal(testaNoFim(de(estavel, "a").estado.queda, 5), false);
});
teste("acordar dá 1 PA; desfazer o dano não", () => {
  const caido = cair(aplicarComando(base(), { t: "acao", id: "a", pa: 3 }));
  const curado = aplicarComando(caido, { t: "espelhar", id: "a", espelho: espelhoDaFicha({ colapso: { ativo: false, tipo: "pv", segmentos: 0, estabilizado: false, iniciadoEm: "t1", ultimoEvento: "encerrado_cura" }, condicoes_ativas: [cond("caido")], atributos: CORPO3 }) });
  assert.equal(saldoDePa(curado, de(curado, "a")), 1);
  assert.equal(de(curado, "a").incapaz, null);
  const virou = aplicarComando(curado, { t: "rodada" });
  assert.equal(saldoDePa(virou, de(virou, "a")), 4);
  const desfeito = aplicarComando(caido, { t: "espelhar", id: "a", espelho: espelhoDaFicha({ atributos: CORPO3 }) });
  assert.equal(de(desfeito, "a").estado.limite, null);
  assert.equal(de(desfeito, "a").paGasto, 3);
});
teste("condições entram com nome nas contas", () => {
  const x = { pericia: "luta", perto: true, quemId: "a", alvoId: "b", rodada: 1 };
  assert.deepEqual(ajustesDeQuemAtaca(estado({ cond: { contundido: 2 } }), estado({ cond: { caido: 1 } }), x), [{ nome: "Contundido 2", valor: -2 }, { nome: "Alvo Caído", valor: 1 }]);
  assert.equal(soma(ajustesDeQuemAtaca(estado({ postura: "ofensiva", oculto: ["b"] }), estado({ cond: { cego: 1 } }), x)), 3);
  assert.equal(soma(ajustesDeQuemAtaca(estado({ oculto: ["b"] }), estado(), { ...x, pontoCego: true })), 1);
 // Um teste só contra vários: os modificadores são de cada criatura.
  const mira = marcaNova({ id: "mira:b", nome: "Mira", valor: 1, onde: "ataque", contra: "b", ate: 2 });
  const golpe = ajustesDoGolpe(estado({ marcas: [mira] }), [{ id: "b", estado: estado() }, { id: "c", estado: estado({ cond: { caido: 1 } }), pontoCego: true }], { pericia: "pontaria", perto: false, quemId: "a", rodada: 1 });
  assert.deepEqual(golpe.contra.map((c) => c.ajustes), [[{ nome: "Mira", valor: 1 }], [{ nome: "Alvo Caído", valor: 1 }, { nome: "Ponto cego", valor: 1 }]]);
  assert.deepEqual([golpe.ajustes, golpe.marcas, golpe.usadas.map((m) => m.id)], [[], [], ["mira:b"]]);
  assert.equal(soma(ajustesDeQuemDefende(estado({ semPe: true, postura: "defensiva", cond: { lento: 1, agarrado: 1 } }), { pericia: "reflexos", contra: "b", rodada: 1 })), -3);
  assert.equal(soma(ajustesDeQuemDefende(estado({ cond: { lento: 1 } }), { pericia: "luta", contra: "b", rodada: 1 })), 0);
  assert.equal(soma(ajustesDoTeste(estado({ cond: { cego: 1 } }), { pericia: "vigor", rodada: 1 })), 0);
  assert.equal(soma(ajustesDoTeste(estado({ cond: { cego: 1 } }), { pericia: "percepcao", rodada: 1 })), -2);
  assert.equal(semLutar(estado({ cond: { imobilizado: 1 } })), "Imobilizado");
});
teste("marcas valem para o teste certo e somem no uso", () => {
  const mira = marcaNova({ id: "m", nome: "Mira", valor: 2, onde: "longe", contra: "b", ate: 1 }), fica = marcaNova({ id: "p", nome: "Perícia", valor: -1, onde: "tudo", ate: 2, fica: true });
  const e = estado({ marcas: [mira, fica] });
  assert.deepEqual(marcasDe(e, { onde: "ataque", perto: false, contra: "b" }, 1).map((m) => m.id), ["m", "p"]);
  assert.deepEqual(marcasDe(e, { onde: "ataque", perto: true, contra: "b" }, 1).map((m) => m.id), ["p"]);
  assert.deepEqual(marcasDe(e, { onde: "ataque", perto: false, contra: "c" }, 2).map((m) => m.id), ["p"]);
  assert.deepEqual(semMarcas(e, [mira, fica]).map((m) => m.id), ["p"]);
});
teste("reduções de deslocamento multiplicam", () => {
  assert.equal(deslocamento(estado({ cond: { caido: 1, lento: 1 } }), 12), 3);
  assert.equal(deslocamento(estado({ cond: { lento: 2 } }), 12), 0);
  const perna = (lado: "esquerdo" | "direito") => ({ id: lado, parte: "perna" as const, lado, tipo: "ferido" as const });
  assert.equal(deslocamento(estado({ ferimentos: [perna("direito")] }), 12), 6);
  assert.equal(deslocamento(estado({ ferimentos: [perna("direito"), perna("esquerdo")] }), 12), 0);
  const e = base();
  assert.equal(custoDeMover({ ...de(e, "a"), estado: estado({ cond: { caido: 1 } }) }, 6).nome, "Correr");
});
teste("Dano Massivo: metade dos PV, crítico, Região e tipo", () => {
  assert.equal(ehMassivo({ margem: 7, final: 8, pvAntes: 15 }), true);
  assert.equal(ehMassivo({ margem: 7, final: 7, pvAntes: 15 }), false);
  assert.equal(ehMassivo({ margem: 6, final: 20, pvAntes: 15 }), false);
  assert.deepEqual(ferimentosPossiveis("bracos", "cortante"), { parte: "braco", tipos: ["ferido", "decepado"] });
  assert.deepEqual(ferimentosPossiveis("cabeca", "perfurante")?.tipos, ["cegueira", "surdez"]);
  assert.equal(ferimentosPossiveis("tronco", "cortante"), null);
  assert.equal(ferimentosPossiveis("pernas", "igneo"), null);
  assert.equal(nomeDoFerimento({ parte: "perna", lado: "direito", tipo: "ferido" }), "Perna direita ferida");
  assert.equal(nomeDoFerimento({ parte: "braco", lado: "esquerdo", tipo: "decepado" }), "Braço esquerdo decepado");
});
teste("cobertura: a melhor, uma só", () => {
  assert.deepEqual(ajusteDaCobertura(1, 0, false), [{ nome: "Cobertura", valor: 1 }]);
  assert.deepEqual(ajusteDaCobertura(1, 2, false), [{ nome: "Escudo", valor: 2 }]);
  assert.deepEqual(ajusteDaCobertura(1, 0, true), []);
  assert.deepEqual(ajusteDaCobertura(2, 0, true), [{ nome: "Cobertura", valor: 2 }]);
  assert.equal(acertaCobertura(-2, 1, false), true);
  assert.equal(acertaCobertura(-3, 1, false), false);
  assert.equal(acertaCobertura(-6, 1, true), true);
  assert.equal(acertaCobertura(-7, 1, true), false);
  const o = (q: number, r: number) => [{ id: "o", nome: "Caixote", pontos: [{ q, r }], pd: 10, grande: false, grau: 1 as const }];
  assert.equal(objetoEntre({ q: 0, r: 0 }, { q: 6, r: 0 }, o(5, 0))?.id, "o");
  assert.equal(objetoEntre({ q: 0, r: 0 }, { q: 6, r: 0 }, o(5, 3)), null);
  assert.equal(objetoEntre({ q: 0, r: 0 }, { q: 6, r: 0 }, o(8, 0)), null);
});
teste("desistir do turno preparado devolve os PA e reabre o turno", () => {
  const e = aplicarComando(aplicarComando(base(), { t: "preparar", id: "a", pa: 2 }), { t: "preparar", id: "a", pa: 0 }), a = e.participantes.find((x) => x.id === "a")!;
  assert.deepEqual([a.paGasto, a.estado.preparado, a.aberto], [0, null, true]);
});

teste("preparar guarda os PA; o gatilho gasta 1 Reação e só abre com eles", () => {
  let e = aplicarComando(base(), { t: "acao", id: "a", pa: 1 });
  e = aplicarComando(e, { t: "preparar", id: "a", pa: 2 });
  assert.equal(de(e, "a").paGasto, 3);
  assert.equal(de(e, "a").aberto, false);
  e = aplicarComando(e, { t: "gatilho", id: "a" });
  assert.equal(de(e, "a").aberto, true);
  assert.equal(de(e, "a").reacoesGastas, 1);
  assert.equal(tetoDePa(e, de(e, "a")), 3);
  assert.equal(saldoDePa(e, de(e, "a")), 2);
  const perdeu = aplicarComando(aplicarComando(base(), { t: "preparar", id: "a", pa: 2 }), { t: "rodada" });
  assert.equal(de(perdeu, "a").estado.preparado, null);
  assert.equal(saldoDePa(perdeu, de(perdeu, "a")), 4);
});
teste("Postura custa 1 PA para assumir, trocar e encerrar", () => {
  let e = aplicarComando(base(), { t: "postura", id: "a", qual: "defensiva" });
  assert.equal(aplicarComando(e, { t: "postura", id: "a", qual: "defensiva" }), e);
  e = aplicarComando(aplicarComando(e, { t: "postura", id: "a", qual: "ofensiva" }), { t: "postura", id: "a", qual: null });
  assert.equal(de(e, "a").paGasto, 3);
});
teste("o desfazer do turno não mexe no que é da ficha", () => {
  const e = base(), antes = de(e, "a");
  const depois = cair(aplicarComando(e, { t: "acao", id: "a", pa: 2 }));
  const volta = aplicarComando(depois, { t: "restaurar", rodada: 1, participante: antes });
  assert.equal(de(volta, "a").paGasto, 0);
  assert.ok(de(volta, "a").estado.queda);
});
teste("vai ao banco e volta igual", () => {
  let e = cair(base(), { segmentos: 1 });
  e = aplicarComando(e, { t: "marca", id: "b", marca: marcaNova({ id: "m", nome: "Mira", valor: 1, onde: "longe", contra: "a", ate: 1 }) });
  e = aplicarComando(aplicarComando(e, { t: "abrirFim" }), { t: "resolverFim", resultados: [{ id: "b", slug: "sangrando", valor: 4, nivel: 1, total: null }] });
  assert.deepEqual(trilhaDeJson(JSON.parse(JSON.stringify(trilhaParaJson(e)))), e);
  assert.deepEqual(estadoDeJson(undefined), ESTADO_LIMPO);
  assert.equal(mesmoEspelho(de(e, "a").estado, espelhoDaFicha(colapso({ segmentos: 1 }))), true);
  assert.equal(mesmoEspelho(de(e, "a").estado, espelhoDaFicha(colapso({ segmentos: 2 }))), false);
  assert.equal(espelhar(de(e, "a").estado, espelhoDaFicha(colapso({ segmentos: 2 })), true, 1).caiu, false);
});
teste("fim da rodada: o que sangra, quem testa, e dano em quem caiu", () => {
  let e = cair(base());
  e = aplicarComando(e, { t: "espelhar", id: "b", espelho: { ...espelhoDaFicha({ atributos: CORPO3, condicoes_ativas: [cond("sangrando", 2)] }) } });
  assert.deepEqual(pendenteNoFim(e.participantes, 1, []), { efeitos: [{ id: "b", slug: "sangrando", nivel: 2 }], testes: [] });
  assert.deepEqual(pendenteNoFim(e.participantes, 2, []).testes, [{ id: "a", dim: "corpo" }]);
  assert.deepEqual(pendenteNoFim(e.participantes, 1, [{ id: "b", slug: "sangrando", valor: 3, nivel: 2, total: null }]).efeitos, []);
  assert.equal(dadoDoFim("queimando", 3), 12);
  const c = colapso({ segmentos: 1 }) as never, p = colapso({ segmentos: 2, estabilizado: true }) as never;
  assert.equal(golpeEmQuemCaiu(c, c, "pv", 3).colapso?.segmentos, 2);
  assert.equal(golpeEmQuemCaiu(c, c, "pe", 3).colapso?.segmentos, 1);
  assert.deepEqual([golpeEmQuemCaiu(p, p, "pv", 3).colapso?.segmentos, golpeEmQuemCaiu(p, p, "pv", 3).colapso?.estabilizado], [0, false]);
});
teste("os dois Colapsos correm juntos, e o combate volta igual do banco", () => {
  const mental = { ativo: true, tipo: "pe" as const, segmentos: 1, estabilizado: false, iniciadoEm: "t2" };
  const e = aplicarComando(base(), { t: "espelhar", id: "a", espelho: espelhoDaFicha({ ...colapso(), colapso_simultaneo: mental }) });
  assert.deepEqual(quedasDe(de(e, "a").estado).map((q) => [q.dim, q.seg]), [["corpo", 0], ["mente", 1]]);
  assert.deepEqual(pendenteNoFim(e.participantes, 2, []).testes, [{ id: "a", dim: "corpo" }, { id: "a", dim: "mente" }]);
  assert.equal(movimentoDaQueda(de(e, "a").estado), "Arrastar-se");
  assert.deepEqual(trilhaDeJson(JSON.parse(JSON.stringify(trilhaParaJson(e)))), e);
  const so = aplicarComando(base(), { t: "espelhar", id: "a", espelho: espelhoDaFicha({ colapso: mental, atributos: CORPO3 }) });
  assert.equal(de(so, "a").incapaz?.motivo, "Delirando");
  assert.equal(movimentoDaQueda(de(so, "a").estado), "Afastar-se");
  assert.equal(estaForaDeAcao(de(so, "a").estado), true);
});
console.log(`${n} de ${n} ok`);
