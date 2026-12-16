import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
import vanguarda from "../../content/v12/db_classe_vanguarda_v1_2.json";
import { prepararCatalogosEditoriais, PAGINAS_CLASSES, type CatalogoVigente } from "../../src/lib/compendio/catalogosEditoriais";
import { converterBlocos, type BlocoNotion } from "../../src/lib/compendio/converter";
import type { CapituloCompendio } from "../../src/lib/compendio/tipos";

test("a atualização editorial mantém classe, subclasse, rank e efeitos estruturados", () => {
  const raw = vanguarda.classes[0];
  const mk = (type: string, texto: string, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: (++ordem).toString(16).padStart(32, "0"), type, filhos,
    [type]: { rich_text: [{ plain_text: texto }], is_toggleable: ["heading_2", "heading_3"].includes(type) },
  });
  let ordem = 0;
  const novaDescricao = "Descrição revisada no Novo Livro.";
  const blobs = [
    mk("paragraph", novaDescricao),
    mk("heading_2", "CARACTERÍSTICAS DE CLASSE", [
      mk("heading_3", "RANK F", [
        mk("heading_4", raw.caracteristicas.F[0].nome),
        mk("paragraph", "Texto da característica revisado."),
      ]),
    ]),
    mk("heading_2", "SUBCLASSES DE VANGUARDA", [
      mk("heading_3", vanguarda.subclasses[0].nome, [mk("paragraph", "Dossiê da subclasse revisado.")]),
    ]),
  ];
  const pagina = { titulo: raw.nome, notionPageId: PAGINAS_CLASSES.get("vanguarda")!, blocos: converterBlocos(blobs, "classe").blocos } as CapituloCompendio;
  const vigentes: CatalogoVigente[] = [raw, ...vanguarda.subclasses].map((p, i) => ({
    content_type: i ? "subclass" : "class", id: (i ? "subclass:" : "class:") + p.slug,
    slug: p.slug, payload: p, status: "published", payload_hash: "antes",
  }));
  const res = prepararCatalogosEditoriais([pagina], vigentes);
  assert.equal(res.documentos.length, 2);
  const primeiro = res.documentos[0];
  assert.equal(primeiro.id, vigentes[0].id);
  assert.equal(primeiro.payload.descricao, novaDescricao);
  assert.deepEqual(primeiro.payload.criacao, raw.criacao);
  assert.deepEqual(primeiro.payload.progressao, raw.progressao);
  const features = primeiro.payload.caracteristicas as typeof raw.caracteristicas;
  assert.equal(features.F[0].slug, raw.caracteristicas.F[0].slug);
  assert.equal(features.F[0].descricao, "Texto da característica revisado.");
  assert.equal(res.documentos[1].payload.descricao, "Dossiê da subclasse revisado.");
  assert.ok(res.pendentes.includes("subclass:" + vanguarda.subclasses[1].slug));
});

test("a linha do Arsenal atualiza preço e raridade sem mudar atributos do item", () => {
  const p = { nome: "Exemplo", preco: 100, raridade: "comum", estatisticas: { alcance: 12, espacos: 1 } };
  const doc: CatalogoVigente = { id: "item:exemplo", slug: "exemplo", payload: p, content_type: "item", status: "published", payload_hash: "antes" };
  const celula = (texto: string) => [{ texto }];
  const pagina = {
    notionPageId: COMPENDIO_V15.capitulos[22],
    blocos: [{
      tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: false,
      linhas: [["Arma", "Raridade", "Preço"], ["Exemplo", "Raro", "Ⱥ 1.200"]].map(l => l.map(celula)),
      origensLinhas: ["cab", "linha"],
    }],
  } as CapituloCompendio;
  const { documentos } = prepararCatalogosEditoriais([pagina], [doc]);
  assert.equal(documentos[0].payload.preco, 1200);
  assert.equal(documentos[0].payload.raridade, "raro");
  assert.deepEqual(documentos[0].payload.estatisticas, p.estatisticas);
  assert.equal(documentos[0].id, doc.id);
  const tabela = pagina.blocos[0];
  assert.equal(tabela.tipo, "tabela");
  const revisada = { ...pagina, blocos: [{ ...tabela, linhas: [tabela.linhas[0],
    [celula("Nome revisado"), celula("Raro"), celula("Ⱥ 1.250")]] }] };
  const resultadoRenomeacao = prepararCatalogosEditoriais([revisada], documentos).documentos[0];
  assert.equal(resultadoRenomeacao.slug, doc.slug);
  assert.equal(resultadoRenomeacao.payload.nome, "Nome revisado");
  assert.equal(resultadoRenomeacao.payload.preco, 1250);
  const ambiguidade = prepararCatalogosEditoriais([pagina], [doc, { ...doc, slug: "outro", id: "item:outro" }]);
  assert.equal(ambiguidade.documentos.length, 0);
  assert.equal(ambiguidade.pendentes.length, 2);
});

