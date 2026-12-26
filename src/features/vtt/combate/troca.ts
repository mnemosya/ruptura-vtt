/**
 * A troca de ataque e defesa: as contas e a leitura do que está gravado.
 * Puro — sem React, sem rede. O servidor (`acoes/trocaActions.ts`) e a faixa
 * na tela usam as MESMAS contas daqui.
 *
 * Cada alvo é um ataque próprio no registro da mesa (`workflowId`); a Rajada
 * em mais de um alvo é um teste só, então os ataques dividem o `grupoId`.
 */

import { resolveMarginBand, type BodyRegion } from "@/lib/character/attack";
import type { TableLogEntry } from "@/lib/table";
import { ajusteDaCobertura, type Grau } from "./cobertura";
import type { Ferimento, Parte, TipoDeFerimento } from "./estado";
import { SEM_REACAO, type DefesaPreferida } from "./modelo";

export type TipoDeDefesa = "esquivar" | "bloquear" | "aparar";
export const NOME_DA_DEFESA: Record<TipoDeDefesa, string> = { esquivar: "Esquivar", bloquear: "Bloquear", aparar: "Aparar" };
export interface Parcela { nome: string; valor: number }

/** Quem não se defende é atingido com a margem contra 9, nunca abaixo de 0. */
const SEM_DEFESA = 9;
/** Correr atrapalha os ataques à distância do mesmo turno (cap. 21). */
const CORREU = -1;
export const PA_DO_ATAQUE = 2;

// ── Contas ──────────────────────────────────────────────────────────

export const somar = (l: readonly Parcela[]) => l.reduce((s, x) => s + x.valor, 0);

/** O que entra no ataque além de Atributo e Perícia, na ordem em que a faixa mostra. */
export function ajustesDoAtaque(a: { corpoACorpo: boolean; correu: boolean; distancia: number; rajada: number; ajuste: number; /** Condições, Postura, Mira e o que mais a pessoa carrega. */ corpo?: readonly Parcela[] }): Parcela[] {
  return [
    { nome: "Correr", valor: a.correu && !a.corpoACorpo ? CORREU : 0 },
    { nome: "Distância", valor: a.distancia },
    { nome: "Rajada", valor: a.rajada },
    ...(a.corpo ?? []),
    { nome: "Ajuste", valor: a.ajuste },
  ].filter((x) => x.valor !== 0);
}

/** O que entra na defesa além de Atributo e Perícia. */
export function ajustesDaDefesa(a: { reacao: boolean; ajuste: number; cobertura?: Grau; escudo?: 0 | 1 | 2; /** Prumo. */ ignoraParcial?: boolean }): Parcela[] {
  return [...ajusteDaCobertura(a.cobertura ?? 0, a.escudo ?? 0, a.ignoraParcial === true), { nome: "Ajuste", valor: a.ajuste }, { nome: "Sem Reação", valor: a.reacao ? 0 : SEM_REACAO }].filter((x) => x.valor !== 0);
}

export interface Desfecho { margem: number; acertou: boolean; bloqueou: boolean; faixa: ReturnType<typeof resolveMarginBand>["band"]; regioes: BodyRegion[] }

/** Empate é de quem ataca, menos no Bloquear com escudo. `defesa: null` = não se defendeu. */
export function desfecho(totalAtaque: number, defesa: { tipo: TipoDeDefesa; total: number } | null): Desfecho {
  const margem = defesa ? totalAtaque - defesa.total : Math.max(0, totalAtaque - SEM_DEFESA);
  const segura = !!defesa && (margem < 0 || (margem === 0 && defesa.tipo === "bloquear"));
  const f = resolveMarginBand(segura ? -1 : margem);
  return { margem, acertou: !segura, bloqueou: segura && defesa!.tipo === "bloquear", faixa: f.band, regioes: f.allowedRegions };
}

/** O menor número no dado que defende. `null` = nem o 10 alcança. */
export function minimoNoDado(totalAtaque: number, tipo: TipoDeDefesa, bonus: number, reacao: boolean): number | null {
  const n = Math.max(1, totalAtaque + (tipo === "bloquear" ? 0 : 1) - bonus - (reacao ? 0 : SEM_REACAO));
  return n > 10 ? null : n;
}

