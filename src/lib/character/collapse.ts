/**
 * Colapso (livro, cap. 13).
 *
 * PV em 0 deixa Morrendo; PE em −⌈máximo/2⌉ deixa Delirando. No fim de cada
 * rodada, a partir da seguinte à do Colapso, 1d10 + Corpo (ou Mente): menos
 * de 8 enche um dos três segmentos, e o mesmo faz qualquer dano da mesma
 * dimensão. No terceiro a pessoa fica Inconsciente e só um 10 no dado evita a
 * morte (ou o coma). Os dois Colapsos podem correr juntos.
 *
 * Módulo puro, com RNG injetável. As Condições do Colapso são derivadas do
 * marcador por `sincronizarCondicoesDoColapso`: ninguém as põe ou tira à mão.
 */

import type { ActiveCondition, Character, ColapsoDaFicha } from "./types";

export type TipoDeColapso = "pv" | "pe";

export const MAX_COLLAPSE_SEGMENTS = 3;
/** 1d10 + Atributo: 8 ou mais segura o marcador. */
export const CD_DO_COLAPSO = 8;
export const LADOS_DO_COLAPSO = 10;
/** Com o marcador cheio, só este número no dado. */
export const DADO_DO_ULTIMO_TESTE = 10;
/** Quem já caiu desde o último descanso longo começa com até tantos segmentos. */
export const MAX_SEGMENTOS_AO_CAIR_DE_NOVO = 2;

export const ATRIBUTO_DO_COLAPSO: Record<TipoDeColapso, "corpo" | "mente"> = { pv: "corpo", pe: "mente" };
export const CONDICAO_DO_COLAPSO: Record<TipoDeColapso, "morrendo" | "delirando"> = { pv: "morrendo", pe: "delirando" };
/** Para magias, características e equipamentos, as três contam como Inconsciente. */
export const CONTAM_COMO_INCONSCIENTE: readonly string[] = ["inconsciente", "morrendo", "delirando"];

const ATRIBUTO_POR_EXTENSO: Record<TipoDeColapso, string> = { pv: "Corpo", pe: "Mente" };
const CONDICAO_POR_EXTENSO: Record<TipoDeColapso, string> = { pv: "Morrendo", pe: "Delirando" };
const ORIGEM: Record<TipoDeColapso, string> = { pv: "Colapso físico", pe: "Colapso mental" };

// ── Os Colapsos da ficha ────────────────────────────────────────────

/** Ainda corre, ou acabou em morte ou coma. */
const vale = (q: ColapsoDaFicha | null | undefined): q is ColapsoDaFicha => !!q && (q.ativo || !!q.desfecho);
const osDois = (c: Pick<Character, "colapso" | "colapso_simultaneo">) => [c.colapso, c.colapso_simultaneo];

/** Os que estão correndo, o físico primeiro. */
export function colapsosAtivos(c: Pick<Character, "colapso" | "colapso_simultaneo">): (ColapsoDaFicha & { tipo: TipoDeColapso })[] {
  return osDois(c).filter((q): q is ColapsoDaFicha & { tipo: TipoDeColapso } => !!q?.ativo && !!q.tipo);
}
export const colapsoAtivo = (c: Pick<Character, "colapso" | "colapso_simultaneo">, tipo: TipoDeColapso) => colapsosAtivos(c).find((q) => q.tipo === tipo) ?? null;

/** Guarda os Colapsos: com os dois valendo, o físico fica em `colapso`. Sem nenhum, `ultimo` conta como acabou. */
function comColapsos(c: Character, lista: readonly ColapsoDaFicha[], ultimo?: ColapsoDaFicha): Character {
  const { colapso: _a, colapso_simultaneo: _b, ...resto } = c;
  const valem = lista.filter(vale).sort((a, b) => Number(a.tipo === "pe") - Number(b.tipo === "pe"));
  // Morto, o delírio não importa mais.
  const [primeiro, segundo] = valem[0]?.desfecho === "morte" ? [valem[0]] : valem;
  const principal = primeiro ?? ultimo;
  return { ...resto, ...(principal ? { colapso: principal } : {}), ...(segundo ? { colapso_simultaneo: segundo } : {}) } as Character;
}
function trocar(c: Character, tipo: TipoDeColapso, novo: ColapsoDaFicha): Character {
  return comColapsos(c, [...osDois(c).filter((q): q is ColapsoDaFicha => vale(q) && q.tipo !== tipo), novo], novo);
}

