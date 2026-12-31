/**
 * Animação de ataque: o que toca, como é a cena para quem olha e a vez de cada uma.
 * Uso: npx tsx tests/unit/test-vtt-combate-animacao.ts
 */
import type { TableLogEntry } from "../../src/lib/table";
import { type CenaDeAtaque, type Desfecho, montarCena, posesDaCena, ROTULOS, RT } from "../../src/features/vtt/combate/animacao/motor";
import { corridoAte, criarFila, tempoDaCena } from "../../src/features/vtt/combate/animacao/relogio";
import { ESPERA_MS, ateAParede, cenaDaTroca, type Contexto, criarRoteiro, desfechoDe, temCena } from "../../src/features/vtt/combate/animacao/roteiro";
import { emMetros } from "../../src/features/vtt/combate/area";
import { lerTrocas } from "../../src/features/vtt/combate/troca";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const dec = (v: number, casas = 2) => Number(v.toFixed(casas)) + 0;

// ── Uma mesa de mentira: o registro cresce e o roteiro lê
const mara = { tokenId: "m", characterId: "cm", nome: "Mara", pn: false }, vosek = { tokenId: "v", characterId: "cv", nome: "Vosek", pn: true }, ilo = { tokenId: "i", characterId: "ci", nome: "Ilo", pn: false };
const declarado = {
  troca: true, sceneId: "s", workflowId: "w1", grupoId: "g1", grupoIndice: 0, grupoTamanho: 1, atacante: mara, alvoOriginal: vosek, armaNome: "Flatline", corpoACorpo: false,
  dadosAtaque: [8], dadoNormal: 8, parcelasAtaque: [], ajustesAtaque: [], totalAtaque: 11, dadoSobrecarga: null, sobrecarga: null, disparos: 1, danoFormula: "1d8", paGasto: 2,
};
type Carga = Partial<Record<keyof typeof declarado, unknown>> & Record<string, unknown>;
const defendido = (p: Carga = {}): Carga => ({ ...declarado, defesaTipo: "esquivar", defesaNome: "Esquivar", dadosDefesa: [4], totalDefesa: 6, margem: 5, acertou: true, bloqueou: false, regioesPermitidas: ["tronco"], usouReacao: true, ...p });
const errou = (p: Carga = {}) => defendido({ acertou: false, margem: -2, regioesPermitidas: [], ...p });
function mesa(erroDoRelogio = 0, narrador = true) {
  let n = 0, seg = 1000;
  const logs: TableLogEntry[] = [], roteiro = criarRoteiro();
  return {
    /** Grava e devolve o que o roteiro mandou tocar e tirar. */
    grava(type: string, payload: Carga, demora = 1, chega = 0.3) {
      seg += demora;
      logs.unshift({ id: `l${++n}`, campaign_id: "c", character_id: null, type, visibility: "public", payload, created_at: new Date(seg * 1000).toISOString() } as TableLogEntry);
      return this.le(chega);
    },
    calado(type: string, payload: Carga, demora = 1) { seg += demora; logs.unshift({ id: `l${++n}`, campaign_id: "c", character_id: null, type, visibility: "public", payload, created_at: new Date(seg * 1000).toISOString() } as TableLogEntry); },
    le(chega = 0.3, cena = "s") {
      const [a, b] = [this.em(chega, cena), this.em(chega + ESPERA_MS / 1000, cena)];
      return [[...a[0], ...b[0]], [...new Set([...a[1], ...b[1]])]];
    },
    /** Uma leitura só, tantos segundos depois da última gravação. */
    em(chega: number, cena = "s") {
      const r = roteiro(lerTrocas(logs, cena), cena, Math.round((seg + chega + erroDoRelogio) * 1000), { narrador, decidindo: (x) => logs.some((l) => l.type === "attack_damage_waiting" && l.payload.workflowId === x.workflowId) });
      return [r.tocar.map((t) => t.grupoId), r.tirar];
    },
  };
}
const nada = [[], []], toca = [["g1"], []], tira = [[], ["g1"]];

