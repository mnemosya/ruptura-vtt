/** Magias de nível 1 no combate: catálogo, efeitos, mira e fases. Uso: npx tsx tests/unit/test-vtt-combate-magias.ts */
import { deMetros, metrosEntre } from "../../src/features/vtt/combate/area";
import { type Conjuracao, alcanceDoEmpurrao, buscaNoMapa, chaveDaFaixa, chaveDaVez, chaveDoResultado, dadosDepois, faseDe, fraseDe, funcionou, oQueFalta, pedeOVeredito, podeDesequilibrar, podeEncerrar } from "../../src/features/vtt/combate/conjuracao";
import { dentroDoLugar, duracaoDe, efeitoNovo, linhasDaBarreira, por, prazoDe, vencer } from "../../src/features/vtt/combate/efeitos";
import { ARRANQUE, BARREIRA, ESFERAS, MAGIAS, cdDaVertente, magiaDoCombate, niveisPossiveis, noNivel, pedePainel, semTestar, textoDe, vaiEmPessoa } from "../../src/features/vtt/combate/magias";
import { destinoDoEmpurrao, mirar, ondeMirar, pararNaParede, preparoInicial } from "../../src/features/vtt/combate/mira";
import { segueGuardada } from "../../src/features/vtt/combate/guardadas";
import { impactoNaMagia, nomesDosSurtos, pontosDos, somaComImpacto, surtosDeJson, surtosQueValem, urgenciaMaxima } from "../../src/features/vtt/combate/surtos";
import { somaDosExtras } from "../../src/features/vtt/combate/troca";
import { textoDoExtra } from "../../src/features/vtt/combate/noAtaque";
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
/** A toxina na arma não se conjura: é o que a dose da Peçonha faz. Os testes do sucesso crítico também não. */
const todas = Object.values(MAGIAS).filter((m) => m.slug !== "biotica_toxina" && !m.slug.startsWith("critico_"));
igual("são 118 magias", todas.length, 118);
igual("cada uma tem por onde ser usada", todas.filter((m) => !(vaiEmPessoa(m) || pedePainel(m) || m.uso === "movimento" || m.uso === "reacao")).map((m) => m.slug), []);
igual("nenhum texto fica com marca por trocar", todas.flatMap((m) => [m.efeito, m.sofre, m.conte, ...(m.escolhas ?? []).map((e) => e.texto)].flat().filter((t): t is string => !!t).map((t) => textoDe(t, 0, { nivel: 2 })).filter((t) => /[{}]/.test(t))), []);
igual("CD da Vertente: 6 + 2 × nível", [1, 2, 3, 5].map(cdDaVertente), [8, 10, 12, 16]);
igual("Esferas custam 1 Mana cada, de 3 a 6", [2, 3, 5, 9].map((n) => noNivel(magiaDoCombate(ESFERAS)!, 1, n).mana), [3, 3, 5, 6]);
igual("só emprega até o nível que tem", niveisPossiveis(magiaDoCombate(BARREIRA)!, 2), [1, 2]);
igual("aliado aceita sem testar; inimigo testa", [true, false].map((x) => semTestar(magiaDoCombate("cinetica_telecinese")!, x)), [true, false]);
igual("Febre testa até em aliado", semTestar(magiaDoCombate("biotica_febre")!, true), false);