export interface OpcaoDeDefesa { tipo: TipoDeDefesa; parcelas: Parcela[]; bonus: number }

/** Bloquear pede escudo inteiro; Aparar, arma com a propriedade e um golpe corpo a corpo. */
export function defesasPossiveis(quem: { corpo: number; reflexos: number; luta: number; pdDoEscudo: number; armaDeAparar: boolean; incapaz: boolean }, corpoACorpo: boolean): OpcaoDeDefesa[] {
  if (quem.incapaz) return [];
  const op = (tipo: TipoDeDefesa, pericia: string, valor: number): OpcaoDeDefesa =>
    ({ tipo, parcelas: [{ nome: "Corpo", valor: quem.corpo }, { nome: pericia, valor }].filter((x) => x.valor !== 0), bonus: quem.corpo + valor });
  return [
    ...(corpoACorpo && quem.armaDeAparar ? [op("aparar", "Luta", quem.luta)] : []),
    ...(quem.pdDoEscudo > 0 ? [op("bloquear", "Reflexos", quem.reflexos)] : []),
    op("esquivar", "Reflexos", quem.reflexos),
  ];
}

/** O que o PN faz sozinho: a preferida, se ela cabe neste ataque; senão, Esquivar. `null` = quem escolhe é o narrador. */
export function defesaAutomaticaDe(preferida: DefesaPreferida, opcoes: readonly OpcaoDeDefesa[]): OpcaoDeDefesa | null {
  if (preferida === "escolho") return null;
  return opcoes.find((o) => o.tipo === preferida) ?? opcoes.find((o) => o.tipo === "esquivar") ?? null;
}

const FAIXAS: [number, string, string][] = [
  [7, "Sucesso crítico", "#22d3aa"], [3, "Sucesso padrão", "#00d4ff"], [0, "Sucesso limitado", "#ff9c42"],
  [-2, "Falha limitada", "#ff9c42"], [-6, "Falha padrão", "#ff6b7d"], [-Infinity, "Falha crítica", "#ff5f74"],
];
/** O nome e a cor da margem, do lado de quem ataca. */
export function nomeDaMargem(margem: number, bloqueou: boolean): { nome: string; cor: string } {
  if (bloqueou && margem === 0) return { nome: "Bloqueou", cor: "#ff9c42" };
  const [, nome, cor] = FAIXAS.find(([min]) => margem >= min)!;
  return { nome, cor };
}

/** Soma um valor fixo a uma fórmula de dano. */
export function maisNoDano(formula: string, n: number): string {
  if (!n) return formula;
  const f = formula.replace(/\s/g, ""), m = /([+-]\d+)$/.exec(f), total = (m ? Number(m[1]) : 0) + n, base = m ? f.slice(0, m.index) : f;
  return /^\d+$/.test(f) ? String(Number(f) + n) : total ? `${base}${total > 0 ? "+" : ""}${total}` : base;
}

/** Divide os disparos: mexer num alvo tira do outro quando o total passa do que a arma dá. */
export function repartir(atual: Readonly<Record<string, number>>, id: string, quantos: number, maximo: number): Record<string, number> {
  const novo: Record<string, number> = { ...atual, [id]: Math.max(0, Math.min(maximo, Math.trunc(quantos))) };
  let sobra = Object.values(novo).reduce((s, n) => s + n, 0) - maximo;
  for (const outro of Object.keys(novo).filter((k) => k !== id).sort((a, b) => novo[b] - novo[a])) {
    if (sobra <= 0) break;
    const tira = Math.min(sobra, novo[outro]);
    novo[outro] -= tira;
    sobra -= tira;
  }
  return Object.fromEntries(Object.entries(novo).filter(([, n]) => n > 0));
}

// ── Leitura do registro ─────────────────────────────────────────────

export interface Lutador { tokenId: string; characterId: string | null; nome: string; pn: boolean }
export type FaseDaTroca = "sobrecarga" | "defesa" | "regiao" | "dano" | "ferimento" | "fim" | "cancelada";

