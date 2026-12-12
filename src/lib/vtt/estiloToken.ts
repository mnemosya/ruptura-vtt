/**
 * Estilo do token escolhido na janela "Retrato e token" da ficha.
 *
 * Mora no payload do personagem (`token_moldura`) e é herdado por todo
 * token ligado a ele, como o retrato. Token sem personagem, ou
 * personagem que nunca escolheu, continua com o anel padrão do mapa.
 *
 * `cor` é o id de uma vertente (`CORES_MOLDURA`) ou um hex `#rrggbb`
 * (a cor personalizada).
 */

import { CORES_MOLDURA, MOLDURAS_TOKEN } from "./moldurasToken";

export interface EstiloToken {
  moldura: string;
  cor: string;
  brilho: boolean;
}

export const ESTILO_TOKEN_PADRAO: EstiloToken = { moldura: MOLDURAS_TOKEN[0].id, cor: "neutra", brilho: true };

const HEX = /^#[0-9a-f]{6}$/i;

/** Lê o que veio do banco; devolve null se não for um estilo válido. */
export function estiloTokenDe(raw: unknown): EstiloToken | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const moldura = typeof r.moldura === "string" && MOLDURAS_TOKEN.some((m) => m.id === r.moldura) ? r.moldura : null;
  if (!moldura) return null;
  const cor = typeof r.cor === "string" && (HEX.test(r.cor) || CORES_MOLDURA.some((c) => c.id === r.cor)) ? r.cor : ESTILO_TOKEN_PADRAO.cor;
  return { moldura, cor, brilho: r.brilho !== false };
}

/** A cor de desenho (hex) de um estilo. */
export function corDoEstilo(cor: string): string {
  if (HEX.test(cor)) return cor.toLowerCase();
  return CORES_MOLDURA.find((c) => c.id === cor)?.cor ?? CORES_MOLDURA[0].cor;
}
