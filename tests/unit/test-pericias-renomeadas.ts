/** Balística e Precisão → Pontaria e Finesse: ficha, rascunho e conteúdo. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeCharacter } from "../../src/lib/character/normalizeCharacter";
import { periciaAtual } from "../../src/lib/character/periciasRenomeadas";
import { parseDraftV12 } from "../../src/lib/rulesetV12/draft";
import { trocarPericiasNoConteudo } from "../../scripts/content/pontariaFinesse";

const pericias = (p: Record<string, number>, resto: object = {}) => normalizeCharacter({ nome: "X", pericias: p, ...resto }).pericias;

// Pontaria fica com o maior valor, Finesse com o menor, nas duas ordens.
assert.deepEqual(pericias({ balistica: 4, luta: 1, precisao: 2 }), { pontaria: 4, luta: 1, finesse: 2 });
assert.deepEqual(pericias({ balistica: 1, precisao: 4 }), { finesse: 1, pontaria: 4 });
assert.deepEqual(pericias({ balistica: 3 }), { pontaria: 3 });
assert.deepEqual(pericias({ precisao: 3 }), { pontaria: 3 });
assert.deepEqual(pericias({ balistica: 0, precisao: 0 }), { pontaria: 0, finesse: 0 });
// Ficha nova passa igual, e converter duas vezes não muda nada.
assert.deepEqual(pericias({ pontaria: 2, finesse: 3 }), { pontaria: 2, finesse: 3 });
assert.deepEqual(pericias({ pontaria: 2, finesse: 3, balistica: 0, precisao: 0 }), { pontaria: 2, finesse: 3 });
const uma = normalizeCharacter({ nome: "X", pericias: { balistica: 1, precisao: 4 } });
assert.deepEqual(normalizeCharacter(uma).pericias, uma.pericias);

// O que cada Ranking somou vai para a mesma Perícia que recebeu o total.
const comRanking = normalizeCharacter({ nome: "X", pericias: { balistica: 1, precisao: 4 }, progressao: { classe_id: "cacador", escolhas_por_ranking: { E: { pericias: { precisao: 1, luta: 1 } }, C: { pericias: { balistica: 1 } } } } });
assert.deepEqual((comRanking as unknown as { progressao: { escolhas_por_ranking: unknown } }).progressao.escolhas_por_ranking, { E: { pericias: { pontaria: 1, luta: 1 } }, C: { pericias: { finesse: 1 } } });

// Briefing da Âncora e bônus de Perícia concedido.
const comBriefing = normalizeCharacter({ nome: "X", briefing_campo_ativo: { periciaId: "precisao", origem: "Y", bonus: 1, concedidoEm: "" }, metadados: { classe_v12: { ancora: { selections: { "briefing-1": "balistica", outra: "precisao" } } } } });
assert.equal(comBriefing.briefing_campo_ativo?.periciaId, "pontaria");
assert.deepEqual((comBriefing.metadados as unknown as { classe_v12: { ancora: { selections: unknown } } }).classe_v12.ancora.selections, { "briefing-1": "pontaria", outra: "precisao" });
assert.equal(periciaAtual("balistica"), "pontaria"); assert.equal(periciaAtual("luta"), "luta"); assert.equal(periciaAtual(null), null);

// Rascunho da Forja: decide pelo total com os avanços.
const base = {
  schema_version: 2, ruleset_version: "1.2", step: 1, nome: "", codinome: "", regiaoId: "", localOrigem: "", idiomaCampanha: "", antecedenteId: "", classeSlug: "", perfilAtributos: "", perfilPericias: "", vertente: "",
  antecedente: { meio: "", papel: "", relacao_atual: "" }, refratario: { estopim: "", primeiros_passos: "", consequencia: "" }, rpi: { nome_registrado: "", ocupacao_declarada: "", origem: "" },
  qualidades: [], complicacoes: [], atributos: { corpo: null, mente: null, animo: null }, compras: {},
};
const rascunho = parseDraftV12({ ...base, pericias: { balistica: 2, precisao: 1 }, avancos: { E: { pericias: { precisao: 2 } } } });
assert.deepEqual(rascunho?.pericias, { finesse: 2, pontaria: 1 });
assert.deepEqual(rascunho?.avancos?.E?.pericias, { pontaria: 2 });
assert.deepEqual(parseDraftV12(JSON.parse(JSON.stringify(rascunho))), rascunho);

// Conteúdo: a troca não encosta na propriedade, no fuzil nem na munição.
const arma = { slug: "armas_x", nome: "Fuzil de Precisão", descricao_longa: "**Propriedades:** Perfuração, Precisão. Faça um teste de **`Precisão`**.", estatisticas: { propriedades: ["perfuracao", "precisao"], pericia_teste: "balistica", municao_compativel: "mun_precisao" } };
assert.deepEqual(trocarPericiasNoConteudo(arma), { ...arma, descricao_longa: "**Propriedades:** Perfuração, Precisão. Faça um teste de **`Pontaria`**.", estatisticas: { ...arma.estatisticas, pericia_teste: "pontaria" } });
// E os arquivos já estão trocados: 22 Perícias, e nada mais a mudar.
const ler = (f: string) => JSON.parse(readFileSync(`content/${f}.json`, "utf8"));
const regras = ler("db_regras_personagem_normalizado_v1_4") as { pericias: { id: string }[]; enums: { pericias: string[] } };
assert.equal(regras.pericias.length, 22);
assert.deepEqual(regras.pericias.map((p) => p.id).filter((id) => ["balistica", "precisao", "pontaria", "finesse"].includes(id)), ["finesse", "pontaria"]);
assert.deepEqual(regras.pericias.map((p) => p.id), regras.enums.pericias);
for (const f of ["db_regras_personagem_normalizado_v1_4", "v12/db_acoes_v1_2", "v12/db_magias_vertentes_v1_2", "v12/db_mercado_itens_v1_2", "v15/db_arsenal_v1_5", "v15/db_propriedades_arma_v1_5"]) assert.deepEqual(trocarPericiasNoConteudo(ler(f)), ler(f), f);
console.log("Pontaria e Finesse: tudo certo.");
