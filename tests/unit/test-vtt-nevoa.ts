import assert from "node:assert/strict";
import { ALCANCE_NO_NEVOEIRO, ATMOSFERA_PADRAO, PENALIDADE_NO_NEVOEIRO, atmosferaDeJson, alcanceDoEfeito, penalidadeDoEfeito, prazoAgora, rodadasQueFaltam } from "../../src/features/vtt/dominio/atmosfera";
import { regiaoDaArea, type ParametrosArea } from "../../src/features/vtt/dominio/areaEfeito";
import { mundoParaAxial } from "../../src/features/vtt/dominio/escalaMapa";
import { quantoSeVeDeCada } from "../../src/features/vtt/mapa/nevoa/useNevoaDaCena";
import { andarMedida, medidaDaArea } from "../../src/features/vtt/ferramentas/medidaDaArea";
import { pararPrazos } from "../../src/features/vtt/shell/areas/useEfeitosDasAreas";
import { alcancaNaNevoa, dentroDaNuvem, nuvemDaRegiao, quantoSeVe, vistaDaFonte, type Banco, type Olhar } from "../../src/features/vtt/dominio/nevoa";
import { bordaDoObjeto } from "../../src/features/vtt/dominio/objetosOpacos";
import type { AberturaParede, ParedeCena } from "../../src/features/vtt/dominio/paredes";
import { prepararCampo, verDe } from "../../src/features/vtt/dominio/viagemDaLuz";
import { aberturaDeixaFumaca, dentroDoPoligono, poligonoVisivel, segmentosQueTapam, seVe, type P, type Segmento } from "../../src/features/vtt/dominio/visao";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log("ok", nome); };
const R3 = Math.sqrt(3);
/** Tudo em metros. */
const em = (x: number, y: number): P => ({ x: x * R3, y: y * R3 });
const ax = (x: number, y: number) => mundoParaAxial(x * R3, y * R3, 1);
const nuvem = (p: ParametrosArea, paredes: Segmento[] = []) => nuvemDaRegiao(regiaoDaArea(p, 1)!, paredes);
const bola = (x: number, y: number, raioM: number, paredes: Segmento[] = []) => nuvem({ tipo: "esfera", origem: ax(x, y), raioM, alturaM: null, nivelOrigemM: null }, paredes);
const muro: Segmento = { a: em(5, -20), b: em(5, 20) };
const parede = (...ps: [number, number][]): ParedeCena => ({ id: "w", sceneId: "c", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: ps.map(([x, y]) => ax(x, y)) });
const olhar = (x: number, y: number, o: Partial<Olhar> = {}): Olhar => ({ de: em(x, y), fumacas: [], bancos: [], ...o });
const caixa = { minX: -200, minY: -200, maxX: 200, maxY: 200 };

