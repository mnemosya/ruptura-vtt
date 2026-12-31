/**
 * Trama: a regra (capítulo 20), a malha que o narrador desenha, o que
 * cada ação faz e o que o jogador pode saber.
 */
import assert from "node:assert/strict";
import { ACOES_TRAMA, COMANDOS_TRAMA, interfacesDaFicha, ramDoMergulho, resolverTesteTrama, type AcaoTramaId } from "../../src/lib/rulesetV12/trama";
import {
  chave, criaNivel, distancia, dividir, editar, espacoEm, gradeDe, lerMalha, ligarTrilha, moverElemento, niveisDe, novoElemento, pontaDe, rastroDaMao, reta, tramaNova, trecho, trocarClasse, vagaEm, xy,
  type Espaco, type MalhaTrama,
} from "../../src/features/vtt/dominio/trama";
import {
  alcanceVisto, cdDe, custoDe, desconectar, estadoZero, gradeVista, impedimento, mudarDeteccao, precisaDoNarrador, resolver, restam, rotaAte, sessaoNova, vantagemDe, verTrama,
  type AcaoPedida, type OrdemTrama, type PedidoTrama, type Trama,
} from "../../src/features/vtt/dominio/tramaSessao";
import { cartaoDe, controlesVivos, olhar, rotaPara, testeDe } from "../../src/features/vtt/dominio/tramaDoOperador";
import { ALCANCE_CAMERA_M, coneDaCamera, direcaoPara, naCamera } from "../../src/features/vtt/dominio/tramaNoMapa";
import { previsao } from "../../src/features/vtt/dominio/tramaSessao";
import { ordensDe } from "../../src/features/vtt/shell/trama/ordens";
import acoes from "../../content/v12/db_acoes_v1_2.json";

// ── custos iguais aos do conteúdo publicado ─────────────────────────
const lista: { slug: string; cena?: string; custo: { pa?: number; ram?: number; livre?: boolean } }[] = [];
(function anda(o: unknown): void {
  if (Array.isArray(o)) o.forEach(anda);
  else if (o && typeof o === "object") { const x = o as Record<string, unknown>; if (typeof x.slug === "string" && x.custo && "ram" in (x.custo as object)) lista.push(x as never); else Object.values(x).forEach(anda); }
})(acoes);
assert.equal(lista.length, 23);
for (const a of lista) {
  const r = ACOES_TRAMA[a.slug as AcaoTramaId];
  assert.ok(r, a.slug);
  assert.deepEqual([r.pa, r.ram], [a.custo.pa ?? 0, a.custo.ram], a.slug);
}
assert.equal(COMANDOS_TRAMA.length, 10);
assert.equal(ramDoMergulho(3), 11);
assert.equal(ramDoMergulho(0), 7, "Mergulho pede no mínimo 1 Mana");
assert.deepEqual(interfacesDaFicha({ escalpos_instalados: [{ contentId: "escalpos_deck_sinaptico_civil" }, { contentId: "escalpos_deck_sinaptico_corporativo" }], niveis_vertente: { sinaptica: 1 } }).map((i) => i.id), ["deck_corporativo", "mergulho"]);
assert.deepEqual(interfacesDaFicha({ escalpos_instalados: [{ contentId: "escalpos_deck_sinaptico_imperial", desgaste: 1 }] }), [], "Deck com desgaste não conecta");

// ── malha ───────────────────────────────────────────────────────────
assert.equal(reta([0, 0], [4, -2]).length, 5);
for (let q = -4; q < 5; q++) for (let r = -4; r < 5; r++) { const [x, y] = xy([q, r], 42); assert.deepEqual(espacoEm(x + 7, y - 6, 42), [q + 0, r + 0]); }
const passoAPasso = (r: Espaco[]) => r.slice(1).every((c, i) => distancia(c, r[i]) === 1);
assert.ok(passoAPasso(trecho([0, 0], [5, -3])) && passoAPasso(trecho([2, 1], [-3, -2])));
let mao = rastroDaMao([[0, 0]], [3, 0]);
mao = rastroDaMao(mao, [3, -2]);
assert.deepEqual(mao, [[0, 0], [1, 0], [2, 0], [3, -1], [3, -2]], "o desvio da mão fica, sem a quina de tremor");
assert.deepEqual(rastroDaMao(mao, [2, 0]), [[0, 0], [1, 0], [2, 0]], "voltar por cima corta");

