/**
 * AJUSTES DA CAMPANHA — o que o narrador decide em Configurações da mesa.
 *
 * O banco guarda só o que foi mudado (`campaigns.ajustes`, um objeto).
 * O padrão de cada ajuste é o comportamento que a mesa já tinha antes de
 * a janela existir: campanha antiga não muda sozinha.
 */

export interface AjustesDaCampanha {
  /** Quem cria personagem jogador. PN é sempre do narrador. */
  quemCria: "narrador" | "todos";
  /** Quem sobe o ranking de um personagem. */
  subidaDeRanking: "narrador" | "jogador";
  /** Jogadores trazem cópia de personagem de outra campanha. */
  aceitaTrazidos: boolean;
  /** Com o narrador fora, os jogadores não agem no mapa. */
  pausarSemNarrador: boolean;
  /** PN novo entra no mapa com a barra de PV à vista dos jogadores. */
  pvDosPnAVista: boolean;
  /** As rolagens do narrador já começam marcadas como só dele. */
  rolagensEscondidas: boolean;
  /** Ataque e teste de jogador esperam o narrador liberar. */
  liberarUmAUm: boolean;
  /** Jogadores abrem o Mercado e compram. */
  mercadoAberto: boolean;
  /** O Chat Log mostra também as sessões anteriores. */
  guardarChat: boolean;
  /** Em combate, o jogador ainda move o token depois de encerrar o turno na rodada. */
  moverForaDoTurno: boolean;
  /** Jogadores usam a régua. */
  medir: boolean;
  /** Jogadores marcam no mapa. */
  marcar: boolean;
}

export const AJUSTES_PADRAO: AjustesDaCampanha = {
  quemCria: "todos",
  subidaDeRanking: "jogador",
  aceitaTrazidos: true,
  pausarSemNarrador: false,
  pvDosPnAVista: false,
  rolagensEscondidas: false,
  liberarUmAUm: false,
  mercadoAberto: true,
  guardarChat: true,
  moverForaDoTurno: true,
  medir: true,
  marcar: true,
};

export type ChaveDeAjuste = keyof AjustesDaCampanha;

const ESCOLHAS: { [K in ChaveDeAjuste]?: readonly AjustesDaCampanha[K][] } = {
  quemCria: ["narrador", "todos"],
  subidaDeRanking: ["narrador", "jogador"],
};

/** O valor, se for válido para a chave; senão `undefined`. */
export function ajusteValido<K extends ChaveDeAjuste>(chave: K, valor: unknown): AjustesDaCampanha[K] | undefined {
  if (!(chave in AJUSTES_PADRAO)) return undefined;
  const escolhas = ESCOLHAS[chave] as readonly unknown[] | undefined;
  if (escolhas) return escolhas.includes(valor) ? (valor as AjustesDaCampanha[K]) : undefined;
  return typeof valor === "boolean" ? (valor as AjustesDaCampanha[K]) : undefined;
}

/** Os ajustes completos: o padrão, com o que o banco trouxer de válido por cima. */
export function lerAjustes(bruto: unknown): AjustesDaCampanha {
  const ajustes: AjustesDaCampanha = { ...AJUSTES_PADRAO };
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return ajustes;
  for (const chave of Object.keys(AJUSTES_PADRAO) as ChaveDeAjuste[]) {
    const valor = ajusteValido(chave, (bruto as Record<string, unknown>)[chave]);
    if (valor !== undefined) (ajustes as unknown as Record<string, unknown>)[chave] = valor;
  }
  return ajustes;
}

/** Só as chaves válidas de um pedido de mudança. */
export function limparMudanca(mudanca: unknown): Partial<AjustesDaCampanha> {
  const limpa: Record<string, unknown> = {};
  if (!mudanca || typeof mudanca !== "object" || Array.isArray(mudanca)) return limpa;
  for (const [chave, valor] of Object.entries(mudanca as Record<string, unknown>)) {
    const ok = ajusteValido(chave as ChaveDeAjuste, valor);
    if (ok !== undefined) limpa[chave] = ok;
  }
  return limpa;
}

const ORDEM_DOS_RANKINGS = ["F", "E", "D", "C", "B", "A", "S", "S+"];

/** O ranking do personagem ainda está abaixo do ranking inicial da campanha. */
export function abaixoDoRanking(ranking: string, inicial: string): boolean {
  return ORDEM_DOS_RANKINGS.indexOf(ranking) < ORDEM_DOS_RANKINGS.indexOf(inicial);
}
