import { ehMochilaMk } from "@/lib/character/backpacks";
/**
 * Slots de equipamento do Console — projeção de leitura e regra de
 * compatibilidade, ambas DERIVADAS do conteúdo publicado.
 *
 * A compatibilidade não é inventada: sai de `ItemContent.categoria` e,
 * para armaduras, de `ItemContent.regioes` (`estatisticas.regioes` do
 * DB, presente em 100% das armaduras — "cabeca" | "tronco" | "bracos" |
 * "pernas"). Mesmo precedente de `rune.slots_possiveis`.
 *
 * O que ocupa cada slot hoje sai do estado que o modelo já tem
 * (`estado`, `equipadoDefensivo`, `equipamentoSlot`) — nenhum campo
 * novo é gravado no payload do personagem por este módulo.
 */

import { equipmentPositions, occupiedEquipmentPositions } from "@/lib/character/equipmentPositions";
import { nasDuasMaos, pecasDaArma } from "@/lib/character/kits";
import type { InventoryItemInstance, ItemContent } from "@/lib/character";

export type BodySlotId =
  | "cabeca"
  | "tronco"
  | "membro_superior"
  | "membro_inferior"
  | "traje"
  | "suporte_municao"
  | "acessorio_1"
  | "acessorio_2"
  | "estrutura_dorsal"
  | "locomocao"
  | "mochila_equipada"
  | "arma_primaria"
  | "arma_secundaria"
  | "acesso_rapido_1"
  | "acesso_rapido_2";

export const BODY_SLOT_LABELS: Record<BodySlotId, string> = {
  cabeca: "Cabeça",
  tronco: "Tronco",
  membro_superior: "Braços",
  membro_inferior: "Pernas",
  traje: "Traje",
  acessorio_1: "Acessório 1",
  acessorio_2: "Acessório 2",
  estrutura_dorsal: "Estrutura dorsal",
  locomocao: "Locomoção",
  mochila_equipada: "Mochila equipada",
  suporte_municao: "Suporte de munição",
  arma_primaria: "Arma primária",
  arma_secundaria: "Arma secundária",
  acesso_rapido_1: "Acesso rápido 1",
  acesso_rapido_2: "Acesso rápido 2",
};

/** Slot corporal → valor esperado em `ItemContent.regioes`. */
const SLOT_PARA_REGIAO: Partial<Record<BodySlotId, string>> = {
  cabeca: "cabeca",
  tronco: "tronco",
  membro_superior: "bracos",
  membro_inferior: "pernas",
};

/**
 * Categorias aceitas nos acessos rápidos. Consumíveis e granadas, como
 * a spec pede — derivado de `categoria`, que é enum fechado do DB
 * ("farmacia" | "explosivo" | "vertina").
 */
const CATEGORIAS_ACESSO_RAPIDO = new Set(["farmacia", "explosivo", "vertina"]);

/**
 * Um item cabe neste slot? Só usa dado do conteúdo publicado; itens
 * sem o dado necessário simplesmente não passam (nunca "passa por
 * padrão", que deixaria equipar um capacete no slot de arma).
 */
