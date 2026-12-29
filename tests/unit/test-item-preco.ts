import assert from "node:assert/strict";
import { juntarPilhasNaMochila, precoDaInstancia, setItemPreco, splitInventoryInstance, type InventoryItemInstance } from "../../src/lib/character/inventory";
import type { Character } from "../../src/lib/character/types";

const item = (id: string, extra: Partial<InventoryItemInstance> = {}): InventoryItemInstance =>
  ({ id, itemSlug: "medkit", itemNome: "Medkit", categoria: "farmacia", quantidade: 2, estado: "mochila", adquiridoEm: "2026-12-29", ...extra });
const ficha = (...inventario: InventoryItemInstance[]) => ({ inventario }) as unknown as Character;
const modelo = { preco: 200 };

const editada = setItemPreco(ficha(item("a"), item("b")), "a", 350);
const [a, b] = editada.inventario as InventoryItemInstance[];
assert.equal(precoDaInstancia(a, modelo), 350);
assert.equal(precoDaInstancia(b, modelo), 200, "só o item editado muda");
assert.equal(precoDaInstancia(setItemPreco(editada, "a", 0).inventario![0], modelo), 0, "zero é um preço");
const desfeita = setItemPreco(editada, "a", null).inventario![0];
assert.equal(precoDaInstancia(desfeita, modelo), 200);
assert.ok(!("precoProprio" in desfeita));
assert.equal(precoDaInstancia(item("objeto"), undefined), null);

assert.equal(splitInventoryInstance(a, 1, "2026-12-29").movedInstance?.precoProprio, 350, "a fração leva o preço");
const antes = ficha(item("a", { precoProprio: 350, estado: "acesso_rapido" }), item("b"));
assert.equal(juntarPilhasNaMochila(ficha(item("a", { precoProprio: 350 }), item("b")), antes).inventario!.length, 2, "preços diferentes não se juntam");
console.log("ok: preço editado do item");
