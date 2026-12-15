import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fixtureCatalogos } from "../fixtures/catalogos-v15";
import { extrairCatalogos } from "../../scripts/notion/catalogos-v15";
import { compararCatalogos, type MagiaAnterior } from "../../scripts/notion/comparar-catalogos-v15";
import { hashCanonico } from "../../src/lib/contentSchema/canonicalHash";
import { COMPENDIO_V15 } from "../../src/lib/compendio/configuracao";
const commit = "a".repeat(40);
const amostra = extrairCatalogos(fixtureCatalogos(), commit);
const completo = extrairCatalogos(fixtureCatalogos(true), commit);
const base: MagiaAnterior[] = JSON.parse(readFileSync("content/v12/db_magias_vertentes_v1_2.json","utf8")).magias;

test("matriz sintética valida 30 níveis, cinco Tramas e seis páginas; amostra parcial é bloqueada", () => {
  assert.deepEqual(completo.problemas, []);
  assert.equal(completo.magias.length,229);
  assert.equal(completo.campos,1146);
  assert.deepEqual(completo.inventario[5].tramas,[1,2,3,4,5]);
  assert.equal(amostra.magias.length,6);
  assert.equal(amostra.campos,31);
  assert.ok(amostra.problemas.some(p => p.includes("incompleto")));
  assert.equal(amostra.classes.length,7);
});

