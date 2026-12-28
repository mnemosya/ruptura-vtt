/** Rajada (X): de 1 até X disparos, à escolha de quem ataca. Textos copiados do catálogo publicado. */
import assert from "node:assert/strict";
import {
  checkAttackAmmoBlock, consumeAttackAmmo, danoDosDisparos, disparosPossiveis, efeitoDaRajada,
  municaoPorDisparo, normalizeItemContent, perfilDaRajada, reparteDaRajada, resolveAttackDetails, type Character, type CombatActionContent,
} from "../../src/lib/character";

const arma = (nome: string, est: Record<string, unknown>, longa: string) =>
  normalizeItemContent({ slug: nome, nome, categoria: "arma", estatisticas: est, descricao_longa: longa });
const deadlock = (x: number) => `**Controle Deadlock:** ao utilizar Rajada (${x}) contra uma criatura a até 10 m, a arma não sofre a desvantagem imposta por Rajada. Outras fontes de desvantagem continuam funcionando normalmente. Se o ataque acertar, cada disparo causa +1 de dano, totalizando +${x} de dano na Rajada.`;

const metralhadora = arma("Metralhadora", { rajada_x: 4, dado_dano: "1d8", tipo_dano: "fisico", municao_max: 80, municao_compativel: "mun_fuzil", pericia_teste: "balistica" }, "**Munição:** 80 (10 balas por disparo)\n\n**Mãos:** 2");
const cryHavoc = arma("Cry Havoc", { rajada_x: 2, dado_dano: "1d6", tipo_dano: "fisico", municao_max: 18, municao_compativel: "mun_pistola", pericia_teste: "balistica" }, `${deadlock(2)}\n\n**Munição:** 18`);
const maelstrom = arma("Maelstrom", { campos_tabela: { Dano: "1d8 perfurante", "Munição": "80", Propriedades: "Sangramento, Rajada (4)" } },
  "- **Controle Deadlock:** ao utilizar Rajada (4) contra uma criatura a até **10 m**, a Maelstrom não sofre a desvantagem imposta por Rajada. Se o ataque acertar, cada disparo causa **+1 de dano**, totalizando **+4 de dano** na Rajada.\n\n**Munição:** 80. Cada disparo consome 10 balas. Rajada (4) consome 40 balas.");

/* Munição por disparo, em cada redação do catálogo. */
assert.equal(municaoPorDisparo(metralhadora), 10);
assert.equal(municaoPorDisparo(maelstrom), 10);
assert.equal(municaoPorDisparo({ descricao_longa: "**Munição:** 30 (5 balas por ação de atirar)" }), 5);
assert.equal(municaoPorDisparo({ descricao_longa: "**Munição:** 30, com 5 balas consumidas por disparo. Rajada (3) consome 15 balas." }), 5);
assert.equal(municaoPorDisparo({ descricao_longa: "**Munição:** 1 flecha por disparo." }), 1);
assert.equal(municaoPorDisparo(cryHavoc), 1);
assert.equal(municaoPorDisparo({ descricao_longa: "**Cargas:** 24" }), 1);
assert.equal(municaoPorDisparo(null), 1);

/* Quem tem Rajada. */
assert.deepEqual(perfilDaRajada(metralhadora), { max: 4, controle: null });
assert.deepEqual(perfilDaRajada(cryHavoc), { max: 2, controle: { nome: "Controle Deadlock", ateM: 10, danoPorDisparo: 1 } });
assert.deepEqual(perfilDaRajada(maelstrom), { max: 4, controle: { nome: "Controle Deadlock", ateM: 10, danoPorDisparo: 1 } });
assert.equal(perfilDaRajada(arma("Pistola", { dado_dano: "1d6" }, "")), null);
assert.equal(perfilDaRajada(metralhadora, "corpo_a_corpo"), null, "faca na mão não faz Rajada");
assert.equal(perfilDaRajada(null), null);

/* Quem reparte a Rajada entre alvos: a regra inteira, sem os asteriscos. */
assert.deepEqual(reparteDaRajada({ descricao_longa: "Texto.\n\n**Rede voltaica:** ao utilizar *Rajada (4)*, os disparos podem ser distribuídos entre alvos diferentes. Cada novo alvo deve estar a até 4 metros.\n\n**Cargas:** 24" }),
  { nome: "Rede voltaica", regra: "Ao utilizar Rajada (4), os disparos podem ser distribuídos entre alvos diferentes. Cada novo alvo deve estar a até 4 metros." });
assert.equal(reparteDaRajada(cryHavoc), null);
assert.equal(reparteDaRajada(null), null);

