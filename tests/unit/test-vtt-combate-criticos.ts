/**
 * O sucesso crítico: o que cada propriedade causa, quanto dura e como a cena
 * mostra. Os números da cena são os das pranchetas ATR (opção B) e ATS (opção E).
 * Uso: npx tsx tests/unit/test-vtt-combate-criticos.ts
 */
import assert from "node:assert/strict";
import type { TableLogEntry } from "../../src/lib/table";
import type { Character } from "../../src/lib/character";
import { esquecer, segurar, soltar, soltarTudo } from "../../src/features/vtt/combate/animacao/ateOImpacto";
import { CONDICAO_EM, type CriticoNaCena, FORCA, PARADA } from "../../src/features/vtt/combate/animacao/criticos";
import { montarCena, posesDaCena, ROTULOS, RT, sai, sv } from "../../src/features/vtt/combate/animacao/motor";
import { criarFila, tempoDaCena } from "../../src/features/vtt/combate/animacao/relogio";
import { APLICAR_MS, cenaDaTroca, criarRoteiro, ESPERA_MS, TESTE_MS, type NoMapa, type Testes } from "../../src/features/vtt/combate/animacao/roteiro";
import { deixaNoChao } from "../../src/features/vtt/combate/animacao/traco";
import { emMetros } from "../../src/features/vtt/combate/area";
import { type ConjuracaoLida, faseDe, podeDesequilibrar } from "../../src/features/vtt/combate/conjuracao";
import { causarNaFicha, nivelNaFicha } from "../../src/features/vtt/combate/criticoNaFicha";
import { condicoesDe, criticoDeJson, ehCritico, empurraoDeJson, ondeCai, propriedadesDoCritico, type PropriedadeDeCritico } from "../../src/features/vtt/combate/criticos";
import { aplicarComando, comecarCombate, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";
import { mudancasDePrazo } from "../../src/features/vtt/combate/prazos";
import { lerTrocas } from "../../src/features/vtt/combate/troca";

let n = 0;
const teste = (nome: string, f: () => void) => { f(); n++; console.log(`ok - ${nome}`); };
const perto = (a: number, b: number, folga = 1e-6) => assert.ok(Math.abs(a - b) <= folga, `${a} ≠ ${b}`);

// ── Quando é crítico
const golpe = (propriedades: string[], x: object = {}) => ({ acertou: true, bloqueou: false, margem: 7, armaUsada: { slug: "a", propriedades }, ...x });
teste("Margem 7 é crítico; 6, bloqueado ou na cobertura, não", () => {
  assert.equal(ehCritico(golpe([])), true);
  for (const x of [{ margem: 6 }, { bloqueou: true }, { naCobertura: { id: "o" } }, { acertou: false }]) assert.equal(ehCritico(golpe([], x)), false);
});
teste("só as oito propriedades contam, e só no crítico", () => {
  assert.deepEqual(propriedadesDoCritico(golpe(["aparar", "sangramento", "precisao"])), ["precisao", "sangramento"]);
  assert.deepEqual(propriedadesDoCritico(golpe(["sangramento"], { margem: 3 })), []);
  assert.deepEqual(propriedadesDoCritico(golpe([], { rajadaElemental: { escolha: 0 } })), ["queimadura"]);
  assert.deepEqual(condicoesDe(["precisao", "contusao", "ofuscamento", "desarme"]), ["contundido", "ofuscado"]);
});
teste("o Empurrão não passa de 2 m, venha o que vier", () => {
  const de = { q: 0, r: 0 }, para = { q: 2, r: 0 };
  assert.deepEqual(empurraoDeJson({ de, para, metros: 2 }), { de, para, metros: 2 });
  for (const metros of [2.5, -1, "2", null]) assert.equal(empurraoDeJson({ de, para, metros }), null);
});

// ── A ficha
const ficha = (...c: [string, number][]) => ({ condicoes_ativas: c.map(([id, nivel]) => ({ id, conditionId: id, nome: id, aplicadaEm: "x", ativa: true, nivel })), ferimentos: [], current_round: 1 }) as unknown as Character;
const causar = (c: Character, slug: string) => causarNaFicha(c, [slug], (s) => s, "2026-01-01T00:00:00Z");
teste("a condição começa no nível 1 e piora no crítico seguinte", () => {
  const um = causar(ficha(), "sangrando"), dois = causar(um.character, "sangrando");
  assert.deepEqual([...um.condicoes, ...dois.condicoes], [{ slug: "sangrando", antes: 0, depois: 1 }, { slug: "sangrando", antes: 1, depois: 2 }]);
  assert.equal(nivelNaFicha(dois.character, "sangrando"), 2);
});
teste("Contundido 2 vira fratura e Ofuscado 2 vira Cego", () => {
  assert.equal(causar(ficha(["contundido", 2]), "contundido").fratura, true);
  assert.equal(causar(ficha(["ofuscado", 2]), "ofuscado").condicoes[0].slug, "cego");
});

// ── O prazo e quem causou
const base = () => comecarCombate([{ id: "a", nome: "A", lado: "pj", paTotal: 4 }, { id: "b", nome: "B", lado: "pn", paTotal: 3 }], null);
const de = (e: EstadoTrilha, id: string) => e.participantes.find((p) => p.id === id)!.estado;
const com = (e: EstadoTrilha, slug: string, nivel = 1): EstadoTrilha => ({ ...e, participantes: e.participantes.map((p) => (p.id === "b" ? { ...p, estado: { ...p.estado, cond: { ...p.estado.cond, [slug]: nivel } } } : p)) });
const cegar = (e: EstadoTrilha) => aplicarComando(com(e, "ofuscado"), { t: "ferir", id: "b", por: "a", condicao: "ofuscado", nova: true, volta: 0 });
teste("o ataque grava quem causou a condição", () => {
  const e = aplicarComando(com(base(), "sangrando"), { t: "ferir", id: "b", por: "a", condicao: "sangrando", nova: true });
  assert.equal(de(e, "b").condDe.sangrando, "a");
  assert.deepEqual(de(e, "b").ferido, { por: "a", rodada: 1 });
  assert.deepEqual(de(e, "b").prazos, {});
});
teste("Ofuscado acaba no fim do próximo turno do alvo", () => {
  const e = cegar(base()), aberto = aplicarComando(e, { t: "acao", id: "b", pa: 1 }), fim = aplicarComando(aberto, { t: "encerrar", id: "b" });
  assert.equal(de(aberto, "b").cond.ofuscado, 1);
  assert.equal(de(fim, "b").cond.ofuscado, undefined);
  assert.deepEqual(mudancasDePrazo(aberto.participantes, fim.participantes), [{ id: "b", slug: "ofuscado", nivel: 0 }]);
});
teste("ferido no próprio turno, conta o seguinte", () => {
  const e = cegar(aplicarComando(base(), { t: "acao", id: "b", pa: 1 })), fim = aplicarComando(e, { t: "encerrar", id: "b" });
  assert.equal(de(fim, "b").cond.ofuscado, 1);
});
teste("o item solto fica no chão até alguém pegar", () => {
  const item = { id: "i1", nome: "Katana", de: { q: 0, r: 0 }, para: { q: 1, r: 0 } }, e = aplicarComando(base(), { t: "soltar", id: "b", item });
  assert.deepEqual([de(e, "b").caidas, de(e, "b").soltos], [["i1"], [item]]);
  const pego = aplicarComando(e, { t: "mudarEstado", id: "b", mudar: { caidas: [] } });
  assert.deepEqual(de(pego, "b").soltos, []);
});

// ── O teste de Vigor
const vigor = (magia: string, x: object = {}) => ({
  id: `t:${magia}`, sceneId: "s", rodada: 1, passo: 1, tipo: "conjurar", magia, nivel: 1, escolha: 0, custo: { pa: 0, mana: 0, temporaria: 0, reacao: false, abriu: false }, de: { tokenId: "m", nome: "M", pn: false, characterId: null }, para: { tokenId: "v", nome: "V", pn: true, characterId: null },
  teste: "Vigor", testada: "Vigor", liberada: true, cd: 10, dados: [], golpe: { workflowId: "w1", grupoId: "g1" }, resposta: { dado: 2, soma: 2, total: 4, passou: false, reacao: false }, logId: "l", em: 1, mudou: 1, ...x,
}) as unknown as ConjuracaoLida;
teste("Desarme: quem falhou espera a escolha do item; quem passou, não", () => {
  assert.equal(faseDe(vigor("critico_desarme")), "item");
  assert.equal(faseDe(vigor("critico_desarme", { item: "i1" })), "aplicar");
  assert.equal(faseDe(vigor("critico_desarme", { resposta: { dado: 9, soma: 2, total: 11, passou: true, reacao: false } })), "aplicar");
  assert.equal(faseDe(vigor("critico_atordoamento")), "aplicar");
});
teste("teste de crítico não se refaz por Desequilíbrio", () => {
  assert.equal(podeDesequilibrar(vigor("critico_atordoamento", { resposta: { dado: 9, soma: 2, total: 11, passou: true, reacao: false } })), false);
});

// ── A cena
const A = { id: "m", em: { x: 0, y: 0 }, raio: RT }, B = { id: "v", em: { x: 4, y: 0 }, raio: RT };
const critico = (efeitos: PropriedadeDeCritico[], x: Partial<CriticoNaCena> = {}): CriticoNaCena => ({ efeitos, empurra: null, cai: null, condicao: null, ...x });
const cena = (c: CriticoNaCena | null, arma: "pesada" | "marreta" = "pesada", ate = B) => montarCena({ id: "c", golpe: arma === "marreta", arma, de: A, linhas: [{ alvo: ate, fim: "acerta", disparos: 1, lado: 1, rotulo: ROTULOS.acerta, critico: c }] });
const pose = (m: ReturnType<typeof cena>, z: number) => posesDaCena(m, m.linhas[0].tiros[0].t1 + z).corpos.get("v")!;
teste("o quadro para 0,1 s no impacto, só no crítico", () => {
  const m = cena(critico([])), t = m.linhas[0].tiros[0].t1;
  assert.deepEqual(m.paradas, [{ em: t, dura: PARADA }]);
  perto(tempoDaCena(t - m.inicio + 0.06, m.paradas, m.inicio), t);
  assert.deepEqual(cena(null).paradas, []);
});
teste("o alvo recua 1,6 vez mais", () => { assert.equal(FORCA, 1.6); perto(pose(cena(critico([])), 0.06).dx, pose(cena(null), 0.06).dx * 1.6); });
teste("Contusão achata o corpo no sentido do golpe", () => {
  const a = pose(cena(critico(["contusao"])), 0.05).amassa!, e = Math.exp(-0.35) * Math.cos(1);
  perto(a.x, 1 - 0.24 * e); perto(a.y, 1 + 0.18 * e); perto(a.angulo, 0);
});
teste("Atordoamento dobra o corpo e termina com um só", () => {
  const m = cena(critico(["atordoamento"])), p = pose(m, 0.4), e = Math.exp(-0.6), off = RT * 0.8 * e * Math.cos(3);
  assert.equal(p.fantasmas!.length, 2);
  perto(p.fantasmas![1].dy - p.dy, off); perto(p.fantasmas![0].dy - p.dy, -off); perto(p.fantasmas![0].alfa, 0.42);
  assert.equal(pose(m, 1.95)?.fantasmas, undefined);
  assert.ok(m.assenta >= m.linhas[0].tiros[0].t1 + 1.9);
});
teste("Empurrão leva o corpo 2 m, com três ecos, e não racha o chão", () => {
  const perto1 = { ...B, em: { x: 1, y: 0 } }, m = cena(critico(["empurrao"], { empurra: { x: 3, y: 0 } }), "marreta", perto1), meio = pose(m, 0.17), x = sai(0.5);
  perto(meio.dx, 2 * x); assert.deepEqual(meio.base, perto1.em);
  perto(pose(m, 0.34).dx, 2);
  const tres = pose(m, 0.34).fantasmas!; assert.deepEqual(tres.map((f) => +f.dx.toFixed(2)), [0.36, 0.84, 1.32]); perto(tres[0].alfa, 0.42 * (1 - sv(0.14 / 0.5)));
  assert.equal(deixaNoChao(m), false);
  assert.equal(deixaNoChao(cena(critico([]), "marreta", perto1)), true);
});
teste("só o fogo desenha por baixo do alvo", () => { assert.equal(deixaNoChao(cena(critico(["queimadura"]))), true); assert.equal(deixaNoChao(cena(critico(["sangramento"]))), false); });
teste("o item cai onde a prancheta o deixa", () => { const p = ondeCai({ x: 0, y: 0 }, { x: 4, y: 0 }, 1); perto(p.x, 4.7); perto(p.y, 2.65); });
teste("a etiqueta da condição entra 0,62 s depois e sai junto com a do golpe", () => {
  const m = cena(critico(["sangramento"])), l = m.linhas[0], f = criarFila(), t = l.tiros[0].t1 - m.inicio + PARADA; f.por(m, 0);
  const em = (z: number) => { const x = f.noAr(t + z)[0]; return [!!x?.etiqueta(l)?.alfa, !!x?.etiqueta(l, l.critico!.t + CONDICAO_EM)?.alfa]; };
  assert.deepEqual([em(0.5), em(0.9), em(3.3)], [[true, false], [true, true], [true, true]]);
});

// ── Do registro à cena
type Carga = Record<string, unknown>;
let k = 0;
const log = (type: string, payload: Carga): TableLogEntry => ({ id: `l${++k}`, campaign_id: "c", character_id: null, type, visibility: "public", payload, created_at: new Date(1e6 + k * 1000).toISOString() }) as unknown as TableLogEntry;
const mk = { tokenId: "m", nome: "M", pn: false, characterId: null }, vt = { tokenId: "v", nome: "V", pn: true, characterId: null };
const aplicado = (propriedades: string[], doCritico: object, x: Carga = {}): Carga => ({
  troca: true, workflowId: "w1", grupoId: "g1", grupoTamanho: 1, grupoIndice: 0, sceneId: "s", rodada: 1, atacante: mk, alvoOriginal: vt, armaNome: "Arma", armaUsada: { slug: "a", subtipo: null, modo: null, propriedades }, corpoACorpo: false, disparos: 1, dadosAtaque: [10], dadoNormal: 10, parcelasAtaque: [], ajustesAtaque: [], totalAtaque: 15, danoFormula: "1d8", paGasto: 2, regioesPermitidas: ["tronco"], usouReacao: false, dadoSobrecarga: null, sobrecarga: "normal",
  defesaTipo: null, defesaNome: "Sem defesa", defesaTotal: 8, acertou: true, bloqueou: false, margem: 7, regiao: "tronco", dano: 6, danoBruto: 6, danoAplicado: true, critico: { propriedades, condicoes: [], testes: [], ...doCritico }, ...x,
});
// Antes do dano vem o ataque, do mesmo instante.
const ler = (...ls: TableLogEntry[]) => lerTrocas([...ls.map((l) => (l.type === "attack_damage_applied" ? [log("attack_declared", { ...l.payload as Carga, danoAplicado: false, critico: null }), l].map((x) => ({ ...x, created_at: l.created_at })) : [l])).flat()].reverse(), "s");
const mapa = new Map<string, NoMapa>([["m", { centro: { q: 0, r: 0 }, raio: RT, visto: true }], ["v", { centro: { q: 4, r: 0 }, raio: RT, visto: true }]]);
const naCena = (l: TableLogEntry[], testes: Testes = new Map()) => cenaDaTroca(ler(...l)[0], { mapa, objetos: [], paredes: [], antes: () => null, testes })!.linhas[0];
const T = { id: "t1", faz: "atordoamento" as const }, D = { id: "t2", faz: "desarme" as const };
teste("a cena mostra o que aconteceu, com o nome da condição", () => {
  const c = naCena([log("attack_damage_applied", aplicado(["sangramento"], { condicoes: [{ slug: "sangrando", antes: 0, depois: 1 }] }))]).critico!;
  assert.deepEqual([c.efeitos, c.condicao], [["sangramento"], { slug: "sangrando", texto: "Sangrando" }]);
});
teste("com o dano ainda por entrar, a cena já mostra a condição certa, e não a que depende de teste", () => {
  const c = naCena([log("attack_resolved", aplicado(["contusao", "atordoamento", "empurrao"], {}, { danoAplicado: false, critico: null }))]).critico!;
  assert.deepEqual([c.efeitos, c.condicao, c.empurra], [["contusao"], { slug: "contundido", texto: "Contundido" }, null]);
});
teste("quem passou no Vigor não fica Atordoado na cena; quem falhou, fica", () => {
  const l = [log("attack_damage_applied", aplicado(["atordoamento"], { testes: [T] }))], fim = { fim: { dano: null } }, passou = { resposta: { dado: 9, soma: 2, total: 11, passou: true, reacao: false } };
  assert.deepEqual(naCena(l, new Map([["t1", vigor("critico_atordoamento", { ...fim, ...passou })]])).critico!.efeitos, []);
  const c = naCena(l, new Map([["t1", vigor("critico_atordoamento", fim)]])).critico!;
  assert.deepEqual([c.efeitos, c.condicao?.texto], [["atordoamento"], "Atordoado"]);
});
teste("Desarme: o item cai no ponto gravado", () => {
  const para = { q: 5, r: 1 }, c = naCena([log("attack_damage_applied", aplicado(["desarme"], { testes: [D] }))], new Map([["t2", vigor("critico_desarme", { fim: { dano: null }, item: "i", solto: { id: "i", nome: "Faca", de: { q: 4, r: 0 }, para } })]])).critico!;
  assert.deepEqual([c.efeitos, c.cai, c.condicao], [["desarme"], emMetros(para), null]);
});
teste("Empurrão: leva o golpe onde estava e vai até onde a parede deixou", () => {
  const e = { de: { q: 3, r: 0 }, para: { q: 4, r: 0 }, metros: 1 }, l = naCena([log("attack_damage_applied", aplicado(["empurrao"], {})), log("attack_pushed", { workflowId: "w1", empurrao: e })]);
  assert.deepEqual([l.alvo.em, l.critico!.empurra], [emMetros(e.de), emMetros(e.para)]);
  assert.equal(naCena([log("attack_damage_applied", aplicado(["empurrao"], {})), log("attack_pushed", { workflowId: "w1", empurrao: { ...e, para: e.de, metros: 0 } })]).critico!.empurra, null);
});
teste("a cena espera o teste acabar e o Empurrão entrar", () => {
  const testes = new Map<string, ConjuracaoLida>(), mesa = { narrador: true, decidindo: () => false, testes }, agora = 1e6 + 900_000;
  const tocar = (r: ReturnType<typeof criarRoteiro>, l: TableLogEntry[], em: number) => { const x = r(ler(...l), "s", em, mesa); return [x.tocar.length, x.volta]; };
  const novo = (l: TableLogEntry[], em = agora) => l.map((x) => ({ ...x, created_at: new Date(em).toISOString() }));
  const r = criarRoteiro(); r([], "s", agora, mesa);
  const um = novo([log("attack_damage_applied", aplicado(["atordoamento"], { testes: [T] }))]);
  // O teste ainda não chegou a esta tela: a cena espera por ele.
  assert.deepEqual(tocar(r, um, agora), [0, TESTE_MS]);
  assert.deepEqual(tocar(r, um, agora + ESPERA_MS), [0, TESTE_MS - ESPERA_MS]);
  testes.set("t1", vigor("critico_atordoamento", { testada: null, resposta: null, mudou: agora }));
  assert.deepEqual(tocar(r, um, agora), [0, null]);
  // Um minuto pensando não torna o ataque velho.
  testes.set("t1", vigor("critico_atordoamento", { fim: { dano: null }, mudou: agora + 60_000 }));
  assert.deepEqual(tocar(r, um, agora + 60_000), [0, ESPERA_MS]);
  assert.deepEqual(tocar(r, um, agora + 60_000 + ESPERA_MS), [1, null]);
  const q = criarRoteiro(); q([], "s", agora, mesa);
  const dois = novo([log("attack_damage_applied", aplicado(["empurrao"], {}))]), e = { de: { q: 4, r: 0 }, para: { q: 6, r: 0 }, metros: 2 };
  assert.deepEqual(tocar(q, dois, agora), [0, APLICAR_MS]);
  assert.deepEqual(tocar(q, [...dois, ...novo([log("attack_pushed", { workflowId: "w1", empurrao: e })], agora + 200)], agora + 200), [0, ESPERA_MS]);
});
teste("conexão lenta: com teste de Vigor por vir, o dano que demora não solta a cena antes", () => {
  const mesa = { narrador: true, decidindo: () => false }, agora = 1e6 + 900_000;
  for (const [props, espera] of [[["atordoamento"], TESTE_MS], [["desarme"], TESTE_MS], [["contusao"], APLICAR_MS]] as const) {
    const r = criarRoteiro(); r([], "s", agora, mesa);
    const l = [log("attack_resolved", aplicado([...props], {}, { danoAplicado: false, critico: null }))].map((x) => ({ ...x, created_at: new Date(agora).toISOString() }));
    assert.deepEqual([r(ler(...l), "s", agora, mesa).volta, props], [espera, props]);
  }
});
teste("sem o que gravar, criticoDeJson não inventa", () => { assert.equal(criticoDeJson(null), null); assert.deepEqual(criticoDeJson({ propriedades: ["x"], testes: [{ id: 1 }] }), { propriedades: [], condicoes: [], testes: [] }); });
teste("desfeito, o ataque volta a segurar o alvo", () => { segurar("g", ["v"]); soltar("g"); esquecer("g"); segurar("g", ["v"]); soltarTudo(); });

console.log(`\n${n} de ${n} ok`);
process.exit(0);
