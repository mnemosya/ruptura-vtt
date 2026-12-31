/**
 * O que cada um carrega no combate além do turno: condições, Colapso,
 * Ferimentos, Postura, turno preparado e o que está guardado para o próximo
 * teste. Puro — sem React, sem rede.
 *
 * Condições, Colapso e Ferimentos moram na ficha; aqui fica o espelho que a
 * mesa inteira pode ler. O resto só existe durante o combate.
 */

import type { Character } from "@/lib/character";
import { CD_DO_COLAPSO, CONDICAO_DO_COLAPSO, CONTAM_COMO_INCONSCIENTE, DADO_DO_ULTIMO_TESTE, colapsoAtivo, danoEmQuemColapsou } from "@/lib/character/collapse";
import { type ItemSolto, type Prazo, prazosDeJson, soltosDeJson } from "./prazos";
import { type ReciboDeRecarga, reciboDeJson } from "./recarga";

export type Postura = "defensiva" | "ofensiva";
export type Parte = "braco" | "perna" | "cabeca";
export type LadoDoCorpo = "esquerdo" | "direito";
export type TipoDeFerimento = "ferido" | "decepado" | "cegueira" | "surdez";
export interface Ferimento { id: string; parte: Parte; lado: LadoDoCorpo | null; tipo: TipoDeFerimento }

/** Colapso, ou um PN a 0 PV, fora de combate (`marcador: false`). */
export interface Queda {
  dim: "corpo" | "mente";
  seg: number;
  estavel: boolean;
  /** Corpo ou Mente, somado ao dado. */
  bonus: number;
  /** O narrador pode ligar o marcador num PN. */
  marcador: boolean;
  /** Quando começou na ficha: diz se quem voltou foi curado ou se o dano foi desfeito. */
  inicio: string;
  /** Rodada em que caiu: o primeiro teste é no fim da seguinte. */
  desde: number;
  teste: TesteDeQueda | null;
  /** Passou no último teste: só rola de novo no fim da próxima rodada. */
  resistiu: boolean;
  fim: "morte" | "coma" | null;
}
export interface TesteDeQueda { rodada: number; dado: number; total: number; passou: boolean; ultimo: boolean }

/** Onde uma marca vale. */
export type OndeVale = "ataque" | "perto" | "longe" | "defesa" | "teste" | "escapar" | "tudo";
/** +1 da Mira, –1 de um Desequilibrar… Usada, some. */
export interface Marca {
  id: string;
  nome: string;
  valor: number;
  onde: OndeVale;
  /** Só contra esta pessoa. */
  contra: string | null;
  /** Só com este Atributo. */
  atributo: string | null;
  /** Dano a mais no golpe, fixo ou um 1d4. */
  dano: number;
  d4: boolean;
  /** Quem se defende dela gasta 2 Reações. */
  duas: boolean;
  /** Última rodada em que vale, e se acaba antes, com o turno. */
  ate: number;
  noTurno: boolean;
  /** Vale em todos os testes até acabar, em vez de um só. */
  fica: boolean;
  /** Acaba quando a pessoa abre o próximo turno. */
  noInicio?: true;
  /** Só com esta arma na mão. */
  arma?: string;
}

/** `cd`: a do sistema, quando ninguém opera a máquina. `null`: vale a Tecnomagia de quem opera. */
export interface Maquina { cd: number | null; /** Já teve o Último Ciclo nesta cena. */ ciclo?: true }
export function maquinaDeJson(v: unknown): Maquina | null {
  if (!ehObjeto(v)) return null;
  const cd = inteiro(v.cd);
  return { cd: cd === null ? null : Math.max(1, Math.min(40, cd)), ...(v.ciclo === true ? { ciclo: true as const } : {}) };
}

