/**
 * A troca de ataque e defesa: as contas e a leitura do que está gravado.
 * Puro — sem React, sem rede. O servidor (`acoes/trocaActions.ts`) e a faixa
 * na tela usam as MESMAS contas daqui.
 *
 * Cada alvo é um ataque próprio no registro da mesa (`workflowId`); a Rajada
 * em mais de um alvo é um teste só, então os ataques dividem o `grupoId`.
 */

import type { DadoDeSobrecarga } from "./dadoDeSobrecarga";
import { armaduraDoRegistro, type ArmaduraNoRegistro } from "@/lib/vtt/armadura";
import { type Substituida, substituidaDeJson } from "./substituir";
import { resolveMarginBand, type BodyRegion } from "@/lib/character/attack";
import type { TableLogEntry } from "@/lib/table";
import { comDispersao, type Dispersao } from "@/lib/character/weaponRange";
import { acertaCobertura, ajusteDaCobertura, grauValido, type Grau } from "./cobertura";
import { criticoDeJson, ehCritico, empurraoDeJson, propriedadesDoCritico, type Critico, type EmpurraoDoCritico, type PropriedadeDeCritico } from "./criticos";
import type { Ferimento, Parte, TipoDeFerimento } from "./estado";
import { type HabilidadeDoGolpe, habilidadeDeJson } from "./familias";
import { SEM_REACAO, type DefesaPreferida } from "./modelo";

export type TipoDeDefesa = "esquivar" | "bloquear" | "aparar";
export const NOME_DA_DEFESA: Record<TipoDeDefesa, string> = { esquivar: "Esquivar", bloquear: "Bloquear", aparar: "Aparar" };
export interface Parcela { nome: string; valor: number }
/** O slug de quem ataca sem arma. */
export const DESARMADO = "desarmado";
/** A arma do catálogo que golpeou ou aparou: é ela que escolhe a cena no mapa. */
export interface ArmaUsada { slug: string; /** A categoria no catálogo. */ subtipo: string | null; /** Só nas armas com mais de um. */ modo: string | null; propriedades: string[]; /** A flecha ou o virote do disparo. */ flecha?: string }

/** O nome gravado quando o alvo não se defende. */
export const SEM_DEFESA = "Sem defesa";
/** Sem defesa, a margem é contra uma CD do narrador (cap. 21), que começa daqui: Trivial (cap. 11). */
export const CD_SEM_DEFESA = 4;
/** A CD pode ser negativa. */
const CD_MINIMA = -30, CD_MAXIMA = 30;
export const cdDoAtaqueValida = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= CD_MINIMA && n <= CD_MAXIMA;
/** `cd`: já com a cobertura. `podeErrar`: ataque à distância; o corpo a corpo acerta com margem mínima 0. */
export interface ContraACd { cd: number; podeErrar: boolean }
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

/** Vem da criatura atacada, e não de quem ataca. */
export const daCriatura = (p: Parcela): boolean => p.nome === "Ponto cego" || p.nome.startsWith("Alvo ");
/** Um dado contra vários: as parcelas que valem para todos e as que são só de cada um, na mesma ordem das listas. `deCada`: as que ficam com cada um mesmo quando todos têm. */
export function emComum(listas: readonly (readonly Parcela[])[], deCada: (p: Parcela) => boolean = () => false): { comuns: Parcela[]; proprias: Parcela[][] } {
  const tem = (l: readonly Parcela[], p: Parcela) => l.some((q) => q.nome === p.nome && q.valor === p.valor), comuns = (listas[0] ?? []).filter((p) => !deCada(p) && listas.every((l) => tem(l, p)));
  return { comuns, proprias: listas.map((l) => l.filter((p) => !tem(comuns, p))) };
}

/** O que entra na defesa além de Atributo e Perícia. */
export function ajustesDaDefesa(a: { reacao: boolean; ajuste: number; cobertura?: Grau; escudo?: 0 | 1 | 2; /** Prumo. */ ignoraParcial?: boolean }): Parcela[] {
  return [...ajusteDaCobertura(a.cobertura ?? 0, a.escudo ?? 0, a.ignoraParcial === true), { nome: "Ajuste", valor: a.ajuste }, { nome: "Sem Reação", valor: a.reacao ? 0 : SEM_REACAO }].filter((x) => x.valor !== 0);
}

const MARGEM_SEM_CRITICO = 6;
export interface Desfecho { margem: number; acertou: boolean; bloqueou: boolean; faixa: ReturnType<typeof resolveMarginBand>["band"]; regioes: BodyRegion[] }

/** Empate é de quem ataca, menos no Bloquear com escudo. `defesa: null` = não se defendeu. */
export function desfecho(totalAtaque: number, defesa: { tipo: TipoDeDefesa; total: number } | null, /** O segundo impacto nunca é crítico. */ semCritico = false, /** O que vale quando não há defesa. */ sem: ContraACd = { cd: CD_SEM_DEFESA, podeErrar: false }): Desfecho {
  const cheia = defesa ? totalAtaque - defesa.total : Math.max(sem.podeErrar ? -Infinity : 0, totalAtaque - sem.cd), margem = semCritico ? Math.min(MARGEM_SEM_CRITICO, cheia) : cheia;
  const segura = margem < 0 || (margem === 0 && defesa?.tipo === "bloquear");
  const f = resolveMarginBand(segura ? -1 : margem);
  return { margem, acertou: !segura, bloqueou: segura && defesa?.tipo === "bloquear", faixa: f.band, regioes: f.allowedRegions };
}