export function itemCabeNoSlot(item: ItemContent | undefined, slot: BodySlotId): boolean {
  if (!item) return false;

  if (slot === "acessorio_1" || slot === "acessorio_2") return item.categoria === "acessorio";
  if (slot === "estrutura_dorsal" || slot === "locomocao") return equipmentPositions(item).includes(slot);
  if (slot === "mochila_equipada") return ehMochilaMk(item);
  if (slot === "traje") return item.categoria === "traje";
  if (slot === "suporte_municao") return !!item.suporteMunicao;
  if (slot === "arma_primaria") return item.categoria === "arma";
  // Arma secundária representa a mão livre (fora da que empunha a
  // arma primária) — a mesma mão que pode segurar um escudo. Os dois
  // são flags independentes no modelo hoje (`equipadoDefensivo` ×
  // `empunhado[1]`), mas na composição visual do Console viram um só
  // slot: aceitar as duas categorias aqui é o que faz "Equipar" a
  // partir desse box mostrar arma OU escudo na mochila.
  if (slot === "arma_secundaria") return item.categoria === "arma" || item.categoria === "escudo";
  if (slot === "acesso_rapido_1" || slot === "acesso_rapido_2") {
    const spaces=/^\d+/.exec(item.espacosTexto ?? "1");
    return !!spaces && Number(spaces[0])<=1 && (item.categoria === "municao" || CATEGORIAS_ACESSO_RAPIDO.has(item.categoria));
  }

  const regiao = SLOT_PARA_REGIAO[slot];
  if (!regiao) return false;
  return item.categoria === "armadura" && item.regioes.includes(regiao);
}

export interface BodySlot {
  id: BodySlotId;
  label: string;
  /** Instância ocupando o slot; `null` = vazio. */
  instance: InventoryItemInstance | null;
}

export interface BodySlotProjection {
  slots: BodySlot[];
  /**
   * Instâncias vestidas/empunhadas que sobraram sem slot — existem no
   * inventário e o Console admite isso em vez de sumir com elas.
   */
  semSlot: InventoryItemInstance[];
}

/**
 * Ordem estável entre instâncias do mesmo estado: `adquiridoEm` com
 * desempate por `id`. NUNCA o índice do array, que muda quando outro
 * item é comprado ou descartado — o que faria a arma primária virar
 * secundária sozinha.
 */
