import assert from "node:assert/strict";
import { test } from "node:test";
import type { MagiaV15 } from "../../src/lib/compendio/catalogos";
import { escolhasMagiasRevisadas, type GrupoEscolhaRevisada } from "../../src/lib/compendio/escolhasMagiasRevisadas";
import { aplicarEscolhasDeConjuracao, normalizeSpellContent } from "../../src/lib/character/spells";
import { catalogoAcoesPublicadas } from "../../src/lib/character/abaAcoes";
import { normalizeCombatActionContent } from "../../src/lib/character/actionConsole";

function grupo(id: string, ids: string[], nomes = ids): GrupoEscolhaRevisada {
  return { id, opcoes: ids.map((chave, i) => ({ id: chave, nome: nomes[i], resumo: "Texto histórico", efeitos: [] })) };
}

function adaptar(slug: string, texto: string, grupos: GrupoEscolhaRevisada[], tabela: string[][] = []) {
  return escolhasMagiasRevisadas({ descricaoMarkdown: texto } as MagiaV15, slug, grupos, () => [tabela]);
}

test("seleções manuais mantêm identidade e acompanham a prosa revisada", () => {
  const casos = [
    { slug: "biotica_anamnese", grupos: [grupo("efeito", ["remover_envenenado", "repetir_resistir"])],
      regras: "- Remover a condição Envenenado.\n  - Fazer o alvo repetir imediatamente um teste de Resistir com +1 de vantagem.", prova: "+1 de vantagem" },
    { slug: "biotica_ninho", grupos: [grupo("tamanho", ["pequenos", "medios"]), grupo("forma", ["cacadores", "vigias", "carregadores"])],
      regras: "Escolha se os organismos serão Pequenos ou Médios.\n- **Caçadores:** 1d10 + 5.\n- **Vigias:** 15 metros.\n- **Carregadores:** uma criatura de tamanho humano.", prova: "1d10 + 5" },
    { slug: "cognitiva_modular_emocao", grupos: [grupo("intensidade", ["amplificar", "reduzir"])],
      regras: "- Uma emoção amplificada se torna dominante.\n- Uma emoção reduzida permanece reconhecível.", prova: "dominante" },
    { slug: "cognitiva_manada", grupos: [grupo("modo", ["medo", "atracao"])],
      regras: "**Medo.** Aproximar-se custa +1 PA.\n**Atração. **Afastar-se custa +1 PA.", prova: "+1 PA" },
    { slug: "energetica_campo_de_saturacao", grupos: [grupo("saturacao", ["baixa", "alta"])],
      regras: "- Enquanto a magia durar, toda criatura na área fica sob Insaturado, em caso de baixa saturação, ou Saturado, em caso de alta saturação.", prova: "Insaturado" },
  ];
  for (const c of casos) {
    const resultado = adaptar(c.slug, c.regras, c.grupos)!;
    assert.deepEqual(resultado.map(g => g.opcoes.map(o => o.id)), c.grupos.map(g => g.opcoes.map(o => o.id)));
    assert.ok(resultado.flatMap(g => g.opcoes).some(o => o.resumo?.includes(c.prova)));
    assert.ok(resultado.flatMap(g => g.opcoes).every(o => !o.efeitos?.length));
    assert.equal(adaptar(c.slug, "", c.grupos), undefined);
  }
});