// ── Condições ───────────────────────────────────────────────────────

/** Vem do marcador: sai com ele, não à mão. */
export const condicaoDoColapso = (x: { conditionId?: string | null; origem?: string | null; ativa?: boolean }) => x.ativa !== false && CONTAM_COMO_INCONSCIENTE.includes(x.conditionId ?? "") && (x.origem ?? "").startsWith("Colapso");

/** Deixa as Condições da ficha como o marcador manda. Devolve o MESMO objeto quando já estão. */
export function sincronizarCondicoesDoColapso(c: Character, nowIso?: string): Character {
  const lista = c.condicoes_ativas ?? [], pede = new Map<string, ColapsoDaFicha>();
  for (const q of osDois(c)) {
    if (!vale(q) || !q.tipo) continue;
    if (q.ativo) pede.set(CONDICAO_DO_COLAPSO[q.tipo], q);
    if (q.desfecho || q.segmentos >= MAX_COLLAPSE_SEGMENTS) pede.set("inconsciente", q);
  }
  const sobra = lista.filter((x) => condicaoDoColapso(x) && !pede.has(x.conditionId!));
  const falta = [...pede].filter(([slug]) => !lista.some((x) => x.ativa !== false && x.conditionId === slug));
  if (!sobra.length && !falta.length) return c;
  return {
    ...c,
    condicoes_ativas: [
      ...lista.map((x) => (sobra.includes(x) ? { ...x, ativa: false, removidaEm: nowIso ?? c.colapso?.encerradoEm ?? null } : x)),
      ...falta.map(([slug, q]): ActiveCondition => ({
        // Id fixo: ler a mesma ficha duas vezes dá a mesma condição.
        id: `colapso:${slug}:${q.iniciadoEm ?? ""}`, conditionId: slug, nome: slug === "inconsciente" ? "Inconsciente" : CONDICAO_POR_EXTENSO[q.tipo!],
        origem: ORIGEM[q.tipo!], duracao: "Enquanto o Colapso durar", aplicadaEm: q.iniciadoEm ?? nowIso ?? "", removidaEm: null, ativa: true,
      })),
    ],
  };
}

/** Quem cai fica Caído, e continua Caído depois de voltar. */
function comCaido(c: Character, tipo: TipoDeColapso, nowIso: string): Character {
  if ((c.condicoes_ativas ?? []).some((x) => x.ativa !== false && x.conditionId === "caido")) return c;
  return { ...c, condicoes_ativas: [...(c.condicoes_ativas ?? []), { id: `caido:${tipo}:${nowIso}`, conditionId: "caido", nome: "Caído", origem: "Queda no Colapso", aplicadaEm: nowIso, removidaEm: null, ativa: true }] };
}

// ── Começo e fim ────────────────────────────────────────────────────

export interface ResourceSnapshot {
  pv: number;
  pe: number;
}

export interface CollapseDetectionResult {
  character: Character;
  started: boolean;
  ended: boolean;
  tipo: TipoDeColapso | null;
  warnings: string[];
}

function comecar(c: Character, tipo: TipoDeColapso, nowIso: string): Character {
  const antes = c.colapsos_desde_descanso?.[tipo] ?? 0;
  const novo: ColapsoDaFicha = {
    ativo: true, tipo, segmentos: Math.min(MAX_SEGMENTOS_AO_CAIR_DE_NOVO, antes), estabilizado: false, recente: true,
    iniciadoEm: nowIso, encerradoEm: null, cicatrizPendente: false, ultimoEvento: `iniciado_${tipo}`,
  };
  const caiu = { ...trocar(c, tipo, novo), colapsos_desde_descanso: { ...c.colapsos_desde_descanso, [tipo]: antes + 1 } };
  return sincronizarCondicoesDoColapso(tipo === "pv" ? comCaido(caiu, tipo, nowIso) : caiu, nowIso);
}

