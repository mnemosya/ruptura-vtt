import "server-only";

import { normalizeItemContent, type Character, type ItemContent } from "../character";
import { getItem } from "../content";
import { armaduraDe, type ArmaduraDoToken } from "./armadura";

/** O modelo de uma proteção muda só quando o livro é publicado: o cartão lê a cada mudança da ficha e não busca de novo. */
const guardados = new Map<string, { ate: number; item: ItemContent | null }>();
const VALE_MS = 5 * 60_000;

async function modelo(slug: string): Promise<ItemContent | null> {
  const g = guardados.get(slug);
  if (g && g.ate > Date.now()) return g.item;
  const d = await getItem(slug).catch(() => undefined);
  if (d === undefined) return g?.item ?? null;
  const item = d ? normalizeItemContent(d.payload as Record<string, unknown>) : null;
  guardados.set(slug, { ate: Date.now() + VALE_MS, item });
  return item;
}

/** Os modelos do que está vestido: o catálogo inteiro é pesado. */
export async function protecoesVestidas(character: Pick<Character, "inventario">): Promise<ItemContent[]> {
  const slugs = [...new Set((character.inventario ?? []).filter((i) => i.equipadoDefensivo).map((i) => i.itemSlug))];
  return (await Promise.all(slugs.map(modelo))).filter((i): i is ItemContent => !!i);
}

export async function armaduraDaFicha(character: Pick<Character, "inventario">): Promise<ArmaduraDoToken> {
  return armaduraDe(character, await protecoesVestidas(character));
}
