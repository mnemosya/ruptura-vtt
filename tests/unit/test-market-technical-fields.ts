import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeMarketTechnicalFields } from "../../src/lib/character/marketTechnicalFields";
import { normalizeItemContent } from "../../src/lib/character/inventory";
import { itemCabeNoSlot } from "../../src/features/ficha/console/slots";
const source=JSON.parse(readFileSync("content/v12/db_mercado_itens_v1_2.json","utf8")).itens;
// Linha crua, só com a tabela do Notion: o catálogo já vem traduzido e não exercita a tradução.
const traje:any={slug:"traje_de_teste",nome:"Traje de teste",categoria:"armadura",descricao_longa:"**Região:** tronco\n\n**Mitigação (MIT):** 2",
 estatisticas:{campos_tabela:{"Região":"Tronco",MIT:"2","Resistência":"Híbrido","Ocultável?":"Não","Espaços":"2"}}};
const model=normalizeItemContent(traje);
assert.deepEqual(model.regioes,["tronco"]);assert.equal(model.mitMax,2);assert.equal(model.tipoProtecao,"hibrida");
assert(itemCabeNoSlot(model,"tronco"));assert(!itemCabeNoSlot(model,"cabeca"));
assert.deepEqual(traje.estatisticas.regioes,undefined,"Não mutar fonte");
const protectedInput={...traje,estatisticas:{...traje.estatisticas,mit_base:7,regioes:["cabeca"]}};
const preserved=normalizeMarketTechnicalFields(protectedInput);
assert.equal((preserved.raw.estatisticas as any).mit_base,7);assert.equal(preserved.warnings.length,2);
assert.deepEqual(normalizeItemContent({categoria:"armadura",estatisticas:{campos_tabela:{"Região":"tronco ou cabeça",MIT:"variável"}}}).regioes,[]);
for(const coluna of ["Ocultável?","Ocultável"])assert.equal(normalizeItemContent({categoria:"armadura",estatisticas:{campos_tabela:{[coluna]:"Sim"}}}).ocultavel,"sim",coluna);
const kamori=source.filter((i:any)=>i.nome.startsWith("Kamori"));
assert(kamori.length>0);for(const item of kamori)assert.equal(normalizeItemContent(item).ocultavel,"sim",item.nome);
const conflito={categoria:"armadura",descricao_longa:"**Região:** tronco, braços e pernas",estatisticas:{campos_tabela:{"Região":"Cabeça, Tronco, Braços e Pernas",MIT:"10"}}};
assert.deepEqual(normalizeItemContent(conflito).regioes,[],"Não escolher entre regiões conflitantes");
assert(normalizeMarketTechnicalFields(conflito).warnings.some(w=>w.includes("diverge")));
const armaduras=source.filter((i:any)=>i.categoria==="armadura");
assert(armaduras.length>0,"O catálogo tem armaduras");
for(const item of armaduras){
 const normalized=normalizeItemContent(item);
 assert(normalized.regioes.length>0,item.nome);
 assert(normalized.mitMax!==null,item.nome);
}
for(const item of source.filter((i:any)=>i.categoria==="escudo"))assert(normalizeItemContent(item).pdMax!==null,item.nome);
assert.equal(normalizeItemContent({categoria:"arma",estatisticas:{campos_tabela:{"Munição":"8"}}}).municaoMax,null,"Não inferir modo de recarga sem vínculo");
assert.equal(normalizeItemContent({categoria:"arma",estatisticas:{campos_tabela:{Dano:"Corpo + 1d6 cortante/perfurante"}}}).danoBase,"1d6");
assert.equal(normalizeItemContent({categoria:"arma",estatisticas:{campos_tabela:{Dano:"2d8 ígneo"}}}).tipoDano,"energetico");
assert.equal(normalizeItemContent({categoria:"arma",estatisticas:{campos_tabela:{Dano:"Corpo + 1d6 cortante ou perfurante"}}}).subtiposDanoPossiveis.length,2);
console.log("✓ Tradução de tabelas: regiões, MIT, PD, dano; fonte intacta, conflitos preservados e dados ambíguos bloqueados");
