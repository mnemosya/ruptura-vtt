/** Magias de nível 1 no combate: catálogo, efeitos, mira e fases. Uso: npx tsx tests/unit/test-vtt-combate-magias.ts */
import { deMetros, metrosEntre } from "../../src/features/vtt/combate/area";
import { type Conjuracao, alcanceDoEmpurrao, faseDe, fraseDe, funcionou } from "../../src/features/vtt/combate/conjuracao";
import { dentroDoLugar, duracaoDe, efeitoNovo, linhasDaBarreira, por, prazoDe, vencer } from "../../src/features/vtt/combate/efeitos";
import { ARRANQUE, BARREIRA, ESFERAS, MAGIAS, cdDaVertente, magiaDoCombate, niveisPossiveis, noNivel, pedePainel, semTestar, textoDe, vaiEmPessoa } from "../../src/features/vtt/combate/magias";
import { destinoDoEmpurrao, mirar, ondeMirar, pararNaParede, preparoInicial } from "../../src/features/vtt/combate/mira";
import { aplicarComando, comecarCombate } from "../../src/features/vtt/combate/modelo";
import { segmentosQueTapam } from "../../src/features/vtt/dominio/visao";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const em = (x: number, y: number) => deMetros({ x, y });

// catálogo
/** A toxina na arma não se conjura: é o que a dose da Peçonha faz. */
const todas = Object.values(MAGIAS).filter((m) => m.slug !== "biotica_toxina");
igual("são 106 magias", todas.length, 106);
igual("cada uma tem por onde ser usada", todas.filter((m) => !(vaiEmPessoa(m) || pedePainel(m) || m.uso === "movimento" || m.uso === "reacao")).map((m) => m.slug), []);
igual("nenhum texto fica com marca por trocar", todas.flatMap((m) => [m.efeito, m.sofre, m.conte, ...(m.escolhas ?? []).map((e) => e.texto)].flat().filter((t): t is string => !!t).map((t) => textoDe(t, 0, { nivel: 2 })).filter((t) => /[{}]/.test(t))), []);
igual("CD da Vertente: 6 + 2 × nível", [1, 2, 3, 5].map(cdDaVertente), [8, 10, 12, 16]);
igual("Esferas custam 1 Mana cada, de 3 a 6", [2, 3, 5, 9].map((n) => noNivel(magiaDoCombate(ESFERAS)!, 1, n).mana), [3, 3, 5, 6]);
igual("só emprega até o nível que tem", niveisPossiveis(magiaDoCombate(BARREIRA)!, 2), [1, 2]);
igual("aliado aceita sem testar; inimigo testa", [true, false].map((x) => semTestar(magiaDoCombate("cinetica_telecinese")!, x)), [true, false]);
igual("Febre testa até em aliado", semTestar(magiaDoCombate("biotica_febre")!, true), false);

// mira
const barreira = magiaDoCombate(BARREIRA)!, x = preparoInicial(barreira, 1), eu = em(20, 20);
const parede = mirar(barreira, x, eu, em(25, 20), null, [], []);
igual("a parede nasce de frente para quem conjura", [parede.lugar?.forma, parede.lugar?.tam, parede.fora, parede.ocupado], ["parede", 2, false, false]);
igual("fora do alcance", mirar(barreira, x, eu, em(30, 20), null, [], []).fora, true);
igual("alguém no meio ocupa", mirar(barreira, x, eu, em(25, 20), null, [{ c: em(25, 20.5) }], []).ocupado, true);
igual("domo cabe quem está dentro, não na borda", [em(25, 20), em(26, 20)].map((c) => mirar(barreira, { ...x, forma: "domo" }, eu, em(25, 20), null, [{ c }], []).ocupado), [false, true]);
const linhas = linhasDaBarreira(parede.lugar!), tapa = segmentosQueTapam([{ id: "m", sceneId: "", tipo: "parede", pontos: linhas, bloqueiaMovimento: true, revision: 0 }]);
igual("a Barreira segura quem é empurrado", pararNaParede(eu, em(29, 20), 9, tapa).metros < 5, true);
igual("sem parede, para no máximo da magia", Math.round(pararNaParede(eu, em(40, 20), 5, []).metros), 5);
igual("puxar não passa por cima de quem puxa", Math.round(metrosEntre(eu, destinoDoEmpurrao(em(22, 20), eu, 5, true))), 1);
igual("a Sonda varre ao redor ou lê um dispositivo", [0, 1].map((escolha) => ondeMirar(magiaDoCombate("sinaptica_sonda")!, { ...preparoInicial(magiaDoCombate("sinaptica_sonda")!, 1), escolha })), ["aura", "dispositivo"]);

