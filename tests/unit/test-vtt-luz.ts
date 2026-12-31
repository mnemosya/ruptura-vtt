import { direcaoDoVetor, grausDaDirecao, normalizarDirecao } from "../../src/features/vtt/dominio/direcao";
import { hexParaPixel, hexRotacionar } from "../../src/lib/vtt/hex";
import assert from "node:assert/strict";
import { ATMOSFERA_PADRAO, atmosferaDeJson } from "../../src/features/vtt/dominio/atmosfera";
import { mundoParaAxial } from "../../src/features/vtt/dominio/escalaMapa";
import {
  comFormato, comLuzDoToken, comNivel, corDaLuz, estaClaro, FOCO_NOVO, FORA, iluminar, ligarOuDesligar, LUZ_PADRAO, luzDaSala, luzDeixaVer, luzDeJson, luzDoToken, luzEmUso, lugarMexido,
  interruptoresDaLuz, levaLuz, levarDosJogadores, pontoDaSala, usarInterruptor, mudarSalas, plantaDaLuz, pontosDoTraco, quantaLuz, salaDoPonto, semToken, type Foco, type LuzDaCena, type TokenNaLuz,
} from "../../src/features/vtt/dominio/luz";
import type { AberturaParede, ParedeCena } from "../../src/features/vtt/dominio/paredes";
import { meioDaSala, salasFechadas } from "../../src/features/vtt/dominio/salas";
import { lanternasDe } from "../../src/lib/character/lanternas";
import { segmentosQueTapam } from "../../src/features/vtt/dominio/visao";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log("ok", nome); };
const R3 = Math.sqrt(3);
const em = (x: number, y: number) => mundoParaAxial(x * R3, y * R3, 1), mundo = (x: number, y: number) => ({ x: x * R3, y: y * R3 });
const parede = (id: string, ...ps: [number, number][]): ParedeCena => ({ id, sceneId: "c", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: ps.map(([x, y]) => em(x, y)) });
const porta = (estado: AberturaParede["estado"], tipo: AberturaParede["tipo"] = "porta"): AberturaParede =>
  ({ id: "p", paredeId: "meio", sceneId: "c", tipo, segmento: 0, t: 0.5, larguraM: 1.2, estado, revision: 1 });

// Duas salas de 10 × 10 m, lado a lado, com uma porta no meio da parede entre elas.
const paredes = [parede("fora", [0, 0], [20, 0], [20, 10], [0, 10], [0, 0]), parede("meio", [10, 0], [10, 10])];
const salas = salasFechadas(paredes);
const cena = (l: Partial<LuzDaCena>, tokens: TokenNaLuz[] = [], ab: AberturaParede[] = [porta("fechada")]) => {
  const il = iluminar({ ...LUZ_PADRAO, ...l }, plantaDaLuz(salas, paredes, ab), tokens), seg = segmentosQueTapam(paredes, ab);
  return { il, seg, q: (x: number, y: number) => quantaLuz(il, mundo(x, y), seg), claro: (x: number, y: number) => estaClaro(il, mundo(x, y), seg) };
};
const alvo = (x: number, y: number) => { const sala = salas[salaDoPonto(plantaDaLuz(salas, paredes, []), mundo(x, y))]; return { sala, dentro: meioDaSala(sala) }; };
const foco = (f: Partial<Foco> & { pontos: Foco["pontos"] }): Foco => ({ ...FOCO_NOVO, id: "f", ...f });
const tk = (id: string, x: number, y: number, o: Partial<TokenNaLuz> = {}): TokenNaLuz => ({ id, centro: mundo(x, y), direcao: 0, visivel: true, ...o });
const apagada = mudarSalas(LUZ_PADRAO, [alvo(15, 5)], comNivel(0));

