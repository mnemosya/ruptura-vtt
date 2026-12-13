import { normalizarReferencia } from "./semantica";
import type { BlocoNotion } from "./converter";
import { escolhasMagiasRevisadas, type GrupoEscolhaRevisada } from "./escolhasMagiasRevisadas";
import type { MagiaV15 } from "./catalogos";

type DadosMagia = Record<string, unknown> & {
  nome?: string;
  vertente?: string;
  descricao_longa?: string;
  estatisticas?: Record<string, unknown>;
  fonte_notion?: { paginaNotionId?: string; blocoNotionId?: string; tituloOriginal?: string };
};

export type MagiaPublicada = {
  id: string;
  slug: string;
  payload_hash: string;
  status: string;
  source_pack_id?: string;
  payload: DadosMagia;
};

const compararTexto = (texto: unknown) => typeof texto === "string" ? texto.normalize("NFC").trim().replace(/\r\n/g, "\n") : "";
const abertura = (texto: unknown) => compararTexto(texto).split(/\n\s*\n/u)[0]
  .replace(/(?<!\\)[*`]/g, "").replace(/\s+/g, " ").trim();
const chave = (texto: string) => normalizarReferencia(texto).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// Correspondências conferidas no Novo Livro e na revisão anterior. O ID do
// bloco é usado apenas para a transição, com validação do slug, nome e Vertente.
const renomeadas: Readonly<Record<string, { anterior: string; atual: string }>> = {
  "3460a136-3552-823b-9998-81899e32e2a7": { anterior: "cognitiva_ponto_cego", atual: "cognitiva_omissao" },
};

const blocosCopiados: Readonly<Record<string, string>> = {
  "c050a136-3552-823f-b1fa-019a2d586018": "biotica_corpo_estranho",
  "f3f0a136-3552-8294-966b-81c4d1208204": "biotica_germinar",
  "9d30a136-3552-8287-8c1a-01b421224a73": "biotica_casulo",
  "82d0a136-3552-826d-ab4f-019b2e52943e": "biotica_simbionte",
  "23e0a136-3552-8313-b5b5-81d12aac1de1": "cinetica_esferas_de_impacto",
  "b100a136-3552-82d9-acbc-816566a55cc3": "cinetica_ricochete",
  "4340a136-3552-8162-8750-f5d5747fa899": "cinetica_redoma_inercial",
  "dbc0a136-3552-83be-9d5f-81f3a792a45d": "cognitiva_comando",
  "b5d0a136-3552-8245-a283-01e0b2d43b61": "energetica_modulacao",
  "4330a136-3552-8187-9ad2-c8ab0b68d9bf": "energetica_pulso_eletromagnetico",
  "5960a136-3552-83b6-8b1b-8197f9a533e4": "material_consertar",
  "bcc0a136-3552-83d8-8aea-01e7a0672f38": "material_lastro",
  "42d0a136-3552-8151-9016-d5b150c0f4d6": "material_escudo_instintivo",
  "4ae0a136-3552-82f4-99f0-0140ca23bb03": "material_estilhacar",
  "9840a136-3552-8277-9de6-81bfbbfcd94e": "material_linha_de_demolicao",
  "7e90a136-3552-8276-b7f6-0189503a683b": "material_geometria_soberana",
  "c130a136-3552-8277-aecf-81f952b487fb": "sinaptica_mergulho",
  "a250a136-3552-828f-89c6-01db4b5e08be": "sinaptica_indice",
  "0e10a136-3552-8311-a2f0-81634487bedf": "sinaptica_sonda",
  "76f0a136-3552-83d0-a720-01d1a2688d44": "sinaptica_ancora",
  "4340a136-3552-8180-be46-e0fafd1166a4": "sinaptica_assistente",
  "4340a136-3552-8145-853c-e177dd9c4b07": "sinaptica_compilacao",
  "4340a136-3552-8107-8985-eb776b4d84ca": "sinaptica_interceptar",
  "4340a136-3552-81b6-8146-ddde2f7a99a1": "sinaptica_blackout",
  "4340a136-3552-81be-935b-f2730f90219b": "sinaptica_exumar",
  "4340a136-3552-8118-9b67-f34f09517f1d": "sinaptica_redline",
  "4340a136-3552-8131-9bbd-c0f8b6d5f9ed": "sinaptica_usurpacao",
  "4340a136-3552-81a2-9dcd-cf1623d33b44": "sinaptica_pele_falsa",
  "4340a136-3552-81df-a47e-c1e8e6c2cb70": "sinaptica_entrelinhas",
  "4340a136-3552-81d7-8781-e238c04ec7d5": "sinaptica_agente",
  "4340a136-3552-810b-b938-fc88fa5efb56": "sinaptica_laplace",
  "4340a136-3552-8159-894f-dae00feb3654": "sinaptica_duplicata",
  "d0a0a136-3552-83a0-9e49-018c18e70984": "sinaptica_construto",
  "6260a136-3552-8348-8ad1-01193df1de80": "sinaptica_encarnacao",
  "d2a0a136-3552-83dd-8b4c-819afb225955": "sinaptica_onipresenca",
};

function tabelasDe(bloco: BlocoNotion): string[][][] {
  if (bloco.type === "table") {
    return [(bloco.filhos ?? []).map(l => {
      const { cells } = l.table_row as { cells: { plain_text: string }[][] };
      return cells.map(c => c.map(t => t.plain_text).join("").trim());
    })];
  }
  return (bloco.filhos ?? []).flatMap(tabelasDe);
}

type GrupoEscolha = { id: string; opcoes: { id: string; nome: string; resumo: string; efeitos: unknown[] }[] };

function escolhasNarrativas(magia: MagiaV15, stats: Record<string, unknown>): GrupoEscolha[] | undefined {
  const grupos = stats.escolhas_conjuracao as GrupoEscolha[] | undefined;
  if (!Array.isArray(grupos) || !grupos.length) return;
  // Somente listas rotuladas no corpo. Opções com efeitos estruturados
  // exigem cotejo mecânico e permanecem protegidas pela guarda de publicação.
  const itens = [...magia.descricaoMarkdown.matchAll(/^- \*\*([^*]+?)(?::\*\*|\*\*:) (.+(?:\n[ \t]{2,}[^\n]+)*)$/gmu)];
  const porNome = new Map<string, string[]>();
  for (const item of itens) {
    const rotulo = normalizarReferencia(item[1]);
    porNome.set(rotulo, [...(porNome.get(rotulo) ?? []), item[2]]);
  }
  const atualizados: GrupoEscolha[] = [];
  const usados = new Set<string>();
  for (const grupo of grupos) {
    const opcoes: GrupoEscolha["opcoes"] = [];
    for (const opcao of grupo.opcoes) {
      if ((opcao.efeitos !== undefined && (!Array.isArray(opcao.efeitos) || opcao.efeitos.length))) return;
      const nome = normalizarReferencia(opcao.nome);
      const rotulo = normalizarReferencia(grupo.id);
      const chaves = [nome, rotulo + " " + nome].filter(chave => porNome.has(chave));
      if (chaves.length !== 1 || usados.has(chaves[0])) return;
      const descricoes = porNome.get(chaves[0])!;
      if (descricoes.length !== 1) return;
      usados.add(chaves[0]);
      opcoes.push({ ...opcao, resumo: descricoes[0] });
    }
    atualizados.push({ ...grupo, opcoes });
  }
  return usados.size === itens.length ? atualizados : undefined;
}

function escolhaConfere(magia: MagiaV15, stats: Record<string, unknown>) {
  const mana = stats.escolha_mana as { tipo?: string; min?: number; max?: number; opcoes?: Record<string, unknown>[] } | null;
  const tempo = stats.escolha_tempo as { tipo?: string; opcoes?: Record<string, unknown>[] } | null;
  if (mana && tempo) return false;
  if (!mana && !tempo) return true;
  const custo = magia.custosDeclarados.find(c => c.recurso === "Mana");
  if (mana?.tipo === "valor_no_intervalo") {
    return custo?.tipo === "intervalo" && custo.minimo === mana.min && custo.maximo === mana.max;
  }
  if (mana?.tipo === "investimento_livre") {
    return custo?.tipo === "variável" && normalizarReferencia(magia.nome) === "mergulho"
      && magia.campos.some(c => c.rotulo === "Aquisição" && /autom[aá]tic/i.test(c.valor));
  }
  const esquema = mana?.tipo === "nivel_com_tabela" ? {
    cabecalho: ["nivel", "escala", "area afetada", "alcance", "mana"],
    chaves: ["nivel", "escala", "area", "alcance", "mana"],
    opcoes: mana.opcoes,
  } : tempo?.tipo === "escala_com_tabela" ? {
    cabecalho: ["escala", "exemplos", "tempo"],
    chaves: ["escala", "exemplos", "tempo"],
    opcoes: tempo.opcoes,
  } : null;
  if (!esquema?.opcoes?.length) return false;
  const tabelas = tabelasDe(magia.original).filter(([cab]) =>
    cab?.length === esquema.cabecalho.length && cab.every((c, i) => normalizarReferencia(c) === esquema.cabecalho[i]));
  if (tabelas.length !== 1) return false;
  const [, ...linhas] = tabelas[0];
  const opcoes = esquema.opcoes;
  const formato = (v: unknown) => normalizarReferencia(String(v));
  return linhas.length === opcoes.length && linhas.every((l, i) => l.length === esquema.chaves.length &&
    l.every((c, j) => formato(c) === formato(opcoes[i][esquema.chaves[j]])));
}

export function prepararMagiasPublicadas(magias: MagiaV15[], anteriores: MagiaPublicada[]) {
  const usadas = new Set<string>();
  const documentos = magias.map(magia => {
    const vertente = chave(magia.vertente);
    const slugProposto = vertente + "_" + chave(magia.nome);
    const campo = (rotulo: string) => magia.campos.find(c => c.rotulo === rotulo)?.valor;
    const origem = { paginaNotionId: magia.pagina, blocoNotionId: magia.original.id, tituloOriginal: magia.titulo };
    const renomeada = renomeadas[magia.original.id];
    const revisada = renomeada?.atual === slugProposto ? renomeada.anterior : undefined;
    const coincidencias = anteriores.filter(a => a.slug === slugProposto || a.slug === revisada ||
      (a.payload.vertente === vertente && chave(a.payload.nome ?? "") === chave(magia.nome)));
    const mesmaOrigem = anteriores.filter(a => {
      const fonte = a.payload.fonte_notion;
      return fonte?.paginaNotionId?.replaceAll("-", "") === origem.paginaNotionId.replaceAll("-", "")
        && fonte.blocoNotionId?.replaceAll("-", "") === origem.blocoNotionId.replaceAll("-", "");
    });
    if (mesmaOrigem.length > 1 || (!mesmaOrigem.length && coincidencias.length > 1)) {
      throw new Error("Identidade de magia ambígua: " + magia.nome);
    }
    const anterior = mesmaOrigem[0] ?? coincidencias[0];
    const s = anterior?.payload.estatisticas;
    const descricaoIgual = compararTexto(anterior?.payload.descricao_longa) === compararTexto(magia.descricaoMarkdown);
    const literal = (texto: unknown) => normalizarReferencia(compararTexto(texto)).replace(/[–—]/g, "-").replace(/\s+/g, "");
    const tituloIgual = literal(anterior?.payload.fonte_notion?.tituloOriginal) === literal(magia.titulo);
    const texto = (x: unknown): unknown => typeof x === "object" && x !== null && "texto" in x ? x.texto : undefined;
    const camposIguais = s?.nivel === magia.nivel && literal(s.tipo_magia) === literal(campo("Tipo"))
      && literal(texto(s.alcance)) === literal(campo("Alcance"))
      && literal(texto(s.duracao)) === literal(campo("Duração"))
      && literal(s.pre_requisito) === literal(campo("Pré-requisito"));
    const aberturaAnterior = abertura(anterior?.payload.descricao_longa);
    const aberturaIgual = aberturaAnterior.length >= 60 && aberturaAnterior === abertura(magia.descricaoMarkdown);
    const mesmaVertenteENome = anterior?.payload.vertente === vertente && chave(anterior?.payload.nome ?? "") === chave(magia.nome);
    // Páginas copiadas pelo Notion recebem IDs novos. Uma identidade é reaproveitada
    // na biblioteca quando coincidirem escola/nome e texto com dados estruturados.
    const confirmadaNaRevisao = anterior && blocosCopiados[magia.original.id] === anterior.slug;
    const equivalencia = mesmaVertenteENome && (confirmadaNaRevisao || (camposIguais && tituloIgual && (descricaoIgual || aberturaIgual)));
    const renomeacaoComprovada = !!anterior && anterior.slug === revisada && anterior.payload.vertente === vertente &&
      descricaoIgual && camposIguais && literal(anterior.payload.fonte_notion?.tituloOriginal).endsWith(literal(magia.custos.join(" ")));
    if (anterior && !mesmaOrigem.length && !equivalencia && !renomeacaoComprovada) {
      throw new Error("Equivalência com o slug publicado exige comprovação: " + anterior.slug);
    }
    const mana = magia.custosDeclarados.find(c => c.recurso === "Mana");
    const acao = magia.custosDeclarados.find(c => c.recurso !== "Mana");
    const reacao = acao?.recurso === "Reações" && /^rea[cç][aã]o$/iu.test(acao.texto);
    const pa = acao?.recurso === "PA" && acao.tipo === "fixo";
    const custoSuportado = magia.custosDeclarados.length === 2 && mana?.tipo === "fixo" && (pa || reacao);
    const automacao = anterior?.payload.payload_automacao;
    const narrativo = automacao == null || (typeof automacao === "object" && "efeitos" in automacao &&
      Object.keys(automacao).length === 1 && Array.isArray(automacao.efeitos) &&
      automacao.efeitos.every(e => e?.tipo === "narrativo"));
    const manual = s?.resolucao === "manual" && narrativo;
    const grupos = s?.escolhas_conjuracao as GrupoEscolhaRevisada[] | undefined;
    const escolhas = grupos && anterior && s ? escolhasMagiasRevisadas(magia, anterior.slug, grupos, () => tabelasDe(magia.original))
      ?? escolhasNarrativas(magia, s) : undefined;
    const semEscolhasDeCusto = !s?.escolha_mana && !s?.escolha_tempo && (!s?.escolhas_conjuracao || !!escolhas);
    const escolhaValidada = !!s && escolhaConfere(magia, s) && (!s.escolhas_conjuracao || !!escolhas);
    if (anterior && ((!tituloIgual && !(custoSuportado && manual && semEscolhasDeCusto)) ||
      ((!camposIguais || !descricaoIgual) && !(manual && escolhaValidada)))) {
      throw new Error("Contrato de magia alterado, requer revisão: " + anterior.slug);
    }
    if (!anterior && !custoSuportado) throw new Error("Magia nova com conjuração ainda sem equivalência técnica: " + magia.nome);
    const estatisticas = {
      ...s,
      nivel: magia.nivel, tipo_magia: campo("Tipo"), alcance: { ...(s?.alcance as object), texto: campo("Alcance") },
      duracao: { ...(s?.duracao as object), texto: campo("Duração") }, pre_requisito: campo("Pré-requisito"),
      ...(escolhas ? { escolhas_conjuracao: escolhas } : {}),
      ...(anterior && tituloIgual ? {} : {
        custo_mana: mana?.valor, custo_mana_regra: { tipo: "fixo", valor: mana?.valor, texto: String(mana?.valor) },
        custo_pa: reacao ? 0 : acao?.valor,
        conjuracao: reacao ? { tipo: "reacao", texto: acao?.texto } : { tipo: "pa", pa: acao?.valor, texto: acao?.texto },
        resolucao: "manual", usa_reacao: reacao, conjuracao_manual: reacao,
      }),
    };
    const slug = anterior?.slug ?? slugProposto;
    const id = anterior?.id ?? "spell:" + slug;
    if (usadas.has(id)) throw new Error("Identidade de magia repetida: " + id);
    usadas.add(id);
    const payload = {
      ...anterior?.payload,
      id: anterior?.payload.id ?? slug,
      slug,
      nome: magia.nome,
      vertente,
      vertente_label: magia.vertente,
      descricao_curta: magia.descricaoMarkdown.split(/\n\n/)[0],
      descricao_longa: [campo("Aquisição") && "**Aquisição:** " + campo("Aquisição"), magia.descricaoMarkdown].filter(Boolean).join("\n\n"),
      fonte_notion: origem,
      aquisicao: campo("Aquisição"),
      status: "published",
      disponivel_catalogo: true,
      estatisticas,
    };
    return { id, content_type: "spell", slug, nome: magia.nome, payload, esperado: anterior?.payload_hash ?? null };
  });
  return { documentos, ausentes: anteriores.filter(a => a.status === "published" && a.payload.fonte_notion && !usadas.has(a.id)).map(a => a.id) };
}
