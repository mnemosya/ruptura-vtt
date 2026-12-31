/**
 * O preço de usar o Dado de Sobrecarga (cap. 13 e 18) e a volta dele.
 * Cobrar devolve a ficha nova e o registro do que foi cobrado; devolver usa
 * esse registro sobre a ficha de AGORA, sem mexer no que mudou depois.
 */

import { d4DeExcesso, receberSobrecarga } from "./overload";
import type { Character } from "./types";

export interface CobrancaDeSobrecarga {
  faixa: "abaixo" | "alcanca" | "ultrapassa";
  titulo: string;
  detalhe: string;
  limite: number;
  d4: number[];
  ruptura: number;
  antes: {
    sobrecarga: number; integridade: number; rupturaPendente: boolean; rupturaNivelPendente: number;
    ultimaVontadePendente: boolean; rupturaDesdeDescanso: boolean; rupturaIntegridade: { antes: number; depois: number } | null;
  };
  depois: { sobrecarga: number; integridade: number };
}

/** Quantos d4 de Integridade o próximo ponto pede (0 = nenhum). */
export const d4DoProximoPonto = (ficha: Character, limite: number) => d4DeExcesso(ficha.sobrecarga_usada_dia ?? 0, limite);

export function cobrarSobrecarga(ficha: Character, limite: number, d4Rolados?: readonly number[], rng: () => number = Math.random): { character: Character; cobranca: CobrancaDeSobrecarga } {
  const antes: CobrancaDeSobrecarga["antes"] = {
    sobrecarga: ficha.sobrecarga_usada_dia ?? 0,
    integridade: ficha.recursos_atuais?.integridade ?? 0,
    rupturaPendente: ficha.ruptura_pendente === true,
    rupturaNivelPendente: ficha.ruptura_nivel_pendente ?? 0,
    ultimaVontadePendente: ficha.ultima_vontade_pendente === true,
    rupturaDesdeDescanso: ficha.ruptura_desde_descanso === true,
    rupturaIntegridade: ficha.ruptura_integridade ?? null,
  };
  const p = receberSobrecarga(ficha, limite, rng, d4Rolados);
  const integridade = ficha.recursos_atuais ? p.integridadeDepois : antes.integridade;
  const perda = `Integridade ${antes.integridade} → ${integridade}${p.ultimaVontade ? " · Última Vontade" : ""}`;
  const [faixa, titulo, detalhe] = p.numeroRuptura ? ["alcanca" as const, `${p.numeroRuptura}ª Ruptura`, perda]
    : p.ponto > limite ? ["ultrapassa" as const, `${p.dados.length}d4 (${p.dados.join(" + ")})`, perda]
      : ["abaixo" as const, "+1 Sobrecarga", `${p.ponto} de ${limite}`];
  return {
    character: p.character,
    cobranca: { faixa, titulo, detalhe, limite, d4: p.dados, ruptura: p.numeroRuptura, antes, depois: { sobrecarga: p.ponto, integridade } },
  };
}

/** `null` = a Ruptura desta cobrança já se consolidou e não tem volta. */
export function devolverSobrecarga(ficha: Character, c: Pick<CobrancaDeSobrecarga, "faixa" | "antes" | "depois">): Character | null {
  if (c.faixa === "alcanca" && ficha.ruptura_pendente !== true) return null;
  const perda = Math.max(0, c.antes.integridade - c.depois.integridade);
  return {
    ...ficha,
    sobrecarga_usada_dia: Math.max(0, (ficha.sobrecarga_usada_dia ?? 0) - 1),
    perdas_sobrecarga: (ficha.perdas_sobrecarga ?? []).filter((p) => p.ponto !== c.depois.sobrecarga),
    recursos_atuais: ficha.recursos_atuais ? { ...ficha.recursos_atuais, integridade: (ficha.recursos_atuais.integridade ?? 0) + perda } : ficha.recursos_atuais,
    ...(c.faixa === "alcanca" ? {
      ruptura_pendente: c.antes.rupturaPendente, ruptura_nivel_pendente: c.antes.rupturaNivelPendente,
      ruptura_desde_descanso: c.antes.rupturaDesdeDescanso, ruptura_integridade: c.antes.rupturaIntegridade,
    } : {}),
    ...(perda > 0 ? { ultima_vontade_pendente: c.antes.ultimaVontadePendente } : {}),
  };
}

/** O registro como volta do banco. */
export function lerCobranca(v: unknown): CobrancaDeSobrecarga | null {
  const c = v as Partial<CobrancaDeSobrecarga> | null | undefined;
  if (!c || typeof c !== "object" || typeof c.antes?.integridade !== "number" || typeof c.depois?.sobrecarga !== "number") return null;
  return { ...c, antes: { ...c.antes, rupturaIntegridade: c.antes.rupturaIntegridade ?? null } } as CobrancaDeSobrecarga;
}
