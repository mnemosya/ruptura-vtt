/**
 * As habilidades de família e de arma do Arsenal 1.5: o que se escolhe ao
 * atacar, o que vale sozinho e o que fica depois do golpe. Puro: a tela
 * mostra com estas contas e o servidor cobra com as mesmas.
 */

import type { ItemContent } from "@/lib/character/inventory";
import type { PontoAxial } from "../dominio/escalaMapa";
import { emMetros } from "./area";
import {
  AUTONOMIA, CADENCIA, COLHEITA, FANTASMA, FERIDA, FIO, IMPULSO, RASTREADORA, SINTONIA,
} from "./arsenalNoMapa";
import { type Efeito, efeitoNovo } from "./efeitos";
import type { DadoExtra, Parcela } from "./troca";

const A = "armas_";
export const SCIZZORS = `${A}fl_1_scizzors_facas_de_combate`, RAZOR = `${A}fl_1_razor_adaga`, EDGELORD = `${A}fl_2_edgelord_espada_longa`, GUILLOTINE = `${A}fl_5_guillotine_machado_de_guerra`;
export const OVERREACH = `${A}ko_7_overreach_manoplas`, JAWBREAKER = `${A}ko_18_jawbreaker_manoplas`, SLEDGE = `${A}ko_40_sledge_manoplas`;
export const WRECKER = `${A}as_127_wrecker_rifle_antimaterial`, FEIXE = `${A}carabina_de_feixe`, ARCO_VOLTAICO = `${A}metralhadora_de_arco`, VOLTAICA = `${A}pistola_voltaica`;
export const SPIRAL = `${A}sw_22_spiral_submetralhadora`;
export const VIBORA = `${A}vibora_faca_de_combate`, ESPECTRO = `${A}espectro_pistola`, FRENESI = `${A}frenesi_laminas_duplas`, BRASA = `${A}brasa_facao`, VORAGEM = `${A}voragem_machadinha`, FULMINANTE = `${A}fulminante_lanca`, VIGILIA = `${A}vigilia_arco_recurvo`, SOMBRA = `${A}sombra_besta_composta`, RUINA = `${A}ruina_katana`, MOTOSSERRA = `${A}motosserra`;
const da = (prefixo: string) => (slug: string | null | undefined): boolean => !!slug?.startsWith(A + prefixo);
export const ehRevenant = da("rv_"), ehSidewinder = da("sw_"), ehAftershock = da("as_"), ehDeadlock = da("dl_"), ehKnockout = da("ko_");
export const ehFlatline = (slug: string | null | undefined): boolean => slug === SCIZZORS || slug === RAZOR || slug === EDGELORD || slug === GUILLOTINE;
/** Vestidas: ninguém as arranca da mão. */
export const naoSeDesarma = ehKnockout;

// ── O que se escolhe ao atacar ──────────────────────────────────────

