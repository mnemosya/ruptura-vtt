/** Ponto de Interesse da cena (capítulo 18, Investigação). */
export interface PontoDeInteresse {
  id: string; sceneId: string; nome: string;
  /** Axial fracionário: o ponto fica onde o narrador clicou, fora da grade. */
  q: number; r: number;
  /** Escondido só o narrador vê. */
  visivel: boolean;
  /** Nome do ícone escolhido pelo narrador; nulo é o pino padrão. */
  icone: string | null;
  /** O narrador deixou Arrombar disponível aqui. Não depende do Desafio de Acesso. */
  arrombavel: boolean;
  /** Só o narrador lê o nome; para o jogador ele chega vazio. */
  nomeEscondido: boolean; revision: number;
}

export type AcaoNoPonto = "investigar" | "preservar" | "auxiliar";
/** Ações de Investigação feitas num ponto, com o custo do capítulo 18. */
export const ACOES_NO_PONTO: readonly { id: AcaoNoPonto; nome: string; pa: number }[] = [
  { id: "investigar", nome: "Investigar", pa: 1 },
  { id: "preservar", nome: "Preservar", pa: 1 },
  { id: "auxiliar", nome: "Auxiliar", pa: 1 },
];

export const NOME_DO_PONTO_MAX = 80;
export const nomeDoPontoValido = (nome: unknown): nome is string =>
  typeof nome === "string" && nome.trim().length >= 1 && nome.trim().length <= NOME_DO_PONTO_MAX;
export const lugarDoPontoValido = (q: unknown, r: unknown) =>
  typeof q === "number" && typeof r === "number" && Number.isFinite(q) && Number.isFinite(r) && Math.abs(q) <= 10000 && Math.abs(r) <= 10000;