export interface DefesaFeita {
  /** `null` = não se defendeu. */
  tipo: TipoDeDefesa | null;
  nome: string;
  dado: number | null;
  parcelas: Parcela[];
  total: number | null;
  reacao: boolean;
  /** Quem bloqueou no lugar do alvo. */
  por: Lutador | null;
}
/** Cobertura Total: o ataque não passa, e ninguém rola. */
export const COBERTURA_TOTAL = "Cobertura Total";
/** O que segurou o golpe que errou por pouco. `id: null` = o escudo de quem se defendeu. */
export interface NaCobertura { id: string | null; nome: string }
export interface DanoAplicado {
  final: number;
  mitigado: number;
  protecao: { tipo: "mit" | "pd"; antes: number; depois: number } | null;
  pvAntes: number | null;
  pvDepois: number | null;
  /** Perdeu os últimos PV neste golpe. */
  caiu: boolean;
  desfeito: boolean;
  podeDesfazer: boolean;
}
/** O que soma ou tira do dano do golpe: 1d4, se `n` e `lados` não disserem outra coisa. `mod` já vem com o sinal. */
export interface DadoExtra { nome: string; sinal: 1 | -1; mod: number; efeitoId: string | null; lados?: number; n?: number }
/** Um projétil que não vai em linha reta. */
export interface Quique { ponto: { q: number; r: number }; por: "ricochete" | "cama" }
/** `aberto`: passou no teste e ainda não disse para onde sai. */
export interface Sobressalto { por: Lutador; dado: number; total: number; passou: boolean; aberto: boolean; destino: { q: number; r: number } | null }
export interface Defletir { por: Lutador; dado: number; total: number }
export interface AlvoDaTroca {
  workflowId: string;
  logId: string;
  /** Quem foi atacado, mesmo se outro bloqueou por ele. */
  alvo: Lutador;
  disparos: number;
  danoFormula: string | null;
  fase: FaseDaTroca;
  /** Quem tentou bloquear por ele e não conseguiu. */
  bloqueioFalhou: Lutador | null;
  /** Só na tela do narrador: a defesa automática já rolada. */
  proposta: { tipo: TipoDeDefesa; dado: number; reacao: boolean } | null;
  defesa: DefesaFeita | null;
  margem: number | null;
  acertou: boolean;
  bloqueou: boolean;
  regioes: BodyRegion[];
  regiao: BodyRegion | null;
  /** Rolado, já com o ajuste da margem. */
  dano: number | null;
  /** Dados a mais ou a menos que as magias põem no dano. */
  extras: DadoExtra[];
  sobressalto: Sobressalto | null;
  /** Alguém tentou desviar o projétil e não conseguiu. */
  defletir: Defletir | null;
  tipoDano: string | null;
  /** A arma levava uma dose de Peçonha. */
  toxina: boolean;
  aplicado: DanoAplicado | null;
  /** O golpe foi nela, e não em quem se protegia. */
  naCobertura: NaCobertura | null;
  /** Defender deste golpe pede 2 Reações. */
  duas: boolean;
  /** Dano Massivo: o que ele pode deixar, e o que foi escolhido (`false` = Sem Ferimento). */
  massivo: { parte: Parte; tipos: TipoDeFerimento[] } | null;
  ferimento: Omit<Ferimento, "id"> | false | null;
}
export interface Troca {
  grupoId: string;
  sceneId: string;
  rodada: number | null;
  /** Quando o ataque foi feito e a última mudança, em ms. */
  em: number;
  mudou: number;
  atacante: Lutador;
  arma: string;
  corpoACorpo: boolean;
  /** Bala, flecha ou arma arremessada: o que o Prumo corrige. */
  projetil: boolean;
  quique: Quique | null;
  dado: number;
  parcelas: Parcela[];
  total: number;
  /** O Dado de Sobrecarga rolado junto e o que foi feito dele. */
  sobrecarga: { dado: number; estado: "pendente" | "normal" | "usada" } | null;
  /** O dado que caiu primeiro, quando foi trocado. */
  dadoNormal: number;
  pa: number;
  municao: number;
  alvos: AlvoDaTroca[];
  fase: FaseDaTroca;
}