const aplicado = (p: Carga = {}) => defendido({ regiao: "tronco", dano: 9, danoAplicado: true, ...p });
{
  const m = mesa();
  m.calado("attack_damage_applied", aplicado({ grupoId: "g0", workflowId: "w0" }));
  igual("o que já estava no registro não toca", m.le(), nada);
  igual("declarado, espera", m.grava("attack_declared", declarado), nada);
  igual("defendido, ainda falta o dano", m.grava("attack_defended", defendido()), nada);
  igual("dano rolado, falta aplicar", m.grava("attack_resolved", defendido({ regiao: "tronco", dano: 9 })), nada);
  igual("dano aplicado, toca", m.grava("attack_damage_applied", aplicado()), toca);
  igual("reler não repete", m.le(), nada);
  igual("desfazer tira da tela", m.grava("attack_damage_undone", { workflowId: "w1", desfeito: true }), tira);
  const voltou = { workflowId: "w1b", voltouDe: "w1" };
  igual("de volta a antes do dano, espera de novo", m.grava("attack_defended", defendido(voltou))[0], []);
  igual("e toca de novo no fim, com outro resultado ou o mesmo", m.grava("attack_damage_applied", aplicado(voltou))[0], ["g1"]);
}
const rolado = defendido({ regiao: "tronco", dano: 9 });
{
  const m = mesa();
  m.le();
  m.calado("attack_damage_applied", aplicado());
  igual("toca 1 s depois do fim, e uma vez", [0.3, 1.2, 1.3, 1.4].map((s) => m.em(s)[0].length), [0, 0, 1, 0]);
}
{
  const m = mesa(0, false);
  m.le();
  igual("sem a tela do narrador, o dano rolado basta", m.grava("attack_resolved", rolado), toca);
  igual("se ele entra na conta depois, não repete", m.grava("attack_damage_applied", aplicado({ massivo: { parte: "perna", tipos: ["ferido"] } })), nada);
  igual("nem com o Ferimento escolhido", m.grava("attack_wound", { workflowId: "w1", ferimento: null }), nada);
}
{
  const m = mesa();
  m.le();
  m.calado("attack_resolved", rolado);
  igual("o narrador não respondeu: toca assim mesmo", [0.3, 1.4, 6.2, 6.3, 6.4].map((s) => m.em(s)[0].length), [0, 0, 0, 1, 0]);
}
{
  const m = mesa();
  m.le();
  m.grava("attack_resolved", rolado);
  m.calado("attack_damage_waiting", { workflowId: "w1" });
  igual("alguém decide uma habilidade: espera", [0.3, 7, 30].map((s) => m.em(s)), [nada, nada, nada]);
  igual("e toca quando o dano entra", m.grava("attack_damage_applied", aplicado(), 31), toca);
}
{
  const m = mesa(), massivo = { parte: "perna", tipos: ["ferido"] };
  m.le();
  igual("dano massivo espera o Ferimento", m.grava("attack_damage_applied", aplicado({ massivo })), nada);
  igual("escolhido, toca", m.grava("attack_wound", { workflowId: "w1", ferimento: null }), toca);
}
{
  const m = mesa();
  m.le();
  igual("errou: não há dano a esperar", m.grava("attack_defended", errou()), toca);
}
{
  const m = mesa(), pende = { dadoSobrecarga: 5, sobrecarga: "pendente" };
  m.le();
  m.grava("attack_declared", { ...declarado, ...pende });
  igual("errou e pode trocar o dado: espera", m.grava("attack_defended", errou(pende)), nada);
  igual("ficou com o dado: toca", m.grava("attack_defended", errou({ ...pende, sobrecarga: "normal" })), toca);
}
{
  const m = mesa(), pende = { dadoSobrecarga: 5, sobrecarga: "pendente" };
  m.le();
  m.grava("attack_defended", errou(pende));
  igual("reaberta, espera a defesa nova", m.grava("attack_declared", { ...declarado, dadoSobrecarga: 5, sobrecarga: "usada", reabriu: true }), nada);
  igual("a defesa nova toca", m.grava("attack_defended", errou({ dadoSobrecarga: 5, sobrecarga: "usada", reabriu: true })), toca);
}
{
  const m = mesa(), pende = { dadoSobrecarga: 5, sobrecarga: "pendente" };
  m.le();
  m.grava("attack_defended", errou(pende));
  igual("atacar de novo é ficar com o que saiu", m.grava("attack_declared", { ...declarado, grupoId: "g2", workflowId: "w2" }), toca);
}
{
  const m = mesa();
  m.le();
  igual("corrigida antes do dano, nada tocou ainda", m.grava("attack_defended", defendido()), nada);
  igual("e toca só o resultado novo", m.grava("attack_defended", errou()), toca);
  igual("de volta ao acerto: sai da tela", m.grava("attack_defended", defendido()), tira);
  igual("e toca com o dano", m.grava("attack_damage_applied", aplicado()), toca);
  igual("cancelar tira da tela", m.grava("attack_cancelled", declarado), tira);
}
{
  const m = mesa(), marca = (encerrado: boolean) => ({ grupoId: declarado.grupoId, workflowId: declarado.workflowId, encerrado });
  m.le();
  m.grava("attack_defended", defendido());
  igual("encerrado antes do dano: não há o que mostrar", m.grava("attack_closed", marca(true))[0], nada[0]);
  m.grava("attack_closed", marca(false));
  igual("reaberto, toca com o dano", m.grava("attack_damage_applied", aplicado()), toca);
}
{
  const m = mesa(-90);
  m.le();
  igual("relógio atrasado não cala a mesa", m.grava("attack_defended", errou()), toca);
  igual("o que chega com vinte segundos já passou", m.grava("attack_defended", errou({ grupoId: "g2", workflowId: "w2" }), 5, 20), nada);
  igual("dois de uma vez, do mais antigo ao mais novo", (m.calado("attack_defended", errou({ grupoId: "g3", workflowId: "w3" })), m.grava("attack_defended", errou({ grupoId: "g4", workflowId: "w4" })))[0], ["g3", "g4"]);
  igual("trocar de cena não traz o que houve nela", m.le(0.3, "outra"), nada);
}
{
  const m = mesa(), dois = { grupoTamanho: 2, disparos: 2 };
  m.le();
  m.calado("attack_declared", { ...declarado, ...dois });
  m.grava("attack_declared", { ...declarado, ...dois, workflowId: "w2", grupoIndice: 1, alvoOriginal: ilo });
  m.grava("attack_defended", defendido(dois));
  igual("Rajada em dois: o que escapou não toca antes", m.grava("attack_defended", errou({ ...dois, workflowId: "w2", grupoIndice: 1, alvoOriginal: ilo })), nada);
  igual("e toca uma vez, com o dano", m.grava("attack_damage_applied", aplicado(dois)), toca);
}

