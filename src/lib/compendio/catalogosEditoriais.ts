import { blocosEmOrdem } from "./converter";
import { COMPENDIO_V15 } from "./configuracao";
import { filhosDoBloco } from "./referencias";
import { normalizarReferencia } from "./semantica";
import type { BlocoCompendio, CapituloCompendio, TrechoCompendio, TextosVertente } from "./tipos";
import type { ClassContentV12, FeatureV12, SubclassContentV12 } from "../rulesetV12/contracts";

const CLASSES = ["vanguarda", "combatente", "cacador", "infiltrador", "tecnico", "ancora", "face"];
const VERTENTES = ["biotica", "cinetica", "cognitiva", "energetica", "material", "sinaptica"];
const fonte = (slugs: string[], ids: readonly string[]) => new Map(slugs.map((slug, i) => [slug, ids[i]]));
export const PAGINAS_CLASSES = fonte(CLASSES, COMPENDIO_V15.galerias[0].paginas);
export const PAGINAS_VERTENTES = fonte(VERTENTES, COMPENDIO_V15.galerias[1].paginas);
const normalizar = normalizarReferencia;
const literal = (ts: TrechoCompendio[]) => ts.map(t => t.texto).join("").trim();
const titulo = (b: BlocoCompendio) => b.editorial?.nome ??
  (b.tipo === "verbete" ? literal(b.titulo) : "texto" in b ? literal(b.texto) : "");
const nome = (b: BlocoCompendio) => normalizar(titulo(b));

function localizar(blocos: BlocoCompendio[], predicado: (b: BlocoCompendio) => boolean) {
  const encontrados = blocos.filter(predicado);
  if (encontrados.length > 1) throw new Error("Seleção editorial ambígua no Novo Livro: " + encontrados.map(titulo).join(", "));
  return encontrados[0];
}

function trechoMarkdown(ts: TrechoCompendio[]) {
  return ts.map(t => {
    let texto = t.texto;
    if (t.termo) texto = "`" + texto + "`";
    if (t.negrito) texto = "**" + texto + "**";
    if (t.italico) texto = "*" + texto + "*";
    const url = t.paginaNotionId ? "https://www.notion.so/" + t.paginaNotionId + (t.fragmento ? "#" + t.fragmento : "") : t.url;
    return url ? "[" + texto + "](" + url + ")" : texto;
  }).join("");
}

function markdown(bs: BlocoCompendio[]): string {
  return bs.flatMap((b): string[] => {
    switch (b.tipo) {
      case "titulo": return ["#".repeat(b.nivel) + " " + trechoMarkdown(b.texto), markdown(filhosDoBloco(b))];
      case "verbete": return ["#### " + trechoMarkdown(b.titulo), markdown(b.filhos)];
      case "paragrafo": return [trechoMarkdown(b.texto), markdown(filhosDoBloco(b))];
      case "citacao":
      case "destaque": return [[trechoMarkdown(b.texto), markdown(b.filhos)].filter(Boolean).join("\n\n").split("\n").map(l => "> " + l).join("\n")];
      case "lista": return [b.itens.map((it, i) => {
        const linha = (b.ordenada ? (i + 1) + ". " : "- ") + trechoMarkdown(it.texto);
        const filhos = markdown(it.filhos);
        return filhos ? linha + "\n" + filhos.split("\n").map(l => "  " + l).join("\n") : linha;
      }).join("\n")];
      case "tabela": {
        const linhas = b.linhas.map(l => l.map(c => trechoMarkdown(c).replaceAll("|", "\\|").replaceAll("\n", " ")));
        if (linhas.length && b.cabecalhoLinha) linhas.splice(1, 0, linhas[0].map(() => "---"));
        return [linhas.map(l => "| " + l.join(" | ") + " |").join("\n")];
      }
      case "link_pagina": return ["[" + (b.titulo ?? "Capítulo") + "](https://www.notion.so/" + b.paginaNotionId + ")"];
      case "imagem": return [trechoMarkdown(b.legenda)];
      case "divisor": return ["---"];
      default: return [];
    }
  }).filter(Boolean).join("\n\n");
}

