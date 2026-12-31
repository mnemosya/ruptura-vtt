/**
 * Qual cena cada arma do catálogo toca. A chave é o identificador do item, que
 * nem sempre acompanha o nome: `armas_bastao` é o Taco de beisebol. O que não
 * está nas tabelas toca a cena da categoria.
 */

import { type Flecha, flechaDe } from "../arsenalNoMapa";
import { type ArmaUsada, DESARMADO } from "../troca";
import type { CenaDeArma, FOGO, NA_MAO, NO_CAMINHO, PecaNaMao } from "./cenas";

const tabela = <T extends string>(linhas: Partial<Record<T, string>>): ReadonlyMap<string, T> =>
  new Map((Object.entries(linhas) as [T, string][]).flatMap(([cena, slugs]) => slugs.trim().split(/\s+/).map((s): [string, T] => [s, cena])));

/** Com a arma na mão. */
export const DE_PERTO = tabela<keyof typeof NA_MAO | "corte">({
  soco: `${DESARMADO} armas_soco_ingles armas_manoplas armas_ko_7_overreach_manoplas armas_ko_18_jawbreaker_manoplas armas_ko_40_sledge_manoplas`,
  estocada: "armas_armas_corpo_a_corpo_faca armas_adaga armas_fl_1_scizzors_facas_de_combate armas_vibora_faca_de_combate armas_rv_4_shiv_faca armas_rapieira armas_facas_de_arremesso",
  corte: `armas_espada_curta armas_espada_longa armas_fl_2_edgelord_espada_longa armas_fl_5_guillotine_machado_de_guerra armas_machado_de_guerra
    armas_armas_corpo_a_corpo_machado_de_mao armas_rv_20_grudge_machado_de_mao armas_fl_1_razor_adaga
    armas_brasa_facao armas_frenesi_laminas_duplas armas_ruina_katana armas_voragem_machadinha`,
  haste: "armas_armas_corpo_a_corpo_lanca armas_fulminante_lanca armas_alabarda",
  marreta: "armas_martelo_pesado armas_bastao armas_tonfa",
  nunchaku: "armas_corrente_leve",
  motosserra: "armas_motosserra",
});
/** O que dispara ou sai da mão. */
export const DE_LONGE = tabela<keyof typeof FOGO | keyof typeof NO_CAMINHO>({
  bolso: "armas_pistola_de_bolso",
  revolver: "armas_revolver",
  pesada: "armas_pistola_pesada armas_sw_9_ghostline_pistola_pesada armas_as_10_overdrive_pistola_pesada armas_espectro_pistola",
  submetralhadora: "armas_submetralhadora armas_sw_22_spiral_submetralhadora armas_dl_21_reaper_submetralhadora armas_dl_8_cry_havoc_pistola_automatica",
  carabina: "armas_carabina armas_sw_36_crossfade_carabina armas_dl_34_ravage_carabina armas_as_65_runaway_carabina",
  escopeta: "armas_escopeta_curta armas_bb_6_claws_escopeta_curta",
  espingarda: "armas_espingarda armas_bb_14_sprawl_espingarda armas_bb_30_blight_escopeta_pesada",
  assalto: "armas_rifle_de_assalto armas_sw_51_deviant_rifle_de_assalto armas_dl_47_butcher_rifle_de_assalto armas_as_762_redshift_rifle_de_assalto",
  precisao: "armas_rifle_de_precisao armas_sw_80_parallax_rifle_de_precisao armas_as_86_terminal_rifle_de_precisao armas_as_127_wrecker_rifle_antimaterial",
  metralhadora: "armas_metralhadora armas_dl_66_widowmaker_metralhadora",
  feixe: "armas_carabina_de_feixe armas_pistola_de_feixe armas_rifle_de_feixe_concentrado armas_repetidora_termica",
  descarga: "armas_pistola_voltaica armas_fuzil_voltaico armas_metralhadora_de_arco armas_disruptor",
  flecha: `armas_arco_curto armas_arco_longo armas_sk_7_red_falcon_arco_curto armas_sk_24_blue_hawk_arco_composto armas_sk_60_white_vulture_arco_longo
    armas_arco_composto armas_vigilia_arco_recurvo armas_besta_leve armas_besta_pesada armas_sombra_besta_composta`,
  faca: "armas_facas_de_arremesso armas_armas_corpo_a_corpo_faca armas_rv_4_shiv_faca armas_shuriken armas_rv_12_razorstar_shuriken",
  machadinha: "armas_armas_corpo_a_corpo_machado_de_mao armas_rv_20_grudge_machado_de_mao armas_voragem_machadinha",
  ofuscador: "armas_ofuscador",
  jato: "armas_criojetor",
  onda: "armas_ressonador",
  plasma: "armas_canhao_de_plasma",
  incinerador: "armas_incinerador",
});
/** A flecha escolhida muda a cena do arco. */
const DA_FLECHA: Record<Flecha, CenaDeArma> = { arpao: "arpao", eletrica: "flecha_eletrica", explosiva: "flecha_explosiva", fixacao: "fixacao", flamejante: "flamejante", toxica: "toxica" };

export type Categoria = "fogo" | "energia" | "branca" | "arremesso" | "disparo";
/** O banco e o `content/` dão nomes diferentes às mesmas categorias. */
const CATEGORIAS: readonly (readonly [RegExp, Categoria])[] = [[/fogo/, "fogo"], [/energia/, "energia"], [/branca|corpo.a.corpo/, "branca"], [/arremesso/, "arremesso"], [/disparo/, "disparo"]];
export const categoriaDe = (subtipo: string | null): Categoria | null => CATEGORIAS.find(([nome]) => subtipo && nome.test(subtipo.toLowerCase()))?.[1] ?? null;
/** De longe, uma arma branca só chega arremessada. */
const DA_CATEGORIA: Record<Categoria, CenaDeArma> = { fogo: "pesada", energia: "feixe", disparo: "flecha", arremesso: "faca", branca: "faca" };

/** `null`: o traço comum, de magia, do Arsenal Improvisado e dos ataques antigos. */
export function cenaDaArma(a: ArmaUsada | null | undefined, corpoACorpo: boolean): CenaDeArma | null {
  if (!a) return null;
  if (corpoACorpo) return DE_PERTO.get(a.slug) ?? "corte";
  const c = categoriaDe(a.subtipo), cena = DE_LONGE.get(a.slug) ?? (c && DA_CATEGORIA[c]), especial = cena === "flecha" ? flechaDe(a.flecha) : null;
  return especial ? DA_FLECHA[especial] : cena;
}

/** O que muda de figura em relação à cena do golpe. */
export const NA_DEFESA = tabela<PecaNaMao>({
  facao: "armas_espada_curta armas_fl_1_razor_adaga armas_brasa_facao",
  rapieira: "armas_rapieira",
  taco: "armas_bastao",
  tonfa: "armas_tonfa",
  machado: "armas_machado_de_guerra armas_armas_corpo_a_corpo_machado_de_mao armas_rv_20_grudge_machado_de_mao armas_voragem_machadinha",
});
const DO_GOLPE: Partial<Record<CenaDeArma, PecaNaMao>> = { soco: "manopla", estocada: "faca", corte: "espada", haste: "haste", marreta: "martelo", nunchaku: "nunchaku" };
/** O que se vê na mão de quem apara; `null` é a arma sem figura da prancheta. */
export function pecaDe(a: ArmaUsada | null | undefined): PecaNaMao | null {
  const cena = cenaDaArma(a, true);
  return a && cena ? NA_DEFESA.get(a.slug) ?? DO_GOLPE[cena] ?? null : null;
}