// mira
const barreira = magiaDoCombate(BARREIRA)!, x = preparoInicial(barreira, 1), eu = em(20, 20);
const parede = mirar(barreira, x, eu, em(25, 20), null, 90, [], []);
igual("a parede fica onde se clicou", [parede.lugar?.forma, parede.lugar?.tam, parede.fora, parede.ocupado], ["parede", 2, false, false]);
igual("fora do alcance", mirar(barreira, x, eu, em(30, 20), null, 0, [], []).fora, true);
igual("alguém no meio ocupa", mirar(barreira, x, eu, em(25, 20), null, 90, [{ c: em(25, 20.5) }], []).ocupado, true);
igual("domo cabe quem está dentro, não na borda", [em(25, 20), em(26, 20)].map((c) => mirar(barreira, { ...x, forma: "domo" }, eu, em(25, 20), null, 0, [{ c }], []).ocupado), [false, true]);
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
igual("Resistir para no narrador; depois testa e escolhe o destino", [c({}), c({ testada: "Vigor" }), c({ testada: "Vigor", resposta: caiu }), c({ testada: "Vigor", resposta: caiu, liberada: true })].map(faseDe), ["teste", "resposta", "liberar", "destino"]);
const levado = c({ testada: "Vigor", resposta: caiu, liberada: true, destino: { q: 1, r: 0 }, metros: 5, segura: { ate: 1, por: ["x"] } });
igual("o empurrão espera o Contravetor, e só ele", [levado, { ...levado, solta: true as const }, { ...levado, freio: 5, metros: 0 }, { ...levado, segura: undefined }].map(faseDe), ["freio", "aplicar", "aplicar", "aplicar"]);
igual("só o sensor protegido espera o narrador", [c({ teste: null }), c({ teste: "Tecnomagia", testada: "Tecnomagia", resposta: { ...passou, passou: null } })].map(pedeOVeredito), [false, true]);
igual("só a Varredura depende do mapa do narrador", [["sinaptica_sonda", 0], ["sinaptica_sonda", 1], ["biotica_febre", 0]].map(([magia, escolha]) => buscaNoMapa({ magia: magia as string, escolha: escolha as number })), [true, false, false]);
igual("resistiu: não há destino a escolher", [funcionou(c({ testada: "Vigor", resposta: passou })), faseDe(c({ testada: "Vigor", resposta: passou, liberada: true }))], [false, "aplicar"]);
igual("Febre pede o dado só quando pega", [caiu, passou].map((resposta) => faseDe(c({ magia: "biotica_febre", testada: "Vigor", resposta, liberada: true }))), ["dano", "aplicar"]);
igual("Contravetor tira 5 m", [alcanceDoEmpurrao(c({})), alcanceDoEmpurrao(c({ freio: 5 }))], [5, 0]);
const resistiu = c({ testada: "Vigor", resposta: passou, liberada: true }), refeita = { ...resistiu, desequilibrio: { antes: passou } } as unknown as Conjuracao;
igual("Desequilíbrio: só depois de liberar, em quem passou, uma vez", [resistiu, c({ testada: "Vigor", resposta: passou }), c({ testada: "Vigor", resposta: caiu, liberada: true }), refeita, { ...resistiu, cancelada: true }].map(podeDesequilibrar), [true, false, false, false, false]);
igual("encerrada, não espera mais ninguém nem pode ser refeita", (({ encerrada, ...x }) => [faseDe({ ...x, encerrada }), podeDesequilibrar({ ...x, encerrada }), faseDe(x)])({ ...c({ testada: "Vigor" }), encerrada: true as const }), ["encerrada", false, "resposta"]);
igual("só se encerra o que espera alguém", [c({ testada: "Vigor" }), c({ fim: { dano: null, feito: [], metros: null } }), { ...c({ testada: "Vigor" }), cancelada: true }].map(podeEncerrar), [true, false, false]);
igual("em quem passou não há dano a machucar: ainda dá", podeDesequilibrar(c({ magia: "biotica_febre", testada: "Vigor", resposta: passou, liberada: true, dados: [3] })), true);
igual("refeita, aplica por outra trava", [chaveDaVez(resistiu) === resistiu.id, chaveDaVez(refeita) === `${resistiu.id}:desequilibrio`], [true, true]);
// Surtos ao conjurar: Urgência, Impacto e Discrição.
const de = (slug: string) => magiaDoCombate(slug)!, furia = { historico_ruptura: [{ marcaId: "furia_arcana" }, { marcaId: "fluxo_restaurador" }] } as unknown as Parameters<typeof impactoNaMagia>[3];
igual("Impacto: o dado de cada magia", ["biotica_enxerto", "cognitiva_ataraxia", "biotica_febre", "cinetica_enterrada", "energetica_rajada_elemental", "cognitiva_modular_emocao"].map((x) => impactoNaMagia(de(x), 0, false, null)?.lados ?? null), [6, 8, 4, 6, 8, null]);
igual("Rajada Gélida soma 1d10", impactoNaMagia(de("energetica_rajada_elemental"), 1, false, null), { lados: 10, dados: 1 });
igual("com a Marca, dois dados; Barreira Giratória não é de Ataque", ["biotica_enxerto", "biotica_febre", "cinetica_barreira_giratoria"].map((x) => impactoNaMagia(de(x), 0, false, furia)?.dados), [2, 2, 1]);
igual("Urgência: até 0 PA, e nada em Reação", [urgenciaMaxima(de("biotica_febre"), false), urgenciaMaxima(de("energetica_rajada_elemental"), true), urgenciaMaxima(de("biotica_febre"), false, true), urgenciaMaxima(de("cinetica_contravetor"), false)], [2, 1, 0, 0]);
igual("só vale o que a magia aceita", surtosQueValem({ urgencia: 3, impacto: true, discricao: true }, de("cognitiva_modular_emocao"), { escolha: 0, emObjeto: false, carga: false }), { urgencia: Math.min(3, de("cognitiva_modular_emocao").pa), impacto: false, discricao: true });
igual("um ponto por Surto, e a Urgência um por PA", [pontosDos({ urgencia: 2, impacto: true, discricao: false }).length, nomesDosSurtos(pontosDos({ urgencia: 2, impacto: true, discricao: true }))], [3, "Surtos de Urgência, Impacto e Discrição"]);
igual("o que vem do navegador", [surtosDeJson({ urgencia: 9, impacto: 1 }), surtosDeJson(null)], [{ urgencia: 3, impacto: false, discricao: false }, { urgencia: 0, impacto: false, discricao: false }]);
igual("Impacto soma; com a Marca, só o maior", [somaComImpacto([3, 2, 4], 1), somaComImpacto([3, 2, 4], 2)], [9, 7]);
const comImpacto = c({ magia: "biotica_febre", testada: "Vigor", resposta: caiu, liberada: true, impacto: 1 });
igual("Febre com Impacto rola dois dados", [dadosDepois(comImpacto), dadosDepois({ ...comImpacto, impacto: 2 }), dadosDepois({ ...comImpacto, impacto: undefined })], [[4, 4], [4, 4, 4], [4]]);
const extra = { nome: "Impacto", sinal: 1 as const, mod: 0, efeitoId: null, lados: 8, n: 2 };
igual("na Rajada, o extra com a Marca vale o maior", [somaDosExtras([extra], [3, 7]), somaDosExtras([{ ...extra, maior: true }], [3, 7]), textoDoExtra({ ...extra, maior: true }).conta], [10, 7, "+1d8"]);
igual("as frases", [fraseDe(c({ testada: "Vigor", resposta: passou })), fraseDe(c({ magia: ARRANQUE, teste: null, para: null, metros: 12 }))], ["Vigia resistiu", "Avanço 12 m"]);

