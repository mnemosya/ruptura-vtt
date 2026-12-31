/**
 * O que as magias que já estão valendo mudam num ataque, no dano e nos
 * outros testes. Puro: quem cobra e grava é o servidor.
 */

import { type Efeito, emQuem, laplaceDe, valeEm } from "./efeitos";
import { ABSORVER, EMBALO, ENLACE, ISOLAR, RUIDO, VEU } from "./magias";
import { type DadoExtra, type Parcela, TIPO_DO_EXTRA, maisNoDano, nomeDoDano } from "./troca";

export const ARSENAL = "material_arsenal", HIPERFORCA = "biotica_hiperforca", BLINDAGEM = "material_blindagem", PELICULA = "cinetica_pelicula", PLASTICIDADE = "biotica_plasticidade";
export const RICOCHETE = "cinetica_ricochete", CAMA = "material_cama_elastica", GIRO = "cinetica_barreira_giratoria", PECONHA = "biotica_peconha", TOXINA = "biotica_toxina";
const FISICO: readonly string[] = ["contundente", "cortante", "perfurante"];

// ── Armas que nascem de uma magia ───────────────────────────────────

/** As manifestações da Rajada Elemental, na ordem das escolhas. */
export const RAJADAS = [{ nome: "Ígnea", dado: "2d8", subtipo: "igneo" }, { nome: "Gélida", dado: "1d10", subtipo: "gelido" }, { nome: "Elétrica", dado: "1d10", subtipo: "eletrico" }] as const;
export const NOME_DO_SUBTIPO: Readonly<Record<string, string>> = { igneo: "ígneo", gelido: "gélido", eletrico: "elétrico", luminoso: "luminoso", sonoro: "sonoro" };
export const danoDaRajada = (escolha: number, vertente: number): string => maisNoDano((RAJADAS[escolha] ?? RAJADAS[0]).dado, vertente);

export interface ArmaDeMateria { nome: string; dado: string; subtipo: string; metros: number; aparar: boolean; perfuracao?: boolean; arremesso?: { eficaz: number; max: number } }
const ARMAS: readonly ArmaDeMateria[] = [
  { nome: "Lâmina", dado: "1d8", subtipo: "cortante", metros: 1, aparar: true }, { nome: "Lança", dado: "1d6", subtipo: "perfurante", metros: 2, aparar: false, perfuracao: true, arremesso: { eficaz: 10, max: 20 } },
  { nome: "Bastão", dado: "1d6", subtipo: "contundente", metros: 1, aparar: true }, { nome: "Martelo", dado: "1d10", subtipo: "contundente", metros: 1, aparar: false },
  { nome: "Manoplas", dado: "1d6", subtipo: "contundente", metros: 1, aparar: true }, { nome: "Corrente", dado: "1d6", subtipo: "contundente", metros: 2, aparar: false },
];
/** O escudo e a munição do Arsenal não atacam. */
export const armaDoArsenal = (e: Efeito | null | undefined): ArmaDeMateria | null => (e?.magia === ARSENAL && (e.pd ?? 1) > 0 ? ARMAS[e.escolha] ?? null : null);

// ── No ataque ───────────────────────────────────────────────────────