teste("a fumaça para na parede", () => {
  const livre = bola(2, 0, 5), presa = bola(2, 0, 5, [muro]);
  assert.ok(dentroDaNuvem(em(6, 0), livre));
  assert.ok(!dentroDaNuvem(em(6, 0), presa) && dentroDaNuvem(em(4.8, 0), presa) && dentroDaNuvem(em(-2, 0), presa));
});
teste("porta aberta deixa a fumaça passar; fechada e janela não", () => {
  const w = parede([5, -10], [5, 10]), ab = (tipo: "porta" | "janela", estado: AberturaParede["estado"]) => ({ id: "a", paredeId: "w", segmento: 0, t: 0.5, larguraM: 2, tipo, estado }) as AberturaParede;
  const passa = (a: AberturaParede) => dentroDaNuvem(em(6, 0), bola(2, 0, 5, segmentosQueTapam([w], [a], aberturaDeixaFumaca)));
  assert.deepEqual([passa(ab("porta", "aberta")), passa(ab("porta", "fechada")), passa(ab("janela", "aberta"))], [true, false, false]);
});
teste("todas as formas viram nuvem e contêm o próprio meio", () => {
  const o = ax(0, 0), formas: [ParametrosArea, P][] = [
    [{ tipo: "cone", origem: o, direcaoGraus: 0, alcanceM: 6 }, em(4, 0)],
    [{ tipo: "faixa", origem: o, direcaoGraus: 90, comprimentoM: 6, larguraM: 2 }, em(0, 3)],
    [{ tipo: "linha", origem: o, direcaoGraus: 0, comprimentoM: 6, modo: "traco_fino" }, em(3, 0.3)],
    [{ tipo: "cubo", origem: o, direcaoGraus: 0, ladoM: 4 }, em(2, 2)],
    [{ tipo: "parede", pontos: [ax(0, 0), ax(6, 0), ax(6, 6)], alturaM: 3 }, em(6, 4)],
    [{ tipo: "personalizada", pontos: [ax(0, 0), ax(8, 0), ax(8, 2), ax(2, 2), ax(2, 8), ax(0, 8)] }, em(1, 6)],
  ];
  for (const [p, dentro] of formas) assert.ok(dentroDaNuvem(dentro, nuvem(p)), p.tipo);
});
teste("forma torta não atravessa a parede de um pedaço para o outro", () => {
  const p: ParametrosArea = { tipo: "parede", pontos: [ax(0, 0), ax(10, 0)], alturaM: 3 };
  assert.ok(!dentroDaNuvem(em(8, 0), nuvem(p, [{ a: em(6, -5), b: em(6, 5) }])));
});

teste("através da fumaça ninguém aparece; na frente dela, sim", () => {
  const f = [bola(5, 0, 2)], o = olhar(0, 0, { fumacas: f });
  assert.deepEqual([quantoSeVe(o, em(2, 0), 0.5), quantoSeVe(o, em(5, 0), 0.5), quantoSeVe(o, em(9, 0), 0.5), quantoSeVe(o, em(5, 5), 0.5)], [2, 0, 0, 2]);
});
teste("dentro da fumaça: 1,5 m em volta, com metade do token na beira", () => {
  const o = olhar(0, 0, { fumacas: [bola(0, 0, 5)] });
  assert.deepEqual([1, 1.5, 1.8, 2, 3].map((d) => quantoSeVe(o, em(d, 0), 0.5)), [2, 1, 1, 0, 0]);
});
teste("quem enxerga na fumaça não perde nada", () => assert.equal(quantoSeVe(olhar(0, 0), em(9, 0), 0.5), 2));

const cena = (alcanceM: number, cobertas?: Banco["cobertas"]): Banco => ({ alcanceM, nuvem: null, cobertas });
teste("no nevoeiro a vista acaba no alcance do livro", () => {
  for (const m of [20, 10, 3]) {
    const o = olhar(0, 0, { bancos: [cena(m)] });
    assert.deepEqual([m - 1, m, m + 1].map((d) => quantoSeVe(o, em(d, 0), 0.5)), [2, 1, 0], `${m} m`);
  }
});
teste("só o trecho dentro da névoa gasta a vista", () => {
  const b: Banco = { alcanceM: 3, nuvem: bola(10, 0, 5) };
  assert.ok(alcancaNaNevoa(em(0, 0), em(7.9, 0), [b]) && !alcancaNaNevoa(em(0, 0), em(8.1, 0), [b]));
  // Raspando a borda: menos de 3 m de névoa no caminho, a vista passa.
  assert.ok(alcancaNaNevoa(em(0, 4.9), em(30, 4.9), [b]));
});
teste("sala coberta não tem nevoeiro", () => {
  const sala = [[em(1, -5), em(9, -5), em(9, 5), em(1, 5)]], b = cena(3, [sala]);
  assert.ok(alcancaNaNevoa(em(5, 0), em(8.9, 0), [b]));
  assert.ok(alcancaNaNevoa(em(5, 0), em(11.9, 0), [b]) && !alcancaNaNevoa(em(5, 0), em(12.1, 0), [b]));
  // Um pátio aberto dentro da sala volta a ter.
  const comPatio = cena(3, [[...sala, [em(4, -1), em(6, -1), em(6, 1), em(4, 1)]]]);
  assert.ok(!alcancaNaNevoa(em(1.5, 0), em(11, 0), [comPatio]) && alcancaNaNevoa(em(1.5, 0), em(9.9, 0), [comPatio]));
});
teste("duas névoas no mesmo lugar: vale a mais fechada", () => {
  const dois = [cena(20), cena(3)];
  assert.ok(alcancaNaNevoa(em(0, 0), em(2.9, 0), dois) && !alcancaNaNevoa(em(0, 0), em(3.1, 0), dois));
});
teste("o que a fonte vê: de fora para na fumaça, de dentro só o vão", () => {
  const f = [bola(6, 0, 2)], ve = (x: number, q: P) => vistaDaFonte(olhar(x, 0, { fumacas: f }), [], caixa).some((c) => dentroDoPoligono(q, c));
  assert.ok(ve(0, em(3, 0)) && !ve(0, em(6, 0)) && !ve(0, em(12, 0)) && ve(0, em(-9, 0)));
  assert.ok(ve(6, em(7.4, 0)) && !ve(6, em(7.7, 0)) && !ve(6, em(0, 0)));
});

