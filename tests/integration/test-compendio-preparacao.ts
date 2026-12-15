import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPENDIO_V12, COMPENDIO_V15, VERSAO_CONVERSOR, sincronizacaoCompendioPermitida, versaoProcessamento } from "../../src/lib/compendio/configuracao";
import { blocosEmOrdem, type BlocoNotion } from "../../src/lib/compendio/converter";
import { criarClienteNotion, type ClienteNotion } from "../../src/lib/compendio/notion";
import { criarTransporteNotion } from "../../src/lib/compendio/notionTransport";
import { coletarCompendioV15, prepararCompendioV15 } from "../../src/lib/compendio/preparar";
import { sincronizarCompendio, tirarImagem } from "../../src/lib/compendio/sincronizar";
import { talvezSincronizar, sincronizarAgora } from "../../src/lib/compendio/sincronizacaoAutomatica";
import { podeSincronizarAction, sincronizarAgoraAction } from "../../src/app/mesas/[campaignId]/vtt/_compendio/acoes";
import { criarCacheBlocos } from "../../scripts/notion/cacheBlocos";
import { DATA_FIXTURE, NETA_FIXTURE, SUBPAGINA_FIXTURE, fixtureCompendioV15 } from "../fixtures/compendio-v15";

const commit = "1".repeat(40);
const [classes, vertentes] = COMPENDIO_V15.galerias;

function blocosListaDaGaleria(captura = fixtureCompendioV15()) {
  return captura.paginas[classes.capitulo].blocos[1].filhos![0].filhos![0].filhos!;
}

function leitorFixture(captura = fixtureCompendioV15()): ClienteNotion {
  return {
    configuracao: COMPENDIO_V15,
    async pagina(id) {
      const { blocos: _blocos, ...pagina } = captura.paginas[id];
      return pagina;
    },
    async blocos(id) {
      return id === captura.raiz ? captura.indice : captura.paginas[id].blocos;
    },
    requisicoes: () => 0,
  };
}

let chamadasIndevidas = 0;
globalThis.fetch = async () => {
  chamadasIndevidas++;
  throw new Error("Rede bloqueada no teste offline.");
};

test("coleta e prepara 42 capítulos, 7 Classes, 6 Vertentes e subpáginas na ordem descoberta", async () => {
  const leitor = leitorFixture();
  const visitas: string[] = [];
  const captura = await coletarCompendioV15({
    ...leitor,
    pagina(id) {
      visitas.push(id);
      return leitor.pagina(id);
    },
  });
  const candidato = prepararCompendioV15(captura, commit);
  const { documentos, manifesto } = candidato;
  assert.equal(visitas.length, 57);
  assert.equal(new Set(visitas).size, 57);
  assert.deepEqual(documentos.filter((d) => d.numero !== null).map((d) => d.notionPageId), COMPENDIO_V15.capitulos);
  assert.equal(new Set(documentos.filter((d) => d.numero !== null).map((d) => d.secao)).size, 7);
  assert.deepEqual(documentos.filter((d) => d.paiPageId === classes.capitulo).map((d) => d.notionPageId), [...classes.paginas].reverse().map(String).concat(SUBPAGINA_FIXTURE));
  assert.deepEqual(documentos.filter((d) => d.paiPageId === vertentes.capitulo).map((d) => d.notionPageId), [...vertentes.paginas].reverse());
  assert.equal(documentos.find((d) => d.notionPageId === NETA_FIXTURE)?.paiPageId, SUBPAGINA_FIXTURE);
  const galeria = [...blocosEmOrdem(documentos.find((d) => d.notionPageId === classes.capitulo)!.blocos)].find((b) => b.tipo === "galeria");
  assert.deepEqual(galeria?.itens.map((c) => c.pageId), [...classes.paginas].reverse());
  assert.equal(manifesto.complementares.length, 2);
  assert.deepEqual(prepararCompendioV15(captura, commit), candidato);
  assert.deepEqual(prepararCompendioV15(captura, commit, manifesto.paginas).manifesto.diff, { novos: [], alterados: [], ausentes: [] });
  captura.paginas[NETA_FIXTURE].editadoEm = "2026-12-12T00:01:00Z";
  assert.deepEqual(prepararCompendioV15(captura, commit, manifesto.paginas).manifesto.diff.alterados, [NETA_FIXTURE]);
  assert.equal(chamadasIndevidas, 0);
});

