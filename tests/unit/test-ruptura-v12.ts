import assert from "node:assert/strict";
import {
  characterDerivedFormulas,
  computeDerivedStats,
  dadosDoSurto,
  limiteSobrecarga,
  previaRuptura,
  removerUltimoSurto,
  receberSobrecarga,
  resetOverloadForLongRest,
  resolverRupturaV12,
  rupturasSofridas,
  useOverloadSurge,
  type Character,
} from "../../src/lib/character";
import { cobrarSurto, devolverSurto, lerSurto } from "../../src/lib/character/surtoCobranca";
import { MARCAS_RUPTURA, TIPOS_TRACO, tracoPorDados } from "../../src/lib/rulesetV12/ruptura";

const formula = (c: number, attr: string) => ({ op: "+" as const, args: [{ const: c }, { ref: "atributo" as const, id: attr }] });
const base = {
  nome: "Teste",
  atributos: { corpo: 2, mente: 1, animo: 2 },
  pericias: {},
  recursos_atuais: { pv: 12, pe: 14, mana: 16, integridade: 14 },
  progressao: { formulas_derivados: { pv_max: formula(10, "corpo"), pe_max: formula(13, "mente") } },
  sobrecarga_usada_dia: 3,
  ruptura_pendente: true,
  ruptura_nivel_pendente: 1,
  historico_ruptura: [],
} as unknown as Character;
const nowIso = "2026-10-21T12:00:00Z";
const ok = (r: ReturnType<typeof resolverRupturaV12>) => { if ("erro" in r) throw new Error(r.erro); return r; };

// Catálogo do capítulo 18 em 24/10: 17 Marcas, 4 tipos × 8 Traços.
assert.equal(MARCAS_RUPTURA.length, 17);
assert.equal(new Set(MARCAS_RUPTURA.map((m) => m.id)).size, 17);
assert.deepEqual(MARCAS_RUPTURA.filter((m) => m.repetivel).map((m) => m.id).sort(), ["carapaca_arcana", "escudo_psiquico", "manejo_intuitivo", "repertorio_expandido"]);
assert.equal(TIPOS_TRACO.length, 4);
assert.ok(TIPOS_TRACO.every((t) => t.tracos.length === 8));
assert.equal(tracoPorDados(3, 6)?.nome, "Fascínio quebrado");

const semSobrecarga = { ...base, sobrecarga_usada_dia: 0, ruptura_pendente: false } as Character;
assert.equal(useOverloadSurge(semSobrecarga, "Surto de Proteção", nowIso, () => 0).surge, null);
const comPelícula = { ...semSobrecarga, historico_ruptura: [{ marcaId: "pelicula_arcana" }] } as Character;
const protecao = useOverloadSurge(comPelícula, "Surto de Proteção", nowIso, () => 0);
assert.equal(protecao.surge?.pvTemporarios, 2);
assert.equal(protecao.character.recursos_atuais?.pv_temporario, 2);
assert.deepEqual(dadosDoSurto("Surto de Proteção", null), ["1d4", "2d4"]);
const comReserva = { ...semSobrecarga, historico_ruptura: [{ marcaId: "reserva_excedente" }] } as Character;
assert.equal(useOverloadSurge(comReserva, "Surto de Energia", nowIso, () => 0).character.recursos_atuais?.mana_temporaria, 7);
// A Mana temporária deste Surto não acumula além de 5, nem tira a que veio de outro lugar.
const comMana = (m: number) => ({ ...semSobrecarga, recursos_atuais: { ...semSobrecarga.recursos_atuais!, mana_temporaria: m } }) as Character;
assert.deepEqual([0, 3, 5, 9].map((m) => useOverloadSurge(comMana(m), "Surto de Energia", nowIso, () => 0).character.recursos_atuais?.mana_temporaria), [5, 5, 5, 9]);

// Válvula de Escape: 1 a menos no primeiro Surto da cena, e volta no descanso.
const comValvula = { ...semSobrecarga, historico_ruptura: [{ marcaId: "valvula_de_escape" }] } as Character;
const v1 = useOverloadSurge(comValvula, "Surto de Discrição", nowIso, undefined, null, null, 3), v2 = useOverloadSurge(v1.character, "Surto de Discrição", nowIso, undefined, null, null, 3);
assert.deepEqual([v1.surge?.danoPsiquico, v2.surge?.danoPsiquico], [2, 3]);
assert.equal(useOverloadSurge(resetOverloadForLongRest(v2.character), "Surto de Discrição", nowIso, undefined, null, null, 1).surge?.danoPsiquico, 0);

