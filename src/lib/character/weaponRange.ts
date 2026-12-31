import type { ItemContent } from "./inventory";
/** Penalidade canônica; nunca cria um alcance ausente. */
export function weaponRangeAt(item: ItemContent | null, meters: number, modeId?: string): { allowed: boolean; penalty: number; maximum: number | null } {
  if (!Number.isFinite(meters) || meters < 0) return {allowed:false,penalty:0,maximum:null};
  const range = item?.alcance;
  const modo = item?.modosAtaque?.find(m => m.id === modeId) ?? item?.modosAtaque?.[0];
  if ((modo?.id ?? modeId) === "corpo_a_corpo") {
    const reach = range?.estendidoM ?? 1;
    return {allowed:meters <= reach,penalty:0,maximum:reach};
  }
  if (!range) return {allowed:true,penalty:0,maximum:null};
  const maximum = range.tipo === "adjacente" ? range.estendidoM ?? 1 : range.maxM;
  return {allowed:maximum == null || meters <= maximum,penalty:range.eficazM != null && meters > range.eficazM ? range.penalidadeAlemEficaz ?? 0 : 0,maximum};
}

/** Dispersão: `perto`, no alcance eficaz, ignora a cobertura parcial colada no alvo; `longe`, além dele, causa metade do dano. `null` = a arma não tem, ou falta a distância. */
export type Dispersao = "perto" | "longe";
export function dispersaoEm(item: Pick<ItemContent, "propertySlugs" | "alcance"> | null | undefined, meters: number | null | undefined, modeId?: string): Dispersao | null {
  if (!item?.propertySlugs.includes("dispersao") || meters == null || modeId === "corpo_a_corpo") return null;
  return item.alcance?.eficazM != null && meters > item.alcance.eficazM ? "longe" : "perto";
}
/** Metade, arredondada para baixo. */
export const comDispersao = (dano: number, d: unknown): number => (d === "longe" ? Math.floor(dano / 2) : dano);