test("linha de módulo de escalpo associa a origem e sinaliza contrato legado", () => {
  const payload = { nome: "Módulo Exemplo", preco: 100, raridade: null, categoria: "modulo_escalpo",
    descricao_longa: "+2 em um teste", estatisticas: { modificador: 2 } };
  const doc: CatalogoVigente = { id: "item:modulo_exemplo", slug: "modulo_exemplo", payload,
    content_type: "item", status: "published", payload_hash: "antes" };
  const pagina = {
    notionPageId: COMPENDIO_V15.capitulos[25],
    blocos: [{
      tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: false,
      linhas: [["Nome", "Resumo", "Raridade", "Integridade", "Preço"], ["↳ Módulo Exemplo", "Facilita o teste", "Módulo", "—", "Ⱥ 200"]]
        .map(linha => linha.map(texto => [{ texto }])),
      origensLinhas: ["cab", "linha"],
    }],
  } as CapituloCompendio;
  const { documentos, pendentes, modulosComContratoLegado } = prepararCatalogosEditoriais([pagina], [doc]);
  assert.deepEqual(pendentes, []);
  assert.deepEqual(modulosComContratoLegado, [doc.id]);
  assert.equal(documentos[0].id, doc.id);
  assert.equal(documentos[0].payload.preco, 200);
  assert.equal(documentos[0].payload.descricao_longa, "Facilita o teste");
  assert.deepEqual(documentos[0].payload.estatisticas, payload.estatisticas);
});

test("característica de Terapeuta muda de Rank sem trocar slug ou apagar efeitos", () => {
  let contador = 0;
  const mk = (type: string, titulo: string, filhos?: BlocoNotion[]): BlocoNotion => ({
    id: (++contador).toString(16).padStart(32, "0"), type, filhos,
    [type]: { rich_text: [{ plain_text: titulo }], is_toggleable: type.startsWith("heading_") },
  });
  const rankE = mk("heading_4", "RANK E", [mk("paragraph", "Aquisição de outras características.")]);
  const rankC = mk("heading_4", "RANK C", [
    mk("heading_4", "EXPERTISE COGNITIVA", [mk("paragraph", "O texto do Rank C.")]),
  ]);
  const subclasse = mk("heading_3", "TERAPEUTA", [rankE, rankC]);
  const blocos = [mk("heading_2", "SUBCLASSES DE ÂNCORA", [subclasse])];
  const pagina = { notionPageId: PAGINAS_CLASSES.get("ancora")!, blocos: converterBlocos(blocos, "classe").blocos } as CapituloCompendio;
  const feature = { slug: "expertise_cognitiva", nome: "Expertise Cognitiva", descricao: "Anterior",
    efeitos: [{ tipo: "narrativo" }] };
  const sub: CatalogoVigente = { id: "subclass:terapeuta", slug: "terapeuta", status: "published",
    content_type: "subclass", payload_hash: "antes", payload: {
      nome: "Terapeuta", slug: "terapeuta", classe_slug: "ancora", caracteristicas: { E: [feature], C: [], A: [] },
    } };
  const { documentos, pendentes } = prepararCatalogosEditoriais([pagina], [sub]);
  assert.deepEqual(pendentes, []);
  assert.deepEqual(documentos[0].payload.caracteristicas, {
    E: [], C: [{ ...feature, descricao: "O texto do Rank C." }], A: [],
  });
});