const { malha: civil } = tramaNova("civil");
assert.deepEqual(Object.values(civil.els).map((e) => e.t), ["ent", "blo", "dad"]);
let nv = niveisDe(civil);
assert.deepEqual([nv["0,0"], nv["4,0"], nv["6,0"], nv["10,0"]], [1, 1, 2, 2]);
assert.equal(Object.values(tramaNova("controle").malha.els).filter((e) => e.muro).length, 0, "Trama de Controle tem um nível");
assert.equal(trocarClasse(civil, "civil", "imperial").els.n3.cd, 14);
assert.equal(criaNivel(civil, [8, 0]), true);
assert.equal(criaNivel(civil, [5, 0]), false);
nv = niveisDe(editar(civil, (m) => { dividir(m, [8, 0], "x"); }));
assert.equal(nv["10,0"], 3);
assert.deepEqual(vagaEm(civil, [2, 0]), { c: [2, 0], solto: false });
assert.equal(vagaEm(civil, [0, 0]), null);
assert.equal(vagaEm(civil, [3, 3])?.solto, true);

// Mover a peça da ponta leva a trilha atrás; no meio, o resto do desenho fica.
const ponta = pontaDe(civil, "n3")!;
const levou = editar(civil, (m) => { assert.ok(moverElemento(m, "n3", [10, 2], ponta, rastroDaMao(ponta, [10, 2], ponta.length - 1))); });
assert.deepEqual(levou.els.n3.c, [10, 2]);
assert.ok(niveisDe(levou)["10,2"] === 2);
const meio = editar(civil, (m) => { assert.ok(moverElemento(m, "n2", [5, -2])); });
assert.ok(niveisDe(meio)["10,0"] === 2, "a trilha continua ligada");
assert.ok(meio.trs.some(([a, b]) => chave(a) === "9,0" && chave(b) === "10,0"), "a ponta longe não mudou");
assert.equal(moverElemento(structuredClone(civil), "n2", [0, 0]), false, "duas peças não ocupam o mesmo espaço");

// O que vem de fora: ida e volta igual, e lixo recusado.
assert.deepEqual(lerMalha(JSON.parse(JSON.stringify(civil))), JSON.parse(JSON.stringify(civil)));
assert.equal(lerMalha({ els: {}, trs: [[[0, 0], [3, 0]]], cons: [] }), null, "trecho que pula espaços");
assert.equal(lerMalha({ els: { a: { t: "toString", c: [0, 0] } }, trs: [], cons: [] }), null);

// ── Sessão ──────────────────────────────────────────────────────────
const CD = 11;
const rede = (): Trama => {
  const m: MalhaTrama = { els: {}, trs: [], cons: [["b", "v"]] };
  const e = (t: Parameters<typeof novoElemento>[0], c: Espaco, n: string) => ({ ...novoElemento(t, c, CD), n });
  m.els = {
    e: { ...e("ent", [0, 0], "Entrada"), ponto: { q: 3, r: 4 } }, r: e("reg", [7, -3], "Registros"), b: { ...e("blo", [8, 0], "Bloqueio"), muro: true },
    s: { ...e("sis", [15, -3], "Depósito"), liga: [{ k: "porta", id: "p1" }, { k: "camera", id: "c1", n: "Câmera", p: { q: 1, r: 1 }, dir: 0 }] },
    d: { ...e("dad", [12, 3], "Manifestos"), doc: { id: "doc1", n: "Manifesto de carga" } }, v: e("sen", [15, 0], "Sentinela"),
  };
  const passa = (...ps: Espaco[]) => ps.slice(1).forEach((p, i) => ligarTrilha(m, trecho(ps[i], p)));
  passa([0, 0], [8, 0]); passa([2, 0], [5, -3], [7, -3]); passa([8, 0], [10, 0], [13, -3], [15, -3]); passa([10, 0], [10, 3], [12, 3]); passa([15, -3], [15, 0], [12, 3]);
  return { id: "t", nome: "Rede", classe: "corporativa", auto: false, malha: m, estado: estadoZero() };
};
const MARA = "mara";
const sessao = () => sessaoNova({ personagem: "x", nome: "Mara", sigla: "MV", mente: 3, pericias: { tecnomagia: 3, percepcao: 2, logica: 2, robotica: 0 }, comandos: null, via: "deck_corporativo", pos: "0,0", ram: 10 });
let nid = 0;
/** Pede e resolve, com a margem escolhida. */
const faz = (t: Trama, acao: AcaoPedida, margem: number | null, mais: Partial<PedidoTrama> = {}, rodada: number | null = 1) => {
  const nao = impedimento(t, MARA, acao, { alvo: mais.alvo, rota: mais.rota, ordem: mais.ordem, rodada });
  assert.equal(nao, null, `${acao}: ${nao}`);
  const teste = margem === null ? null : resolverTesteTrama({ dado: 5, mente: 3, pericia: "tecnomagia", nivel: 3, cd: 11 - margem });
  assert.equal(teste?.margem ?? null, margem);
  const dados = [4, 6, 5];
  return resolver(t, { id: `p${++nid}`, token: MARA, nome: "Mara", acao, titulo: acao, teste, ...mais }, rodada, () => dados.shift()!);
};
const avanca = (t: Trama, alvo: string) => {
  const v = verTrama(t).sessoes[0], g = gradeVista(v), r = rotaAte(g, alcanceVisto(v, g), (k) => !!v.vista[k], chave(t.malha.els[alvo].c))!;
  return faz(t, "avancar", null, { rota: r.slice(0, 11) });
};

