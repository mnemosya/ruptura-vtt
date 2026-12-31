/** Numeração dos tokens sem ficha. Uso: npx tsx tests/unit/test-vtt-serie-de-tokens.ts */
import assert from "node:assert/strict";
import { baseDoNome, nomeLivre, numeroDoNome, porNome, proximoNome } from "../../src/features/vtt/dominio/serieDeTokens";

assert.equal(baseDoNome("Guarda 2"), "Guarda");
assert.equal(baseDoNome("Guarda da Torre 12"), "Guarda da Torre");
assert.equal(baseDoNome("77"), "77");
assert.equal(numeroDoNome("Drone"), 1);
assert.equal(proximoNome("Vigia", []), "Vigia");
assert.equal(proximoNome("Vigia", ["Vigia"]), "Vigia 2");
assert.equal(proximoNome("Guarda", ["Guarda 1", "guarda 4", "Drone 9"]), "Guarda 5", "nunca repete, mesmo com buraco");
assert.equal(proximoNome("Guarda", ["Guarda da Torre 3"]), "Guarda");

assert.equal(nomeLivre("Guarda 3", []), "Guarda 3", "livre, fica como está");
assert.equal(nomeLivre("Guarda", ["guarda", "Guarda 2"]), "Guarda 3");
assert.deepEqual(porNome(["Guarda 10", "Drone", "Guarda 9", "Guarda"].map((nome) => ({ nome }))).map((t) => t.nome), ["Drone", "Guarda", "Guarda 9", "Guarda 10"]);
console.log("ok - nomes de tokens");
