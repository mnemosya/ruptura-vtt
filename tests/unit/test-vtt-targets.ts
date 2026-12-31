import assert from "node:assert/strict";
import { type AlvoAcaoToken, inimigosDaFicha, lerTargets, targetsVisiveis } from "../../src/features/vtt/dominio/targets";
const agora = Date.parse("2026-09-27T12:00:00Z");
const vivo = new Date(agora + 90000).toISOString();
const expirado = new Date(agora).toISOString();
const entradas = lerTargets([
  { tokenId: "visivel", autorId: "a", expiresAt: vivo },
  { tokenId: "visivel", autorId: "b", expiresAt: vivo },
  { tokenId: "oculto", autorId: "a", expiresAt: vivo },
  { tokenId: "expirou", autorId: "a", expiresAt: expirado },
  { tokenId: "ruim", autorId: "a", expiresAt: "inválida" },
  null,
]);
assert.equal(entradas.length, 4);
assert.deepEqual(lerTargets(null), []);
assert.equal(targetsVisiveis(entradas, new Set(["visivel", "expirou"]), agora).length, 2);
assert.deepEqual(targetsVisiveis(entradas, new Set(), agora), []);
assert.deepEqual(targetsVisiveis(entradas, new Set(["visivel"]), agora + 90000), []);
const naCena = (tokenId: string, lado: string, marcado = false, characterId: string | null = null): AlvoAcaoToken => ({ tokenId, lado, marcado, characterId, nome: tokenId });
const cena = [naCena("corvo", "pj", false, "c1"), naCena("bento", "pj", false, "c2"), naCena("guarda", "pn"), naCena("caixa", "neutro"), naCena("alvo", "neutro", true)];
const nomes = (id: string | null, x = cena) => inimigosDaFicha(x, id).map((t) => t.tokenId);
assert.deepEqual(nomes("c1"), ["guarda", "alvo"], "o outro lado e o que marquei");
assert.deepEqual(nomes("fora"), ["guarda", "alvo"], "sem token na cena, a ficha é do lado dos jogadores");
assert.deepEqual(nomes("g1", [...cena, naCena("chefe", "pn", false, "g1")]), ["corvo", "bento", "alvo"], "na ficha de um PN, os inimigos são os PJ");
assert.deepEqual(nomes("c1", [naCena("a", "pn", false, "x"), naCena("b", "pn", false, "x")]), ["a"], "a mesma ficha não aparece duas vezes");
console.log("test-vtt-targets: inimigos da ficha, payload, múltiplos autores, ocultação, cena e expiração — OK");