// ── A palavra e o desenho de cada resultado
let k = 0;
const ler = (...ls: Carga[]) => lerTrocas(ls.map((payload) => ({ id: `t${++k}`, campaign_id: "c", character_id: null, type: "attack_defended", visibility: "public", payload, created_at: new Date(1e6 + k * 1000).toISOString() } as TableLogEntry)).reverse(), "s")[0];
const fim = (p: Carga) => { const { fim: f, rotulo } = desfechoDe(ler(p).alvos[0]); return [f, rotulo.texto, rotulo.icone]; };
igual("atingido", fim(defendido()), ["acerta", "Atingido", "alvo"]);
for (const [regiao, nome] of [["cabeca", "Cabeça"], ["tronco", "Tronco"], ["bracos", "Braços"], ["pernas", "Pernas"]]) igual(`atingido: ${nome}`, fim(defendido({ regiao })), ["acerta", `Atingido (${nome})`, "alvo"]);
igual("bloqueou", fim(errou({ defesaTipo: "bloquear", bloqueou: true })), ["bloqueia", "Bloqueou", "escudo"]);
igual("aparou", fim(errou({ corpoACorpo: true, defesaTipo: "aparar" })), ["apara", "Aparou", "espadas"]);
igual("esquivou com a Reação", fim(errou()), ["esquiva", "Esquivou", "vento"]);
igual("sem Reação, passa ao lado", fim(errou({ usouReacao: false })), ["erra", "Escapou", "vento"]);
igual("sem defesa, passa ao lado", fim(errou({ defesaTipo: null, defesaNome: "Sem defesa", usouReacao: false })), ["erra", "Escapou", "vento"]);
igual("Cobertura Total", fim(errou({ defesaTipo: null, defesaNome: "Cobertura Total", usouReacao: false })), ["cobre", "Coberto", "parede"]);
igual("Defletir Projétil", fim(errou({ defesaTipo: null, defesaNome: "Defletir Projétil de Ilo", usouReacao: false })), ["desvia", "Escapou", "vento"]);