test("campos, Aquisição, custos, Trama, tabela, sublista e Sustentação permanecem na ficha correta", () => {
  const porNome = (nome: string) => amostra.magias.find(m => m.nome === nome)!;
  assert.match(porNome("Mergulho").campos.at(-1)!.valor,/Automática/);
  assert.deepEqual(porNome("Rajada Elemental").custos,["4 MANA","2 PA"]);
  assert.deepEqual(porNome("Singularidade").custos,["3–6 MANA","1 HORA"]);
  assert.deepEqual(porNome("Redline").custos,["3 MANA","REAÇÃO"]);
  assert.deepEqual(porNome("Construto").custos,["3 MANA","TEMPO VARIÁVEL"]);
  assert.equal(porNome("Construto").caminho.length,3);
  assert.match(porNome("Construto").descricaoMarkdown,/### Sustentação\n\n- Opção de ensaio\./);
  assert.match(porNome("Construto").descricaoMarkdown,/\| A \| B \|/);
  assert.equal(porNome("Construto").original.filhos!.at(-1)!.filhos![0].type,"table_row");
  assert.ok(!amostra.magias.some(m => m.nome === "Sustentação"));
});

test("retenção de fichas incompletas, nível divergente e duplicata", () => {
  const c = fixtureCatalogos();
  const pagina = c.paginas[COMPENDIO_V15.galerias[1].paginas[3]];
  const nivel = pagina.blocos[0].filhos![1];
  const b = nivel.filhos![0];
  b.filhos!.splice(0,2);
  const copia = structuredClone(b);
  copia.id = "e".repeat(32);
  copia.filhos!.forEach((f,i) => { f.id = "e".repeat(30) + i.toString().padStart(2,"0"); });
  nivel.filhos!.push(copia);
  const r = extrairCatalogos(c, commit);
  assert.equal(r.magias.length,7);
  assert.ok(r.problemas.some(p => p.includes("possível ficha duplicada")));
  assert.ok(r.problemas.some(p => p.includes("Tipo")));
  const outro = fixtureCatalogos();
  const ficha = outro.paginas[COMPENDIO_V15.galerias[1].paginas[3]].blocos[0].filhos![1].filhos![0];
  ficha.filhos![0].paragraph = {rich_text:[{type:"text",plain_text:"Nível: 5"}]};
  assert.ok(extrairCatalogos(outro,commit).problemas.some(p => p.includes("nível declarado")));
});

test("raiz, fonte, página e IDs repetidos são rejeitados", () => {
  const c = fixtureCatalogos();
  assert.throws(() => extrairCatalogos({...c,raiz: "outra"},commit), /fonte/);
  const id = COMPENDIO_V15.galerias[1].paginas[5];
  c.paginas[id].titulo = "Outra";
  assert.throws(() => extrairCatalogos(c,commit), /Identidade/);
  c.paginas[id].titulo = "Sináptica";
  c.paginas[id].blocos.push(c.paginas[id].blocos[0]);
  assert.throws(() => extrairCatalogos(c,commit), /repetido/);
});

test("comparação contra o JSON do seed mantém slugs e contratos históricos e deixa homônimos em aberto", () => {
  const hash = hashCanonico(base);
  const rel = compararCatalogos(amostra,base);
  assert.ok(rel.linhas.every(l => l.identidade !== "confirmada"));
  assert.ok(rel.ausentes.every(a => !a.situacao.startsWith("removido")));
  const m = base.find(a => a.nome === "REDLINE")!;
  const ambiguo = compararCatalogos(amostra,[m,{...m,id:"outro",slug:"outro"}]);
  assert.equal(ambiguo.linhas.find(l => l.nome === "Redline")!.identidade,"ambígua");
  assert.equal(hashCanonico(base),hash);
});

test("parecer vincula os dois hashes, separa conteúdo, identidade e automação e detecta revisão obsoleta", () => {
  const n = completo.magias.find(m => m.nome === "Rajada Elemental")!;
  const molde = structuredClone(base.find(a => a.nome === "RAJADA ELEMENTAL")!);
  const a = {...molde, nome:n.nome, descricao_longa:n.descricaoMarkdown};
  Object.assign(a.estatisticas,{ tipo_magia:"Tipo sintético", alcance:{texto:"2 m"}, duracao:{texto:"1 turno"},pre_requisito:"—" });
  a.fonte_notion.tituloOriginal = n.titulo;
  const parecer = () => ({idAnterior:a.id,idAtual:n.id,hashAnterior:hashCanonico(a),hashFicha:hashCanonico(n),evidencia:"Comparação sintética",contratoConferido:true});
  const linha = () => compararCatalogos(completo,[a],[parecer()]).linhas.find(l => l.atual === n.id)!;
  assert.deepEqual(linha().diferencas,["equivalente"]);
  assert.deepEqual(linha().contratoAnterior?.payload_automacao,a.payload_automacao);
  a.fonte_notion.tituloOriginal += " ";
  assert.deepEqual(linha().diferencas,["editorial"]);
  const velho = parecer();
  a.descricao_longa += " 1d6";
  a.estatisticas.alcance.texto = "3 m";
  assert.throws(() => compararCatalogos(completo,[a],[velho]),/desatualizado/);
  assert.ok(linha().diferencas.includes("valores ou contrato mecânico"));
  assert.ok(linha().diferencas.includes("descrição"));
  assert.ok(linha().diferencas.includes("automação exige revisão"));
  assert.ok(compararCatalogos(completo,[{...a,nome:"Sem correspondente"}]).ausentes[0].situacao.startsWith("removido"));
});

test("o snapshot de 233 permanece histórico e independente da matriz v1.5", () => {
  const antigo = JSON.parse(readFileSync("content/v12/db_magias_v1_2_vertentes_rascunho.json","utf8"));
  assert.equal(antigo.magias.length,233);
  assert.equal(antigo._meta.ruleset_version,"1.2");
  assert.equal(completo.inventarioConforme,true);
  assert.equal(amostra.inventarioConforme,false);
});

test("uma fonte de galeria trocada impede a extração antes de ler fichas", () => {
  const c = fixtureCatalogos();
  const g = COMPENDIO_V15.galerias[1];
  const bloco = c.paginas[g.capitulo].blocos[1].filhos![0].filhos![0].filhos![0];
  bloco.fonteLinhas = COMPENDIO_V15.galerias[0].fonte;
  assert.throws(() => extrairCatalogos(c,commit),/fonte revisada/);
});

test("custos manuais mantêm o literal, o intervalo e a unidade de tempo", () => {
  const singularidade = amostra.magias.find(m => m.nome === "Singularidade")!;
  assert.deepEqual(singularidade.custosDeclarados,[
    {texto:"3–6 MANA",recurso:"Mana",tipo:"intervalo",minimo:3,maximo:6},
    {texto:"1 HORA",recurso:"tempo",tipo:"fixo",valor:1},
  ]);
  assert.equal(amostra.magias.find(m => m.nome === "Mergulho")!.custosDeclarados[0].tipo,"variável");
});

test("origem exata comprova identidade e não autoriza contrato por si só", () => {
  const n = completo.magias.find(m => m.nome === "Mergulho")!;
  const a = structuredClone(base.find(m => m.nome === "MERGULHO")!);
  a.fonte_notion.paginaNotionId = n.pagina;
  a.fonte_notion.blocoNotionId = n.original.id;
  const r = compararCatalogos(completo,[a]);
  const linha = r.linhas.find(l => l.atual === n.id)!;
  assert.equal(linha.identidade,"confirmada");
  assert.equal(linha.slugAnterior,a.slug);
  assert.ok(linha.diferencas.includes("automação exige revisão"));
  assert.deepEqual(linha.contratoAnterior?.estatisticas.escolha_mana,a.estatisticas.escolha_mana);
  assert.equal(r.ausentes.length,0);
});
