/** Extração offline. A única entrada editorial passa pela validação integral da Fase B. */
import { COMPENDIO_V15 } from "./configuracao";
import { blocosEmOrdem, semHifens, type BlocoNotion } from "./converter";
import { prepararCompendioV15, type CapturaCompendioV15 } from "./preparar";
import { filhosDoBloco } from "./referencias";
import { normalizarReferencia, separarCustos } from "./semantica";
import type { BlocoCompendio } from "./tipos";
import { renderizarBlocos, type BlocoNotion as BlocoMarkdown } from "../../../scripts/dev/v12/notionTexto";

const matriz = [
  [7, 12, 8, 7, 7], [8, 8, 9, 2, 3], [8, 9, 10, 7, 4],
  [8, 12, 8, 6, 2], [9, 9, 9, 6, 5], [10, 10, 15, 6, 5],
];
const nomes = ["Biótica", "Cinética", "Cognitiva", "Energética", "Material", "Sináptica"];
const camposBase = ["Nível", "Tipo", "Alcance", "Duração", "Pré-requisito"];
const galeria = COMPENDIO_V15.galerias[1];
type Rich = { plain_text: string; href?: string; annotations?: { bold?: boolean; italic?: boolean; code?: boolean; strikethrough?: boolean } };
const trechos = (r: Rich[]) => r.map(t => ({ texto: t.plain_text, link: t.href, negrito: t.annotations?.bold, italico: t.annotations?.italic, codigo: t.annotations?.code, riscado: t.annotations?.strikethrough }));
function markdown(b: BlocoNotion): BlocoMarkdown {
  const dados = b[b.type] as { rich_text?: Rich[]; cells?: Rich[][]; caption?: Rich[] };
  return { tipo: b.type, trechos: trechos(dados.rich_text ?? dados.caption ?? []), celulas: dados.cells?.map(trechos), filhos: b.filhos?.map(markdown) };
}
function indexar(blocos: BlocoNotion[], indice = new Map<string, BlocoNotion>()) {
  for (const b of blocos) {
    indice.set(semHifens(b.id), b);
    if (b.filhos) indexar(b.filhos, indice);
  }
  return indice;
}
function custoEstruturado(texto: string) {
  const t = normalizarReferencia(texto);
  const recurso = /\bmana\b/.test(t) ? "Mana" : /\bpa\b/.test(t) ? "PA" : /\bram\b/.test(t) ? "RAM"
    : /reac(?:ao|oes)/.test(t) ? "Reações" : /livre/.test(t) ? "ação livre" : "tempo";
  const intervalo = t.match(/^(\d+)\s*[-–]\s*(\d+)\s+/);
  const fixo = t.match(/^(\d+)\s+/);
  if (intervalo) return { texto, recurso, tipo: "intervalo", minimo: Number(intervalo[1]), maximo: Number(intervalo[2]) };
  if (fixo) return { texto, recurso, tipo: "fixo", valor: Number(fixo[1]) };
  return { texto, recurso, tipo: t.includes("variavel") ? "variável" : "literal" };
}

function ficha(b: BlocoCompendio, original: BlocoNotion, pagina: string, vertente: string, nivel: number, caminho: string[]) {
  const titulo = (b.tipo === "verbete" ? b.titulo : []).map(t => t.texto).join("");
  const tempo = titulo.trim().match(/\s+(tempo variável)$/iu);
  const { nome, custos } = separarCustos(tempo ? titulo.slice(0, tempo.index) : titulo);
  if (tempo) custos.push(tempo[1]);
  const id = pagina + "#" + b.origem;
  const problemas: string[] = [];
  const campos: { rotulo: string; valor: string; bloco: string }[] = [];
  const descricao: BlocoNotion[] = [];
  for (const filho of original.filhos ?? []) {
    const texto = markdown(filho).trechos?.map(t => t.texto).join("") ?? "";
    const campo = filho.type === "paragraph" && /^(Nível|Tipo|Alcance|Duração|Pré-requisito|Aquisição):\s*(.*)$/su.exec(texto.trim());
    if (campo) {
      campos.push({ rotulo: campo[1], valor: campo[2], bloco: filho.id });
      if (!campo[2] || filho.filhos?.length) problemas.push("campo vazio ou composto: " + campo[1]);
    } else descricao.push(filho);
  }
  const mergulho = normalizarReferencia(nome) === "mergulho" && vertente === "Sináptica";
  const exigidos = mergulho ? [...camposBase, "Aquisição"] : camposBase;
  for (const chave of new Set([...exigidos, ...campos.map(c => c.rotulo)])) {
    if (!exigidos.includes(chave) || campos.filter(c => c.rotulo === chave).length !== 1) problemas.push("campo ausente, inesperado ou repetido: " + chave);
  }
  if (mergulho && !/\bautom[aá]tic[ao](?:mente)?\b/iu.test(campos.find(c => c.rotulo === "Aquisição")?.valor ?? "")) {
    problemas.push("Aquisição de Mergulho exige conferência com a auditoria");
  }
  if (campos.filter(c => c.rotulo !== "Aquisição").some((c,i) => c.rotulo !== camposBase[i])) problemas.push("ordem dos campos divergente");
  if (campos.find(c => c.rotulo === "Nível")?.valor.trim() !== String(nivel)) problemas.push("nível declarado diverge do agrupamento");
  if (!custos.some(c => /mana/i.test(c)) || custos.length < 2 || !nome || /\b(?:MANA|PA|RAM)\s*[+,/]/iu.test(nome)) problemas.push("cabeçalho de custo incompleto");
  const custosDeclarados = custos.map(custoEstruturado);
  if (custosDeclarados.some(c => c.minimo !== undefined && c.maximo! < c.minimo)) problemas.push("intervalo de custo invertido");
  const descricaoMarkdown = renderizarBlocos(descricao.map(markdown));
  if (!descricaoMarkdown) problemas.push("descrição ausente");
  return { id, pagina, vertente, nivel, caminho, nome, titulo, custos, custosDeclarados, campos, descricaoMarkdown, original, problemas };
}
export type MagiaV15 = ReturnType<typeof ficha>;

