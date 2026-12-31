import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { blocosEmOrdem, converterBlocos, destinoDoLinkNotion } from "../../src/lib/compendio/converter";
import { localizarAncora, resolverCorrespondencia, trechosDoBloco } from "../../src/lib/compendio/referencias";
import { prepararCompendioV15 } from "../../src/lib/compendio/preparar";
import { nomeDaCondicaoPorAlias, separarCustos } from "../../src/lib/compendio/semantica";
import { separarTermos } from "../../src/features/ficha/console/termosDeRegra";
import { Blocos } from "../../src/features/compendio/Blocos";
import { imagensDoCapitulo, PAGINA_BRAXUS_V12, posicaoDaCapa } from "../../src/features/compendio/enquadramento";
import {
  separarAbertura, buscarNoLivro, candidatosDeReferencia, caminhoParaAncora, conteudoDoTrecho,
  indiceDeReferencias, indiceDoCapitulo, resolverReferencia, textoPlanoDosBlocos, trechosBuscaDosBlocos, type LinhaCapitulo,
} from "../../src/features/compendio/modelo";
import { projetarEntrada } from "../../src/features/vtt/painel/feed/contratos";
import type { TableLogEntry } from "../../src/lib/table/types";
import { fixtureConversaoV15 } from "../fixtures/compendio-conversao-v15";
import { DATA_FIXTURE } from "../fixtures/compendio-v15";

const fixture = fixtureConversaoV15();
const candidato = prepararCompendioV15(fixture.captura, "1".repeat(40));
const pagina = (id: string) => candidato.documentos.find((c) => c.notionPageId === id)!;
const linhas: LinhaCapitulo[] = candidato.documentos.map((c) => ({ ...c, pageId: c.notionPageId }));
const indice = indiceDeReferencias(linhas);
const alvo = (id: string, ancora: string) => localizarAncora(pagina(id).blocos, ancora)!;

test("Busca no texto aponta para a linha de tabela e mantém o caminho recolhível", () => {
  const capitulo = linhas[0];
  const blocos = [{
    tipo: "verbete", titulo: [{ texto: "Qualidades" }], ancora: "qualidades", filhos: [{
      tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: false, origensLinhas: ["nome", "aclimatado"],
      linhas: [[[{ texto: "Nome" }]], [[{ texto: "Aclimatado ao Anômalo 1 ponto" }]]],
    }],
  }] satisfies Parameters<typeof trechosBuscaDosBlocos>[0];
  const textos = new Map([[capitulo.pageId, trechosBuscaDosBlocos(blocos)]]);
  const [resultado] = buscarNoLivro([capitulo], "aclimatado", textos);
  assert.equal(resultado?.tipo, "texto");
  assert.equal(resultado.ancora, "aclimatado");
  assert.deepEqual(caminhoParaAncora(blocos, resultado.ancora), ["qualidades"]);
});

test("Combate preserva H2 recolhível, H3 aberto, filhos, ordem e destino das ações", () => {
  const { combate, esquivar, escapar, danoMassivo, textoDano } = fixture;
  assert.equal(pagina(combate).blocos[0].editorial?.nivel, 2);
  assert.equal(pagina(combate).blocos[0].editorial?.papel, "secao");
  assert.equal(resolverReferencia("Esquivar", indice)?.ancora, esquivar.id);
  assert.equal(resolverReferencia("Escapar", indice)?.ancora, escapar.id);
  assert.equal(resolverReferencia("AÇÕES", indice), null);
  const acoes = pagina(combate).referencias!.find((r) => r.nome === "AÇÕES")!;
  assert.equal(conteudoDoTrecho(pagina(combate), acoes.ancora), null);
  assert.equal(alvo(combate, danoMassivo.id).bloco.editorial?.nivel, 3);
  assert.equal(alvo(combate, danoMassivo.id).bloco.editorial?.recolhivel, false);
  assert.equal(conteudoDoTrecho(pagina(combate), danoMassivo.id)?.texto, textoDano);
  assert.equal(resolverReferencia("Dano Massivo", indice)?.ancora, danoMassivo.id);
  assert.match(textoPlanoDosBlocos(pagina(combate).blocos), /DANO MASSIVO\nParágrafo sintético.*\nINTERVALO/);
});