export interface EstadoDoCorpo {
  /** PE em 0 ou menos: –2 em todos os testes. */
  semPe: boolean;
  /** Condição → nível. */
  cond: Record<string, number>;
  /** Condição → rodada em que apareceu. */
  condEm: Record<string, number>;
  /** Condição → quem a causou, quando se sabe. */
  condDe: Record<string, string>;
  /** Condição → quando ela acaba, se for no fim do próximo turno. */
  prazos: Record<string, Prazo>;
  /** As que acabaram assim nesta rodada: desfazer o turno traz de volta. */
  vencidas: string[];
  /** Quem causou o último dano, para saber de quem é a condição que vier dele. */
  ferido: { por: string; rodada: number } | null;
  queda: Queda | null;
  /** Delirando ao mesmo tempo que Morrendo: `queda` é a do corpo e esta, a da mente. */
  delirio?: Queda;
  ferimentos: Ferimento[];
  postura: Postura | null;
  /** PA guardados para o gatilho. */
  preparado: number | null;
  /** Só pode gastar até aqui nesta rodada: acabou de acordar ou agiu pelo gatilho. */
  limite: number | null;
  marcas: Marca[];
  /** Quem não sabe onde este está. */
  oculto: string[];
  agarra: string | null;
  /** Atacou com uma arma leve: em quem o Ataque Secundário ainda cabe. */
  leve: { arma: string; alvos: string[]; /** A mesma arma serve: há outra peça do kit na segunda mão. */ mesma?: true } | null;
  secundario: boolean;
  /** Armas que caíram no chão. A ficha não muda; aqui elas só não estão na mão. */
  caidas: string[];
  /** Onde ficou o que foi arrancado da mão. */
  soltos: ItemSolto[];
  /** Itens já sacados: usar não paga o saque de novo. */
  naMao: string[];
  /** Rodada em que alguém conteve o sangramento. */
  contido: number | null;
  /** O que outra pessoa fez por este e só a mesa do narrador escreve na ficha. */
  pedidos: Pedido[];
  /** A última recarga, enquanto dá para desfazer. */
  recarga: ReciboDeRecarga | null;
  /** Sem Reações até abrir um turno a partir da rodada `desde`; `por` é a magia. */
  semReacao?: { por: string; desde: number; ate: number }[];
  /** Rodada em que o primeiro PA foi para chegar perto da fonte da Manada. */
  puxado?: number;
  /** Só em quem é máquina. */
  maquina?: Maquina;
}
export interface Pedido { id: string; faz: "estabilizar" | "reduzir"; slug: string | null }
/** Fim da rodada: o que já foi resolvido em cada um. */
export interface ResultadoDoFim { id: string; slug: string; valor: number | null; nivel: number; /** Teste de quem está Envenenado. */ total: number | null }

export const ESTADO_LIMPO: EstadoDoCorpo = {
  semPe: false, cond: {}, condEm: {}, condDe: {}, prazos: {}, vencidas: [], ferido: null, queda: null, ferimentos: [], postura: null, preparado: null, limite: null, marcas: [], oculto: [], agarra: null, leve: null, secundario: false, caidas: [], soltos: [], naMao: [], contido: null, pedidos: [], recarga: null,
};
export type MudancaDeEstado = Partial<Pick<EstadoDoCorpo, "marcas" | "oculto" | "agarra" | "leve" | "secundario" | "caidas" | "naMao" | "contido" | "recarga">> & { /** Só junto de `caidas`: volta com o que saiu da mão. */ soltos?: EstadoDoCorpo["soltos"] };

export const marcaNova = (m: Pick<Marca, "id" | "nome" | "valor" | "onde" | "ate"> & Partial<Marca>): Marca =>
  ({ contra: null, atributo: null, dano: 0, d4: false, duas: false, noTurno: false, fica: false, ...m });

// ── Ficha → espelho ─────────────────────────────────────────────────

/** As que o combate conhece. */
export const CONDICOES_DO_COMBATE = ["agarrado", "atordoado", "caido", "cego", "contundido", "delirando", "envenenado", "imobilizado", "inconsciente", "insaturado", "lento", "morrendo", "ofuscado", "queimando", "sangrando", "saturado", "sufocando", "surdo"] as const;
const CONHECIDAS = new Set<string>(CONDICOES_DO_COMBATE);

type QuedaDaFicha = Pick<Queda, "dim" | "seg" | "estavel" | "bonus" | "inicio" | "fim">;
export interface Espelho {
  /** Sem as do Colapso, que saem do marcador. */
  cond: Record<string, number>;
  semPe: boolean;
  queda: QuedaDaFicha | null;
  delirio?: QuedaDaFicha;
  /** O último Colapso acabou porque a pessoa foi curada. */
  curado: string | null;
  ferimentos: Ferimento[];
}

const emOrdem = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));

