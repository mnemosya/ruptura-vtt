/** Regras do combate (`vtt/combate/modelo.ts`). Uso: npx tsx tests/unit/test-vtt-combate.ts */
import {
  aplicarComando, comecarCombate, custoDeMover, encerrouTurno, gastosParaFicha, guardouPa, opcoesDeMover, paDaFicha,
  receberDaFicha, reacoesRestantes, saldoDePa, segmentosDaPlaca, type ComandoCombate,
} from "../../src/features/vtt/combate/modelo";
import type { EstadoTrilha } from "../../src/features/vtt/combate/modelo";
import { trilhaDeJson, trilhaParaJson } from "../../src/features/vtt/combate/serializacao";

let falhas = 0, total = 0;
/** A ordem dos campos não conta. */
const emOrdem = (v: unknown): unknown => Array.isArray(v) ? v.map(emOrdem)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, emOrdem(x)])) : v;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(emOrdem(veio)), b = JSON.stringify(emOrdem(esperado));
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const inicio = (surpreende: "pj" | "pn" | null = null) => comecarCombate([
  { id: "k", nome: "Kestrel", lado: "pj", reacoesTotal: 3, desloc: 13 },
  { id: "m", nome: "Mara", lado: "pj", paTotal: 4 },
  { id: "v", nome: "Vigia", lado: "pn" },
  { id: "n", nome: "Drone", lado: "neutro" },
], surpreende);
const faz = (e: EstadoTrilha, ...cs: ComandoCombate[]) => cs.reduce(aplicarComando, e);
const quem = (e: EstadoTrilha, id: string) => e.participantes.find((p) => p.id === id)!;
const abertos = (e: EstadoTrilha) => e.participantes.filter((p) => p.aberto).map((p) => p.id);

// começo
const e0 = inicio();
igual("neutro entra com os PN", quem(e0, "n").lado, "pn");
igual("ninguém começa com o turno aberto", abertos(e0), []);
igual("sem ficha: 3 PA e 10 m", [quem(e0, "v").paTotal, quem(e0, "v").desloc], [3, 10]);

// turnos abertos ao mesmo tempo
const dois = faz(e0, { t: "acao", id: "k", pa: 1 }, { t: "acao", id: "v", pa: 2 });
igual("agir não fecha o turno de ninguém", abertos(dois), ["k", "v"]);
igual("agindoId é o último que abriu", dois.agindoId, "v");
const fechou = faz(dois, { t: "encerrar", id: "v" });
igual("encerrar volta para quem segue aberto", [fechou.agindoId, encerrouTurno(quem(fechou, "v"))], ["k", true]);
const reabriu = faz(fechou, { t: "acao", id: "v", pa: 1 });
igual("agir de novo reabre", [abertos(reabriu), encerrouTurno(quem(reabriu, "v")), quem(reabriu, "v").paGasto], [["k", "v"], false, 3]);

// PA
igual("clicar no losango gasta e abre", [quem(faz(e0, { t: "pa", id: "k", gasto: 2 }), "k").paGasto, abertos(faz(e0, { t: "pa", id: "k", gasto: 2 }))], [2, ["k"]]);
igual("devolver PA não fecha", abertos(faz(e0, { t: "pa", id: "k", gasto: 2 }, { t: "pa", id: "k", gasto: 0 })), ["k"]);
igual("gasto nunca passa do total", quem(faz(e0, { t: "acao", id: "k", pa: 9 }), "k").paGasto, 3);
igual("3º PA nos rápidos não é travado", saldoDePa(e0, quem(e0, "k")), 3);
igual("gastar 3 PA conta como lento", quem(faz(e0, { t: "acao", id: "k", pa: 3 }, { t: "encerrar", id: "k" }), "k").agiuEm, ["lentos"]);
igual("Ranking C mostra 4 traços", segmentosDaPlaca(e0, quem(e0, "m")).length, 4);
const re = faz(e0, { t: "reacoes", id: "k", gastas: 1 });
igual("Reação gasta não abre o turno", [reacoesRestantes(quem(re, "k")), abertos(re)], [2, []]);

