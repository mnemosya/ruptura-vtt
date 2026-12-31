import assert from "node:assert/strict";
import { mundoParaAxial } from "../../src/features/vtt/dominio/escalaMapa";
import { iluminar, LUZ_PADRAO, plantaDaLuz, type LuzDaCena } from "../../src/features/vtt/dominio/luz";
import type { AberturaParede, ParedeCena } from "../../src/features/vtt/dominio/paredes";
import { comLuzNaMao, comoVe, portasFechadas, type CenaDaVista, type TokenNaVista } from "../../src/features/vtt/dominio/quemVe";
import { salasFechadas } from "../../src/features/vtt/dominio/salas";
import { segmentosQueTapam, seVe } from "../../src/features/vtt/dominio/visao";
import { tracar } from "../../src/features/vtt/mapa/contornoDaVista";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log("ok", nome); };
const R3 = Math.sqrt(3);
const parede = (id: string, ...ps: [number, number][]): ParedeCena => ({ id, sceneId: "c", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: ps.map(([x, y]) => mundoParaAxial(x * R3, y * R3, 1)) });
const porta = (estado: AberturaParede["estado"], tipo: AberturaParede["tipo"] = "porta"): AberturaParede => ({ id: "p", paredeId: "meio", sceneId: "c", tipo, segmento: 0, t: 0.5, larguraM: 1.2, estado, revision: 1 });
const paredes = [parede("fora", [0, 0], [20, 0], [20, 10], [0, 10], [0, 0]), parede("meio", [10, 0], [10, 10])];
const cena = (ab: AberturaParede[], luz: Partial<LuzDaCena> = {}, o: Partial<CenaDaVista> = {}): CenaDaVista => {
  const il = iluminar({ ...LUZ_PADRAO, ...luz }, plantaDaLuz(salasFechadas(paredes), paredes, ab), []);
  return { segmentos: segmentosQueTapam(paredes, ab), portas: portasFechadas(paredes, ab), il: il.emUso ? il : null, veNoEscuro: [], olharDe: ({ de }) => ({ de, fumacas: [], bancos: [] }), ...o };
};
const tk = (id: string, x: number, y: number, oculto = false): TokenNaVista => ({ id, oculto, centro: { x: x * R3, y: y * R3 }, disco: { x: x * R3, y: y * R3 }, raioM: 0.5 });

teste("vê com o caminho livre; porta aberta e janela deixam ver", () => {
  assert.equal(comoVe(tk("a", 2, 5), tk("b", 8, 5), cena([porta("fechada")])).motivo, "ve");
  assert.equal(comoVe(tk("a", 5, 5), tk("b", 15, 5), cena([porta("aberta")])).motivo, "ve");
  assert.equal(comoVe(tk("a", 5, 5), tk("b", 15, 5), cena([porta(null, "janela")])).motivo, "ve");
});
teste("diz se é parede ou porta fechada, e onde a vista para", () => {
  for (const e of ["fechada", "trancada", "secreta"] as const) assert.equal(comoVe(tk("a", 5, 5), tk("b", 15, 5), cena([porta(e)])).motivo, "porta", e);
  const r = comoVe(tk("a", 5, 2), tk("b", 15, 2), cena([porta("fechada")]));
  assert.equal(r.motivo, "parede");
  assert.ok(Math.abs(r.ponto.x - 10 * R3) < 0.01 && Math.abs(r.ponto.y - 2 * R3) < 0.01);
});
teste("escuro: de longe não vê, de perto e quem vê no escuro sim", () => {
  const breu = { fora: { nivel: 0, cor: "branca" }, energia: false } as Partial<LuzDaCena>;
  assert.equal(comoVe(tk("a", 2, 5), tk("b", 8, 5), cena([], breu)).motivo, "escuro");
  assert.equal(comoVe(tk("a", 7, 5), tk("b", 8, 5), cena([], breu)).motivo, "ve");
  assert.equal(comoVe(tk("a", 2, 5), tk("b", 8, 5), cena([], breu, { veNoEscuro: ["a"] })).motivo, "ve");
});
teste("a lanterna na mão ilumina de onde o token está agora", () => {
  const breu: LuzDaCena = { ...LUZ_PADRAO, fora: { nivel: 0, cor: "branca" }, energia: false, runica: ["a"] };
  const il = iluminar(breu, plantaDaLuz(salasFechadas(paredes), paredes, []), [{ id: "a", centro: tk("a", 9.5, 1).centro, direcao: 0, visivel: true }]), c = cena([], {}, { il });
  const a = tk("a", 2, 5), b = tk("b", 8, 5);
  assert.equal(comoVe(a, b, c).motivo, "escuro");
  assert.equal(comoVe(a, b, { ...c, il: comLuzNaMao(il, new Map([["a", a.centro]])) }).motivo, "ve");
});
teste("névoa e fumaça têm nome próprio", () => {
  const nuvem = { partes: [[[4, 3], [6, 3], [6, 7], [4, 7]].map(([x, y]) => ({ x: x * R3, y: y * R3 }))] };
  assert.equal(comoVe(tk("a", 2, 5), tk("b", 8, 5), cena([], {}, { olharDe: ({ de }) => ({ de, fumacas: [], bancos: [{ alcanceM: 3, nuvem: null }] }) })).motivo, "nevoa");
  assert.equal(comoVe(tk("a", 2, 5), tk("b", 8, 5), cena([], {}, { olharDe: ({ de }) => ({ de, fumacas: [nuvem as never], bancos: [] }) })).motivo, "fumaca");
});
teste("token oculto ninguém vê", () => assert.equal(comoVe(tk("a", 2, 5), tk("b", 3, 5, true), cena([])).motivo, "oculto"));
teste("concorda com a conta da vista do jogador", () => {
  const c = cena([porta("aberta")]);
  for (let i = 0; i < 400; i++) { const a = tk("a", 1 + (i * 7.3) % 18, 1 + (i * 3.1) % 8), b = tk("b", 1 + (i * 5.7) % 18, 1 + (i * 4.9) % 8); assert.equal(comoVe(a, b, c).motivo === "ve", seVe(a.centro, b.centro, c.segmentos)); }
});
teste("o contorno fecha a volta e respeita o furo", () => {
  const W = 60, f = new Float32Array(W * W);
  for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) f[y * W + x] = x > 24 && x < 36 && y > 24 && y < 36 ? 0 : 1;
  const v = tracar(f, W, W);
  assert.equal(v.length, 2);
  for (const c of v) { assert.deepEqual(c[0], c[c.length - 1]); assert.ok(c.length < 14); }
});
console.log(`${n} testes ok`);
