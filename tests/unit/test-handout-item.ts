/**
 * Teste puro (sem Supabase) do handout de item: guardar na mochila e
 * desfazer, com item do Mercado e com objeto da história.
 *
 * Uso: npx tsx tests/unit/test-handout-item.ts
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createInitialCharacter, normalizeItemContent, type ItemContent } from "../../src/lib/character";
import { espacosDaInstancia, resumoDeCarga } from "../../src/lib/character/carga";
import { guardarNaMochila, instanciaDoHandout, podeSerHandout, slugDoObjeto, tirarDaMochila } from "../../src/lib/campaign/handoutItem";

let ok = 0;
const t = (nome: string, f: () => void) => { f(); ok++; console.log("ok -", nome); };

const db = JSON.parse(readFileSync("content/db_equipamentos_normalizado_v1_2.json", "utf8")) as { itens: Record<string, unknown>[] };
const itens: ItemContent[] = db.itens.map(normalizeItemContent);
const catalogo = new Map(itens.map((i) => [i.slug, i]));
const faca = catalogo.get("faca")!;
const base = { ...createInitialCharacter(null, "Teste"), carteira: { aretz_informal: 100, cdi: 0, cdi_craqueada: 0 } };
const agora = "2026-12-12T12:00:00.000Z";

t("item do Mercado entra com o nome do handout, de graça", () => {
  const r = guardarNaMochila({ character: base, entryId: "e1", titulo: "Faca do Velho Ozu", itemSlug: "faca", catalogo, nowIso: agora });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.instancia.itemSlug, "faca");
  assert.equal(r.instancia.itemNome, "Faca do Velho Ozu");
  assert.equal(r.instancia.origemHandout, "e1");
  assert.equal(r.instancia.precoPago, 0);
  assert.equal(r.instancia.estado, "mochila");
  assert.deepEqual(r.character.carteira, base.carteira, "não cobra nada");
  assert.equal(espacosDaInstancia(r.instancia, faca), espacosDaInstancia({ quantidade: 1, estado: "mochila" }, faca), "ocupa o espaço do item real");
});

t("sem título, fica o nome do catálogo", () => {
  const r = guardarNaMochila({ character: base, entryId: "e1", titulo: "  ", itemSlug: "faca", catalogo, nowIso: agora });
  assert.ok(r.ok && r.instancia.itemNome === faca.nome);
});

t("objeto da história: sem dados de jogo, não pesa", () => {
  const r = guardarNaMochila({ character: base, entryId: "e2", titulo: "Medalhão partido", itemSlug: null, catalogo, nowIso: agora });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.instancia.itemSlug, slugDoObjeto("e2"));
  assert.equal(r.instancia.categoria, "objeto");
  assert.equal(r.instancia.itemNome, "Medalhão partido");
  assert.equal(espacosDaInstancia(r.instancia, undefined), 0);
  assert.equal(resumoDeCarga(r.character, catalogo).ocupados, resumoDeCarga(base, catalogo).ocupados);
});

t("o mesmo handout não entra duas vezes", () => {
  const r1 = guardarNaMochila({ character: base, entryId: "e3", titulo: "X", itemSlug: null, catalogo, nowIso: agora });
  assert.ok(r1.ok);
  if (!r1.ok) return;
  const r2 = guardarNaMochila({ character: r1.character, entryId: "e3", titulo: "X", itemSlug: null, catalogo, nowIso: agora });
  assert.equal(r2.ok, false);
});

t("desfazer tira da mochila e deixa guardar de novo", () => {
  const r1 = guardarNaMochila({ character: base, entryId: "e4", titulo: "Faca", itemSlug: "faca", catalogo, nowIso: agora });
  assert.ok(r1.ok);
  if (!r1.ok) return;
  const d = tirarDaMochila(r1.character, "e4");
  assert.ok(d.ok);
  if (!d.ok) return;
  assert.equal(instanciaDoHandout(d.character, "e4"), undefined);
  assert.equal(d.character.inventario?.length, base.inventario?.length ?? 0);
  assert.equal(tirarDaMochila(d.character, "e4").ok, false, "nada para desfazer");
  assert.ok(guardarNaMochila({ character: d.character, entryId: "e4", titulo: "Faca", itemSlug: "faca", catalogo, nowIso: agora }).ok);
});

t("item que saiu do Mercado ou que não é objeto não entra", () => {
  assert.equal(guardarNaMochila({ character: base, entryId: "e5", titulo: "X", itemSlug: "nao_existe", catalogo, nowIso: agora }).ok, false);
  const municao = itens.find((i) => i.categoria === "municao");
  if (municao) assert.equal(podeSerHandout(municao), false);
  assert.equal(podeSerHandout(faca), true);
});

console.log(`\n${ok} ok, 0 falhas`);
