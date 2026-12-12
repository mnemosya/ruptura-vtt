/**
 * Regras do Bando que a aba mostra — copiadas do capítulo 11 (BANDO
 * REFRATÁRIO, `content_documents`), sem nada a mais: Rank pelo Cobalto,
 * estados de Alerta e o resultado de cada operação.
 */
import type { JSONContent } from "@tiptap/react";
import { deriveItemProperties, type InventoryItemInstance } from "../../../../../lib/character";
import { catalogWithMarketEscalpos } from "../../../../../lib/character/marketEscalpos";
import type { DadosConsole } from "../../../../../lib/console/dadosConsole";
import type { ConsoleApi } from "../../../../ficha/_console/types";
import type { PecaHud } from "../../../../ficha/_console/panels/hud/EquipamentoHud";
import type { ItemHud } from "../../../../ficha/_console/panels/inventario/InventarioHud";
import { pecaDe } from "../../../../ficha/_console/panels/EquipmentPanel";
import { itemDoHud } from "../../../../ficha/_console/panels/InventarioPanel";

/** Rank do bando: [letra, título, Cobalto mínimo]. */
export const RANKS: readonly [string, string, number][] = [
  ["F", "Anônimos", 0], ["E", "Listados", 3], ["D", "Confiáveis", 7], ["C", "Estabelecidos", 12],
  ["B", "Disputados", 18], ["A", "Notórios", 25], ["S", "Cobalto", 35],
];

export const ALERTAS = ["Ignorado", "Monitorado", "Investigado", "Caçado"] as const;

/** Resultado da operação → variação de Cobalto. */
export const OPERACOES: readonly [number, string][] = [
  [-2, "Traição confirmada a um aliado ou contratante"],
  [-1, "Quebra de um acordo estabelecido"],
  [0, "Nenhum objetivo relevante foi cumprido"],
  [1, "Um objetivo secundário ou parte significativa da operação foi concluída"],
  [2, "O objetivo principal foi concluído"],
  [3, "O bando realizou um feito de repercussão excepcional"],
];

export function rankDe(cobalto: number) {
  let i = 0;
  RANKS.forEach((r, k) => { if (cobalto >= r[2]) i = k; });
  const [letra, titulo, min] = RANKS[i];
  const prox = RANKS[i + 1] ?? null;
  const pct = prox ? Math.round(((cobalto - min) / (prox[2] - min)) * 100) : 100;
  return { letra, titulo, prox: prox ? `${prox[0]}·${prox[2]}` : "máx", pct };
}

export const sigla = (nome: string) =>
  nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
export const primeiroNome = (nome: string | null) => (nome ?? "").split(/\s+/)[0] ?? "";

/** Mesma regra da carteira do inventário: "+250" é delta; "3000-555" é conta. */
export function saldoDoTexto(texto: string, saldo: number): number | null {
  const b = texto.trim().replace(/\./g, "").replace(/\s+/g, "").replace(/−/g, "-");
  if (!/^[+-]?\d+([+-]\d+)*$/.test(b)) return null;
  const soma = (b.match(/[+-]?\d+/g) ?? []).map(Number).reduce((a, c) => a + c, 0);
  return /^[+-]/.test(b) ? saldo + soma : soma;
}

/**
 * O Console monta a ficha do item a partir da `ConsoleApi`. Aqui só há a
 * instância e os catálogos: a api mínima que `pecaDe`/`itemDoHud` leem.
 */
export function apiDeCatalogo(dados: DadosConsole, instancias: InventoryItemInstance[]): ConsoleApi {
  const catalogo = catalogWithMarketEscalpos(dados.items, dados.escalpos);
  const porId = new Map(instancias.map((i) => [i.id, i]));
  return {
    catalogo,
    character: { atributos: { corpo: 0 }, inventario: instancias },
    glossario: [],
    propriedadesCatalogo: [],
    propriedadesDoItem: (id: string) => {
      const instancia = porId.get(id);
      if (!instancia) return [];
      return deriveItemProperties({ instance: instancia, item: dados.items.find((m) => m.slug === instancia.itemSlug), properties: dados.properties, runes: dados.runes })
        .map((p) => ({ tipo: "propriedade" as const, slug: p.slug, nome: p.label, descricao: p.description ?? null }));
    },
  } as unknown as ConsoleApi;
}

export function fichaDoItem(api: ConsoleApi, inst: InventoryItemInstance, comNome: string | null): PecaHud {
  // `onde` só vira a etiqueta no topo da ficha: aqui, de quem está com o item.
  return { ...pecaDe(api, inst), onde: (comNome ? `com ${primeiroNome(comNome)}` : "bando") as PecaHud["onde"] };
}

export function hudDoItem(api: ConsoleApi, inst: InventoryItemInstance): ItemHud {
  return { ...itemDoHud(api, inst), usavel: false };
}

/** Ids mencionados num documento do editor. */
export function mencoesDe(doc: unknown): string[] {
  const ids: string[] = [];
  const andar = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    const no = n as { type?: string; attrs?: { id?: string }; content?: unknown[] };
    if (no.type === "mencao" && no.attrs?.id) ids.push(no.attrs.id);
    no.content?.forEach(andar);
  };
  andar(doc);
  return ids;
}

/** Trecho em volta da menção, para "Mencionada em". */
export function trechoDaMencao(doc: unknown, alvo: string): string {
  let achado = "";
  const textoDe = (n: unknown): string => {
    const no = n as { type?: string; text?: string; attrs?: { nome?: string }; content?: unknown[] };
    if (no?.type === "text") return no.text ?? "";
    if (no?.type === "mencao") return `@${no.attrs?.nome ?? ""}`;
    return (no?.content ?? []).map(textoDe).join("");
  };
  const andar = (n: unknown) => {
    if (achado || !n || typeof n !== "object") return;
    const no = n as { type?: string; content?: unknown[] };
    if (no.content?.some((c) => (c as { type?: string; attrs?: { id?: string } }).type === "mencao" && (c as { attrs?: { id?: string } }).attrs?.id === alvo)) {
      achado = textoDe(no);
      return;
    }
    no.content?.forEach(andar);
  };
  andar(doc);
  return achado.length > 160 ? `${achado.slice(0, 157)}…` : achado;
}
