/** Hesitação, Pacote, Ruído, Isolar e Último Ciclo: o que mudam na conta. Uso: npx tsx tests/unit/test-vtt-combate-sinaptica-cognitiva.ts */
import type { TableLogEntry } from "../../src/lib/table";
import { type Conjuracao, faseDe, fraseDe, funcionou, lerConjuracoes, podeDesequilibrar } from "../../src/features/vtt/combate/conjuracao";
import { type Efeito, efeitoNovo, prazoDe, vencer } from "../../src/features/vtt/combate/efeitos";
import { ENLACE, HESITACAO, ISOLAR, PACOTE, RUIDO, ULTIMO_CICLO, magiaDoCombate } from "../../src/features/vtt/combate/magias";
import { acaoSemCusto, aplicarComando, cicloUsado, comecarCombate, paDaProximaAcao, saldoDePa, type ComandoCombate, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";
import { chavesDaResposta, chavesDoTeste, parcelasDasChaves } from "../../src/features/vtt/combate/noAtaque";
import { NA_CENA, conseguiu, faseDaProva, margemDe, textoDaProva, type Prova } from "../../src/features/vtt/combate/prova";
import { temCena } from "../../src/features/vtt/combate/animacao/roteiro";
import { SEM_PA_DO_PACOTE, chaveDaDefesa, lerTrocas, reacoesDeJson, usaSistema, vezDaDefesa } from "../../src/features/vtt/combate/troca";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const quem = (tokenId: string, pn = false) => ({ tokenId, characterId: null, nome: tokenId, pn });
const ef = (magia: string, x: Partial<Efeito> = {}): Efeito => efeitoNovo({ id: `${magia}:${x.em ?? ""}`, magia, de: "vera", ...x });
const chaves = (efeitos: Efeito[], pericia: string | null, id = "a") => chavesDoTeste(efeitos, id, { pericia, rodada: 1, nomeDe: (x) => x }).map((c) => c.id);

// ── Ruído
const ruido = ef(RUIDO, { lugar: { forma: "circulo", c: { q: 0, r: 0 }, tam: 5 } });
igual("Ruído aparece em Percepção e em Lógica, e em mais nada", ["percepcao", "logica", "furtividade", "precisao", null].map((p) => chaves([ruido], p)), [["ruido"], ["ruido"], [], [], []]);
igual("sem Ruído na cena, nada aparece", chaves([], "percepcao"), []);
const doRuido = chavesDoTeste([ruido], "a", { pericia: "percepcao", rodada: 1, nomeDe: (x) => x });
igual("ligada tira 2; desligada não muda nada", [parcelasDasChaves(doRuido, ["ruido"]), parcelasDasChaves(doRuido, [])], [[{ nome: "Ruído", valor: -2 }], []]);
igual("quem responde também tem a chave, e só ela", [chavesDaResposta([ruido, ef("sinaptica_assistente", { em: "b" })], "b", "percepcao").map((c) => c.id), chavesDaResposta([ruido], "b", "reflexos").length], [["ruido"], 0]);

// ── Isolar
const fio = [ef(ENLACE, { id: "e:a", em: "a" }), ef(ENLACE, { id: "e:b", em: "b", feito: true })];
igual("Enlace e Assistente chegam a quem não está isolado", chaves([...fio, ef("sinaptica_assistente", { em: "a" })], null), ["assistente", "enlace:b"]);
igual("isolado, nenhum sinal chega", chaves([...fio, ef("sinaptica_assistente", { em: "a" }), ef(ISOLAR, { em: "a" })], null), []);
igual("o marcador de quem está isolado não sai dele", chaves([...fio, ef(ISOLAR, { em: "b" })], null), []);

// ── Último Ciclo
const base = comecarCombate([{ id: "a", nome: "Torreta", lado: "pj" }, { id: "b", nome: "B", lado: "pn" }], null);
const de = (e: EstadoTrilha, id = "a") => e.participantes.find((p) => p.id === id)!;
const faz = (e: EstadoTrilha, ...l: ComandoCombate[]) => l.reduce(aplicarComando, e);
const semPa = faz(base, { t: "pa", id: "a", gasto: de(base).paTotal }), ciclo = ef(ULTIMO_CICLO, { em: "a" }), com = faz(semPa, { t: "porEfeito", efeito: ciclo });
igual("sem PA, ainda dá para agir com 2", [saldoDePa(semPa, de(semPa)), paDaProximaAcao(semPa, de(semPa)), paDaProximaAcao(com, de(com))], [0, 0, 2]);
const agiu = faz(com, { t: "acao", id: "a", pa: 2 });
igual("a ação sai sem gastar PA e acaba com o efeito", [de(agiu).paGasto - de(com).paGasto, !!acaoSemCusto(agiu, "a"), paDaProximaAcao(agiu, de(agiu))], [0, false, 0]);
igual("guarda o que voltar se a ação for cancelada", [cicloUsado(com, agiu, "a")?.id, !!acaoSemCusto(faz(agiu, { t: "porEfeito", efeito: cicloUsado(com, agiu, "a")! }), "a")], [ciclo.id, true]);
igual("acima de 2 PA ele não paga", !!acaoSemCusto(faz(com, { t: "acao", id: "a", pa: 3 }), "a"), true);
igual("é só de quem recebeu", cicloUsado(com, faz(com, { t: "acao", id: "b", pa: 1 }), "b"), null);
igual("se ninguém usar, acaba com a janela", vencer([{ ...ciclo, ...prazoDe(ULTIMO_CICLO, { rodada: 1, janela: base.janela }) }], 1, base.janela).length, 0);
igual("Ruído e Isolar duram três rodadas", [RUIDO, ISOLAR].map((m) => prazoDe(m, { rodada: 1, janela: base.janela }).ate?.rodada), [4, 4]);

// ── Hesitação e Pacote na ação com teste
const prova = (x: Partial<Prova>): Prova => ({
  id: "p", passo: 0, sceneId: "s", rodada: 1, acao: "pericia", de: quem("a"), para: null, nome: "Tecnologia", dado: 7, parcelas: [{ nome: "Mente", valor: 3 }], total: 10, cd: 10, rivais: [], item: null, caminho: null, muda: NA_CENA,
  custo: { pa: 2, abriu: false, mov: null }, liberada: false, dados: [], fim: null, cancelada: false, desfeita: false, ...x,
});
const hesitou = prova({ parcelas: [{ nome: "Mente", valor: 3 }, { nome: "Hesitação", valor: -2 }], total: 8 });
igual("com –2, o que passava agora falha", [conseguiu(prova({})), conseguiu(hesitou), margemDe(hesitou)], [true, false, -2]);
const parou = prova({ engasgou: true, liberada: true, fim: { metros: 0, dano: null, rodadas: 0, oculto: [], bonus: 0 } });
igual("sem o PA a mais, a ação falha e acaba", [faseDaProva(parou), conseguiu(parou), textoDaProva(parou).texto], ["fim", false, "a não tem o PA a mais, e a ação falha"]);

// ── E no ataque
const p0 = { source: "vtt_combate", troca: true, grupoIndice: 0, grupoTamanho: 1, grupoId: "g", workflowId: "w", sceneId: "s", rodada: 1, actorTokenId: "a", atacante: quem("a"), alvoOriginal: quem("b", true), defensor: quem("b", true), alvoTokenId: "b", armaNome: "Pistola", totalAtaque: 12, dadosAtaque: [9] };
igual("o ataque guarda quem reagiu e ignora lixo", [reacoesDeJson([{ id: "x", magia: PACOTE, por: quem("v"), pegou: true, pa: 1 }, { id: 3 }, null]).map((r) => [r.id, r.pa]), reacoesDeJson("nada")], [[["x", 1]], []]);
igual("Pacote alcança arma de fogo e de energia; lâmina e arco, não", ["ARMAS DE FOGO", "ARMAS DE ENERGIA", "ARMAS BRANCAS", "ARMAS DE DISPARO"].map((subtipo) => usaSistema({ subtipo })), [true, true, false, false]);
igual("reaberto pela segunda vez, a defesa é outra", [vezDaDefesa({}), vezDaDefesa({ reabriu: true }), vezDaDefesa({ reabriu: true, vez: 3 }), chaveDaDefesa({ workflowId: "w" }), chaveDaDefesa({ workflowId: "w", vez: 3 })], [1, 2, 3, "w", "w:3"]);
const log = (type: string, payload: object, n: number) => ({ id: `l${n}`, type, visibility: "public", created_at: new Date(1e12 + n * 1000).toISOString(), payload }) as unknown as TableLogEntry;
const [t] = lerTrocas([log("attack_defended", { ...p0, defesaNome: SEM_PA_DO_PACOTE, defesaTipo: null, acertou: false, bloqueou: false, margem: -1, reacoes: [{ id: "x", magia: PACOTE, por: quem("v"), pegou: true, faltou: true }] }, 2), log("attack_declared", p0, 1)], "s");
igual("sem o PA a mais, o ataque acaba e nada sai da arma", t && [t.fase, t.engasgou, t.alvos[0].acertou, temCena(t), t.reacoes.length], ["fim", true, false, false, 1]);

// ── O registro da Reação
const c = (x: Partial<Conjuracao>): Conjuracao => ({
  id: "c", passo: 0, sceneId: "s", rodada: 1, tipo: "conjurar", de: quem("vera"), para: quem("b", true), magia: HESITACAO, escolha: 0, nivel: 1, vertente: 1, cd: 8, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null,
  protegido: false, metros: null, destino: null, origem: null, teste: "Vontade", testada: "Vontade", resposta: { dado: 2, parcelas: [], total: 2, passou: false, reacao: false }, freio: 0, liberada: true, dados: [],
  custo: { pa: 0, abriu: false, mana: 3, temporaria: 0, reacao: true }, dispositivos: [], fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, naAcao: { tipo: "troca", id: "g" }, ...x,
} as Conjuracao);
igual("a Hesitação nasce resolvida, e o Desequilíbrio não mexe nela", [faseDe(c({})), funcionou(c({})), podeDesequilibrar(c({ resposta: { dado: 9, parcelas: [], total: 9, passou: true, reacao: false } }))], ["fim", true, false]);
igual("quem ficou sem o PA aparece na frase", fraseDe(c({ magia: PACOTE, teste: "Tecnomagia", testada: "Tecnomagia", resposta: { dado: 9, parcelas: [], total: 9, passou: true, reacao: false }, naAcao: { tipo: "troca", id: "g", faltou: true } })), "b não tem o PA a mais, e a ação falha");
igual("vai e volta do registro com a ação a que pertence", lerConjuracoes([log("spell_cast", { workflowId: "c", conjuracao: c({}) }, 1)], "s")[0]?.naAcao, { tipo: "troca", id: "g" });
igual("alcances e custos do livro", [HESITACAO, PACOTE, RUIDO, ISOLAR, ULTIMO_CICLO].map((s) => { const m = magiaDoCombate(s)!; return [m.pa, m.mana, m.alcance]; }), [[0, 3, 12], [0, 3, 20], [1, 2, 10], [2, 4, 15], [0, 3, 10]]);

console.log(`\n${total - falhas} de ${total} ok.`);
process.exit(falhas ? 1 : 0);