type P = Record<string, unknown>;
const txt = (p: P, k: string) => (typeof p[k] === "string" && p[k] ? (p[k] as string) : null);
const num = (p: P, k: string) => (typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : null);
function parcelas(v: unknown): Parcela[] {
  return Array.isArray(v) ? v.flatMap((x) => {
    const p = (x ?? {}) as P, nome = txt(p, "nome"), valor = num(p, "valor");
    return nome && valor ? [{ nome, valor }] : [];
  }) : [];
}
function lutador(v: unknown): Lutador | null {
  const p = (v ?? {}) as P, tokenId = txt(p, "tokenId");
  return tokenId ? { tokenId, characterId: txt(p, "characterId"), nome: txt(p, "nome") ?? "—", pn: p.pn === true } : null;
}
const tipoDeDefesa = (v: unknown): TipoDeDefesa | null => (v === "esquivar" || v === "bloquear" || v === "aparar" ? v : null);
const REGIOES: readonly string[] = ["cabeca", "tronco", "bracos", "pernas"];
const ehRegiao = (v: unknown): v is BodyRegion => typeof v === "string" && REGIOES.includes(v);

export const extrasDe = (p: P): DadoExtra[] => (Array.isArray(p.extras) ? p.extras : []).flatMap((x) => {
  const e = (x ?? {}) as P, nome = txt(e, "nome");
  const n = num(e, "n"), lados = num(e, "lados");
  return nome ? [{ nome, sinal: e.sinal === -1 ? -1 as const : 1 as const, mod: num(e, "mod") ?? 0, efeitoId: txt(e, "efeitoId"), ...(lados && lados > 1 ? { lados: Math.trunc(lados) } : {}), ...(n !== null ? { n: Math.max(0, Math.min(10, Math.trunc(n))) } : {}) }] : [];
});
/** Um por dado, na ordem dos extras. */
export const dadosDosExtras = (extras: readonly DadoExtra[]): number[] => extras.flatMap((x) => Array.from({ length: x.n ?? 1 }, () => x.lados ?? 4));
/** Quanto os extras mudam no dano, com as faces na ordem de `dadosDosExtras`. */
export function somaDosExtras(extras: readonly DadoExtra[], faces: readonly number[]): number {
  let i = 0;
  return extras.reduce((t, x) => { const n = x.n ?? 1, soma = faces.slice(i, i + n).reduce((s, f) => s + f, 0); i += n; return t + x.sinal * soma + x.mod; }, 0);
}
function sobressaltoDe(v: unknown): Sobressalto | null {
  const p = (v ?? {}) as P, por = lutador(p.por), dado = num(p, "dado"), total = num(p, "total"), d = (p.destino ?? {}) as P, q = num(d, "q"), r = num(d, "r");
  return por && dado !== null && total !== null ? { por, dado, total, passou: p.passou === true, aberto: p.aberto === true, destino: q !== null && r !== null ? { q, r } : null } : null;
}

function defletirDe(v: unknown): Defletir | null {
  const p = (v ?? {}) as P, por = lutador(p.por), dado = num(p, "dado"), total = num(p, "total");
  return por && dado !== null && total !== null ? { por, dado, total } : null;
}
function quiqueDe(v: unknown): Quique | null {
  const p = (v ?? {}) as P, d = (p.ponto ?? {}) as P, q = num(d, "q"), r = num(d, "r");
  return q !== null && r !== null ? { ponto: { q, r }, por: p.por === "cama" ? "cama" : "ricochete" } : null;
}

/** Do passo mais novo para o mais velho: o estado do ataque é o do primeiro que existir. */
const PASSOS = ["attack_cancelled", "attack_damage_applied", "attack_resolved", "attack_defended", "attack_declared"] as const;
const FORA_DOS_PASSOS = ["attack_defense_proposed", "attack_damage_snapshot", "attack_damage_undone", "attack_wound"];