/** O Revestimento do que atinge o alvo: a arma no corpo a corpo e no arremesso, a munição no tiro (`undefined`: nada revestível, como feixe e magia). Ígneo e elétrico uma vez por rodada; gélido tira dano. */
export function extrasDoRevestimento(efeitos: readonly Efeito[], tokenId: string, atinge: string | null | undefined, rodada: number): DadoExtra[] {
  if (atinge === undefined) return [];
  const e = efeitos.find((q) => q.em === tokenId && q.magia === "energetica_revestimento" && (q.arma ? q.arma.id === atinge : !atinge?.includes(":")));
  if (e?.escolha === 1) return [{ nome: "Gélido", sinal: -1, mod: 0, efeitoId: null }];
  return e && (e.escolha === 0 || e.escolha === 2) && e.usadoEm !== rodada ? [{ nome: e.escolha === 0 ? "Ígneo" : "Elétrico", sinal: 1, mod: e.vertente, efeitoId: e.id }] : [];
}
/** "+1d4+1 ígneo", "–1d4 Gélido". */
export const textoDoExtra = (x: DadoExtra): { conta: string; de: string } => {
  const n = x.maior ? 1 : x.n ?? 1, tipo = TIPO_DO_EXTRA[x.nome];
  return { conta: `${n ? `${x.sinal < 0 ? "–" : "+"}${n}d${x.lados ?? 4}` : ""}${x.mod ? `${x.mod < 0 ? "–" : "+"}${Math.abs(x.mod)}` : ""}`, de: tipo ? nomeDoDano(tipo) : x.maior ? `${x.nome}, maior de ${x.n ?? 2}` : x.metade ? `${x.nome}, metade` : x.nome };
};
/** Embalo e Hiperforça só entram no corpo a corpo; o Embalo também no arremesso. */
export function extrasDoAtaque(efeitos: readonly Efeito[], tokenId: string, x: { rodada: number; corpoACorpo: boolean; arremesso: boolean }): DadoExtra[] {
  const embalo = valeEm(efeitos, tokenId, EMBALO), forca = valeEm(efeitos, tokenId, HIPERFORCA);
  return [
    ...(embalo && (x.corpoACorpo || x.arremesso) ? [{ nome: "Embalo", sinal: 1 as const, lados: 6, n: 2, mod: embalo.vertente, efeitoId: embalo.id }] : []),
    ...(forca && x.corpoACorpo && forca.usadoEm !== x.rodada ? [{ nome: "Hiperforça", sinal: 1 as const, mod: 0, efeitoId: forca.id }] : []),
  ];
}
/** Atravessar a Barreira Giratória: balas –1, flechas e arremessos –2; feixe e magia passam. */
export const penalidadeDoGiro = (subtipo: string | null | undefined): number => (subtipo === "fogo" || subtipo === "ARMAS DE FOGO" ? -1 : subtipo === "energia" || subtipo === "ARMAS DE ENERGIA" ? 0 : -2);
/** Lançada, é a própria arma que chega ao alvo: facas, lança, shuriken. */
export const ehDeArremesso = (subtipo: string | null | undefined): boolean => subtipo === "ARMAS BRANCAS" || subtipo === "ARMAS DE ARREMESSO E DISPARO";
/** Bala, flecha ou arma arremessada: rebate e pode ser desviada. */
export const ehProjetilFisico = (subtipo: string | null | undefined): boolean => penalidadeDoGiro(subtipo) !== 0;

// ── No dano ─────────────────────────────────────────────────────────

/** O que protege quem foi atingido, antes da armadura: Película e Pele Escamada, uma vez por rodada. */
export function extrasDeQuemSofre(efeitos: readonly Efeito[], tokenId: string, x: { rodada: number; subtipo: string | null }): DadoExtra[] {
  if (!x.subtipo || !FISICO.includes(x.subtipo)) return [];
  const livre = (e: Efeito | null) => (e && e.usadoEm !== x.rodada ? e : null), pelicula = livre(valeEm(efeitos, tokenId, PELICULA)), pele = livre(valeEm(efeitos, tokenId, PLASTICIDADE));
  return [
    ...(pelicula ? [{ nome: "Película", sinal: -1 as const, lados: 6, mod: 0, efeitoId: pelicula.id }] : []),
    ...(pele?.escolha === 2 ? [{ nome: "Pele Escamada", sinal: -1 as const, n: 0, mod: -2, efeitoId: pele.id }] : []),
  ];
}
/** A Blindagem gasta os próprios PD antes da armadura; o que passar segue. */
export function blindar(efeitos: readonly Efeito[], tokenId: string, tipo: string | null, dano: number): { efeito: Efeito; segurou: number; resto: number } | null {
  const e = valeEm(efeitos, tokenId, BLINDAGEM), segurou = Math.min(e?.pd ?? 0, dano);
  return e && segurou > 0 && (tipo === "fisico" || tipo === "energetico") ? { efeito: e, segurou, resto: dano - segurou } : null;
}

// ── Nos outros testes ───────────────────────────────────────────────

/** Entra sozinho na conta. */
export function daMagia(efeitos: readonly Efeito[], tokenId: string, pericia: string | null): Parcela[] {
  return [
    ...((pericia === "luta" || pericia === "vigor") && valeEm(efeitos, tokenId, HIPERFORCA) ? [{ nome: "Hiperforça", valor: 1 }] : []),
    ...((pericia === "mobilidade" || pericia === "furtividade") && valeEm(efeitos, tokenId, BLINDAGEM) ? [{ nome: "Blindagem", valor: -1 }] : []),
  ];
}