function prosa(blocos: BlocoCompendio[]) {
  const introdutorios: string[] = [];
  for (const bloco of blocos) {
    if (bloco.tipo === "titulo" || bloco.tipo === "verbete") break;
    if (bloco.tipo === "paragrafo") {
      const texto = literal(bloco.texto);
      if (texto && !/^(?:papel principal|pap[eé]is secund[aá]rios)\b/i.test(texto)) introdutorios.push(texto);
    }
  }
  return introdutorios.join("\n\n");
}

type CatalogoVigente = {
  id: string;
  slug: string;
  status: string;
  payload_hash: string;
  content_type: "class" | "subclass" | "condition" | "combat_action" | "item" | "rune" | "escalpo" | "companion_model";
  payload: Record<string, unknown>;
};

export type { CatalogoVigente };

function textosDoRank(ramo: BlocoCompendio | undefined, r: string, features: FeatureV12[], pendentes: string[], slug: string) {
  const rank = localizar(ramo ? filhosDoBloco(ramo) : [], b => nome(b) === "rank " + r.toLowerCase());
  const filhos = rank ? filhosDoBloco(rank) : [];
  const segmentos = features.map(f => localizar(filhos, b => b.editorial?.papel !== "exemplo" &&
    (nome(b) === normalizar(f.nome) || (
      slug === "tecnico" && f.slug === "funcoes_do_ranking_" + r.toLowerCase() && nome(b) === "funcoes"
    ))));
  const textoConfirmado = (f: FeatureV12) => {
    if (slug === "coordenador" && f.slug === "limite_de_focos_coordenador_" + r.toLowerCase()) {
      const frase = "Seu limite de Focos aumenta em " + (r === "E" ? "" : "mais ") + "1";
      return filhos.some(b => b.tipo === "paragrafo" && literal(b.texto).startsWith(frase + ",")) ? frase + "." : null;
    }
    return null;
  };
  return features.map((f, i) => {
    const segmento = segmentos[i];
    if (!segmento || !filhosDoBloco(segmento).length) {
      const descricao = textoConfirmado(f);
      if (descricao) return { ...f, descricao };
      pendentes.push(slug + "#" + f.slug);
      return f;
    }
    const indice = filhos.indexOf(segmento);
    const seguinte = segmentos.filter(b => b && filhos.indexOf(b) > indice).map(b => filhos.indexOf(b!));
    const fim = seguinte.length ? Math.min(...seguinte) : filhos.length;
    const descricao = markdown([...filhosDoBloco(segmento), ...filhos.slice(indice + 1, fim)]);
    return descricao ? { ...f, descricao } : f;
  });
}

function atualizarClasse<T extends ClassContentV12 | SubclassContentV12>(
  atual: T,
  raiz: BlocoCompendio[],
  ramo: BlocoCompendio | undefined,
  pendentes: string[],
): T {
  const descricao = prosa(raiz) || atual.descricao;
  const caracteristicas = Object.fromEntries(Object.entries(atual.caracteristicas).map(([r, fs]) =>
    [r, textosDoRank(ramo, r, fs, pendentes, atual.slug)]
  ));
  return { ...atual, descricao, caracteristicas };
}

const tiposComerciais = new Set(["item", "rune", "escalpo", "companion_model"]);
const raridades = new Map(["Muito Comum", "Comum", "Incomum", "Raro", "Muito Raro"].map(r => [normalizar(r), r]));
type LinhaComercial = { pagina: string; bloco: string; nome: string; tipo: string; preco: string; raridade: string };