export type IdDaEscolha = "sobretensao_1" | "sobretensao_2" | "feixe" | "neurochoque" | "pulso" | "rastreadora" | "fica" | "varredura" | "uppercut" | "ariete" | "martelo" | "sismico" | "aberto" | "labareda";
export interface EscolhaDaArma {
  id: IdDaEscolha;
  nome: string;
  /** O que ela faz, em poucas palavras. */
  resumo: string;
  /** PA a mais. */
  pa: number;
  /** Munição ou carga a mais. */
  cargas: number;
  /** Só uma de cada grupo. */
  grupo: string;
  /** Uma manobra ocupa o lugar do ataque comum. */
  manobra?: true;
  /** Entra ligada. */
  ligada?: true;
  /** Pega todos num cone deste tamanho, em metros. */
  cone?: number;
}
const escolha = (id: IdDaEscolha, nome: string, resumo: string, mais: Partial<EscolhaDaArma> = {}): EscolhaDaArma => ({ id, nome, resumo, pa: 0, cargas: 0, grupo: id, ...mais });
const manobra = (id: IdDaEscolha, nome: string, resumo: string) => escolha(id, nome, resumo, { pa: 1, grupo: "manobra", manobra: true });
const aberto = (m: number, dado: string) => escolha("aberto", "Padrão aberto", `Cone de ${m} m, ${dado} em cada um`, { cone: m, grupo: "padrao" });
/** Áreas que a arma faz sem golpear: o dano é este, sem Corpo e sem as propriedades dela. */
export const DANO_DA_AREA: Partial<Record<IdDaEscolha, { dado: string; tipo: "fisico" | "energetico"; subtipo: string }>> = { labareda: { dado: "2d6", tipo: "energetico", subtipo: "igneo" }, sismico: { dado: "1d6", tipo: "fisico", subtipo: "contundente" } };
export const danoDaArea = (escolhas: readonly string[] | undefined) => (escolhas ?? []).flatMap((x) => DANO_DA_AREA[x as IdDaEscolha] ?? [])[0] ?? null;
/** Deixam o alvo Caído com sucesso padrão ou crítico. */
export const derrubam = (escolhas: readonly string[]): boolean => escolhas.includes("uppercut") || escolhas.includes("sismico");
/** Contra o Impacto Sísmico só se pode Resistir. */
export const soResiste = (escolhas: readonly string[]): boolean => escolhas.includes("sismico");
const FICA = escolha("fica", "Fica onde cair", "Continua vinculada até 30 m");
const ESCOLHAS: Readonly<Record<string, readonly EscolhaDaArma[]>> = {
  [`${A}sk_24_blue_hawk_arco_composto`]: [escolha("sobretensao_1", "Sobretensão 1d10", "O dado vira 1d10", { pa: 1, grupo: "sobretensao" }), escolha("sobretensao_2", "Sobretensão 1d12", "O dado vira 1d12", { pa: 2, grupo: "sobretensao" })],
  [`${A}sk_60_white_vulture_arco_longo`]: [escolha("sobretensao_1", "Sobretensão 1d12", "O dado vira 1d12", { pa: 1, grupo: "sobretensao" })],
  [OVERREACH]: [manobra("varredura", "Varredura Extensível", "Até duas criaturas a até 3 m")],
  [JAWBREAKER]: [manobra("uppercut", "Uppercut Propulsado", "Sucesso padrão ou crítico: Caído"), manobra("ariete", "Punho-Aríete", "Perfuração e +1d6")],
  [SLEDGE]: [manobra("martelo", "Martelo Duplo", "+1d8 contundente"), { ...manobra("sismico", "Impacto Sísmico", "Cone de 3 m, 1d6. Sucesso padrão ou crítico: Caído"), cone: 3 }],
  [`${A}bb_6_claws_escopeta_curta`]: [aberto(3, "1d6")], [`${A}bb_14_sprawl_espingarda`]: [aberto(5, "1d8")], [`${A}bb_30_blight_escopeta_pesada`]: [aberto(6, "2d6")],
  [BRASA]: [escolha("labareda", "Corte de Labareda", "Cone de 3 m, 2d6 ígneo. A lâmina se apaga", { cone: 3 })],
  [FEIXE]: [escolha("feixe", "Feixe Concentrado", "+1d6 ígneo e ignora 2 de MIT", { pa: 1, cargas: 1 })],
  [VOLTAICA]: [escolha("neurochoque", "Neurochoque", "Dano 1d4 e o alvo perde 1 Reação", { cargas: 1 })],
  [VIGILIA]: [escolha("pulso", "Pulso Batedor", "Mostra quem está a até 10 m do impacto", { pa: 1 }), escolha("rastreadora", "Marca Rastreadora", "Direção e distância até 100 m", { ligada: true })],
};
export const escolhasDaArma = (slug: string | null | undefined, arremesso: boolean): readonly EscolhaDaArma[] => (ehRevenant(slug) ? (arremesso ? [FICA] : []) : ESCOLHAS[slug ?? ""] ?? []);
/** Só as que a arma tem, e uma por grupo. */
export function escolhasValidas(slug: string | null | undefined, arremesso: boolean, pedidas: unknown): EscolhaDaArma[] {
  const l = Array.isArray(pedidas) ? pedidas : [], usados = new Set<string>();
  return escolhasDaArma(slug, arremesso).filter((x) => l.includes(x.id) && !usados.has(x.grupo) && !!usados.add(x.grupo));
}
/** Liga ou desliga uma, tirando a outra do mesmo grupo. */
export function alternar(slug: string | null | undefined, arremesso: boolean, atuais: readonly string[], id: string): string[] {
  const todas = escolhasDaArma(slug, arremesso), x = todas.find((q) => q.id === id);
  if (!x || atuais.includes(id)) return atuais.filter((q) => q !== id);
  return [...atuais.filter((q) => todas.find((y) => y.id === q)?.grupo !== x.grupo), id];
}
/** O Feixe Concentrado pede quem ainda não se deslocou neste turno. */
export const semSeDeslocar = (id: string): boolean => id === "feixe";
export const METROS_DA_VARREDURA = 3, ENTRE_OS_DA_VARREDURA = 2;

