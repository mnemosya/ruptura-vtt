import type { Character } from "./types";
import { canonicalVertenteId, getVertenteLevel, MAGIAS_AUTOMATICAS, type SpellContent } from "./spells";
import { periciaAtual } from "./periciasRenomeadas";

/**
 * Magias que a personagem ainda pode aprender.
 *
 * A ficha guarda o que cada avanço CONCEDEU (`magia.escolhas_pendentes`,
 * protegido no servidor) e o que já foi aprendido (`magias_aprendidas`).
 * O que falta é sempre derivado dos dois; nada disso é gravado.
 *
 * - Nível de Vertente: magias daquela Vertente, até aquele nível.
 * - Ranking (D, B e S): uma magia de QUALQUER Vertente conhecida, até o
 *   nível alcançado nela.
 */
export const MAGIAS_POR_NIVEL_DE_VERTENTE: Readonly<Record<number, number>> = { 1: 3, 2: 3, 3: 3, 4: 2, 5: 1 };

export interface EscolhaDeMagia {
  chave: string;
  tipo: "vertente" | "ranking";
  /** `null` na escolha de Ranking: ela não pertence a nenhuma Vertente. */
  vertente: string | null;
  /** Teto de nível. `null` no Ranking: vale o nível de cada Vertente. */
  nivel: number | null;
  /** Letra do Ranking que concedeu a escolha (só no tipo "ranking"). */
  ranking: string | null;
  total: number;
  /** Magias que já ocupam vagas desta escolha, na ordem em que foram aprendidas. */
  slugs: string[];
}

type Pendente = { tipo?: string; vertente?: string; nivel?: number; origem?: string };
type FichaComMagias = Pick<Character, "magias_aprendidas" | "niveis_vertente">;

export const faltamNaEscolha = (e: EscolhaDeMagia): number => Math.max(0, e.total - e.slugs.length);

/** Vertentes em que a personagem tem ao menos 1 ponto, na ordem dada. */
export function vertentesConhecidas(ficha: Pick<Character, "niveis_vertente">, ordem: readonly string[]): string[] {
  return ordem.filter((v) => (getVertenteLevel(ficha, v) ?? 0) > 0);
}

/** A magia cabe nesta escolha? (Vertente e nível; o pré-requisito é à parte.) */
export function magiaCabeNaEscolha(e: EscolhaDeMagia, magia: { vertente: string; nivel: number }, ficha: Pick<Character, "niveis_vertente">): boolean {
  if (e.tipo === "ranking") return magia.nivel <= (getVertenteLevel(ficha, magia.vertente) ?? 0);
  return canonicalVertenteId(magia.vertente) === e.vertente && magia.nivel <= (e.nivel ?? 0);
}

export function escolhasDeMagia(ficha: FichaComMagias, magias: readonly SpellContent[]): EscolhaDeMagia[] {
  const pendentes = (ficha as { magia?: { escolhas_pendentes?: Pendente[] } }).magia?.escolhas_pendentes;
  if (!Array.isArray(pendentes)) return [];
  const escolhas: EscolhaDeMagia[] = [];
  pendentes.forEach((p, i) => {
    if (p.tipo === "magias_nivel_vertente" && p.vertente && p.nivel) {
      const total = MAGIAS_POR_NIVEL_DE_VERTENTE[p.nivel] ?? 0;
      const vertente = canonicalVertenteId(p.vertente);
      if (total) escolhas.push({ chave: `${vertente}:${p.nivel}`, tipo: "vertente", vertente, nivel: p.nivel, ranking: null, total, slugs: [] });
    } else if (p.tipo === "magia_adicional") {
      escolhas.push({ chave: `ranking:${i}`, tipo: "ranking", vertente: null, nivel: null, ranking: p.origem?.replace(/^Ranking\s+/i, "").trim() || null, total: 1, slugs: [] });
    }
  });
  if (!escolhas.length) return [];

  const porSlug = new Map(magias.map((m) => [m.slug, m]));
  const aprendidas = (ficha.magias_aprendidas ?? []).flatMap((a) => {
    const m = porSlug.get(a.spellSlug);
    return !m || MAGIAS_AUTOMATICAS.some((x) => x.slug === m.slug) ? [] : [{ slug: m.slug, vertente: m.vertente, nivel: m.estatisticas.nivel, escolha: a.escolha }];
  });
  type Aprendida = (typeof aprendidas)[number];
  const ranking = escolhas.filter((e) => e.tipo === "ranking");
  const deVertente = escolhas.filter((e) => e.tipo === "vertente").sort((a, b) => a.nivel! - b.nivel!);
  const ocupar = (lista: EscolhaDeMagia[], m: Aprendida): boolean => {
    const vaga = lista.find((e) => faltamNaEscolha(e) > 0 && magiaCabeNaEscolha(e, m, ficha));
    vaga?.slugs.push(m.slug);
    return !!vaga;
  };
  /* Primeiro as marcadas como de Ranking. Depois as de Vertente, da mais alta para a mais baixa
     (as altas cabem em menos vagas), na vaga de menor teto. A sobra ocupa a de Ranking. */
  const semVagaDeRanking = aprendidas.filter((m) => m.escolha !== "ranking" || !ocupar(ranking, m));
  const sobra = [...semVagaDeRanking].sort((a, b) => b.nivel - a.nivel).filter((m) => !ocupar(deVertente, m));
  for (const m of sobra) ocupar(ranking, m);
  const ordem = new Map(aprendidas.map((m, i) => [m.slug, i]));
  for (const e of escolhas) e.slugs.sort((a, b) => ordem.get(a)! - ordem.get(b)!);
  return escolhas;
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** `true` quando o pré-requisito ("Precisão 2") pede mais do que a Perícia tem. Texto fora desse formato não reprova. */
export function faltaPreRequisito(preRequisito: string | null | undefined, pericias: Record<string, number | undefined>): boolean {
  const partes = preRequisito?.trim().match(/^(\D+?)\s+(\d+)$/);
  if (!partes) return false;
  return (pericias[periciaAtual(semAcento(partes[1]))] ?? 0) < Number(partes[2]);
}