function encerrar(c: Character, tipo: TipoDeColapso, nowIso: string): Character {
  const q = colapsoAtivo(c, tipo);
  if (!q) return c;
  const { recente: _r, ...resto } = q;
  return sincronizarCondicoesDoColapso(trocar(c, tipo, { ...resto, ativo: false, encerradoEm: nowIso, cicatrizPendente: true, ultimoEvento: "encerrado_cura" }), nowIso);
}

/**
 * Compara PV e PE de antes e depois de uma mudança: cruzar o limite começa o
 * Colapso daquele tipo; voltar para cima dele encerra.
 */
export function detectCollapseOnResourceChange(
  character: Character,
  before: ResourceSnapshot,
  after: ResourceSnapshot,
  nowIso: string,
  /** Onde o PE derruba: −⌈pe_max/2⌉. Quem só mexe em PV pode omitir. */
  pisoPe = 0,
): CollapseDetectionResult {
  let c = character, started = false, ended = false, tipo: TipoDeColapso | null = null;
  for (const [t, limite] of [["pv", 0], ["pe", pisoPe]] as const) {
    if (colapsoAtivo(c, t)) {
      if (after[t] > limite && after[t] > before[t]) { c = encerrar(c, t, nowIso); ended = true; tipo = t; }
    } else if (before[t] > limite && after[t] <= limite) {
      c = comecar(c, t, nowIso); started = true; tipo = t;
    }
  }
  return { character: c, started, ended, tipo, warnings: [] };
}

export interface AdvanceSegmentResult {
  character: Character;
  segmentos: number;
  thirdSegmentReached: boolean;
  warnings: string[];
}

/** Enche mais um segmento, até 3. */
export function advanceCollapseSegment(character: Character, reason: string, nowIso: string, tipo?: TipoDeColapso): AdvanceSegmentResult {
  const q = tipo ? colapsoAtivo(character, tipo) : colapsosAtivos(character)[0];
  if (!q) return { character, segmentos: character.colapso?.segmentos ?? 0, thirdSegmentReached: false, warnings: ["Nenhum Colapso ativo: nada avançado."] };
  const segmentos = Math.min(MAX_COLLAPSE_SEGMENTS, q.segmentos + 1), thirdSegmentReached = segmentos >= MAX_COLLAPSE_SEGMENTS;
  const mudado = trocar(character, q.tipo, { ...q, segmentos, ultimoEvento: `avancado:${reason}` });
  return { character: sincronizarCondicoesDoColapso(thirdSegmentReached ? comCaido(mudado, q.tipo, nowIso) : mudado, nowIso), segmentos, thirdSegmentReached, warnings: [] };
}

/** O Kit de Estabilização para o marcador; as Condições continuam. */
export function stabilizeCollapse(character: Character, _nowIso: string, tipo?: TipoDeColapso): Character {
  const q = tipo ? colapsoAtivo(character, tipo) : colapsosAtivos(character).find((x) => !x.estabilizado);
  return q ? trocar(character, q.tipo, { ...q, estabilizado: true, ultimoEvento: "estabilizado" }) : character;
}

/** Desfaz a estabilização posta por engano. */
export function resumeCollapse(character: Character, tipo?: TipoDeColapso): Character {
  const q = colapsosAtivos(character).find((x) => x.estabilizado && (!tipo || x.tipo === tipo));
  return q ? trocar(character, q.tipo, { ...q, estabilizado: false, ultimoEvento: "retomado" }) : character;
}

/** Recuperou o que faltava. */
export function endCollapseByHealing(character: Character, nowIso: string, tipo?: TipoDeColapso): Character {
  const t = tipo ?? colapsosAtivos(character)[0]?.tipo;
  return t ? encerrar(character, t, nowIso) : character;
}

/** Acerta o marcador à mão, ou com o que a mesa rolou. Tirar o desfecho reabre o Colapso. */
export function comMarcador(character: Character, tipo: TipoDeColapso, x: { segmentos: number; estabilizado: boolean; desfecho: "morte" | "coma" | null }, nowIso: string): Character {
  const q = osDois(character).find((y) => vale(y) && y.tipo === tipo);
  if (!q) return character;
  const { recente: _r, ...resto } = q, segmentos = Math.max(0, Math.min(MAX_COLLAPSE_SEGMENTS, x.segmentos));
  const novo = trocar(character, tipo, {
    ...resto, ativo: !x.desfecho, segmentos, estabilizado: x.estabilizado, desfecho: x.desfecho, encerradoEm: x.desfecho ? nowIso : null,
    ultimoEvento: x.desfecho ? `desfecho_${x.desfecho}` : x.estabilizado ? "estabilizado" : "ajustado",
  });
  return sincronizarCondicoesDoColapso(segmentos >= MAX_COLLAPSE_SEGMENTS && q.segmentos < segmentos ? comCaido(novo, tipo, nowIso) : novo, nowIso);
}