const PARTES: readonly Parte[] = ["braco", "perna", "cabeca"], TIPOS: readonly TipoDeFerimento[] = ["ferido", "decepado", "cegueira", "surdez"];
export function massivoDe(v: unknown): AlvoDaTroca["massivo"] {
  const p = (v ?? {}) as P, parte = PARTES.find((x) => x === p.parte), tipos = TIPOS.filter((t) => Array.isArray(p.tipos) && p.tipos.includes(t));
  return parte && tipos.length ? { parte, tipos } : null;
}
function ferimentoDe(l: TableLogEntry | undefined): AlvoDaTroca["ferimento"] {
  if (!l) return null;
  const f = (l.payload as P).ferimento as P | null, parte = PARTES.find((x) => x === f?.parte), tipo = TIPOS.find((x) => x === f?.tipo);
  return f && parte && tipo ? { parte, tipo, lado: f.lado === "esquerdo" || f.lado === "direito" ? f.lado : null } : false;
}

function lerAlvo(logs: readonly TableLogEntry[]): { a: AlvoDaTroca; p: P; em: number; mudou: number } | null {
  // `logs` vem do mais novo para o mais velho.
  let atual: TableLogEntry | undefined;
  for (const tipo of PASSOS) { atual = logs.find((l) => l.type === tipo); if (atual) break; }
  if (!atual) return null;
  const p = atual.payload as P;
  const alvo = lutador(p.alvoOriginal);
  if (!alvo) return null;
  const margem = num(p, "margem"), acertou = p.acertou === true, bloqueou = p.bloqueou === true;
  const dano = num(p, "danoBruto") ?? num(p, "dano");
  const aplicado = p.danoAplicado === true, cob = p.naCobertura as P | null | undefined, naCobertura = cob && txt(cob, "nome") ? { id: txt(cob, "id"), nome: txt(cob, "nome")! } : null;
  const desfeito = logs.find((l) => l.type === "attack_damage_undone")?.payload.desfeito === true, massivo = aplicado ? massivoDe(p.massivo) : null, ferimento = ferimentoDe(logs.find((l) => l.type === "attack_wound"));
  const fase: FaseDaTroca = atual.type === "attack_cancelled" ? "cancelada" : aplicado ? (massivo && ferimento === null && !desfeito ? "ferimento" : "fim")
    : p.sobrecarga === "pendente" ? "sobrecarga" : margem === null ? "defesa"
      : !acertou && !bloqueou && !naCobertura ? "fim" : dano === null ? "regiao" : "dano";
  const proposto = fase === "defesa" ? logs.find((l) => l.type === "attack_defense_proposed")?.payload as P | undefined : undefined;
  const guardado = logs.find((l) => l.type === "attack_damage_snapshot")?.payload as P | undefined;
  const fonte = guardado ?? p, prot = fonte.protecao as P | undefined;
  const tipo = tipoDeDefesa(p.defesaTipo), tipoProposto = tipoDeDefesa(proposto?.defesa), dadoProposto = proposto ? num(proposto, "dado") : null;
  const tempos = logs.map((l) => Date.parse(l.created_at));
  return {
    p, em: Math.min(...tempos), mudou: Math.max(...tempos),
    a: {
      workflowId: txt(p, "workflowId")!, logId: atual.id, alvo, disparos: num(p, "disparos") ?? 1, danoFormula: txt(p, "danoFormula"), fase,
      bloqueioFalhou: lutador(p.bloqueioFalhou),
      proposta: tipoProposto && dadoProposto !== null ? { tipo: tipoProposto, dado: dadoProposto, reacao: proposto!.reacao === true } : null,
      defesa: margem === null ? null : {
        tipo, nome: txt(p, "defesaNome") ?? "Sem defesa", dado: (p.dadosDefesa as number[] | undefined)?.[0] ?? null,
        parcelas: [...parcelas(p.parcelasDefesa), ...parcelas(p.ajustesDefesa)], total: num(p, "totalDefesa"), reacao: p.usouReacao === true, por: lutador(p.bloqueadoPor),
      },
      margem, acertou, bloqueou, regioes: Array.isArray(p.regioesPermitidas) ? p.regioesPermitidas.filter(ehRegiao) : [],
      regiao: ehRegiao(p.regiao) ? p.regiao : null, dano,
      naCobertura, duas: p.duas === true, massivo, ferimento,
      extras: extrasDe(p), sobressalto: sobressaltoDe(p.sobressalto), defletir: defletirDe(p.defletir), tipoDano: txt(p, "tipoDano"), toxina: !!p.toxina,
      aplicado: aplicado ? {
        final: num(p, "dano") ?? 0, mitigado: num(p, "mitigado") ?? 0,
        protecao: prot && num(prot, "antes") !== null ? { tipo: prot.tipo === "pd" ? "pd" : "mit", antes: num(prot, "antes")!, depois: num(prot, "depois") ?? 0 } : null,
        pvAntes: num(fonte, "pvAntes"), pvDepois: num(fonte, "pvDepois"),
        caiu: p.caiu === true, desfeito, podeDesfazer: !!guardado,
      } : null,
    },
  };
}

