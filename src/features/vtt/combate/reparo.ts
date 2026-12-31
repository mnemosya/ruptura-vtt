/** Reparar, a ação do Kit de Reparo: 3 PA, 1 dos 3 usos, Engenharia contra CD 10, 1d6 de MIT ou PD (metade em falha). */

const KITS = new Set(["ferramentas_e_utilidades_kit_de_reparo", "kit_reparo"]);
export const ehKitDeReparo = (slug: string): boolean => KITS.has(slug);
export const USOS_DO_KIT = 3, PA_DE_REPARAR = 3, CD_DE_REPARAR = 10, DADO_DO_REPARO = 6;
export type OQueRepara = "pd" | "mit";
/** O que o dado recupera: inteiro em sucesso, metade (para baixo) em falha. */
export const quantoRepara = (dado: number, conseguiu: boolean): number => (conseguiu ? dado : Math.floor(dado / 2));
