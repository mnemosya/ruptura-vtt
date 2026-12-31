/** Para onde o token olha: as costas e o rumo de quem anda. Uso: npx tsx tests/unit/test-vtt-direcao.ts */
import assert from "node:assert/strict";
import { direcaoDoCaminho, pelasCostas } from "../../src/features/vtt/dominio/direcao";
import { ajustesDaProva } from "../../src/features/vtt/combate/prova";
import { ESTADO_LIMPO } from "../../src/features/vtt/combate/estado";

const em = (graus: number, n = 1) => [Math.cos(graus * Math.PI / 180) * n, Math.sin(graus * Math.PI / 180) * n] as const;
// Olhando para a direita, as costas ficam à esquerda (180°), com 60° para cada lado.
for (const [graus, atras] of [[180, true], [125, true], [235, true], [120, false], [240, false], [90, false], [0, false], [300, false]] as const)
  assert.equal(pelasCostas(0, ...em(graus, 5)), atras, `quem está a ${graus}°`);
// Corpo a corpo na grade: dos seis hexágonos em volta, só o de trás. Vale nas seis direções.
for (let d = 0; d < 6; d++) assert.deepEqual([0, 60, 120, 180, 240, 300].filter((g) => pelasCostas(d, ...em(g))), [(180 + 360 - d * 60) % 360], `olhando para ${d}`);
assert.equal(pelasCostas(0.5, ...em(150)), true, "sem grade, o olhar tem casas decimais");
assert.equal(pelasCostas(0, 0, 0), false, "no mesmo lugar não há costas");

const p = (x: number, y = 0) => ({ x, y });
assert.equal(direcaoDoCaminho([p(0), p(1), p(2), p(3)], 2, false), 0);
assert.equal(direcaoDoCaminho([p(3), p(0)], 2, true), 3);
assert.equal(direcaoDoCaminho([p(0), p(9), p(9, -9)], 2, true), 1.5, "vale o trecho final, não a reta da saída");
assert.equal(direcaoDoCaminho([p(0), p(0.1)], 2, true), null, "mal saiu do lugar");
assert.equal(direcaoDoCaminho([], 2, true), null);

const x = { pericia: "luta", atributo: "corpo", quemId: "a", alvoId: "b", rodada: 1 };
assert.deepEqual(ajustesDaProva(ESTADO_LIMPO, ESTADO_LIMPO, { ...x, acao: "derrubar", pontoCego: true }).ajustes, [{ nome: "Ponto cego", valor: 1 }]);
assert.deepEqual(ajustesDaProva(ESTADO_LIMPO, ESTADO_LIMPO, { ...x, acao: "mirar", pontoCego: true }).ajustes, []);
console.log("ok - direção, costas e rumo");
