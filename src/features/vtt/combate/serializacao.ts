/**
 * `EstadoTrilha` ⇄ o `jsonb` de `vtt_turn_tracks`.
 *
 * O que volta do banco é `unknown`: pode ter vindo de outra janela, de
 * uma mensagem do tempo real ou de um combate gravado antes de o formato
 * mudar. Campo que faltar ganha o padrão; id, lado ou PA ilegível
 * invalida o combate inteiro (meio elenco mentiria na mesa).
 */

import { estadoDeJson, resultadoDeJson } from "./estado";
import { efeitoDeJson, type Efeito } from "./efeitos";
import { DEFESAS_PREFERIDAS, DESLOC_PADRAO, type DefesaPreferida, type EstadoTrilha, type Janela, type Lado, type ModoCena, type Participante } from "./modelo";

const LADOS: readonly string[] = ["pj", "pn"];
const JANELAS: readonly string[] = ["rapidos", "lentos"];

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const umDe = <T extends string>(v: unknown, valores: readonly string[]): T | null => (typeof v === "string" && valores.includes(v) ? (v as T) : null);

/** `agindoId`: nos combates gravados antes, só ele dizia de quem era o turno aberto. */
export function participanteDeJson(bruto: unknown, agindoId: string | null = null): Participante | null {
  if (!ehObjeto(bruto)) return null;
  const id = texto(bruto.id), lado = umDe<Lado>(bruto.lado, LADOS);
  const paTotal = inteiro(bruto.paTotal), paGasto = inteiro(bruto.paGasto);
  if (!id || !lado || paTotal === null || paGasto === null) return null;
  const m = bruto.mov;
  return {
    id, lado, paTotal, paGasto,
    nome: typeof bruto.nome === "string" ? bruto.nome : id,
    agiuEm: (Array.isArray(bruto.agiuEm) ? bruto.agiuEm : []).filter((j): j is Janela => JANELAS.includes(j)),
    fragmentouEm: umDe<Janela>(bruto.fragmentouEm, JANELAS),
    reabre: bruto.reabre === true,
    encerrou: bruto.encerrou === true,
    incapaz: ehObjeto(bruto.incapaz) ? { motivo: texto(bruto.incapaz.motivo) ?? "Incapaz de agir" } : null,
    aberto: typeof bruto.aberto === "boolean" ? bruto.aberto : id === agindoId,
    reacoesTotal: inteiro(bruto.reacoesTotal) ?? 1,
    reacoesGastas: inteiro(bruto.reacoesGastas) ?? 0,
    defesaPreferida: umDe<DefesaPreferida>(bruto.defesaPreferida, DEFESAS_PREFERIDAS) ?? "esquivar",
    desloc: inteiro(bruto.desloc) ?? DESLOC_PADRAO,
    mov: ehObjeto(m) ? {
      vezes: inteiro(m.vezes) ?? 0, sobra: inteiro(m.sobra) ?? 0, total: inteiro(m.total) ?? 0, forma: m.forma === "correr" ? "correr" : "andar",
    } : null,
    correu: bruto.correu === true, andou: inteiro(bruto.andou) ?? 0, estado: estadoDeJson(bruto.estado),
  };
}

/** `null` = não sei ler este combate. */
export function trilhaDeJson(bruto: unknown): EstadoTrilha | null {
  if (!ehObjeto(bruto)) return null;
  // "exploracao" era um modo do combate antigo, com os turnos valendo igual.
  const modo = bruto.modo === "exploracao" ? "combate" : umDe<ModoCena>(bruto.modo, ["combate", "emboscada", "tregua"]);
  const janela = umDe<Janela>(bruto.janela, JANELAS), rodada = inteiro(bruto.rodada);
  if (!modo || !janela || !rodada || !Array.isArray(bruto.participantes) || bruto.participantes.length === 0) return null;
  const agindo = texto(bruto.agindoId);
  const participantes: Participante[] = [];
  for (const b of bruto.participantes) {
    const p = participanteDeJson(b, agindo);
    // As jogadas casam por id: repetido faria uma cair em cima da outra.
    if (!p || participantes.some((x) => x.id === p.id)) return null;
    participantes.push(p);
  }
  return {
    modo, rodada, janela, participantes,
    agindoId: participantes.some((p) => p.id === agindo) ? agindo : null,
    ladoSurpresa: modo === "combate" ? null : umDe<Lado>(bruto.ladoSurpresa, LADOS),
    defesaAutomatica: bruto.defesaAutomatica !== false,
    liberacaoAutomatica: bruto.liberacaoAutomatica !== false,
    efeitos: (Array.isArray(bruto.efeitos) ? bruto.efeitos : []).map(efeitoDeJson).filter((e): e is Efeito => !!e),
    fim: Array.isArray(bruto.fim) ? bruto.fim.flatMap(resultadoDeJson) : null,
  };
}

/** Campo a campo: o que vai para o banco é contrato entre versões do VTT. */
export function trilhaParaJson(e: EstadoTrilha): Record<string, unknown> {
  return {
    modo: e.modo, rodada: e.rodada, janela: e.janela, agindoId: e.agindoId, ladoSurpresa: e.ladoSurpresa,
    defesaAutomatica: e.defesaAutomatica, liberacaoAutomatica: e.liberacaoAutomatica,
    participantes: e.participantes.map((p) => ({
      id: p.id, nome: p.nome, lado: p.lado, paTotal: p.paTotal, paGasto: p.paGasto,
      agiuEm: [...p.agiuEm], fragmentouEm: p.fragmentouEm, reabre: p.reabre, encerrou: p.encerrou, incapaz: p.incapaz ? { motivo: p.incapaz.motivo } : null,
      aberto: p.aberto, reacoesTotal: p.reacoesTotal, reacoesGastas: p.reacoesGastas,
      defesaPreferida: p.defesaPreferida, desloc: p.desloc,
      mov: p.mov && { vezes: p.mov.vezes, sobra: p.mov.sobra, total: p.mov.total, forma: p.mov.forma }, correu: p.correu, andou: p.andou, estado: { ...p.estado },
    })),
    efeitos: e.efeitos.map((x) => ({ ...x })), fim: e.fim && e.fim.map((x) => ({ ...x })),
  };
}