test("deduplica o mesmo registro no mesmo pai sem usar título, rejeita pais incompatíveis", () => {
  const captura = fixtureCompendioV15();
  const id = classes.paginas[0];
  const repetida = { id, type: "child_page", child_page: { title: "Mesmo registro, outro rótulo" } };
  blocosListaDaGaleria(captura).push(repetida);
  const candidato = prepararCompendioV15(captura, commit);
  assert.deepEqual(candidato.manifesto.duplicatas, [{ pai: classes.capitulo, pagina: id }]);
  assert.equal(candidato.documentos.filter((d) => d.notionPageId === id).length, 1);
  captura.paginas[vertentes.capitulo].blocos.push(repetida);
  assert.throws(() => prepararCompendioV15(captura, commit), /pais conflitantes/);
});

test("rejeita capítulo ausente, ordem incorreta, registro repetido, fonte errada e conversão incompleta", () => {
  const incompleta = fixtureCompendioV15();
  incompleta.indice.pop();
  assert.throws(() => prepararCompendioV15(incompleta, commit), /42 capítulos/);

  const invertida = fixtureCompendioV15();
  [invertida.indice[1], invertida.indice[2]] = [invertida.indice[2], invertida.indice[1]];
  assert.throws(() => prepararCompendioV15(invertida, commit), /ordem canônica/);

  const repetida = fixtureCompendioV15();
  const galeria = blocosListaDaGaleria(repetida)[0];
  galeria.linhas![1] = galeria.linhas![0];
  assert.throws(() => prepararCompendioV15(repetida, commit), /Inventário divergente/);
  galeria.linhas!.pop();
  assert.throws(() => prepararCompendioV15(repetida, commit), /Inventário divergente/);

  const errada = fixtureCompendioV15();
  blocosListaDaGaleria(errada)[0].fonteLinhas = "fonte-historica";
  assert.throws(() => prepararCompendioV15(errada, commit), /fonte revisada/);

  const invalida = fixtureCompendioV15();
  invalida.paginas[NETA_FIXTURE].blocos[0].type = "tipo_inexistente";
  assert.throws(() => prepararCompendioV15(invalida, commit), /Conversão incompleta/);

  const imagemSemUrl = fixtureCompendioV15();
  imagemSemUrl.paginas[NETA_FIXTURE].blocos[0].type = "image";
  assert.throws(() => prepararCompendioV15(imagemSemUrl, commit), /Imagem sem referência/);
});

test("captura falha por subpágina ausente, ciclo, árvore truncada, fonte ou conversor desatualizado", async () => {
  const ausente = fixtureCompendioV15();
  delete ausente.paginas[NETA_FIXTURE];
  assert.throws(() => prepararCompendioV15(ausente, commit), /captura incompleta/);
  await assert.rejects(coletarCompendioV15(leitorFixture(ausente)), new RegExp(NETA_FIXTURE));
  assert.equal((await coletarCompendioV15(leitorFixture())).paginas[NETA_FIXTURE].id, NETA_FIXTURE);

  const ciclo = fixtureCompendioV15();
  ciclo.paginas[NETA_FIXTURE].blocos.push({ id: SUBPAGINA_FIXTURE, type: "child_page", child_page: { title: "Ciclo" } });
  assert.throws(() => prepararCompendioV15(ciclo, commit), /Ciclo de páginas/);

  const truncada = fixtureCompendioV15();
  delete truncada.paginas[classes.capitulo].blocos[1].filhos;
  assert.throws(() => prepararCompendioV15(truncada, commit), /Captura de filhos incompleta/);

  const desatualizada = fixtureCompendioV15();
  desatualizada.processamento = versaoProcessamento(COMPENDIO_V15, VERSAO_CONVERSOR - 1);
  assert.throws(() => prepararCompendioV15(desatualizada, commit), /coleta integral/);
  desatualizada.processamento = versaoProcessamento(COMPENDIO_V12);
  assert.throws(() => prepararCompendioV15(desatualizada, commit), /coleta integral/);
});

