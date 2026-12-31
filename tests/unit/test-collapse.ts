/** Colapso (livro, cap. 13): começo, testes, dano, kit, cura e Condições. */
import assert from "node:assert/strict";
import {
  advanceCollapseSegment, applyAttackDamage, applyConditionEndRoundDamage, applyGmDamage, applyGmHealing, colapsoAtivo, colapsosAtivos, comMarcador, confirmReturnAfterCollapseOutcome,
  detectCollapseOnResourceChange, passarRodadaDoColapso, resolveCollapseAdditionalDamage, resolveCollapseEndRound, resumeCollapse, stabilizeCollapse, zerarColapsosDoDescanso, type Character,
} from "../../src/lib/character";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log(`ok - ${nome}`); };
const agora = "2026-12-30T10:00:00.000Z";
const ficha = (x: Partial<Character> = {}) => ({ nome: "Teste", atributos: { corpo: 3, mente: 2, animo: 1 }, pericias: {}, recursos_atuais: { pv: 10, pe: 10 }, ...x }) as Character;
const q = (tipo: "pv" | "pe", segmentos = 0, x = {}) => ({ ativo: true, tipo, segmentos, estabilizado: false, iniciadoEm: agora, ...x });
const em = (tipo: "pv" | "pe", segmentos = 0, x = {}) => ficha({ recursos_atuais: { pv: tipo === "pv" ? 0 : 5, pe: tipo === "pe" ? -5 : 5 } as never, colapso: q(tipo, segmentos, x) });
const tem = (c: Character) => (c.condicoes_ativas ?? []).filter((k) => k.ativa !== false).map((k) => k.conditionId).sort();
const fim = (character: Character, dados: number[], x = {}) => resolveCollapseEndRound({ character, round: 2, scene: 1, nowIso: agora, dados, ...x });
const cair = (c = ficha()) => detectCollapseOnResourceChange(c, { pv: 3, pe: 5 }, { pv: 0, pe: 5 }, agora).character;