export function espelhoDaFicha(c: Pick<Character, "condicoes_ativas" | "colapso" | "colapso_simultaneo" | "atributos" | "recursos_atuais">, peMax = 1): Espelho {
  const ativas = (c.condicoes_ativas ?? []).filter((x) => x.ativa !== false), cond: Record<string, number> = {};
  for (const x of ativas) if (x.conditionId && CONHECIDAS.has(x.conditionId) && !(DO_COLAPSO.has(x.conditionId) && (x.conditionId !== "inconsciente" || x.origem?.startsWith("Colapso")))) cond[x.conditionId] = Math.max(cond[x.conditionId] ?? 0, 1, Math.trunc(x.nivel ?? 1));
  const q = c.colapso, inicio = q?.iniciadoEm ?? "";
  const [queda, delirio] = [q, c.colapso_simultaneo].flatMap((x): QuedaDaFicha[] => (x?.ativo || x?.desfecho ? [{ dim: x.tipo === "pe" ? "mente" : "corpo", seg: Math.max(0, Math.min(3, Math.trunc(x.segmentos ?? 0))), estavel: x.estabilizado === true, bonus: Math.trunc(c.atributos?.[x.tipo === "pe" ? "mente" : "corpo"] ?? 0), inicio: x.iniciadoEm ?? "", fim: x.desfecho ?? null }] : []));
  return {
    cond: emOrdem(cond), semPe: peMax > 0 && (c.recursos_atuais?.pe ?? peMax) <= 0,
    queda: queda ?? null, ...(delirio ? { delirio } : {}),
    curado: q && !q.ativo && !q.desfecho && q.ultimoEvento === "encerrado_cura" ? inicio : null,
    ferimentos: ativas.flatMap((x) => (x.ferimento ? [{ id: x.id, ...x.ferimento }] : [])),
  };
}
/** Sem ficha, valem as condições do token. */
export const espelhoDoToken = (condicoes: readonly string[] | null | undefined): Espelho =>
  ({ cond: emOrdem(Object.fromEntries((condicoes ?? []).filter((s) => CONHECIDAS.has(s) && s !== "morrendo" && s !== "delirando").map((s) => [s, 1]))), semPe: false, queda: null, curado: null, ferimentos: [] });

/** As Condições que o marcador liga. Um PN fora de combate não tem nenhuma. */
const DO_COLAPSO = new Set<string>(CONTAM_COMO_INCONSCIENTE);
export const quedasDe = (e: Pick<EstadoDoCorpo, "queda" | "delirio">): Queda[] => [e.queda, e.delirio].filter((q): q is Queda => !!q);
const apagou = (q: Queda) => q.marcador && (cheio(q) || !!q.fim);
function comAsDoColapso(cond: Record<string, number>, quedas: readonly Queda[]): Record<string, number> {
  const mais = quedas.filter((q) => q.marcador).flatMap((q) => [...(q.fim ? [] : [CONDICAO_DO_COLAPSO[q.dim === "corpo" ? "pv" : "pe"]]), ...(apagou(q) ? ["inconsciente"] : [])]);
  return emOrdem({ ...cond, ...Object.fromEntries(mais.map((s) => [s, 1])) });
}
/** Troca o Colapso desta dimensão e acerta as Condições dele. */
export function comQueda(e: EstadoDoCorpo, q: Queda): EstadoDoCorpo {
  const antes = quedasDe(e), { delirio: _d, ...resto } = e;
  const [queda, delirio] = q.fim === "morte" ? [q] : [...antes.filter((x) => x.dim !== q.dim), q].sort((a) => (a.dim === "corpo" ? -1 : 1));
  const { morrendo: _m, delirando: _l, inconsciente, ...cond } = e.cond;
  return { ...resto, queda, ...(delirio ? { delirio } : {}), cond: comAsDoColapso(inconsciente && !antes.some(apagou) ? { ...cond, inconsciente } : cond, delirio ? [queda, delirio] : [queda]) };
}

/** O espelho já está em dia com a ficha? */
export function mesmoEspelho(e: EstadoDoCorpo, x: Espelho): boolean {
  const igual = (a: Queda | null | undefined, b: QuedaDaFicha | null | undefined) => (a && b ? a.dim === b.dim && a.seg === b.seg && a.estavel === b.estavel && a.inicio === b.inicio && a.fim === b.fim : !a && !b);
  return JSON.stringify(emOrdem(e.cond)) === JSON.stringify(comAsDoColapso(x.cond, quedasDe(e))) && JSON.stringify(e.ferimentos) === JSON.stringify(x.ferimentos)
    && e.semPe === x.semPe && igual(e.queda, x.queda) && igual(e.delirio, x.delirio);
}

