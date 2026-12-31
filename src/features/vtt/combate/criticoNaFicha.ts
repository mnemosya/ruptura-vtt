/** As condições do sucesso crítico na ficha de quem o sofreu, com o agravamento do capítulo 15. Puro. */

import type { Character } from "@/lib/character";
import { getConditionLevel } from "@/lib/character/conditionState";
import { applyGmCondition } from "@/lib/character/gmActions";
import type { CondicaoDoCritico } from "./criticos";

export function nivelNaFicha(c: Pick<Character, "condicoes_ativas">, slug: string): number {
  const x = (c.condicoes_ativas ?? []).find((q) => q.ativa !== false && q.conditionId === slug);
  return x ? Math.max(1, getConditionLevel(x)) : 0;
}

/** `fratura`: já estava Contundido 2, e um dos membros atingidos fratura. */
export function causarNaFicha(c: Character, slugs: readonly string[], nomeDe: (slug: string) => string, agora: string): { character: Character; condicoes: CondicaoDoCritico[]; fratura: boolean } {
  const condicoes: CondicaoDoCritico[] = [];
  let character = c, fratura = false;
  for (const slug of slugs) {
    const antes = nivelNaFicha(character, slug), cego = nivelNaFicha(character, "cego");
    const r = applyGmCondition(character, { slug, nome: nomeDe(slug), round: character.current_round }, agora);
    character = r.character;
    if (r.transbordo === "cego") condicoes.push({ slug: "cego", antes: cego, depois: nivelNaFicha(character, "cego") });
    else condicoes.push({ slug, antes, depois: nivelNaFicha(character, slug) });
    if (r.transbordo === "fratura") fratura = true;
  }
  return { character, condicoes, fratura };
}