test("consulta somente o data source permitido e recusa galeria desconhecida antes da consulta", async (t) => {
  const chamadas: string[] = [];
  const fetchAnterior = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchAnterior; });
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    chamadas.push(url.pathname);
    assert.equal(url.hostname, "api.notion.com");
    assert.equal(new Headers(init?.headers).get("Notion-Version"), "2025-09-03");
    const pagina = COMPENDIO_V15.galerias.find((g) => url.pathname === `/v1/blocks/${g.capitulo}/children`);
    const bloco = (id: string) => ({ id, type: "child_database", child_database: { data_source_url: "collection://fonte-antiga" } });
    if (pagina) return Response.json({ results: [bloco(pagina.bloco)], has_more: false });
    if (url.pathname === "/v1/blocks/pagina-imprevista/children") return Response.json({ results: [bloco(classes.bloco)], has_more: false });
    const galeria = COMPENDIO_V15.galerias.find((g) => url.pathname === `/v1/data_sources/${g.fonte}/query`);
    assert.ok(galeria, url.pathname);
    assert.equal(init?.method, "POST");
    const rows = [...galeria.paginas].reverse().map((id, i) => ({
      id, last_edited_time: DATA_FIXTURE, properties: { Nome: { type: "title", title: [{ plain_text: `Título ${i}` }] } },
    }));
    return Response.json({ results: rows, has_more: false });
  };
  const cliente = criarClienteNotion("fixture", { configuracao: COMPENDIO_V15 });
  for (const esperada of COMPENDIO_V15.galerias) {
    const [galeria] = await cliente.blocos(esperada.capitulo);
    assert.equal(galeria.fonteLinhas, esperada.fonte);
    assert.deepEqual(galeria.linhas?.map((l) => l.id), [...esperada.paginas].reverse());
  }
  await assert.rejects(cliente.blocos("pagina-imprevista"), /sem fonte revisada autorizada/);
  assert.equal(chamadas.length, 5);
});

test("transporte pagina sequência completa, tenta de novo em 429 e rejeita cursor repetido e 403", async (t) => {
  const fetchAnterior = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchAnterior; });
  let etapa = 0;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get("page_size"), "100");
    etapa++;
    if (etapa === 1) return new Response(null, { status: 429, headers: { "retry-after": "0.001" } });
    if (etapa === 2) return Response.json({ results: Array.from({ length: 100 }, (_, i) => i), has_more: true, next_cursor: "segunda" });
    if (etapa === 5) return new Response(null, { status: 403 });
    if (etapa === 3) {
      assert.equal(url.searchParams.get("start_cursor"), "segunda");
      return Response.json({ results: [100], has_more: false, next_cursor: null });
    }
    return Response.json({ results: [1], has_more: true, next_cursor: etapa === 6 || etapa === 7 ? "ciclo" : null });
  };
  const transporte = criarTransporteNotion("fixture", "2025-09-03");
  const resultados = await transporte.listar<number>("/blocks/fixture/children");
  assert.deepEqual(resultados, Array.from({ length: 101 }, (_, i) => i));
  await assert.rejects(transporte.listar("/blocks/fixture/children"), /sem next_cursor/);
  await assert.rejects(transporte.listar("/blocks/fixture/children"), /Notion 403/);
  await assert.rejects(transporte.listar("/blocks/fixture/children"), /cursor repetido/);
});

