/** Atacar sem combate aberto: a cena no lugar da trilha e o que continua na tela. */
import assert from "node:assert/strict";
import { efeitoNovo } from "../../src/features/vtt/combate/efeitos";
import { aVista, aindaEspera, cenaSemCombate, comCorpos, corposQueMudaram, ehFora, largarTudo, mudancaFora, noCombate, sobrou, somarMudancas } from "../../src/features/vtt/combate/fora";
import { marcaNova, marcasDe } from "../../src/features/vtt/combate/estado";
import { aplicarComando, comecarCombate, reacoesRestantes } from "../../src/features/vtt/combate/modelo";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log(`ok - ${nome}`); };
const quem = [{ id: "a", nome: "A", lado: "pj" as const, paTotal: 3 }, { id: "b", nome: "B", lado: "pn" as const, paTotal: 3 }];
const MIN = 60_000;

teste("a cena sem combate não é um combate, e o combate não é ela", () => {
  assert.equal(ehFora(cenaSemCombate(quem)), true);
  assert.equal(ehFora(comecarCombate(quem, null)), false);
  assert.equal(cenaSemCombate(quem).participantes.length, 2);
});
teste("sem combate, agir e reagir não gastam nada", () => {
  const e = aplicarComando(cenaSemCombate(quem), { t: "acao", id: "a", pa: 2 });
  assert.equal(e.participantes.find((p) => p.id === "a")!.paGasto, 0);
  const antes = e.participantes.find((p) => p.id === "b")!, depois = aplicarComando(e, { t: "reagir", id: "b" }).participantes.find((p) => p.id === "b")!;
  assert.equal(reacoesRestantes(depois), reacoesRestantes(antes));
});
teste("o ataque de fora continua à vista quando o combate começa, e some depois", () => {
  const agora = 100 * MIN, x = { rodada: 0, em: agora - MIN };
  assert.equal(aindaEspera(x, 0, agora), true);
  assert.equal(aindaEspera(x, 1, agora), true);
  assert.equal(aindaEspera(x, 2, agora), false);
  assert.equal(aindaEspera({ rodada: 0, em: agora - 40 * MIN }, 0, agora), false);
});
teste("o que restou de uma luta não volta sem combate", () => {
  assert.equal(aindaEspera({ rodada: 1, em: Date.now() }, 0), false);
  assert.equal(aindaEspera({ rodada: null, em: Date.now() }, 0), false);
  assert.equal(aindaEspera({ rodada: 3, em: 0 }, 4), true);
  assert.equal(aindaEspera({ rodada: 3, em: 0 }, 5), false);
  assert.equal(aindaEspera({ rodada: null, em: 0 }, 5), true);
});
teste("cada mudança de magia vira uma linha, e a soma dá o que está valendo", () => {
  const a = efeitoNovo({ id: "1", magia: "material_barreira", de: "a", pd: 5, usadoEm: 0 }), b = efeitoNovo({ id: "2", magia: "biotica_febre", de: "a", em: "b" });
  const l1 = mudancaFora([], [a, b])!, { efeitos: [x, y] } = somarMudancas([l1]);
  assert.equal(x.usadoEm, null, "sem rodada não há já usado nesta rodada");
  const l2 = mudancaFora([x, y], [{ ...x, pd: 3 }])!;
  assert.deepEqual(l2.tirar, ["2"]);
  const fim = somarMudancas([l1, l2, l2]).efeitos;
  assert.deepEqual(fim.map((e) => [e.id, e.pd]), [["1", 3]]);
  assert.equal(mudancaFora(fim, fim), null);
  assert.deepEqual(somarMudancas([l1, l2, mudancaFora(fim, [])!]).efeitos, []);
});
const estado = (e: ReturnType<typeof cenaSemCombate>, id: string) => e.participantes.find((p) => p.id === id)!.estado;
teste("a Postura fica guardada sem combate e entra no que começar", () => {
  const e = cenaSemCombate(quem), d = aplicarComando(e, { t: "postura", id: "a", qual: "defensiva" }), l1 = mudancaFora([], [], corposQueMudaram(e, d))!;
  const { corpos } = somarMudancas([l1]);
  assert.deepEqual(corpos, { a: { postura: "defensiva" } });
  assert.equal(d.participantes.find((p) => p.id === "a")!.paGasto, 0);
  assert.equal(estado(comCorpos(comecarCombate(quem, null), noCombate(corpos)), "a").postura, "defensiva");
  assert.deepEqual(somarMudancas([l1, mudancaFora([], [], { a: { postura: null } })!]).corpos, {});
});
teste("Mira e agarrão ficam até usar ou soltar, sem um apagar o outro", () => {
  const e = cenaSemCombate(quem), mira = marcaNova({ id: "mira:b", nome: "Mira", valor: 1, onde: "longe", contra: "b", ate: 0 });
  const d = aplicarComando(e, { t: "marca", id: "a", marca: mira }), l1 = mudancaFora([], [], corposQueMudaram(e, d))!;
  const f = aplicarComando(d, { t: "mudarEstado", id: "a", mudar: { agarra: "b" } }), l2 = mudancaFora([], [], corposQueMudaram(d, f))!;
  assert.deepEqual(Object.keys((l2.corpos as Record<string, object>).a), ["agarra"]);
  const { corpos } = somarMudancas([l1, l2].map((l) => JSON.parse(JSON.stringify(l))));
  assert.equal(corpos.a.agarra, "b"); assert.deepEqual(corpos.a.marcas, [mira]);
  // No combate que começar, vale a primeira rodada.
  assert.equal(marcasDe(estado(comCorpos(comecarCombate(quem, null), noCombate(corpos)), "a"), { onde: "ataque", perto: false, contra: "b" }, 1).length, 1);
  assert.deepEqual(somarMudancas([l1, l2, mudancaFora([], [], largarTudo(corpos))!]).corpos, {});
});
teste("agir sem nada para guardar não escreve linha", () => {
  const e = cenaSemCombate(quem), d = aplicarComando(e, { t: "mudarEstado", id: "a", mudar: { marcas: [], oculto: [] } });
  assert.equal(mudancaFora([], [], corposQueMudaram(e, d)), null);
});
teste("o que a manobra causou fica à vista de todos, e no combate vale a ficha", () => {
  const l1 = mudancaFora([], [], aVista([{ id: "b", slug: "caido", por: true }, { id: "b", slug: "agarrado", por: true }]))!, { corpos } = somarMudancas([l1]);
  assert.deepEqual(estado(cenaSemCombate(quem, [], corpos), "b").cond, { caido: 1, agarrado: 1 });
  const l2 = mudancaFora([], [], aVista([{ id: "b", slug: "caido", por: false }]))!;
  assert.deepEqual(somarMudancas([l1, l2]).corpos, { b: { cond: { agarrado: 1 } } });
  assert.deepEqual(somarMudancas([l1, mudancaFora([], [], largarTudo(corpos))!]).corpos, {});
  assert.deepEqual(noCombate(corpos), { b: {} });
});
teste("a condição que sai pela ficha solta quem estava preso", () => {
  const preso = marcaNova({ id: "agarrao", nome: "Agarrão", valor: -2, onde: "escapar", ate: 9999, fica: true }), corpos = { a: { agarra: "b" }, b: { cond: { imobilizado: 1 }, marcas: [preso] } };
  assert.deepEqual(sobrou(corpos, () => ["imobilizado"]), {});
  assert.deepEqual(sobrou(corpos, () => null), {});
  const x = sobrou(corpos, () => []);
  assert.deepEqual(x, { a: { agarra: null }, b: { cond: { imobilizado: 0 }, marcas: [] } });
  assert.deepEqual(somarMudancas([{ corpos }, { corpos: x }]).corpos, {});
});
console.log(`\n${n} testes`);
