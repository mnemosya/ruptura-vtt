import { IconeVertente } from "@/components/icons/IconeVertente";

/** Cor de vertente = a paleta canônica do VTT. */
export const VERTENTES_HUD = [
  { id: "cinetica", nome: "Cinética", c: "#e0455f", s: "CIN" },
  { id: "energetica", nome: "Energética", c: "#f07a1f", s: "ENE" },
  { id: "material", nome: "Material", c: "#f5a200", s: "MAT" },
  { id: "biotica", nome: "Biótica", c: "#3ccf6e", s: "BIO" },
  { id: "sinaptica", nome: "Sináptica", c: "#35c7d8", s: "SIN" },
  { id: "cognitiva", nome: "Cognitiva", c: "#8b5cf6", s: "COG" },
] as const;
export type VertDef = (typeof VERTENTES_HUD)[number];
export const VERT = (id: string): VertDef => VERTENTES_HUD.find((v) => v.id === id) ?? VERTENTES_HUD[0];

/** Ícone da vertente — os do Códex (`IconeVertente`); `traco` fica por compatibilidade. */
export function Glifo({ v, tam = 20, cor }: { v: VertDef; tam?: number; traco?: number; cor?: string }) {
  return <IconeVertente vertente={v.id} tam={tam} cor={cor ?? v.c} />;
}