// ── A cena para quem olha
const lugar = (q: number, r: number, visto = true) => ({ centro: { q, r }, raio: RT, visto });
const ctx = (mapa: Record<string, ReturnType<typeof lugar>>, x: Partial<Contexto> = {}): Contexto => ({ mapa: new Map(Object.entries(mapa)), objetos: [], paredes: [], narrador: true, antes: () => null, ...x });
const frente = { m: lugar(-4, 0), v: lugar(1, 0) }, resumo = (c: CenaDeAtaque | null) => c && [c.de?.id ?? null, c.linhas.map((l) => [l.alvo.id, l.fim, l.rotulo?.texto ?? null, !!l.parado])];
igual("quem vê tudo", resumo(cenaDaTroca(ler(defendido()), ctx(frente))), ["m", [["v", "acerta", "Atingido", false]]]);
igual("atacante oculto: só o impacto", resumo(cenaDaTroca(ler(defendido()), ctx({ v: frente.v }))), [null, [["v", "acerta", "Atingido", false]]]);
igual("alvo no escuro: sem etiqueta nem tranco", resumo(cenaDaTroca(ler(defendido()), ctx({ ...frente, v: lugar(1, 0, false) }))), ["m", [["v", "acerta", null, true]]]);
igual("alvo oculto: nada", cenaDaTroca(ler(defendido()), ctx({ m: frente.m })), null);
igual("atacante oculto e alvo no escuro: nada", cenaDaTroca(ler(defendido()), ctx({ v: lugar(1, 0, false) })), null);
igual("bloqueou por outro: o golpe para nele", resumo(cenaDaTroca(ler(errou({ defesaTipo: "bloquear", bloqueou: true, bloqueadoPor: ilo })), ctx({ ...frente, i: lugar(0, 1) }))), ["m", [["i", "bloqueia", "Bloqueou", false]]]);
const numero = (p: Carga, narrador: boolean) => cenaDaTroca(ler(p), ctx(frente, { narrador }))!.linhas[0].rotulo?.numero ?? null, segurou = { dano: 6, danoBruto: 9, danoAplicado: true };
igual("o número: ao narrador, o que saiu da vida do PN; ao jogador, o que foi rolado", [numero(defendido(segurou), true), numero(defendido(segurou), false)], [6, 9]);
igual("no personagem, todos veem o que saiu", [true, false].map((n) => cenaDaTroca(ler(defendido({ ...segurou, alvoOriginal: ilo })), ctx({ ...frente, i: lugar(2, 0) }, { narrador: n }))!.linhas[0].rotulo?.numero), [6, 6]);
igual("a armadura segurou tudo: zero", numero(defendido({ ...segurou, dano: 0 }), true), 0);
igual("sem dano, sem número", [numero(defendido(), true), numero(errou(), true), numero(errou({ defesaTipo: "bloquear", bloqueou: true, dano: 4 }), true)], [null, null, null]);
igual("Esferas de Impacto e Rajada Elemental têm desenho próprio", [{ esferasId: "e" }, ...[0, 1, 2].map((escolha) => ({ rajadaElemental: { escolha } }))].map((x) => cenaDaTroca(ler(defendido(x)), ctx(frente))?.arma), ["esfera", "ignea", "gelida", "eletrica"]);
igual("com o Surto de Discrição, o ataque não toca", temCena(ler(defendido({ discreta: true }))), false);

