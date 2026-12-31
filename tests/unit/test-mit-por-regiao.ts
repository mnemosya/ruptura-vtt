/**
 * Armadura que cobre mais de uma região tem uma MIT por região: dano no
 * tronco gasta só a MIT do tronco; ajuste manual numa região não mexe
 * nas outras. Peça de uma região só continua com a MIT única.
 */
import assert from "node:assert/strict";
import { resolveLayeredDefense } from "../../src/lib/character/arsDefense";
import { armaduraDaRegiao, getEquippedDefenseProfile, getItemMitBase, setItemMitAtual } from "../../src/lib/character/inventory";
import type { Character, ItemContent } from "../../src/lib/character";

const exotraje = { slug: "exotraje", nome: "Exotraje", categoria: "armadura", status: "published", mitMax: 10, pdMax: null, tipoProtecao: "hibrida", regioes: ["cabeca", "tronco", "bracos", "pernas"] } as unknown as ItemContent;
const capacete = { slug: "capacete", nome: "Capacete", categoria: "armadura", status: "published", mitMax: 4, pdMax: null, tipoProtecao: "fisica", regioes: ["cabeca"] } as unknown as ItemContent;
const itens = [exotraje, capacete];

const personagem = {
  inventario: [{ id: "ex", itemSlug: "exotraje", itemNome: "Exotraje", categoria: "armadura", quantidade: 1, estado: "equipado", equipadoDefensivo: true, equipamentoSlot: "armadura", mitAtual: 10 }],
} as unknown as Character;

// Dano no tronco: só a MIT do tronco cai.
const perfil = getEquippedDefenseProfile(personagem, itens);
const tronco = armaduraDaRegiao(perfil, "tronco");
assert.equal(tronco?.regiao, "tronco");
const golpe = resolveLayeredDefense({ character: personagem, damageAmount: 6, damageType: "fisico", wasBlocked: false, defense: perfil, region: "tronco" });
const inst = golpe.character.inventario![0];
assert.ok(golpe.externa.mitigatedByMit > 0);
assert.ok(getItemMitBase(inst, exotraje, "tronco") < 10, "o tronco perdeu MIT");
for (const r of ["cabeca", "bracos", "pernas"]) assert.equal(getItemMitBase(inst, exotraje, r), 10, `${r} manteve a MIT`);
assert.equal(inst.mitAtual, 10, "a MIT única da peça não muda");

// Golpe seguinte nas pernas lê a MIT das pernas, não a do tronco.
const perfil2 = getEquippedDefenseProfile(golpe.character, itens);
assert.equal(armaduraDaRegiao(perfil2, "pernas")?.mitAtual, 10);
assert.equal(armaduraDaRegiao(perfil2, "tronco")?.mitAtual, getItemMitBase(inst, exotraje, "tronco"));

// Ajuste manual por região.
const ajustado = setItemMitAtual(personagem, "ex", 3, 10, "bracos");
assert.equal(getItemMitBase(ajustado.inventario![0], exotraje, "bracos"), 3);
assert.equal(getItemMitBase(ajustado.inventario![0], exotraje, "cabeca"), 10);

// Peça de uma região só: MIT única, sem região na armadura vestida.
const soCapacete = { inventario: [{ id: "cap", itemSlug: "capacete", itemNome: "Capacete", categoria: "armadura", quantidade: 1, estado: "equipado", equipadoDefensivo: true, equipamentoSlot: "armadura", mitAtual: 4 }] } as unknown as Character;
const cab = armaduraDaRegiao(getEquippedDefenseProfile(soCapacete, itens), "cabeca");
assert.equal(cab?.regiao, undefined);
const golpeCab = resolveLayeredDefense({ character: soCapacete, damageAmount: 6, damageType: "fisico", wasBlocked: false, defense: getEquippedDefenseProfile(soCapacete, itens), region: "cabeca" });
assert.ok((golpeCab.character.inventario![0].mitAtual ?? 4) < 4);
assert.equal(golpeCab.character.inventario![0].mitPorRegiao, undefined);

console.log("MIT por região: ok");
