/** Copiar e colar tokens. Uso: npx tsx tests/unit/test-vtt-copia-de-token.ts */
import assert from "node:assert/strict";
import { ATMOSFERA_PADRAO } from "../../src/features/vtt/dominio/atmosfera";
import { comSentidosDaCopia, copiaDoToken, passoDaColagem } from "../../src/features/vtt/dominio/copiaDeToken";

const token = {
  id: "a", characterId: null, nome: "Guarda", sigla: "GU", lado: "pn" as const, vertente: "nenhuma", tamanho: "grande" as const, q: 3, r: 4, offsetQ: 0.25, orientacao: 2, direcao: 1.5,
  pegadaPersonalizada: null, visivel: false, bloqueado: true, retratoUrl: null, retratoImageId: "img", retratoEfetivoId: "img", pvAtual: 5, pvMax: 12, peAtual: null, peMax: null, manaAtual: null, manaMax: null,
  condicoes: ["caido"], visibilidade: ["nevoa" as const], pvPublico: true,
};
const cena = { ...ATMOSFERA_PADRAO, veFumaca: ["a"], luz: { ...ATMOSFERA_PADRAO.luz, runica: ["a"], veNoEscuro: ["b"] } };

const c = copiaDoToken(token, cena);
assert.deepEqual([c.nome, c.lado, c.tamanho, c.orientacao, c.direcao, c.visivel, c.bloqueado, c.retratoImageId, c.pvAtual, c.pvMax, c.condicoes, c.visibilidade, c.pvPublico], ["Guarda", "pn", "grande", 2, 1.5, false, true, "img", 5, 12, ["caido"], ["nevoa"], true]);
assert.deepEqual([c.ponto, c.luz.runica, c.luz.tatica, c.luz.veNoEscuro, c.veFumaca], [{ q: 3.25, r: 4 }, true, false, false, true]);
assert.ok(!("id" in c), "a cópia não carrega o id do original");
token.condicoes.push("cego");
assert.deepEqual(c.condicoes, ["caido"], "mudar o original depois não muda a cópia");

const colada = comSentidosDaCopia(cena, c, "z");
assert.deepEqual([colada.veFumaca, colada.luz.runica, colada.luz.veNoEscuro], [["a", "z"], ["a", "z"], ["b"]]);
assert.equal(comSentidosDaCopia(cena, copiaDoToken({ ...token, id: "sem nada" }, cena), "z"), cena, "nada a levar: a mesma cena");

const em = (q: number, r: number) => ({ ponto: { q, r } });
assert.deepEqual(passoDaColagem([em(3, 4)], { q: 9.2, r: 1.1 }, true), { q: 6, r: -3 }, "com grade, anda células inteiras");
assert.deepEqual(passoDaColagem([em(1, 0), em(2, 0), em(3, 0)], { q: 10, r: 5 }, true), { q: 8, r: 5 }, "o do meio cai no destino");
assert.deepEqual(passoDaColagem([em(1, 1)], { q: 2.5, r: 1.25 }, false), { q: 1.5, r: 0.25 }, "sem grade, no ponto exato");
console.log("ok - copiar e colar tokens");