test("Condições resolvem flexões e níveis comprovados e mantêm a busca no destino único", () => {
  const { queimando, caido } = fixture;
  for (const consulta of ["Queimando", "Queimando 2"]) assert.equal(resolverReferencia(consulta, indice)?.ancora, queimando.id);
  for (const consulta of ["Caído", "Caída", "Caídos", "Caídas"]) assert.equal(resolverReferencia(consulta, indice)?.ancora, caido.id);
  const resultados = buscarNoLivro(linhas, "Queimando 2");
  assert.ok(resultados.some((r) => r.tipo === "verbete" && r.ancora === queimando.id));
  assert.equal(resolverReferencia("Marca 99", indice), null);
  assert.notEqual(resolverReferencia("Marca 2", indice)?.ancora, resolverReferencia("Marca", indice)?.ancora);
});

test("Técnico mantém rótulo local, H4 aberto e ranks com âncoras distintas. Caçador abre os quatro ancestrais", () => {
  const { tecnico, protocolo, nucleo, artifice, funcoes, cacador, constritoras, serpentes } = fixture;
  assert.equal(alvo(tecnico, protocolo.id).bloco.editorial?.papel, "verbete");
  assert.equal(alvo(tecnico, protocolo.id).bloco.editorial?.nivel, 4);
  assert.equal(alvo(tecnico, nucleo.id).bloco.editorial?.papel, "rotulo-local");
  assert.equal(resolverReferencia("Modificações do Artífice", indice)?.ancora, artifice.id);
  assert.equal(alvo(tecnico, funcoes.id).bloco.editorial?.papel, "grupo");
  assert.equal(resolverReferencia("FUNÇÕES", indice), null);
  const ranks = pagina(tecnico).referencias!.filter((r) => r.titulo === "RANK C");
  assert.equal(ranks.length, 2);
  assert.equal(new Set(ranks.map((r) => r.ancora)).size, 2);
  assert.notDeepEqual(ranks[0].caminho, ranks[1].caminho);
  assert.equal(caminhoParaAncora(pagina(cacador).blocos, constritoras.id)?.length, 4);
  const subindice = indiceDoCapitulo(pagina(cacador).blocos, true);
  const item = subindice.find((t) => t.ancora === serpentes.id);
  assert.equal(item?.profundidade, 3);
  assert.equal(alvo(cacador, constritoras.id).bloco.editorial?.papel, "ficha");
});

test("Vertentes separam Mana, PA, RAM, Reação, custos variáveis e tempos sem descartar números do nome", () => {
  const { sinaptica, mergulho, rajada, trama } = fixture;
  assert.deepEqual(alvo(sinaptica, mergulho.id).bloco.editorial?.custos, ["MANA VARIÁVEL", "2 PA"]);
  assert.deepEqual(alvo(sinaptica, rajada.id).bloco.editorial?.custos, ["4 MANA", "2 PA"]);
  assert.equal(resolverReferencia("Rajada Elemental", indice)?.ancora, rajada.id);
  assert.equal(alvo(sinaptica, trama.id).bloco.editorial?.papel, "grupo");
  assert.equal(resolverReferencia("Magias de Trama", indice), null);
  assert.deepEqual(separarCustos("Rajada 2 (4 Mana + 2 PA)"), { nome: "Rajada 2", custos: ["4 Mana", "2 PA"] });
  assert.deepEqual(separarCustos("Conjuração Livre"), { nome: "Conjuração Livre", custos: [] });
  assert.deepEqual(separarCustos("Ataque de Reação"), { nome: "Ataque de Reação", custos: [] });
  for (const custo of ["Reação", "2 RAM", "1/2 PA", "10 minutos de conjuração", "RAM variável", "Ação livre"]) {
    assert.deepEqual(separarCustos(`Técnica 2 (${custo})`), { nome: "Técnica 2", custos: [custo] });
    assert.equal(resolverReferencia(custo, indice), null);
  }
});

test("Homônimos continuam múltiplos, com resolução por origem ou categoria. Lore e exemplo ficam fora do índice mecânico", () => {
  for (const termo of ["Precisão", "Clarão", "Compartimento Oculto", "Contra-Ataque", "Operação Sincronizada"]) {
    assert.equal(candidatosDeReferencia(termo, indice).length, 2, termo);
    assert.equal(resolverReferencia(termo, indice), null, termo);
    const inverso = indiceDeReferencias([...linhas].reverse());
    assert.equal(resolverReferencia(termo, inverso), null, termo);
  }
  assert.equal(resolverReferencia("Clarão", indice, { categoria: "acao" })?.pageId, fixture.combate);
  assert.equal(resolverReferencia("Precisão", indice, { pageId: fixture.capitulos[11] })?.pageId, fixture.capitulos[11]);
  assert.equal(resolverReferencia("Operação Sincronizada", indice, { pageId: fixture.ancora })?.ancora, fixture.operacaoAnc.id);
  assert.equal(resolverReferencia("Operação Sincronizada", indice, { pageId: fixture.tecnico })?.ancora, fixture.operacaoTec.id);
  assert.equal(resolverReferencia("Ruptura", indice), null);
  assert.equal(resolverReferencia("Arquivos Antigos", indice), null);
  assert.equal(resolverReferencia("Termo do Exemplo", indice), null);
});