test("Condições preservam efeitos suportados e deixam dano regional e intoxicação por origem para resolução manual", () => {
  const celula = (texto: string) => [{ texto }];
  const rolavel = (rotulo: string, dados: string[]) => ({
    tipo: "tabela" as const, cabecalhoLinha: true, cabecalhoColuna: false,
    linhas: [["Nível", rotulo], ...dados.map((dado, i) => [String(i + 1), dado])].map(l => l.map(celula)),
  });
  const descricao = (texto: string) => ({ tipo: "paragrafo" as const, texto: celula(texto) });
  const origemSangrando = "a".repeat(32), origemEnvenenado = "b".repeat(32), origemQueimando = "c".repeat(32);
  const pagina = { notionPageId: COMPENDIO_V15.capitulos[14],
    referencias: [{ categoria: "condicao", nome: "Sangrando", ancora: origemSangrando },
      { categoria: "condicao", nome: "Envenenado", ancora: origemEnvenenado },
      { categoria: "condicao", nome: "Queimando", ancora: origemQueimando }],
    blocos: [{ tipo: "paragrafo", origem: origemSangrando, texto: celula("Sangrando"),
      corpo: [rolavel("Dano físico", ["1d6", "1d8", "1d10"])] },
    { tipo: "paragrafo", origem: origemEnvenenado, texto: celula("Envenenado"),
      corpo: [descricao("Teste de Corpo + Vigor contra CD 9. Intoxicação arcana tem procedimento próprio."),
        rolavel("Dano tóxico", ["1d4", "1d6", "1d8"])] },
    { tipo: "paragrafo", origem: origemQueimando, texto: celula("Queimando"),
      corpo: [descricao("Aplique a MIT da Região do corpo atingida."), rolavel("Dano ígneo", ["1d4", "1d6", "1d8"])] }],
  } as CapituloCompendio;
  const sangrando = { tipo: "dano_fim_de_rodada", ignora_mit: true, dano_por_nivel: { 1: "1d6", 2: "1d8", 3: "1d12" } };
  const envenenado = { tipo: "teste_fim_de_rodada", resistencia: { cd: 7, pericia: "vigor" },
    falha: { tipo_dano: "toxico", ignora_mit: true, dano_por_nivel: { 1: "1d4", 2: "1d6", 3: "1d8" } },
  };
  const reduzirPa = { tipo: "reduzir_pa", valor: 1 };
  const apagarFogo = { tipo: "habilitar_acao", acao: "interagir", opcao: "apagar_fogo", custo_pa: 1 };
  const queimando = { tipo: "dano_fim_de_rodada", aplica_mit: true, regiao_fallback: "tronco" };
  const condicoes = {
    Sangrando: [sangrando],
    Envenenado: [reduzirPa, envenenado],
    Queimando: [queimando, apagarFogo],
  };
  const vigentes: CatalogoVigente[] = Object.entries(condicoes).map(([nome, efeitos]) => ({
    id: "condition:" + nome.toLowerCase(), slug: nome.toLowerCase(), status: "published", payload_hash: "antes",
    content_type: "condition", payload: { nome, payload_automacao: { efeitos } },
  }));
  const { documentos } = prepararCatalogosEditoriais([pagina], vigentes);
  const efeitos = (slug: string) => documentos.find(doc => doc.slug === slug)?.payload.payload_automacao;
  assert.deepEqual(efeitos("sangrando"), { efeitos: [{ ...sangrando, dano_por_nivel: { 1: "1d6", 2: "1d8", 3: "1d10" } }] });
  assert.deepEqual(efeitos("envenenado"), { efeitos: [reduzirPa] });
  assert.deepEqual(efeitos("queimando"), { efeitos: [apagarFogo] });
  assert.match(String(documentos.find(doc => doc.slug === "envenenado")?.payload.descricao_longa), /Vigor contra CD 9/);
  assert.match(String(documentos.find(doc => doc.slug === "queimando")?.payload.descricao_longa), /MIT da Região/);
});

test("modelos de Máquinas Autônomas importam atributos e custos lidos na ficha", () => {
  const celula = (texto: string) => [{ texto }];
  const pagina = {
    notionPageId: COMPENDIO_V15.capitulos[26],
    blocos: [
      { tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: false, origensLinhas: ["tabela", "linha"],
        linhas: [["Máquina", "Raridade", "Espaços", "Preço"], ["Vigia", "Raro", "2", "Ⱥ 500"]].map(l => l.map(celula)) },
      { tipo: "verbete", ancora: "modelo", titulo: celula("Vigia"),
        editorial: { nome: "Vigia", papel: "grupo", custos: [], recolhivel: true }, filhos: [
        { tipo: "lista", ordenada: false, itens: [
          { texto: celula("Limite de PA: 2"), filhos: [] },
          { texto: celula("PD: 12"), filhos: [] },
          { texto: celula("Sistemas: câmera"), filhos: [] },
          { texto: celula("Observar 1 PA · 1×/rodada"), filhos: [{ tipo: "paragrafo", texto: celula("Examina um alvo.") }] },
          { texto: celula("Aparar Reação"), filhos: [{ tipo: "paragrafo", texto: celula("Reage ao ataque.") }] },
        ] },
      ] },
    ],
  } as CapituloCompendio;
  const vigente: CatalogoVigente = { id: "companion_model:vigia", slug: "vigia", status: "published",
    content_type: "companion_model", payload_hash: "antes", payload: { nome: "Vigia", preco: 400, raridade: "raro", pd_maximo: 10 } };
  const [doc] = prepararCatalogosEditoriais([pagina], [vigente]).documentos;
  assert.equal(doc.id, vigente.id);
  assert.equal(doc.payload.pd_maximo, 12);
  assert.equal(doc.payload.pa_maximo, 2);
  assert.equal(doc.payload.espacos_texto, "2");
  assert.deepEqual(doc.payload.acoes, [
    { nome: "Observar", custoPA: 1, umaVezPorRodada: true, descricao: "Examina um alvo." },
    { nome: "Aparar", descricao: "Reage ao ataque." },
  ]);
});