// ── O golpe ─────────────────────────────────────────────────────────

/** A partir de quantos metros o projétil Aftershock chega na segunda etapa, e o dado que ele passa a causar. */
const ACELERA: Readonly<Record<string, { m: number; dado: string }>> = {
  [`${A}as_10_overdrive_pistola_pesada`]: { m: 10, dado: "1d12" }, [`${A}as_65_runaway_carabina`]: { m: 15, dado: "2d8" }, [`${A}as_762_redshift_rifle_de_assalto`]: { m: 20, dado: "2d10" },
  [`${A}as_86_terminal_rifle_de_precisao`]: { m: 30, dado: "2d12" }, [WRECKER]: { m: 30, dado: "3d10" },
};
export const aceleraA = (slug: string | null | undefined): { m: number; dado: string } | null => ACELERA[slug ?? ""] ?? null;
export const acelerou = (slug: string | null | undefined, metros: number | null | undefined): boolean => { const a = aceleraA(slug); return !!a && metros != null && metros >= a.m; };

const DADO_DA_ESCOLHA: Readonly<Record<string, Partial<Record<IdDaEscolha, string>>>> = {
  [`${A}sk_24_blue_hawk_arco_composto`]: { sobretensao_1: "1d10", sobretensao_2: "1d12" }, [`${A}sk_60_white_vulture_arco_longo`]: { sobretensao_1: "1d12" }, [VOLTAICA]: { neurochoque: "1d4" },
  [`${A}bb_6_claws_escopeta_curta`]: { aberto: "1d6" }, [`${A}bb_14_sprawl_espingarda`]: { aberto: "1d8" }, [`${A}bb_30_blight_escopeta_pesada`]: { aberto: "2d6" },
};
export const coneDasEscolhas = (l: readonly EscolhaDaArma[]): number | null => l.find((x) => x.cone)?.cone ?? null;
/** O dado que entra no lugar do dado da arma; `null` = o dela mesmo. */
export function dadoNoLugar(slug: string | null | undefined, metros: number | null | undefined, escolhas: readonly string[] = []): string | null {
  const trocado = escolhas.flatMap((x) => DADO_DA_ESCOLHA[slug ?? ""]?.[x as IdDaEscolha] ?? [])[0];
  return trocado ?? (acelerou(slug, metros) ? aceleraA(slug)!.dado : null);
}
/** A arma com o dado que este golpe usa. */
export function comODado<I extends Pick<ItemContent, "slug" | "danoBase" | "modosAtaque">>(item: I | null, metros: number | null | undefined, escolhas: readonly string[] = []): I | null {
  const dado = item && dadoNoLugar(item.slug, metros, escolhas);
  return dado ? { ...item!, danoBase: dado, modosAtaque: item!.modosAtaque?.map((m) => ({ ...m, dado_dano: dado })) } : item;
}
const tem = (item: { descricao_longa?: string } | null | undefined, regra: string): boolean => (item?.descricao_longa ?? "").replace(/\*/g, "").includes(`${regra}:`);
export const METROS_DO_MANEJO = 5;
/** Manejo Difícil, no teste. */
export const ajustesDaArma = (item: { descricao_longa?: string } | null | undefined, metros: number | null | undefined): Parcela[] =>
  (metros != null && metros <= METROS_DO_MANEJO && tem(item, "Manejo Difícil") ? [{ nome: "Manejo Difícil", valor: -1 }] : []);

