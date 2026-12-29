/**
 * O recibo de uma recarga: o que ela mudou, para o Desfazer devolver a
 * munição, os PA e o Revestimento. Fica no combate até a próxima ação.
 */

import type { Character } from "@/lib/character";
import type { InventoryItemInstance } from "@/lib/character/inventory";
import { type Efeito, efeitoDeJson } from "./efeitos";

/** O que recarregar mexe num item. */
const CAMPOS = ["quantidade", "municaoAtual", "municaoCarregadaSlug", "cargasAtual", "aljava"] as const;
type Campos = Record<string, unknown>;
/** `null` de um lado: o item não existia, e o outro lado é ele inteiro. */
export interface ItemMexido { id: string; ordem: number; antes: Campos | null; depois: Campos | null }
export interface ReciboDeRecarga {
  arma: string;
  itens: ItemMexido[];
  pa: number;
  /** Foi a recarga que abriu o turno. */
  abriu: boolean;
  /** O Revestimento que mudou de munição, com a de antes, e o que acabou. */
  mudou: { id: string; arma: Efeito["arma"] } | null;
  tirou: Efeito | null;
}

const ehObjeto = (v: unknown): v is Campos => typeof v === "object" && v !== null && !Array.isArray(v);
/** O banco devolve as chaves em outra ordem. */
const mesmo = (a: unknown, b: unknown): boolean => {
  if ((a ?? null) === (b ?? null)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => mesmo(x, b[i]));
  return ehObjeto(a) && ehObjeto(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => mesmo(a[k], b[k]));
};
const campos = (i: InventoryItemInstance): Campos => i as unknown as Campos;

export function itensMexidos(antes: Character, depois: Character): ItemMexido[] {
  const a = antes.inventario ?? [], d = depois.inventario ?? [];
  return [
    ...a.flatMap((i, ordem): ItemMexido[] => {
      const j = d.find((x) => x.id === i.id);
      if (!j) return [{ id: i.id, ordem, antes: { ...i }, depois: null }];
      const mudou = CAMPOS.filter((k) => !mesmo(campos(i)[k], campos(j)[k])), so = (x: InventoryItemInstance) => Object.fromEntries(mudou.map((k) => [k, campos(x)[k] ?? null]));
      return mudou.length ? [{ id: i.id, ordem, antes: so(i), depois: so(j) }] : [];
    }),
    ...d.flatMap((j, ordem): ItemMexido[] => (a.some((x) => x.id === j.id) ? [] : [{ id: j.id, ordem, antes: null, depois: { ...j } }])),
  ];
}

/** Leva a ficha de um lado do recibo ao outro. `null`: alguém já mexeu nesses itens. */
function levar(c: Character, itens: readonly ItemMexido[], volta: boolean): Character | null {
  const inventario = [...(c.inventario ?? [])];
  for (const x of itens) {
    const [de, para] = volta ? [x.depois, x.antes] : [x.antes, x.depois], i = inventario.findIndex((y) => y.id === x.id), atual = inventario[i];
    if (!de) {
      if (atual || !para) return null;
      inventario.splice(Math.min(x.ordem, inventario.length), 0, para as unknown as InventoryItemInstance);
    } else if (!atual || !CAMPOS.every((k) => !(k in de) || mesmo(de[k], campos(atual)[k]))) return null;
    else if (!para) inventario.splice(i, 1);
    else inventario[i] = { ...atual, ...Object.fromEntries(CAMPOS.filter((k) => k in para).map((k) => [k, para[k] ?? undefined])) };
  }
  return { ...c, inventario };
}
export const refazerRecarga = (c: Character, itens: readonly ItemMexido[]) => levar(c, itens, false);
export const desfazerRecarga = (c: Character, itens: readonly ItemMexido[]) => levar(c, itens, true);

const inteiro = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);
export function reciboDeJson(v: unknown): ReciboDeRecarga | null {
  if (!ehObjeto(v) || typeof v.arma !== "string" || !Array.isArray(v.itens)) return null;
  const itens = v.itens.slice(0, 20).flatMap((x): ItemMexido[] => (ehObjeto(x) && typeof x.id === "string" && (ehObjeto(x.antes) || ehObjeto(x.depois))
    ? [{ id: x.id, ordem: inteiro(x.ordem), antes: ehObjeto(x.antes) ? x.antes : null, depois: ehObjeto(x.depois) ? x.depois : null }] : []));
  const m = ehObjeto(v.mudou) && typeof v.mudou.id === "string" ? v.mudou : null, a = m && ehObjeto(m.arma) ? m.arma : null;
  return {
    arma: v.arma, itens, pa: inteiro(v.pa), abriu: v.abriu === true, tirou: efeitoDeJson(v.tirou),
    mudou: m ? { id: m.id as string, arma: a && typeof a.id === "string" && typeof a.nome === "string" ? { id: a.id, nome: a.nome } : null } : null,
  };
}