// Cobrar um Surto e devolver: ponto, PE, Integridade e Válvula voltam; o que mudou depois fica.
const derivadosBase = computeDerivedStats(base.atributos, null, 0, characterDerivedFormulas(base));
const cobrar = (c: Character, psiquico: number, d4?: number[]) => { const r = cobrarSurto(c, { tipo: "Surto de Desequilíbrio", limite: 3, psiquico, d4, derivados: derivadosBase, regras: null, nowIso }); if ("erro" in r) throw new Error(r.erro); return r; };
const cobrado = cobrar({ ...comValvula, sobrecarga_usada_dia: 3, ruptura_desde_descanso: true } as Character, 3, [2]);
assert.deepEqual([cobrado.character.sobrecarga_usada_dia, cobrado.character.recursos_atuais?.pe, cobrado.character.recursos_atuais?.integridade, cobrado.surto.danoPsiquico], [4, 12, 12, 2]);
const ferido = { ...cobrado.character, recursos_atuais: { ...cobrado.character.recursos_atuais!, pv: 5 } } as Character;
const devolvido = devolverSurto(ferido, lerSurto(JSON.parse(JSON.stringify(cobrado.surto)))!);
assert.deepEqual([devolvido.sobrecarga_usada_dia, devolvido.recursos_atuais?.pe, devolvido.recursos_atuais?.integridade, devolvido.recursos_atuais?.pv, devolvido.valvula_de_escape_usada], [3, 14, 14, 5, false]);

// 1ª Ruptura: −1 Integridade, Mana + 1d4, limite 3 → 4 só depois do descanso longo.
const p1 = previaRuptura(base);
assert.deepEqual([p1.numero, p1.integridadeAntes, p1.integridadeDepois, p1.limiteAntes, p1.limiteDepois], [1, 14, 13, 3, 4]);
const r1 = ok(resolverRupturaV12(base, { marcaId: "carapaca_arcana", traco: { tipo: 1, numero: 2 }, manaRolado: 3 }, { nowIso }));
assert.equal(r1.character.recursos_atuais?.integridade, 13);
assert.equal(r1.character.mana_bonus_ruptura, 3);
assert.equal(r1.character.ruptura_pendente, false);
assert.equal(rupturasSofridas(r1.character), 1);
assert.equal(limiteSobrecarga(r1.character), 3, "limite novo ainda não vale");
assert.equal(r1.character.historico_ruptura?.[0].marcaId, "carapaca_arcana");
assert.deepEqual(r1.character.historico_ruptura?.[0].traco, { tipo: 1, numero: 2 });

// Carapaça Arcana: PV máx + Corpo + 3 pela fórmula da ficha.
const derivados = computeDerivedStats(r1.character.atributos, null, 0, characterDerivedFormulas(r1.character));
assert.equal(derivados.pv_max, 12 + 5);
assert.equal(derivados.pe_max, 14, "PE não muda com Carapaça");

// Descanso longo: zera a Sobrecarga e o limite passa a 4.
const descansado = resetOverloadForLongRest(r1.character);
assert.equal(descansado.sobrecarga_usada_dia, 0);
assert.equal(limiteSobrecarga(descansado), 4);
assert.equal(descansado.sobrecarga_limite_bonus_pendente, 0);

// 2ª Ruptura custa 2; 3ª custa 3. Limite nunca passa de 5.
const r2 = ok(resolverRupturaV12({ ...descansado, ruptura_pendente: true }, { marcaId: "escudo_psiquico", traco: { tipo: 2, numero: 1 } }, { nowIso }));
assert.equal(r2.character.recursos_atuais?.integridade, 11);
const r3 = ok(resolverRupturaV12({ ...resetOverloadForLongRest(r2.character), ruptura_pendente: true }, { marcaId: "furia_arcana", traco: { tipo: 4, numero: 8 } }, { nowIso }));
assert.ok("erro" in resolverRupturaV12({ ...r3.character, ruptura_pendente: true }, { marcaId: "furia_arcana", traco: { tipo: 1, numero: 1 } }, { nowIso }), "Marca não repetível não pode ser escolhida novamente");
assert.equal(r3.character.recursos_atuais?.integridade, 8);
const r3d = resetOverloadForLongRest(r3.character);
assert.equal(limiteSobrecarga(r3d), 5);
const p4 = previaRuptura({ ...r3d, ruptura_pendente: true });
assert.deepEqual([p4.perda, p4.limiteAntes, p4.limiteDepois], [4, 5, 5], "limite trava em 5");

