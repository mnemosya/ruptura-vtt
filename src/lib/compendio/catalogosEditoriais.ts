import { catalogoAcoesPublicadas } from "../character/abaAcoes";
import { lerModelosCompanheiros } from "../character/huntingCompanion";
import { blocosEmOrdem } from "./converter";
import { COMPENDIO_V15 } from "./configuracao";
import { filhosDoBloco, localizarAncora, mesmaAncora } from "./referencias";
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

const caracteristicasReorganizadas: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  terapeuta: { expertise_cognitiva: "expertise cognitiva", leitura_de_desgaste: "leitura de desgaste" },
  vitalista: { triagem_de_combate: "triagem de combate", atendimento: "atendimento" },
  artifice: { gatilho_runico: "gatilho modular", oficina_aprimorada: "3e90a136355282e4ab8b81c8ac0acb7c" },
  brutalista: { dados_originais_de_dano: "0c80a1363552829c81f6013ca1297da7" },
  face: { testes_de_interacao: "0a60a136355282048341018eaa73d827" },
  infiltrador: { procurar_brecha: "01a0a1363552836d97888191b2e2fecd" },
  tecnico: { reprogramar: "ec60a136355282bbb06c811fd989dbe8", restaurar: "bb80a13635528234b63f81253cde73b8",
    operacao_sincronizada: "b940a1363552829ba86a81a3d419779d" },
};

function rotuloEmParagrafo(b: BlocoCompendio) {
  if (b.tipo !== "paragrafo") return false;
  const texto = literal(b.texto);
  return b.texto.every(t => t.negrito || !t.texto.trim()) && /^[\p{Lu}][^.!?:]{1,79}$/u.test(texto)
    && texto === texto.toLocaleUpperCase("pt-BR");
}

function corpoDepoisDoRotulo(blocos: BlocoCompendio[], rotulo: BlocoCompendio): BlocoCompendio[] {
  const i = blocos.indexOf(rotulo);
  if (i < 0) {
    for (const bloco of blocos) {
      const achado = corpoDepoisDoRotulo(filhosDoBloco(bloco), rotulo);
      if (achado.length) return achado;
    }
    return [];
  }
  const fim = blocos.findIndex((b, n) => n > i && (b.tipo === "titulo" || b.tipo === "verbete" || rotuloEmParagrafo(b)));
  return blocos.slice(i + 1, fim === -1 ? undefined : fim);
}

function redistribuirCaracteristicas(atual: ClassContentV12 | SubclassContentV12, ramo: BlocoCompendio | undefined) {
  const caracteristicas: Record<string, FeatureV12[]> = {};
  const revisadas = new Set<string>();
  const nomes = caracteristicasReorganizadas[atual.slug] ?? {};
  const ranks = ramo ? filhosDoBloco(ramo).filter(b => /^rank [a-s]$/.test(nome(b))) : [];
  for (const [anterior, features] of Object.entries(atual.caracteristicas)) {
    caracteristicas[anterior] ??= [];
    for (const f of features) {
      // A antiga Manobra Social deixou de ser uma característica ativa.
      // A Reserva de Confiança e a Interação Cognitiva têm contratos próprios.
      if (atual.slug === "face" && f.slug === "manobras_sociais" &&
          ranks.some(rank => [...blocosEmOrdem(filhosDoBloco(rank))].some(b => mesmaAncora(b.origem, "dc30a1363552820ca9e701e7918dcd0a")))) continue;
      const rotulo = nomes[f.slug];
      const encontradas = !rotulo ? [] : ranks.flatMap(rank =>
        [...blocosEmOrdem(filhosDoBloco(rank))].filter(b => mesmaAncora(b.origem, rotulo) || nome(b) === rotulo ||
          (b.tipo === "paragrafo" && nome(b).startsWith(rotulo + " "))).map(bloco => ({ rank, bloco })));
      const origem = encontradas.length === 1 ? encontradas[0] : undefined;
      const descricao = origem && (
        origem.bloco.tipo === "paragrafo" && !filhosDoBloco(origem.bloco).length && rotuloEmParagrafo(origem.bloco)
          ? markdown(corpoDepoisDoRotulo(filhosDoBloco(origem.rank), origem.bloco))
          : ["paragrafo", "destaque"].includes(origem.bloco.tipo)
            ? markdown([origem.bloco]) : markdown(filhosDoBloco(origem.bloco))
      );
      const destino = descricao && origem ? nome(origem.rank).slice(-1).toUpperCase() : anterior;
      caracteristicas[destino] ??= [];
      if (descricao) revisadas.add(f.slug);
      caracteristicas[destino].push(descricao ? { ...f, descricao,
        ...(f.slug === "gatilho_runico" ? { nome: titulo(origem!.bloco) } : {}) } : f);
    }
  }
  return { caracteristicas, revisadas };
}

