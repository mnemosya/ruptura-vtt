/**
 * Rajada (X) — uma única ação Atacar com mais de um disparo.
 *
 * A regra (capítulo ARSENAL, com a correção da autora de 12/2026): quem
 * ataca escolhe de 1 até X disparos. É um teste só, com –1 por disparo
 * além do primeiro (Arsenal 1.5); o dano base de cada disparo é somado, e
 * Corpo, crítico, Precisão e MIT entram uma vez. Cada disparo gasta a
 * munição dele. À queima-roupa (alvo a até 5 m) não há desvantagem.
 *
 * O que é próprio de uma arma (balas por disparo, Controle Deadlock) sai
 * do texto publicado dela, nunca do nome.
 */

import type { ItemContent } from "./inventory";

/** Até esta distância a Rajada não impõe desvantagem. */
export const QUEIMA_ROUPA_M = 5;

type ArmaDeRajada = Pick<ItemContent, "rajadaX"> & { descricao_longa?: string };

export interface PerfilRajada {
  /** O X da propriedade: o máximo de disparos numa ação. */
  max: number;
  /** Habilidade da arma que tira a desvantagem de perto e soma dano por disparo. */
  controle: { nome: string; ateM: number; danoPorDisparo: number } | null;
}

/** Quantas balas, cargas ou flechas UM disparo gasta. Sem nada escrito na arma, 1. */
export function municaoPorDisparo(arma: { descricao_longa?: string } | null | undefined): number {
  const linha = /\*\*(?:Munição|Cargas):\*\*\s*([^\n]+)/i.exec(arma?.descricao_longa ?? "")?.[1] ?? "";
  const n = /cada disparo consome (\d+)/i.exec(linha)?.[1]
    // "2 por disparo", "10 balas por disparo", "5 balas consumidas por disparo", "5 balas por ação de atirar".
    ?? /(\d+)(?:\s+(?!por\b)[a-zà-ú]+(?:\s+consumid[ao]s?)?)?\s+por\s+(?:disparo|ação de atirar)/i.exec(linha)?.[1];
  return n ? Math.max(1, Number(n)) : 1;
}

/** `null` = a arma não tem Rajada (ou está sendo usada corpo a corpo). */
export function perfilDaRajada(arma: ArmaDeRajada | null | undefined, modoId?: string | null): PerfilRajada | null {
  const max = arma?.rajadaX ?? 0;
  if (max < 2 || modoId === "corpo_a_corpo") return null;
  // Os asteriscos de negrito variam de arma para arma; o texto, não.
  const texto = (arma?.descricao_longa ?? "").replace(/\*/g, "");
  const c = /([^\n:]+):\s*ao utilizar Rajada \(\d+\) contra uma criatura a até (\d+) m,[^\n]*?não sofre a desvantagem imposta por Rajada[^\n]*?cada disparo causa \+(\d+) de dano/i.exec(texto)
    // Arsenal 1.5.
    ?? /([^\n:]+):\s*suas Rajadas contra alvos a até (\d+) m ignoram a desvantagem[^\n]*?\+(\d+) de dano por disparo/i.exec(texto);
  return {
    max,
    controle: c ? { nome: c[1].replace(/^[-•\s]+/, "").trim(), ateM: Number(c[2]), danoPorDisparo: Number(c[3]) } : null,
  };
}

/** Habilidade da arma que reparte os disparos da Rajada entre alvos, com a regra como está publicada. */
export function reparteDaRajada(arma: { descricao_longa?: string } | null | undefined): { nome: string; regra: string } | null {
  const texto = (arma?.descricao_longa ?? "").replace(/\*/g, "");
  const h = /([^\n:]+):\s*(ao utilizar Rajada \(\d+\), os disparos podem ser distribuídos[^\n]*|em uma Rajada, você pode distribuir os disparos[^\n]*)/i.exec(texto);
  return h ? { nome: h[1].replace(/^[-•\s]+/, "").trim(), regra: h[2][0].toUpperCase() + h[2].slice(1).trim() } : null;
}

export interface EfeitoRajada {
  /** Entra no teste: –1 por disparo além do primeiro, ou 0 quando a distância ou a arma dispensa. */
  penalidade: number;
  /** Por que não há penalidade. */
  dispensa: string | null;
  /** A regra que está valendo (a dispensa ou a desvantagem) em uma frase, para a dica. */
  regra: string | null;
  bonusPorDisparo: number;
}

/** O que a Rajada faz com este ataque. Distância desconhecida não dispensa nada. */
export function efeitoDaRajada(perfil: PerfilRajada | null, disparos: number, distanciaM: number | null | undefined): EfeitoRajada {
  if (!perfil || disparos < 2) return { penalidade: 0, dispensa: null, regra: null, bonusPorDisparo: 0 };
  const perto = (m: number) => distanciaM != null && distanciaM <= m;
  const controle = perfil.controle && perto(perfil.controle.ateM) ? perfil.controle : null;
  const dispensa = controle?.nome ?? (perto(QUEIMA_ROUPA_M) ? "À queima-roupa" : null);
  const regra = !dispensa
    ? `Com o alvo a mais de ${Math.max(QUEIMA_ROUPA_M, perfil.controle?.ateM ?? 0)} m, a Rajada sofre −1 no teste por disparo além do primeiro.`
    : `Com o alvo a até ${controle?.ateM ?? QUEIMA_ROUPA_M} m, a Rajada não sofre desvantagem no teste.`
      + (controle ? ` Se acertar, cada disparo causa +${controle.danoPorDisparo} de dano.` : "");
  return { penalidade: dispensa ? 0 : 1 - disparos, dispensa, regra, bonusPorDisparo: controle?.danoPorDisparo ?? 0 };
}

/**
 * Soma o dano BASE de todos os disparos: "1d8" × 3 → "3d8". Corpo entra
 * depois, uma vez só (`somarCorpoNoDano`).
 */
export function danoDosDisparos(formula: string, disparos: number, bonusPorDisparo = 0): string {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(formula.trim().replace(/\s+/g, ""));
  if (!m || disparos < 2) return formula;
  const mod = (Number(m[3] ?? 0) + bonusPorDisparo) * disparos;
  return `${Number(m[1]) * disparos}d${m[2]}${mod ? `${mod > 0 ? "+" : ""}${mod}` : ""}`;
}

/** Quantos disparos a munição paga, até X. `null` = a arma não conta munição. */
export function disparosPossiveis(max: number, municao: number | null, porDisparo: number): number {
  return municao == null ? max : Math.min(max, Math.floor(municao / porDisparo));
}
