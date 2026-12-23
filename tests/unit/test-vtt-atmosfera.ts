import assert from "node:assert/strict";
import { ATMOSFERA_PADRAO, atmosferaDeJson, climaNoMapa, CLIMA_PADRAO } from "../../src/features/vtt/dominio/atmosfera";
import { alternarCobertura, meioDaSala, dentroDaSala, salasCobertas, salasFechadas } from "../../src/features/vtt/dominio/salas";
import { mundoParaAxial } from "../../src/features/vtt/dominio/escalaMapa";
import type { ParedeCena } from "../../src/features/vtt/dominio/paredes";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log("ok", nome); };
const R3 = Math.sqrt(3);
/** Pontos em metros. */
const parede = (id: string, ...ps: [number, number][]): ParedeCena => ({
  id, sceneId: "c", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: ps.map(([x, y]) => mundoParaAxial(x * R3, y * R3, 1)),
});
const em = (x: number, y: number) => mundoParaAxial(x * R3, y * R3, 1);

teste("cena sem configuração usa o padrão", () => {
  for (const v of [null, undefined, {}, [], { atmosfera: 3 }, { atmosfera: { clima: [] } }]) assert.deepEqual(atmosferaDeJson(v), ATMOSFERA_PADRAO);
});
teste("valor torto no banco vira o padrão, sem derrubar o resto", () => {
  const { clima } = atmosferaDeJson({ grade: true, atmosfera: { clima: { chuva: "sim", tempestade: true, vento: -1, quantasPocas: 9, nivelArcano: 4, densidade: 0, cobertas: [{ q: 1, r: 2 }, { q: NaN, r: 1 }, null] } } });
  assert.deepEqual(clima, { ...CLIMA_PADRAO, tempestade: true, nivelArcano: 4, densidade: 0, cobertas: [{ q: 1, r: 2 }] });
});
teste("nada ligado, nada no mapa", () => assert.equal(climaNoMapa(CLIMA_PADRAO), null));
teste("cada efeito liga e desliga sem mexer nos outros", () => {
  const nomes = ["chuva", "tempestade", "nevoeiro"] as const;
  for (let i = 1; i < 8; i++) {
    const ligados = Object.fromEntries(nomes.map((k, b) => [k, Boolean(i & 1 << b)])), no = climaNoMapa({ ...CLIMA_PADRAO, ...ligados })!;
    assert.deepEqual(nomes.map((k) => no[k] !== null), nomes.map((k) => ligados[k]));
  }
});
teste("o mapa recebe o grau de cada um; poças só com chuva", () => {
  const tudo = { ...CLIMA_PADRAO, chuva: true, nivelDaChuva: 3, quantasPocas: 1, tempestade: true, nivelArcano: 4, vento: 2, nevoeiro: true, densidade: 0, claroes: false };
  assert.deepEqual(climaNoMapa(tudo), { chuva: 3, pocas: 1, tempestade: 4, nevoeiro: 0, claroes: false, vento: 2 });
  assert.equal(climaNoMapa({ ...tudo, pocas: false })?.pocas, null);
  assert.equal(climaNoMapa({ ...tudo, chuva: false })?.pocas, null);
});

// Pátio à esquerda, escritório em cima à direita, corredor e depósito embaixo.
const predio = [
  parede("fora", [0, 0], [18, 0], [18, 14], [0, 14], [0, 0]),
  parede("meio", [9, 0], [9, 14]),
  parede("lado", [9, 7], [18, 7]),
  parede("dep", [13, 7], [13, 14]),
];
teste("paredes que se encontram no meio formam quatro salas", () => {
  const s = salasFechadas(predio);
  assert.equal(s.length, 4);
  assert.ok(s.every((x) => x.furos.length === 0));
  assert.ok(s.every((x) => dentroDaSala(meioDaSala(x), x)));
});
teste("ponta a menos de 40 cm fecha; vão maior deixa aberto", () => {
  assert.equal(salasFechadas([parede("a", [0, 0], [5, 0], [5, 5], [0, 5], [0, 0.3])]).length, 1);
  assert.equal(salasFechadas([parede("a", [0, 0], [5, 0], [5, 5], [0, 5], [0, 1])]).length, 0);
});
teste("parede solta e parede que passa do canto não atrapalham", () => {
  assert.equal(salasFechadas([...predio, parede("solta", [2, 2], [5, 2]), parede("toco", [18, 3], [16, 3])]).length, 4);
  assert.equal(salasFechadas([parede("a", [-1, 0], [6, 0]), parede("b", [5, -1], [5, 6]), parede("c", [6, 5], [-1, 5]), parede("d", [0, 6], [0, -1])]).length, 1);
});
teste("bloco no meio do pátio é sala própria e furo do pátio", () => {
  const s = salasFechadas([...predio, parede("bloco", [3, 5], [6, 5], [6, 8], [3, 8], [3, 5])]);
  assert.equal(s.length, 5);
  assert.equal(s.filter((x) => x.furos.length === 1).length, 1);
  const patio = s.find((x) => x.furos.length)!;
  assert.equal(dentroDaSala({ x: 4.5 * R3, y: 6.5 * R3 }, patio), false);
  assert.equal(dentroDaSala({ x: 1 * R3, y: 6.5 * R3 }, patio), true);
});
teste("clicar cobre, clicar de novo abre, fora de sala não faz nada", () => {
  const s = salasFechadas(predio), uma = alternarCobertura(s, [], em(4, 4))!;
  assert.equal(salasCobertas(s, uma).length, 1);
  assert.deepEqual(alternarCobertura(s, uma, em(8, 12)), []);
  assert.equal(alternarCobertura(s, uma, em(30, 4)), null);
  const duas = alternarCobertura(s, uma, em(12, 3))!;
  assert.equal(salasCobertas(s, duas).length, 2);
  assert.equal(salasCobertas(s, alternarCobertura(s, duas, em(4, 4))!).length, 1);
});
teste("parede dobrada por cima de outra não duplica sala", () => {
  assert.equal(salasFechadas([...predio, parede("dupla", [9, 2], [9, 10])]).length, 4);
});
console.log(`${n} testes`);
