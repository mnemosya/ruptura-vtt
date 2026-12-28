import type { InventoryItemInstance, ItemContent } from "./inventory";

// Identidades preservadas após a revisão do Notion; apenas nomes antigos
// de catálogo são substituídos. Nomes personalizados continuam na instância.
const legacyNames: Record<string, string> = {
  armas_sw_80_parallax_rifle_de_precisao: "SW-80 Parallax",
  armas_dl_66_widowmaker_metralhadora: "DL-66 Widowmaker",
  armas_bb_6_claws_escopeta_curta: "BB-6 Claws",
  armas_arco_curto: "Arco curto",
  armas_espada_curta: "Espada curta",
  armas_espada_longa: "Espada longa",
  armas_adaga: "Adaga",
  armas_bastao: "Bastão",
  armas_corrente_leve: "Corrente leve",
  armas_armas_corpo_a_corpo_machado_de_mao: "Machado de mão",
  armas_martelo_pesado: "Martelo pesado",
  armas_besta_pesada: "Besta pesada",
  armas_alabarda: "Alabarda",
  armas_rifle_de_assalto: "Rifle de assalto",
  armas_rifle_de_precisao: "Rifle de precisão",
  armas_fl_1_razor_adaga: "FL-1 Razor",
  armas_fl_2_edgelord_espada_longa: "FL-2 Edgelord",
  armas_sk_24_blue_hawk_arco_composto: "SK-24 Blue Hawk",
};
const semTipo = (nome: string) => nome.replace(/\s*\([^()]+\)\s*$/, "").trim().toLocaleLowerCase("pt-BR");

export function itemDisplayName(instance: Pick<InventoryItemInstance, "itemSlug" | "itemNome">, model?: Pick<ItemContent, "nome">): string {
  if (!model) return instance.itemNome;
  const nome = semTipo(instance.itemNome), antigo = legacyNames[instance.itemSlug];
  // Mesmo modelo com outro tipo entre parênteses: "AS-762 Redshift (Rifle de assalto)".
  return nome === antigo?.toLocaleLowerCase("pt-BR") || (nome === semTipo(model.nome) && (/\)\s*$/.test(model.nome) || !/\)\s*$/.test(instance.itemNome))) ? model.nome : instance.itemNome;
}