let t: Trama = rede();
assert.equal(impedimento(t, MARA, "sondar", { rodada: 1 }), "Não está em Sessão.");
assert.deepEqual(faz(t, "conectar", -1, { alvo: "e", nova: sessao() }).efeitos.map((x) => x.t), ["+1 Detecção"]);
assert.equal(Object.keys(t.estado.sessoes).length, 0, "falha em Conectar não abre a Sessão");
assert.equal(faz(t, "conectar", 0, { alvo: "e", nova: sessao() }).pa, 1);
const v = verTrama(t).sessoes[0];
assert.equal(v.els.b.t, null, "o Bloqueio adiante é só um vulto");
assert.equal(v.els.b.n + (v.els.b.cd ?? ""), "", "e o vulto não entrega nome nem CD");
assert.ok(!v.els.s && !v.els.d && !v.els.v && !JSON.stringify(verTrama(t)).includes("Depósito"), "o que está atrás do Bloqueio não chega à tela");
assert.deepEqual(verTrama(t).pontos, [{ id: "e", n: "Entrada", ponto: { q: 3, r: 4 } }]);

// Avançar para ao lado do Bloqueio; não atravessa.
assert.equal(avanca(t, "b").pa, 1);
assert.equal(t.estado.sessoes[MARA].pos, "7,0");
assert.equal(verTrama(t).sessoes[0].els.b.t, "blo");
assert.equal(impedimento(t, MARA, "avancar", { rota: ["7,0", "8,0"], rodada: 1 }), "O caminho está bloqueado.");
assert.equal(impedimento(t, MARA, "avancar", { rota: ["7,0", "9,0"], rodada: 1 }), "O caminho está bloqueado.");

// Examinar revela a Conexão, barateia e dá vantagem uma vez.
assert.deepEqual(faz(t, "examinar", 3, { alvo: "b" }).efeitos.map((x) => x.t), ["Conexão com Sentinela"]);
assert.equal(t.estado.sessoes[MARA].ram, 9);
assert.equal(verTrama(t).sessoes[0].els.v.t, "sen");
assert.deepEqual(custoDe("quebrar_bloqueio", t.estado.sessoes[MARA], "b"), { pa: 2, ram: 0 });
assert.equal(vantagemDe(t, t.estado.sessoes[MARA], "quebrar_bloqueio", "b", 1), 1);
assert.equal(impedimento(t, MARA, "examinar", { alvo: "b", rodada: 1 }), "Já foi examinado.");
assert.deepEqual(faz(t, "quebrar_bloqueio", -3, { alvo: "b" }).efeitos.map((x) => x.t), ["+1 Rastro", "+2 Detecção"], "Comando soma Rastro mesmo quando falha");
assert.equal(t.estado.det, 3);
assert.deepEqual(custoDe("quebrar_bloqueio", t.estado.sessoes[MARA], "b"), { pa: 2, ram: 1 }, "o desconto vale uma vez");
faz(t, "quebrar_bloqueio", 1, { alvo: "b" });
assert.equal(t.estado.sessoes[MARA].rastro, 2);

// Do outro lado: controlar, dar ordens e o prazo em rodadas.
faz(t, "avancar", null, { rota: ["7,0", "8,0", "9,0"] });
avanca(t, "s");
assert.equal(t.estado.sessoes[MARA].pos, "14,-3");
assert.equal(faz(t, "controlar_sistema", 2, { alvo: "s" }, 4).pa, 2);
const porta: OrdemTrama = { k: "porta", no: "s", id: "p1", abrir: true };
assert.deepEqual(faz(t, "ordem", null, { ordem: porta }, 5).ordem, porta);
assert.equal(custoDe("ordem", null, undefined, porta).pa, 1);
assert.equal(impedimento(t, MARA, "ordem", { ordem: { ...porta, id: "outra" }, rodada: 5 }), "Este Nó não controla isso.");
assert.equal(restam(t.estado.sessoes[MARA].ctrl.s, 9), 1);
assert.equal(impedimento(t, MARA, "ordem", { ordem: porta, rodada: 10 }), "O controle já terminou.");
assert.equal(restam(t.estado.sessoes[MARA].ctrl.s, null), 6, "sem combate, o prazo não corre");
faz(t, "ordem", null, { ordem: { k: "girar", no: "s", camera: "c1", dir: 40 } }, 5);
assert.equal((t.malha.els.s.liga![1] as { dir: number }).dir, 40);

