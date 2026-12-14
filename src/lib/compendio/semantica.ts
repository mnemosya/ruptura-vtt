import type { CategoriaReferencia, SemanticaCompendio } from "./tipos";

export type FamiliaEditorial = "combate" | "condicoes" | "classe" | "vertente" | "lore" | "regras";

const quantidade = String.raw`\d+(?:\s*[/–-]\s*\d+)?`;
const unidade = String.raw`(?:PA|Mana|RAM|Reaç(?:ão|ões))`;
const custo = String.raw`(?:(?:${quantidade}|variável)\s*${unidade}|${unidade}\s+variável|(?:${quantidade}\s+)?Reaç(?:ão|ões)|ação\s+livre|(?:conjuração:\s*)?${quantidade}\s*(?:turnos?|rodadas?|segundos?|minutos?|horas?|dias?|min|h)(?:\s+de\s+conjuração)?)`;
const sufixo = new RegExp(String.raw`\s+(${custo})$`, "iu");
const itemDeCusto = new RegExp(custo + "|livre", "iy");
const separadorDeCustos = /\s*(?:[+·,;/]|\s+)\s*/y;

function lerCustosEntreParenteses(trecho: string): string[] {
  const custos: string[] = [];
  let posicao = 0;
  while (posicao < trecho.length) {
    itemDeCusto.lastIndex = posicao;
    const item = itemDeCusto.exec(trecho);
    if (!item) return [];
    custos.push(item[0]);
    posicao = itemDeCusto.lastIndex;
    if (posicao === trecho.length) return custos;
    separadorDeCustos.lastIndex = posicao;
    if (!separadorDeCustos.exec(trecho)) return [];
    posicao = separadorDeCustos.lastIndex;
  }
  return [];
}

export function separarCustos(titulo: string): { nome: string; custos: string[] } {
  let nome = titulo.trim();
  const custos: string[] = [];
  for (;;) {
    const grupo = nome.match(/\s+\(([^()]+)\)$/u);
    const encontrados = grupo ? lerCustosEntreParenteses(grupo[1].trim()) : [];
    const sufixoSimples = encontrados.length ? null : sufixo.exec(nome);
    const inicio = encontrados.length ? grupo!.index : sufixoSimples?.index;
    if (inicio === undefined) break;
    const base = nome.slice(0, inicio).replace(/(?:\s+[+·/]\s*|\s*[:,]\s*)$/, "").trimEnd();
    if (!base || /(?:^|\s)(?:de|da|do|das|dos|em|a)\s*$/iu.test(base)) break;
    custos.unshift(...(encontrados.length ? encontrados : [sufixoSimples![1]]));
    nome = base;
  }
  return { nome, custos };
}

export function normalizarReferencia(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export const ehRank = (titulo: string): boolean => /^rank\b/i.test(titulo.trim());
const grupo = /^(?:rank\b|nível\s+\d|magias de (?:nível|trama)\b|lista de magias$|funções$|ações$|ações de |características$|características de classe\b|armamento$|subclasses?\b|serpentes$)/i;
const exemplo = /^(?:exemplo(?:s)?\b|a testemunha$|chegada da segurança\b)/i;
const regraAberta = new Set(["sobrecarga", "ruptura", "dano massivo", "protocolo reativo", "nucleo de ia", "modificacoes do artifice"]);

export function classificarBloco(titulo: string, familia: FamiliaEditorial, opcoes: {
  recolhivel: boolean;
  nivel?: SemanticaCompendio["nivel"];
  contextoRank?: boolean;
  rotuloLocal?: boolean;
  temCampos?: boolean;
  emExemplo?: boolean;
}): SemanticaCompendio {
  const { recolhivel, nivel, contextoRank, rotuloLocal, temCampos, emExemplo } = opcoes;
  const { nome, custos } = recolhivel || familia === "classe" ? separarCustos(titulo) : { nome: titulo, custos: [] };
  const base = { nome, custos, nivel, recolhivel };
  if (exemplo.test(nome)) return { ...base, papel: "exemplo" };
  if (nivel === 1 || nivel === 2) return { ...base, papel: "secao" };
  if (grupo.test(nome)) return { ...base, papel: "grupo" };
  if (emExemplo || familia === "lore") return { ...base, papel: "subsecao" };
  if (rotuloLocal) {
    const campo = /^(efeito|gatilho|resposta|duração|limite|alcance|requisito|custo|frequência|especial)$/i.test(nome);
    return { ...base, papel: "rotulo-local", ...(campo ? {} : { categoria: "classe" }) };
  }
  if (regraAberta.has(normalizarReferencia(nome)) || (familia === "classe" && contextoRank && nivel === 4)) {
    return { ...base, papel: "verbete", categoria: familia === "classe" ? "classe" : "regra" };
  }
  if (!nivel && recolhivel && (familia === "condicoes" || familia === "combate" || familia === "vertente" || custos.length || temCampos)) {
    const categoria: CategoriaReferencia =
      familia === "condicoes" ? "condicao" : familia === "combate" ? "acao" : familia === "vertente" ? "vertente" : familia === "classe" ? "classe" : "regra";
    return { ...base, papel: "ficha", categoria };
  }
  return { ...base, papel: recolhivel ? "grupo" : "subsecao" };
}

const flexoesCondicao: Record<string, readonly string[]> = {
  caido: ["Caída", "Caídos", "Caídas"],
  agarrado: ["Agarrada", "Agarradas", "Agarrados"],
  atordoado: ["Atordoada", "Atordoadas", "Atordoados"],
  contundido: ["Contundida", "Contundidas", "Contundidos"],
  envenenado: ["Envenenada", "Envenenadas", "Envenenados"],
  ofuscado: ["Ofuscada", "Ofuscadas", "Ofuscados"],
  imobilizado: ["Imobilizada", "Imobilizadas", "Imobilizados"],
};
const condicoesComNivel = new Set(["queimando", "sangrando", "lento", "envenenado", "ofuscado", "contundido"]);
const porFlexao = new Map(Object.entries(flexoesCondicao).flatMap(([nome, formas]) => formas.map((forma) => [normalizarReferencia(forma), nome])));

export function flexoesDeCondicao(nome: string): readonly string[] {
  return flexoesCondicao[normalizarReferencia(nome)] ?? [];
}

export function condicaoComNivel(nome: string): boolean {
  return condicoesComNivel.has(normalizarReferencia(nome));
}

export function nomeDaCondicaoPorAlias(termo: string): string | undefined {
  const chave = normalizarReferencia(termo);
  const semNivel = chave.replace(/\s+[1-9]\d*$/, "");
  if (semNivel === chave) return porFlexao.get(chave);
  const canonico = porFlexao.get(semNivel) ?? semNivel;
  return condicoesComNivel.has(canonico) ? canonico : undefined;
}