/** Retorno narrativamente confirmado depois de morte/coma; nunca é chamado só porque um número mudou. */
export function confirmReturnAfterCollapseOutcome(character: Character, nowIso: string): Character {
  const q = osDois(character).find((x) => x?.desfecho);
  if (!q?.tipo) return character;
  return sincronizarCondicoesDoColapso(trocar(character, q.tipo, { ...q, ativo: false, desfecho: null, encerradoEm: nowIso, cicatrizPendente: true, ultimoEvento: "retorno_confirmado" }), nowIso);
}

/** O descanso longo zera a conta de quantas vezes a pessoa já caiu. */
export function zerarColapsosDoDescanso(character: Character): Character {
  if (!character.colapsos_desde_descanso) return character;
  const { colapsos_desde_descanso: _c, ...resto } = character;
  return resto as Character;
}

/** A rodada em que o Colapso começou já acabou: no fim da próxima há teste. */
export function passarRodadaDoColapso(character: Character): Character {
  return colapsosAtivos(character).filter((q) => q.recente).reduce((c, { recente: _r, ...q }) => trocar(c, q.tipo, q), character);
}

/** Dano da mesma dimensão em quem já caiu: mais um segmento. Depois do kit, é um novo Colapso. */
export function danoEmQuemColapsou(character: Character, tipo: TipoDeColapso, nowIso: string): { character: Character; novo: boolean } {
  const q = colapsoAtivo(character, tipo);
  if (!q) return { character, novo: false };
  return q.estabilizado ? { character: comecar(character, tipo, nowIso), novo: true } : { character: advanceCollapseSegment(character, "dano", nowIso, tipo).character, novo: false };
}

// ── Testes ──────────────────────────────────────────────────────────

export type CollapseEndRoundOutcome =
  | "no_collapse"
  | "stabilized"
  /** Começou nesta rodada: ainda não testa. */
  | "too_early"
  | "maintained"
  | "advanced"
  /** 10 no dado: mais uma rodada. */
  | "third_segment_survived"
  | "death"
  | "coma";

export interface CollapseEndRoundTableLog {
  type: string;
  payload: Record<string, unknown>;
}

export interface CollapseEndRoundResult {
  character: Character;
  outcome: CollapseEndRoundOutcome;
  tipo: TipoDeColapso | null;
  atributo?: string;
  /** As faces roladas, na ordem. */
  rollDados?: number[];
  rollTotal?: number;
  threshold?: number;
  segmentosBefore: number;
  segmentosAfter: number;
  logs: string[];
  tableLogs: CollapseEndRoundTableLog[];
  warnings: string[];
}

interface Rolagem { round: number; scene: number; nowIso: string; rolar: () => number }

/** O último teste: só o 10 no dado, sem somar nada. */
function ultimoTeste(character: Character, tipo: TipoDeColapso, x: Rolagem): CollapseEndRoundResult {
  const q = colapsoAtivo(character, tipo)!, dado = x.rolar(), passou = dado === DADO_DO_ULTIMO_TESTE, atributo = ATRIBUTO_DO_COLAPSO[tipo];
  const base = { tipo, atributo, rollDados: [dado], rollTotal: dado, threshold: DADO_DO_ULTIMO_TESTE, segmentosBefore: q.segmentos, segmentosAfter: q.segmentos, warnings: [] as string[] };
  const payload = { tipo, atributo, rollTotal: dado, threshold: DADO_DO_ULTIMO_TESTE, segmentos: q.segmentos, round: x.round, scene: x.scene };
  if (passou) return {
    ...base, character: trocar(character, tipo, { ...q, ultimoEvento: "terceiro_segmento_mantido" }), outcome: "third_segment_survived",
    logs: [`${ORIGEM[tipo]}: último teste, 10 no dado. Resiste mais uma rodada.`], tableLogs: [{ type: "collapse_third_segment_test", payload: { ...payload, result: "survived" } }],
  };
  const desfecho = tipo === "pv" ? "morte" as const : "coma" as const;
  const fim = trocar(character, tipo, { ...q, ativo: false, desfecho, encerradoEm: x.nowIso, ultimoEvento: `desfecho_${desfecho}` });
  return {
    ...base, character: sincronizarCondicoesDoColapso(fim, x.nowIso), outcome: tipo === "pv" ? "death" : "coma",
    logs: [`${ORIGEM[tipo]}: último teste, ${dado} no dado. ${tipo === "pv" ? "Morte" : "Coma profundo"}.`], tableLogs: [{ type: "collapse_outcome", payload: { ...payload, desfecho } }],
  };
}