/** Laplace: vê o golpe um instante antes, ao atacar e ao se defender. */
export const doLaplace = (efeitos: readonly Efeito[], tokenId: string): Parcela[] => (laplaceDe(efeitos, tokenId) ? [{ nome: "Laplace", valor: 1 }] : []);

const RUIDO_NA_CONTA = "ruido";
/** Há um Ruído na cena e o teste é dos que ele atrapalha. Se a pessoa depende de um sensor, só a mesa sabe. */
const naAreaDoRuido = (efeitos: readonly Efeito[], pericia: string | null) => (pericia === "percepcao" || pericia === "logica") && efeitos.some((e) => e.magia === RUIDO);

/** Só quem joga sabe se vale neste teste: vira uma chave no ajuste. */
export interface Chave { id: string; nome: string; parcela: Parcela }
export const grupoDoEnlace = (e: Efeito): string => e.id.split(":")[0];
export function chavesDoTeste(efeitos: readonly Efeito[], tokenId: string, x: { pericia: string | null; rodada: number; nomeDe: (id: string) => string; /** Dentro do Blackout. */ semSinal?: (id: string) => boolean }): Chave[] {
  const meu = valeEm(efeitos, tokenId, ENLACE), chave = (id: string, nome: string, parcela: string, valor: number): Chave => ({ id, nome, parcela: { nome: parcela, valor } });
  // Isolado, ninguém fala com o Assistente nem com os marcadores de fora.
  const isolado = (id: string) => !!valeEm(efeitos, id, ISOLAR) || !!x.semSinal?.(id);
  return [
    ...(naAreaDoRuido(efeitos, x.pericia) ? [chave(RUIDO_NA_CONTA, "Depende de sensor na área do Ruído", "Ruído", -2)] : []),
    ...(valeEm(efeitos, tokenId, "sinaptica_assistente") && !isolado(tokenId) ? [chave("assistente", "É a tarefa do Assistente", "Assistente", 1)] : []),
    ...(x.pericia === "logica" && valeEm(efeitos, tokenId, "sinaptica_compilacao") ? [chave("compilacao", "É sobre os dados compilados", "Compilação", 2)] : []),
    ...(x.pericia === "logica" || x.pericia === "percepcao" ? efeitos.filter((e) => e.magia === "energetica_ecolocalizacao" && e.de === tokenId).slice(0, 1).map(() => chave("ecolocalizacao", "É sobre a estrutura da área", "Ecolocalização", 2)) : []),
    ...(meu && meu.usadoEm !== x.rodada && !isolado(tokenId) ? efeitos.filter((e) => e.magia === ENLACE && e.feito && e.em && e.em !== tokenId && !isolado(e.em) && grupoDoEnlace(e) === grupoDoEnlace(meu)).map((e) => chave(`enlace:${e.em}`, `Usa o marcador de ${x.nomeDe(e.em!)}`, "Enlace", 1)) : []),
  ];
}
/** Quem responde a uma ação alheia também pode depender de um sensor. */
export const chavesDaResposta = (efeitos: readonly Efeito[], tokenId: string, pericia: string): Chave[] =>
  [...chavesDoTeste(efeitos, tokenId, { pericia, rodada: 0, nomeDe: () => "" }).filter((c) => c.id === RUIDO_NA_CONTA),
    ...(valeEm(efeitos, tokenId, VEU) ? [{ id: "veu", nome: "É uma tentativa de coerção", parcela: { nome: "Véu", valor: 2 } }] : [])];
/** As ligadas, que ainda valem; do Enlace, só uma. */
export function parcelasDasChaves(chaves: readonly Chave[], ligadas: readonly string[] | undefined): Parcela[] {
  let enlace = false;
  return chaves.flatMap((c) => {
    if (!ligadas?.includes(c.id) || (c.id.startsWith("enlace:") && enlace)) return [];
    if (c.id.startsWith("enlace:")) enlace = true;
    return [c.parcela];
  });
}

/** O que a carga de Absorver Energia guarda, para a próxima magia de Energética. */
export const cargaDe = (efeitos: readonly Efeito[], tokenId: string): { efeito: Efeito; subtipo: string | null } | null => {
  const e = emQuem(efeitos, tokenId).find((q) => q.magia === ABSORVER);
  return e ? { efeito: e, subtipo: e.alvo && e.alvo in NOME_DO_SUBTIPO ? e.alvo : null } : null;
};
