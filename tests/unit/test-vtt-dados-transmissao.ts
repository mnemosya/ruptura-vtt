/**
 * Transmissão da rolagem 3D: o que sai de quem rolou é o que cai na tela
 * dos outros, mesmo com lote fora de ordem, perdido ou malformado.
 *
 * Uso: npx tsx tests/unit/test-vtt-dados-transmissao.ts
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { FOLGA_MS, Reproducao, SILENCIO_MS, criarGravador, validarLote, type LoteDeDados, type Pose } from "../../src/features/vtt/dados3d/transmissao";

const campaignId = randomUUID();
const mesa = { dados: [{ sides: 6 }, { sides: 10, accent: "#ff8a1f", corpo: "brasa" as const }], accent: "#00d4ff", estilo: "metal", meiaX: 14, meiaZ: 9 };
const poseEm = (ms: number): Pose[] => [
  [ms / 1000, 1, 0, 0, Math.sin(ms / 400), 0, Math.cos(ms / 400)],
  [0, 2, ms / 500, 0, 0, 0, 1],
];

const lotes: LoteDeDados[] = [];
const g = criarGravador(campaignId, randomUUID(), mesa, (l) => lotes.push(JSON.parse(JSON.stringify(l))));
for (let ms = 16; ms < 2000; ms += 16) g.quadro(ms, () => poseEm(ms));
g.parou(2000, poseEm(2000), [4, 9]);

assert.ok(lotes.length <= 12, `2s de rolagem em ${lotes.length} mensagens`);
assert.ok(lotes.every((l) => validarLote(l, campaignId)), "todo lote produzido é aceito por quem recebe");
assert.deepEqual(lotes.at(-1)!.fim, [4, 9]);
assert.ok(lotes.slice(0, -1).every((l) => !l.fim));

const perto = (r: Reproducao, ms: number) => r.poses(ms).forEach((p, i) => {
  const e = poseEm(ms)[i];
  const sinal = e[3] * p[3] + e[4] * p[4] + e[5] * p[5] + e[6] * p[6] < 0 ? -1 : 1;
  p.forEach((n, k) => assert.ok(Math.abs(n - e[k] * (k >= 3 ? sinal : 1)) < 0.01, `dado ${i} campo ${k} em ${ms}ms: ${n} ≠ ${e[k]}`));
});

const r = new Reproducao(lotes[0], 0);
assert.equal(r.podeComecar(), false, `espera ${FOLGA_MS}ms de gravação antes de começar`);
[2, 1, ...lotes.keys()].filter((i, k, a) => i > 0 && a.indexOf(i) === k).forEach((i) => r.receber(lotes[i], 100));
assert.ok(r.podeComecar());
[40, 333, 777, 1500, 2000].forEach((ms) => perto(r, ms));
assert.equal(r.facesSeAcabou(1999, 100), null);
assert.deepEqual(r.facesSeAcabou(2000, 100), [4, 9]);

// Relógio que começa negativo (montagem lenta) não acumula um lote gigante, que seria recusado.
const atrasados: LoteDeDados[] = [];
const ga = criarGravador(campaignId, randomUUID(), mesa, (l) => atrasados.push(l));
for (let ms = -6000; ms < 1000; ms += 50) ga.quadro(ms, () => poseEm(ms));
assert.ok(atrasados.length > 20 && atrasados.every((l) => validarLote(l, campaignId)));

// Sem o primeiro lote ainda há rolagem; sem o último, ela termina sozinha.
const semPrimeiro = new Reproducao(lotes[3], 0);
lotes.slice(4).forEach((l) => semPrimeiro.receber(l, 0));
perto(semPrimeiro, 1500);
const semFim = new Reproducao(lotes[0], 0);
assert.equal(semFim.facesSeAcabou(semFim.duracao, SILENCIO_MS - 1), null);
assert.deepEqual(semFim.facesSeAcabou(semFim.duracao, SILENCIO_MS + 1), []);

const base = lotes[0];
for (const [nome, ruim] of Object.entries({
  nulo: null, texto: "x", outraCampanha: { ...base, campaignId: randomUUID() }, versao: { ...base, v: 2 },
  faces: { ...base, mesa: { ...mesa, dados: [{ sides: 7 }] } }, semDados: { ...base, mesa: { ...mesa, dados: [] } },
  cor: { ...base, mesa: { ...mesa, accent: "url(x)" } }, arena: { ...base, mesa: { ...mesa, meiaX: 0 } },
  quadroCurto: { ...base, quadros: [[0, 1]] }, naoNumero: { ...base, quadros: [[0, ...Array(14).fill("1")]] },
  fimErrado: { ...base, fim: [1] },
})) assert.equal(validarLote(ruim, campaignId), null, nome);

console.log(`ok - transmissão dos dados: ${lotes.length} lotes, ${Math.max(...lotes.map((l) => JSON.stringify(l).length))} bytes no maior`);