const caixa = { id: "o", nome: "Caixa", pontos: [{ q: 0, r: 0 }], pd: 5, grande: true, grau: 2 as const };
const naCaixa = cenaDaTroca(ler(errou({ naCobertura: { id: "o", nome: "Caixa" } })), ctx({ m: lugar(-3, 0), v: lugar(1, 0) }, { objetos: [caixa] }))!.linhas[0];
igual("na cobertura, para na face dela", [naCaixa.fim, dec(naCaixa.cobertura!.ponto.x), dec(naCaixa.cobertura!.ponto.y), naCaixa.cobertura!.objeto], ["cobre", -0.37, 0, "o"]);
const semNada = cenaDaTroca(ler(errou({ defesaTipo: null, defesaNome: "Cobertura Total" })), ctx({ m: lugar(-3, 0), v: lugar(1, 0) }))!.linhas[0];
igual("Cobertura Total sem objeto: um metro antes", [dec(semNada.cobertura!.ponto.x), semNada.cobertura!.objeto], [0, null]);
const parede = { a: { x: -1, y: -3 }, b: { x: -1, y: 3 } };
const naParede = cenaDaTroca(ler(errou({ defesaTipo: null, defesaNome: "Cobertura Total" })), ctx({ m: lugar(-3, 0), v: lugar(1, 0) }, { paredes: [parede] }))!.linhas[0];
igual("ou na parede do caminho", dec(naParede.cobertura!.ponto.x), dec(-1 / Math.sqrt(3)));

const lado = (p: Carga, x: Contexto) => cenaDaTroca(ler(p), x)!.linhas[0].lado;
igual("os lados da prancheta", [lado(errou({ usouReacao: false }), ctx({ m: lugar(-1, 2), v: lugar(1, -2) })), lado(errou(), ctx(frente))], [1, 1]);
igual("da direita, a esquiva ainda desce", lado(errou(), ctx({ m: lugar(4, 0), v: lugar(0, 0) })), -1);
igual("com alguém embaixo, sobe", lado(errou(), ctx({ ...frente, i: lugar(0, 1) })), -1);
igual("com gente dos dois lados, tanto faz: desce", lado(errou(), ctx({ ...frente, i: lugar(0, 1), x: lugar(1, -1) })), 1);
igual("ninguém no escuro muda o lado", lado(errou(), ctx({ ...frente, i: lugar(0, 1, false) })), 1);
igual("ricochete: a quina", cenaDaTroca(ler(defendido({ quique: { ponto: { q: 0, r: -2 }, por: "ricochete" } })), ctx(frente))!.linhas[0].quina, { x: -1, y: emMetros({ q: 0, r: -2 }).y });
const salto = cenaDaTroca(ler(errou({ defesaTipo: null, defesaNome: "Sobressalto" })), ctx({ m: lugar(-4, 0), v: lugar(1, 2) }, { antes: () => ({ q: 1, r: 0 }) }))!.linhas[0];
igual("Sobressalto: o tiro vai onde a pessoa estava", [salto.alvo.id, salto.alvo.em.x, salto.parado], ["v", 1, true]);
const leque = ler(defendido({ grupoTamanho: 3, disparos: 1 }), defendido({ grupoTamanho: 3, workflowId: "w2", grupoIndice: 1, alvoOriginal: ilo }), defendido({ grupoTamanho: 3, workflowId: "w3", grupoIndice: 2, alvoOriginal: { ...ilo, tokenId: "x" } }));
igual("Rajada em três: de um lado ao outro", cenaDaTroca(leque, ctx({ m: lugar(-4, 0), v: lugar(1, 0), i: lugar(1, -2), x: lugar(-1, 2) }))!.linhas.map((l) => l.alvo.id), ["i", "v", "x"]);