teste("cena sem nada guardado fica como sempre foi", () => {
  for (const v of [null, undefined, 3, [], {}, { salas: "x", focos: 1, fora: [] }]) assert.deepEqual(luzDeJson(v), LUZ_PADRAO);
  assert.deepEqual(atmosferaDeJson({ grade: true }), ATMOSFERA_PADRAO);
  assert.equal(luzEmUso(LUZ_PADRAO), false);
  assert.equal(cena({}).q(5, 5), 1);
});
teste("o que se guarda volta igual, e o que vier torto cai no padrão", () => {
  const l: LuzDaCena = { ...apagada, energia: false, emergencia: true, fora: { nivel: 1, cor: "#aa44ff" }, runica: ["a"], tatica: ["b"], veNoEscuro: ["c"],
    focos: [foco({ pontos: [em(1, 1)] }), foco({ id: "g", formato: "linha", pontos: [em(1, 1), em(2, 2), em(3, 1)], eletrico: false }), foco({ id: "h", formato: "cone", pontos: [em(4, 4)], token: "t", direcao: 60 })] };
  assert.deepEqual(luzDeJson(JSON.parse(JSON.stringify(l))), l);
  const torto = luzDeJson({ focos: [{ id: "a", pontos: [{ q: 1, r: 1 }], raio: 900, abertura: 2, cor: "url(x)", nivel: 7, formato: "domo" }, { id: "b", pontos: [] }, { id: "a", pontos: [{ q: 2, r: 2 }] }, { id: "c", formato: "linha", pontos: [{ q: 1, r: 1 }], token: "t" }], salas: [{ ponto: { q: NaN, r: 1 } }, { ponto: { q: 1, r: 1 }, cor: "__proto__" }] });
  assert.deepEqual(torto.focos.map((f) => [f.id, f.raio, f.abertura, f.cor, f.nivel, f.formato]), [["a", 20, 15, "branca", 2, "redondo"], ["c", 6, 45, "branca", 2, "redondo"]]);
  assert.deepEqual(torto.salas.map((s) => s.cor), ["branca"]);
});
teste("apagar escurece só aquela sala; acender de novo não deixa rastro", () => {
  const c = cena(apagada);
  assert.deepEqual([c.q(5, 5), c.q(18, 5), c.q(30, 5)], [1, 0, 1]);
  const { sala } = alvo(15, 5);
  assert.equal(luzDaSala(apagada, sala).nivel, 0);
  assert.deepEqual(mudarSalas(apagada, [alvo(15, 5)], ligarOuDesligar), LUZ_PADRAO);
});
teste("acender volta ao nível e à cor de antes", () => {
  let l = mudarSalas(LUZ_PADRAO, [alvo(15, 5)], (s) => ({ ...comNivel(1)(s), cor: "ambar" }));
  l = mudarSalas(mudarSalas(l, [alvo(15, 5)], ligarOuDesligar), [alvo(15, 5)], ligarOuDesligar);
  assert.deepEqual([l.salas.length, l.salas[0].nivel, l.salas[0].cor], [1, 1, "ambar"]);
});
teste("todas as salas de uma vez, uma marca por sala", () => {
  const l = mudarSalas(apagada, [alvo(5, 5), alvo(15, 5)], () => ({ cor: "violeta" }));
  assert.deepEqual(l.salas.map((s) => [s.nivel, s.cor]).sort(), [[0, "violeta"], [2, "violeta"]]);
});
teste("sem energia: salas e focos elétricos apagam, o resto fica", () => {
  const focos = [foco({ pontos: [em(-5, 5)] }), foco({ id: "g", pontos: [em(-20, 5)], eletrico: false }), foco({ id: "h", pontos: [em(0, 0)], token: "t" })];
  const c = cena({ energia: false, fora: { nivel: 0, cor: "branca" }, focos }, [tk("t", -40, 5)]);
  assert.deepEqual([c.q(5, 5), c.q(-5, 5), c.q(-20, 5), c.q(-40, 5)], [0, 0, 1, 1]);
  assert.equal(cena({ energia: false, emergencia: true }).il.salas.every((s) => s.forca === 0.5 && s.cor === "vermelha"), true);
});
teste("sensor: só com alguém dentro, e token escondido não entrega", () => {
  const l = mudarSalas(LUZ_PADRAO, [alvo(15, 5)], () => ({ sensor: true }));
  const estado = (t: TokenNaLuz[]) => { const i = cena(l, t).il; return i.salas[salaDoPonto(i.planta, mundo(15, 5))]; };
  assert.deepEqual([estado([]).forca, estado([]).espera, estado([tk("a", 15, 5)]).forca, estado([tk("a", 5, 5)]).forca, estado([tk("a", 15, 5, { visivel: false })]).forca], [0, true, 1, 0, 0]);
});
teste("porta aberta e janela deixam a luz passar; fechada, só a fresta", () => {
  for (const [ab, perto, longe] of [[porta("aberta"), true, true], [porta(null, "janela"), true, true], [porta("fechada"), true, false]] as const) {
    const c = cena(apagada, [], [ab]);
    assert.deepEqual([c.claro(10.5, 5), c.claro(12, 5), c.claro(10.5, 9)], [perto, longe, false], String(ab.estado));
  }
});
teste("foco: clareia até o raio, e a parede segura", () => {
  const c = cena({ fora: { nivel: 0, cor: "branca" }, salas: mudarSalas(LUZ_PADRAO, [alvo(5, 5), alvo(15, 5)], comNivel(0)).salas, focos: [foco({ pontos: [em(8, 5)] })] });
  assert.deepEqual([c.claro(4, 5), c.claro(1, 5), c.claro(12, 5)], [true, false, false]);
});
teste("cone: só para onde aponta, na abertura dele", () => {
  const c = cena({ fora: { nivel: 0, cor: "branca" }, focos: [foco({ formato: "cone", pontos: [em(40, 40)], direcao: 90, abertura: 60 })] });
  assert.deepEqual([c.claro(40, 44), c.claro(41.5, 44), c.claro(44, 40), c.claro(40, 36)], [true, true, false, false]);
});
teste("linha: ilumina ao longo do traço todo, quinas inclusive", () => {
  const c = cena({ fora: { nivel: 0, cor: "branca" }, focos: [foco({ formato: "linha", raio: 3, pontos: [em(40, 40), em(60, 40), em(60, 60)] })] });
  assert.deepEqual([c.claro(50, 41), c.claro(60, 50), c.claro(62, 50), c.claro(50, 50)], [true, true, true, false]);
  assert.equal(pontosDoTraco([mundo(0, 0), mundo(4, 0), mundo(4, 4)], 1).length, 9);
});
teste("preso ao token: anda e vira com ele, e some se ele sair", () => {
  const focos = [foco({ formato: "cone", pontos: [em(0, 0)], token: "t", direcao: 0 })], fora = { nivel: 0, cor: "branca" } as const;
  assert.deepEqual([[40, 44], [44, 40]].map(([x, y]) => cena({ fora, focos }, [tk("t", 40, 40, { direcao: 90 })]).claro(x, y)), [true, false]);
  assert.equal(cena({ fora, focos }).il.luzes.length, 0);
  const l = { ...LUZ_PADRAO, focos, runica: ["t"], veNoEscuro: ["t", "u"] };
  const copia = comLuzDoToken(l, luzDoToken(l, "t"), "v");
  assert.deepEqual([copia.focos.map((f) => f.token), copia.runica, copia.veNoEscuro, new Set(copia.focos.map((f) => f.id)).size], [["t", "v"], ["t", "v"], ["t", "u", "v"], 2]);
  assert.deepEqual(semToken(copia, "t"), { ...LUZ_PADRAO, focos: [copia.focos[1]], runica: ["v"], veNoEscuro: ["u", "v"] });
  assert.equal(semToken(l, "z"), l);
  assert.equal(comLuzDoToken(l, luzDoToken(l, "z"), "v"), l);
});
teste("lanternas do livro, à frente do token: rúnica até 10 m, tática até 15 m e mais estreita", () => {
  const fora = { nivel: 0, cor: "branca" } as const, t = [tk("t", 40, 40)];
  const r = cena({ fora, runica: ["t"] }, t), a = cena({ fora, tatica: ["t"] }, t);
  assert.deepEqual([r.claro(49, 40), r.claro(31, 40), r.claro(50, 40)], [true, false, false]);
  assert.deepEqual([r.claro(44, 43), a.claro(44, 43)], [true, false]);
  assert.deepEqual([a.claro(54, 40), a.claro(31, 40), a.claro(55, 40)], [true, false, false]);
  assert.deepEqual([levaLuz(r.il, "t"), levaLuz(r.il, "u")], [true, false]);
});
teste("no escuro: a 1,5 m se vê; quem vê no escuro, sempre", () => {
  const { il, seg } = cena({ fora: { nivel: 0, cor: "branca" } }), ve = (x: number, veNoEscuro = false) => luzDeixaVer(il, [{ de: mundo(40, 40), veNoEscuro }], mundo(x, 40), seg);
  assert.deepEqual([ve(41.4), ve(42), ve(60, true)], [true, false, true]);
});
teste("trocar de formato e voltar não tira a luz do lugar", () => {
  const f = foco({ pontos: [em(5, 5)], token: "t" }), linha = comFormato(f, "linha"), volta = comFormato(linha, "cone");
  assert.deepEqual([linha.pontos.length, linha.token, volta.formato], [2, null, "cone"]);
  assert.ok(Math.hypot(volta.pontos[0].q - f.pontos[0].q, volta.pontos[0].r - f.pontos[0].r) < 0.01);
});
teste("cor personalizada: a mesma conta das cores da prancheta", () => {
  assert.equal(corDaLuz("ambar").amostra, "#ffb35a");
  const c = corDaLuz("#ff9d2e");
  assert.deepEqual([c.nome, c.luz, c.amostra], ["Personalizada", [255, 157, 46], "#ff9d2e"]);
  assert.equal(corDaLuz("#ffffff").tinta, null);
  assert.equal(corDaLuz("nada"), corDaLuz("branca"));
});
teste("porta entre dois lados de fora não é vão", () => {
  const w = [parede("meio", [0, 0], [10, 0])];
  assert.equal(plantaDaLuz([], w, [porta("aberta")]).vaos.length, 0);
  assert.equal(salaDoPonto(plantaDaLuz([], w, []), mundo(1, 1)), FORA);
});
teste("só carrega a lanterna quem tem o item", () => {
  const item = (o: object) => [{ itemSlug: "x", itemNome: "X", quantidade: 1, estado: "mochila", ...o }];
  const r = (o: object) => { const l = lanternasDe(item(o)); return [l.runica, l.tatica]; };
  assert.deepEqual(r({ itemSlug: "ferramentas_e_utilidades_lanterna_runica", itemNome: "Farol velho" }), [true, false]);
  assert.deepEqual(r({ itemSlug: "handout:1", itemNome: "LANTERNA TÁTICA" }), [false, true]);
  assert.deepEqual(r({ itemNome: "Lanterna rúnica", estado: "abrigo" }), [false, false]);
  assert.deepEqual(r({ itemNome: "Lanterna rúnica", quantidade: 0 }), [false, false]);
  assert.deepEqual([lanternasDe(undefined), lanternasDe([null, 3])], [{ runica: false, tatica: false }, { runica: false, tatica: false }]);
});
teste("a lanterna do jogador sobrevive à escrita do narrador", () => {
  const l = (runica: string[], tatica: string[] = []): LuzDaCena => ({ ...LUZ_PADRAO, energia: false, runica, tatica });
  const r = levarDosJogadores({ ...l(["a", "b"]), energia: true }, l(["a", "b"]), l(["b", "c"], ["d"]));
  assert.deepEqual([r.energia, r.runica, r.tatica], [true, ["b", "c"], ["d"]]);
  const meu = l(["a", "z"]);
  assert.equal(levarDosJogadores(meu, l(["a"]), l(["a"])).runica, meu.runica);
});
teste("a lanterna sozinha não muda a luz das salas", () => {
  assert.deepEqual([cena({ runica: ["a"] }).il.salasPintadas, cena({ energia: false, runica: ["a"] }).il.salasPintadas], [false, true]);
  assert.equal(lugarMexido(apagada), true);
});
teste("o banco grava só a lista da lanterna e o resto continua aceso", () => {
  const a = atmosferaDeJson({ atmosfera: { luz: { runica: ["a"] } } });
  assert.deepEqual([a.luz.energia, a.luz.fora.nivel, a.luz.runica, luzEmUso(a.luz)], [true, 2, ["a"], true]);
});
teste("a lâmpada aparece na porta da sala de quem está a até 2,5 m", () => {
  const quem = (x: number, y: number, l = apagada) => { const pl = plantaDaLuz(salas, paredes, [porta("fechada")]); return interruptoresDaLuz(l, pl, { tokens: [{ id: "t", centro: mundo(x, y) }] }).get("p"); };
  const dir = salaDoPonto(plantaDaLuz(salas, paredes, []), mundo(15, 5));
  assert.deepEqual(quem(12.4, 5), { sala: dir, token: "t", ligada: false, cor: "branca" });
  assert.equal(quem(12.6, 5), undefined);
  assert.equal(quem(8, 5)?.ligada, true);
  assert.equal(quem(12, 5, LUZ_PADRAO), undefined);
  assert.equal(quem(12, 5, mudarSalas(apagada, [alvo(15, 5)], () => ({ interruptor: false }))), undefined);
  assert.equal(quem(12, 5, { ...LUZ_PADRAO, energia: false })?.ligada, false);
});
teste("corredor só tem interruptor se o narrador ligar", () => {
  const w = [parede("fora", [0, 0], [20, 0], [20, 8], [0, 8], [0, 0]), parede("meio", [0, 3], [20, 3])], ss = salasFechadas(w);
  const pl = plantaDaLuz(ss, w, [porta("aberta")]), k = salaDoPonto(pl, mundo(10, 1.5)), a = { sala: ss[k], dentro: meioDaSala(ss[k]) };
  const l = mudarSalas(LUZ_PADRAO, [a], comNivel(0)), ve = (x: LuzDaCena) => interruptoresDaLuz(x, pl, { tokens: [{ id: "t", centro: mundo(10, 1.5) }] }).size;
  assert.deepEqual([pl.salas[k].longa, ve(l), ve(mudarSalas(l, [a], () => ({ interruptor: true })))], [true, 0, 1]);
});
teste("o interruptor volta ao nível de antes e a sala continua guardada", () => {
  const baixa = mudarSalas(LUZ_PADRAO, [alvo(15, 5)], comNivel(1)), off = usarInterruptor(baixa, alvo(15, 5), false), on = usarInterruptor(off, alvo(15, 5), true);
  assert.deepEqual([off.salas[0].nivel, on.salas[0].nivel, on.salas.length], [0, 1, 1]);
  assert.equal(usarInterruptor(apagada, alvo(15, 5), true).salas.length, 1);
  assert.equal(usarInterruptor(LUZ_PADRAO, alvo(15, 5), true), LUZ_PADRAO);
  assert.deepEqual(usarInterruptor(LUZ_PADRAO, alvo(15, 5), false).salas[0].ponto, pontoDaSala(LUZ_PADRAO, alvo(15, 5)));
});
teste("desfazer do narrador não mexe no que o jogador acendeu depois", () => {
  const vermelha = mudarSalas(apagada, [alvo(15, 5)], () => ({ cor: "vermelha" })), depois = usarInterruptor(vermelha, alvo(15, 5), true);
  const r = levarDosJogadores(apagada, vermelha, depois).salas[0];
  assert.deepEqual([r.nivel, r.cor], [2, "branca"]);
  assert.equal(levarDosJogadores(LUZ_PADRAO, apagada, apagada).salas.length, 0);
});
teste("a luz do token aponta para onde a alça de girar está", () => {
  for (let d = 0; d < 6; d++) {
    const alca = hexParaPixel(hexRotacionar({ q: 1, r: 0 }, d), 1), a = grausDaDirecao(d) * Math.PI / 180, m = Math.hypot(alca.x, alca.y);
    assert.ok(Math.hypot(Math.cos(a) - alca.x / m, Math.sin(a) - alca.y / m) < 1e-9, `direção ${d}`);
  }
});
teste("sem grade o token olha para qualquer ângulo; com grade, para o lado mais perto", () => {
  for (const g of [0, 17, 95.5, 181, 300, 359.99]) {
    const x = Math.cos(g * Math.PI / 180), y = Math.sin(g * Math.PI / 180), volta = Math.abs(grausDaDirecao(direcaoDoVetor(x, y, true)) - g);
    assert.ok(Math.min(volta, 360 - volta) < 0.05, `${g}`);
    const lado = direcaoDoVetor(x, y, false), falta = Math.abs(grausDaDirecao(lado) - g);
    assert.ok(Number.isInteger(lado) && lado >= 0 && lado < 6 && Math.min(falta, 360 - falta) <= 30);
  }
  assert.deepEqual([normalizarDirecao(-1), normalizarDirecao(5.9999), normalizarDirecao(6.25)], [5, 0, 0.25]);
});
console.log(`\n${n} testes da luz`);