teste("0 PV: Morrendo e Caído; PE no limite negativo: Delirando, de pé", () => {
  assert.deepEqual(tem(cair()), ["caido", "morrendo"]);
  assert.equal(detectCollapseOnResourceChange(ficha(), { pv: 9, pe: 2 }, { pv: 9, pe: -4 }, agora, -5).started, false);
  const louco = detectCollapseOnResourceChange(ficha(), { pv: 9, pe: 2 }, { pv: 9, pe: -5 }, agora, -5).character;
  assert.deepEqual(tem(louco), ["delirando"]);
  assert.equal(applyGmDamage(ficha(), "pe", 15, agora, -5).character.colapso?.tipo, "pe");
});
teste("na rodada da queda não há teste; na seguinte há", () => {
  const r = fim(cair(), [1]);
  assert.equal(r.outcome, "too_early");
  assert.equal(fim(r.character, [1]).outcome, "advanced");
  assert.equal(fim(passarRodadaDoColapso(cair()), [1]).outcome, "advanced");
  assert.equal(fim(cair(), [1], { manual: true }).outcome, "advanced");
});
teste("1d10 + Atributo contra 8: Corpo no físico, Mente no mental", () => {
  assert.equal(fim(em("pv", 1), [5]).outcome, "maintained");
  assert.deepEqual([fim(em("pv", 1), [4]).segmentosAfter, fim(em("pv", 1), [4]).rollTotal], [2, 7]);
  assert.equal(fim(em("pe", 1), [6]).outcome, "maintained");
  assert.equal(fim(em("pe", 1), [5]).outcome, "advanced");
});
teste("o RNG vai de 1 a 10", () => {
  assert.deepEqual(resolveCollapseEndRound({ character: em("pv"), round: 2, scene: 1, nowIso: agora, rng: () => 0.999 }).rollDados, [10]);
  assert.deepEqual(resolveCollapseEndRound({ character: em("pv"), round: 2, scene: 1, nowIso: agora, rng: () => 0 }).rollDados, [1]);
});
teste("o 3º segmento deixa Inconsciente e pede o último teste na hora: só o 10", () => {
  const vive = fim(em("pv", 2), [1, 10]), morre = fim(em("pv", 2), [1, 9]);
  assert.equal(vive.outcome, "third_segment_survived");
  assert.ok(tem(vive.character).includes("inconsciente"));
  assert.deepEqual([morre.outcome, morre.character.colapso?.desfecho, morre.rollDados], ["death", "morte", [1, 9]]);
  const coma = fim(em("pe", 2), [1, 9]);
  assert.deepEqual([coma.outcome, coma.character.colapso?.desfecho], ["coma", "coma"]);
  const aMao = fim(em("pv", 2), [1], { manual: true });
  assert.deepEqual([aMao.outcome, aMao.segmentosAfter], ["advanced", 3]);
  assert.equal(fim(aMao.character, [10], { manual: true }).outcome, "third_segment_survived");
});
teste("dano da mesma dimensão avança 1; de outra, não", () => {
  const dano = (character: Character, resource: "pv" | "pe", x = {}) => resolveCollapseAdditionalDamage({ character, resource, damageAmount: 3, nowIso: agora, ...x });
  assert.equal(dano(em("pv", 1), "pv").segmentosAfter, 2);
  assert.equal(dano(em("pe"), "pe").segmentosAfter, 1);
  assert.equal(dano(em("pe", 1), "pv").outcome, "not_collapsed");
  assert.equal(dano(em("pv", 1), "pv", { damageAmount: 0 }).outcome, "no_damage");
  assert.equal(dano(em("pv", 2), "pv", { rng: () => 0 }).outcome, "death");
  assert.equal(dano(em("pv", 2), "pv", { rng: () => 0.99 }).outcome, "third_segment_survived");
});
teste("o kit para o marcador e a Condição fica; dano depois é um novo Colapso", () => {
  const estavel = stabilizeCollapse(cair(), agora);
  assert.equal(fim(estavel, [1]).outcome, "stabilized");
  assert.ok(tem(estavel).includes("morrendo"));
  assert.equal(resumeCollapse(estavel).colapso?.estabilizado, false);
  const novo = resolveCollapseAdditionalDamage({ character: estavel, resource: "pv", damageAmount: 2, nowIso: agora });
  assert.deepEqual([novo.outcome, novo.segmentosAfter, novo.character.colapso?.estabilizado, novo.character.colapsos_desde_descanso?.pv], ["new_collapse", 1, false, 2]);
});
teste("cair de novo começa com 1 segmento por queda, até 2, e o descanso longo zera", () => {
  const cura = (c: Character) => detectCollapseOnResourceChange(c, { pv: 0, pe: 5 }, { pv: 3, pe: 5 }, agora).character;
  let c = cair(); const segs = [c.colapso?.segmentos];
  for (let i = 0; i < 3; i++) { c = cair(cura(c)); segs.push(c.colapso?.segmentos); }
  assert.deepEqual(segs, [0, 1, 2, 2]);
  assert.equal(cair(zerarColapsosDoDescanso(cura(c))).colapso?.segmentos, 0);
});
teste("recuperar 1 encerra, tira Morrendo e deixa Caído e a cicatriz", () => {
  const r = applyGmHealing(cair(ficha({ recursos_atuais: { pv: 0, pe: 5 } as never })), "pv", 1, 10, agora);
  assert.deepEqual([r.character.colapso?.ativo, r.character.colapso?.cicatrizPendente], [false, true]);
  assert.deepEqual(tem(r.character), ["caido"]);
});
teste("os dois Colapsos correm juntos, cada um com o seu teste e o seu fim", () => {
  const dois = detectCollapseOnResourceChange(cair(), { pv: 0, pe: 5 }, { pv: 0, pe: -5 }, agora, -5).character;
  assert.deepEqual(colapsosAtivos(dois).map((x) => x.tipo), ["pv", "pe"]);
  assert.deepEqual(tem(dois), ["caido", "delirando", "morrendo"]);
  const r = fim(passarRodadaDoColapso(dois), [10, 1]).character;
  assert.deepEqual([colapsoAtivo(r, "pv")?.segmentos, colapsoAtivo(r, "pe")?.segmentos], [0, 1]);
  const curado = detectCollapseOnResourceChange(r, { pv: 0, pe: -5 }, { pv: 2, pe: -5 }, agora, -5).character;
  assert.deepEqual(colapsosAtivos(curado).map((x) => x.tipo), ["pe"]);
  assert.deepEqual(tem(curado), ["caido", "delirando"]);
});
teste("o marcador se acerta à mão e o desfecho tem volta", () => {
  const cheio = comMarcador(cair(), "pv", { segmentos: 3, estabilizado: false, desfecho: "morte" }, agora);
  assert.equal(cheio.colapso?.desfecho, "morte");
  const reaberto = comMarcador(cheio, "pv", { segmentos: 1, estabilizado: false, desfecho: null }, agora);
  assert.deepEqual([reaberto.colapso?.ativo, tem(reaberto).includes("inconsciente")], [true, false]);
  const voltou = confirmReturnAfterCollapseOutcome(cheio, agora);
  assert.deepEqual([voltou.colapso?.desfecho, voltou.colapso?.cicatrizPendente], [null, true]);
  assert.equal(advanceCollapseSegment(ficha(), "manual", agora).segmentos, 0);
});
teste("o golpe que derruba não conta como dano adicional; o seguinte conta", () => {
  const golpe = (character: Character) => applyAttackDamage({ character, formula: "1d1", damageType: "fisico", nowIso: agora, round: 1, scene: 1, rng: () => 0 });
  const um = golpe(ficha({ recursos_atuais: { pv: 1, pe: 5 } as never }));
  assert.deepEqual([um.collapseStarted, um.character.colapso?.segmentos, um.collapseAdvanceLogs.length], [true, 0, 0]);
  const dois = golpe(um.character);
  assert.deepEqual([dois.collapseStarted, dois.character.colapso?.segmentos], [false, 1]);
  const sangra = applyConditionEndRoundDamage({ character: em("pv"), conditionId: "sangrando", conditionName: "Sangrando", formula: "1d6", damageType: "fisico", nowIso: agora, round: 1, scene: 1, rng: () => 0.5 });
  assert.equal(sangra.character.colapso?.segmentos, 1);
});
console.log(`${n} de ${n} ok`);