// Desligar guarda o controle e o progresso; reconectar devolve a RAM.
faz(t, "desligar", 0, {}, 6);
assert.equal(t.estado.sessoes[MARA].ativa, false);
assert.equal(impedimento(t, MARA, "ordem", { ordem: porta, rodada: 6 }), null, "a ordem continua valendo fora da Sessão");
faz(t, "conectar", 3, { alvo: "e", nova: sessao() }, 6);
assert.deepEqual([t.estado.sessoes[MARA].ram, t.estado.sessoes[MARA].rastro, t.estado.sessoes[MARA].pos, !!t.estado.sessoes[MARA].ctrl.s], [10, 3, "0,0", true]);

// Desplugar: alerta, dano e fim dos Comandos.
const caiu = faz(t, "desplugar", null, {}, 6);
assert.deepEqual([caiu.pa, caiu.dano, t.estado.alerta, t.estado.det, Object.keys(t.estado.sessoes[MARA].ctrl).length], [0, 4, true, 6, 0]);
mudarDeteccao(t, -1);
assert.equal(t.estado.alerta, false, "o narrador desfaz o alerta tirando Detecção");

// Registros, dados e Sentinela.
t = rede();
faz(t, "conectar", 3, { alvo: "e", nova: sessao() });
faz(t, "sondar", 7);
assert.equal(verTrama(t).sessoes[0].els.d.n, "Manifestos");
assert.equal(verTrama(t).sessoes[0].els.v, undefined, "a Sentinela oculta não aparece com Sondar");
avanca(t, "r");
faz(t, "modificar_assinatura", -1, { alvo: "r" });
assert.equal(impedimento(t, MARA, "apagar_rastros", { alvo: "r", rodada: 1 }), "O Nó de Registros está comprometido.");
delete t.estado.nos.r;
t.estado.sessoes[MARA].rastro = 4;
faz(t, "apagar_rastros", -1, { alvo: "r" });
assert.equal(t.estado.sessoes[MARA].rastro, 3, "falha tira metade, para baixo, já com o ponto deste Comando");
faz(t, "apagar_rastros", 0, { alvo: "r" });
assert.equal(t.estado.sessoes[MARA].rastro, 0);
assert.equal(impedimento(t, MARA, "forcar_rota", { alvo: "d", rodada: 1 }), "Examine o Nó antes.");
t.estado.sessoes[MARA].ram = 15;
faz(t, "examinar", 0, { alvo: "d" });
faz(t, "forcar_rota", 0, { alvo: "d" });
assert.ok(gradeDe(t.malha).viz["12,3"][t.estado.sessoes[MARA].pos], "Forçar Rota cai ao lado do Nó");
assert.equal(faz(t, "extrair_dados", 0, { alvo: "d" }).documento, "doc1");
assert.equal(verTrama(t).sessoes[0].els.d.doc, "Manifesto de carga");
t.malha.els.v.oc = false;
t.estado.sessoes[MARA].ram = 15;
assert.deepEqual(cdDe(t, "pulso_sinaptico", "v"), { cd: null, contra: "Sentinela" });
assert.equal(precisaDoNarrador({ acao: "pulso_sinaptico", teste: resolverTesteTrama({ dado: 5, mente: 3, pericia: "tecnomagia", nivel: 3, cd: null }) }), true, "contra a Sentinela, o narrador diz o resultado dela");
faz(t, "expor_nucleo", 2, { alvo: "v" });
assert.equal(vantagemDe(t, t.estado.sessoes[MARA], "pulso_sinaptico", "v", 1), 1);
assert.deepEqual(faz(t, "pulso_sinaptico", 3, { alvo: "v" }).efeitos.map((x) => x.t), ["13 de dano psíquico"], "Mente 3 + 1d6 (4) + 1d6 da exposição (6)");
assert.equal(t.estado.nos.v.exposta, undefined);
assert.deepEqual(faz(t, "forcar_rota", -1, { alvo: "d" }).efeitos.map((x) => x.t), ["Alerta acionado"]);
assert.equal(impedimento(t, MARA, "apagar_rastros", { alvo: "r", rodada: 1 }), "O avatar precisa estar ao lado.");
desconectar(t.estado.sessoes[MARA]);
assert.equal(t.estado.sessoes[MARA].visto.d, 2, "o que já foi visto fica");