// efeitos
const nova = efeitoNovo({ id: "a", magia: BARREIRA, de: "k", ...prazoDe(BARREIRA, { rodada: 1, janela: "rapidos" }) });
igual("Barreira dura 6 rodadas", duracaoDe(nova, 1), "mais 6 rodadas");
igual("vence no fim da mesma janela", [vencer([nova], 7, "rapidos")[0].ate, vencer([nova], 6, "lentos")[0].ate !== null], [null, true]);
igual("acabada, a Barreira fica sem sustentação", vencer([nova], 7, "rapidos")[0].texto, "Sem sustentação arcana");
const aguca = (id: string) => efeitoNovo({ id, magia: "biotica_agucar_sentidos", de: "k", em: "m" });
igual("a mesma magia na mesma pessoa troca, não soma", por([aguca("1")], aguca("2")).map((e) => e.id), ["2"]);
igual("quadrado de 2 m", [em(20.9, 20), em(21.2, 20)].map((c) => dentroDoLugar(c, { c: eu, forma: "quadrado", tam: 2 })), [true, false]);

// movimento da magia
const e0 = comecarCombate([{ id: "k", nome: "Kestrel", lado: "pj" }], null);
const foi = aplicarComando(e0, { t: "mover", id: "k", metros: 12, forma: "magia" }).participantes[0];
igual("o Arranque não gasta PA nem metros de Andar", [foi.paGasto, foi.mov, foi.correu], [0, null, false]);

// fases
const l = (tokenId: string, pn: boolean) => ({ tokenId, characterId: null, nome: tokenId, pn });
const c = (mais: Partial<Conjuracao>): Conjuracao => ({
  id: "c", passo: 0, sceneId: "s", rodada: 1, tipo: "conjurar", de: l("Kestrel", false), para: l("Vigia", true), magia: "cinetica_telecinese", escolha: 0, nivel: 1, vertente: 1, cd: 8, esferas: null, arma: null, emObjeto: false,
  lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null, origem: null, teste: "Resistir", testada: null, resposta: null, freio: 0, liberada: false, dados: [],
  custo: { pa: 2, abriu: false, mana: 2, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null, ...mais,
});
const caiu = { dado: 2, parcelas: [], total: 3, passou: false, reacao: false }, passou = { ...caiu, total: 9, passou: true };
igual("Resistir para no narrador; depois testa, libera e escolhe o destino", [c({}), c({ testada: "Vigor" }), c({ testada: "Vigor", resposta: caiu }), c({ testada: "Vigor", resposta: caiu, liberada: true })].map(faseDe), ["teste", "resposta", "liberar", "destino"]);
igual("resistiu: não há destino a escolher", [funcionou(c({ testada: "Vigor", resposta: passou })), faseDe(c({ testada: "Vigor", resposta: passou, liberada: true }))], [false, "aplicar"]);
igual("Febre pede o dado só quando pega", [caiu, passou].map((resposta) => faseDe(c({ magia: "biotica_febre", testada: "Vigor", resposta, liberada: true }))), ["dano", "aplicar"]);
igual("Contravetor tira 5 m", [alcanceDoEmpurrao(c({})), alcanceDoEmpurrao(c({ freio: 5 }))], [5, 0]);
igual("as frases", [fraseDe(c({ testada: "Vigor", resposta: passou })), fraseDe(c({ magia: ARRANQUE, teste: null, para: null, metros: 12 }))], ["Vigia resistiu", "Avanço 12 m"]);

console.log(`\n${total - falhas} de ${total} ok.`);
process.exit(falhas ? 1 : 0);
