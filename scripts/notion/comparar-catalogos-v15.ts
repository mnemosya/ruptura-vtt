import { hashCanonico, jsonCanonico } from "../../src/lib/contentSchema/canonicalHash";
import { normalizarReferencia } from "../../src/lib/compendio/semantica";
import type { MagiaV15, extrairCatalogos } from "./catalogos-v15";

export interface MagiaAnterior {
  id: string; slug: string; nome: string; vertente: string; descricao_longa: string;
  fonte_notion: { paginaNotionId: string; blocoNotionId: string; tituloOriginal: string };
  estatisticas: { nivel: number; tipo_magia: string; alcance: { texto: string }; duracao: { texto: string }; pre_requisito: string;
    conjuracao: { texto: string }; custo_mana_regra: { tipo: string; valor?: number; min?: number; max?: number; texto: string };
    [campo: string]: unknown };
  payload_automacao: unknown;
}
export interface Parecer {
  idAnterior: string; idAtual: string; hashAnterior: string; hashFicha: string; evidencia: string;
  contratoConferido?: boolean;
}
const canon = (t: string) => t.normalize("NFC").trim().replace(/\s+/gu, " ");
function origem(m: MagiaAnterior) {
  return [m.fonte_notion.paginaNotionId, m.fonte_notion.blocoNotionId].map(id => id.replaceAll("-", "").toLowerCase()).join("#");
}
function valores(m: MagiaV15) {
  const campo = (k: string) => m.campos.find(c => c.rotulo === k)?.valor;
  const mana = m.custosDeclarados.find(c => c.recurso === "Mana");
  const pa = m.custosDeclarados.find(c => c.recurso === "PA");
  return { vertente: normalizarReferencia(m.vertente), nivel: m.nivel, tipo: campo("Tipo"), alcance: campo("Alcance"),
    manaFixa: mana?.tipo === "fixo" ? mana.valor : null, pa: pa?.valor ?? 0,
    reacao: m.custosDeclarados.some(c => c.recurso === "Reações"), duracao: campo("Duração"), requisito: campo("Pré-requisito"), custos: m.custos.map(normalizarReferencia), aquisicao: campo("Aquisição") };
}

export function compararCatalogos(candidato: ReturnType<typeof extrairCatalogos>, anteriores: MagiaAnterior[], pareceres: Parecer[] = []) {
  const mapa = new Map<string, Parecer>();
  const revisados = new Set<string>();
  const novos = candidato.magias;
  if (new Set(anteriores.map(a => a.id)).size !== anteriores.length || new Set(anteriores.map(a => a.slug)).size !== anteriores.length) throw new Error("Identidade legada repetida");
  for (const p of pareceres) {
    const a = anteriores.find(a => a.id === p.idAnterior);
    const n = novos.find(n => n.id === p.idAtual);
    if (!a || !n || mapa.has(n.id) || revisados.has(a.id) || !p.evidencia.trim()
      || hashCanonico(a) !== p.hashAnterior || hashCanonico(n) !== p.hashFicha) throw new Error("Parecer conflitante ou desatualizado");
    if (anteriores.some(outro => outro.id !== a.id && origem(outro) === n.id)
      || novos.some(outro => outro.id !== n.id && outro.id === origem(a))) throw new Error("Parecer conflita com identidade de origem");
    mapa.set(n.id, p);
    revisados.add(a.id);
  }
  const confirmados = new Set<string>();
  const sugeridos = new Set<string>();
  const linhas = novos.map(n => {
    const parecer = mapa.get(n.id);
    const exatos = anteriores.filter(a => origem(a) === n.id);
    const porNome = anteriores.filter(a => normalizarReferencia(a.nome) === normalizarReferencia(n.nome));
    const a = parecer ? anteriores.find(a => a.id === parecer.idAnterior) : exatos.length === 1 ? exatos[0] : undefined;
    if (!a) {
      const candidatos = [...new Set([...exatos, ...porNome])];
      const opcoes = candidatos.map(o => o.id);
      opcoes.forEach(id => sugeridos.add(id));
      return { atual: n.id, nome: n.nome, identidade: opcoes.length > 1 ? "ambígua" : "não resolvida", opcoes,
        sugestoes: candidatos.map(o => ({ anterior: o.id, slug: o.slug, origem: origem(o), descricao: o.descricao_longa,
          estatisticas: o.estatisticas, payload_automacao: o.payload_automacao })),
        valoresAtuais: valores(n), descricaoAtual: n.descricaoMarkdown,
        diferencas: opcoes.length ? [opcoes.length > 1 ? "correspondência ambígua" : "divergência de identidade ou proveniência", "automação exige revisão"] : ["adicionado sem correspondência comprovada"] };
    }
    if (confirmados.has(a.id)) throw new Error("Identidade antiga atribuída a duas fichas");
    confirmados.add(a.id);
    const s = a.estatisticas;
    const mana = s.custo_mana_regra;
    const manaTexto = mana.tipo === "variavel" ? "Mana variável" : mana.tipo === "intervalo" ? mana.texto + " Mana" : mana.valor + " Mana";
    const antes = { vertente: a.vertente, nivel: s.nivel, tipo: s.tipo_magia, alcance: s.alcance.texto, duracao: s.duracao.texto,
      manaFixa: s.custo_mana, pa: s.custo_pa, reacao: s.usa_reacao, requisito: s.pre_requisito, custos: [manaTexto, s.conjuracao.texto].map(normalizarReferencia), aquisicao: undefined };
    const depois = valores(n);
    const alteracoes = (Object.keys(depois) as (keyof typeof depois)[]).filter(k => jsonCanonico(antes[k]) !== jsonCanonico(depois[k]))
      .map(campo => ({ campo, antes: antes[campo] ?? null, depois: depois[campo] ?? null }));
    const diferencas: string[] = [];
    if (alteracoes.length) diferencas.push("valores ou contrato mecânico");
    if (a.descricao_longa !== n.descricaoMarkdown) {
      // Espaços dentro de Markdown podem mudar listas, linhas e tabelas. Só NFC e CRLF são editoriais.
      const linhas = (t: string) => t.normalize("NFC").replaceAll("\r\n", "\n");
      diferencas.push(linhas(a.descricao_longa) === linhas(n.descricaoMarkdown) ? "editorial" : "descrição");
    }
    if (canon(a.nome) !== canon(n.nome) || a.fonte_notion.tituloOriginal !== n.titulo) diferencas.push("editorial");
    const verificado = parecer?.contratoConferido === true && !candidato.problemas.length && !alteracoes.length && !diferencas.includes("descrição");
    if (!verificado) diferencas.push("automação exige revisão");
    if (!diferencas.length) diferencas.push("equivalente");
    return { atual: n.id, nome: n.nome, anterior: a.id, slugAnterior: a.slug, identidade: "confirmada", evidencia: parecer?.evidencia ?? "Mesmo ID de página e bloco",
      diferencas: [...new Set(diferencas)], alteracoes, descricaoAnterior: a.descricao_longa, descricaoAtual: n.descricaoMarkdown,
      contratoAnterior: { estatisticas: s, payload_automacao: a.payload_automacao }, contratoConferido: verificado };
  });
  const ausentes = anteriores.filter(a => !confirmados.has(a.id)).map(a => ({ anterior: a.id, slug: a.slug,
    identidade: "não resolvida", situacao: sugeridos.has(a.id) ? "candidato por identidade não comprovada"
      : candidato.problemas.length ? "ausência inconclusiva em captura parcial" : "removido do inventário por ID de origem; possível renomeação pendente" }));
  return { hashCatalogoAnterior: hashCanonico(anteriores), linhas, ausentes };
}
