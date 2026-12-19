/**
 * Visibilidade marcada à mão no token (capítulo PERIGOS E AMBIENTES, seção
 * TERRENO E VISIBILIDADE). O narrador marca; a rolagem sugere, quem rola
 * decide. Não muda o que o token enxerga no mapa: disso cuida a visão da cena.
 *
 * Puro, para o servidor, o mapa e a ficha lerem a mesma regra.
 */

export const MARCAS_VISIBILIDADE = ["iluminacao_baixa", "escuridao", "nevoa"] as const;
export type MarcaVisibilidade = (typeof MARCAS_VISIBILIDADE)[number];

/** O que o mapa conta à ficha: as marcas de cada token com personagem que esta pessoa controla. */
export interface VisibilidadeNoMapa { tokenId: string; characterId: string; marcas: MarcaVisibilidade[] }

export const NOME_VISIBILIDADE: Readonly<Record<MarcaVisibilidade, string>> = {
  iluminacao_baixa: "Iluminação baixa",
  escuridao: "Escuridão",
  nevoa: "Névoa",
};

/** O efeito em poucas palavras, para o cartão do token. */
export const EFEITO_VISIBILIDADE: Readonly<Record<MarcaVisibilidade, string>> = {
  iluminacao_baixa: "−1",
  escuridao: "Visão falha",
  nevoa: "−2 à distância",
};

const ehMarca = (v: unknown): v is MarcaVisibilidade => (MARCAS_VISIBILIDADE as readonly unknown[]).includes(v);

/**
 * Lê o que veio do banco, sempre na mesma ordem. Iluminação baixa e escuridão
 * não convivem: com as duas, vale a escuridão. `null` = a coluna não veio.
 */
export function lerVisibilidade(v: unknown): MarcaVisibilidade[] | null {
  if (!Array.isArray(v)) return null;
  const tem = new Set(v.filter(ehMarca));
  if (tem.has("escuridao")) tem.delete("iluminacao_baixa");
  return MARCAS_VISIBILIDADE.filter((m) => tem.has(m));
}

/** Liga ou desliga uma marca. Ligar uma das duas luzes tira a outra. */
export function comMarca(atuais: readonly MarcaVisibilidade[], marca: MarcaVisibilidade, ligada: boolean): MarcaVisibilidade[] {
  const tem = new Set(atuais);
  if (ligada) {
    if (marca === "escuridao") tem.delete("iluminacao_baixa");
    if (marca === "iluminacao_baixa") tem.delete("escuridao");
    tem.add(marca);
  } else tem.delete(marca);
  return MARCAS_VISIBILIDADE.filter((m) => tem.has(m));
}

export const mesmasMarcas = (a: readonly MarcaVisibilidade[], b: readonly MarcaVisibilidade[]) =>
  a.length === b.length && a.every((m) => b.includes(m));

export const OLHOS_DE_VIGILIA = "escalpos_olhos_de_vigilia";
export const FILTRO_ATMOSFERICO = "escalpos_filtro_atmosferico";

export interface LinhaVisibilidade {
  marca: MarcaVisibilidade;
  nome: string;
  /** Linha pequena: quando vale, ou o que muda quando não há número. */
  detalhe?: string;
  /** Ausente = não entra na soma. */
  valor?: number;
}

/** Perícias cujo teste já é disparo ou magia direcional (arma de fogo; arremesso e mira). */
const PERICIAS_DE_DISPARO: readonly string[] = ["balistica", "precisao"];

/**
 * O que a visibilidade do token sugere para ESTE teste. Só os que a regra
 * nomeia: Percepção, e disparos e magias direcionais. `aDistancia` vem da arma
 * quando a rolagem é um ataque; sem ela, a perícia decide.
 */
export function visibilidadeNoTeste(
  marcas: readonly MarcaVisibilidade[],
  teste: { periciaId: string | null; aDistancia?: boolean },
  escalpos: readonly { contentId: string; desgaste?: number; modulos?: readonly { itemSlug: string }[] }[] = [],
): LinhaVisibilidade[] {
  const disparo = teste.aDistancia ?? (teste.periciaId !== null && PERICIAS_DE_DISPARO.includes(teste.periciaId));
  const percepcao = teste.aDistancia === undefined && teste.periciaId === "percepcao";
  if (!disparo && !percepcao) return [];
  const olhos = escalpos.filter((e) => e.contentId === OLHOS_DE_VIGILIA && (e.desgaste ?? 0) === 0);
  const filtro = olhos.some((e) => e.modulos?.some((m) => m.itemSlug === FILTRO_ATMOSFERICO));
  return marcas.flatMap((marca): LinhaVisibilidade[] => {
    const nome = NOME_VISIBILIDADE[marca];
    if (marca === "iluminacao_baixa") return [{ marca, nome, valor: -1 }];
    if (marca === "escuridao") return [{ marca, nome, detalhe: olhos.length ? "Olhos de Vigília: enxerga normalmente"
      : disparo ? "Posição desconhecida: teste simples, CD do narrador" : "Se depende só da visão, falha" }];
    if (!disparo) return [];
    return [filtro ? { marca, nome, detalhe: "Filtro Atmosférico: enxerga através da neblina" }
      : { marca, nome, detalhe: "Ataque à distância", valor: -2 }];
  });
}