// segundo turno (cap. 21, Fragmentando o turno)
const acao = (id: string, pa: number): ComandoCombate => ({ t: "acao", id, pa }), fim = (id: string): ComandoCombate => ({ t: "encerrar", id });
const jeito = (e: EstadoTrilha, id: string) => [saldoDePa(e, quem(e, id)), guardouPa(quem(e, id)), encerrouTurno(quem(e, id))];
const g1 = faz(e0, acao("k", 1), fim("k"));
igual("encerrar com PA sobrando guarda o que sobrou", jeito(g1, "k"), [2, true, false]);
const mesmo = faz(e0, { t: "mover", id: "k", metros: 5 }, fim("k"), { t: "mover", id: "k", metros: 3 });
igual("sem ninguém no meio é o mesmo turno: segue andando o que faltava", [quem(mesmo, "k").paGasto, quem(mesmo, "k").fragmentouEm], [1, null]);
const g2 = faz(g1, acao("v", 2));
igual("alguém agiu: nos rápidos restam 2 PA no total", jeito(g2, "k"), [1, true, false]);
const outro = faz(e0, { t: "mover", id: "k", metros: 5 }, fim("k"), acao("v", 1));
igual("no segundo turno o deslocamento recomeça", quem(outro, "k").mov, null);
igual("exemplo do livro: 4 PA, gastou 1 nos rápidos, só volta com 1", jeito(faz(e0, acao("m", 1), fim("m"), acao("v", 1), { t: "lentos" }), "m"), [1, true, false]);
igual("encerrar o segundo turno acaba com a rodada da pessoa", jeito(faz(e0, acao("m", 1), fim("m"), { t: "lentos" }, acao("v", 1), acao("m", 1), fim("m")), "m").slice(1), [false, true]);
igual("nos lentos volta com todo o saldo", jeito(faz(e0, { t: "lentos" }, acao("m", 1), fim("m"), acao("v", 1)), "m"), [3, true, false]);
igual("gastou os 2 PA dos rápidos: não há o que guardar", encerrouTurno(quem(faz(e0, acao("k", 2), fim("k")), "k")), true);
igual("passar a vez sem gastar não limita os lentos", jeito(faz(e0, fim("m"), acao("v", 1), { t: "lentos" }), "m")[0], 4);
igual("a janela passou com o turno aberto: conta como encerrado", jeito(faz(e0, acao("m", 1), { t: "lentos" }), "m"), [1, true, false]);

// janela e rodada
const lentos = faz(dois, { t: "lentos" });
igual("passar para os lentos fecha todos", [lentos.janela, abertos(lentos), lentos.agindoId], ["lentos", [], null]);
igual("dá para voltar aos rápidos", faz(lentos, { t: "rapidos" }).janela, "rapidos");
const r2 = faz(dois, { t: "reacoes", id: "k", gastas: 2 }, { t: "mover", id: "k", metros: 5 }, { t: "lentos" }, { t: "rodada" });
igual("rodada nova zera tudo", [r2.rodada, r2.janela, quem(r2, "k").paGasto, quem(r2, "k").reacoesGastas, quem(r2, "k").mov, encerrouTurno(quem(r2, "k"))], [2, "rapidos", 0, 0, null, false]);

// emboscada e trégua
const emb = inicio("pn");
igual("surpreendido não tem PA", [saldoDePa(emb, quem(emb, "k")), saldoDePa(emb, quem(emb, "v")), segmentosDaPlaca(emb, quem(emb, "k"))], [0, 2, ["gasto", "gasto"]]);
igual("trégua volta à emboscada", [faz(emb, { t: "tregua" }).modo, faz(emb, { t: "tregua" }, { t: "retomar" }).modo], ["tregua", "emboscada"]);
igual("a emboscada dura uma rodada", faz(emb, { t: "rodada" }).modo, "combate");
igual("na trégua andar não gasta", quem(faz(e0, { t: "tregua" }, { t: "mover", id: "k", metros: 9 }), "k").paGasto, 0);