function inventarioComercial(paginas: CapituloCompendio[]) {
  const capitulos = new Set<string>(COMPENDIO_V15.capitulos.slice(22, 29));
  const linhas: LinhaComercial[] = [];
  for (const pagina of paginas) {
    if (!capitulos.has(pagina.notionPageId)) continue;
    for (const b of blocosEmOrdem(pagina.blocos)) {
      if (b.tipo !== "tabela" || !b.cabecalhoLinha) continue;
      const [cabecalho, ...corpo] = b.linhas;
      const rotulos = cabecalho?.map(c => normalizar(literal(c))) ?? [];
      const preco = rotulos.findIndex(c => /^preco(?:$|\s*\()/.test(c));
      const raridade = rotulos.indexOf("raridade");
      if (preco < 1 || raridade < 1) continue;
      const tipo = rotulos[0] === "runa" ? "rune"
        : pagina.notionPageId === COMPENDIO_V15.capitulos[25] && rotulos[0] === "nome" && rotulos.includes("integridade") ? "escalpo"
        : pagina.notionPageId === COMPENDIO_V15.capitulos[26] && rotulos[0] === "maquina" ? "companion_model"
        : "item";
      corpo.forEach((linha, i) => {
        const bloco = b.origensLinhas?.[i + 1];
        if (!bloco || linha.length !== rotulos.length) return;
        const rotulo = literal(linha[0]);
        const modulo = tipo === "escalpo" && /^↳/.test(rotulo);
        const rpi = pagina.notionPageId === COMPENDIO_V15.capitulos[25] && rotulos[0] === "rpi forjado";
        const nome = modulo ? rotulo.replace(/^↳\s*/, "") : rpi ? "RPI Forjado (" + rotulo + ")" : rotulo;
        linhas.push({ pagina: pagina.notionPageId, bloco, nome, tipo: modulo ? "modulo_escalpo" : rpi ? "escalpo" : tipo,
          preco: literal(linha[preco]), raridade: literal(linha[raridade]) });
      });
    }
  }
  return linhas;
}

function atualizarComercial(doc: CatalogoVigente, linhas: LinhaComercial[], vigentes: CatalogoVigente[]) {
  const p = doc.payload;
  const modulo = doc.content_type === "item" && p.categoria === "modulo_escalpo";
  if (typeof p.nome !== "string" || typeof p.preco !== "number" || (!modulo && typeof p.raridade !== "string")) return;
  const nomePublicado = normalizar(p.nome);
  if (vigentes.filter(v => v.status === "published" && tiposComerciais.has(v.content_type) &&
    typeof v.payload.nome === "string" && normalizar(v.payload.nome) === nomePublicado).length > 1) return;
  const candidatas = linhas.filter(l => normalizar(l.nome) === nomePublicado && (modulo ? "modulo_escalpo" : doc.content_type) === l.tipo);
  if (candidatas.length !== 1) return;
  const linha = candidatas[0];
  const label = raridades.get(normalizar(linha.raridade));
  const preco = /^(?:[Ⱥ₳]\s*)?(\d+(?:\.\d{3})*)(?:\s*[Ⱥ₳])?(?:\s+(por unidade|pelo conjunto|por região))?$/iu.exec(linha.preco);
  if ((!modulo && !label) || (modulo && normalizar(linha.raridade) !== "modulo") || !preco ||
    normalizar(preco[2] ?? "") !== normalizar(String(p.preco_qualificador ?? ""))) return;
  const valor = Number(preco[1].replaceAll(".", ""));
  if (!Number.isSafeInteger(valor)) return;
  return { ...doc, payload: { ...p, preco: valor, preco_texto: linha.preco,
    ...(label ? { raridade: normalizar(label).replaceAll(" ", "_"), raridade_label: label } : {}),
    fonte_notion: { paginaNotionId: linha.pagina, linhaBlocoId: linha.bloco } } };
}

export function prepararCatalogosEditoriais(paginas: CapituloCompendio[], vigentes: CatalogoVigente[]) {
  const porPagina = new Map(paginas.map(p => [p.notionPageId, p]));
  const pendentes: string[] = [];
  const modulosComContratoLegado: string[] = [];
  const comerciais = inventarioComercial(paginas);
  const documentos = vigentes.flatMap<CatalogoVigente>(doc => {
    if (doc.status !== "published") return [];
    if (tiposComerciais.has(doc.content_type)) {
      const atualizado = atualizarComercial(doc, comerciais, vigentes);
      if (!atualizado) pendentes.push(doc.id);
      else if (doc.payload.categoria === "modulo_escalpo") modulosComContratoLegado.push(doc.id);
      return atualizado ? [atualizado] : [];
    }
    if (doc.content_type === "class" || doc.content_type === "subclass") {
      const atual = doc.payload as unknown as ClassContentV12 | SubclassContentV12;
      const classe = "classe_slug" in atual ? atual.classe_slug : doc.slug;
      const id = PAGINAS_CLASSES.get(classe);
      const capitulo = id && porPagina.get(id);
      if (!capitulo) return [];
      const blocos = capitulo.blocos;
      if ("classe_slug" in atual) {
        const lista = localizar(blocos, b => b.editorial?.nivel === 2 && nome(b).startsWith("subclasses de "));
        const sub = localizar(lista ? filhosDoBloco(lista) : [], b => b.editorial?.nivel === 3 && nome(b) === normalizar(atual.nome));
        if (!sub) { pendentes.push(doc.id); return []; }
        return [{ ...doc, payload: { ...atualizarClasse(atual, filhosDoBloco(sub), sub, pendentes),
          fonte_notion: { paginaNotionId: id, blocoNotionId: sub.origem } } }];
      }
      if (normalizar(capitulo.titulo) !== normalizar(atual.nome)) throw new Error("Identidade de classe divergente: " + doc.id);
      const ramo = localizar(blocos, b => b.editorial?.nivel === 2 && nome(b) === "caracteristicas de classe");
      return [{ ...doc, payload: { ...atualizarClasse(atual, blocos, ramo, pendentes), fonte_notion: { paginaNotionId: id } } }];
    }
    const condicao = doc.content_type === "condition";
    const capitulo = porPagina.get(COMPENDIO_V15.capitulos[condicao ? 14 : 20]);
    if (!capitulo || typeof doc.payload.nome !== "string") return [];
    const referencia = normalizar(doc.payload.nome);
    const identidades = (capitulo.referencias ?? []).filter(r => r.categoria === (condicao ? "condicao" : "acao")
      && normalizar(r.nome) === referencia);
    if (identidades.length !== 1) { pendentes.push(doc.id); return []; }
    // O corpo original fica no Compêndio. A origem vincula o registro da biblioteca
    // sem substituir a descrição usada junto da automação enquanto a mecânica não for comparada.
    return [{ ...doc, payload: { ...doc.payload,
      fonte_notion: { paginaNotionId: capitulo.notionPageId, blocoNotionId: identidades[0].ancora } } }];
  });

  return { documentos, pendentes, modulosComContratoLegado };
}

export function textosDaVertente(blocos: BlocoCompendio[]): TextosVertente {
  const praticas = blocos.filter(b => b.tipo === "destaque");
  const pratica = (nomeDaPratica: string) => {
    for (const bloco of praticas) {
      if (bloco.tipo !== "destaque") continue;
      const texto = literal(bloco.texto);
      if (normalizar(texto.split(/[:\n]/)[0]) !== nomeDaPratica && normalizar(bloco.texto[0]?.texto ?? "") !== nomeDaPratica) continue;
      const resto = markdown(bloco.filhos);
      const corpo = texto.replace(/^(?:canaliza[cç][aã]o|manifesta[cç][aã]o)\s*[:\n]?\s*/iu, "");
      if (corpo || resto) return [corpo, resto].filter(Boolean).join("\n\n");
    }
  };
  const primaria = localizar(blocos, b => b.editorial?.nivel === 2 && nome(b) === "vertente primaria");
  const corpo = primaria ? filhosDoBloco(primaria) : [];
  const n3 = localizar(corpo, b => b.editorial?.nivel === 3 && /^nivel 3\s*:/.test(nome(b)));
  return {
    cast: pratica("canalizacao"), manif: pratica("manifestacao"),
    primaria: n3 ? { intro: prosa(corpo), nivel3: {
      titulo: titulo(n3).replace(/^nível 3\s*:\s*/iu, ""), descricao: markdown(filhosDoBloco(n3)),
    } } : undefined,
  };
}
