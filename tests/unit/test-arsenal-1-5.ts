/** O Arsenal 1.5 como o VTT o lê. Uso: npx tsx tests/unit/test-arsenal-1-5.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveAttackDetails } from "../../src/lib/character/attackWeapon";
import { normalizeItemContent, purchaseItem } from "../../src/lib/character/inventory";
import { itemDisplayName, semArmaBase } from "../../src/lib/character/itemDisplayName";
import { efeitoDaRajada, municaoPorDisparo, perfilDaRajada, reparteDaRajada } from "../../src/lib/character/rajada";
import { weaponRangeAt } from "../../src/lib/character/weaponRange";
import { type Catalogos, montarArsenal, noModo, opcoesContra } from "../../src/features/vtt/combate/arsenal";
import { comDispersao, dispersaoEm } from "../../src/lib/character/weaponRange";
import { normalizeCharacter } from "../../src/lib/character";
import { classeDaArma, habilidadesDe } from "../../src/features/vtt/combate/descricao";

const itens = (JSON.parse(readFileSync("content/v15/db_arsenal_v1_5.json", "utf8")) as { itens: Record<string, unknown>[] }).itens.map((i) => normalizeItemContent(i as never));
const de = (slug: string) => { const m = itens.find((i) => i.slug === `armas_${slug}`); assert(m, slug); return m; };
const acao = {} as Parameters<typeof resolveAttackDetails>[1], quem = { atributos: { corpo: 3, mente: 1, animo: 1 } } as Parameters<typeof resolveAttackDetails>[0];
const dano = (slug: string, modo?: string) => resolveAttackDetails(quem, acao, de(slug), modo).danoBase;

const armas = itens.filter((i) => i.categoria === "arma");
assert.equal(armas.length, 78);
for (const a of armas) assert(a.danoBase && a.maos && a.classePorte && a.alcance && a.propertySlugs.length, a.nome);
assert.equal(new Set(itens.map((i) => i.nome)).size, itens.length);

// Corpo entra no corpo a corpo, nos arcos e no arremesso; bestas, fogo e energia, não.
assert.deepEqual([dano("adaga"), dano("arco_curto"), dano("facas_de_arremesso", "arremesso"), dano("facas_de_arremesso", "corpo_a_corpo")], ["1d6+3", "1d6+3", "1d6+3", "1d4+3"]);
assert.deepEqual([dano("besta_pesada"), dano("sombra_besta_composta"), dano("revolver"), dano("pistola_voltaica")], ["2d8", "2d8", "1d8", "1d8"]);

// Na mão e arremessada, cada uma com a sua distância.
assert.deepEqual([1, 2, 3].map((m) => weaponRangeAt(de("fulminante_lanca"), m, "corpo_a_corpo").allowed), [true, true, false]);
assert.deepEqual([10, 11, 21].map((m) => { const r = weaponRangeAt(de("fulminante_lanca"), m, "arremesso"); return [r.allowed, r.penalty]; }), [[true, 0], [true, -2], [false, -2]]);
assert.equal(weaponRangeAt(de("ko_7_overreach_manoplas"), 4).allowed, true);
assert.equal(weaponRangeAt(de("alabarda"), 3).allowed, false);

// Contra um alvo, cada arma é uma linha só, do jeito que alcança; quando os dois alcançam, começa no corpo a corpo e o arremesso fica para escolher.
const armado = normalizeCharacter({ nome: "T", atributos: { corpo: 3, mente: 1, animo: 1 }, inventario: ["fulminante_lanca", "facas_de_arremesso"].map((s) => ({ id: s, itemSlug: `armas_${s}`, itemNome: de(s).nome, categoria: "arma", quantidade: 1, estado: "empunhado" })) } as never);
const arsenal = montarArsenal(armado, { items: itens, spells: [], combatActions: [{ slug: "atacar" }], regras: { pericias: [], atributos: [] } } as unknown as Catalogos);
const jeitos = (m: number) => opcoesContra(arsenal, m).filter((o) => !o.fora && o.opcao.golpe?.modo).map((o) => `${o.opcao.golpe!.armaInstanceId!.slice(0, 5)} ${o.opcao.golpe!.modo}`);
assert.deepEqual(jeitos(2), ["fulmi corpo_a_corpo", "facas arremesso"]);
assert.deepEqual(jeitos(15), ["fulmi arremesso", "facas arremesso"]);
assert.deepEqual(jeitos(1), ["fulmi corpo_a_corpo", "facas corpo_a_corpo"]);
const facas = (m: number) => opcoesContra(arsenal, m).find((o) => o.opcao.golpe?.armaInstanceId === "facas_de_arremesso")!.opcao;
assert.deepEqual([1, 2].map((m) => facas(m).outro?.golpe?.modo), ["arremesso", undefined]);
assert.deepEqual([null, "corpo_a_corpo", "arremesso"].map((m) => { const o = noModo(facas(1), m); return [o.nome, o.golpe!.modo, o.outro!.golpe!.modo, o.dano, o.chave]; }), [
  [de("facas_de_arremesso").nome, "corpo_a_corpo", "arremesso", "1d4+3", "arma:facas_de_arremesso"], [de("facas_de_arremesso").nome, "corpo_a_corpo", "arremesso", "1d4+3", "arma:facas_de_arremesso"],
  [de("facas_de_arremesso").nome, "arremesso", "corpo_a_corpo", "1d6+3", "arma:facas_de_arremesso"]]);

// Munição por disparo, Controle Deadlock e a Rajada repartida saem do texto.
assert.deepEqual(["metralhadora", "submetralhadora", "carabina"].map((s) => [de(s).municaoMax, municaoPorDisparo(de(s)), de(s).municaoCompativelSlug]), [[100, 5, "mun_automatica"], [30, 2, "mun_automatica"], [20, 1, "mun_fuzil"]]);
const dl8 = perfilDaRajada(de("dl_8_cry_havoc_pistola_automatica"));
assert.deepEqual(dl8, { max: 2, controle: { nome: "Controle Deadlock", ateM: 10, danoPorDisparo: 1 } });
assert.deepEqual([10, 11].map((m) => { const e = efeitoDaRajada(dl8, 2, m); return [e.penalidade, e.bonusPorDisparo]; }), [[0, 1], [-1, 0]]);
assert.equal(reparteDaRajada(de("metralhadora_de_arco"))?.nome, "Varredura Voltaica");
assert.equal(reparteDaRajada(de("metralhadora")), null);

// Dispersão: no alcance eficaz ignora a cobertura parcial colada no alvo; além dele, metade do dano.
const espalham = armas.filter((a) => a.propertySlugs.includes("dispersao"));
assert.equal(espalham.length, 7);
for (const a of espalham) assert.deepEqual([a.alcance!.eficazM!, a.alcance!.eficazM! + 1].map((m) => dispersaoEm(a, m)), ["perto", "longe"], a.nome);
assert.deepEqual([dispersaoEm(espalham[0], null), dispersaoEm(de("metralhadora"), 5), comDispersao(9, "longe"), comDispersao(9, "perto"), comDispersao(9, undefined)], [null, null, 4, 9, 9]);

// Cada munição serve às armas que a usam.
for (const a of armas) if (a.municaoCompativelSlug) assert(itens.concat().some((m) => m.categoria === "municao" && m.ammoArmasCompativeis?.includes(a.slug)) || a.municaoCompativelSlug.startsWith("celula_energia"), a.nome);

// Cristalídeo aparece como tal, mas se comporta como o tipo de que é.
assert.deepEqual([classeDaArma(de("vibora_faca_de_combate")), de("vibora_faca_de_combate").subtipo], ["Arma de cristalídeo leve", "ARMAS BRANCAS"]);
assert.deepEqual(habilidadesDe(de("espectro_pistola")).map((h) => "b" in h && h.b), ["Munição Fantasma"]);

// O par vira duas armas; o kit, uma pilha.
const comprar = (slug: string) => { const r = purchaseItem({ character: { atributos: {}, carteira: { aretz_informal: 9999, cdi: 0, cdi_craqueada: 0 }, inventario: [] } as never, item: de(slug), quantidade: 1, walletId: "aretz_informal", nowIso: "2026-12-28" }); assert(r.ok); return r.character.inventario!.map((i) => i.quantidade); };
assert.deepEqual([comprar("fl_1_scizzors_facas_de_combate"), comprar("frenesi_laminas_duplas"), comprar("rv_4_shiv_faca"), comprar("automatica")], [[1, 1], [1, 1], [2], [100]]);

// Toda arma que usa munição vem com ela: fogo e energia cheias; arco e besta com um pacote simples, mesmo quando se compram duas.
const compraDe = (item: (typeof itens)[number], quantidade: number, inventario: unknown[] = []) => { const r = purchaseItem({ character: { atributos: {}, carteira: { aretz_informal: 99999, cdi: 0, cdi_craqueada: 0 }, inventario } as never, item, quantidade, walletId: "aretz_informal", nowIso: "2026-12-28", catalog: itens }); assert(r.ok); return r.character.inventario!; };
for (const a of armas) if (a.municaoMax) for (const n of [1, 2]) {
  const inv = compraDe(a, n), minhas = inv.filter((i) => i.itemSlug === a.slug), pacotes = inv.filter((i) => i.categoria === "municao").map((i) => [i.itemNome, i.quantidade]);
  assert.deepEqual(minhas.map((i) => i.quantidade), Array(n).fill(1), a.nome);
  const disparo = a.municaoCompativelSlug === "flecha_simples" ? ["Flecha simples", 10 * n] : a.municaoCompativelSlug === "virotes" ? ["Virotes", 5 * n] : null;
  assert.deepEqual([minhas.every((i) => (i.municaoAtual ?? 0) === (disparo ? 0 : a.municaoMax)), pacotes], [true, disparo ? [disparo] : []], a.nome);
}
// O pacote soma à pilha que já está na mochila, e a arma que a pessoa já tinha fica como estava.
const arco = de("arco_curto"), pistola = de("pistola_pesada"), vazia = { ...compraDe(pistola, 1)[0], municaoAtual: 0 };
assert.deepEqual(compraDe(arco, 1, compraDe(arco, 1)).filter((i) => i.categoria === "municao").map((i) => i.quantidade), [20]);
assert.deepEqual(compraDe(pistola, 1, [vazia]).map((i) => i.municaoAtual), [0, pistola.municaoMax]);

// Quem já tinha a arma a vê com o nome novo; nome dado pelo jogador fica.
const nome = (slug: string, itemNome: string) => itemDisplayName({ itemSlug: `armas_${slug}`, itemNome }, de(slug));
assert.deepEqual([nome("arco_curto", "Arco curto"), nome("as_762_redshift_rifle_de_assalto", "AS-762 Redshift (Rifle de assalto)"), nome("arco_curto", "Vento Frio"), nome("escopeta_curta", "Escopeta curta"), nome("escopeta_curta", "Escopeta Curta (da Mara)")], ["Arco Recurvo", "AS-762 Redshift (Fuzil de Assalto)", "Vento Frio", "Escopeta Curta", "Escopeta Curta (da Mara)"]);
assert.deepEqual(["FL-5 Guillotine (Lâmina Pesada)", "Munição de SW-9 Ghostline (Pistola Pesada)", "Víbora (Faca de Combate)", "Munição de Espectro (Pistola)", "Escopeta Curta (da Mara)"].map(semArmaBase), ["FL-5 Guillotine", "Munição de SW-9 Ghostline", "Víbora", "Munição de Espectro", "Escopeta Curta (da Mara)"]);
console.log("✓ Arsenal 1.5: 78 armas, Corpo no dano, alcances, munição por disparo, Rajadas, cristalídeo, compra e nomes");
