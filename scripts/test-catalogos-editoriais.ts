import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPENDIO_V15 } from "../src/lib/compendio/configuracao";
import vanguarda from "../content/v12/db_classe_vanguarda_v1_2.json";
import { prepararCatalogosEditoriais, PAGINAS_CLASSES, type CatalogoVigente } from "../src/lib/compendio/catalogosEditoriais";
import { converterBlocos, type BlocoNotion } from "../src/lib/compendio/converter";
import type { CapituloCompendio } from "../src/lib/compendio/tipos";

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
  assert.equal(documentos[0].payload.descricao_longa, payload.descricao_longa);
  assert.deepEqual(documentos[0].payload.estatisticas, payload.estatisticas);
});