// o X da faixa
const g = (fase: string, pede: boolean) => ({ fase, pede });
igual("sem X, a faixa fica", segueGuardada(undefined, g("teste", true)), false);
igual("fechada na própria vez, segue guardada na mesma fase", segueGuardada(g("teste", true), g("teste", true)), true);
igual("fechada na própria vez, abre quando a fase muda e pede de novo", segueGuardada(g("teste", true), g("dano", true)), false);
igual("fechada na vez de outro, segue guardada enquanto não pede", segueGuardada(g("resposta", false), g("dano", false)), true);
igual("fechada na vez de outro, abre quando chega a vez", segueGuardada(g("resposta", false), g("resposta", true)), false);
igual("desfeita, a magia avisa de novo; cada alvo da área, não", [chaveDoResultado(c({ id: "m" })), chaveDoResultado(c({ id: "m", desfeita: true })), chaveDoResultado(c({ id: "a", grupo: "m", desfeita: true }))], ["m", "m:desfeita", "a"]);
igual("a área é uma faixa só", [chaveDaFaixa(c({ id: "a", grupo: "m" })), chaveDaFaixa(c({ id: "b", grupo: "m" })), chaveDaFaixa(c({ id: "m" }))], ["m", "m", "m"]);
igual("o que falta, na aba", [oQueFalta([c({ teste: "Resistir", testada: null })]), oQueFalta([c({ testada: "Vigor" })]), oQueFalta([c({ teste: "Resistir", testada: null }), c({ teste: "Resistir", testada: null })])], ["Vigia resiste", "Vigia testa Vigor", "2 alvos resistem"]);

console.log(`\n${total - falhas} de ${total} ok.`);
process.exit(falhas ? 1 : 0);
