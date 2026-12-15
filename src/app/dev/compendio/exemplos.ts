/** Conteúdo de mentira da vitrine: só exercita os componentes, não é regra do livro. */
import type { BlocoCompendio, TrechoCompendio } from "../../../lib/compendio/tipos";
import type { LinhaCapitulo } from "../../mesas/[campaignId]/vtt/_compendio/modelo";

export const t = (texto: string, marcas: Omit<TrechoCompendio, "texto"> = {}): TrechoCompendio => ({ texto, ...marcas });
export type Blocos = BlocoCompendio[];
const par = (...texto: TrechoCompendio[]): BlocoCompendio => ({ tipo: "paragrafo", texto });
const frase = (texto: string) => par(t(texto));

const linha = (pageId: string, numero: number | null, titulo: string, secao: string, ordem: number, extra: Partial<LinhaCapitulo> = {}): LinhaCapitulo =>
  ({ pageId, numero, titulo, secao, ordem, verbetes: [], versaoLivro: "1.5", ...extra });

export const LINHAS: LinhaCapitulo[] = [
  linha("combate", 7, "Combate", "REGRAS", 1, { verbetes: [{ titulo: "Atacar 1 PA", ancora: "atacar" }] }),
  linha("condicoes", 22, "Condições", "REGRAS", 2, {
    verbetes: [{ titulo: "Lento", ancora: "lento" }, { titulo: "Sangrando", ancora: "sangrando" }],
  }),
  linha("vertentes", 4, "Vertentes", "PERSONAGEM", 3),
  linha("bio", null, "Biótica", "PERSONAGEM", 4, { paiPageId: "vertentes" }),
];

export const TITULOS: BlocoCompendio[] = [
  { tipo: "titulo", nivel: 1, texto: [t("Título de nível 1")], ancora: "t1" },
  { tipo: "titulo", nivel: 2, texto: [t("Título de nível 2")], ancora: "t2" },
  { tipo: "titulo", nivel: 3, texto: [t("Título de nível 3")], ancora: "t3" },
  { tipo: "titulo", nivel: 4, texto: [t("Título de nível 4")], ancora: "t4" },
  {
    tipo: "titulo", nivel: 3, texto: [t("Seção com referência")], ancora: "secao",
    editorial: { papel: "secao", nivel: 3, recolhivel: false, nome: "Seção com referência", custos: [], categoria: "regra" },
    corpo: [frase("Seção editorial: tem botão de enviar ao chat e corpo próprio.")],
  },
];

export const TEXTO: BlocoCompendio[] = [
  par(
    t("Parágrafo com "), t("negrito", { negrito: true }), t(", "), t("itálico", { italico: true }),
    t(", etiqueta de custo "), t("1 PA", { termo: true }), t(", termo com verbete "), t("Lento", { termo: true }),
    t(", link para outra página "), t("Condições", { paginaNotionId: "condicoes" }),
    t(" e link externo "), t("para fora", { url: "https://example.com" }), t("."),
  ),
  { tipo: "divisor" },
  frase("Depois do divisor, mais um parágrafo para mostrar o respiro."),
];

export const LISTAS: BlocoCompendio[] = [
  {
    tipo: "lista", ordenada: false, itens: [
      { texto: [t("Item com marcador")], filhos: [] },
      { texto: [t("Item com conteúdo aninhado")], filhos: [frase("Texto recuado dentro do item.")] },
    ],
  },
  {
    tipo: "lista", ordenada: true, itens: [
      { texto: [t("Primeiro passo")], filhos: [] },
      { texto: [t("Segundo passo, com "), t("Sangrando", { termo: true })], filhos: [] },
    ],
  },
];

export const CITACOES: BlocoCompendio[] = [
  { tipo: "citacao", texto: [t("Uma citação de abertura, em itálico, com filete âmbar.", { italico: true })], filhos: [frase("Parágrafo aninhado na citação.")] },
  { tipo: "citacao", texto: [t("Exemplo: ", { negrito: true }), t("a mesma citação vira exemplo quando começa assim.")], filhos: [] },
];