/* –1 por disparo além do primeiro, queima-roupa (6 m) e Controle Deadlock (10 m). */
const p = perfilDaRajada(metralhadora), d = perfilDaRajada(cryHavoc);
assert.deepEqual(efeitoDaRajada(p, 1, 20), { penalidade: 0, dispensa: null, regra: null, bonusPorDisparo: 0 }, "disparo simples não paga nada");
assert.deepEqual(efeitoDaRajada(p, 3, 7), { penalidade: -2, dispensa: null, regra: "Com o alvo a mais de 6 m, a Rajada sofre −1 no teste por disparo além do primeiro.", bonusPorDisparo: 0 });
assert.deepEqual(efeitoDaRajada(p, 3, 6), { penalidade: 0, dispensa: "À queima-roupa", regra: "Com o alvo a até 6 m, a Rajada não sofre desvantagem no teste.", bonusPorDisparo: 0 });
assert.deepEqual(efeitoDaRajada(p, 3, null), { penalidade: -2, dispensa: null, regra: "Com o alvo a mais de 6 m, a Rajada sofre −1 no teste por disparo além do primeiro.", bonusPorDisparo: 0 }, "sem distância não há dispensa");
assert.deepEqual(efeitoDaRajada(d, 2, 10), { penalidade: 0, dispensa: "Controle Deadlock", regra: "Com o alvo a até 10 m, a Rajada não sofre desvantagem no teste. Se acertar, cada disparo causa +1 de dano.", bonusPorDisparo: 1 });
assert.deepEqual(efeitoDaRajada(d, 2, 11), { penalidade: -1, dispensa: null, regra: "Com o alvo a mais de 10 m, a Rajada sofre −1 no teste por disparo além do primeiro.", bonusPorDisparo: 0 });
assert.deepEqual([2, 3, 4].map((n) => efeitoDaRajada(p, n, 20).penalidade), [-1, -2, -3], "cada disparo além do primeiro custa –1");
assert.equal(efeitoDaRajada(d, 1, 5).bonusPorDisparo, 0, "o +1 do Deadlock é da Rajada");

/* Dano somado; Corpo uma vez só. */
assert.equal(danoDosDisparos("1d8", 3), "3d8");
assert.equal(danoDosDisparos("2d6", 2, 1), "4d6+2");
assert.equal(danoDosDisparos("1d6+1", 2), "2d6+2");
assert.equal(danoDosDisparos("1d8", 1, 1), "1d8");
const acao = {} as CombatActionContent, quem = { atributos: { corpo: 3, mente: 0, animo: 0 } } as Pick<Character, "atributos">;
assert.equal(resolveAttackDetails(quem, acao, metralhadora, undefined, { disparos: 4, bonusPorDisparo: 0 }).danoBase, "4d8");
assert.equal(resolveAttackDetails(quem, acao, cryHavoc, undefined, { disparos: 2, bonusPorDisparo: 1 }).danoBase, "2d6+2");
const shiv = normalizeItemContent({ slug: "shiv", nome: "Shiv", categoria: "arma", subtipo: "ARMAS BRANCAS", estatisticas: { rajada_x: 2, dado_dano: "1d6", tipo_dano: "fisico" } });
assert.equal(resolveAttackDetails(quem, acao, shiv, undefined, { disparos: 2, bonusPorDisparo: 0 }).danoBase, "2d6+3");
assert.equal(resolveAttackDetails(quem, acao, shiv).danoBase, "1d6+3", "sem Rajada nada muda");

/* O que a munição paga. */
assert.equal(disparosPossiveis(4, 80, 10), 4);
assert.equal(disparosPossiveis(4, 29, 10), 2);
assert.equal(disparosPossiveis(4, 9, 10), 0);
assert.equal(disparosPossiveis(3, null, 1), 3, "arma de arremesso não conta munição");

/* Gasto: tudo ou nada, só da arma usada. */
const com = (municaoAtual: number) => ({ inventario: [
  { id: "m1", itemSlug: "Metralhadora", quantidade: 1, estado: "empunhado", municaoAtual },
  { id: "m2", itemSlug: "Metralhadora", quantidade: 1, estado: "empunhado", municaoAtual: 80 },
] }) as unknown as Character;
const gasto = consumeAttackAmmo(com(80), [metralhadora], { weaponInstanceId: "m1", quantidade: 30 });
assert.deepEqual(gasto.character.inventario!.map((i) => i.municaoAtual), [50, 80]);
assert.equal(checkAttackAmmoBlock(com(29), [metralhadora], { weaponInstanceId: "m1", quantidade: 30 }), "sem_municao");
const curto = consumeAttackAmmo(com(29), [metralhadora], { weaponInstanceId: "m1", quantidade: 30 });
assert.equal(curto.motivoFalha, "sem_municao");
assert.equal(curto.character.inventario![0].municaoAtual, 29, "faltando bala, não gasta nada");

/* Arco de Rajada (2): duas flechas prontas; na aljava autoalimentadora, saem as duas do mesmo tipo. */
const vulture = arma("Vulture", { rajada_x: 2, dado_dano: "1d8", municao_max: 1, municao_compativel: "flecha_simples" }, "**Munição:** 1 flecha por disparo.");
assert.equal(vulture.municaoMax, 2);
assert.equal(arma("Arco curto", { dado_dano: "1d6", municao_max: 1, municao_compativel: "flecha_simples" }, "").municaoMax, 1);
const arqueiro = (quantidade: number) => ({ inventario: [
  { id: "a", itemSlug: "Vulture", quantidade: 1, estado: "empunhado" },
  { id: "al", itemSlug: "aljava", quantidade: 1, estado: "equipado", aljava: { autoalimentadora: true, capacidade: 20, stacks: [{ contentSlug: "flecha_simples", nome: "Flecha simples", quantidade }] } },
] }) as unknown as Character;
assert.equal(consumeAttackAmmo(arqueiro(5), [vulture], { weaponInstanceId: "a", quantidade: 2 }).character.inventario![1].aljava!.stacks[0].quantidade, 3);
assert.equal(checkAttackAmmoBlock(arqueiro(1), [vulture], { weaponInstanceId: "a", quantidade: 2 }), "sem_municao");
assert.equal(consumeAttackAmmo(arqueiro(1), [vulture], { weaponInstanceId: "a", quantidade: 2 }).consumedFromInstanceId, null);

console.log("test-rajada: ok");