function textosDoRank(ramo: BlocoCompendio | undefined, r: string, features: FeatureV12[], pendentes: string[], slug: string, revisadas: Set<string>) {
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
    if (revisadas.has(f.slug)) return f;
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
  const ordenacao = redistribuirCaracteristicas(atual, ramo);
  const caracteristicas = Object.fromEntries(Object.entries(ordenacao.caracteristicas).map(([r, fs]) =>
    [r, textosDoRank(ramo, r, fs, pendentes, atual.slug, ordenacao.revisadas)]
  ));
  return { ...atual, descricao, caracteristicas };
}

const tiposComerciais = new Set(["item", "rune", "escalpo", "companion_model"]);
const raridades = new Map(["Muito Comum", "Comum", "Incomum", "Raro", "Muito Raro"].map(r => [normalizar(r), r]));
type LinhaComercial = { pagina: string; bloco: string; nome: string; tipo: string; preco: string; raridade: string;
  campos: Record<string, string>; cabecalho: string };
const armasLegadasSemOferta = new Set([
  "armas_crioagulha", "armas_fundidora", "armas_fuzil_voltaico", "armas_lanca_crio", "armas_pistola_de_feixe",
  "armas_repetidora_termica", "armas_ressonador_de_cerco", "armas_rifle_de_feixe_concentrado",
]);
const nomesComerciaisRevisados: Readonly<Record<string, string>> = {
  armas_arpao: "Flecha Arpão",
  armas_eletrica: "Flecha Elétrica",
  armas_explosiva: "Flecha Explosiva",
  armas_fixacao: "Flecha de Fixação",
  armas_armas_de_arremesso_e_disparo_flamejante: "Flecha Flamejante",
  armas_armas_de_arremesso_e_disparo_toxica_d8c52d: "Flecha Tóxica",
  armas_compacta: "Célula Compacta",
  armas_padrao: "Célula Padrão",
  armas_alta_capacidade: "Célula de Alta Capacidade",
  armas_alta_densidade: "Célula de Alta Densidade",
  armas_bb_6_claws_escopeta_curta: "BB-6 Rotten (Escopeta Curta)",
  escalpos_buffer_de_ram: "Buffer de RAM (Deck Sináptico)",
  escalpos_contramedidas_automaticas: "Contramedidas Automáticas (Deck Sináptico)",
  escalpos_veu_de_malha: "Véu de Malha (Deck Sináptico)",
};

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
          preco: literal(linha[preco]), raridade: literal(linha[raridade]), cabecalho: rotulos[0],
          campos: Object.fromEntries(rotulos.map((rotulo, j) => [rotulo, literal(linha[j])])) });
      });
    }
  }
  return linhas;
}