test("Biorreator, Rajada e Reconstruir convertem somente rolagens representáveis", () => {
  const biorreator = adaptar("biotica_biorreator",
    "- Filtrar: processa água ou ar.\n- Reciclar: alimento para sustentar 1d6 pessoas por um dia.\n- Decompor: em 1d6 minutos.",
    [grupo("funcao", ["filtrar", "reciclar", "decompor"])])!;
  assert.equal(biorreator[0].opcoes[1].efeitos?.[0].dado, "1d6");
  assert.equal(biorreator[0].opcoes[2].efeitos?.[0].dado, "1d6");

  const rajada = adaptar("energetica_rajada_elemental", [
    "Use Energética em vez de Corpo. O alvo pode Esquivar ou Bloquear.",
    "- Rajada Ígnea: o alvo sofre 2d8 + Energética de dano ígneo. Crítico aplica Queimando 1.",
    "- Rajada Gélida: o alvo sofre 1d10 + Energética de dano gélido.",
    "- Rajada Elétrica: o alvo sofre 1d10 + Energética de dano elétrico. A condução causa 1d6 adicional.",
  ].join("\n"), [grupo("manifestacao", ["ignea", "gelida", "eletrica"])])!;
  const spell = normalizeSpellContent({ estatisticas: { escolhas_conjuracao: rajada } });
  const ignea = aplicarEscolhasDeConjuracao(spell, { manifestacao: "ignea" }, 3);
  assert.deepEqual(ignea.spell.payload_automacao, { efeitos: [{ tipo: "dano", dado: "2d8+3", tipo_dano: "igneo" }] });
  assert.equal(rajada[0].opcoes[2].efeitos?.length, 1);
  assert.match(rajada[0].opcoes[0].resumo!, /Queimando 1/);

  const reconstruir = adaptar("material_reconstruir",
    "- o alvo recupera até 30 PD.\n- uma armadura recupera até 3d6 MIT, distribuídos entre Regiões.\n- partes separadas são reincorporadas.",
    [grupo("efeito", ["pd", "mit", "reincorporar"])])!;
  assert.deepEqual(reconstruir[0].opcoes[1].efeitos, [{ tipo: "rolagem", dado: "3d6", rotulo: "MIT disponível para distribuir" }]);
});

test("Arsenal coteja cada opção com sua própria linha de matéria-prima", () => {
  const grupos = [grupo("forma", ["lamina", "municao"], ["Lâmina", "Munição"])];
  const tabela = [["Forma", "Matéria-prima", "Dano", "Propriedades", "PD", "Mãos"],
    ["Lâmina", "Metal", "1d8", "Aparar", "6", "1"], ["Munição", "Componentes", "—", "—", "—", "—"]];
  const texto = "Ao escolher Munição, você fabrica 6 flechas.";
  const arsenal = adaptar("material_arsenal", texto, grupos, tabela)!;
  assert.match(arsenal[0].opcoes[0].resumo!, /1d8 · Aparar · 6 PD/);
  assert.match(arsenal[0].opcoes[1].resumo!, /6 flechas/);
  assert.equal(adaptar("material_arsenal", texto, grupos, tabela.slice(0, 2)), undefined);
});

test("Aba Ações e chat preservam a identidade da ação ao atualizar a oferta e o custo", () => {
  const acao = (slug: string, valor: number, disponivel = true) => normalizeCombatActionContent({
    slug, nome: slug, custo: { tipo: "pa", valor }, descricao_longa: "Descrição publicada " + valor,
    catalogo_notion: "1.5", fonte_notion: { blocoNotionId: "fonte" }, disponivel_catalogo: disponivel,
  });
  const catalogo = catalogoAcoesPublicadas([acao("sacar_rapido", 1), acao("sacar_dificil", 2),
    acao("acessar_trama", 1, false), acao("mirar", 2)]);
  assert.equal(catalogo.acoes.find(a => a.slug === "mirar")?.custo.pa, 2);
  assert.ok(!catalogo.acoes.some(a => a.slug === "acessar_trama"));
  const sacar = catalogo.acoes.find(a => a.slug === "sacar_guardar_trocar")!;
  assert.equal(sacar.descricao, "Descrição publicada 1\n\nDescrição publicada 2");
  assert.deepEqual(sacar.opcoes?.map(o => [o.slug, o.custo.pa]), [["acesso_rapido", 1], ["mochila", 2]]);
  assert.ok(catalogoAcoesPublicadas().acoes.some(a => a.slug === "acessar_trama"));
});
