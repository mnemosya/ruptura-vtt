/** Os Surtos que se anunciam ao conjurar: Urgência, Impacto e Discrição. O que cada magia aceita e quanto custa. Puro. */

import type { Character } from "@/lib/character/types";
import { ESFERAS, type MagiaDoCombate, PARASITA, dadosDoGolpe, pagaReacao } from "./magias";
import { RAJADAS } from "./noAtaque";

export interface SurtosAoConjurar { /** PA a menos, 1 ponto por PA. */ urgencia: number; impacto: boolean; discricao: boolean }
export const SEM_SURTOS: SurtosAoConjurar = { urgencia: 0, impacto: false, discricao: false };
export const URGENCIA = "Surto de Urgência", IMPACTO = "Surto de Impacto", DISCRICAO = "Surto de Discrição";
const URGENCIA_MAXIMA = 3, FEBRE = "biotica_febre";
/** Dão dano sem ser magias de Ataque: a Fúria Arcana não vale nelas. */
const DANO_SEM_ATAQUE: readonly string[] = ["cinetica_barreira_giratoria"];

/** Quantos dados o Impacto rola: com Fúria Arcana ou Fluxo Restaurador são dois, e vale o maior. */
export type DadosDoImpacto = 1 | 2;
export interface Impacto { lados: number; dados: DadosDoImpacto }

/** O dado que o Impacto soma nesta magia; `null` = ela não rola dano nem cura. */
export function impactoNaMagia(m: MagiaDoCombate, escolha: number, emObjeto: boolean, ficha: Pick<Character, "historico_ruptura"> | null | undefined): Impacto | null {
  const cura = m.cura ? 6 : m.recupera ? dadosDoGolpe(m.recupera.dado)[0] : null;
  const dano = m.ataque ? dadosDoGolpe((RAJADAS[escolha] ?? RAJADAS[0]).dado)[0] : m.golpe ? dadosDoGolpe(m.golpe.dado)[0] : m.slug === FEBRE || m.slug === PARASITA || m.slug === ESFERAS ? 4 : null;
  const lados = cura ?? dano, marca = cura ? "fluxo_restaurador" : DANO_SEM_ATAQUE.includes(m.slug) ? null : "furia_arcana";
  if (!lados || (emObjeto && m.slug !== ESFERAS)) return null;
  return { lados, dados: marca && ficha?.historico_ruptura?.some((r) => r.marcaId === marca) ? 2 : 1 };
}
/** Até quantos PA a Urgência tira. `livre`: agir já não custa PA. */
export const urgenciaMaxima = (m: MagiaDoCombate, carga: boolean, livre = false): number => (livre || pagaReacao(m) ? 0 : Math.max(0, Math.min(URGENCIA_MAXIMA, m.pa - (carga ? 1 : 0))));

/** O que se escolheu, só no que esta magia aceita. */
export function surtosQueValem(s: SurtosAoConjurar, m: MagiaDoCombate, x: { escolha: number; emObjeto: boolean; carga: boolean; livre?: boolean }): SurtosAoConjurar {
  return { urgencia: Math.min(s.urgencia, urgenciaMaxima(m, x.carga, x.livre)), impacto: s.impacto && !!impactoNaMagia(m, x.escolha, x.emObjeto, null), discricao: s.discricao };
}
/** Um por ponto de Sobrecarga, na ordem em que se cobram. */
export const pontosDos = (s: SurtosAoConjurar): string[] => [...Array.from({ length: s.urgencia }, () => URGENCIA), ...(s.impacto ? [IMPACTO] : []), ...(s.discricao ? [DISCRICAO] : [])];

/** O que veio do navegador. */
export function surtosDeJson(v: unknown): SurtosAoConjurar {
  const s = (v ?? {}) as Partial<SurtosAoConjurar>, n = Math.trunc(Number(s.urgencia ?? 0));
  return { urgencia: Number.isFinite(n) ? Math.max(0, Math.min(URGENCIA_MAXIMA, n)) : 0, impacto: s.impacto === true, discricao: s.discricao === true };
}
/** Soma dos dados com o Impacto no fim da lista. */
export function somaComImpacto(dados: readonly number[], impacto: DadosDoImpacto | null | undefined): number {
  const soma = (l: readonly number[]) => l.reduce((t, x) => t + x, 0);
  return impacto === 2 && dados.length >= 2 ? soma(dados.slice(0, -2)) + Math.max(...dados.slice(-2)) : soma(dados);
}
/** "Surto de Impacto", "Surtos de Urgência e Impacto". */
export function nomesDosSurtos(tipos: readonly string[]): string {
  const nomes = [...new Set(tipos)].map((t) => t.replace("Surto de ", ""));
  return nomes.length ? `${nomes.length > 1 ? "Surtos" : "Surto"} de ${nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0]}` : "";
}