/** Leva o espelho para o estado. `acordou`: saiu do Colapso porque recuperou PV ou PE. */
export function espelhar(e: EstadoDoCorpo, x: Espelho, pj: boolean, rodada: number, /** Quem já entra caído testa no fim da primeira rodada. */ desde = rodada): { estado: EstadoDoCorpo; acordou: boolean; caiu: boolean } {
  const q = e.queda, novo = x.queda, antes = quedasDe(e);
  const levar = (n: QuedaDaFicha): Queda => {
    const a = antes.find((y) => y.dim === n.dim);
    // Mais dano com o marcador cheio pede outro último teste na hora.
    return a?.inicio === n.inicio ? { ...a, ...n, resistiu: a.resistiu && n.seg === a.seg && n.estavel === a.estavel }
      : { ...n, marcador: pj || a?.marcador === true, desde, teste: null, resistiu: false };
  };
  const queda = novo ? levar(novo) : null, delirio = x.delirio ? levar(x.delirio) : null, cond = comAsDoColapso(x.cond, quedasDe({ queda, delirio: delirio ?? undefined }));
  const condEm = Object.fromEntries(Object.keys(cond).map((s) => [s, e.condEm[s] ?? rodada]));
  // A condição que aparece na mesma rodada do golpe é de quem golpeou. Quem causou primeiro continua sendo o dono.
  const golpe = e.ferido?.rodada === rodada ? e.ferido.por : null;
  const condDe = Object.fromEntries(Object.keys(cond).flatMap((s) => { const de = e.condDe[s] ?? (e.cond[s] ? null : golpe); return de ? [[s, de]] : []; }));
  // Quem tirou a condição antes da hora tirou o prazo junto.
  const prazos = Object.keys(e.prazos).every((s) => x.cond[s]) ? e.prazos : Object.fromEntries(Object.entries(e.prazos).filter(([s]) => x.cond[s]));
  const caiu = !!queda && !q, { delirio: _d, ...resto } = e;
  return {
    acordou: !!q && !novo && x.curado === q.inicio, caiu,
    estado: { ...resto, semPe: x.semPe, cond, condEm, condDe, prazos, queda, ...(delirio ? { delirio } : {}), ferimentos: x.ferimentos, ...(caiu ? { oculto: [], preparado: null, agarra: null, marcas: [], leve: null, postura: null } : {}) },
  };
}

// ── Colapso ─────────────────────────────────────────────────────────

export const cheio = (q: Queda): boolean => q.seg >= 3;
/** Está testando a própria vida: marcador ligado, sem estabilizar e sem desfecho. */
export const emColapso = (q: Queda | null | undefined): q is Queda => !!q && q.marcador && !q.estavel && !q.fim;
/** O marcador encheu: o último teste é na hora. */
export const ultimoTeste = (q: Queda | null | undefined): boolean => emColapso(q) && cheio(q) && !q.resistiu;
/** Testa no fim desta rodada? O primeiro teste é no fim da rodada seguinte à do Colapso. */
export const testaNoFim = (q: Queda | null | undefined, rodada: number): boolean =>
  emColapso(q) && q.teste?.rodada !== rodada && q.desde < rodada;

export function testarQueda(q: Queda, dado: number, rodada: number): Queda {
  const ultimo = cheio(q), total = ultimo ? dado : dado + q.bonus, passou = ultimo ? dado === DADO_DO_ULTIMO_TESTE : total >= CD_DO_COLAPSO;
  return {
    ...q, seg: passou || ultimo ? q.seg : q.seg + 1, resistiu: ultimo && passou,
    fim: ultimo && !passou ? (q.dim === "mente" ? "coma" : "morte") : null, teste: { rodada, dado, total, passou, ultimo },
  };
}

/** Dano da mesma dimensão em quem já caiu: avança 1 segmento; estabilizado, é um novo Colapso. */
export function golpeEmQuemCaiu(antes: Character, depois: Character, recurso: "pv" | "pe", final: number): Character {
  return final > 0 && colapsoAtivo(antes, recurso) ? danoEmQuemColapsou(depois, recurso, new Date().toISOString()).character : depois;
}

// ── Fim da rodada ───────────────────────────────────────────────────

export type EfeitoDoFim = "sangrando" | "queimando" | "envenenado";
export const EFEITOS_DO_FIM: readonly EfeitoDoFim[] = ["sangrando", "queimando", "envenenado"];
const DADO_DO_FIM: Record<EfeitoDoFim, readonly number[]> = { sangrando: [6, 8, 10], queimando: [6, 8, 12], envenenado: [4, 6, 8] };
export const dadoDoFim = (slug: EfeitoDoFim, nivelAtual: number): number => DADO_DO_FIM[slug][Math.max(1, Math.min(3, nivelAtual)) - 1];
/** Corpo + Vigor contra o veneno. */
export const CD_DO_VENENO = 9;

