/**
 * Domínio do Desafio de Acesso no VTT: modelos, leitura do que vem do
 * banco, valores descartados e desenho do Caminho e do anel da porta.
 */
import assert from "node:assert/strict";
import {
  aplicarNoDesafio, arcosDeTolerancia, desafioDeJson, desafioDoModelo, DO_ZERO, fotoDoDesafio, geometriaDoCaminho, lerCombinacao,
  MODELOS_DE_PORTA, nomeDoCodigo, rolarCodigo, tentativasPorAcao, valoresDescartados, valoresSabidos,
} from "../../src/features/vtt/dominio/desafioAcesso";

for (const m of [...MODELOS_DE_PORTA, DO_ZERO]) {
  const g = desafioDoModelo(m);
  assert.equal(g.codigo.length, m.dados.length);
  g.codigo.forEach((v, i) => assert.ok(v >= 1 && v <= m.dados[i], `${m.nome}: valor cabe no dado`));
  assert.equal(g.tolerancia, m.tolerancia);
}
for (let i = 0; i < 200; i++) rolarCodigo([4, 10]).forEach((v, k) => assert.ok(v >= 1 && v <= [4, 10][k]));
assert.equal(nomeDoCodigo([4, 6]), "1d4 + 1d6");
assert.equal(nomeDoCodigo([6, 6, 6]), "3d6");

// Tentativas: 0–1, 2–3 e 4–5 dão 1, 2 e 3; cada Auxílio soma uma.
assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => tentativasPorAcao(n, 0)), [1, 1, 2, 2, 3, 3]);
assert.equal(tentativasPorAcao(3, 2), 4);
assert.deepEqual(lerCombinacao([4, 7], [3, 7]), ["aumentar", "correto"]);

const OP = { id: "t", nome: "Maru", sigla: "MAR" };
const direcional = aplicarNoDesafio(null, "p", {
  ...desafioDoModelo({ ...DO_ZERO, dados: [6, 10], leitura: "direcional" }), codigo: [4, 7],
  leituras: [{ v: [3, 7], op: OP, n: 0 }, { v: [5, 9], op: OP, n: 0 }],
});
const fora = valoresDescartados(direcional);
for (const k of ["0-1", "0-2", "0-3", "0-5", "0-6", "1-1", "1-6", "1-8", "1-10"]) assert.ok(fora.has(k), `descarta ${k}`);
assert.ok(!fora.has("0-4") && !fora.has("1-7"), "nunca descarta o Código");
assert.deepEqual(valoresSabidos(direcional), [0, 7]);
assert.equal(direcional.leituras[0].n, 1, "a contagem sai do Código");

const conf = aplicarNoDesafio(null, "p", {
  ...desafioDoModelo({ ...DO_ZERO, dados: [6, 6], leitura: "confirmacao" }), codigo: [4, 2],
  leituras: [{ v: [4, 1], op: OP, n: 0 }], riscos: ["1-3"], reveladas: [],
});
assert.deepEqual([...valoresDescartados(conf)], ["1-3"], "a Confirmação não descarta nada sozinha");
assert.deepEqual(valoresSabidos(conf), [0, 0]);
assert.deepEqual(fotoDoDesafio(aplicarNoDesafio(null, "p", fotoDoDesafio(conf))), fotoDoDesafio(conf), "foto vai e volta");

// Lixo do banco não vira desafio, e o que falta não derruba a leitura.
for (const x of [null, 1, "a", {}, [], { id: "p" }]) assert.equal(desafioDeJson(x), null);

// O Caminho passa pelo meio de cada valor e nenhum valor sai da coluna.
for (const faces of [[4, 4], [4, 6], [6, 6, 6], [6, 10], [4, 8, 10, 6], [10, 10, 10, 10, 10]]) for (const aj of [false, true]) {
  const g = geometriaDoCaminho(faces, aj), larg = g.colunas.match(/[\d.]+px/g)!.map(parseFloat);
  faces.forEach((f, i) => {
    for (let v = 1; v <= f; v++) {
      const c = g.celula(i, v);
      assert.ok(c.x >= -0.01 && c.x + c.w <= larg[i + 1] + 0.01, `${faces} posição ${i + 1} valor ${v}: cabe na largura`);
      assert.ok(c.y >= -0.01 && c.y + c.h <= g.altura + 0.01, `${faces} posição ${i + 1} valor ${v}: cabe na altura`);
    }
  });
  const v = faces.map(() => 1), fim = larg.slice(0, 2)[0] + g.celula(0, 1).x + g.celula(0, 1).w / 2;
  assert.ok(g.partes(v)[0].includes(` ${fim} `), `${faces}: a linha chega ao valor`);
  assert.equal(g.partes(v).length, faces.length + 1);
}

assert.equal(arcosDeTolerancia(3, 0, 3, 16).match(/M/g)!.length, 3);
assert.equal(arcosDeTolerancia(3, 3, 3, 16), "");
console.log("Desafio de Acesso no VTT: modelos, leituras, descartes, Caminho e anel OK.");
