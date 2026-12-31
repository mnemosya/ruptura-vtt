/** O kit de arremesso ocupa a mão primária e a secundária com o mesmo item. */
import assert from "node:assert/strict";
import { occupiedEquipmentPositions } from "../../src/lib/character/equipmentPositions";
import { setItemEmEncaixe, setItemLoadoutState, tirarDoEncaixe, type InventoryItemInstance, type ItemContent } from "../../src/lib/character/inventory";
import type { Character } from "../../src/lib/character/types";
import { itensCompativeisComSlot, projectBodySlots } from "../../src/features/ficha/console/slots";

const arma = (slug: string, maos = 1) => ({ slug, nome: slug, categoria: "arma", maos, regioes: [] }) as unknown as ItemContent;
const cat = new Map([arma("armas_facas_de_arremesso"), arma("armas_adaga"), arma("armas_fuzil", 2)].map((m) => [m.slug, m]));
const inst = (id: string, itemSlug: string, quantidade = 1) => ({ id, itemSlug, itemNome: itemSlug, categoria: "arma", quantidade, estado: "mochila", adquiridoEm: id }) as InventoryItemInstance;
const ficha = (...inventario: InventoryItemInstance[]) => ({ inventario }) as unknown as Character;
const maos = (c: Character) => { const s = projectBodySlots(c.inventario as InventoryItemInstance[], cat).slots; return ["arma_primaria", "arma_secundaria"].map((id) => s.find((x) => x.id === id)!.instance?.id ?? null); };
const paraSecundaria = (c: Character) => itensCompativeisComSlot(c.inventario as InventoryItemInstance[], cat, "arma_secundaria").map((i) => i.id);

const uma = setItemEmEncaixe(ficha(inst("f", "armas_facas_de_arremesso"), inst("a", "armas_adaga"), inst("z", "armas_fuzil")), "f", "arma_primaria", cat);
assert.deepEqual(maos(uma), ["f", null]);
assert.ok(paraSecundaria(uma).includes("f"), "o kit equipado aparece para a outra mão");
const duas = setItemEmEncaixe(uma, "f", "arma_secundaria", cat);
assert.deepEqual(maos(duas), ["f", "f"]);
assert.equal(duas.inventario!.length, 3, "continua um item só");
assert.deepEqual(occupiedEquipmentPositions(duas.inventario![0] as InventoryItemInstance, cat.get("armas_facas_de_arremesso")), ["arma_primaria", "arma_secundaria"]);
assert.ok(!paraSecundaria(duas).includes("f"));

assert.deepEqual(maos(tirarDoEncaixe(duas, "f", "arma_secundaria", cat)), ["f", null]);
assert.deepEqual(maos(tirarDoEncaixe(duas, "f", "arma_primaria", cat)), [null, "f"]);
assert.deepEqual(maos(tirarDoEncaixe(uma, "f", "arma_primaria", cat)), [null, null]);
assert.deepEqual(maos(setItemEmEncaixe(duas, "a", "arma_secundaria", cat)), ["f", "a"], "a adaga toma uma mão, o kit fica na outra");
assert.deepEqual(maos(setItemEmEncaixe(duas, "a", "arma_primaria", cat)), ["a", "f"]);
assert.deepEqual(maos(setItemEmEncaixe(duas, "z", "arma_primaria", cat)), ["z", "z"]);

const guardada = setItemLoadoutState(duas, "f", "mochila", cat);
assert.deepEqual(maos(setItemLoadoutState(guardada, "f", "empunhado", cat)), ["f", null], "voltar para a mão não ocupa as duas");

const adaga = setItemEmEncaixe(ficha(inst("a", "armas_adaga")), "a", "arma_primaria", cat);
assert.deepEqual(paraSecundaria(adaga), [], "uma adaga só não vira duas");
assert.deepEqual(maos(setItemEmEncaixe(adaga, "a", "arma_secundaria", cat)), [null, "a"]);
const par = setItemEmEncaixe(ficha(inst("p", "armas_adaga", 2)), "p", "arma_primaria", cat);
assert.deepEqual(maos(setItemEmEncaixe(par, "p", "arma_secundaria", cat)), ["p", "p"], "duas adagas empilhadas também");
console.log("kit nas duas mãos: OK");