test("links explícitos preservam rótulo e fragmento. Equivalência precisa de evidência e alvo real", () => {
  const { combate, cacador, antiga, pendente, serpentes } = fixture;
  const fragmento = serpentes.id.match(/.{1,4}/g)!.join("-");
  assert.deepEqual(destinoDoLinkNotion(`https://www.notion.so/Pagina-${cacador}?x=1#${fragmento}`), { pageId: cacador, ancora: fragmento });
  assert.equal(alvo(cacador, fragmento).ancora, serpentes.id);
  const t = [...blocosEmOrdem(pagina(combate).blocos)].flatMap(trechosDoBloco).find((t) => t.texto === "Rótulo original");
  assert.equal(t?.paginaNotionId, cacador);
  assert.equal(t?.fragmento, serpentes.id);
  assert.deepEqual(resolverCorrespondencia({ pageId: antiga, ancora: "serpentes" }, pagina(cacador).correspondencias!), { pageId: cacador, ancora: serpentes.id });
  assert.deepEqual(candidato.manifesto.referenciasPendentes, [{ pagina: combate, destino: { pageId: antiga, ancora: pendente } }]);
  const invalida = structuredClone(fixture.captura);
  invalida.correspondencias![0].atual.ancora = "id-ausente";
  assert.throws(() => prepararCompendioV15(invalida, "1".repeat(40)), /Correspondência.*inválida/);
});

test("payload v1.2, âncora de chat já gravado e ajustes por versão seguem compatíveis", () => {
  const legados = converterBlocos([fixture.escapar, { ...fixture.escapar, id: "outra" }]);
  assert.deepEqual(legados.verbetes.map((r) => r.ancora), ["escapar-2-pa", "escapar-2-pa-2"]);
  const legado = { notionPageId: PAGINA_BRAXUS_V12, notionEditadoEm: DATA_FIXTURE, numero: 7, titulo: "Braxus",
    secao: "Lore", ordem: 7, blocos: legados.blocos, verbetes: legados.verbetes };
  const referencia = conteudoDoTrecho(legado, "escapar-2-pa");
  assert.equal(referencia?.nome, "ESCAPAR 2 PA");
  assert.match(referencia?.texto ?? "", /Efeito/);
  const evento: TableLogEntry = { id: "log", campaign_id: "mesa", character_id: null, created_by_user_id: null, type: "compendio_compartilhado", created_at: DATA_FIXTURE, visibility: "public",
    payload: { pageId: legado.notionPageId, ancora: referencia?.ancora, nome: referencia?.nome, descricao: referencia?.texto } };
  const cartao = projetarEntrada(evento);
  assert.equal(cartao?.kind, "referencia");
  assert.deepEqual(cartao.kind === "referencia" ? cartao.conteudo.livro : null, { pageId: legado.notionPageId, ancora: "escapar-2-pa" });
  assert.ok(imagensDoCapitulo(legado).capa);
  const revisado = { ...legado, versaoLivro: "1.5" as const };
  assert.equal(imagensDoCapitulo(revisado), revisado);
  assert.equal(posicaoDaCapa(legado.notionPageId, "1.5"), undefined);
});

test("renderização offline usa headings semânticos, abre a árvore e preserva rótulo de link", () => {
  const { combate, danoMassivo, esquivar } = fixture;
  const blocos = pagina(combate).blocos;
  const html = renderToStaticMarkup(createElement(Blocos, {
    blocos, ctx: {
      termos: indice, pageId: combate, versaoLivro: "1.5", abertos: new Set(caminhoParaAncora(blocos, esquivar.id)!),
      alternar() {}, ir() {}, paginas: new Map(), enviar() {},
    },
  }));
  assert.match(html, /<h2><button[^>]*aria-expanded="true"/);
  assert.match(html, new RegExp(`<h3 id="${danoMassivo.id}"`));
  assert.match(html, /Rótulo original/);
  assert.match(html, /Enviar ao chat/);
  let interativo: string | undefined;
  for (const tag of html.matchAll(/<(\/?)(button|a)(?=[\s>])/g)) {
    if (tag[1]) {
      assert.equal(interativo, tag[2]);
      interativo = undefined;
    } else {
      assert.equal(interativo, undefined, "um alvo interativo não contém outro");
      interativo = tag[2];
    }
  }
  assert.equal(interativo, undefined);
});