export const DESTAQUES: BlocoCompendio[] = [
  { tipo: "destaque", icone: null, texto: [t("Rótulo do destaque:", { negrito: true }), t(" o negrito que abre o texto vira a lingueta presa à borda.")], filhos: [] },
  { tipo: "destaque", icone: null, texto: [t("Destaque sem rótulo: só a caixa.")], filhos: [frase("E um filho dentro dele.")] },
  { tipo: "destaque", icone: null, texto: [], filhos: [{ tipo: "titulo", nivel: 3, texto: [t("Título que vira lingueta")], ancora: "dt" }, frase("Destaque que abre com um título: o título vira o rótulo.")] },
  { tipo: "destaque", icone: null, texto: [], filhos: [{ tipo: "verbete", titulo: [t("Exemplo de personagem")], ancora: "vd", filhos: [frase("Verbete dentro do destaque: sem filete próprio.")] }] },
  {
    tipo: "destaque", icone: null, texto: [], filhos: [
      { tipo: "link_pagina", paginaNotionId: "combate" },
      { tipo: "link_pagina", paginaNotionId: "bio" },
    ],
  },
];

export const VERBETES: BlocoCompendio[] = [
  { tipo: "verbete", titulo: [t("Verbete recolhido")], ancora: "v1", filhos: [frase("Corpo do verbete.")] },
  {
    tipo: "verbete", titulo: [t("Verbete aberto")], ancora: "v2", filhos: [
      frase("Corpo do verbete aberto, com o botão de enviar ao chat no canto."),
      { tipo: "verbete", titulo: [t("Verbete aninhado")], ancora: "v2a", filhos: [frase("Um nível abaixo.")] },
    ],
  },
  { tipo: "verbete", titulo: [t("Verbete com destino", { paginaNotionId: "combate" })], ancora: "v3", filhos: [frase("Mostra o link do destino acima do corpo.")] },
];

export const TABELA: BlocoCompendio[] = [{
  tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: true,
  linhas: [
    [[t("Coluna A")], [t("Coluna B")], [t("Coluna C")]],
    [[t("Linha 1")], [t("1 PA", { termo: true })], [t("Lento", { termo: true })]],
    [[t("Linha 2")], [t("Texto mais comprido para ver a quebra dentro da célula.")], [t("—")]],
  ],
}];

export const imagem = (url: string): BlocoCompendio[] => [
  { tipo: "imagem", url, legenda: [t("Legenda da imagem. Passe o mouse para ver o Expandir.")] },
];

export const PAGINAS: BlocoCompendio[] = [
  { tipo: "link_pagina", paginaNotionId: "combate" },
  { tipo: "link_pagina", paginaNotionId: "bio" },
];

export const galeria = (url: string): BlocoCompendio[] => {
  const card = (pageId: string, titulo: string, dificuldade: string | null, extra: { rotulo?: string; icone?: string; imagem?: string | null; etiquetas?: string[] } = {}) => ({
    pageId, titulo,
    descricao: "Descrição curta do card, em duas linhas, para medir o ritmo do texto.",
    rotulo: extra.rotulo ?? null,
    etiquetas: [...(dificuldade ? [`Dificuldade: ${dificuldade}`] : []), ...(extra.etiquetas ?? [])],
    imagem: extra.imagem === undefined ? url : extra.imagem,
    icone: extra.icone ?? null,
  });
  return [{
    tipo: "galeria", titulo: "Vertentes", itens: [
      card("bio", "Biótica", "Fácil", { rotulo: "Rótulo" }),
      card("cog", "Cognitiva", "Média", { etiquetas: ["Etiqueta"] }),
      card("cin", "Cinética", "Difícil", { icone: "◆" }),
      card("sin", "Sináptica", null, { imagem: null }),
    ],
  }];
};

export const AVISOS: BlocoCompendio[] = [{ tipo: "nao_suportado", tipoNotion: "synced_block" }];
