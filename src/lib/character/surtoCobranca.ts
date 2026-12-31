/**
 * O preço de um Surto de 1 ponto e a volta dele: o ponto de Sobrecarga (com
 * Ruptura ou d4 de Integridade) mais 1d4 de dano psíquico, que sai dos PE.
 * Devolver age sobre a ficha de AGORA, sem mexer no que mudou depois.
 */

import { applyConsoleMutation } from "./consoleMutations";
import { pisoPeNegativo } from "./gmActions";
import { mudancasDaFicha, reverterMudancas, type MudancaFicha } from "./desfazerDano";
import { useOverloadSurge } from "./overload";
import { cobrarSobrecarga, devolverSobrecarga, lerCobranca, type CobrancaDeSobrecarga } from "./sobrecargaCobranca";
import type { Character, CharacterRulesPayload, DerivedStats } from "./types";

export interface SurtoCobrado {
  tipo: string;
  indice: number;
  danoPsiquico: number;
  peAntes: number;
  peDepois: number;
  valvula: boolean;
  ponto: CobrancaDeSobrecarga;
  /** O que o dano psíquico mudou: PE, Colapso. */
  mudancas: MudancaFicha[];
}

export function cobrarSurto(ficha: Character, x: {
  tipo: string; limite: number; psiquico: number; d4?: readonly number[]; derivados: DerivedStats; regras: CharacterRulesPayload | null; nowIso: string;
}): { character: Character; surto: SurtoCobrado } | { erro: string } {
  const { cobranca } = cobrarSobrecarga(ficha, x.limite, x.d4);
  // eslint-disable-next-line react-hooks/rules-of-hooks -- não é hook: "use" aqui é usar (regra do jogo)
  const r = useOverloadSurge(ficha, x.tipo, x.nowIso, undefined, x.regras?.sobrecarga, x.limite, x.psiquico, cobranca.d4);
  if (!r.surge) return { erro: r.warnings[0] ?? "Surto indisponível." };
  const peAntes = r.character.recursos_atuais?.pe ?? 0, peDepois = Math.max(Math.min(peAntes, pisoPeNegativo(x.derivados.pe_max)), peAntes - r.surge.danoPsiquico);
  const { character } = applyConsoleMutation(r.character, { type: "resource", resource: "pe", value: peDepois, nowIso: x.nowIso },
    { derived: x.derivados, rules: x.regras, reactionRules: { actionsConsumeReaction: false, allowDefenseWithoutReaction: false, cumulativePenalty: 0, resetAt: "", valid: false } });
  return { character, surto: { tipo: x.tipo, indice: r.surge.indice, danoPsiquico: r.surge.danoPsiquico, peAntes, peDepois, valvula: r.surge.valvula === true, ponto: cobranca, mudancas: mudancasDaFicha(r.character, character) } };
}

/** Uma Ruptura já consolidada fica; o resto volta. */
export function devolverSurto(ficha: Character, s: SurtoCobrado): Character {
  const semDano = reverterMudancas(ficha, s.mudancas, "desfazer"), semPonto = devolverSobrecarga(semDano, s.ponto) ?? semDano;
  return s.valvula ? { ...semPonto, valvula_de_escape_usada: false } : semPonto;
}

/** O registro como volta do banco. */
export function lerSurto(v: unknown): SurtoCobrado | null {
  const s = v as Partial<SurtoCobrado> | null | undefined, ponto = lerCobranca(s?.ponto);
  return s && ponto && typeof s.tipo === "string" ? { ...s, ponto, mudancas: Array.isArray(s.mudancas) ? s.mudancas : [] } as SurtoCobrado : null;
}
