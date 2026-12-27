/** Os PV dos PN: quem vê a barra, quem vê a marca e de quem é o Sangrando. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ESTADO_LIMPO, espelhar, espelhoDoToken, estadoDeJson, type EstadoDoCorpo } from "../../src/features/vtt/combate/estado";

const sql = readFileSync("supabase/migrations/20261227210000_vtt_pv_dos_pn.sql", "utf8");
assert.match(sql, /v_ve_pv := v_control or \(v_vitalista and v_token\.lado = 'pj'\)/, "Vitalista só vê os aliados");
assert.match(sql, /v_ve_pe := v_control or \(v_terapeuta and v_token\.lado = 'pj'\)/, "Terapeuta só vê os aliados");
assert.match(sql, /v_mostra_pv := not v_ve_pv and v_token\.lado <> 'pj' and v_token\.pv_publico/, "a barra de um PN depende da chave");
assert.match(sql, /if v_ve_pv then\s+v_pv := v_atual/, "o número só vai para quem pode ver");
assert.match(sql, /revoke all on function public\.vtt_e_presa_de_quem_ve\(uuid\) from public, anon, authenticated/);

const golpeado = (por: string, rodada: number, e: EstadoDoCorpo = ESTADO_LIMPO): EstadoDoCorpo => ({ ...e, ferido: { por, rodada } });
const sangra = (e: EstadoDoCorpo, rodada: number) => espelhar(e, espelhoDoToken(["sangrando"]), false, rodada, false).estado;
const seca = (e: EstadoDoCorpo, rodada: number) => espelhar(e, espelhoDoToken([]), false, rodada, false).estado;

assert.deepEqual(sangra(golpeado("a", 2), 2).condDe, { sangrando: "a" }, "é de quem golpeou nesta rodada");
assert.deepEqual(sangra(golpeado("a", 1), 2).condDe, {}, "golpe de outra rodada não conta");
assert.deepEqual(sangra(ESTADO_LIMPO, 1).condDe, {}, "sem golpe, sem dono");
assert.deepEqual(sangra(golpeado("b", 2, sangra(golpeado("a", 2), 2)), 2).condDe, { sangrando: "a" }, "quem causou primeiro continua");
assert.deepEqual(sangra(golpeado("b", 2, sangra(ESTADO_LIMPO, 2)), 2).condDe, {}, "quem golpeia depois não vira dono");
assert.deepEqual(seca(sangra(golpeado("a", 2), 2), 2).condDe, {}, "parou de sangrar, acabou");
const ida = sangra(golpeado("a", 3), 3), volta = estadoDeJson(JSON.parse(JSON.stringify(ida)));
assert.deepEqual([volta.condDe, volta.ferido], [ida.condDe, ida.ferido], "sobrevive ao banco");
assert.deepEqual([estadoDeJson({}).condDe, estadoDeJson({}).ferido], [{}, null], "combate antigo abre sem dono");
console.log("test-vtt-pv-dos-pn: ok");