/** O que falta resolver antes de a rodada virar. */
export function pendenteNoFim(quem: readonly { id: string; estado: EstadoDoCorpo }[], rodada: number, feitos: readonly ResultadoDoFim[]): { efeitos: { id: string; slug: EfeitoDoFim; nivel: number }[]; testes: { id: string; dim: Queda["dim"] }[] } {
  return {
    efeitos: quem.flatMap((p) => (p.estado.queda?.fim ? [] : EFEITOS_DO_FIM.filter((s) => p.estado.cond[s] && !feitos.some((f) => f.id === p.id && f.slug === s)).map((slug) => ({ id: p.id, slug, nivel: p.estado.cond[slug] })))),
    testes: quem.flatMap((p) => quedasDe(p.estado).filter((q) => testaNoFim(q, rodada)).map((q) => ({ id: p.id, dim: q.dim }))),
  };
}

// ── O que cada coisa faz nas contas ─────────────────────────────────

export interface Ajuste { nome: string; valor: number }
const com = (l: Ajuste[]) => l.filter((x) => x.valor !== 0);
export const nivel = (e: EstadoDoCorpo, s: string) => e.cond[s] ?? 0;
const DO_CORPO = new Set(["luta", "mobilidade", "reflexos"]);
const DA_PERNA = new Set(["mobilidade", "reflexos"]);

function daPericia(e: EstadoDoCorpo, pericia: string | null): Ajuste[] {
  const p = pericia ?? "";
  return [
    { nome: `Contundido ${nivel(e, "contundido")}`, valor: DO_CORPO.has(p) ? -nivel(e, "contundido") : 0 },
    { nome: `Lento ${nivel(e, "lento")}`, valor: DA_PERNA.has(p) ? -nivel(e, "lento") : 0 },
    { nome: "Perna ferida", valor: DA_PERNA.has(p) && e.ferimentos.some((f) => f.parte === "perna") ? -1 : 0 },
  ];
}
const presos = (e: EstadoDoCorpo): Ajuste[] => [{ nome: "Agarrado", valor: nivel(e, "agarrado") ? -1 : 0 }, { nome: "Agarrando", valor: e.agarra ? -1 : 0 }];
/** O Dano Massivo que cega vale como a condição. */
const cego = (e: EstadoDoCorpo) => nivel(e, "cego") > 0 || e.ferimentos.some((f) => f.tipo === "cegueira");
const daVista = (e: EstadoDoCorpo): Ajuste => (cego(e) ? { nome: "Cego", valor: -2 } : { nome: `Ofuscado ${nivel(e, "ofuscado")}`, valor: -nivel(e, "ofuscado") });
const semFolego = (e: EstadoDoCorpo): Ajuste => ({ nome: "0 PE", valor: e.semPe ? -2 : 0 });

export type Uso = { onde: "ataque"; perto: boolean; contra: string; /** A arma do golpe. */ arma?: string | null } | { onde: "defesa"; contra: string } | { onde: "teste"; contra: string | null };
/** As marcas que entram neste teste. */
export function marcasDe(e: EstadoDoCorpo, uso: Uso, rodada: number, atributo: string | null = "corpo"): Marca[] {
  return e.marcas.filter((m) => m.ate >= rodada && (!m.contra || m.contra === uso.contra) && (!m.atributo || m.atributo === atributo) && (!m.arma || (uso.onde === "ataque" && m.arma === uso.arma))
    && (m.onde === "tudo" || m.onde === uso.onde || (uso.onde === "ataque" && m.onde === (uso.perto ? "perto" : "longe"))));
}
/** Usadas: some o que valia para um teste só. */
export const semMarcas = (e: EstadoDoCorpo, usadas: readonly Marca[]): Marca[] => e.marcas.filter((m) => m.fica || !usadas.some((u) => u.id === m.id));

/** Quem ataca. `alvo`: o que facilita vir contra ele. */
export function ajustesDeQuemAtaca(e: EstadoDoCorpo, alvo: EstadoDoCorpo, x: { pericia: string | null; perto: boolean; quemId: string; alvoId: string; rodada: number; pontoCego?: boolean; atributo?: string | null; arma?: string | null }): Ajuste[] {
  // Oculto, pelas costas e alvo Cego são a mesma falta de percepção: vale a maior.
  const semVer = cego(alvo) ? { nome: "Alvo Cego", valor: 2 } : x.pontoCego || e.oculto.includes(x.alvoId) ? { nome: "Ponto cego", valor: 1 } : { nome: "", valor: 0 };
  return com([
    ...marcasDe(e, { onde: "ataque", perto: x.perto, contra: x.alvoId, arma: x.arma }, x.rodada, x.atributo).map((m) => ({ nome: m.nome, valor: m.valor })),
    { nome: "Postura", valor: e.postura === "ofensiva" ? 1 : e.postura === "defensiva" ? -1 : 0 },
    ...presos(e), { nome: "Caído", valor: nivel(e, "caido") ? -1 : 0 }, daVista(e), ...daPericia(e, x.pericia), semFolego(e),
    { nome: "Alvo Caído", valor: nivel(alvo, "caido") || nivel(alvo, "inconsciente") || alvo.queda?.dim === "corpo" ? 1 : 0 }, semVer,
  ]);
}
/**
 * Um teste só contra vários. `contra`: o que vale com cada um, na ordem dos alvos, porque os modificadores são de cada
 * criatura; `ajustes` e `marcas`: o que vale contra todos; `usadas`: as marcas que este golpe gasta.
 */