const PERFURA_MAIS = 2;
export interface DoGolpe {
  extras: DadoExtra[];
  /** Quanto de MIT a Perfuração ignora, quando não é 1. */
  ignoraMit: number | null;
  gastaMit: number | null;
  dobraPd: boolean;
  perfuracao: boolean;
  propriedades: string[];
}
const extra = (nome: string, lados = 4, efeitoId: string | null = null, n?: number): DadoExtra => ({ nome, sinal: 1, mod: 0, efeitoId, lados, ...(n !== undefined ? { n } : {}) });
export const RESSONANCIA = "Ressonância", CADENCIA_NO_GOLPE = "Cadência Ressonante";
/** O que a habilidade põe no golpe contra este alvo. */
export function doGolpe(x: { item: Pick<ItemContent, "slug" | "danoBase"> & { descricao_longa?: string } | null; metros: number | null; escolhas: readonly string[]; /** Com Mirar. */ mira: boolean; efeitos: readonly Efeito[]; de: string; alvo: string; arma: string | null }): DoGolpe {
  const slug = x.item?.slug ?? "", com = (id: IdDaEscolha) => x.escolhas.includes(id), longe = acelerou(slug, x.metros), sintonia = x.arma ? sintoniaDe(x.efeitos, x.de, x.arma) : null, ressoa = sintonia?.em === x.alvo ? sintonia : null, acesa = slug === BRASA && !com("labareda") && !!x.arma && !!acesaDe(x.efeitos, x.de, x.arma);
  const lados = Number(/d(\d+)/.exec(dadoNoLugar(slug, x.metros, x.escolhas) ?? x.item?.danoBase ?? "")?.[1] ?? 0);
  return {
    extras: [
      ...(ressoa && (slug === SCIZZORS || slug === RAZOR) ? [extra(RESSONANCIA, 4, ressoa.id)] : []),
      // Não soma nada: só marca que a rodada já deu a Cadência.
      ...(ressoa && slug === EDGELORD ? [extra(CADENCIA_NO_GOLPE, 4, ressoa.id, 0)] : []),
      ...(com("ariete") ? [extra("Punho-Aríete", 6)] : []), ...(com("martelo") ? [extra("Martelo Duplo", 8)] : []),
      ...(com("feixe") ? [extra("Ígneo", 6)] : []), ...(acesa ? [extra("Ígneo")] : []), ...(slug === FULMINANTE ? [extra("Elétrico")] : []),
      ...(x.mira && lados && tem(x.item, "Tiro Calculado") ? [extra("Tiro Calculado", lados)] : []),
    ],
    ignoraMit: longe || com("feixe") ? PERFURA_MAIS : null, gastaMit: ressoa && slug === GUILLOTINE ? 3 : null, dobraPd: longe && slug === WRECKER, perfuracao: com("ariete"),
    propriedades: [...(acesa ? ["queimadura"] : []), ...(slug === FULMINANTE ? ["atordoamento"] : [])],
  };
}

/** O que cada golpe leva gravado, para o que vem depois dele e para a cena. */
export interface HabilidadeDoGolpe {
  escolhas: string[];
  /** A lâmina que fica sintonizada com quem este golpe acertar. */
  sintoniza?: { id: string; nome: string };
  /** O alvo já estava sintonizado com a lâmina. */
  ressoa?: true;
  /** O projétil chegou na segunda etapa. */
  acelera?: true;
  /** Este é o segundo impacto de outro golpe do mesmo ataque. */
  desvioDe?: string;
  /** De quem os disparos vieram: no segundo impacto, ou somados a um golpe direto. */
  origens?: { tokenId: string; disparos: number }[];
  /** Armas chamadas de volta: onde cada uma estava. */
  chamada?: PontoAxial[];
  /** A outra lâmina do par. */
  outra?: { id: string; nome: string };
  /** A lâmina está em chamas. */
  acesa?: true;
}
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : null);
const txt = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const coisa = (v: unknown): { id: string; nome: string } | null => { const x = obj(v), id = txt(x?.id); return id ? { id, nome: txt(x!.nome) ?? "Arma" } : null; };
export function habilidadeDeJson(v: unknown): HabilidadeDoGolpe | null {
  const x = obj(v);
  if (!x) return null;
  const sintoniza = coisa(x.sintoniza), outra = coisa(x.outra), de = txt(x.desvioDe);
  const origens = (Array.isArray(x.origens) ? x.origens : []).slice(0, 12).flatMap((y) => { const d = obj(y), tokenId = txt(d?.tokenId), n = Math.trunc(Number(d?.disparos)); return tokenId && n >= 1 ? [{ tokenId, disparos: n }] : []; });
  const chamada = (Array.isArray(x.chamada) ? x.chamada : []).slice(0, 6).flatMap((y) => { const p = obj(y), q = p?.q, r = p?.r; return typeof q === "number" && typeof r === "number" ? [{ q, r }] : []; });
  return {
    escolhas: (Array.isArray(x.escolhas) ? x.escolhas : []).filter((y): y is string => typeof y === "string"), ...(sintoniza ? { sintoniza } : {}), ...(outra ? { outra } : {}), ...(de ? { desvioDe: de } : {}),
    ...(origens.length ? { origens } : {}), ...(chamada.length ? { chamada } : {}), ...(x.ressoa === true ? { ressoa: true as const } : {}), ...(x.acelera === true ? { acelera: true as const } : {}), ...(x.acesa === true ? { acesa: true as const } : {}),
  };
}

