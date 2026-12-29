/**
 * O combate gravado em `vtt_turn_tracks`: ida e volta, entradas
 * quebradas e combates guardados antes de o formato mudar.
 * Uso: npx tsx tests/unit/test-vtt-trilha-serializacao.ts
 */
import { ESTADO_LIMPO } from "../../src/features/vtt/combate/estado";
import { DESLOC_PADRAO, aplicarComando, comecarCombate, type EstadoTrilha } from "../../src/features/vtt/combate/modelo";
import { trilhaDeJson, trilhaParaJson } from "../../src/features/vtt/combate/serializacao";

let falhas = 0, total = 0;
function igual(oQue: string, veio: unknown, esperado: unknown) {
  total++;
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a === b) console.log(`ok - ${oQue}`); else { falhas++; console.error(`FALHOU - ${oQue}: veio ${a}, esperado ${b}`); }
}
const idaEVolta = (e: EstadoTrilha) => trilhaDeJson(JSON.parse(JSON.stringify(trilhaParaJson(e))));

const original: EstadoTrilha = {
  modo: "emboscada", rodada: 4, janela: "lentos", agindoId: "b", ladoSurpresa: "pn", defesaAutomatica: false, liberacaoAutomatica: true,
  participantes: [
    { id: "a", nome: "Mara", lado: "pj", paTotal: 3, paGasto: 1, agiuEm: ["rapidos"], fragmentouEm: "rapidos", reabre: true, encerrou: false, incapaz: null,
      aberto: false, reacoesTotal: 3, reacoesGastas: 1, defesaPreferida: "bloquear", desloc: 13, mov: { vezes: 1, sobra: 4, total: 13, forma: "andar" }, correu: true, andou: 0, estado: ESTADO_LIMPO },
    { id: "b", nome: "Vosek", lado: "pn", paTotal: 5, paGasto: 0, agiuEm: [], fragmentouEm: null, reabre: false, encerrou: false, incapaz: { motivo: "Imobilizado" },
      aberto: true, reacoesTotal: 1, reacoesGastas: 0, defesaPreferida: "bloquear", desloc: 10, mov: null, correu: false, andou: 0, estado: ESTADO_LIMPO },
  ],
  efeitos: [], fim: null,
};
const volta = idaEVolta(original)!;
igual("ida e volta: a mesa", [volta.modo, volta.rodada, volta.janela, volta.agindoId, volta.ladoSurpresa, volta.defesaAutomatica, volta.liberacaoAutomatica], ["emboscada", 4, "lentos", "b", "pn", false, true]);
const chaves = Object.keys(original.participantes[0]) as (keyof EstadoTrilha["participantes"][number])[];
igual("ida e volta: cada participante", volta.participantes.map((p) => chaves.map((k) => p[k])), original.participantes.map((p) => chaves.map((k) => p[k])));

const p1 = { id: "a", lado: "pj", paTotal: 3, paGasto: 0 };
const base = { modo: "combate", rodada: 1, janela: "rapidos", participantes: [p1] };
const invalidas: [string, unknown][] = [
  ["não é objeto", "trilha"], ["nulo", null], ["sem participantes", { ...base, participantes: [] }], ["participantes não é lista", { ...base, participantes: {} }],
  ["modo desconhecido", { ...base, modo: "duelo" }], ["janela desconhecida", { ...base, janela: "media" }], ["rodada zero", { ...base, rodada: 0 }],
  ["participante sem id", { ...base, participantes: [{ ...p1, id: undefined }] }], ["lado inválido", { ...base, participantes: [{ ...p1, lado: "neutro" }] }],
  ["sem PA", { ...base, participantes: [{ id: "a", lado: "pj" }] }], ["ids repetidos", { ...base, participantes: [p1, { ...p1, lado: "pn" }] }],
];
for (const [nome, v] of invalidas) igual(`recusa: ${nome}`, trilhaDeJson(v), null);

const torto = trilhaDeJson({ ...base, agindoId: "fantasma", ladoSurpresa: "pj", participantes: [{ ...p1, agiuEm: ["rapidos", "sideral"] }] })!;
igual("quem age e não está no elenco é ignorado", torto.agindoId, null);
igual("lado surpresa só vale na emboscada", torto.ladoSurpresa, null);
igual("janela desconhecida em agiuEm é filtrada", torto.participantes[0].agiuEm, ["rapidos"]);
igual("sem nome, vale o id", torto.participantes[0].nome, "a");
igual("combate gravado antes das chaves: as duas ligadas", [torto.defesaAutomatica, torto.liberacaoAutomatica, torto.participantes[0].defesaPreferida], [true, true, "esquivar"]);

// Combate gravado pela versão anterior: declaração, sem reações, sem `aberto`.
const antigo = {
  modo: "combate", rodada: 2, janela: "rapidos", ultimoLado: "pn", agindoId: "k", ladoSurpresa: null,
  participantes: [
    { id: "k", nome: "Kestrel", lado: "pj", declaracao: "rapidos", paComprometido: 2, paTotal: 3, paGasto: 1, reflexos: 3, agiuEm: ["rapidos"], fragmentouEm: null, encerrou: false, incapaz: null },
    { id: "v", nome: "Vigia", lado: "pn", declaracao: null, paComprometido: null, paTotal: 3, paGasto: 0, reflexos: 1, agiuEm: [], fragmentouEm: null, encerrou: true, incapaz: null },
  ],
};
const aberto = trilhaDeJson(antigo)!;
igual("combate antigo: mantém rodada, janela e PA", [aberto.rodada, aberto.janela, aberto.participantes.map((p) => p.paGasto)], [2, "rapidos", [1, 0]]);
igual("combate antigo: o turno de quem agia segue aberto", aberto.participantes.map((p) => p.aberto), [true, false]);
igual("combate antigo: ganha Reações e deslocamento padrão", aberto.participantes.map((p) => [p.reacoesTotal, p.reacoesGastas, p.desloc, p.mov]), [[1, 0, DESLOC_PADRAO, null], [1, 0, DESLOC_PADRAO, null]]);
igual("combate antigo: nada de declaração sobra", "declaracao" in aberto.participantes[0] || "ultimoLado" in aberto, false);
igual("combate antigo: dá para jogar em cima", aplicarComando(aberto, { t: "acao", id: "v", pa: 1 }).participantes[1].paGasto, 1);
igual("exploração vira combate", trilhaDeJson({ ...antigo, modo: "exploracao" })?.modo, "combate");
const comChaves = idaEVolta(comecarCombate([{ id: "a", nome: "A", lado: "pj" }], null, { defesaAutomatica: false, liberacaoAutomatica: false }));
igual("começar com as chaves desligadas", [comChaves?.defesaAutomatica, comChaves?.liberacaoAutomatica], [false, false]);
igual("começar e gravar", idaEVolta(comecarCombate([{ id: "a", nome: "A", lado: "pj" }], "pj"))?.ladoSurpresa, "pj");

console.log(`\n${total - falhas}/${total}`);
if (falhas) process.exit(1);
