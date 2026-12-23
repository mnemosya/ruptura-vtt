import assert from "node:assert/strict";
import { atmosferaDeJson } from "../../src/features/vtt/dominio/atmosfera";
import { acompanhar, marcasDaMesa, marcasDeJson, type AlvoAcompanhado, MEMORIA_VAZIA, type Memoria } from "../../src/features/vtt/dominio/ultimaPosicao";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log("ok", nome); };
const M = Math.sqrt(3), p = (x: number, y: number) => ({ x: x * M, y: y * M });
/** Quem olha vê tudo até x = 10 m. */
const corredor = (q: { x: number }) => q.x < 10 * M - 1e-6;
const alvo = (x: number, y: number, visto: boolean): AlvoAcompanhado => ({ id: "b", nome: "Batedor", sigla: "BA", centro: p(x, y), disco: p(x, y), raioM: 0.5, visto });
const anda = (xs: [number, number][], ve = corredor, portas: { x: number; y: number }[] = [], m: Memoria = MEMORIA_VAZIA) =>
  xs.reduce((a, [x, y]) => acompanhar(a, [alvo(x, y, ve(p(x, y)))], ve, portas), m);
const perto = (a: { x: number; y: number }, x: number, y: number) => assert.ok(Math.hypot(a.x / M - x, a.y / M - y) < 0.01, `${a.x / M},${a.y / M} ≠ ${x},${y}`);

teste("à vista não há marca; ao sair, fica onde foi visto, com seta e 4 m de rastro", () => {
  const dentro = anda([[3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0]]);
  assert.equal(dentro.marcas.length, 0);
  const [m] = anda([[10, 0]], corredor, [], dentro).marcas;
  perto(m.lugar, 9, 0);
  assert.ok(Math.abs(m.seta!) < 1e-6);
  assert.equal(m.rastro.length, 4);
  m.rastro.forEach((q, i) => perto(q, 8 - i, 0));
});
teste("depois de sumir, para onde ele for não muda nada", () => {
  const a = anda([[8, 0], [9, 0], [10, 0]]), b = anda([[12, 3], [14, 9]], corredor, [], a);
  assert.equal(b, a);
});
teste("parado quando a vista foi embora: sem seta e sem rastro", () => {
  const a = anda([[7, 0], [8, 0]]), [m] = acompanhar(a, [alvo(8, 0, false)], () => false, []).marcas;
  perto(m.lugar, 8, 0);
  assert.equal(m.seta, null);
  assert.equal(m.rastro.length, 0);
});
teste("some quando alguém vê por onde ele foi, e quando ele reaparece", () => {
  const a = anda([[8, 0], [9, 0], [10, 0], [14, 0]]);
  assert.equal(acompanhar(a, [alvo(14, 0, false)], (q) => q.x < 9.9 * M, []).marcas.length, 1, "rever só o corredor não apaga");
  assert.equal(acompanhar(a, [alvo(14, 0, false)], (q) => q.x < 12 * M, []).marcas.length, 0);
  assert.equal(anda([[5, 0]], corredor, [], a).marcas.length, 0);
});
teste("para antes da porta e aponta para ela", () => {
  const [m] = anda([[6, 0], [7, 0], [8, 0], [9, 0], [10, 0]], corredor, [p(9.5, 0)]).marcas;
  perto(m.lugar, 8, 0);
  assert.ok(Math.abs(m.seta!) < 1e-6);
  perto(m.rastro[0], 7, 0);
});
teste("inimigo que ninguém viu, escondido ou apagado pelo narrador não deixa marca", () => {
  assert.equal(anda([[12, 0], [13, 0]]).marcas.length, 0);
  assert.equal(acompanhar(anda([[8, 0]]), [], corredor, []).marcas.length, 0);
});
teste("apagado ou escondido depois de sair de vista: a marca fica até alguém olhar", () => {
  const a = anda([[8, 0], [9, 0], [10, 0]]);
  assert.equal(acompanhar(a, [], corredor, []).marcas.length, 1);
  assert.equal(acompanhar(a, [], () => true, []).marcas.length, 0);
});
teste("num salto sem o caminho, a marca não fica no destino", () => {
  const [m] = anda([[8, 0], [16, 0]]).marcas;
  perto(m.lugar, 8, 0);
  assert.ok(m.alem.x / M < 11, "sumiu na beirada da vista");
});
teste("nada mudou: mesma memória", () => {
  const a = anda([[8, 0]]);
  assert.equal(anda([[8, 0]], corredor, [], a), a);
});
teste("guarda e lê do navegador; dado torto fica de fora", () => {
  const { marcas } = anda([[8, 0], [9, 0], [10, 0]]);
  assert.deepEqual(marcasDeJson(JSON.parse(JSON.stringify(marcas))), marcas);
  assert.deepEqual(marcasDeJson([null, 3, { id: "x" }, { ...marcas[0], lugar: { x: "a" } }]), []);
  assert.deepEqual(marcasDeJson("não"), []);
});
teste("sumiu um instante atrás do batente: o rastro continua; depois disso, recomeça", () => {
  const passa = (volta: number) => {
    const olha = (m: Memoria, x: number, visto: boolean, agora: number) => acompanhar(m, [alvo(x, 0, visto)], (q) => visto && q.x < 10 * M, [], agora);
    let m = MEMORIA_VAZIA;
    for (const x of [3, 4, 5, 6]) m = olha(m, x, true, 0);
    m = olha(olha(m, 7, false, 100), 8, true, volta);
    return olha(olha(m, 9, true, volta), 10, false, volta).marcas[0].rastro.length;
  };
  assert.equal(passa(600), 4);
  assert.equal(passa(9000), 1);
});
teste("narrador: vale a marca mais nova, e nenhuma enquanto alguém o vê", () => {
  const sai = (x: number, agora: number) => acompanhar(anda([[x, 0]]), [alvo(x, 0, false)], () => false, [], agora);
  assert.deepEqual(marcasDaMesa([sai(4, 2), sai(6, 9), sai(8, 5)]).map((m) => m.quando), [9]);
  assert.deepEqual(marcasDaMesa([sai(4, 2), anda([[5, 0]])]), []);
});
teste("a opção da cena começa desligada", () => {
  assert.equal(atmosferaDeJson({}).ultimaPosicao, false);
  assert.equal(atmosferaDeJson({ atmosfera: { ultimaPosicao: true } }).ultimaPosicao, true);
});
console.log(n, "ok");