// ── Flatline ────────────────────────────────────────────────────────

/** Com quem a lâmina desta pessoa está sintonizada. */
export const sintoniaDe = (efeitos: readonly Efeito[], de: string, arma: string): Efeito | null => efeitos.find((e) => e.magia === SINTONIA && e.de === de && e.arma?.id === arma) ?? null;
export const cadenciaDe = (efeitos: readonly Efeito[], de: string, arma: string | null, alvo: string): Efeito | null => efeitos.find((e) => e.magia === CADENCIA && e.de === de && e.em === alvo && !!arma && e.arma?.id === arma) ?? null;
/** `golpeou` acertou `alvo`: qual lâmina fica sintonizada, e o que acaba com isso. `null` = tudo já estava como fica. */
export function sintonizar(efeitos: readonly Efeito[], x: { id: string; de: string; alvo: string; golpeou: string; fica: { id: string; nome: string } }): Efeito | null {
  const atual = sintoniaDe(efeitos, x.de, x.fica.id), propria = x.golpeou === x.fica.id ? null : sintoniaDe(efeitos, x.de, x.golpeou), quebra = propria && propria.em !== x.alvo ? propria : null;
  if (atual?.em === x.alvo && !quebra) return null;
  const antes = [atual, quebra].filter((e): e is Efeito => !!e);
  return efeitoNovo({ id: x.id, magia: SINTONIA, de: x.de, em: x.alvo, vertente: 0, arma: x.fica, feito: true, texto: "até acertar outra criatura ou encerrar um turno sem atacar esta", usadoEm: atual?.em === x.alvo ? atual.usadoEm : null, ...(antes.length ? { antes } : {}) });
}
/** O golpe que a chamada das armas Revenant dá em quem está no caminho: a primeira faz o golpe, as outras somam o próprio dado. */
export const extrasDaChamada = (outras: readonly Pick<ItemContent, "nome" | "danoBase">[]): DadoExtra[] =>
  outras.flatMap((i) => { const m = /^(\d*)d(\d+)/.exec(i.danoBase ?? ""); return m ? [{ nome: i.nome, sinal: 1 as const, mod: 0, efeitoId: null, lados: Number(m[2]), n: Number(m[1] || 1) }] : []; });
/** Outra igual na outra mão. */
export const outraDoPar = <I extends { id: string; itemSlug: string; estado: string; quantidade: number }>(inventario: readonly I[] | null | undefined, arma: I | null | undefined, caidas: readonly string[]): I | null =>
  (arma && (arma.itemSlug === SCIZZORS || arma.itemSlug === FRENESI) ? inventario?.find((i) => i.id !== arma.id && i.itemSlug === arma.itemSlug && i.estado === "empunhado" && !caidas.includes(i.id)) ?? null : null);

// ── Revenant ────────────────────────────────────────────────────────

export const METROS_DO_VINCULO = 30, MAXIMO_VINCULADAS = 3;
interface Peca { id: string; nome: string; para: PontoAxial }
const metros = (a: PontoAxial, b: PontoAxial) => { const p = emMetros(a), q = emMetros(b); return Math.hypot(p.x - q.x, p.y - q.y); };
/** As que ainda atendem ao chamado: até 30 m, e só as três últimas. */
export const vinculadas = <T extends Peca>(soltos: readonly T[], revenant: (arma: string) => boolean, eu: PontoAxial): T[] =>
  soltos.filter((s) => revenant(s.id.split("#")[0]) && metros(s.para, eu) <= METROS_DO_VINCULO + 0.01).slice(-MAXIMO_VINCULADAS);
/** As peças voltam à mão. */
export const semAsPecas = (x: { caidas: readonly string[]; soltos: readonly { id: string; nome: string; de: PontoAxial; para: PontoAxial; em?: string }[] }, ids: readonly string[]) => ({ caidas: x.caidas.filter((i) => !ids.includes(i)), soltos: x.soltos.filter((s) => !ids.includes(s.id)) });
/** Quais peças passam por dentro desta criatura ao voltar em linha reta. `raio` dela, em metros. */
export function atravessam<T extends Peca>(pecas: readonly T[], eu: PontoAxial, alvo: PontoAxial, raio: number): T[] {
  const b = emMetros(eu), c = emMetros(alvo);
  return pecas.filter((p) => {
    const a = emMetros(p.para), dx = b.x - a.x, dy = b.y - a.y, n = dx * dx + dy * dy, t = n ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / n)) : 0;
    return Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) <= raio;
  });
}

