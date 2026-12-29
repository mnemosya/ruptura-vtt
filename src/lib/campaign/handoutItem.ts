/**
 * Handout de item (pele "item"): o narrador entrega um objeto, e o jogador
 * escolhe guardar na mochila.
 *
 * Dois casos:
 * - Item do Mercado (`f.item` com o slug do catálogo): entra o item de
 *   verdade, com dano, espaço e uso, como numa compra, mas sem cobrar. O
 *   nome é o do handout, se o narrador deu outro.
 * - Objeto livre (sem `f.item`): entra um objeto sem dados de jogo, que não
 *   ocupa espaço. O slug `handout:<id>` o identifica.
 *
 * Funções puras: o servidor confere a posse e grava; os testes rodam sem banco.
 */

import { nivelDoModeloRpi } from "../character/identity";
import { purchaseItem, removeItemFromInventory, type InventoryItemInstance, type ItemContent } from "../character/inventory";
import { ARS_CONTENT_ID } from "../character/escalpos";
import type { Character } from "../character/types";

export const PELE_ITEM = "item";
export const CATEGORIA_OBJETO = "objeto";
const PREFIXO_OBJETO = "handout:";

export const slugDoObjeto = (entryId: string) => PREFIXO_OBJETO + entryId;
export const ehObjetoDeHandout = (slug: string | undefined | null) => !!slug && slug.startsWith(PREFIXO_OBJETO);

/**
 * Itens do Mercado que podem virar handout. Fica de fora o que não é um
 * objeto na mochila: munição (empilha com o estoque), a RPI (vira registro
 * de identidade) e a ARS (se instala no corpo).
 */
export function podeSerHandout(item: Pick<ItemContent, "slug" | "categoria">): boolean {
  return item.categoria !== "municao" && !nivelDoModeloRpi(item.slug) && item.slug !== ARS_CONTENT_ID;
}

export function instanciaDoHandout(character: Character, entryId: string): InventoryItemInstance | undefined {
  return (character.inventario ?? []).find((i) => i.origemHandout === entryId);
}

export type ResultadoGuardar =
  | { ok: true; character: Character; instancia: InventoryItemInstance }
  | { ok: false; erro: string };

export function guardarNaMochila(params: {
  character: Character;
  entryId: string;
  titulo: string;
  /** Slug do item do Mercado; `null` = objeto livre. */
  itemSlug: string | null;
  catalogo: Map<string, ItemContent>;
  nowIso: string;
}): ResultadoGuardar {
  const { character, entryId, itemSlug, catalogo, nowIso } = params;
  if (instanciaDoHandout(character, entryId)) return { ok: false, erro: "Já está na mochila." };
  const titulo = params.titulo.trim();

  if (!itemSlug) {
    const instancia: InventoryItemInstance = {
      id: crypto.randomUUID(), itemSlug: slugDoObjeto(entryId), itemNome: titulo || "Objeto",
      categoria: CATEGORIA_OBJETO, quantidade: 1, estado: "mochila", adquiridoEm: nowIso, origemHandout: entryId,
    };
    return { ok: true, instancia, character: { ...character, inventario: [...(character.inventario ?? []), instancia] } };
  }

  const item = catalogo.get(itemSlug);
  if (!item || !podeSerHandout(item)) return { ok: false, erro: "Esse item não está mais no Mercado." };
  // A compra monta a instância certa (Aljava, mochila…); daqui só se
  // aproveita ela. Carteira e munição que vêm com a compra ficam de fora.
  const compra = purchaseItem({ character, item, quantidade: 1, walletId: "aretz_informal", precoUnitario: 0, nowIso, catalog: [...catalogo.values()] });
  if (!compra.ok || !compra.instance) return { ok: false, erro: compra.reason ?? "Não foi possível guardar o item." };
  const instancia: InventoryItemInstance = { ...compra.instance, itemNome: titulo || item.nome, precoPago: 0, origemHandout: entryId, ...(compra.instance.municaoAtual != null ? { municaoAtual: 0 } : {}) };
  return { ok: true, instancia, character: { ...character, inventario: [...(character.inventario ?? []), instancia] } };
}

/** Desfazer: tira da mochila o item que veio deste handout. O handout continua no Arquivo. */
export function tirarDaMochila(character: Character, entryId: string): { ok: true; character: Character } | { ok: false; erro: string } {
  const instancia = instanciaDoHandout(character, entryId);
  if (!instancia) return { ok: false, erro: "Não está na mochila." };
  return { ok: true, character: removeItemFromInventory(character, instancia.id) };
}
