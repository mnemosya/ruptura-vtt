/**
 * Desafio de Acesso — RUPTURA 1.5 (capítulo 19, Acessos e Segurança).
 *
 * Módulo puro. O narrador cria o desafio (Código secreto rolado em
 * segredo, Leitura, Tolerância); o operador gasta uma Ação de Acessar
 * (2 PA) e apresenta combinações — os dados NÃO são rolados, ele escolhe
 * os valores. Cada tentativa recebe a Leitura antes da seguinte.
 *
 *   · cada posição do Código tem o seu dado: "1d4 + 1d6" aceita 1–4 na
 *     primeira e 1–6 na segunda;
 *   · tentativas por ação: perícia 0–1 → 1, 2–3 → 2, 4–5 → 3, +1 por Auxílio;
 *   · terminar a ação sem superar a proteção consome 1 Tolerância (uma
 *     vez por ação, mesmo encerrando antes de usar todas as tentativas);
 *   · Tolerância 0 dispara a Contramedida (uma vez — não repete a cada
 *     ação). Se ela não impede a intervenção, as tentativas continuam.
 *
 * Na mesa, quem confere a combinação é o banco (`vtt_tentar_acesso`): o
 * Código não chega ao navegador do jogador.
 */

export type AccessReadingV12 = "direcional" | "confirmacao";
export type DirectionalFeedbackV12 = "aumentar" | "diminuir" | "correto";

/** Custo da Ação de Acessar, em PA. */
export const ACCESS_ACTION_PA = 2;

export type AccessCountermeasureV12 = "alarme" | "alterar" | "bloquear" | "emperrar" | "sinais" | "outra";

/** Com a Tolerância esgotada, estas Contramedidas impedem novas tentativas. */
export function countermeasureBlocksAccess(contramedida: AccessCountermeasureV12): boolean {
  return contramedida === "emperrar" || contramedida === "bloquear";
}

export interface AccessChallengeV12 {
  /** Faces do dado de cada posição do Código (1d4 + 1d6 → [4, 6]). */
  dados: number[];
  codigo: number[];
  leitura: AccessReadingV12;
  tolerancia: number;
  superado: boolean;
  contramedidaDisparada: boolean;
  /** A Contramedida impede novas tentativas depois de disparada. */
  contramedidaImpede: boolean;
  /** Histórico compartilhável: trocar de operador não reinicia nada. */
  historico: AccessAttemptResultV12[];
}

export interface AccessAttemptResultV12 {
  combinacao: number[];
  /** Direcional: retorno por posição. */
  direcional?: DirectionalFeedbackV12[];
  /** Confirmação: quantas posições estão corretas. */
  corretas?: number;
  superado: boolean;
}

export interface AccessActionStateV12 {
  tentativasRestantes: number;
  encerrada: boolean;
}

/** "3d6" → [6, 6, 6]; "1d4 + 1d6" → [4, 6]. Uma posição por dado, na ordem do Código. */
export function parseAccessCode(codigo: string): number[] {
  const dados = codigo.split("+").flatMap((parte) => {
    const m = /^(\d+)d(\d+)$/i.exec(parte.trim());
    const quantidade = Number(m?.[1]), faces = Number(m?.[2]);
    if (!m || quantidade < 1 || quantidade > 20 || faces < 2) throw new Error(`Código inválido: "${codigo}" (esperado NdX, como 3d6 ou 1d4 + 1d6).`);
    return Array.from({ length: quantidade }, () => faces);
  });
  return dados;
}

/** [4, 6] → "1d4 + 1d6"; dados iguais seguidos se juntam: [6, 6, 6] → "3d6". */
export function formatAccessCode(dados: readonly number[]): string {
  const grupos: [number, number][] = [];
  for (const faces of dados) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo[1] === faces) ultimo[0]++;
    else grupos.push([1, faces]);
  }
  return grupos.map(([n, faces]) => `${n}d${faces}`).join(" + ");
}

/** Rola o Código em segredo: um valor por posição, sem somar. */
export function rollAccessCode(dados: readonly number[], rng: () => number = Math.random): number[] {
  return dados.map((faces) => 1 + Math.floor(rng() * faces));
}

export function createAccessChallengeV12(
  modelo: { codigo: string; leitura: AccessReadingV12; tolerancia: number; contramedida?: AccessCountermeasureV12 },
  rng: () => number = Math.random,
): AccessChallengeV12 {
  const dados = parseAccessCode(modelo.codigo);
  return {
    dados,
    codigo: rollAccessCode(dados, rng),
    leitura: modelo.leitura,
    tolerancia: Math.max(0, Math.trunc(modelo.tolerancia)),
    superado: false,
    contramedidaDisparada: false,
    contramedidaImpede: modelo.contramedida ? countermeasureBlocksAccess(modelo.contramedida) : false,
    historico: [],
  };
}

/** Tentativas por Ação de Acessar a partir do nível da perícia (+ Auxílios aplicáveis). */
export function accessAttemptsPerAction(nivelPericia: number, auxilios = 0): number {
  const n = Math.max(0, Math.trunc(nivelPericia));
  const base = n <= 1 ? 1 : n <= 3 ? 2 : 3;
  return base + Math.max(0, Math.trunc(auxilios));
}