test("transporte tenta novamente após timeout de rede", async (t) => {
  const fetchAnterior = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchAnterior; });
  let tentativas = 0;
  globalThis.fetch = async (_input, init) => {
    assert.ok(init?.signal);
    if (++tentativas === 1) throw new DOMException("Timeout de fixture", "TimeoutError");
    return Response.json({ results: [], has_more: false });
  };
  const transporte = criarTransporteNotion("fixture", "2025-09-03");
  assert.deepEqual(await transporte.listar("/blocks/fixture/children"), []);
  assert.equal(tentativas, 2);
});

test("prévia bloqueia ação manual, automático e acesso ao destino de gravação", async (t) => {
  const antes = process.env.COMPENDIO_AMBIENTE;
  t.after(() => {
    if (antes === undefined) delete process.env.COMPENDIO_AMBIENTE;
    else process.env.COMPENDIO_AMBIENTE = antes;
  });
  const proibido = new Proxy({}, { get() { assert.fail("Destino de escrita acessado"); } }) as SupabaseClient;
  const clienteV12 = { ...leitorFixture(), configuracao: COMPENDIO_V12 };
  assert.equal(sincronizacaoCompendioPermitida({}), true);
  assert.equal(sincronizacaoCompendioPermitida({ VERCEL_ENV: "preview", COMPENDIO_AMBIENTE: "normal" }), false);
  assert.equal(sincronizacaoCompendioPermitida({ VERCEL_TARGET_ENV: "staging" }), false);

  process.env.COMPENDIO_AMBIENTE = "previa";
  assert.equal(await podeSincronizarAction(), false);
  assert.equal((await sincronizarAgoraAction()).ok, false);
  assert.equal(await sincronizarAgora(), null);
  await talvezSincronizar();
  await assert.rejects(sincronizarCompendio({ notion: clienteV12, supabase: proibido }), /indisponível/);
  delete process.env.COMPENDIO_AMBIENTE;
  await assert.rejects(sincronizarCompendio({ notion: leitorFixture(), supabase: proibido }), /exige a configuração v1.2/);
  assert.equal(chamadasIndevidas, 0);
});

test("cache legado ignora namespace antigo, data alterada e rodada interrompida", async (t) => {
  const pasta = mkdtempSync(join(tmpdir(), "compendio-cache-"));
  t.after(() => rmSync(pasta, { force: true, recursive: true }));
  const id = COMPENDIO_V12.raiz;
  const bloco: BlocoNotion = { id, type: "toggle", toggle: {}, filhos: [], last_edited_time: DATA_FIXTURE };
  const leitor = { ...leitorFixture(), configuracao: COMPENDIO_V12, blocos: async () => [bloco] };
  const antigo = join(pasta, `${versaoProcessamento(COMPENDIO_V12, VERSAO_CONVERSOR - 1)}.json`);
  writeFileSync(antigo, JSON.stringify({ [id]: [bloco] }));
  const cache = criarCacheBlocos([], pasta);
  assert.equal(cache.vazio, true);
  await cache.guardar(leitor).blocos(id);
  assert.equal(criarCacheBlocos([], pasta).vazio, true);
  cache.confirmar();
  const atual = criarCacheBlocos([], pasta);
  assert.deepEqual(atual.opcoes.reaproveitar?.(bloco), []);
  assert.equal(atual.opcoes.reaproveitar?.({ ...bloco, last_edited_time: "2026-12-13T00:00:00Z" }), undefined);
  atual.invalidar();
  await assert.rejects(atual.guardar({ ...leitor, blocos: async () => { throw new Error("falha de filho"); } }).blocos(id), /falha de filho/);
  assert.equal(criarCacheBlocos([], pasta).vazio, true);
  assert.equal(existsSync(antigo), true);
});