/** Feixe e magia não são projéteis. Ataques de antes desta marca seguem a regra antiga. */
export const ehProjetil = (p: P): boolean => p.corpoACorpo !== true && (typeof p.projetil === "boolean" ? p.projetil : !!txt(p, "armaInstanceId"));

/** As trocas desta cena, da mais nova para a mais velha. `logs` na ordem do registro: mais novo primeiro. */
export function lerTrocas(logs: readonly TableLogEntry[], sceneId: string): Troca[] {
  const porAtaque = new Map<string, TableLogEntry[]>();
  for (const l of logs) {
    if (!(PASSOS as readonly string[]).includes(l.type) && !FORA_DOS_PASSOS.includes(l.type)) continue;
    const id = txt(l.payload as P, "workflowId");
    if (id) porAtaque.set(id, [...(porAtaque.get(id) ?? []), l]);
  }
  const grupos = new Map<string, NonNullable<ReturnType<typeof lerAlvo>>[]>();
  for (const ls of porAtaque.values()) {
    const x = lerAlvo(ls);
    const grupo = x && x.p.troca === true && x.p.sceneId === sceneId ? txt(x.p, "grupoId") : null;
    if (grupo) grupos.set(grupo, [...(grupos.get(grupo) ?? []), x!]);
  }
  const trocas = [...grupos].flatMap(([grupoId, xs]): Troca[] => {
    xs.sort((a, b) => (num(a.p, "grupoIndice") ?? 0) - (num(b.p, "grupoIndice") ?? 0));
    const p = xs[0].p, atacante = lutador(p.atacante), total = num(p, "totalAtaque"), dado = (p.dadosAtaque as number[] | undefined)?.[0];
    // Um grupo pela metade é o começo da gravação: espera o resto chegar.
    if (!atacante || total === null || dado === undefined || xs.length < (num(p, "grupoTamanho") ?? 1)) return [];
    const alvos = xs.map((x) => x.a), tem = (f: FaseDaTroca) => alvos.some((a) => a.fase === f);
    const so = num(p, "dadoSobrecarga"), estado = p.sobrecarga;
    return [{
      grupoId, sceneId, rodada: num(p, "rodada"), em: Math.min(...xs.map((x) => x.em)), mudou: Math.max(...xs.map((x) => x.mudou)),
      atacante, arma: txt(p, "armaNome") ?? "Ataque", corpoACorpo: p.corpoACorpo === true, projetil: ehProjetil(p), quique: quiqueDe(p.quique), dado,
      parcelas: [...parcelas(p.parcelasAtaque), ...parcelas(p.ajustesAtaque)], total,
      sobrecarga: so !== null && (estado === "pendente" || estado === "normal" || estado === "usada") ? { dado: so, estado } : null,
      dadoNormal: num(p, "dadoNormal") ?? dado, pa: num(p, "paGasto") ?? PA_DO_ATAQUE, municao: num(p, "municaoDoGrupo") ?? 0,
      alvos, fase: (["cancelada", "sobrecarga", "defesa", "regiao", "dano", "ferimento"] as const).find(tem) ?? "fim",
    }];
  });
  return trocas.sort((a, b) => b.em - a.em);
}