// ── o que o operador vê no cartão de cada peça ──────────────────────
{
  const n = rede(), o = (rodada = 1) => { const tv = verTrama(n); return olhar(tv, tv.sessoes[0], rodada); };
  faz(n, "conectar", 0, { alvo: "e", nova: sessao() });
  assert.equal(cartaoDe(o(), "s"), null, "peça que a Sessão não viu não tem cartão");
  assert.ok(!JSON.stringify(cartaoDe(o(), "b")).includes("Bloqueio"), "o vulto não diz o que é");
  assert.equal(cartaoDe(o(), "b")!.primaria?.acao, "avancar", "de longe, só dá para chegar perto");
  assert.deepEqual([rotaPara(o(), "b")!.at(0), rotaPara(o(), "b")!.at(-1)], ["0,0", "7,0"]);
  avanca(n, "b");
  const c = cartaoDe(o(), "b")!, acoesDe = [c.primaria, ...c.lista].map((x) => x?.acao);
  assert.ok(acoesDe.includes("quebrar_bloqueio") && acoesDe.includes("examinar"), acoesDe.join());
  assert.equal(testeDe(o(), "quebrar_bloqueio", "b").cd, 11);
  // A previsão mostrada ao narrador não mexe na Trama.
  const antes = JSON.stringify(n), pede = { id: "x", token: MARA, nome: "Mara", acao: "quebrar_bloqueio" as const, titulo: "", alvo: "b", teste: resolverTesteTrama({ dado: 5, mente: 3, pericia: "tecnomagia", nivel: 3, cd: 14 }) };
  assert.deepEqual(previsao(n, pede, 1).map((x) => x.t), ["+1 Rastro", "+2 Detecção"]);
  assert.equal(JSON.stringify(n), antes);
  faz(n, "quebrar_bloqueio", 1, { alvo: "b" });
  faz(n, "avancar", null, { rota: ["7,0", "8,0", "9,0"] });
  avanca(n, "s");
  faz(n, "controlar_sistema", 2, { alvo: "s" }, 4);
  assert.deepEqual([controlesVivos(o().s, 9).length, controlesVivos(o().s, 10).length], [1, 0]);
  // As ordens saem do estado do mapa; a câmera vem antes, junto da imagem.
  const naMesa = (l: { k: string }) => ({ ponto: { q: 0, r: 0 }, ...(l.k === "porta" ? { porta: "trancada" as const } : {}) });
  const ordens = ordensDe(controlesVivos(o().s, 5)[0], naMesa, null);
  assert.deepEqual(ordens.map((x) => [x.rotulo, x.ordem.k]), [["Ver", "ver"], ["Abrir", "porta"]]);
  assert.deepEqual(faz(n, "ordem", null, { ordem: ordens[0].ordem }, 5).efeitos.map((x) => x.t), ["Vendo pela câmera"]);
  assert.equal(ordensDe(controlesVivos(o().s, 5)[0], naMesa, o().s.privado!.vendo ?? null)[0].rotulo, "Girar");
}

// ── câmera no mapa ──────────────────────────────────────────────────
{
  const M = Math.sqrt(3), zero = { x: 0, y: 0 }, em = (m: number, graus: number) => ({ x: m * M * Math.cos((graus * Math.PI) / 180), y: m * M * Math.sin((graus * Math.PI) / 180) });
  assert.deepEqual([direcaoPara(zero, { x: 1, y: 0 }), direcaoPara(zero, { x: 0, y: 1 }), direcaoPara(zero, { x: 0, y: -1 })], [0, 90, -90]);
  assert.ok(naCamera(zero, 0, em(5, 41)) && naCamera(zero, 170, em(5, -155)), "dentro do cone, também na volta dos 180°");
  assert.ok(!naCamera(zero, 0, em(5, 44)) && !naCamera(zero, 0, em(ALCANCE_CAMERA_M + 1, 0)), "fora do ângulo ou do alcance");
  const longe = (l: readonly { x: number; y: number }[]) => Math.max(...l.map((p) => p.x)) / M;
  assert.ok(Math.abs(longe(coneDaCamera(zero, 0, [])) - ALCANCE_CAMERA_M) < 0.01);
  const parede = { a: { x: 5 * M, y: -99 }, b: { x: 5 * M, y: 99 } };
  assert.ok(Math.abs(longe(coneDaCamera(zero, 0, [parede])) - 5) < 0.01, "o cone para na parede");
}

console.log("Trama: regra, malha e Sessão OK");