function atualizarComercial(doc: CatalogoVigente, linhas: LinhaComercial[], vigentes: CatalogoVigente[], paginas: Map<string, CapituloCompendio>) {
  const p = doc.payload;
  const modulo = doc.content_type === "item" && p.categoria === "modulo_escalpo";
  if (typeof p.nome !== "string" || typeof p.preco !== "number" || (!modulo && typeof p.raridade !== "string")) return;
  const nomePublicado = normalizar(p.nome);
  const homonimos = vigentes.filter(v => v.status === "published" && tiposComerciais.has(v.content_type) &&
    (!nomesComerciaisRevisados[doc.slug] || v.content_type === doc.content_type) && typeof v.payload.nome === "string" && normalizar(v.payload.nome) === nomePublicado).length > 1;
  const rotuloEsperado = normalizar(nomesComerciaisRevisados[doc.slug] ?? p.nome).replaceAll("-", " ");
  const municaoRevisada = p.categoria === "municao" && (p.subtipo === "Flecha" || p.subtipo === "Célula");
  const cabecalho = municaoRevisada ? (p.subtipo === "Flecha" ? "municao" : "celula") : null;
  const possiveis = linhas.filter(l => (modulo ? "modulo_escalpo" : doc.content_type) === l.tipo &&
    (!cabecalho || l.cabecalho === cabecalho));
  const origem = p.fonte_notion as { paginaNotionId?: string; linhaBlocoId?: string } | undefined;
  const vinculadas = origem?.linhaBlocoId ? possiveis.filter(l =>
    l.pagina === origem.paginaNotionId && mesmaAncora(l.bloco, origem.linhaBlocoId)) : [];
  if (!vinculadas.length && homonimos) return;
  const candidatas = vinculadas.length ? vinculadas : possiveis.filter(l => normalizar(l.nome).replaceAll("-", " ") === rotuloEsperado);
  if (candidatas.length !== 1) return;
  const linha = candidatas[0];
  const nomeAtual = normalizar(linha.nome).replaceAll("-", " ");
  const renomeada = !!nomesComerciaisRevisados[doc.slug] || (vinculadas.length === 1 && nomeAtual !== rotuloEsperado);
  const label = raridades.get(normalizar(linha.raridade));
  const preco = /^(?:[Ⱥ₳]\s*)?(\d+(?:\.\d{3})*)(?:\s*[Ⱥ₳])?(?:\s+(por unidade|pelo conjunto|por região))?$/iu.exec(linha.preco);
  const porKit = doc.slug === "armas_rv_12_razorstar_shuriken" && /kit de 3/i.test(linha.campos.espacos);
  const porRegiao = doc.slug === "escalpos_armadura_reativa_subdermica_ars" && /por Região/i.test(linha.campos.resumo);
  const qualificador = preco?.[2] ?? (porKit ? "pelo conjunto" : porRegiao ? "por região" : "");
  if ((!modulo && !label) || (modulo && normalizar(linha.raridade) !== "modulo") || !preco ||
    normalizar(qualificador) !== normalizar(String(p.preco_qualificador ?? ""))) return;
  const valor = Number(preco[1].replaceAll(".", ""));
  if (!Number.isSafeInteger(valor)) return;
  const pagina = paginas.get(linha.pagina);
  const blocos = pagina ? [...blocosEmOrdem(pagina.blocos)] : [];
  const fichas = blocos.filter(b => !!b.editorial && nome(b).replaceAll("-", " ") === nomeAtual && filhosDoBloco(b).length);
  const ficha = fichas.length === 1 ? fichas[0] : undefined;
  const descricaoRevisada = ficha ? markdown(filhosDoBloco(ficha)) : linha.campos.resumo;
  const arco = linha.pagina === COMPENDIO_V15.capitulos[22] && p.categoria === "arma" && /^\d+ flechas?/.test(linha.campos.municao ?? "");
  const revisarFicha = renomeada || modulo || porKit || porRegiao || arco || doc.content_type === "companion_model";
  const stats = p.estatisticas && typeof p.estatisticas === "object" ? p.estatisticas : {};
  const dadosArco = arco && ficha ? dadosDoArco(linha, descricaoRevisada) : undefined;
  const dadosMaquina = doc.content_type === "companion_model" && ficha
    ? { ...Object.fromEntries(Object.entries(dadosDaMaquina(ficha, linha)).filter(([, valor]) => valor !== undefined)),
      catalogo_notion: "1.5" }
    : {};
  const pacote = /^\d+$/.test(linha.campos.quantidade ?? "") && cabecalho === "municao" ? linha.campos.quantidade + " flechas" : undefined;
  const cargas = /^\d+$/.test(linha.campos.cargas ?? "") && cabecalho === "celula" ? Number(linha.campos.cargas) : undefined;
  const armasCompativeis = cabecalho === "celula" ? linha.campos.compatibilidade?.split(/,|\s+e\s+/).map(normalizar).filter(Boolean) : undefined;
  const compatibilidade = armasCompativeis?.flatMap(rotulo => {
    const matches = vigentes.filter(v => v.content_type === "item" && v.payload.categoria === "arma" &&
      typeof v.payload.nome === "string" && normalizar(v.payload.nome) === rotulo);
    return matches.length === 1 ? [matches[0].slug] : [];
  });
  return { ...doc, payload: { ...p, ...dadosMaquina, nome: renomeada ? linha.nome : p.nome,
    disponivel_catalogo: true, preco: valor, preco_texto: [linha.preco, !preco[2] && qualificador].filter(Boolean).join(" "),
    ...(revisarFicha && descricaoRevisada ? { descricao_longa: descricaoRevisada, descricao_curta: linha.campos.resumo || descricaoRevisada.split("\n\n")[0] } : {}),
    ...(pacote || cargas !== undefined || dadosArco ? { estatisticas: { ...stats, espacos_texto: linha.campos.espacos, ...dadosArco,
      ...(pacote ? { kit: pacote } : {}),
      ...(cargas !== undefined ? { cargas_max: cargas } : {}),
      ...(compatibilidade ? { compatibilidade: { ...(stats as { compatibilidade?: object }).compatibilidade, itens: compatibilidade },
        compatibilidade_revisao_pendente: armasCompativeis!.length !== compatibilidade.length,
      } : {}),
    } } : {}),
    ...(label ? { raridade: normalizar(label).replaceAll(" ", "_"), raridade_label: label } : {}),
    fonte_notion: { paginaNotionId: linha.pagina, linhaBlocoId: linha.bloco } } };
}