export function ajustesDoGolpe(e: EstadoDoCorpo, alvos: readonly { id: string; estado: EstadoDoCorpo; pontoCego?: boolean }[], x: { pericia: string | null; perto: boolean; quemId: string; rodada: number; atributo?: string | null; arma?: string | null }): { ajustes: Ajuste[]; marcas: Marca[]; usadas: Marca[]; contra: { ajustes: Ajuste[]; marcas: Marca[] }[] } {
  const contra = alvos.map((a) => ({ ajustes: ajustesDeQuemAtaca(e, a.estado, { ...x, alvoId: a.id, pontoCego: a.pontoCego }), marcas: marcasDe(e, { onde: "ataque", perto: x.perto, contra: a.id, arma: x.arma }, x.rodada, x.atributo) }));
  const [primeiro, ...outros] = contra;
  return {
    contra, ajustes: (primeiro?.ajustes ?? []).filter((a) => outros.every((l) => l.ajustes.some((b) => b.nome === a.nome && b.valor === a.valor))),
    marcas: (primeiro?.marcas ?? []).filter((m) => outros.every((l) => l.marcas.some((q) => q.id === m.id))), usadas: e.marcas.filter((m) => contra.some((c) => c.marcas.some((q) => q.id === m.id))),
  };
}
export function ajustesDeQuemDefende(e: EstadoDoCorpo, x: { pericia: string; contra: string; rodada: number }): Ajuste[] {
  return com([
    { nome: "Postura", valor: e.postura === "defensiva" ? 1 : e.postura === "ofensiva" ? -1 : 0 },
    ...presos(e), daVista(e), ...daPericia(e, x.pericia), semFolego(e),
    ...marcasDe(e, { onde: "defesa", contra: x.contra }, x.rodada).map((m) => ({ nome: m.nome, valor: m.valor })),
  ]);
}
/** Testes que não são ataque nem defesa. */
export function ajustesDoTeste(e: EstadoDoCorpo, x: { pericia: string | null; atributo?: string | null; contra?: string | null; rodada: number }): Ajuste[] {
  return com([
    ...(x.pericia === "percepcao" ? [daVista(e)] : []), ...daPericia(e, x.pericia), semFolego(e),
    ...marcasDe(e, { onde: "teste", contra: x.contra ?? null }, x.rodada, x.atributo ?? "corpo").map((m) => ({ nome: m.nome, valor: m.valor })),
  ]);
}

/** A 0 PD, a máquina não desmaia: fica Inativa. */
export const nomeSemSentidos = (e: { maquina?: Maquina }): string => (e.maquina ? "Inativa" : "Inconsciente");
/** Em Colapso, fora de combate ou Inconsciente. */
export const estaForaDeAcao = (e: EstadoDoCorpo): boolean => !!e.queda || !!e.cond.inconsciente;
/** Um PN a 0 PV sem marcador, ou quem morreu: no mapa, o token fica riscado. */
export const estaRiscado = (e: EstadoDoCorpo): boolean => !e.maquina && !!e.queda && (e.queda.fim ? e.queda.fim === "morte" : !e.queda.marcador);
export function nomeDaQueda(e: EstadoDoCorpo): string {
  const quedas = quedasDe(e), q = e.queda;
  if (q?.fim) return q.fim === "morte" ? "Morte" : "Coma";
  if (e.maquina || !q) return nomeSemSentidos(e);
  if (!q.marcador) return "Fora de combate";
  return nivel(e, "inconsciente") ? "Inconsciente" : quedas.map((x) => (x.dim === "corpo" ? "Morrendo" : "Delirando")).join(" e ");
}
/** Por que não pode agir, atacar ou reagir. `null` = pode. */
export const semAgir = (e: EstadoDoCorpo): string | null => (estaForaDeAcao(e) ? nomeDaQueda(e) : nivel(e, "atordoado") ? "Atordoado" : null);
export const semLutar = (e: EstadoDoCorpo): string | null => semAgir(e) ?? (nivel(e, "imobilizado") ? "Imobilizado" : null);