/** Pode iniciar uma Ação de Acessar? Com Tolerância 0, só se a Contramedida não impedir. */
export function canStartAccessAction(desafio: AccessChallengeV12): boolean {
  return !desafio.superado && !(desafio.contramedidaDisparada && desafio.contramedidaImpede);
}

export function startAccessActionV12(desafio: AccessChallengeV12, nivelPericia: number, auxilios = 0): AccessActionStateV12 {
  if (!canStartAccessAction(desafio)) throw new Error("A proteção já foi superada ou a Contramedida impede novas tentativas.");
  return { tentativasRestantes: accessAttemptsPerAction(nivelPericia, auxilios), encerrada: false };
}

/** Direcional, posição a posição: o valor secreto é maior, menor ou este. */
export function readDirectional(codigo: readonly number[], combinacao: readonly number[]): DirectionalFeedbackV12[] {
  return combinacao.map((v, i) => (v === codigo[i] ? "correto" : v < codigo[i] ? "aumentar" : "diminuir"));
}

function lerTentativa(desafio: AccessChallengeV12, combinacao: number[]): AccessAttemptResultV12 {
  const superado = combinacao.every((v, i) => v === desafio.codigo[i]);
  if (desafio.leitura === "direcional") {
    return {
      combinacao,
      superado,
      direcional: readDirectional(desafio.codigo, combinacao),
    };
  }
  return { combinacao, superado, corretas: combinacao.filter((v, i) => v === desafio.codigo[i]).length };
}

/**
 * Apresenta uma combinação dentro da ação em curso. Superar a proteção
 * encerra a ação sem consumir Tolerância; a última tentativa sem sucesso
 * encerra a ação e consome 1 Tolerância.
 */
export function attemptAccessV12(
  desafio: AccessChallengeV12,
  acao: AccessActionStateV12,
  combinacao: number[],
): { desafio: AccessChallengeV12; acao: AccessActionStateV12; resultado: AccessAttemptResultV12 } {
  if (acao.encerrada || acao.tentativasRestantes < 1) throw new Error("A Ação de Acessar já terminou.");
  if (desafio.superado) throw new Error("A proteção já foi superada.");
  if (combinacao.length !== desafio.codigo.length) throw new Error(`A combinação precisa de ${desafio.codigo.length} valores.`);
  const fora = combinacao.findIndex((v, i) => !Number.isInteger(v) || v < 1 || v > desafio.dados[i]);
  if (fora >= 0) throw new Error(`A ${fora + 1}ª posição aceita valores entre 1 e ${desafio.dados[fora]}.`);

  const resultado = lerTentativa(desafio, combinacao);
  let proximo: AccessChallengeV12 = { ...desafio, historico: [...desafio.historico, resultado] };
  let proximaAcao: AccessActionStateV12 = { tentativasRestantes: acao.tentativasRestantes - 1, encerrada: false };
  if (resultado.superado) {
    proximo = { ...proximo, superado: true };
    proximaAcao = { tentativasRestantes: 0, encerrada: true };
  } else if (proximaAcao.tentativasRestantes === 0) {
    const fim = endAccessActionV12(proximo, proximaAcao);
    proximo = fim.desafio;
    proximaAcao = fim.acao;
  }
  return { desafio: proximo, acao: proximaAcao, resultado };
}

/**
 * Encerra a ação (também voluntariamente). Sem superar a proteção,
 * consome 1 Tolerância; ao chegar a 0, marca a Contramedida (uma vez).
 */
export function endAccessActionV12(
  desafio: AccessChallengeV12,
  acao: AccessActionStateV12,
): { desafio: AccessChallengeV12; acao: AccessActionStateV12; contramedida: boolean } {
  if (acao.encerrada) return { desafio, acao, contramedida: false };
  const encerrada: AccessActionStateV12 = { tentativasRestantes: 0, encerrada: true };
  if (desafio.superado) return { desafio, acao: encerrada, contramedida: false };
  const tolerancia = Math.max(0, desafio.tolerancia - 1);
  const contramedida = tolerancia === 0 && !desafio.contramedidaDisparada;
  return {
    desafio: { ...desafio, tolerancia, contramedidaDisparada: desafio.contramedidaDisparada || contramedida },
    acao: encerrada,
    contramedida,
  };
}

/** Arrombamento com Marcador de Progresso: segmentos por resultado do teste. */
export const BREAK_IN_SEGMENTS_V12 = { sucesso_limitado: 1, sucesso_padrao: 2, sucesso_critico: 3, falha: 0 } as const;

export function advanceBreakIn(
  marcador: { preenchidos: number; total: number },
  resultado: keyof typeof BREAK_IN_SEGMENTS_V12,
): { preenchidos: number; total: number; aberto: boolean } {
  const preenchidos = Math.min(marcador.total, marcador.preenchidos + BREAK_IN_SEGMENTS_V12[resultado]);
  return { preenchidos, total: marcador.total, aberto: preenchidos >= marcador.total };
}