export function extrairCatalogos(captura: CapturaCompendioV15, commit: string | null, primeira = true) {
  const { documentos, manifesto } = prepararCompendioV15(captura, commit, [], primeira);
  const magias: MagiaV15[] = [];
  const problemas: string[] = [];
  const inventario = galeria.paginas.map((pagina, i) => {
    const doc = documentos.find(d => d.notionPageId === pagina);
    if (!doc) throw new Error("Vertente canônica ausente: " + pagina);
    const nome = nomes[i];
    if (doc.paiPageId !== galeria.capitulo || normalizarReferencia(doc.titulo) !== normalizarReferencia(nome)) throw new Error("Identidade de Vertente divergente: " + pagina);
    const originais = indexar(captura.paginas[pagina].blocos);
    const niveis = [0, 0, 0, 0, 0];
    const grupos: number[] = [];
    const tramas: number[] = [];
    const listas = doc.blocos.filter(b => b.editorial?.nivel === 2 && normalizarReferencia(b.editorial.nome) === "lista de magias");
    if (listas.length !== 1) problemas.push(nome + ": esperado um H2 LISTA DE MAGIAS");
    const fichasPagina: MagiaV15[] = [];
    function visitar(blocos: BlocoCompendio[], nivel: number, caminho: string[]) {
      for (const b of blocos) {
        const e = b.editorial;
        const titulo = normalizarReferencia(e?.nome ?? "");
        const grupo = e?.nivel === 3 && /^magias de nivel ([1-5])$/.exec(titulo);
        if (grupo && !nivel) {
          const n = Number(grupo[1]);
          grupos.push(n);
          visitar(filhosDoBloco(b), n, [...caminho, b.origem!]);
        } else if (e?.nivel === 4 && titulo === "magias de trama" && nivel) {
          tramas.push(nivel);
          if (e.recolhivel || caminho.length !== 2) problemas.push(nome + ": estrutura de Trama divergente");
          visitar(filhosDoBloco(b), nivel, [...caminho, b.origem!]);
        } else if (b.tipo === "verbete" && e?.papel === "ficha" && nivel) {
          const magia = ficha(b, originais.get(b.origem!)!, pagina, nome, nivel, caminho);
          fichasPagina.push(magia);
          niveis[nivel - 1]++;
        } else if (e?.nivel || b.tipo === "verbete" || [...blocosEmOrdem(filhosDoBloco(b))].some(f => f.tipo === "verbete" || f.editorial?.nivel)) {
          problemas.push(nome + ": agrupamento ou ficha fora da hierarquia em " + b.origem);
        }
      }
    }
    for (const lista of listas) visitar(filhosDoBloco(lista), 0, [lista.origem!]);
    if (grupos.join() !== "1,2,3,4,5" || tramas.join() !== (i === 5 ? "1,2,3,4,5" : "")) problemas.push(nome + ": níveis ou grupos de Trama divergentes");
    if (primeira && niveis.join() !== matriz[i].join()) problemas.push(nome + ": distribuição por nível diverge da auditoria");
    const vistos = new Set<string>();
    for (const m of fichasPagina) {
      const chave = normalizarReferencia(m.nome);
      if (vistos.has(chave)) problemas.push(nome + ": possível ficha duplicada: " + m.id);
      vistos.add(chave);
      problemas.push(...m.problemas.map(p => m.id + ": " + p));
    }
    magias.push(...fichasPagina);
    return { nome, pagina, niveis, esperados: matriz[i], tramas, campos: fichasPagina.reduce((s,m) => s + m.campos.length, 0) };
  });
  const campos = inventario.reduce((s,v) => s + v.campos, 0);
  if (primeira && (campos !== 1146 || magias.length !== 229)) problemas.push("Inventário incompleto frente a 229 fichas e 1.146 campos");
  const origens = magias.map(m => semHifens(m.original.id));
  if (new Set(origens).size !== origens.length) problemas.push("Identidade de bloco repetida entre Vertentes");
  const referencias = documentos.flatMap(d => (d.referencias ?? []).filter(r =>
    r.categoria === "condicao" || r.categoria === "acao" || r.categoria === "classe"
  ).map(r => ({ pagina: d.notionPageId, ...r })));
  const classes = documentos.filter(d => d.categoriaReferencia === "classe").map(d => ({ pagina: d.notionPageId, nome: d.titulo, pai: d.paiPageId }));
  const capitulosEstruturados = documentos.filter(d => d.numero !== null &&
    [3,4,5,6,9,10,12,15,17,18,19,20,21,22,23,24,25,26,27,28,29,30].includes(d.numero)
  ).map(d => ({
    numero: d.numero, pagina: d.notionPageId, titulo: d.titulo,
    secoes: (d.referencias ?? []).filter(r => r.nivel).map(r => ({ titulo: r.titulo, bloco: r.ancora, caminho: r.caminho })),
    tabelas: [...blocosEmOrdem(d.blocos)].filter(b => b.tipo === "tabela").map(b => ({ bloco: b.origem, linhas: b.origensLinhas })),
  }));
  return { formato: "ruptura.catalogos.candidato.v1.5.1", inventarioConforme: problemas.length === 0, manifesto, documentos, inventario, magias, campos, classes, referencias, capitulosEstruturados, problemas };
}