/** Metros de quem se arrasta, por turno. */
export const ARRASTAR_SE = 3;
/** Como quem caiu sai do lugar no próprio turno: não gasta PA. `null` = quem está de pé, ou não se move. */
export function movimentoDaQueda(e: EstadoDoCorpo): "Arrastar-se" | "Afastar-se" | null {
  const q = e.queda;
  if (!q?.marcador || q.fim || nivel(e, "inconsciente")) return null;
  return q.dim === "corpo" ? "Arrastar-se" : q.estavel ? null : "Afastar-se";
}

/** Metros de um Andar agora: as reduções multiplicam. */
export function deslocamento(e: EstadoDoCorpo, metros: number): number {
  const pernas = e.ferimentos.filter((f) => f.parte === "perna");
  if (nivel(e, "agarrado") || nivel(e, "imobilizado") || nivel(e, "lento") > 1 || new Set(pernas.map((f) => f.lado)).size > 1) return 0;
  if (estaForaDeAcao(e)) {
    const como = movimentoDaQueda(e);
    if (como !== "Afastar-se") return como ? ARRASTAR_SE : 0;
  }
  const metades = [nivel(e, "caido") > 0, !!e.agarra, nivel(e, "lento") === 1, pernas.length > 0].filter(Boolean).length;
  return Math.floor(metros / 2 ** metades);
}

// ── Ferimentos ──────────────────────────────────────────────────────

export function nomeDoFerimento(f: Pick<Ferimento, "parte" | "lado" | "tipo">): string {
  if (f.tipo === "cegueira") return "Cegueira Permanente";
  if (f.tipo === "surdez") return "Surdez Permanente";
  const perna = f.parte === "perna", fim = perna ? "a" : "o";
  return `${perna ? "Perna" : "Braço"} ${f.lado === "direito" ? "direit" : "esquerd"}${fim} ${f.tipo === "decepado" ? "decepad" : "ferid"}${fim}`;
}
export const ROTULO_DO_FERIMENTO: Record<TipoDeFerimento, string> = { ferido: "Membro Ferido", decepado: "Membro Decepado", cegueira: "Cegueira Permanente", surdez: "Surdez Permanente" };

/** O que um Dano Massivo pode deixar nesta Região, com este tipo de dano. */
export function ferimentosPossiveis(regiao: string | null, tipo: string | null): { parte: Parte; tipos: TipoDeFerimento[] } | null {
  const t = (tipo ?? "").toLowerCase();
  if (regiao === "bracos" || regiao === "pernas") {
    const tipos: TipoDeFerimento[] = t === "cortante" ? ["ferido", "decepado"] : t === "contundente" || t === "perfurante" ? ["ferido"] : [];
    return tipos.length ? { parte: regiao === "bracos" ? "braco" : "perna", tipos } : null;
  }
  if (regiao !== "cabeca") return null;
  const tipos: TipoDeFerimento[] = [...(t === "cortante" || t === "perfurante" ? ["cegueira" as const] : []), ...(t === "contundente" || t === "perfurante" ? ["surdez" as const] : [])];
  return tipos.length ? { parte: "cabeca", tipos } : null;
}
/** Crítico, na Região certa, e metade dos PV de antes ou mais num golpe só. */
export const ehMassivo = (x: { margem: number | null; final: number; pvAntes: number }) => (x.margem ?? 0) >= 7 && x.pvAntes > 0 && x.final >= Math.ceil(x.pvAntes / 2);

// ── Leitura do banco ────────────────────────────────────────────────

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null);
const contagem = (v: unknown): Record<string, number> => (ehObjeto(v) ? Object.fromEntries(Object.entries(v).flatMap(([k, n]) => (typeof n === "number" && n > 0 ? [[k, Math.trunc(n)]] : []))) : {});
const donos = (v: unknown): Record<string, string> => (ehObjeto(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, string] => typeof x[1] === "string")) : {});
const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 60) : []);
const umDe = <T extends string>(v: unknown, l: readonly T[]): T | null => l.find((x) => x === v) ?? null;

