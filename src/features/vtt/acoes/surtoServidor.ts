import "server-only";

/** Os Surtos usados no combate: conferir os dados, cobrar a ficha e contar à mesa. */

import { getOverloadSurgeDamageDie, limiteSobrecarga, type Character } from "@/lib/character";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "@/lib/character/storage";
import { d4DoProximoPonto } from "@/lib/character/sobrecargaCobranca";
import { cobrarSurto, devolverSurto, lerSurto, type SurtoCobrado } from "@/lib/character/surtoCobranca";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { recursosDaFicha, regras } from "./combateServidor";
import { seguirSem } from "@/lib/logger";

/** `psiquicos`: o 1d4 dos PE de cada ponto. `d4`: os de Integridade dos pontos além do limite, em ordem. */
export interface FacesDosSurtos { psiquicos: number[]; d4: number[] }
export interface SurtosProntos { characterId: string; nome: string; limite: number; ficha: Character; surtos: SurtoCobrado[] }
type Falha = { ok: false; erro: string; precisaD4?: number };
const ehD4 = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 4;

/** Faz a conta sem gravar nada, um ponto por vez. `precisaD4`: quantos d4 de Integridade são ao todo. */
export async function prepararSurtos(campaignId: string, characterId: string, tipos: readonly string[], faces: FacesDosSurtos | null | undefined): Promise<{ ok: true; prontos: SurtosProntos } | Falha> {
  const [registro, r] = await Promise.all([getCharacterForCampaign(campaignId, characterId), regras()]);
  if (!registro) return { ok: false, erro: "Personagem indisponível." };
  const psiquicos = faces?.psiquicos, d4 = faces?.d4;
  if (!Array.isArray(psiquicos) || !Array.isArray(d4) || psiquicos.length !== tipos.length || ![...psiquicos, ...d4].every(ehD4)) return { ok: false, erro: "Os dados do Surto não conferem." };
  const { character, derived } = recursosDaFicha(registro.payload, r), limite = limiteSobrecarga(character, r?.sobrecarga), nowIso = new Date().toISOString();
  let ficha = character, usados = 0;
  const surtos: SurtoCobrado[] = [];
  let falta = false;
  for (const [i, tipo] of tipos.entries()) {
    const pede = d4DoProximoPonto(ficha, limite), dele = d4.slice(usados, usados + pede);
    usados += pede;
    falta ||= dele.length < pede;
    // Faltando dado, a conta segue só para dizer quantos são ao todo.
    const x = cobrarSurto(ficha, { tipo, limite, psiquico: psiquicos[i], d4: [...dele, ...Array.from({ length: pede - dele.length }, () => 1)], derivados: derived, regras: r, nowIso });
    if ("erro" in x) return { ok: false, erro: x.erro };
    ficha = x.character; surtos.push(x.surto);
  }
  return falta ? { ok: false, erro: "Role os dados de Integridade.", precisaD4: usados } : { ok: true, prontos: { characterId, nome: registro.name, limite, ficha, surtos } };
}

/** Grava a ficha e um cartão no chat por tipo de Surto. */
export async function pagarSurtos(campaignId: string, visibility: TableLogEntry["visibility"], { characterId, nome, limite, ficha, surtos }: SurtosProntos): Promise<void> {
  await updateCharacterSheetPayload(characterId, ficha);
  for (const tipo of new Set(surtos.map((s) => s.tipo))) {
    const deles = surtos.filter((s) => s.tipo === tipo), a = deles[0], z = deles[deles.length - 1];
    await addLog({ campaignId, characterId, type: "overload_surge_used", visibility, payload: {
      characterId, characterNome: nome, tipo, indice: z.indice, maxSurtos: limite, danoPsiquico: deles.reduce((t, s) => t + s.danoPsiquico, 0), danoDado: deles.length > 1 ? `${deles.length}d4` : getOverloadSurgeDamageDie(null),
      peAntes: a.peAntes, peDepois: z.peDepois, integridadeAntes: a.ponto.antes.integridade, integridadeDepois: z.ponto.depois.integridade, d4: deles.flatMap((s) => s.ponto.d4),
      sobrecargaAntes: a.ponto.antes.sobrecarga, sobrecargaDepois: z.ponto.depois.sobrecarga, rupturaPendente: ficha.ruptura_pendente === true, source: "vtt_combate",
    } }).catch(seguirSem("surtoServidor.addLog", null));
  }
}
/** Confere de novo sobre a ficha de agora e cobra. */
export async function cobrarSurtos(campaignId: string, visibility: TableLogEntry["visibility"], characterId: string, tipos: readonly string[], faces: FacesDosSurtos | null | undefined): Promise<{ ok: true; surtos: SurtoCobrado[] } | Falha> {
  const s = await prepararSurtos(campaignId, characterId, tipos, faces);
  if (!s.ok) return s;
  await pagarSurtos(campaignId, visibility, s.prontos);
  return { ok: true, surtos: s.prontos.surtos };
}
/** Do último para o primeiro. */
export const semSurtos = (ficha: Character, surtos: readonly unknown[] | null | undefined): Character =>
  [...(surtos ?? [])].reverse().reduce<Character>((f, v) => { const s = lerSurto(v); return s ? devolverSurto(f, s) : f; }, ficha);