/** Tudo o que se soma ao dado da defesa. */
export const modificadorDaDefesa = (bonus: number, reacao: boolean): number => bonus + (reacao ? 0 : SEM_REACAO);

/** O nome desta defesa na tela. */
export const nomeDaDefesa = (o: Pick<OpcaoDeDefesa, "tipo" | "nome">): string => o.nome ?? NOME_DA_DEFESA[o.tipo];
/** Só dá para Resistir: Corpo com a melhor entre Vigor e Mobilidade. */
export const RESISTIR = "Resistir";
export const resistir = (quem: { corpo: number; vigor: number; mobilidade: number; incapaz: boolean }): OpcaoDeDefesa[] => {
  const m = quem.mobilidade > quem.vigor, valor = m ? quem.mobilidade : quem.vigor;
  return quem.incapaz ? [] : [{ tipo: "esquivar", nome: RESISTIR, parcelas: [{ nome: "Corpo", valor: quem.corpo }, { nome: m ? "Mobilidade" : "Vigor", valor }].filter((x) => x.valor !== 0), bonus: quem.corpo + valor }];
};
export interface OpcaoDeDefesa { tipo: TipoDeDefesa; /** Quando não é o de sempre. */ nome?: string; parcelas: Parcela[]; bonus: number; /** A do Aparar. */ arma?: ArmaUsada }