function ordemEstavel(a: InventoryItemInstance, b: InventoryItemInstance): number {
  if (a.adquiridoEm !== b.adquiridoEm) return a.adquiridoEm < b.adquiridoEm ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

export function projectBodySlots(
  inventario: InventoryItemInstance[],
  catalogo: Map<string, ItemContent>,
): BodySlotProjection {
  const empunhados = inventario.filter((i) => i.estado === "empunhado").sort(ordemEstavel);
  const acessoRapido = inventario.filter((i) => i.estado === "acesso_rapido").sort(ordemEstavel);
  /* O encaixe ESCOLHIDO manda (`encaixeEscolhido`); itens sem escolha
     (antigos) ocupam o que sobrar, na ordem estável. */
  function distribuir(itens: InventoryItemInstance[], ids: [BodySlotId, BodySlotId]): [InventoryItemInstance | null, InventoryItemInstance | null] {
    const out: [InventoryItemInstance | null, InventoryItemInstance | null] = [null, null];
    const sobra: InventoryItemInstance[] = [];
    for (const i of itens) {
      const k = ids.indexOf(i.encaixeEscolhido as BodySlotId);
      if (k >= 0 && !out[k]) out[k] = i; else sobra.push(i);
    }
    for (const i of sobra) { const k = out.indexOf(null); if (k < 0) break; out[k] = i; }
    return out;
  }
  let [primaria, secundaria] = distribuir(empunhados, ["arma_primaria", "arma_secundaria"]);
  const duasMaos = empunhados.find(i => catalogo.get(i.itemSlug)?.maos === 2);
  if (duasMaos) primaria = secundaria = duasMaos;
  const kit = duasMaos ? undefined : empunhados.find(nasDuasMaos);
  if (kit) primaria = secundaria = kit;
  const [rapido1, rapido2] = distribuir(acessoRapido, ["acesso_rapido_1", "acesso_rapido_2"]);

  // Fonte defensiva ATIVA — `equipadoDefensivo` é o que realmente
  // fornece MIT/PD hoje (ver getEquippedDefenseProfile em defense.ts).
  const escudo = inventario.find((i) => i.equipadoDefensivo && i.equipamentoSlot === "escudo") ?? null;
  if (escudo && !duasMaos) secundaria = escudo;

  // Armaduras vestidas ocupam a região declarada pelo próprio modelo.
  const armaduras = inventario.filter((i) => i.estado === "equipado" && catalogo.get(i.itemSlug)?.categoria === "armadura");
  function armaduraDaRegiao(slot: BodySlotId): InventoryItemInstance | null {
    const regiao = SLOT_PARA_REGIAO[slot];
    if (!regiao) return null;
    return armaduras.find((i) => catalogo.get(i.itemSlug)?.regioes.includes(regiao)) ?? null;
  }

  const ocupadas: [BodySlotId, InventoryItemInstance | null][] = [
    ["cabeca", armaduraDaRegiao("cabeca")],
    ["tronco", armaduraDaRegiao("tronco")],
    ["membro_superior", armaduraDaRegiao("membro_superior")],
    ["membro_inferior", armaduraDaRegiao("membro_inferior")],
    ["acessorio_1", inventario.find(i => i.estado === "equipado" && catalogo.has(i.itemSlug) && equipmentPositions(catalogo.get(i.itemSlug)!, i.encaixeEscolhido).includes("acessorio_1")) ?? null],
    ["acessorio_2", inventario.find(i => i.estado === "equipado" && catalogo.has(i.itemSlug) && equipmentPositions(catalogo.get(i.itemSlug)!, i.encaixeEscolhido).includes("acessorio_2")) ?? null],
    ["estrutura_dorsal", inventario.find(i => i.estado === "equipado" && catalogo.has(i.itemSlug) && equipmentPositions(catalogo.get(i.itemSlug)!, i.encaixeEscolhido).includes("estrutura_dorsal")) ?? null],
    ["locomocao", inventario.find(i => i.estado === "equipado" && catalogo.has(i.itemSlug) && equipmentPositions(catalogo.get(i.itemSlug)!, i.encaixeEscolhido).includes("locomocao")) ?? null],
    ["mochila_equipada", inventario.find(i => i.estado === "equipado" && catalogo.has(i.itemSlug) && equipmentPositions(catalogo.get(i.itemSlug)!, i.encaixeEscolhido).includes("mochila_equipada")) ?? null],
    ["traje", inventario.find(i => i.estado === "equipado" && catalogo.get(i.itemSlug)?.categoria === "traje") ?? null],
    ["suporte_municao", inventario.find(i => i.estado === "equipado" && catalogo.get(i.itemSlug)?.suporteMunicao) ?? null],
    ["arma_primaria", primaria],
    ["arma_secundaria", secundaria],
    ["acesso_rapido_1", rapido1],
    ["acesso_rapido_2", rapido2],
  ];

  const usados = new Set<string>();
  for (const [, inst] of ocupadas) if (inst) usados.add(inst.id);

  return {
    slots: ocupadas.map(([id, instance]) => ({ id, label: BODY_SLOT_LABELS[id], instance })),
    semSlot: inventario.filter((i) => i.estado !== "mochila" && !usados.has(i.id)),
  };
}

/** O kit que está em uma mão só ainda tem peça para a outra. */
export function kitCabeNaOutraMao(i: InventoryItemInstance, item: ItemContent | undefined, slot: BodySlotId): boolean {
  return (slot === "arma_primaria" || slot === "arma_secundaria") && i.estado === "empunhado" && item?.categoria === "arma" && item.maos !== 2
    && pecasDaArma(i) >= 2 && !occupiedEquipmentPositions(i, item).includes(slot);
}

/** Itens da mochila compatíveis com um slot — usado ao clicar num slot vazio. */
export function itensCompativeisComSlot(
  inventario: InventoryItemInstance[],
  catalogo: Map<string, ItemContent>,
  slot: BodySlotId,
): InventoryItemInstance[] {
  return inventario.filter((i) => kitCabeNaOutraMao(i, catalogo.get(i.itemSlug), slot) || (i.estado === "mochila" && itemCabeNoSlot(catalogo.get(i.itemSlug), slot)));
}