function testar(character: Character, tipo: TipoDeColapso, manual: boolean, x: Rolagem): CollapseEndRoundResult {
  const q = colapsoAtivo(character, tipo)!, antes = q.segmentos, atributo = ATRIBUTO_DO_COLAPSO[tipo];
  const base = { character, tipo, segmentosBefore: antes, segmentosAfter: antes, logs: [] as string[], tableLogs: [] as CollapseEndRoundTableLog[], warnings: [] as string[] };
  if (q.estabilizado) return { ...base, outcome: "stabilized" };
  if (q.recente && !manual) return { ...base, character: passarRodadaDoColapso(character), outcome: "too_early" };
  if (antes >= MAX_COLLAPSE_SEGMENTS) return ultimoTeste(character, tipo, x);

  const dado = x.rolar(), total = dado + Math.trunc(character.atributos?.[atributo] ?? 0), passou = total >= CD_DO_COLAPSO;
  const { recente: _r, ...corrido } = q, sem = trocar(character, tipo, { ...corrido, ultimoEvento: "fim_rodada_mantido" });
  const avanco = passou ? null : advanceCollapseSegment(sem, "teste", x.nowIso, tipo), segmentos = avanco?.segmentos ?? antes;
  const r: CollapseEndRoundResult = {
    ...base, character: avanco?.character ?? sem, outcome: passou ? "maintained" : "advanced", atributo, rollDados: [dado], rollTotal: total, threshold: CD_DO_COLAPSO, segmentosAfter: segmentos,
    logs: [`${ORIGEM[tipo]}: teste de ${ATRIBUTO_POR_EXTENSO[tipo]}, ${total}. ${passou ? `Marcador em ${antes} de ${MAX_COLLAPSE_SEGMENTS}` : `O marcador vai a ${segmentos} de ${MAX_COLLAPSE_SEGMENTS}`}.`],
    tableLogs: [{ type: "collapse_end_round_test", payload: { tipo, atributo, rollTotal: total, threshold: CD_DO_COLAPSO, result: passou ? "maintained" : "advanced", segmentos, round: x.round, scene: x.scene } }],
  };
  // O último teste é na hora; quem rola à mão joga o próximo dado.
  if (!avanco?.thirdSegmentReached || manual) return r;
  const fim = ultimoTeste(r.character, tipo, x);
  return { ...fim, rollDados: [dado, ...fim.rollDados!], segmentosBefore: antes, logs: [...r.logs, ...fim.logs], tableLogs: [...r.tableLogs, ...fim.tableLogs] };
}

const GRAVIDADE: readonly CollapseEndRoundOutcome[] = ["no_collapse", "too_early", "stabilized", "maintained", "advanced", "third_segment_survived", "coma", "death"];

/**
 * O fim da rodada de quem está em Colapso: um teste para cada um que corre.
 * `manual`: a pessoa pediu o teste, então ele vale já, e o último teste fica
 * para a próxima rolagem. `dados`: as faces que a mesa já viu cair.
 */
