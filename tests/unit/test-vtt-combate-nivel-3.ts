/** As magias Cognitivas e Sinápticas de nível 3 ou mais: o que mudam na conta. Uso: npx tsx tests/unit/test-vtt-combate-nivel-3.ts */
import { type Efeito, efeitoNovo, efeitoDeJson, laplaceDe, prazoDe } from "../../src/features/vtt/combate/efeitos";
import { ASSOMBRAR, BLACKOUT, COMANDO, GAIOLA, GRITO, HESITACAO, LAPLACE, MANADA, MARIONETE, MURALHA_MENTAL, NUBLAR, REDLINE, ULTIMO_CICLO, USURPACAO, VEU, magiaDoCombate } from "../../src/features/vtt/combate/magias";
import { acabaram, auraPerdida, cobraDeQuemIgnorou, comResposta, contraMagia, contraOImpulso, devePuxar, ignora, ladoDaSombra, noMesmoVeu, oQueEncerra, psiquicoEm, respostasAoSusto, revelar, semResposta, sombraNaRodada, velar } from "../../src/features/vtt/combate/mente";
import { type Conjuracao, dadosDepois, danoDoGolpe } from "../../src/features/vtt/combate/conjuracao";
import { estadoDeJson, nomeSemSentidos } from "../../src/features/vtt/combate/estado";
import { chavesDoTeste, doLaplace } from "../../src/features/vtt/combate/noAtaque";
import { reacoesDeJson } from "../../src/features/vtt/combate/troca";
import type { Arsenal } from "../../src/features/vtt/combate/arsenal";
import { pontoDaFuga } from "../../src/features/vtt/combate/mira";
import { acoesDaMaquina, substituidaDeJson } from "../../src/features/vtt/combate/substituir";
import { acaoSemCusto, andarDe, aplicarComando, comecarCombate, doRedline, paDaProximaAcao, paSemCusto, reacoesRestantes, type ComandoCombate, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const ef = (magia: string, x: Partial<Efeito> = {}): Efeito => efeitoNovo({ id: `${magia}:${x.em ?? ""}`, magia, de: "vera", ...x });
const base = comecarCombate([{ id: "a", nome: "A", lado: "pj" }, { id: "b", nome: "B", lado: "pn" }, { id: "vera", nome: "Vera", lado: "pj" }], null);
const de = (e: EstadoTrilha, id = "a") => e.participantes.find((p) => p.id === id)!;
const faz = (e: EstadoTrilha, ...l: ComandoCombate[]) => l.reduce(aplicarComando, e);

igual("custos, alcances e testes do livro", [GRITO, ASSOMBRAR, GAIOLA, MANADA, VEU, NUBLAR, COMANDO, MARIONETE, BLACKOUT, REDLINE, USURPACAO, LAPLACE].map((s) => { const m = magiaDoCombate(s)!; return [m.pa, m.mana, m.alcance, m.teste ?? null]; }),
  [[2, 5, 12, "Vontade"], [2, 4, 12, "Vontade"], [3, 5, 12, "Vontade"], [3, 4, 15, "Vontade"], [2, 4, 10, null], [3, 7, 0, "Lógica"], [3, 7, 12, "Vontade"], [3, 15, 20, "Vontade"], [2, 6, 20, null], [2, 6, 10, null], [0, 6, 15, magiaDoCombate(USURPACAO)!.teste ?? null], [2, 9, 0, null]]);

// ── Véu
const veu = [ef(VEU, { id: "v1:a", em: "a" }), ef(VEU, { id: "v1:b", em: "b" }), ef(VEU, { id: "v2:c", em: "c" })];
igual("Véu dá +2 contra magia cognitiva, e só contra ela", [contraMagia(veu, "a", HESITACAO, null), contraMagia(veu, "a", "cinetica_estase", null), contraMagia(veu, "d", HESITACAO, null)], [[{ nome: "Véu", valor: 2 }], [], []]);
igual("e deixa o dano psíquico pela metade", [psiquicoEm(veu, "a", 7), psiquicoEm(veu, "d", 7)], [3, 7]);
igual("sentem o golpe só os do mesmo Véu", noMesmoVeu(veu, "a"), ["b"]);

// ── Gaiola
const gaiola = ef(GAIOLA, { id: "g1", em: "b" });
const presa = faz(base, { t: "porEfeito", efeito: gaiola }), feriu = faz(presa, { t: "doeu", id: "b" });
igual("ferido na Gaiola, +1 para sair", [contraMagia(presa.efeitos, "b", GAIOLA, "g1"), contraMagia(feriu.efeitos, "b", GAIOLA, "g1")], [[], [{ nome: "Sofreu dano", valor: 1 }]]);

// ── Grito
const doPN = [ef(HESITACAO, { id: "h", de: "b", em: "a" }), ef("cinetica_estase", { id: "x", de: "b", em: "a" })];
igual("o Grito encerra o que o alvo sustenta de cognitivo", oQueEncerra(doPN, "b"), [{ id: "h", nome: "Hesitação" }]);
igual("a Muralha pode ir no lugar, se houver o que encerrar", [oQueEncerra([...doPN, ef(MURALHA_MENTAL, { id: "m", de: "vera", em: "b" })], "b").map((x) => x.id), oQueEncerra([ef(MURALHA_MENTAL, { id: "m", de: "vera", em: "b" })], "b")], [["h", "m"], []]);
const mudo = faz(base, { t: "semReacao", id: "b", por: "c1", desde: base.rodada } as ComandoCombate);
igual("sem Reações até o próximo turno, e volta quem desfaz", [reacoesRestantes(de(mudo, "b")), reacoesRestantes(de(faz(mudo, { t: "comReacao", id: "b", por: "c1" } as ComandoCombate), "b"))], [0, reacoesRestantes(de(base, "b"))]);

// ── Manada
const medo = ef(MANADA, { id: "n:a", em: "a", quem: "b", escolha: 0 }), atracao = ef(MANADA, { id: "n:a", em: "a", quem: "b", escolha: 1 });
const p = (q: number) => ({ q, r: 0 });
igual("medo: só chegar mais perto vai contra", [contraOImpulso(medo, p(5), p(3), p(0)), contraOImpulso(medo, p(5), p(7), p(0))], [true, false]);
igual("atração: só largar o lado da fonte vai contra", [contraOImpulso(atracao, p(1), p(4), p(0)), contraOImpulso(atracao, p(5), p(7), p(0))], [true, false]);
const comMedo = faz(base, { t: "porEfeito", efeito: medo }), foi = faz(comMedo, { t: "mover", id: "a", metros: 5, impulso: "n:a" } as ComandoCombate), semImpulso = faz(comMedo, { t: "mover", id: "a", metros: 5 });
igual("contra o impulso, +1 PA e 1d4 uma vez por rodada", [de(foi).paGasto - de(semImpulso).paGasto, foi.efeitos[0].deve, semImpulso.efeitos[0].deve ?? null], [1, { rodada: base.rodada, dado: "1d4" }, null]);
const puxa = faz(base, { t: "porEfeito", efeito: atracao });
igual("atração: o primeiro PA é para chegar perto", [devePuxar(atracao, de(puxa), p(5), p(0), 1), devePuxar(atracao, de(puxa), p(1), p(0), 1), devePuxar(medo, de(puxa), p(5), p(0), 1)], [true, false, false]);
const puxou = faz(puxa, { t: "atrair", id: "a" });
igual("puxado uma vez, gasta 1 PA e não repete", [de(puxou).paGasto, de(puxou).estado.puxado, devePuxar(atracao, de(puxou), p(5), p(0), 1), de(faz(puxou, { t: "atrair", id: "a" })).paGasto, de(faz(base, { t: "atrair", id: "a" })).paGasto], [1, 1, false, 1, 0]);

// ── Nublar
const aura = ef(NUBLAR, { id: "u", em: "vera", de: "vera", gente: ["a", "vera"] }), cega = ef(NUBLAR, { id: "u:b", em: "b", de: "vera" });
const nublada = faz(base, { t: "porEfeito", efeito: aura }, { t: "porEfeito", efeito: cega });
igual("quem falhou ignora os protegidos", [ignora(nublada.efeitos, "b", aura), ignora(nublada.efeitos, "a", aura)], [true, false]);
igual("agir contra quem ignora revela; contra outro, não", [revelar(nublada, "a", ["b"]).efeitos[0].gente, revelar(nublada, "a", ["c"]).efeitos[0].gente], [["vera"], ["a", "vera"]]);
const revelada = revelar(nublada, "a", ["b"]);
igual("a ação desfeita devolve a proteção, se a aura ainda existe", [auraPerdida(nublada, revelada, "a"), velar(revelada, "a", aura.id).efeitos[0].gente, velar(base, "a", aura.id).efeitos.length, auraPerdida(nublada, nublada, "a")], [aura.id, ["vera", "a"], 0, undefined]);
igual("Nublar e Marionete acabam sozinhos", [acabaram(nublada, () => p(0)).length, acabaram(faz(base, { t: "porEfeito", efeito: ef(MARIONETE, { em: "b" }) }), (id) => p(id === "b" ? 30 : 0)).map((x) => x.magia)], [0, [MARIONETE]]);

// ── Assombrar
const susto = ef(ASSOMBRAR, { em: "a", ate: { rodada: 4, janela: "rapidos" } as Efeito["ate"], susto: { rodada: 1, rumo: 2, resposta: null } });
igual("a sombra chega mais perto a cada rodada", [1, 2, 3].map((r) => sombraNaRodada(susto, r)), [0, 1, 2]);
igual("só responde depois da direção da rodada", [respostasAoSusto(susto, 1, true), respostasAoSusto(susto, 1, false), respostasAoSusto(susto, 2, true)], [["fugir", "confrontar", "ignorar"], ["confrontar", "ignorar"], []]);
igual("ignorar cobra só no fim do turno", cobraDeQuemIgnorou({ ...susto, susto: { rodada: 1, rumo: 2, resposta: "ignorar" } }, de(base), 1), false);

const comSombra = faz(base, { t: "porEfeito", efeito: ef(ASSOMBRAR, { id: "s", em: "a", susto: { rodada: 1, rumo: 315, resposta: null } }) }), sombra = (e: EstadoTrilha) => e.efeitos.find((x) => x.id === "s")!.susto;
const fugiu = comResposta(comSombra, "s", "fugir", { c: { q: 1, r: 2 } }), encara = comResposta(comSombra, "s", "confrontar", { teste: "t1" }), ignorou = comResposta(comSombra, "s", "ignorar");
igual("Fugir e Confrontar custam 1 PA; Ignorar, nada", [fugiu, encara, ignorou].map((e) => de(e).paGasto - de(comSombra).paGasto), [1, 1, 0]);
igual("a resposta guarda o que o Desfazer precisa", [sombra(fugiu)?.volta?.c, sombra(encara)?.volta?.teste, sombra(ignorou)?.resposta], [{ q: 1, r: 2 }, "t1", "ignorar"]);
igual("só se responde uma vez", comResposta(fugiu, "s", "ignorar") === fugiu, true);
igual("desfeita, a sombra espera de novo, o PA e o turno voltam", [fugiu, encara, ignorou].map((e) => { const v = semResposta(e, "s"); return [sombra(v), de(v).paGasto, de(v).aberto]; }), Array.from({ length: 3 }, () => [{ rodada: 1, rumo: 315, resposta: null }, de(comSombra).paGasto, de(comSombra).aberto]));
const zerada = faz(comSombra, { t: "pa", id: "a", gasto: de(comSombra).paTotal });
igual("sem PA, Fugir e Confrontar valem, e o Desfazer não devolve o que não saiu", (["fugir", "confrontar"] as const).map((r) => { const e = comResposta(zerada, "s", r); return [sombra(e)?.resposta, de(e).paGasto, de(semResposta(e, "s")).paGasto]; }), (["fugir", "confrontar"] as const).map((r) => [r, de(zerada).paTotal, de(zerada).paTotal]));
igual("de que lado ela vem", [0, 90, 180, 315, -45, 359].map(ladoDaSombra), ["do leste", "do sul", "do oeste", "do nordeste", "do nordeste", "do leste"]);
igual("a volta vai e volta do banco", efeitoDeJson(JSON.parse(JSON.stringify(fugiu.efeitos.find((x) => x.id === "s"))))?.susto, sombra(fugiu));
igual("foge só para longe, o Andar inteiro", [pontoDaFuga({ q: 0, r: 0 }, 180, 0, 6, []) !== null, pontoDaFuga({ q: 0, r: 0 }, 30, 0, 6, []), pontoDaFuga({ q: 0, r: 0 }, 90, 0, 6, [])], [true, null, null]);

// ── Substituir
const golpe = (mais: object) => ({ chave: "m", nome: "Metralhadora", icone: { arma: "Metralhadora" }, pa: 2, alcance: "30/60 m", golpe: { armaInstanceId: "i1", corpoACorpo: false, disparosMax: 3 }, municao: { atual: 5, max: 20 }, ...mais });
const arsenalDe = (...armas: object[]) => ({ armas }) as unknown as Arsenal;
igual("a máquina com ficha: arma, Mirar e Andar, dentro do PA já pago", acoesDaMaquina(arsenalDe(golpe({})), de(base), 2).map((a) => [a.nome, a.sub, a.pa, a.ate]), [["Metralhadora", "Um disparo", 2, 60], ["Mirar", "Percepção", 1, null], ["Andar", `Até ${andarDe(de(base))} m`, 1, andarDe(de(base))]]);
igual("com 1 PA, a arma de 2 fica fora; sem munição, também", [acoesDaMaquina(arsenalDe(golpe({})), de(base), 1).map((a) => a.nome), acoesDaMaquina(arsenalDe(golpe({ municao: { atual: 0, max: 20 } })), de(base), 2).map((a) => a.nome)], [["Mirar", "Andar"], ["Andar"]]);
igual("sem ficha, só anda", acoesDaMaquina(null, de(base), 2).map((a) => a.nome), ["Andar"]);
const trocada = { id: "u", efeito: "u:substitui:0", nome: "Andar", tipo: "andar", destino: { q: 3, r: 1 }, origem: { q: 1, r: 1 }, ate: 10, mov: null };
igual("o que ficou no lugar vai e volta do banco", [substituidaDeJson(JSON.parse(JSON.stringify(trocada))), substituidaDeJson({ id: "u" })], [trocada, null]);

// ── Redline
const linha = faz(base, { t: "porEfeito", efeito: ef(REDLINE, { id: "r", em: "a", feito: true }) });
igual("Redline dá +1 PA enquanto vale", [de(linha).paTotal - de(base).paTotal, de(faz(linha, { t: "tirarEfeito", efeitoId: "r" })).paTotal - de(base).paTotal], [1, 0]);

igual("na rodada seguinte, só o Redline que já virou soma", [doRedline(linha, "a"), doRedline(faz(base, { t: "porEfeito", efeito: ef(REDLINE, { id: "r", em: "a" }) }), "a")], [1, 0]);
const fimDoRedline = { tipo: "sofrer", magia: REDLINE, para: { tokenId: "a", characterId: null, nome: "A", pn: false }, vertente: 3, liberada: true, dados: [5], depois: { dado: "1d6", soma: false }, resposta: null, teste: null, testada: null } as unknown as Conjuracao;
igual("ao terminar, só o 1d6", [dadosDepois(fimDoRedline), danoDoGolpe(fimDoRedline)], [[6], 5]);

// ── Máquinas
const maq = faz(base, { t: "maquina", id: "b", maquina: { cd: 12 } });
igual("a máquina guarda a CD do sistema e some quando se desmarca", [de(maq, "b").estado.maquina, de(faz(maq, { t: "maquina", id: "b", maquina: null }), "b").estado.maquina ?? null, estadoDeJson(JSON.parse(JSON.stringify(de(maq, "b").estado))).maquina], [{ cd: 12 }, null, { cd: 12 }]);
igual("a 0 PD a máquina fica Inativa", [nomeSemSentidos(de(maq, "b").estado), nomeSemSentidos(de(maq, "a").estado)], ["Inativa", "Inconsciente"]);
const conta = (semSinal?: (id: string) => boolean) => chavesDoTeste([ef("sinaptica_assistente", { em: "a" })], "a", { pericia: "logica", rodada: 1, nomeDe: () => "", semSinal }).length;
igual("no Blackout, o Assistente não ajuda", [conta(), conta((id) => id === "a")], [1, 0]);

// ── Laplace
const lap = faz(base, { t: "porEfeito", efeito: ef(LAPLACE, { id: "l", em: "vera" }) }), antes = faz(lap, { t: "pa", id: "a", gasto: de(lap).paTotal }, { t: "porEfeito", efeito: ef(LAPLACE, { id: "l2:antecipa", em: "a", livre: 1 }) });
igual("+1 em quem conjurou, e não em quem só agiu antes", [doLaplace(antes.efeitos, "vera"), doLaplace(antes.efeitos, "a"), laplaceDe(antes.efeitos, "a")], [[{ nome: "Laplace", valor: 1 }], [], null]);
igual("Antecipação: 1 PA sem custo, para quem já gastou tudo", [paSemCusto(antes, "a"), paDaProximaAcao(antes, de(antes)), !!acaoSemCusto(antes, "vera")], [1, 1, false]);
const agiu = faz(antes, { t: "acao", id: "a", pa: 1 }), caro = faz(faz(lap, { t: "porEfeito", efeito: ef(LAPLACE, { id: "l2:antecipa", em: "a", livre: 1 }) }), { t: "acao", id: "a", pa: 2 });
igual("usou, acabou; uma ação de 2 PA se paga inteira", [de(agiu).paGasto === de(antes).paGasto, !!acaoSemCusto(agiu, "a"), de(caro).paGasto], [true, false, 2]);
igual("o Último Ciclo continua valendo 2 PA", paSemCusto(faz(base, { t: "porEfeito", efeito: ef(ULTIMO_CICLO, { em: "a" }) }), "a"), 2);
const L = { tokenId: "a", characterId: null, nome: "A", pn: false }, feita = { id: "x", magia: LAPLACE, por: L, pegou: true, laplace: { modo: "segundo", para: L, lado: "defesa", golpe: "g", dados: [3, 8], vale: 1 } };
igual("o Segundo Desfecho vai e volta do banco com os dois dados", reacoesDeJson(JSON.parse(JSON.stringify([feita])))[0]?.laplace, feita.laplace);
igual("a Usurpação guarda o alvo novo e o de antes", (({ novo, era }) => [novo?.nome, era?.nome])(reacoesDeJson([{ id: "y", magia: USURPACAO, por: L, pegou: true, novo: L, era: { ...L, nome: "B" } }])[0]), ["A", "B"]);

const volta = efeitoDeJson(JSON.parse(JSON.stringify({ ...aura, deve: { rodada: 1, dado: "1d4" }, susto: susto.susto, ferido: true, traz: "atordoado" })));
igual("os campos novos vão e voltam do banco", [volta?.gente, volta?.deve, volta?.susto, volta?.ferido, volta?.traz], [aura.gente, { rodada: 1, dado: "1d4" }, susto.susto, true, "atordoado"]);
igual("o Comando vale até o alvo agir", !!prazoDe(COMANDO, { rodada: 1, janela: base.janela }), true);

console.log(`\n${total - falhas} de ${total} ok.`);
process.exit(falhas ? 1 : 0);