// ── O motor: nada fora do lugar, e tudo volta
const A = { id: "a", em: { x: 0, y: 0 }, raio: RT }, em = (x: number, y: number, id = "b") => ({ id, em: { x, y }, raio: RT }), fins: Desfecho[] = ["acerta", "bloqueia", "erra", "esquiva", "apara", "cobre", "desvia"];
const cenas = [true, false].flatMap((golpe) => [0.6, 1, 6, 40].flatMap((d) => fins.flatMap((f) => [1, 6].flatMap((n) => [null, { x: d / 2, y: -2 }].flatMap((quina) => [A, null].map((de): CenaDeAtaque => ({ id: "c", golpe, de, linhas: [{ alvo: em(d, 0), fim: f, disparos: n, lado: 1, rotulo: null, quina, cobertura: f === "cobre" ? { ponto: { x: d / 2, y: 0 }, objeto: "o" } : null }] })))))));
const erradas = cenas.filter((c) => {
  const m = montarCena(c), valores = (s: number) => { const p = posesDaCena(m, s); return [...[...p.corpos.values()].flatMap((x) => [x.dx, x.dy, x.esc - 1, x.tinta, x.anel]), ...[...p.objetos.values()].flatMap((o) => [o.x, o.y])]; };
  const tempos = m.linhas.flatMap((l) => l.tiros.flatMap((h) => [h.t0, h.t1, h.t2, ...h.ida.flatMap((q) => [q.x, q.y])]));
  return [...tempos, m.assenta, m.fim, m.quieto, ...[0.02, 0.05, 0.1, 0.2, 0.4].flatMap(valores)].some((v) => !Number.isFinite(v)) || valores(m.assenta).some((v) => Math.abs(v) > 0.003) || m.linhas.some((l) => l.tiros.some((h) => h.t1 < h.t0));
});
igual(`${cenas.length} cenas: sem número quebrado e com todos de volta no fim`, erradas.length, 0);
igual("o tiro que passa para na parede", dec(montarCena({ id: "c", golpe: false, de: A, linhas: [{ alvo: em(3, 0), fim: "erra", disparos: 1, lado: 1, rotulo: null }] }, { ateAParede: ateAParede([{ a: { x: 3.5 * Math.sqrt(3), y: -5 }, b: { x: 3.5 * Math.sqrt(3), y: 5 } }]) }).linhas[0].tiros[0].alem!.x), 3.5);

// ── O relógio e a fila
const paradas = [{ em: 0.1, dura: 0.05 }, { em: 0.3, dura: 0.1 }];
igual("o quadro para e segue", [0.05, 0.12, 0.2, 0.4, 0.6].map((t) => dec(tempoDaCena(t, paradas))), [0.05, 0.1, 0.15, 0.3, 0.45]);
igual("ida e volta", [0.05, 0.2, 0.45].map((s) => dec(tempoDaCena(corridoAte(s, paradas), paradas))), [0.05, 0.2, 0.45]);
const cena = (id: string, de: string, alvo: string, x = 3) => montarCena({ id, golpe: false, de: { ...A, id: de }, linhas: [{ alvo: em(x, 0, alvo), fim: "acerta", disparos: 1, lado: 1, rotulo: ROTULOS.acerta }] });
const um = cena("1", "a", "b"), noAr = (f: ReturnType<typeof criarFila>, t: number) => f.noAr(t).map((x) => x.m.cena.id);
{
  const f = criarFila();
  f.por(um, 0); f.por(cena("2", "c", "d"), 0);
  igual("ataques sem ninguém em comum tocam juntos", noAr(f, 0.1), ["1", "2"]);
  igual("e acabam", [noAr(f, um.fim + 0.01), f.vazia()], [[], true]);
}
{
  const f = criarFila();
  f.por(um, 0); f.por(cena("2", "c", "b"), 0.1); f.por(cena("3", "d", "b"), 0.2);
  igual("no mesmo alvo, espera a vez", noAr(f, 0.3), ["1"]);
  igual("e a do meio não toca", noAr(f, um.assenta + 0.01), ["1", "3"]);
  igual("nunca há duas etiquetas nele", Array.from({ length: 60 }, (_, i) => f.noAr(0.3 + i / 20).filter((x) => x.etiqueta(x.m.linhas[0])).length).filter((n) => n > 1).length, 0);
}
{
  const f = criarFila();
  f.por(um, 0); f.por(cena("2", "a", "c"), 0.1);
  igual("quem ataca duas vezes não atira ao mesmo tempo", [noAr(f, 0.3), noAr(f, um.assenta + 0.01)], [["1"], ["1", "2"]]);
  igual("e a primeira etiqueta fica até o fim", !!f.noAr(um.linhas[0].tiros[0].t1 + 2.45)[0].etiqueta(um.linhas[0]), true);
  f.tirar("1");
  igual("a que foi tirada some", noAr(f, 1.3), ["2"]);
  f.por(cena("2", "a", "c"), 1.4);
  igual("a cena refeita entra no lugar da antiga", [noAr(f, 1.41).length, dec(f.noAr(1.41)[0].s)], [1, 0.01]);
}

console.log(falhas ? `\n${falhas} de ${total} falharam` : `\n${total} de ${total} ok`);
process.exit(falhas ? 1 : 0);