function dadosDaMaquina(ficha: BlocoCompendio, linha: LinhaComercial) {
  const listas = filhosDoBloco(ficha).filter(b => b.tipo === "lista");
  const parametros = new Map(listas.flatMap(b => b.itens).flatMap(item => {
    const m = /^([^:]+):\s*(.+)$/u.exec(literal(item.texto));
    return m ? [[normalizar(m[1]), m[2]] as const] : [];
  }));
  const part = (rotulo: string) => parametros.get(rotulo);
  const natural = (s: string | undefined) => s && /^\d+$/.test(s) ? Number(s) : undefined;
  const acoes = listas.flatMap(b => b.itens.flatMap(item => {
    const rotulo = literal(item.texto);
    const m = /^(.+?) +(?:(\d+) PA|REAÇÃO)(?: *· *(1×\s*\/\s*rodada))?$/iu.exec(rotulo);
    const descricao = markdown(item.filhos);
    return m && descricao ? [{ nome: m[1], ...(m[2] ? { custoPA: Number(m[2]) } : {}),
      ...(m[3] ? { umaVezPorRodada: true } : {}), descricao }] : [];
  }));
  return {
    pa_maximo: natural(part("limite de pa")), pd_maximo: natural(part("pd")), mit: natural(part("mit")),
    alcance_controle: part("alcance de controle"), atributos_texto: part("atributos"), pericias_texto: part("pericias"),
    regioes_texto: part("regioes"), sistemas_texto: part("sistemas"), rotinas_texto: part("rotinas"),
    acoes: acoes.length ? acoes : undefined, espacos_texto: linha.campos.espacos,
  };
}

function dadosDoArco(linha: LinhaComercial, corpo: string | undefined) {
  const dano = /^(\d+d\d+) \+ Corpo perfurante$/i.exec(linha.campos.dano ?? "");
  const alcance = /^(\d+)\s*\/\s*(\d+)\s*m$/i.exec(linha.campos.alcance ?? "");
  if (!dano || !alcance) return;
  return { dado_dano: dano[1], soma_atributo: "corpo", tipo_dano: "fisico", subtipo_dano: "perfurante",
    alcance: { tipo: "distancia", eficaz_m: Number(alcance[1]), max_m: Number(alcance[2]), penalidade_alem_eficaz: -2 },
    inclui_na_compra: corpo?.match(/(\d+ flechas simples) inclusas?/i)?.[1] ?? null,
  };
}