test("CLI offline gera um único artefato atômico e conserva o anterior quando a captura falha", (t) => {
  const pasta = mkdtempSync(join(tmpdir(), "compendio-candidato-"));
  t.after(() => rmSync(pasta, { force: true, recursive: true }));
  const captura = fixtureCompendioV15();
  const entrada = join(pasta, "captura.json");
  const destino = join(pasta, ".cache", "compendio-v15");
  const rodar = () => {
    writeFileSync(entrada, JSON.stringify(captura));
    return spawnSync(process.execPath, ["--import", resolve("node_modules/tsx/dist/loader.mjs"), resolve("scripts/notion/preparar-v15.ts"), `--captura=${entrada}`], {
      cwd: pasta,
      env: { PATH: process.env.PATH, NODE_ENV: "test" },
      encoding: "utf8",
    });
  };
  captura.indice.pop();
  const incompleto = rodar();
  assert.equal(incompleto.status, 1, incompleto.stderr);
  assert.equal(existsSync(destino), false);
  captura.indice = fixtureCompendioV15().indice;
  const valido = rodar();
  assert.equal(valido.status, 0, valido.stderr);
  const arquivos = readdirSync(destino);
  assert.equal(arquivos.length, 1);
  const arquivo = join(destino, arquivos[0]);
  const conteudo = readFileSync(arquivo, "utf8");
  assert.equal(statSync(arquivo).mode & 0o777, 0o600);
  assert.equal(rodar().status, 0);
  captura.processamento = "desatualizada";
  assert.equal(rodar().status, 1);
  assert.deepEqual(readdirSync(destino), arquivos);
  assert.equal(readFileSync(arquivo, "utf8"), conteudo);
});

test("rejeita profundidade entre páginas sem truncar grupos editoriais", async () => {
  const captura = fixtureCompendioV15();
  let grupo: BlocoNotion = captura.paginas[NETA_FIXTURE].blocos[0];
  for (let i = 1; i <= 5; i++) {
    grupo = {
      id: "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeee" + i,
      type: "toggle",
      has_children: true,
      toggle: { rich_text: [{ plain_text: `Grupo ${i}` }] },
      filhos: [grupo],
    };
  }
  captura.paginas[NETA_FIXTURE].blocos = [grupo];
  const neta = prepararCompendioV15(captura, commit).documentos.find((d) => d.notionPageId === NETA_FIXTURE)!;
  assert.equal([...blocosEmOrdem(neta.blocos)].filter((b) => b.tipo === "verbete").length, 5);

  const terceira = "ffffffffffffffffffffffffffff0003";
  const quarta = "ffffffffffffffffffffffffffff0004";
  const nova = (id: string) => ({ ...structuredClone(captura.paginas[NETA_FIXTURE]), id });
  const link = (id: string): BlocoNotion => ({ id, type: "child_page", child_page: { title: "Página de teste" } });
  captura.paginas[terceira] = nova(terceira);
  captura.paginas[quarta] = nova(quarta);
  captura.paginas[NETA_FIXTURE].blocos.push(link(terceira));
  captura.paginas[terceira].blocos.push(link(quarta));
  assert.throws(() => prepararCompendioV15(captura, commit), /Limite entre páginas excedido/);
  await assert.rejects(coletarCompendioV15(leitorFixture(captura)), (erro: Error) => {
    assert.match(String(erro.cause), /Limite entre páginas excedido/);
    return true;
  });
});

test("CLI legada recusa prévia e opções que poderiam executar o fluxo errado", () => {
  const cli = resolve("scripts/notion/sincronizar.ts");
  const rodar = (args: string[], modo: string) => spawnSync(process.execPath, ["--import", "tsx", cli, ...args], {
    env: { PATH: process.env.PATH, NODE_ENV: "test", COMPENDIO_AMBIENTE: modo },
    encoding: "utf8",
  });
  assert.match(rodar([], "previa").stderr, /indisponível neste ambiente/);
  assert.match(rodar(["--versao=1.5"], "normal").stderr, /Argumento inválido/);
  assert.match(rodar(["--somente=abc"], "normal").stderr, /Argumento inválido/);
});

