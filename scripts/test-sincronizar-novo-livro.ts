import assert from "node:assert/strict";
import { test } from "node:test";
import { COMPENDIO_V15 } from "../src/lib/compendio/configuracao";
import type { ClienteNotion } from "../src/lib/compendio/notion";
import { prepararRodadaNovoLivro, retomarLeitura, type CheckpointLivro } from "../src/lib/compendio/sincronizarNovoLivro";
import { normalizarReferencia } from "../src/lib/compendio/semantica";
import { normalizeSpellContent, isSpellLearned } from "../src/lib/character/spells";
import type { MagiaPublicada } from "../src/lib/compendio/magiasPublicadas";
import { fixtureCatalogos } from "./fixtures/catalogos-v15";
import { textoPlanoDosBlocos } from "../src/app/mesas/[campaignId]/vtt/_compendio/modelo";
import type { CapituloCompendio } from "../src/lib/compendio/tipos";

function leitor(captura: ReturnType<typeof fixtureCatalogos>): ClienteNotion {
  return {
    configuracao: COMPENDIO_V15,
    pagina: async id => id === captura.raiz ? { id, titulo: "Novo Livro", editadoEm: captura.capturadaEm } : captura.paginas[id],
    blocos: async id => id === captura.raiz ? captura.indice : captura.paginas[id].blocos,
    requisicoes: () => 0,
  };
}
// Exercita o fluxo de publicação com custos simples. Contratos especiais têm regressões próprias.
function fonteFixture() {
  const captura = fixtureCatalogos(true);
  for (const id of COMPENDIO_V15.galerias[1].paginas) {
    for (const nivel of captura.paginas[id].blocos[0].filhos ?? []) {
      for (const ficha of nivel.filhos ?? []) {
        if (ficha.type !== "toggle") continue;
        const t = ficha.toggle as { rich_text: { plain_text: string }[] };
        t.rich_text[0].plain_text = t.rich_text[0].plain_text.replace(/(?:MANA VARIÁVEL|\d+(?:–\d+)? MANA).+$/, "2 MANA 1 PA");
      }
    }
  }
  return captura;
}
const vazia = { revisao: null, existentes: [], magias: [] };
const semMidia = async () => {};

test("a mesma preparação de servidor recebe uma edição e novas fichas sem exigir a contagem inicial", async () => {
  const captura = fonteFixture();
  const inicial = await prepararRodadaNovoLivro(leitor(captura), vazia, semMidia);
  const magias = inicial.documentos.filter(d => d.content_type === "spell");
  assert.equal(magias.length, 229);
  const vigente = {
    revisao: "publicada",
    existentes: inicial.documentos.map(d => ({ ...d, status: "published" })),
    magias: magias.map(d => ({ ...d, status: "published" })) as MagiaPublicada[],
  };

  const pagina = COMPENDIO_V15.galerias[1].paginas[0];
  const nivel = captura.paginas[pagina].blocos[0].filhos![0];
  const retirada = nivel.filhos!.pop()!;
  const ficha = nivel.filhos![0];
  const descricao = ficha.filhos!.at(-1)!;
  (descricao.paragraph as { rich_text: { plain_text: string }[] }).rich_text[0].plain_text = "Texto editado com + e [sinais].";
  for (const nome of ["Adição alfa", "Adição beta"]) {
    const nova = structuredClone(ficha);
    nova.id = (nome.endsWith("alfa") ? "a" : "b").repeat(32);
    (nova.toggle as { rich_text: { plain_text: string }[] }).rich_text[0].plain_text = nome + " 2 MANA 1 PA";
    for (const [i, filho] of nova.filhos!.entries()) filho.id = nova.id.slice(0, 31) + i;
    nivel.filhos!.push(nova);
  }

  const atual = await prepararRodadaNovoLivro(leitor(captura), vigente, semMidia);
  assert.equal(atual.documentos.filter(d => d.content_type === "spell").length, 230);
  assert.ok(atual.manifesto.ausentes.some(id => id === magias.find(d => (d.payload as MagiaPublicada["payload"]).fonte_notion?.blocoNotionId === retirada.id)?.id));
  const atualizado = atual.documentos.find(d => d.content_type === "spell" &&
    (d.payload as { descricao_longa?: string }).descricao_longa?.includes("Texto editado") &&
    normalizarReferencia(d.nome).startsWith("teste"))!;
  const magia = normalizeSpellContent(atualizado.payload as Record<string, unknown>);
  assert.ok(isSpellLearned({ magias_aprendidas: [{ spellSlug: magia.slug, id: "legado", aprendidaEm: "2026-10-01" }] }, magia.slug));
  assert.equal(magia.estatisticas.custo_pa, 1);
  const doc = atual.documentos.find(d => d.slug === pagina)?.payload as CapituloCompendio;
  assert.match(textoPlanoDosBlocos(doc.blocos), /Texto editado com \+ e \[sinais\]/);
});

test("uma falha parcial ou edição concorrente impede materialização de imagem", async () => {
  const captura = fonteFixture();
  const mock = leitor(captura);
  const id = COMPENDIO_V15.capitulos[3];
  let chamadas = 0;
  const imagem = async () => { chamadas++; };
  await assert.rejects(prepararRodadaNovoLivro({ ...mock, blocos: async pagina => {
    if (pagina === id) throw new Error("leitura interrompida");
    return mock.blocos(pagina);
  } }, vazia, imagem), /Falha ao coletar/);
  let lecturas = 0;
  await assert.rejects(prepararRodadaNovoLivro({ ...mock, pagina: async pagina => {
    const reg = await mock.pagina(pagina);
    return pagina === id && lecturas++ > 0 ? { ...reg, editadoEm: "2026-12-15T00:00:00Z" } : reg;
  } }, vazia, imagem), /mudou durante a coleta/);
  assert.equal(chamadas, 0);
});


test("checkpoint privado retoma a rodada e invalida páginas que mudaram", async () => {
  const cap = fonteFixture();
  const mock = leitor(cap);
  const [a, b] = COMPENDIO_V15.capitulos;
  const cache = new Map<string, NonNullable<Awaited<ReturnType<CheckpointLivro["ler"]>>>>();
  const checkpoint: CheckpointLivro = {
    ler: async id => cache.get(id) ?? null,
    guardar: async (id, dados) => { cache.set(id, dados); },
  };
  let requisicoes = 0;
  let agora = 0;
  const medido = { ...mock, blocos: async (id: string) => {
    requisicoes++;
    agora += 50;
    return mock.blocos(id);
  } };
  const rodada = retomarLeitura(medido, checkpoint, () => agora, 10);
  await rodada.blocos(a);
  await assert.rejects(rodada.blocos(b), /próxima sincronização/);
  const proxima = retomarLeitura(medido, checkpoint, () => agora, 10);
  await proxima.blocos(a);
  await proxima.blocos(b);
  assert.equal(requisicoes, 2);
  cap.paginas[a].editadoEm = "2026-12-13T00:00:00.000Z";
  const revisada = retomarLeitura(medido, checkpoint, () => agora, 10);
  await revisada.blocos(a);
  assert.equal(requisicoes, 3);
});
