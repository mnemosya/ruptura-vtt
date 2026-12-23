/** A medida principal de uma área: a que os botões de mais e menos mudam. */

import { MAXIMO_COMPRIMENTO_M, MAXIMO_RAIO_M, type ParametrosArea } from "../dominio/areaEfeito";

export interface MedidaDaArea { rotulo: "Raio" | "Alcance" | "Lado"; metros: number; maximo: number }

export function medidaDaArea(p: ParametrosArea): MedidaDaArea | null {
  switch (p.tipo) {
    case "esfera": case "domo": case "aura": return { rotulo: "Raio", metros: p.raioM, maximo: MAXIMO_RAIO_M };
    case "cubo": return { rotulo: "Lado", metros: p.ladoM, maximo: MAXIMO_RAIO_M };
    case "cone": return { rotulo: "Alcance", metros: p.alcanceM, maximo: MAXIMO_RAIO_M };
    case "linha": case "faixa": return { rotulo: "Alcance", metros: p.comprimentoM, maximo: MAXIMO_COMPRIMENTO_M };
    default: return null;
  }
}

/** Anda de metro em metro. Uma medida quebrada vai para o metro inteiro mais próximo naquele sentido. */
export function andarMedida(p: ParametrosArea, passo: -1 | 1): ParametrosArea {
  const m = medidaDaArea(p);
  if (!m) return p;
  const v = Math.max(1, Math.min(m.maximo, passo > 0 ? Math.floor(m.metros + 1e-6) + 1 : Math.ceil(m.metros - 1e-6) - 1));
  switch (p.tipo) {
    case "esfera": case "domo": case "aura": return { ...p, raioM: v };
    case "cubo": return { ...p, ladoM: v };
    case "cone": return { ...p, alcanceM: v };
    case "linha": case "faixa": return { ...p, comprimentoM: v };
    default: return p;
  }
}