export function resolveCollapseEndRound(params: {
  character: Character;
  round: number;
  scene: number;
  nowIso: string;
  rng?: () => number;
  dados?: number[];
  tipo?: TipoDeColapso;
  manual?: boolean;
}): CollapseEndRoundResult {
  const rng = params.rng ?? Math.random, faces = [...(params.dados ?? [])];
  const x: Rolagem = { round: params.round, scene: params.scene, nowIso: params.nowIso, rolar: () => faces.shift() ?? 1 + Math.floor(rng() * LADOS_DO_COLAPSO) };
  const parado = params.character.colapso?.segmentos ?? 0;
  let r: CollapseEndRoundResult = { character: params.character, outcome: "no_collapse", tipo: params.character.colapso?.tipo ?? null, segmentosBefore: parado, segmentosAfter: parado, logs: [], tableLogs: [], warnings: [] };
  for (const { tipo } of colapsosAtivos(params.character)) {
    if ((params.tipo && params.tipo !== tipo) || !colapsoAtivo(r.character, tipo)) continue;
    const novo = testar(r.character, tipo, params.manual === true, x), maior = GRAVIDADE.indexOf(novo.outcome) >= GRAVIDADE.indexOf(r.outcome) ? novo : r;
    r = { ...maior, character: novo.character, logs: [...r.logs, ...novo.logs], tableLogs: [...r.tableLogs, ...novo.tableLogs], warnings: [...r.warnings, ...novo.warnings] };
  }
  return r;
}

export type CollapseAdditionalDamageOutcome =
  | "not_collapsed"
  | "no_damage"
  /** Estava estabilizado: o marcador recomeça. */
  | "new_collapse"
  | "advanced"
  | "third_segment_survived"
  | "death"
  | "coma";

export interface CollapseAdditionalDamageResult {
  character: Character;
  outcome: CollapseAdditionalDamageOutcome;
  segmentosBefore: number;
  segmentosAfter: number;
  logs: string[];
  tableLogs: CollapseEndRoundTableLog[];
  warnings: string[];
}

/**
 * Dano que chega a quem já está em Colapso naquele recurso. `damageAmount` é o
 * dano do golpe, porque o PV não desce de 0. Se encher o marcador, o último
 * teste é na hora.
 */
export function resolveCollapseAdditionalDamage(params: {
  character: Character;
  resource: TipoDeColapso;
  damageAmount: number;
  /** Foi este mesmo dano que derrubou. */
  collapseJustStarted?: boolean;
  round?: number;
  scene?: number;
  nowIso: string;
  rng?: () => number;
}): CollapseAdditionalDamageResult {
  const { character, resource, damageAmount, nowIso } = params, rng = params.rng ?? Math.random, round = params.round ?? 0, scene = params.scene ?? 0;
  const q = colapsoAtivo(character, resource), antes = q?.segmentos ?? 0;
  const base = { character, segmentosBefore: antes, segmentosAfter: antes, logs: [] as string[], tableLogs: [] as CollapseEndRoundTableLog[], warnings: [] as string[] };
  if (damageAmount <= 0) return { ...base, outcome: "no_damage" };
  if (!q || params.collapseJustStarted) return { ...base, outcome: "not_collapsed" };

  const golpe = danoEmQuemColapsou(character, resource, nowIso), segmentos = colapsoAtivo(golpe.character, resource)!.segmentos;
  const r: CollapseAdditionalDamageResult = {
    ...base, character: golpe.character, outcome: golpe.novo ? "new_collapse" : "advanced", segmentosAfter: segmentos,
    logs: [golpe.novo ? `${ORIGEM[resource]}: dano depois de estabilizar. Novo marcador, em ${segmentos} de ${MAX_COLLAPSE_SEGMENTS}.` : `${ORIGEM[resource]}: dano adicional. O marcador vai a ${segmentos} de ${MAX_COLLAPSE_SEGMENTS}.`],
    tableLogs: [{ type: "collapse_additional_damage_advance", payload: { tipo: resource, damageAmount, segmentos, round, scene } }],
  };
  if (golpe.novo || segmentos < MAX_COLLAPSE_SEGMENTS) return r;
  const fim = ultimoTeste(golpe.character, resource, { round, scene, nowIso, rolar: () => 1 + Math.floor(rng() * LADOS_DO_COLAPSO) });
  return { ...r, character: fim.character, outcome: fim.outcome as "third_segment_survived" | "death" | "coma", logs: [...r.logs, ...fim.logs], tableLogs: [...r.tableLogs, ...fim.tableLogs] };
}