function acoesDeInvestigacaoETrama(
  paginas: Map<string, CapituloCompendio>, vigentes: CatalogoVigente[], pendentes: string[],
): CatalogoVigente[] {
  const pronto: CatalogoVigente[] = [];
  for (const acao of catalogoAcoesPublicadas().acoes) {
    if (acao.cena === "combate") continue;
    const pagina = paginas.get(COMPENDIO_V15.capitulos[acao.cena === "trama" ? 19 : 17]);
    if (!pagina) continue;
    const id = "combat_action:" + acao.slug;
    const anterior = vigentes.find(d => d.id === id);
    // A fonte oficial continua dona de um registro com seu próprio executor.
    if (anterior && anterior.payload.apenas_painel !== true) continue;
    const origem = anterior?.payload.fonte_notion as { paginaNotionId?: string; blocoNotionId?: string } | undefined;
    const vinculado = origem?.blocoNotionId && origem.paginaNotionId === pagina.notionPageId
      ? localizarAncora(pagina.blocos, origem.blocoNotionId)?.bloco : undefined;
    const bloco = vinculado?.tipo === "verbete" ? vinculado : localizar([...blocosEmOrdem(pagina.blocos)], b =>
      b.tipo === "verbete" && nome(b) === normalizar(acao.nome) && filhosDoBloco(b).length > 0);
    if (!bloco?.origem || !filhosDoBloco(bloco).length) { pendentes.push(id); continue; }
    const custos = bloco.editorial?.custos.join(" ") ?? "";
    const pa = /(?:^|\s)(\d+) PA(?:\s|$)/i.exec(custos)?.[1];
    const ram = /(?:^|\s)(\d+) RAM(?:\s|$)/i.exec(custos)?.[1];
    const livre = /a[cç][aã]o livre/i.test(custos);
    const proprio = acao.custo.proprio && !custos;
    if ((!pa && !livre && !proprio) || (acao.cena === "trama" && ram === undefined)) {
      pendentes.push(id);
      continue;
    }
    const nomeAnterior = typeof anterior?.payload.nome === "string" ? anterior.payload.nome : acao.nome;
    const rotulo = vinculado && normalizar(nomeAnterior) !== nome(bloco) ? titulo(bloco) : nomeAnterior;
    pronto.push({ id, slug: acao.slug, status: "published", content_type: "combat_action",
      payload_hash: anterior?.payload_hash ?? "",
      payload: { id: acao.slug, slug: acao.slug, nome: rotulo, tipo: acao.tipo, categoria: acao.grupo,
        catalogo_notion: "1.5", apenas_painel: true, visibilidade: "sempre",
        descricao_longa: markdown(filhosDoBloco(bloco)),
        custo_painel: { ...(pa ? { pa: Number(pa) } : {}), ...(ram !== undefined ? { ram: Number(ram) } : {}),
          ...(livre ? { livre: true } : {}), ...(proprio ? { proprio: true } : {}) },
        fonte_notion: { paginaNotionId: pagina.notionPageId, blocoNotionId: bloco.origem },
      } });
  }
  return pronto;
}