const caixote = bordaDoObjeto([{ q: 3, r: 0 }]);
teste("objeto que tapa: ele aparece, o que está atrás não", () => {
  const c = { x: 3 * R3, y: 0 }, o = em(0, 0);
  assert.ok(seVe(o, c, caixote) && seVe(o, { x: c.x + 0.8, y: 0 }, caixote));
  assert.ok(!seVe(o, em(6, 0), caixote) && seVe(o, em(1, 0), caixote) && seVe(o, em(3, 4), caixote));
});
teste("quem está em cima do objeto enxerga para fora", () => {
  assert.ok(seVe({ x: 3 * R3, y: 0 }, em(9, 1), caixote));
  assert.ok(poligonoVisivel({ x: 3 * R3, y: 0 }, caixote, caixa).some((p) => Math.abs(p.x) > 100));
});
teste("a luz da tela corta no objeto igual à conta da mesa", () => {
  const segs = [...caixote, muro], campo = prepararCampo(segs, caixa);
  for (const o of [em(0, 0), em(1, 3), { x: 3 * R3, y: 0 }]) {
    const luz = verDe(campo, o), poli: P[] = [];
    for (let i = 0; i < luz.length; i += 2) poli.push({ x: luz[i], y: luz[i + 1] });
    for (let i = 0; i < 400; i++) {
      const q = em(-8 + (i % 20) * 0.83 + 0.013, -8 + Math.floor(i / 20) * 0.83 + 0.017);
      assert.equal(dentroDoPoligono(q, poli), seVe(o, q, segs), `${o.x},${o.y} → ${q.x},${q.y}`);
    }
  }
});
teste("objeto comprido e objeto torto fecham a borda", () => {
  const reto = bordaDoObjeto([0, 1, 2, 3].map((q) => ({ q, r: 0 }))), torto = bordaDoObjeto([{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: 1 }]);
  assert.equal(reto.length, 4);
  const saldo = new Map<string, number>(), k = (p: P) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`;
  for (const s of torto) { saldo.set(k(s.a), (saldo.get(k(s.a)) ?? 0) + 1); saldo.set(k(s.b), (saldo.get(k(s.b)) ?? 0) - 1); }
  assert.ok([...saldo.values()].every((v) => v === 0));
  assert.ok(!seVe(em(-3, 0), em(9, 0), reto) && !seVe(em(-3, 0), em(6, 0), torto));
});

teste("cena sem efeito, efeito torto e efeito certo", () => {
  assert.deepEqual(atmosferaDeJson({ atmosfera: { efeitos: [], veFumaca: "x", opacos: [1, "a", "a"], nevoaDaCena: 4 } }), { ...ATMOSFERA_PADRAO, opacos: ["a"] });
  const a = atmosferaDeJson({ atmosfera: { efeitos: { a: { tipo: "fumaca", rodadas: 6, desde: 3 }, b: { tipo: "lava" }, c: { tipo: "nevoa", rodadas: -1 }, d: { tipo: "iridescente" } }, nevoaDaCena: { rodadas: 4 } } });
  assert.deepEqual(a.efeitos, { a: { tipo: "fumaca", rodadas: 6, desde: 3 }, c: { tipo: "nevoa", rodadas: null, desde: null } });
  assert.deepEqual(a.nevoaDaCena, { visivel: true, rodadas: 4, desde: null });
  assert.deepEqual(atmosferaDeJson({ atmosfera: a }), a);
});
teste("rodadas: descem com o combate e voltam com ele", () => {
  const e = prazoAgora(6, 3);
  assert.deepEqual([3, 4, 8, 9, 12, 3, 2].map((r) => rodadasQueFaltam(e, r)), [6, 5, 1, 0, 0, 6, 6]);
  assert.equal(rodadasQueFaltam(e, null), 6);
  // Posta antes do combate: conta da primeira rodada.
  assert.deepEqual([1, 2].map((r) => rodadasQueFaltam(prazoAgora(6, null), r)), [6, 5]);
  assert.equal(rodadasQueFaltam(prazoAgora(null, 3), 9), null);
});
teste("alcance e penalidade do livro", () => {
  assert.deepEqual([0, 1, 2].map((d) => [ALCANCE_NO_NEVOEIRO[d], PENALIDADE_NO_NEVOEIRO[d]]), [[20, 0], [10, 1], [3, 2]]);
  assert.deepEqual([alcanceDoEfeito("nevoa"), penalidadeDoEfeito("nevoa"), alcanceDoEfeito("fumaca"), penalidadeDoEfeito("fumaca")], [3, 2, null, 0]);
});
teste("fim do combate: a conta para onde estava, até a esgotada", () => {
  const a = atmosferaDeJson({ atmosfera: { efeitos: { x: { tipo: "fumaca", rodadas: 6, desde: 2 }, y: { tipo: "fumaca", rodadas: 2, desde: 1 }, z: { tipo: "nevoa" } }, nevoaDaCena: { rodadas: 4, desde: 3 } } });
  const p = pararPrazos(a, 4);
  assert.deepEqual([p.efeitos.x.rodadas, p.efeitos.y.rodadas, p.efeitos.z.rodadas, p.nevoaDaCena!.rodadas], [4, 0, null, 3]);
  assert.ok([...Object.values(p.efeitos), p.nevoaDaCena!].every((e) => e.desde === null));
  assert.deepEqual(atmosferaDeJson({ atmosfera: JSON.parse(JSON.stringify(p)) }), p);
});
teste("medida da área anda de metro em metro, dentro do limite", () => {
  const e = (raioM: number): ParametrosArea => ({ tipo: "esfera", origem: ax(0, 0), raioM, alturaM: null, nivelOrigemM: null });
  const vai = (m: number, p: -1 | 1) => medidaDaArea(andarMedida(e(m), p))!.metros;
  assert.deepEqual([vai(3, 1), vai(3, -1), vai(2.4, 1), vai(2.4, -1), vai(1, -1)], [4, 2, 3, 2, 1]);
  const max = medidaDaArea(e(1))!.maximo;
  assert.equal(vai(max, 1), max);
});
teste("aliado atrás da parede fica fora da conta; atrás da fumaça entra como escondido", () => {
  const olhar: Olhar = { de: em(0, 0), fumacas: [bola(5, 0, 2)], bancos: [] };
  const alvo = (id: string, x: number, y: number) => ({ id, centro: em(x, y), disco: em(x, y), raioM: 0.5 });
  const lado: Segmento = { a: em(-3, -5), b: em(-3, 5) };
  const r = quantoSeVeDeCada([olhar], [alvo("parede", -6, 0), alvo("fumaca", 9, 0), alvo("livre", 0, 4)], [lado]);
  assert.deepEqual([...r], [["fumaca", 0], ["livre", 2]]);
});
console.log(`\n${n} testes ok`);
