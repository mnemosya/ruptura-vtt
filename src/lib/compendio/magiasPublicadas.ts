import { normalizarReferencia } from "./semantica";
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
  payload: DadosMagia;
};

const compararTexto = (texto: unknown) => typeof texto === "string" ? texto.normalize("NFC").trim().replace(/\r\n/g, "\n") : "";
const chave = (texto: string) => normalizarReferencia(texto).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

export function prepararMagiasPublicadas(magias: MagiaV15[], anteriores: MagiaPublicada[]) {
  const usadas = new Set<string>();
  const documentos = magias.map(magia => {
    const vertente = chave(magia.vertente);
    const slugProposto = vertente + "_" + chave(magia.nome);
    const campo = (rotulo: string) => magia.campos.find(c => c.rotulo === rotulo)?.valor;
    const origem = { paginaNotionId: magia.pagina, blocoNotionId: magia.original.id, tituloOriginal: magia.titulo };
    const coincidencias = anteriores.filter(a => a.slug === slugProposto ||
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
    if (anterior && !mesmaOrigem.length && !(descricaoIgual && tituloIgual && camposIguais)) {
      throw new Error("Equivalência com o slug publicado exige comprovação: " + anterior.slug);
    }
    const mana = magia.custosDeclarados.find(c => c.recurso === "Mana");
    const acao = magia.custosDeclarados.find(c => c.recurso !== "Mana");
    const custoSuportado = magia.custosDeclarados.length === 2 && mana?.tipo === "fixo"
      && acao?.tipo === "fixo" && acao.recurso === "PA";
    const automacao = anterior?.payload.payload_automacao;
    const narrativo = automacao == null || (typeof automacao === "object" && "efeitos" in automacao &&
      Object.keys(automacao).length === 1 && Array.isArray(automacao.efeitos) &&
      automacao.efeitos.every(e => e?.tipo === "narrativo"));
    const manualSemEscolhas = s?.resolucao === "manual" && narrativo
      && !s.escolha_mana && !s.escolha_tempo && !s.escolhas_conjuracao && s.conjuracao_manual !== true;
    const precisaRecalcular = !tituloIgual || !camposIguais;
    if (anterior && ((precisaRecalcular && !(custoSuportado && manualSemEscolhas)) ||
      (!descricaoIgual && !manualSemEscolhas))) {
      throw new Error("Contrato de magia alterado, requer revisão: " + anterior.slug);
    }
    if (!anterior && !custoSuportado) throw new Error("Magia nova com conjuração ainda sem equivalência técnica: " + magia.nome);
    const estatisticas = anterior && !precisaRecalcular ? s : {
      ...s,
      nivel: magia.nivel, tipo_magia: campo("Tipo"), alcance: { texto: campo("Alcance") },
      duracao: { texto: campo("Duração") }, pre_requisito: campo("Pré-requisito"),
      custo_mana: mana?.valor, custo_mana_regra: { tipo: "fixo", valor: mana?.valor, texto: String(mana?.valor) },
      custo_pa: acao?.valor, conjuracao: { tipo: "pa", pa: acao?.valor, texto: acao?.texto }, resolucao: "manual",
      usa_reacao: false,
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
      descricao_longa: magia.descricaoMarkdown,
      fonte_notion: origem,
      aquisicao: campo("Aquisição"),
      status: "published",
      estatisticas,
    };
    return { id, content_type: "spell", slug, nome: magia.nome, payload, esperado: anterior?.payload_hash ?? null };
  });
  return { documentos, ausentes: anteriores.filter(a => a.status === "published" && a.payload.fonte_notion && !usadas.has(a.id)).map(a => a.id) };
}