function mecanicaCondicao(slug: string, payload: Record<string, unknown>, corpo: BlocoCompendio[], descricao: string) {
  const anterior = payload.payload_automacao as { efeitos?: Record<string, unknown>[] } | undefined;
  if (!Array.isArray(anterior?.efeitos)) return anterior;
  const texto = descricao.replace(/\*\*|`/g, "");
  const dados = (dano: string) => {
    const tabelas = [...blocosEmOrdem(corpo)].filter(b => b.tipo === "tabela" &&
      normalizar(literal(b.linhas[0]?.[1] ?? [])) === dano);
    const tabela = tabelas.length === 1 && tabelas[0].tipo === "tabela" ? tabelas[0].linhas : [];
    const linhas = tabela.slice(1).map(linha => linha.map(literal));
    if (linhas.length !== 3 || linhas.some(([nivel, formula], i) => nivel !== String(i + 1) || !/^\d+d\d+$/.test(formula))) {
      throw new Error("Tabela de dano da condição requer revisão: " + slug);
    }
    return Object.fromEntries(linhas);
  };
  const cdDe = (padrao: RegExp) => {
    const cd = padrao.exec(texto)?.[1];
    if (!cd) throw new Error("CD da condição requer revisão: " + slug);
    return Number(cd);
  };
  const efeitos = anterior.efeitos.flatMap(ef => {
    if (slug === "sangrando" && ef.tipo === "dano_fim_de_rodada") {
      return [{ ...ef, dano_por_nivel: dados("dano fisico") }];
    }
    // O resolvedor aplica dano direto e agrupa por slug. A resolução
    // periódica requer MIT regional ou identificação da origem do veneno.
    if (slug === "queimando" && ef.tipo === "dano_fim_de_rodada") return [];
    if (slug === "envenenado" && ef.tipo === "teste_fim_de_rodada") return [];
    if (slug === "insaturado" && ef.tipo === "teste_apos_exposicao") {
      return [{ ...ef, resistencia: { ...(ef.resistencia as object), cd: cdDe(/CD recomendada é (\d+)/i) } }];
    }
    if (slug === "sufocando" && ef.tipo === "teste_fim_de_rodada_progressivo") {
      return [{ ...ef, resistencia: { ...(ef.resistencia as object), cd_inicial: cdDe(/começando em CD (\d+)/i) } }];
    }
    if (slug === "saturado" && /intoxicação arcana/i.test(texto) && /não remove a intoxicação/i.test(texto)) {
      // O procedimento ambiental depende da intensidade, da proteção e
      // da origem. Não reutiliza o teste fixo nem remove Envenenado sozinho.
      return ef.tipo === "alterar_custo_mana" ? [ef] : [];
    }
    if (slug === "cego" && ef.tipo === "modificador" && /ofensivas e defensivas que dependam de visão/i.test(texto)) {
      return [{ ...ef, quando: "dependem_de_visao" }];
    }
    return [ef];
  });
  return { ...anterior, efeitos };
}

function tabelaDeProjetos(blocos: BlocoCompendio[]) {
  const tabela = localizar([...blocosEmOrdem(blocos)], b => b.tipo === "tabela" &&
    b.linhas[0]?.map(c => normalizar(literal(c))).join("/") === "raridade/cd/progresso necessario");
  if (!tabela || tabela.tipo !== "tabela") throw new Error("Tabela de Projetos do Artífice ausente.");
  const valores: Record<string, [number, number]> = {};
  for (const [rar, cd, progresso] of tabela.linhas.slice(1).map(linha => linha.map(literal))) {
    for (const categoria of rar.split("/")) {
      const chave = normalizar(categoria).replaceAll(" ", "_");
      if (!chave || valores[chave] || !/^\d+$/.test(cd) || !/^\d+$/.test(progresso)) {
        throw new Error("Linha inválida nos Projetos do Artífice: " + rar);
      }
      valores[chave] = [Number(cd), Number(progresso)];
    }
  }
  if (!Object.keys(valores).length) throw new Error("Projetos do Artífice sem raridade suportada.");
  return valores;
}

export function prepararCatalogosEditoriais(paginas: CapituloCompendio[], vigentes: CatalogoVigente[]) {
  const porPagina = new Map(paginas.map(p => [p.notionPageId, p]));
  const pendentes: string[] = [];
  const modulosComContratoLegado: string[] = [];
  const comerciais = inventarioComercial(paginas);
  const arsenal = porPagina.get(COMPENDIO_V15.capitulos[22]);
  const maquinas = porPagina.get(COMPENDIO_V15.capitulos[26]);
  const catalogosComModulos = [arsenal, maquinas].every(p => p && [...blocosEmOrdem(p.blocos)].some(b =>
    b.tipo === "tabela" && b.cabecalhoLinha && normalizar(literal(b.linhas[0]?.[0] ?? [])) === "modulo"));
  const tabelaArmasEnergia = comerciais.some(l => l.pagina === arsenal?.notionPageId && l.cabecalho === "arma" &&
    l.campos.cargas && normalizar(l.nome) === "pistola voltaica");
  const utilidades = porPagina.get(COMPENDIO_V15.capitulos[23]);
  const algemas = comerciais.filter(l => l.pagina === utilidades?.notionPageId && l.cabecalho === "equipamento" && normalizar(l.nome) === "algemas");
  const escalpos = porPagina.get(COMPENDIO_V15.capitulos[25]);
  const creditoRevisado = escalpos && [...blocosEmOrdem(escalpos.blocos)].some(b =>
    b.tipo === "paragrafo" && /^chips de credito permitem armazenar e transferir/.test(nome(b)));
  let algemaPublicavel: CatalogoVigente | undefined;
  if (algemas.length === 1 && utilidades) {
    const linha = algemas[0];
    const ficha = localizar([...blocosEmOrdem(utilidades.blocos)], b => b.tipo === "verbete" && nome(b) === "algemas");
    const desc = ficha && markdown(filhosDoBloco(ficha));
    const label = raridades.get(normalizar(linha.raridade));
    const preco = /^\d+$/.test(linha.preco) ? Number(linha.preco) : NaN;
    const id = "item:ferramentas_algemas";
    const reservado = vigentes.find(d => d.id === id);
    if (desc && label && Number.isSafeInteger(preco) && (!reservado || normalizar(String(reservado.payload.nome)) === "algemas")) {
      const slug = "ferramentas_algemas";
      algemaPublicavel = { id, slug, status: "published", content_type: "item", payload_hash: reservado?.payload_hash ?? "",
        payload: { id: slug, slug, nome: linha.nome, categoria: "ferramenta", preco,
          raridade: normalizar(label).replaceAll(" ", "_"), raridade_label: label, disponivel_catalogo: true,
          descricao_curta: linha.campos.efeito, descricao_longa: desc, uso_manual: true,
          estatisticas: { espacos_texto: linha.campos.espacos },
          fonte_notion: { paginaNotionId: linha.pagina, linhaBlocoId: linha.bloco },
        },
      };
    }
  }
  const documentos = vigentes.flatMap<CatalogoVigente>(doc => {
    if (doc.status !== "published" || doc.payload.apenas_painel === true) return [];
    if (tiposComerciais.has(doc.content_type)) {
      const atualizado = atualizarComercial(doc, comerciais, vigentes, porPagina);
      if (!atualizado && doc.content_type === "item" && (
        (doc.slug === "ferramentas_e_utilidades_kit_de_contencao" && algemaPublicavel) ||
        (doc.slug === "escalpos_cdi_craqueada" && creditoRevisado))) {
        return [{ ...doc, payload: { ...doc.payload, disponivel_catalogo: false } }];
      }
      if (!atualizado && doc.content_type === "item" && tabelaArmasEnergia && armasLegadasSemOferta.has(doc.slug) &&
          typeof doc.payload.nome === "string" && !comerciais.some(l => l.cabecalho === "arma" && normalizar(l.nome) === normalizar(String(doc.payload.nome)))) {
        return [{ ...doc, payload: { ...doc.payload, disponivel_catalogo: false } }];
      }
      if (!atualizado && doc.content_type === "rune" && catalogosComModulos &&
          !comerciais.some(l => l.tipo === "rune" && normalizar(l.nome) === normalizar(String(doc.payload.nome)))) {
        const origem = doc.payload.dados_notion as { pagina?: string } | undefined;
        if (["ARMAS", "ARMADURAS E ESCUDOS", "MÁQUINAS AUTÔNOMAS"].includes(origem?.pagina ?? "")) {
          return [{ ...doc, payload: { ...doc.payload, disponivel_catalogo: false } }];
        }
      }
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
        const revisada = atualizarClasse(atual, filhosDoBloco(sub), sub, pendentes);
        if (doc.slug === "artifice") revisada.projetos_notion = tabelaDeProjetos(filhosDoBloco(sub));
        if (doc.slug === "domador") {
          const fichasE = revisada.caracteristicas.E.find(f => f.slug === "companheiros_de_caca");
          const fichasC = revisada.caracteristicas.C.find(f => f.slug === "cacada_coordenada");
          if (!fichasE || !fichasC || [fichasE, fichasC].some(f => pendentes.includes("domador#" + f.slug))) {
            throw new Error("Fichas canônicas de Domador incompletas.");
          }
          revisada.companheiros_notion = { E: lerModelosCompanheiros(fichasE.descricao), C: lerModelosCompanheiros(fichasC.descricao) };
        }
        return [{ ...doc, payload: { ...revisada,
          fonte_notion: { paginaNotionId: id, blocoNotionId: sub.origem } } }];
      }
      if (normalizar(capitulo.titulo) !== normalizar(atual.nome)) throw new Error("Identidade de classe divergente: " + doc.id);
      const ramo = localizar(blocos, b => b.editorial?.nivel === 2 && nome(b) === "caracteristicas de classe");
      return [{ ...doc, payload: { ...atualizarClasse(atual, blocos, ramo, pendentes), fonte_notion: { paginaNotionId: id } } }];
    }
    const condicao = doc.content_type === "condition";
    const combate = porPagina.get(COMPENDIO_V15.capitulos[20]);
    const capitulo = condicao || doc.slug === "soltar_alvo" ? porPagina.get(COMPENDIO_V15.capitulos[14])
      : doc.slug === "acessar_trama" ? porPagina.get(COMPENDIO_V15.capitulos[19]) : combate;
    if (!capitulo || typeof doc.payload.nome !== "string") return [];
    const referencia = normalizar(doc.payload.nome);
    const ids = (capitulo.referencias ?? []).filter(r => r.categoria === (condicao ? "condicao" : "acao")
      && normalizar(r.nome) === referencia).map(r => r.ancora);
    const deslocadas: Record<string, string> = {
      sacar_rapido: "4330a136355281cd9516cf7bf7c1a466",
      sacar_dificil: "4330a13635528171a637ef2473beac7e",
      falar: "4330a136355281328f25f7358eb2cc99",
      gestos_rapidos: "4330a13635528116a0eae35838806a71",
      soltar_alvo: "4330a136355281adb4d3f1462ec37ab4",
      acessar_trama: "4310a136355281c5b552f49429a6fc08",
    };
    // Rótulos revisados fora do índice de verbetes, ou ações que passaram
    // a integrar outra regra. Os slugs históricos ficam endereçáveis.
    const origem = doc.payload.fonte_notion as { paginaNotionId?: string; blocoNotionId?: string } | undefined;
    const mesmaOrigem = doc.payload.catalogo_notion === "1.5" && origem?.blocoNotionId &&
      origem.paginaNotionId === capitulo.notionPageId && localizarAncora(capitulo.blocos, origem.blocoNotionId) ? origem.blocoNotionId : undefined;
    const ancora = mesmaOrigem ?? (ids.length === 1 ? ids[0] : !ids.length ? deslocadas[doc.slug] : undefined);
    const bloco = ancora ? localizarAncora(capitulo.blocos, ancora)?.bloco : undefined;
    const corpo = bloco ? filhosDoBloco(bloco) : [];
    const item = bloco?.tipo === "lista" && bloco.itens.find(it => mesmaAncora(it.origem, ancora));
    const descricao = item ? [trechoMarkdown(item.texto), markdown(item.filhos)].filter(Boolean).join("\n\n")
      : corpo.length ? markdown(corpo) : bloco?.tipo === "paragrafo" ? markdown([bloco]) : "";
    if (!ancora || !descricao) { pendentes.push(doc.id); return []; }
    const custo = !condicao && bloco ? (bloco.editorial?.custos.join(" ") || titulo(bloco)).match(/(?:^|\s)(\d+)\s+PA$/i)?.[1] : undefined;
    return [{ ...doc, payload: { ...doc.payload,
      ...(mesmaOrigem && bloco?.editorial?.nome && !deslocadas[doc.slug] &&
        normalizar(bloco.editorial.nome) !== referencia ? { nome: bloco.editorial.nome } : {}),
      descricao_longa: descricao, catalogo_notion: "1.5",
      ...(condicao ? { payload_automacao: mecanicaCondicao(doc.slug, doc.payload, corpo, descricao) } : {}),
      ...(custo && doc.payload.custo && typeof doc.payload.custo === "object" && "tipo" in doc.payload.custo &&
          doc.payload.custo.tipo === "pa" ? { custo: { ...doc.payload.custo, valor: Number(custo) } } : {}),
      ...(doc.slug === "acessar_trama" ? { disponivel_catalogo: false, payload_automacao: { efeitos: [] } } : {}),
      fonte_notion: { paginaNotionId: capitulo.notionPageId, blocoNotionId: ancora } } }];
  });

  if (algemaPublicavel && !documentos.some(d => d.content_type === "item" && normalizar(String(d.payload.nome)) === "algemas")) {
    documentos.push(algemaPublicavel);
  }
  documentos.push(...acoesDeInvestigacaoETrama(porPagina, vigentes, pendentes));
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
