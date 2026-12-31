/** Quem rola nem sempre é quem testa: a pergunta do dado e a resposta vão de uma tela à outra. */

import type { Escolha } from "./dadoDeSobrecarga";

export interface Pergunta extends Escolha { id: string; /** Passado disto, vale o Dado Normal. */ ate: number }
/** O que as telas contam umas às outras. `solta`: os dois dados podem sair da mesa. */
export type RecadoDoDado = { pergunta: Pergunta } | { resposta: { id: string; pago: string | null } } | { solta: true };

export function recadoDeJson(v: unknown): RecadoDoDado | null {
  const x = v as { pergunta?: Partial<Pergunta>; resposta?: { id?: unknown; pago?: unknown }; solta?: unknown } | null | undefined;
  if (x?.solta === true) return { solta: true };
  const q = x?.pergunta, r = x?.resposta;
  if (q && typeof q.id === "string" && typeof q.tokenId === "string" && typeof q.nome === "string" && Number.isFinite(q.de) && Number.isFinite(q.para) && Number.isFinite(q.ate)) return { pergunta: { id: q.id, tokenId: q.tokenId, nome: q.nome, vez: 0, de: q.de!, para: q.para!, ate: q.ate! } };
  return r && typeof r.id === "string" ? { resposta: { id: r.id, pago: typeof r.pago === "string" ? r.pago : null } } : null;
}