// ── Sidewinder ──────────────────────────────────────────────────────

export const METROS_DO_DESVIO = 5;
/** O que faz um disparo passar pela cobertura parcial. */
export const ignoraParcial = (slug: string | null | undefined, ajustes: readonly { nome: string }[]): boolean => ehSidewinder(slug) || ajustes.some((x) => x.nome === "Prumo");
/** Na Rajada da Spiral, cada disparo desvia por conta própria; nas outras, vão todos juntos. */
export const reparteOsDesvios = (slug: string | null | undefined): boolean => slug === SPIRAL;
export const METROS_DO_PULSO = 10;

// ── Cristalídeo e ferramentas ───────────────────────────────────────

export const acesaDe = (efeitos: readonly Efeito[], de: string, arma: string): Efeito | null => efeitos.find((e) => e.magia === FIO && e.de === de && e.arma?.id === arma) ?? null;
export const MAXIMO_VITALIDADE = 3;
/** As cargas guardadas na Voragem ficam em `esferas`. */
export const vitalidadeDe = (efeitos: readonly Efeito[], de: string, arma: string): Efeito | null => efeitos.find((e) => e.magia === COLHEITA && e.de === de && e.arma?.id === arma) ?? null;
export const impulsoDe = (efeitos: readonly Efeito[], de: string): Efeito | null => efeitos.find((e) => e.magia === IMPULSO && e.em === de) ?? null;
export const METROS_DO_IMPULSO = 3;
export const rastreadoPor = (efeitos: readonly Efeito[], de: string): Efeito | null => efeitos.find((e) => e.magia === RASTREADORA && e.de === de) ?? null;
/** Quem sofreu a Ferida Persistente não recupera PV. */
export const semRecuperar = (efeitos: readonly Efeito[], quem: string): Efeito | null => efeitos.find((e) => e.magia === FERIDA && e.em === quem) ?? null;
/** Disparo Velado: o registro de todos não diz de que arma saiu, e o que desenha o caminho vai à parte, só para quem atirou e o narrador. */
export const VELADA = "velada", VELADA_NO_REGISTRO = "arma_velada", DISPARO_VELADO: Parcela = { nome: "Disparo Velado", valor: -1 };
/** Os projéteis que a própria arma faz, e as cargas da Motosserra. */
export const PROJETEIS_FANTASMA = 3, AUTONOMIA_MAX = 6;
/** Os que faltam na Espectro ficam no combate, em `esferas`: fora dele ela está sempre cheia. */
export const fantasmaDe = (efeitos: readonly Efeito[], de: string, arma: string): Efeito | null => efeitos.find((e) => e.magia === FANTASMA && e.em === de && e.arma?.id === arma) ?? null;
/** Recupera 1 no início do turno. */
export const recuperaFantasma = (efeitos: readonly Efeito[], de: string): Efeito[] => efeitos.flatMap((e) => (e.magia !== FANTASMA || e.em !== de ? [e] : (e.esferas ?? 0) + 1 >= PROJETEIS_FANTASMA ? [] : [{ ...e, esferas: (e.esferas ?? 0) + 1 }]));
/** Quantos projéteis há para o próximo ataque, por arma; o turno que ele abre já conta. */
export const projeteisDe = (efeitos: readonly Efeito[], de: string, aberto: boolean): Record<string, number> => Object.fromEntries((aberto ? efeitos : recuperaFantasma(efeitos, de)).flatMap((e) => (e.magia === FANTASMA && e.em === de && e.arma ? [[e.arma.id, e.esferas ?? 0]] : [])));
/** Cargas da Motosserra: só ela conta assim. */
export const autonomiaDe = (i: { itemSlug: string; municaoAtual?: number } | null | undefined): number | null => (i?.itemSlug === MOTOSSERRA ? Math.max(0, Math.min(AUTONOMIA_MAX, i.municaoAtual ?? AUTONOMIA_MAX)) : null);
/** A Motosserra gasta 1 carga por rodada em que ataca. */
export const jaGastouAutonomia = (efeitos: readonly Efeito[], de: string, arma: string, rodada: number): boolean => efeitos.some((e) => e.magia === AUTONOMIA && e.em === de && e.arma?.id === arma && e.usadoEm === rodada);