/** Bloquear pede escudo inteiro; Aparar, arma com a propriedade e um golpe corpo a corpo. */
export function defesasPossiveis(quem: { corpo: number; reflexos: number; luta: number; pdDoEscudo: number; armaDeAparar: boolean; /** Qual delas, se veio do catálogo. */ aparaCom?: ArmaUsada | null; incapaz: boolean }, corpoACorpo: boolean): OpcaoDeDefesa[] {
  if (quem.incapaz) return [];
  const op = (tipo: TipoDeDefesa, pericia: string, valor: number): OpcaoDeDefesa =>
    ({ tipo, parcelas: [{ nome: "Corpo", valor: quem.corpo }, { nome: pericia, valor }].filter((x) => x.valor !== 0), bonus: quem.corpo + valor });
  return [
    ...(corpoACorpo && quem.armaDeAparar ? [{ ...op("aparar", "Luta", quem.luta), ...(quem.aparaCom ? { arma: quem.aparaCom } : {}) }] : []),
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
/** `sobrecarga`: quem atacou ainda pode trocar o dado, porque ninguém foi atingido ou porque alguém espera por ele para trocar o da defesa. `escolha`: é a vez de quem se defendeu. */
export type FaseDaTroca = "sobrecarga" | "escolha" | "defesa" | "regiao" | "dano" | "ferimento" | "fim" | "cancelada";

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
  /** Com que aparou. Os ataques de antes deste campo não têm. */
  arma?: ArmaUsada | null;
}
/** Cobertura Total: o ataque não passa, e ninguém rola. */
export const COBERTURA_TOTAL = "Cobertura Total";
/** O Pacote pediu um PA que quem atacou não tinha: o ataque falha antes de sair. */
export const SEM_PA_DO_PACOTE = "Pacote";
/** Outro dado no ataque não muda nada. */
export const semDefesaPossivel = (nome: string | null | undefined): boolean => nome === COBERTURA_TOTAL || nome === SEM_PA_DO_PACOTE;
/** `golpe`: o ataque de que esta defesa é. `dados`: o que tinha caído e o que caiu agora; vale o da posição `vale`. */
export interface LaplaceFeita { modo: "antecipa" | "segundo"; para: Lutador; lado?: "ataque" | "defesa"; golpe?: string; dados?: [number, number]; vale?: 0 | 1 }
/** Hesitação, Pacote, Usurpação ou Laplace nesta ação. `pegou`: mudou alguma coisa nela. */
export interface ReacaoNaAcao {
  id: string; magia: string; por: Lutador; pegou: boolean;
  /** O que o Pacote cobrou de quem agiu. */ pa?: number;
  /** Faltou esse PA: a ação falhou. */ faltou?: true;
  /** Usurpação: para quem a ação foi, e para quem ela ia. */ novo?: Lutador; era?: Lutador;
  laplace?: LaplaceFeita;
  desfeita?: true;
}
function laplaceFeita(v: unknown): LaplaceFeita | null {
  const p = (v ?? {}) as P, para = lutador(p.para), modo = p.modo === "antecipa" || p.modo === "segundo" ? p.modo : null, d = Array.isArray(p.dados) ? p.dados.filter((n): n is number => typeof n === "number") : [];
  return para && modo ? { modo, para, ...(p.lado === "ataque" || p.lado === "defesa" ? { lado: p.lado } : {}), ...(txt(p, "golpe") ? { golpe: txt(p, "golpe")! } : {}), ...(d.length === 2 ? { dados: [d[0], d[1]] as [number, number], vale: p.vale === 1 ? 1 as const : 0 as const } : {}) } : null;
}
export const reacoesDeJson = (v: unknown): ReacaoNaAcao[] => (Array.isArray(v) ? v : []).flatMap((x) => {
  const p = (x ?? {}) as P, id = txt(p, "id"), magia = txt(p, "magia"), por = lutador(p.por);
  return id && magia && por ? [{ id, magia, por, pegou: p.pegou === true, ...(num(p, "pa") ? { pa: num(p, "pa")! } : {}), ...(p.faltou === true ? { faltou: true as const } : {}), ...(p.desfeita === true ? { desfeita: true as const } : {}),
    ...(lutador(p.novo) ? { novo: lutador(p.novo)! } : {}), ...(lutador(p.era) ? { era: lutador(p.era)! } : {}), ...(laplaceFeita(p.laplace) ? { laplace: laplaceFeita(p.laplace)! } : {}) }] : [];
});
/** Uma arma que depende de um sistema para atirar: o que o Pacote alcança. */
export const usaSistema = (arma: Pick<ArmaUsada, "subtipo"> | null | undefined): boolean => arma?.subtipo === "ARMAS DE FOGO" || arma?.subtipo === "ARMAS DE ENERGIA";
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
export interface DadoExtra { nome: string; sinal: 1 | -1; mod: number; efeitoId: string | null; lados?: number; n?: number; /** Vale só o maior dos `n` dados. */ maior?: true; /** Só metade dos dados e do `mod` entra. */ metade?: true }
/** Um projétil que não vai em linha reta. */
export interface Quique { ponto: { q: number; r: number }; por: "ricochete" | "cama" }
/** `aberto`: passou no teste e ainda não disse para onde sai. */
export interface Sobressalto { por: Lutador; dado: number; /** `dado` é o de Sobrecarga. */ sobrecarga?: true; total: number; passou: boolean; aberto: boolean; destino: { q: number; r: number } | null }
export interface Defletir { por: Lutador; dado: number; total: number }
export interface AlvoDaTroca {
  workflowId: string;
  /** O narrador encerrou antes do dano: `fase` é "fim", sem resultado. */ encerrado: boolean;
  logId: string;
  /** Quem foi atacado, mesmo se outro bloqueou por ele. */
  alvo: Lutador;
  disparos: number;
  /** O resultado do ataque contra ele. Na Rajada dividida o dado é um só, e o que depende da distância é de cada alvo. */
  total: number;
  parcelas: Parcela[];
  danoFormula: string | null;
  fase: FaseDaTroca;
  /** Quem tentou bloquear por ele e não conseguiu. */
  bloqueioFalhou: Lutador | null;
  /** Este pedido de defesa: Prumo e afins regravam o ataque sem abrir outro. */
  chave: string;
  /** Com a Liberação automática, a tela de quem atacou responde por este PN. `nada` = ele não tem como se defender. */
  sozinha: "rola" | "nada" | null;
  /** Só na tela do narrador, até o dano sair: com que mais ele podia ter se defendido, com o mesmo dado. */
  correcao: { opcoes: OpcaoDeDefesa[]; escudo: 0 | 1 | 2; dado: number; tipo: TipoDeDefesa | null; ajuste: number; grau: Grau; /** O que o PN fez antes de qualquer correção. */ era: { tipo: TipoDeDefesa | null; reacao: boolean } } | null;
  /** Só na tela do narrador: a defesa automática já rolada. */
  proposta: { tipo: TipoDeDefesa; dado: number; reacao: boolean } | null;
  defesa: DefesaFeita | null;
  /** O Dado de Sobrecarga que caiu com a defesa. */ sobrecarga: DadoDeSobrecarga | null;
  /** Trocar o dado muda o resultado, e quem se defendeu ainda não disse. */ escolhe: boolean;
  /** A CD que vale se ele não se defender, sem a cobertura. */ cd: number;
  /** Sem defesa, este ataque ainda pode errar. */ podeErrar: boolean;
  margem: number | null;
  acertou: boolean;
  bloqueou: boolean;
  regioes: BodyRegion[];
  /** O que o alvo veste em cada Região. Do PN, só onde há armadura. */ armadura: ArmaduraNoRegistro | null;
  /** O tipo e o subtipo do dano como o livro grava: "fisico", "perfurante". */ danoCru: { tipo: string | null; subtipo: string | null };
  regiao: BodyRegion | null;
  /** Rolado, já com o ajuste da margem. */
  dano: number | null;
  /** Dados a mais ou a menos que as magias põem no dano. */
  extras: DadoExtra[];
  /** Arma com Dispersão: `perto` ignora a cobertura parcial colada no alvo; `longe` causa metade do dano. */
  dispersao: Dispersao | null;
  /** A habilidade da arma neste golpe, e o que ela pôs nele. */
  habilidade: HabilidadeDoGolpe | null;
  /** Trajetória Serpentina: acertou, e quem atacou ainda não disse se o projétil segue. */
  desvia: boolean;
  /** Para onde ele já mandou os disparos. Lista vazia = não desviou. */
  segue: { tokenId: string; disparos: number }[] | null;
  sobressalto: Sobressalto | null;
  /** Alguém tentou desviar o projétil e não conseguiu. */
  defletir: Defletir | null;
  tipoDano: string | null;
  /** O nome do tipo que a arma causa, já antes de rolar: "perfurante". */
  nomeDoTipo: string | null;
  /** O dano rolado, separado por tipo: 6 cortante e 4 ígneo. */
  partes: ParteDoDano[];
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
  /** O golpe foi um sucesso crítico, com ou sem propriedade. */
  critico: boolean;
  propriedades: PropriedadeDeCritico[];
  /** O que as propriedades fizeram, depois de o dano valer. */
  doCritico: Critico | null;
  /** Até onde o Empurrão levou o alvo; `null` enquanto a tela do narrador não disse. */
  empurrao: EmpurraoDoCritico | null;
}
export interface Troca {
  /** O narrador encerrou o que ainda faltava neste ataque. */ encerrada: boolean;
  grupoId: string;
  sceneId: string;
  rodada: number | null;
  /** Quando o ataque foi feito e a última mudança, em ms. */
  em: number;
  mudou: number;
  atacante: Lutador;
  arma: string;
  /** `null`: magia, arma feita pelo Arsenal Improvisado ou ataque de antes deste campo. */
  armaUsada: ArmaUsada | null;
  /** O elemento da Rajada Elemental, na ordem das escolhas dela. */ elemento: number | null;
  /** O efeito de onde saíram as Esferas de Impacto. */ esferasId: string | null;
  /** Surto de Discrição: nada toca no mapa. */ discreta: boolean;
  corpoACorpo: boolean;
  /** Bala, flecha ou arma arremessada: o que o Prumo corrige. */
  projetil: boolean;
  quique: Quique | null;
  dado: number;
  parcelas: Parcela[];
  total: number;
  /** O Dado de Sobrecarga rolado junto e o que foi feito dele. */
  sobrecarga: DadoDeSobrecarga | null;
  /** O dado que caiu primeiro, quando foi trocado. */
  dadoNormal: number;
  pa: number;
  municao: number;
  /** As Reações que entraram neste ataque. */ reacoes: ReacaoNaAcao[];
  /** Usurpação: o que a máquina fez no lugar deste ataque. */ substituida: Substituida | null; /** O mesmo, já desfeito. */ desfez: Substituida | null;
  /** Faltou o PA do Pacote: nada saiu da arma. */ engasgou: boolean;
  alvos: AlvoDaTroca[];
  fase: FaseDaTroca;
  /** A Região ou o dano de alguém espera. */ prende: boolean;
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
export const armaUsadaDe = (v: unknown): ArmaUsada | null => {
  const p = (v ?? {}) as P, slug = txt(p, "slug");
  return slug ? { slug, subtipo: txt(p, "subtipo"), modo: txt(p, "modo"), propriedades: Array.isArray(p.propriedades) ? p.propriedades.filter((x): x is string => typeof x === "string") : [], ...(txt(p, "flecha") ? { flecha: txt(p, "flecha")! } : {}) } : null;
};
export const opcoesDeJson = (v: unknown): OpcaoDeDefesa[] => (Array.isArray(v) ? v : []).flatMap((x) => {
  const o = (x ?? {}) as P, tipo = tipoDeDefesa(o.tipo), arma = armaUsadaDe(o.arma);
  return tipo ? [{ tipo, ...(txt(o, "nome") ? { nome: txt(o, "nome")! } : {}), parcelas: parcelas(o.parcelas), bonus: num(o, "bonus") ?? 0, ...(arma ? { arma } : {}) }] : [];
});
const REGIOES: readonly string[] = ["cabeca", "tronco", "bracos", "pernas"];
const ehRegiao = (v: unknown): v is BodyRegion => typeof v === "string" && REGIOES.includes(v);

export const extrasDe = (p: P): DadoExtra[] => (Array.isArray(p.extras) ? p.extras : []).flatMap((x) => {
  const e = (x ?? {}) as P, nome = txt(e, "nome");
  const n = num(e, "n"), lados = num(e, "lados");
  return nome ? [{ nome, sinal: e.sinal === -1 ? -1 as const : 1 as const, mod: num(e, "mod") ?? 0, efeitoId: txt(e, "efeitoId"), ...(lados && lados > 1 ? { lados: Math.trunc(lados) } : {}), ...(n !== null ? { n: Math.max(0, Math.min(10, Math.trunc(n))) } : {}), ...(e.maior === true ? { maior: true as const } : {}), ...(e.metade === true ? { metade: true as const } : {}) }] : [];
});
/** O que cada golpe do grupo soma: o que vale uma vez por rodada entra só no primeiro que acerta. */
export function extrasDosGolpes(alvos: readonly Pick<AlvoDaTroca, "workflowId" | "dano" | "extras">[], golpes: readonly Pick<AlvoDaTroca, "workflowId" | "extras">[]): DadoExtra[][] {
  const umaVez = (x: DadoExtra) => (x.efeitoId && x.nome !== "Embalo" ? x.efeitoId : null);
  const gastos = new Set(alvos.filter((a) => a.dano !== null && !golpes.some((g) => g.workflowId === a.workflowId)).flatMap((a) => a.extras.map(umaVez)));
  return golpes.map((g) => g.extras.filter((x) => { const id = umaVez(x); if (!id) return true; if (gastos.has(id)) return false; gastos.add(id); return true; }));
}
/** Um por dado, na ordem dos extras. */
export const dadosDosExtras = (extras: readonly DadoExtra[]): number[] => extras.flatMap((x) => Array.from({ length: x.n ?? 1 }, () => x.lados ?? 4));
/** Quanto os extras mudam no dano, com as faces na ordem de `dadosDosExtras`. */
export function somaDosExtras(extras: readonly DadoExtra[], faces: readonly number[]): number {
  let i = 0;
  return extras.reduce((t, x) => { const n = x.n ?? 1, dele = faces.slice(i, i + n), soma = x.maior ? Math.max(0, ...dele) : dele.reduce((s, f) => s + f, 0); i += n; return t + (x.metade ? x.sinal * Math.floor(Math.max(0, soma + x.mod) / 2) : x.sinal * soma + x.mod); }, 0);
}
export interface ParteDoDano { valor: number; tipo: string }
const NOME_DO_DANO: Record<string, string> = {
  igneo: "ígneo", gelido: "gélido", eletrico: "elétrico", sonico: "sônico", acido: "ácido", toxico: "tóxico", psiquico: "psíquico", criogenico: "criogênico", fisico: "físico", energetico: "energético",
};
export const nomeDoDano = (tipo: string): string => NOME_DO_DANO[tipo] ?? tipo;
/** O que põe dano de outro tipo no golpe; o resto dos extras segue o tipo da arma. */
export const TIPO_DO_EXTRA: Readonly<Record<string, string>> = { "Ígneo": "igneo", "Elétrico": "eletrico" };
const tipoDaArma = (p: P): string | null => { const tipo = txt(p, "subtipoDano") ?? txt(p, "tipoDano"); return tipo ? nomeDoDano(tipo) : null; };
/** As partes do dano com os nomes gravados, como a armadura precisa. A soma é sempre `dano`. */
export function componentesDoDano(p: P, dano: number): { valor: number; tipo?: string; subtipo?: string }[] {
  const base = txt(p, "subtipoDano") ?? txt(p, "tipoDano"), faces = Array.isArray(p.dadosExtras) ? p.dadosExtras.map(Number) : [];
  const outros = new Map<string, number>();
  let i = 0, resta = dano;
  for (const x of extrasDe(p)) {
    const n = x.n ?? 1, tipo = TIPO_DO_EXTRA[x.nome], dele = faces.slice(i, i + n); i += n;
    if (!tipo || tipo === base || dele.length < n) continue;
    const valor = Math.min(resta, comDispersao(Math.max(0, x.sinal * somaDe(dele) + x.mod), metadeDe(p)));
    resta -= valor; outros.set(tipo, (outros.get(tipo) ?? 0) + valor);
  }
  return [{ valor: resta, tipo: txt(p, "tipoDano") ?? undefined, subtipo: txt(p, "subtipoDano") ?? undefined }, ...[...outros].map(([subtipo, valor]) => ({ valor, tipo: "energetico", subtipo }))].filter((x) => x.valor > 0);
}
/** Quem sofre só metade: a Dispersão de longe e o segundo impacto da Trajetória Serpentina. */
export const metadeDe = (p: P): unknown => (p.metade === true ? "longe" : p.dispersao);
/** De que é cada parte do dano rolado, para ler. */
export const partesDoDano = (p: P, dano: number): ParteDoDano[] => componentesDoDano(p, dano).flatMap(({ valor, tipo, subtipo }) => (subtipo ?? tipo ? [{ valor, tipo: nomeDoDano((subtipo ?? tipo)!) }] : []));
const somaDe = (l: readonly number[]) => l.reduce((s, n) => s + n, 0);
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

/** Cada vez que a defesa é reaberta, ela tem outra trava. */
export const vezDaDefesa = (p: P): number => num(p, "vez") ?? (p.reabriu === true ? 2 : 1);
export const chaveDaDefesa = (p: P): string => `${txt(p, "workflowId")}${vezDaDefesa(p) > 1 ? `:${vezDaDefesa(p)}` : ""}`;

/** Do passo mais novo para o mais velho: o estado do ataque é o do primeiro que existir. */
const PASSOS = ["attack_cancelled", "attack_damage_applied", "attack_resolved", "attack_defended", "attack_declared"] as const;
const FORA_DOS_PASSOS = ["attack_defense_proposed", "attack_damage_snapshot", "attack_damage_undone", "attack_wound", "attack_pushed", "attack_closed"];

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

export const cdDoAtaque = (p: P): number => (cdDoAtaqueValida(p.cdDoAtaque) ? p.cdDoAtaque : CD_SEM_DEFESA);
/** Área, segundo impacto e o que só se resiste pegam quem não se defende; o tiro e o arremesso podem errar. */
export const erraSemDefesa = (p: P): boolean => p.corpoACorpo !== true && p.emArea !== true && p.metade !== true && p.resiste !== true;

/** Errou por pouco: o que protegia e ficou com o golpe. */
export function cobriuOGolpe(r: Pick<Desfecho, "acertou" | "bloqueou" | "margem">, ajustes: readonly Parcela[], grau: Grau, objeto: { id: string; nome: string; grande: boolean } | null): NaCobertura | null {
  const nome = r.acertou || r.bloqueou ? undefined : ajustes.find((x) => x.nome === "Cobertura" || x.nome === "Escudo")?.nome;
  return nome === "Escudo" && acertaCobertura(r.margem, 1, false) ? { id: null, nome: "escudo" }
    : nome === "Cobertura" && objeto && acertaCobertura(r.margem, grau, objeto.grande === true) ? { id: objeto.id, nome: String(objeto.nome).slice(0, 80) } : null;
}

/** O Dado de Sobrecarga da defesa, como foi gravado. */
export function dadoDaDefesa(p: P): DadoDeSobrecarga | null {
  const s = (p.defesaSobrecarga ?? {}) as P, dado = num(s, "dado"), { estado } = s;
  return dado !== null && (estado === "pendente" || estado === "normal" || estado === "usada") ? { dado, estado } : null;
}
/** Quem se defendeu tem um dado maior guardado, e ele muda o resultado. */
export function trocaDaDefesaMuda(p: P): boolean {
  const s = dadoDaDefesa(p), tipo = tipoDeDefesa(p.defesaTipo), dado = (p.dadosDefesa as number[] | undefined)?.[0], total = num(p, "totalDefesa"), ataque = num(p, "totalAtaque");
  if (s?.estado !== "pendente" || !tipo || dado === undefined || total === null || ataque === null || s.dado <= dado) return false;
  const dela = (p.daDefesa ?? {}) as P, com = (defesa: number) => {
    const r = desfecho(ataque, { tipo, total: defesa }, p.metade === true);
    return JSON.stringify([r.acertou, r.bloqueou, r.faixa, !!cobriuOGolpe(r, parcelas(p.ajustesDefesa), grauValido(dela.grau), (dela.objeto ?? null) as { id: string; nome: string; grande: boolean } | null), r.margem <= -7 && p.defesaNome !== RESISTIR]);
  };
  return com(total) !== com(total - dado + s.dado);
}

/** O golpe acertou alguém e o projétil pode seguir: a Trajetória Serpentina, uma vez por disparo. */
export const atingiu = (p: P): boolean => p.acertou === true && p.bloqueou !== true && !p.naCobertura;
export const podeSeguir = (p: P): boolean => Array.isArray(p.danosDoDesvio) && !Array.isArray(p.segundos) && !habilidadeDeJson(p.habilidade)?.desvioDe && atingiu(p);

function lerAlvo(logs: readonly TableLogEntry[]): { a: AlvoDaTroca; p: P; em: number; mudou: number; fechado: boolean } | null {
  // `logs` vem do mais novo para o mais velho.
  let atual: TableLogEntry | undefined;
  for (const tipo of PASSOS) { atual = logs.find((l) => l.type === tipo); if (atual) break; }
  // O Dado de Sobrecarga, ou o Desfazer do Substituir, reabriu a defesa: o que vale é o ataque de novo, até alguém responder.
  const ultimo = logs.find((l) => (PASSOS as readonly string[]).includes(l.type));
  if ((atual?.type === "attack_defended" || atual?.type === "attack_cancelled") && ultimo?.type === "attack_declared" && (ultimo.payload as P).reabriu === true) atual = ultimo;
  if (!atual) return null;
  const p = atual.payload as P;
  const alvo = lutador(p.alvoOriginal);
  if (!alvo) return null;
  const margem = num(p, "margem"), acertou = p.acertou === true, bloqueou = p.bloqueou === true;
  const dano = num(p, "danoBruto") ?? num(p, "dano");
  const aplicado = p.danoAplicado === true, cob = p.naCobertura as P | null | undefined, naCobertura = cob && txt(cob, "nome") ? { id: txt(cob, "id"), nome: txt(cob, "nome")! } : null;
  const desfeito = logs.find((l) => l.type === "attack_damage_undone")?.payload.desfeito === true, massivo = aplicado ? massivoDe(p.massivo) : null, ferimento = ferimentoDe(logs.find((l) => l.type === "attack_wound"));
  const andamento: FaseDaTroca = atual.type === "attack_cancelled" ? "cancelada" : aplicado ? (massivo && ferimento === null && !desfeito ? "ferimento" : "fim")
    : margem === null ? "defesa"
      : !acertou && !bloqueou && !naCobertura ? "fim" : dano === null ? "regiao" : "dano";
  // O dano já rolado entra na conta: encerrar só vale para o que ainda espera alguém.
  const fechado = logs.find((l) => l.type === "attack_closed")?.payload.encerrado === true, encerrado = fechado && (andamento === "defesa" || andamento === "regiao");
  const fase: FaseDaTroca = encerrado || (fechado && andamento === "ferimento") ? "fim" : andamento;
  const proposto = fase === "defesa" ? logs.find((l) => l.type === "attack_defense_proposed")?.payload as P | undefined : undefined;
  const feita = atual.type === "attack_defended" && alvo.pn && !p.bloqueadoPor && !p.desviou && p.defesaNome !== "Sobressalto" && p.defesaNome !== SEM_PA_DO_PACOTE ? logs.find((l) => l.type === "attack_defense_proposed" && Array.isArray(l.payload.opcoes))?.payload as P | undefined : undefined;
  const guardado = logs.find((l) => l.type === "attack_damage_snapshot")?.payload as P | undefined;
  const fonte = guardado ?? p, prot = fonte.protecao as P | undefined;
  const tipo = tipoDeDefesa(p.defesaTipo), tipoProposto = tipoDeDefesa(proposto?.defesa), dadoProposto = proposto ? num(proposto, "dado") : null;
  const tempos = logs.map((l) => Date.parse(l.created_at)), daDefesa = dadoDaDefesa(p);
  return {
    p, em: Math.min(...tempos), mudou: Math.max(...tempos), fechado,
    a: {
      encerrado, workflowId: txt(p, "workflowId")!, logId: atual.id, alvo, disparos: num(p, "disparos") ?? 1, danoFormula: txt(p, "danoFormula"), fase,
      bloqueioFalhou: lutador(p.bloqueioFalhou),
      chave: chaveDaDefesa(p), sozinha: fase === "defesa" && (p.defesaSozinha === "rola" || p.defesaSozinha === "nada") ? p.defesaSozinha : null,
      correcao: feita && p.defesaNome !== SEM_PA_DO_PACOTE && num(feita, "dado") !== null ? {
        opcoes: opcoesDeJson(feita.opcoes), escudo: feita.escudo === 1 || feita.escudo === 2 ? feita.escudo : 0, dado: daDefesa?.estado === "usada" ? daDefesa.dado : num(feita, "dado")!, tipo: tipoDeDefesa(p.defesaTipo), era: { tipo: tipoDeDefesa(feita.defesa), reacao: feita.reacao === true },
        ajuste: parcelas(p.ajustesDefesa).find((x) => x.nome === "Ajuste")?.valor ?? 0, grau: p.defesaNome === COBERTURA_TOTAL ? 3 : grauValido((p.daDefesa as P | undefined)?.grau),
      } : null,
      proposta: tipoProposto && dadoProposto !== null ? { tipo: tipoProposto, dado: dadoProposto, reacao: proposto!.reacao === true } : null,
      defesa: margem === null ? null : {
        tipo, nome: txt(p, "defesaNome") ?? SEM_DEFESA, dado: (p.dadosDefesa as number[] | undefined)?.[0] ?? null,
        parcelas: [...parcelas(p.parcelasDefesa), ...parcelas(p.ajustesDefesa)], total: num(p, "totalDefesa"), reacao: p.usouReacao === true, por: lutador(p.bloqueadoPor),
        arma: tipo === "aparar" ? armaUsadaDe(p.armaDaDefesa) : null,
      },
      sobrecarga: daDefesa, escolhe: atual.type === "attack_defended" && !fechado && trocaDaDefesaMuda(p),
      total: num(p, "totalAtaque") ?? 0, parcelas: [...parcelas(p.parcelasAtaque), ...parcelas(p.ajustesAtaque)],
      cd: cdDoAtaque(p), podeErrar: erraSemDefesa(p), margem, acertou, bloqueou, regioes: Array.isArray(p.regioesPermitidas) ? p.regioesPermitidas.filter(ehRegiao) : [],
      armadura: armaduraDoRegistro(p.armaduraDoAlvo), danoCru: { tipo: txt(p, "tipoDano"), subtipo: txt(p, "subtipoDano") },
      regiao: ehRegiao(p.regiao) ? p.regiao : null, dano,
      naCobertura, duas: p.duas === true, massivo, ferimento, critico: ehCritico(p), propriedades: propriedadesDoCritico(p), doCritico: aplicado ? criticoDeJson(p.critico) : null, empurrao: empurraoDeJson(logs.find((l) => l.type === "attack_pushed")?.payload.empurrao),
      extras: extrasDe(p), dispersao: p.dispersao === "perto" || p.dispersao === "longe" ? p.dispersao : null, habilidade: habilidadeDeJson(p.habilidade), desvia: fase === "regiao" && podeSeguir(p), segue: Array.isArray(p.danosDoDesvio) && Array.isArray(p.segundos) && atingiu(p) ? (p.segundos as P[]).flatMap((s) => { const l = lutador(s.alvo), n = num(s, "disparos"); return l && n ? [{ tokenId: l.tokenId, disparos: n }] : []; }) : null, sobressalto: sobressaltoDe(p.sobressalto), defletir: defletirDe(p.defletir), tipoDano: txt(p, "tipoDano"), nomeDoTipo: tipoDaArma(p), partes: dano === null ? [] : partesDoDano(p, dano), toxina: !!p.toxina,
      aplicado: aplicado ? {
        final: num(p, "dano") ?? 0, mitigado: num(p, "mitigado") ?? 0,
        protecao: prot && num(prot, "antes") !== null ? { tipo: prot.tipo === "pd" ? "pd" : "mit", antes: num(prot, "antes")!, depois: num(prot, "depois") ?? 0 } : null,
        pvAntes: num(fonte, "pvAntes"), pvDepois: num(fonte, "pvDepois"),
        caiu: p.caiu === true, desfeito, podeDesfazer: !!guardado,
      } : null,
    },
  };
}

/** O resultado saiu e o dano não: quem atacou ainda pode trocar o dado. */
export const podeTrocarODado = (t: Troca): boolean => t.sobrecarga?.estado === "pendente" && (t.fase === "sobrecarga" || t.fase === "regiao");

/** Quem se defendeu com o próprio corpo ou entrou na frente. */
export const quemDefendeu = (a: AlvoDaTroca): Lutador => a.defesa?.por ?? a.alvo;
/** De quem é a decisão depois da defesa. */
export const quemDecide = (t: Troca): Lutador[] => (t.fase === "escolha" ? t.alvos.filter((a) => a.escolhe).map(quemDefendeu) : [t.atacante]);
/** O dado podia ser trocado, nada esperava por isso e a mesa seguiu: vale o que saiu. */
export const largouODado = (t: Troca, trocas: readonly Troca[]): boolean => !t.prende && (t.fase === "sobrecarga" || t.fase === "escolha")
  && trocas.some((x) => x.em > t.em && x.fase !== "cancelada" && (t.fase === "escolha" || x.atacante.tokenId === t.atacante.tokenId));

/** Esquivou com folga de 7 ou mais: pode dar um passo. */
export const esquivouComFolga = (a: AlvoDaTroca): boolean => a.defesa?.tipo === "esquivar" && a.defesa.nome !== RESISTIR && a.fase === "fim" && (a.margem ?? 0) <= -7;
/** O dano de alguém já saiu. */
export const teveDano = (t: Troca): boolean => t.alvos.some((a) => a.dano !== null);
/** Os ataques que o narrador fez voltar para antes do dano: quem conta agora é o que tomou o lugar de cada um. */
export const trocadosPorOutro = (logs: readonly Pick<TableLogEntry, "payload">[]): Set<string> => new Set(logs.flatMap((l) => txt(l.payload as P, "voltouDe") ?? []));

/** Os ataques que o narrador encerrou e não reabriu. `logs` do mais novo para o mais velho. */
export function encerradosDe(logs: readonly Pick<TableLogEntry, "type" | "payload">[]): Set<string> {
  const vale = new Map<string, boolean>();
  for (const l of logs) { const id = l.type === "attack_closed" ? txt(l.payload as P, "workflowId") : null; if (id && !vale.has(id)) vale.set(id, (l.payload as P).encerrado === true); }
  return new Set([...vale].flatMap(([id, sim]) => (sim ? id : [])));
}

/** Feixe e magia não são projéteis. Ataques de antes desta marca seguem a regra antiga. */
export const ehProjetil = (p: P): boolean => p.corpoACorpo !== true && (typeof p.projetil === "boolean" ? p.projetil : !!txt(p, "armaInstanceId"));

/** As trocas desta cena, da mais nova para a mais velha. `logs` na ordem do registro: mais novo primeiro. */
export function lerTrocas(logs: readonly TableLogEntry[], sceneId: string): Troca[] {
  const porAtaque = new Map<string, TableLogEntry[]>(), velhos = trocadosPorOutro(logs);
  for (const l of logs) {
    if (!(PASSOS as readonly string[]).includes(l.type) && !FORA_DOS_PASSOS.includes(l.type)) continue;
    const id = txt(l.payload as P, "workflowId");
    if (id && !velhos.has(id)) porAtaque.set(id, [...(porAtaque.get(id) ?? []), l]);
  }
  const grupos = new Map<string, NonNullable<ReturnType<typeof lerAlvo>>[]>();
  for (const ls of porAtaque.values()) {
    const x = lerAlvo(ls);
    const grupo = x && x.p.troca === true && x.p.sceneId === sceneId ? txt(x.p, "grupoId") : null;
    if (grupo) grupos.set(grupo, [...(grupos.get(grupo) ?? []), x!]);
  }
  const trocas = [...grupos].flatMap(([grupoId, todos]): Troca[] => {
    // O projétil que ia desviar e não desviou mais não conta.
    const xs = todos.filter((x) => !x.a.habilidade?.desvioDe || x.a.fase !== "cancelada");
    if (!xs.length) return [];
    xs.sort((a, b) => (num(a.p, "grupoIndice") ?? 0) - (num(b.p, "grupoIndice") ?? 0));
    const p = xs[0].p, atacante = lutador(p.atacante), total = num(p, "totalAtaque"), dado = (p.dadosAtaque as number[] | undefined)?.[0];
    // Um grupo pela metade é o começo da gravação: espera o resto chegar.
    if (!atacante || total === null || dado === undefined || xs.length < (num(p, "grupoTamanho") ?? 1)) return [];
    const alvos = xs.map((x) => x.a), tem = (f: FaseDaTroca) => alvos.some((a) => a.fase === f);
    const so = num(p, "dadoSobrecarga"), encerrada = xs.some((x) => x.fechado);
    let fase: FaseDaTroca = (["cancelada", "defesa", "regiao", "dano", "ferimento"] as const).find(tem) ?? "fim";
    // Rolado o dano, vale o Dado Normal. Antes disso a troca segue aberta, mesmo se todos escaparam.
    // Na Cobertura Total, outro dado não muda nada.
    // Quem se defendeu já escolheu o dado dele: quem atacou tinha escolhido antes.
    const guardado = xs.find((x) => x.p.sobrecarga !== "pendente")?.p.sobrecarga ?? p.sobrecarga, estado = guardado === "pendente" && (encerrada || alvos.some((a) => a.dano !== null || a.aplicado) || alvos.every((a) => semDefesaPossivel(a.defesa?.nome))) ? "normal" : guardado;
    const prende = tem("regiao"), aberto = so !== null && estado === "pendente", escolhem = (fase === "regiao" || fase === "fim") && alvos.some((a) => a.escolhe);
    if (escolhem) fase = aberto && so > dado ? "sobrecarga" : "escolha";
    else if (fase === "fim" && aberto) fase = "sobrecarga";
    return [{
      grupoId, sceneId, rodada: num(p, "rodada"), em: Math.min(...xs.map((x) => x.em)), mudou: Math.max(...xs.map((x) => x.mudou)),
      atacante, arma: txt(p, "armaNome") ?? "Ataque", armaUsada: armaUsadaDe(p.armaUsada), elemento: num((p.rajadaElemental ?? {}) as P, "escolha"), esferasId: txt(p, "esferasId"), discreta: p.discreta === true, corpoACorpo: p.corpoACorpo === true, projetil: ehProjetil(p), quique: quiqueDe(p.quique), dado,
      parcelas: alvos[0].parcelas, total,
      sobrecarga: so !== null && (estado === "pendente" || estado === "normal" || estado === "usada") ? { dado: so, estado } : null,
      dadoNormal: num(p, "dadoNormal") ?? dado, pa: num(p, "paGasto") ?? PA_DO_ATAQUE, municao: num(p, "municaoDoGrupo") ?? 0,
      reacoes: reacoesDeJson(p.reacoes), substituida: fase === "cancelada" ? substituidaDeJson(p.substituida) : null, desfez: fase === "cancelada" ? null : substituidaDeJson(p.desfez), engasgou: p.defesaNome === SEM_PA_DO_PACOTE, alvos, fase, prende, encerrada,
    }];
  });
  return trocas.sort((a, b) => b.em - a.em);
}

/** O que falta, em poucas palavras, para a aba de um ataque guardado. */
export function oQueFaltaNaTroca(t: Troca): string {
  const faltam = t.alvos.filter((a) => a.fase === "defesa");
  if (t.fase === "sobrecarga") return `${t.atacante.nome} escolhe o dado`;
  if (t.fase === "escolha") return `${quemDecide(t)[0].nome} escolhe o dado`;
  if (t.fase === "ferimento") return `${t.atacante.nome} escolhe o Ferimento`;
  if (t.fase === "regiao" && t.alvos.some((a) => a.desvia)) return `${t.atacante.nome} escolhe para onde desvia`;
  if (t.fase === "defesa") return faltam.length > 1 ? `${faltam.length} alvos se defendem` : `${faltam[0]?.alvo.nome ?? t.alvos[0].alvo.nome} se defende`;
  return `${t.atacante.nome} ${t.alvos.length > 1 || t.alvos[0].naCobertura ? "rola o dano" : "escolhe a Região"}`;
}
