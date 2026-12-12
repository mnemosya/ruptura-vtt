import type { EfeitoDeOpcao } from "../character/spells";
import type { MagiaV15 } from "./catalogos";

type Opcao = { id: string; nome: string; resumo?: string; efeitos?: EfeitoDeOpcao[] };
export type GrupoEscolhaRevisada = { id: string; opcoes: Opcao[] };
type TextoOpcao = { texto: string; efeitos?: EfeitoDeOpcao[] };

const textoSimples = (s: string) => s.replace(/\*\*|`/g, "").trim();

/**
 * Contratos cujas opções são descritas em prosa ou têm rolagens próprias.
 * O texto e as fórmulas vêm da ficha em cada rodada. Estrutura inesperada
 * deixa a opção sem correspondência e mantém a revisão anterior ativa.
 */
export function escolhasMagiasRevisadas(
  magia: MagiaV15, slug: string, grupos: GrupoEscolhaRevisada[],
  tabelas: () => string[][][],
): GrupoEscolhaRevisada[] | undefined {
  if (!Array.isArray(grupos) || !grupos.length) return;
  const linhas = magia.descricaoMarkdown.split("\n").map(linha => textoSimples(linha)).filter(Boolean);
  const achar = (padrao: RegExp) => {
    const achadas = linhas.filter(linha => padrao.test(linha));
    return achadas.length === 1 ? achadas[0].replace(/^- /, "") : undefined;
  };
  const porId: Record<string, TextoOpcao | undefined> = {};
  const escrever = (id: string, padrao: RegExp, rolagem?: { padrao: RegExp; rotulo: string }) => {
    const texto = achar(padrao);
    if (!texto) return;
    const dado = rolagem?.padrao.exec(texto)?.[1];
    if (rolagem && !dado) return;
    porId[id] = { texto, efeitos: dado && rolagem ? [{ tipo: "rolagem", dado, rotulo: rolagem.rotulo }] : [] };
  };

  switch (slug) {
    case "biotica_anamnese":
      escrever("efeito/remover_envenenado", /^- Remover a condição Envenenado\./iu);
      escrever("efeito/repetir_resistir", /^- Fazer o alvo repetir imediatamente um teste de Resistir\b/iu);
      break;
    case "biotica_biorreator":
      escrever("funcao/filtrar", /^- Filtrar:/iu);
      escrever("funcao/reciclar", /^- Reciclar:/iu, { padrao: /sustentar (\d+d\d+) pessoas por um dia/iu, rotulo: "pessoas alimentadas por um dia" });
      escrever("funcao/decompor", /^- Decompor:/iu, { padrao: /em (\d+d\d+) minutos/iu, rotulo: "minutos de processamento" });
      break;
    case "biotica_ninho": {
      const tamanho = achar(/^Escolha se os organismos serão Pequenos ou Médios\b/iu);
      if (tamanho) {
        porId["tamanho/pequenos"] = { texto: tamanho };
        porId["tamanho/medios"] = { texto: tamanho };
      }
      escrever("forma/cacadores", /^- Caçadores:/iu);
      escrever("forma/vigias", /^- Vigias:/iu);
      escrever("forma/carregadores", /^- Carregadores:/iu);
      break;
    }
    case "cognitiva_modular_emocao":
      escrever("intensidade/amplificar", /^- Uma emoção amplificada\b/iu);
      escrever("intensidade/reduzir", /^- Uma emoção reduzida\b/iu);
      break;
    case "cognitiva_manada":
      escrever("modo/medo", /^Medo\. /iu);
      escrever("modo/atracao", /^Atração\. /iu);
      break;
    case "energetica_campo_de_saturacao": {
      const base = achar(/^- Enquanto a magia durar, toda criatura na área .*Insaturado.*baixa saturação.*Saturado.*alta saturação/iu);
      if (base) {
        porId["saturacao/baixa"] = { texto: base };
        porId["saturacao/alta"] = { texto: base };
      }
      break;
    }
    case "energetica_rajada_elemental": {
      if (!achar(/Energética em vez de Corpo.*Esquivar ou Bloquear/iu)) return;
      for (const [id, nome, tipo] of [["ignea", "Ígnea", "ígneo"], ["gelida", "Gélida", "gélido"], ["eletrica", "Elétrica", "elétrico"]]) {
        const texto = achar(new RegExp("^- Rajada " + nome + ":", "iu"));
        const dado = texto?.match(new RegExp("o alvo sofre (\\d+d\\d+) \\+ Energética de dano " + tipo, "iu"))?.[1];
        if (texto && dado) porId["manifestacao/" + id] = { texto, efeitos: [
          { tipo: "dano", dado, tipo_dano: id === "gelida" ? "gelido" : id === "ignea" ? "igneo" : "eletrico", soma_vertente: true },
        ] };
      }
      break;
    }
    case "material_arsenal": {
      const [tabela, outra] = tabelas().filter(([cab]) => cab?.length === 6 && cab.every((c, i) =>
        textoSimples(c).toLowerCase() === ["forma", "matéria-prima", "dano", "propriedades", "pd", "mãos"][i]));
      if (!tabela || outra) return;
      const linhasPorNome = new Map(tabela.slice(1).map(row => [textoSimples(row[0]), row.slice(1).map(textoSimples)]));
      if (linhasPorNome.size !== tabela.length - 1 || linhasPorNome.size !== grupos[0].opcoes.length) return;
      for (const opcao of grupos[0].opcoes) {
        const celulas = linhasPorNome.get(opcao.nome);
        if (!celulas?.every(Boolean) || celulas.length !== 5) return;
        const [material, dano, propriedades, pd, maos] = celulas;
        const texto = opcao.id === "municao" ? achar(/^Ao escolher Munição, você fabrica \d+\b/iu)
          : `${dano} · ${propriedades} · ${pd} PD · Mãos ${maos}. Matéria-prima: ${material}.`;
        if (texto) porId["forma/" + opcao.id] = { texto };
      }
      break;
    }
    case "material_reconstruir":
      escrever("efeito/pd", /^- o alvo recupera até \d+ PD\./iu);
      escrever("efeito/mit", /^- uma armadura recupera até .*MIT, distribuídos/iu,
        { padrao: /até (\d+d\d+) MIT/iu, rotulo: "MIT disponível para distribuir" });
      escrever("efeito/reincorporar", /^- partes separadas .*são reincorporadas/iu);
      break;
    default:
      return;
  }

  const chaves = grupos.flatMap(grupo => grupo.opcoes.map(opcao => grupo.id + "/" + opcao.id));
  if (new Set(chaves).size !== chaves.length || chaves.length !== Object.keys(porId).length ||
      chaves.some(id => !porId[id])) return;
  return grupos.map(grupo => ({ ...grupo, opcoes: grupo.opcoes.map(opcao => {
    const atual = porId[grupo.id + "/" + opcao.id]!;
    return { ...opcao, resumo: atual.texto, efeitos: atual.efeitos ?? [] };
  }) }));
}
