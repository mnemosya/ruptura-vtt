/**
 * Balística e Precisão deixaram de ser Perícias: entraram Pontaria (atacar à
 * distância) e Finesse (mãos: fechadura, furto, mecanismo).
 *
 * Ficha salva antes da troca: Pontaria fica com o maior dos dois valores e
 * Finesse com o menor. A troca vale para a ficha inteira — cada Perícia antiga
 * vira uma nova —, então o que o Ranking somou continua somando na certa.
 *
 * `precisao` continua existindo como propriedade de arma. Nada aqui se aplica a ela.
 */

type Troca = Readonly<Record<"balistica" | "precisao", "pontaria" | "finesse">>;
type Valores = Readonly<Record<string, number | undefined>>;

const BALISTICA_NA_FRENTE: Troca = { balistica: "pontaria", precisao: "finesse" };
const PRECISAO_NA_FRENTE: Troca = { balistica: "finesse", precisao: "pontaria" };

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** O id de Perícia que uma arma, magia ou teste salvo cita. Os dois antigos eram de ataque à distância. */
export function periciaAtual(id: string): string;
export function periciaAtual(id: string | null): string | null;
export function periciaAtual(id: string | null): string | null {
  return id === "balistica" || id === "precisao" ? "pontaria" : id;
}

/** Qual Perícia antiga vira qual, pelos valores finais da ficha. */
export function trocaDaFicha(valores: Valores): Troca {
  return (valores.precisao ?? 0) > (valores.balistica ?? 0) ? PRECISAO_NA_FRENTE : BALISTICA_NA_FRENTE;
}

/** Troca as chaves antigas pelas novas. Se a nova já existe, ela vale e a antiga some. */
export function trocarPericias<T extends number | undefined>(pericias: Readonly<Record<string, T>>, troca: Troca): Record<string, T> {
  const novo: Record<string, T> = {};
  for (const [id, valor] of Object.entries(pericias)) {
    const destino = id === "balistica" || id === "precisao" ? troca[id] : id;
    if (destino === id || !(destino in pericias)) novo[destino] = valor;
  }
  return novo;
}

/** `escolhas_por_ranking` guarda os pontos de cada avanço: segue a mesma troca da ficha. */
export function trocarNaProgressao(progressao: unknown, troca: Troca): unknown {
  if (!objeto(progressao) || !objeto(progressao.escolhas_por_ranking)) return progressao;
  return {
    ...progressao,
    escolhas_por_ranking: Object.fromEntries(Object.entries(progressao.escolhas_por_ranking).map(([ranking, escolha]) =>
      [ranking, objeto(escolha) && objeto(escolha.pericias) ? { ...escolha, pericias: trocarPericias(escolha.pericias as Record<string, number>, troca) } : escolha])),
  };
}

/** Perícia escolhida para cada aliado no Briefing da Âncora. */
export function trocarNoBriefing(metadados: Record<string, unknown>): Record<string, unknown> {
  const classe = metadados.classe_v12, ancora = objeto(classe) ? classe.ancora : null, escolhas = objeto(ancora) ? ancora.selections : null;
  if (!objeto(classe) || !objeto(ancora) || !objeto(escolhas)) return metadados;
  const selections = Object.fromEntries(Object.entries(escolhas).map(([k, v]) => [k, k.startsWith("briefing-") && typeof v === "string" ? periciaAtual(v) : v]));
  return { ...metadados, classe_v12: { ...classe, ancora: { ...ancora, selections } } };
}