// Integridade a 0: Última Vontade.
const quase = { ...base, recursos_atuais: { ...base.recursos_atuais, integridade: 1 } } as Character;
const fim = ok(resolverRupturaV12(quase, { marcaId: "sussurro_arcano", traco: { tipo: 1, numero: 1 } }, { nowIso }));
assert.equal(fim.character.recursos_atuais?.integridade, 0);
assert.equal(fim.character.ultima_vontade_pendente, true);

// Sem Ruptura pendente, ou sem Marca: recusa.
assert.ok("erro" in resolverRupturaV12({ ...base, ruptura_pendente: false }, { marcaId: "sussurro_arcano", traco: { tipo: 1, numero: 1 } }, { nowIso }));
assert.ok("erro" in resolverRupturaV12(base, { marcaId: "", traco: { tipo: 1, numero: 1 } }, { nowIso }));

// Desfazer o surto que alcançou o limite apaga a Ruptura; um surto anterior, não.
const desfeito = removerUltimoSurto(base, 3);
assert.equal(desfeito.sobrecarga_usada_dia, 2);
assert.equal(desfeito.ruptura_pendente, false);
const doisSurtos = removerUltimoSurto({ ...base, sobrecarga_usada_dia: 2, ruptura_pendente: false }, 3);
assert.equal(doisSurtos.sobrecarga_usada_dia, 1);

// Sem teto: o 4º ponto com limite 3 custa 1d4, o 5º 2d4; desfazer devolve a Integridade.
const noLimite = { ...base, sobrecarga_usada_dia: 3, ruptura_pendente: false, recursos_atuais: { ...base.recursos_atuais!, integridade: 10 } } as Character;
const quarto = receberSobrecarga(noLimite, 3, () => 0.99);
const quinto = receberSobrecarga(quarto.character, 3, () => 0);
assert.deepEqual([quarto.dados, quinto.dados], [[4], [1, 1]]);
assert.equal(quinto.character.recursos_atuais?.integridade, 4);
assert.equal(quinto.character.ruptura_pendente, false, "passar do limite não provoca nova Ruptura");
assert.equal(removerUltimoSurto(quinto.character, 3).recursos_atuais?.integridade, 6);
assert.ok(useOverloadSurge(noLimite, "Surto de Energia", nowIso, () => 0).surge, "Surto acima do limite é permitido");

// A Ruptura cobra na hora; consolidar não cobra de novo, e o ponto desfeito devolve.
const antesDoLimite = { ...base, sobrecarga_usada_dia: 2, ruptura_pendente: false, recursos_atuais: { ...base.recursos_atuais!, integridade: 10 } } as Character;
const rompeu = receberSobrecarga(antesDoLimite, 3).character;
assert.equal(rompeu.recursos_atuais?.integridade, 9);
assert.equal(removerUltimoSurto(rompeu, 3).recursos_atuais?.integridade, 10);
assert.equal(removerUltimoSurto(rompeu, 3).ruptura_pendente, false);
const consolidada = ok(resolverRupturaV12(rompeu, { marcaId: "sussurro_arcano", traco: { tipo: 1, numero: 1 }, manaRolado: 2 }, { nowIso }));
assert.equal(consolidada.character.recursos_atuais?.integridade, 9);
assert.equal(removerUltimoSurto(consolidada.character, 3).recursos_atuais?.integridade, 9, "Ruptura consolidada não se desfaz");
assert.equal(receberSobrecarga(removerUltimoSurto(consolidada.character, 3), 3).character.ruptura_pendente, false, "uma Ruptura por descanso longo");
// Integridade 0 pela própria Ruptura: Última Vontade, sem consolidar.
const fatal = receberSobrecarga({ ...antesDoLimite, recursos_atuais: { ...base.recursos_atuais!, integridade: 1 } } as Character, 3).character;
assert.equal(fatal.ultima_vontade_pendente, true);
const semGanhos = ok(resolverRupturaV12(fatal, { marcaId: "", traco: { tipo: 0, numero: 0 } }, { nowIso }));
assert.equal(semGanhos.character.mana_bonus_ruptura ?? 0, fatal.mana_bonus_ruptura ?? 0);
assert.equal(semGanhos.character.historico_ruptura?.length ?? 0, 0);

console.log("ruptura-v12: preço, limite, Marcas na ficha, Última Vontade e desfazer — OK");