function ferimentoDeJson(v: unknown): Ferimento[] {
  if (!ehObjeto(v)) return [];
  const id = texto(v.id), parte = umDe(v.parte, ["braco", "perna", "cabeca"] as const), tipo = umDe(v.tipo, ["ferido", "decepado", "cegueira", "surdez"] as const);
  return id && parte && tipo ? [{ id, parte, lado: umDe(v.lado, ["esquerdo", "direito"] as const), tipo }] : [];
}
export function marcaDeJson(v: unknown): Marca[] {
  if (!ehObjeto(v)) return [];
  const id = texto(v.id), nome = texto(v.nome), valor = inteiro(v.valor), ate = inteiro(v.ate), onde = umDe(v.onde, ["ataque", "perto", "longe", "defesa", "teste", "escapar", "tudo"] as const);
  if (!id || !nome || valor === null || ate === null || !onde || Math.abs(valor) > 9) return [];
  return [{ id, nome, valor, ate, onde, contra: texto(v.contra), atributo: texto(v.atributo), dano: inteiro(v.dano) ?? 0, d4: v.d4 === true, duas: v.duas === true, noTurno: v.noTurno === true, fica: v.fica === true, ...(v.noInicio === true ? { noInicio: true as const } : {}), ...(texto(v.arma) ? { arma: texto(v.arma)! } : {}) }];
}
function quedaDeJson(v: unknown): Queda | null {
  if (!ehObjeto(v)) return null;
  const t = ehObjeto(v.teste) ? v.teste : null;
  return {
    dim: v.dim === "mente" ? "mente" : "corpo", seg: Math.max(0, Math.min(3, inteiro(v.seg) ?? 0)), estavel: v.estavel === true, bonus: inteiro(v.bonus) ?? 0, marcador: v.marcador === true,
    inicio: texto(v.inicio) ?? "", desde: inteiro(v.desde) ?? 0, resistiu: v.resistiu === true, fim: umDe(v.fim, ["morte", "coma"] as const),
    teste: t ? { rodada: inteiro(t.rodada) ?? 0, dado: inteiro(t.dado) ?? 0, total: inteiro(t.total) ?? 0, passou: t.passou === true, ultimo: t.ultimo === true } : null,
  };
}
export function pedidoDeJson(v: unknown): Pedido[] {
  if (!ehObjeto(v)) return [];
  const id = texto(v.id), faz = umDe(v.faz, ["estabilizar", "reduzir"] as const);
  return id && faz ? [{ id, faz, slug: texto(v.slug) }] : [];
}
export function resultadoDeJson(v: unknown): ResultadoDoFim[] {
  if (!ehObjeto(v)) return [];
  const id = texto(v.id), slug = texto(v.slug);
  return id && slug ? [{ id, slug, valor: inteiro(v.valor), nivel: inteiro(v.nivel) ?? 1, total: inteiro(v.total) }] : [];
}
export function estadoDeJson(v: unknown): EstadoDoCorpo {
  if (!ehObjeto(v)) return ESTADO_LIMPO;
  const leve = ehObjeto(v.leve) && texto(v.leve.arma) ? { arma: v.leve.arma as string, alvos: textos(v.leve.alvos), ...(v.leve.mesma === true ? { mesma: true as const } : {}) } : null;
  return {
    semPe: v.semPe === true, cond: emOrdem(contagem(v.cond)), condEm: contagem(v.condEm), condDe: donos(v.condDe), prazos: prazosDeJson(v.prazos), vencidas: textos(v.vencidas),
    ferido: ehObjeto(v.ferido) && texto(v.ferido.por) ? { por: v.ferido.por as string, rodada: inteiro(v.ferido.rodada) ?? 0 } : null, queda: quedaDeJson(v.queda), ...(quedaDeJson(v.delirio) ? { delirio: quedaDeJson(v.delirio)! } : {}), ferimentos: (Array.isArray(v.ferimentos) ? v.ferimentos : []).flatMap(ferimentoDeJson),
    postura: umDe(v.postura, ["defensiva", "ofensiva"] as const), preparado: inteiro(v.preparado), limite: inteiro(v.limite),
    marcas: (Array.isArray(v.marcas) ? v.marcas : []).slice(0, 40).flatMap(marcaDeJson), oculto: textos(v.oculto), agarra: texto(v.agarra), leve, secundario: v.secundario === true, caidas: textos(v.caidas), soltos: soltosDeJson(v.soltos), naMao: textos(v.naMao), contido: inteiro(v.contido),
    pedidos: (Array.isArray(v.pedidos) ? v.pedidos : []).slice(0, 20).flatMap(pedidoDeJson), recarga: reciboDeJson(v.recarga),
    ...(Array.isArray(v.semReacao) && v.semReacao.length ? { semReacao: v.semReacao.slice(0, 10).flatMap((m) => (ehObjeto(m) && texto(m.por) ? [{ por: m.por as string, desde: inteiro(m.desde) ?? 0, ate: inteiro(m.ate) ?? 0 }] : [])) } : {}),
    ...(inteiro(v.puxado) ? { puxado: inteiro(v.puxado)! } : {}), ...(maquinaDeJson(v.maquina) ? { maquina: maquinaDeJson(v.maquina)! } : {}),
  };
}