test("v1.2 usa consulta legada e ordena a galeria como antes", async (t) => {
  const fetchAnterior = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchAnterior; });
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(new Headers(init?.headers).get("Notion-Version"), "2022-06-28");
    if (url.pathname === "/v1/blocks/fixture/children") {
      return Response.json({ results: [{ id: "galeria-fixture", type: "child_database", child_database: {} }], has_more: false });
    }
    assert.equal(url.pathname, "/v1/databases/galeria-fixture/query");
    const rows = ["Zeta", "Alfa"].map((plain_text) => ({
      id: plain_text, last_edited_time: DATA_FIXTURE, properties: { Nome: { type: "title", title: [{ plain_text }] } },
    }));
    return Response.json({ results: rows, has_more: false });
  };
  const [galeria] = await criarClienteNotion("fixture").blocos("fixture");
  assert.deepEqual(galeria.linhas?.map((l) => l.titulo), ["Alfa", "Zeta"]);
});

test("falha de filha na v1.2 marca rodada incompleta sem gravar o pai, arquivar ou usar storage", async () => {
  const operacoes: string[] = [];
  const documentos = [{ id: "capitulo:anterior", slug: "anterior", status: "published", payload: { titulo: "Anterior" } }];
  const supabase = {
    from(tabela: string) {
      const consulta = {
        select: () => consulta,
        eq: () => consulta,
        maybeSingle: async () => ({ data: { manifest: {} }, error: null }),
        upsert: () => { operacoes.push(`${tabela}:upsert`); return consulta; },
        update: (valor: { manifest: { sincronizacaoIncompleta: boolean } }) => {
          operacoes.push(`${tabela}:update:${valor.manifest?.sincronizacaoIncompleta}`);
          return consulta;
        },
        then: (resolver: (valor: unknown) => void) => resolver({ data: tabela === "content_documents" ? documentos : null, error: null }),
      };
      return consulta;
    },
    get storage() { return assert.fail("Storage não deve ser acessado neste cenário"); },
  } as unknown as SupabaseClient;
  const notion: ClienteNotion = {
    configuracao: COMPENDIO_V12,
    async blocos(id) {
      if (id === COMPENDIO_V12.raiz) return [
        { id: "parte", type: "heading_3", heading_3: { rich_text: [{ plain_text: "Parte de teste" }] } },
        { id: "capitulo", type: "child_page", child_page: { title: "1. Capítulo" } },
      ];
      assert.equal(id, "capitulo");
      return [{ id: "filha", type: "child_page", child_page: { title: "Filha" } }];
    },
    async pagina(id) {
      if (id === "filha") throw new Error("Falha da fixture");
      return { id, titulo: "1. Capítulo", editadoEm: DATA_FIXTURE };
    },
    requisicoes: () => 0,
  };
  const relatorio = await sincronizarCompendio({ notion, supabase });
  assert.equal(relatorio.falhas.length, 1);
  assert.deepEqual(relatorio.arquivados, []);
  assert.deepEqual(operacoes, ["content_packs:upsert", "content_packs:update:true"]);
  assert.equal(chamadasIndevidas, 0);
});

test("promoção de capa só retira uma imagem válida e sem legenda", () => {
  const imagem = { tipo: "imagem" as const, url: "/arte.webp", largura: 800, altura: 400, legenda: [] };
  for (const incompleta of [{ ...imagem, largura: 0 }, { ...imagem, legenda: [{ texto: "Autoria" }] }]) {
    const corpo = [incompleta, imagem];
    assert.equal(tirarImagem(corpo, 1), null);
    assert.deepEqual(corpo, [incompleta, imagem]);
  }
  const corpo = [imagem];
  assert.equal(tirarImagem(corpo, 1), imagem);
  assert.equal(corpo.length, 0);
});