// deslocamento (Corpo 3: 13 m)
const k = quem(e0, "k");
const custo = (n: number, p = k) => { const c = custoDeMover(p, n); return [c.nome, c.pa, c.sobra]; };
igual("9 m é Andar", custo(9), ["Andar", 1, 4]);
igual("13 m ainda é Andar", custo(13), ["Andar", 1, 0]);
igual("21 m é Correr", custo(21), ["Correr", 1, 5]);
igual("27 m são duas vezes, 3 PA", custo(27), ["Deslocar-se 2 vezes", 3, 0]);
const a6 = faz(e0, { t: "mover", id: "k", metros: 6 });
igual("andou 6 de 13, sobram 7", [quem(a6, "k").paGasto, quem(a6, "k").mov, abertos(a6)], [1, { vezes: 1, sobra: 7, total: 13, forma: "andar" }, ["k"]]);
const a10 = faz(a6, { t: "mover", id: "k", metros: 4 });
igual("a sobra não gasta PA", [quem(a10, "k").paGasto, quem(a10, "k").mov?.sobra], [1, 3]);
igual("repetir custa 1 PA a mais", custo(10, quem(a10, "k")), ["Andar", 2, 6]);
const cor = faz(e0, { t: "mover", id: "k", metros: 5, forma: "correr" });
igual("Correr escolhido no menu", [quem(cor, "k").paGasto, quem(cor, "k").mov?.sobra, quem(cor, "k").correu], [1, 21, true]);
const man = faz(e0, { t: "mover", id: "k", metros: 5, forma: "manobrar" });
igual("Manobrar não deixa sobra", [quem(man, "k").paGasto, quem(man, "k").mov?.sobra], [1, 0]);
igual("9 m: saltar e esconder ficam longe", opcoesDeMover(k, 9).filter((o) => o.longe).map((o) => o.forma), ["saltar", "esconder"]);
igual("terreno difícil não conta para manobrar e saltar", opcoesDeMover({ ...k, desloc: 11 }, 12, 2).filter((o) => o.longe).map((o) => o.forma), ["andar", "esconder"]);
igual("a linha apagada diz até onde se chega", opcoesDeMover({ ...k, desloc: 11 }, 45).map((o) => o.motivo), [
  "Longe demais: você anda até 11 m", "Longe demais: você corre até 44 m", "Longe demais: você manobra até 11 m", "Longe demais: você salta até 3 m, com teste", "Longe demais: assim você anda até 5 m",
]);
igual("sobra aparece no menu", opcoesDeMover(quem(a6, "k"), 5)[0], { forma: "andar", nome: "Andar", sub: "Restam 7 m do último", pa: 0, longe: false });

// desfazer
const antes = quem(e0, "k");
const desfez = faz(a6, { t: "restaurar", rodada: 1, participante: antes });
igual("desfazer a primeira ação fecha o turno", [quem(desfez, "k"), desfez.agindoId], [antes, null]);
igual("desfazer de outra rodada não faz nada", faz(r2, { t: "restaurar", rodada: 1, participante: antes }) === r2, true);

// ficha
igual("crédito do Caçador vira PA extra", paDaFicha(3, -1), { paTotal: 4, paGasto: 0 });
igual("ida e volta com crédito", gastosParaFicha(3, { paTotal: 4, paGasto: 2 }), 1);
igual("ida e volta sem crédito", gastosParaFicha(3, paDaFicha(3, 2)), 2);
const f = { paTotal: 3, paGasto: 2, reacoesTotal: 3, reacoesGastas: 0, desloc: 13 };
igual("ataque pelo Console abre o turno", abertos(receberDaFicha(e0, "k", f, true)), ["k"]);
igual("ficha igual não muda nada", receberDaFicha(e0, "k", { ...f, paGasto: 0 }, true) === e0, true);

// gravação
igual("ida e volta pelo banco", trilhaDeJson(JSON.parse(JSON.stringify(trilhaParaJson(a6)))), a6);
igual("trégua guarda quem surpreendeu", trilhaDeJson(trilhaParaJson(faz(emb, { t: "tregua" })))?.ladoSurpresa, "pn");
console.log(`\n${total - falhas}/${total}`);
if (falhas) process.exit(1);