test("a ficha aplica aliases de condição ao rótulo inteiro e evita escolher glossários homônimos", () => {
  const termos = [
    { nome: "Queimando", tipo: "condicao" as const, slug: "queimando", descricao: "" },
    { nome: "Caído", tipo: "condicao" as const, slug: "caido", descricao: "" },
    { nome: "Clarão", tipo: "acao" as const, slug: "clarao", descricao: "" },
    { nome: "Clarão", tipo: "propriedade" as const, slug: "clarao", descricao: "" },
  ];
  const pedacos = separarTermos("Queimando 2, Caídas e Clarão.", termos);
  assert.deepEqual(pedacos.filter((p) => p.termo).map((p) => [p.texto, p.termo?.slug]), [["Queimando 2", "queimando"], ["Caídas", "caido"]]);
  assert.equal(pedacos.map((p) => p.texto).join(""), "Queimando 2, Caídas e Clarão.");
});

test("exemplos e callouts mecânicos permanecem no corpo com autoria e texto literal", () => {
  const exemplo = { tipo: "citacao" as const, texto: [{ texto: "Exemplo: 2 PA" }], filhos: [] };
  assert.deepEqual(separarAbertura([exemplo]).corpo, [exemplo]);
  const nota = { tipo: "destaque" as const, icone: null, filhos: [], texto: [{ texto: "CANALIZAÇÃO", negrito: true }] };
  assert.deepEqual(separarAbertura([nota]).corpo, [nota]);
  const html = renderToStaticMarkup(createElement(Blocos, {
    blocos: [nota, { ...nota, texto: [{ texto: "Uma frase", negrito: true }, { texto: " continua." }] }],
    ctx: { termos: indice, versaoLivro: "1.5", abertos: new Set<string>(), alternar() {}, ir() {}, paginas: new Map() },
  }));
  assert.match(html, /fj-livro-nota__nome">CANALIZAÇÃO/);
  assert.match(html, /<strong class="fj-destaque">Uma frase<\/strong> continua\./);
});

test("tags de perícias abrem o verbete canônico e mantêm custos e homônimos sem destino arbitrário", () => {
  const pericias = "4310a136355281f4a848d5e7e4b309d2";
  const aplicacoes = "4340a136355281758532e874a055e8cc";
  const arsenal = "4310a13635528151b7b0ec84b7d59a5e";
  const paginaDeTags = (pageId: string, nomes: string[], caminho: string[]): LinhaCapitulo => ({
    ...linhas[0], pageId,
    referencias: nomes.map((nome, i) => ({ nome, titulo: nome, ancora: pageId + i, caminho, papel: "grupo", custos: [], recolhivel: true })),
  });
  const nomes = ["Balística", "Lógica", "Medicina", "Percepção", "Tecnomagia"];
  const termos = indiceDeReferencias([
    paginaDeTags(pericias, [...nomes, "Precisão"].map(nome => nome + " (C, M)"), [aplicacoes]),
    paginaDeTags(arsenal, ["Precisão"], []),
  ]);
  for (const nome of nomes) assert.equal(resolverReferencia(nome, termos)?.pageId, pericias);
  assert.equal(resolverReferencia("Percepção 2", termos)?.pageId, pericias);
  assert.equal(resolverReferencia("Precisão", termos), null);
  assert.equal(resolverReferencia("Precisão", termos, { pericia: true })?.pageId, pericias);
  assert.equal(resolverReferencia("Precisão", termos, { pageId: arsenal })?.pageId, arsenal);
  assert.equal(resolverReferencia("Precisão 2", termos), null);
  for (const custo of ["2 PA", "3 Mana", "1 ponto"]) assert.equal(resolverReferencia(custo, termos), null);
  assert.equal(nomeDaCondicaoPorAlias("Envenenada 2"), "envenenado");
  assert.equal(nomeDaCondicaoPorAlias("Ofuscadas 2"), "ofuscado");

  const html = renderToStaticMarkup(createElement(Blocos, {
    blocos: [{ tipo: "tabela", cabecalhoLinha: true, cabecalhoColuna: true, linhas: [
      [[{ texto: "Perícia" }]],
      ...nomes.map(texto => [[{ texto, termo: true, negrito: true }]]),
    ] }],
    ctx: { termos, versaoLivro: "1.5", abertos: new Set<string>(), alternar() {}, ir() {}, paginas: new Map() },
  }));
  for (const nome of nomes) assert.ok(html.includes('<strong>' + nome + '</strong></button>'), nome);
});
