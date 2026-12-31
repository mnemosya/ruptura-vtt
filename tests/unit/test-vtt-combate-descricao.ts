/** Janela de descrição: a classificação da arma. Uso: npx tsx tests/unit/test-vtt-combate-descricao.ts */
import assert from "node:assert/strict";
import { normalizeItemContent } from "../../src/lib/character/inventory";
import { classeDaArma, danoDaArma } from "../../src/features/vtt/combate/descricao";

const classe = (subtipo: string, secao: string, estatisticas = {}) => classeDaArma(normalizeItemContent({ slug: "x", nome: "X", categoria: "arma", subtipo, estatisticas, dados_notion: { secao: [subtipo, secao] } }));
assert.equal(classe("ARMAS DE FOGO", "ARMAS LEVES"), "Arma de fogo leve");
assert.equal(classe("ARMAS BRANCAS", "ARMAS PESADAS"), "Arma branca pesada");
assert.equal(classe("ARMAS DE DISPARO", "ARMAS MÉDIAS"), "Arma de disparo média");
assert.equal(classe("ARMAS DE FOGO", "", { classe_porte: "media" }), "Arma de fogo média");
assert.equal(classe("ARMAS DE ENERGIA", ""), "Arma de energia");
assert.equal(classe("", ""), "Arma");
assert.equal(danoDaArma({ subtipoDano: "perfurante", subtiposDanoPossiveis: [], tipoDano: "fisico" }, { dano: "1d8" }), "1d8 perfurante");
assert.equal(danoDaArma({ subtipoDano: null, subtiposDanoPossiveis: ["cortante", "perfurante"], tipoDano: "fisico" }, { dano: "1d6+2" }), "1d6+2 cortante ou perfurante");
assert.equal(danoDaArma({ subtipoDano: "igneo", subtiposDanoPossiveis: [], tipoDano: null }, { dano: "2d6" }), "2d6 ígneo");
console.log("9 ok, 0 falha(s).");
