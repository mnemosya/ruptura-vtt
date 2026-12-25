/** Desfazer e reaplicar o dano: só o que o dano mudou volta; o que veio depois fica. */
import assert from "node:assert/strict";
import { mudancasDaFicha, reverterMudancas } from "../../src/lib/character/desfazerDano";

const antes = { nome: "Natsu", recursos_atuais: { pv: 18, pe: 5 }, inventario: [{ id: "a", mit: 3 }, { id: "b", mit: 1 }], metadados: { atualizado_em: "1", classe: { recurso: 2, usos: {} } } };
const depois = { nome: "Natsu", recursos_atuais: { pv: 13, pe: 5 }, inventario: [{ id: "a", mit: 1 }, { id: "b", mit: 1 }], metadados: { atualizado_em: "2", classe: { recurso: 1, usos: { "round:absorver": 1 } } }, colapso: { etapa: 1 } };
const m = mudancasDaFicha(antes, depois);
assert.equal(m.length, 5, "PV, proteção, recurso, uso e colapso; o carimbo de gravação não conta");

const voltou = reverterMudancas(depois, m, "desfazer");
assert.deepEqual({ ...voltou, metadados: { ...voltou.metadados, atualizado_em: "1" } }, antes);
assert.deepEqual(reverterMudancas(voltou, m, "refazer"), depois);
assert.equal(depois.recursos_atuais.pv, 13, "não muda a ficha recebida");

// Outro golpe, item novo e inventário reordenado depois do dano.
const adiante = { ...depois, recursos_atuais: { pv: 10, pe: 3 }, inventario: [{ id: "c", mit: 9 }, { id: "b", mit: 1 }, { id: "a", mit: 1 }] };
const v2 = reverterMudancas(adiante, m, "desfazer");
assert.deepEqual(v2.recursos_atuais, { pv: 15, pe: 3 });
assert.deepEqual(v2.inventario, [{ id: "c", mit: 9 }, { id: "b", mit: 1 }, { id: "a", mit: 3 }]);

// Curado por completo antes de desfazer: não passa do que havia.
assert.equal(reverterMudancas({ recursos_atuais: { pv: 18 } }, m, "desfazer").recursos_atuais.pv, 18);
assert.equal(reverterMudancas({ recursos_atuais: { pv: 16 } }, m, "desfazer").recursos_atuais.pv, 18);
// Reaplicar em quem já caiu não deixa PV negativo.
assert.equal(reverterMudancas({ recursos_atuais: { pv: 2 } }, m, "refazer").recursos_atuais.pv, 0);
// Item que saiu do inventário e colapso que já mudou ficam como estão.
assert.deepEqual(reverterMudancas({ inventario: [], colapso: { etapa: 2 } }, m, "desfazer"), { inventario: [], colapso: { etapa: 2 } });
console.log("Desfazer dano: ok");
