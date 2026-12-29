/** Releitura de tokens: juntar avisos e encaixar a resposta. Uso: npx tsx tests/unit/test-vtt-releitura-de-tokens.ts */
import assert from "node:assert/strict";
import { juntarAvisos } from "../../src/features/vtt/dominio/avisosJuntos";
import { encaixarRelidos } from "../../src/features/vtt/dominio/tokensRelidos";

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const teste = async (nome: string, f: () => Promise<void> | void) => { await f(); console.log(`ok - ${nome}`); };

(async () => {
  await teste("avisos seguidos viram uma leitura", async () => {
    let n = 0; const a = juntarAvisos(async () => { n++; }, 40, 400);
    for (let i = 0; i < 8; i++) { void a.avisar(); await dormir(5); }
    assert.equal(n, 0); await dormir(90); assert.equal(n, 1);
  });
  await teste("mudança sem parar não adia além do teto", async () => {
    let n = 0; const a = juntarAvisos(async () => { n++; }, 60, 150), fim = Date.now() + 420;
    while (Date.now() < fim) { void a.avisar(); await dormir(10); }
    assert.ok(n >= 2 && n <= 3, `leu ${n}`); a.cancelar();
  });
  await teste("nunca duas ao mesmo tempo, e o aviso do meio pede outra", async () => {
    let n = 0, juntas = 0, pico = 0;
    const a = juntarAvisos(async () => { n++; pico = Math.max(pico, ++juntas); await dormir(80); juntas--; }, 10, 50);
    void a.avisar(); await dormir(40);
    for (let i = 0; i < 5; i++) { void a.avisar(); await dormir(5); }
    await dormir(200); assert.deepEqual([n, pico], [2, 1]);
  });
  await teste("avisar espera uma leitura começada depois dele", async () => {
    let valor = 0, lido = -1;
    const a = juntarAvisos(async () => { const v = valor; await dormir(40); lido = v; }, 10, 50);
    void a.avisar(); await dormir(25); valor = 7; await a.avisar(); assert.equal(lido, 7);
  });
  await teste("uma leitura que falha não trava as próximas", async () => {
    let n = 0; const a = juntarAvisos(async () => { if (++n === 1) throw new Error("rede"); }, 5, 20);
    await a.avisar(); await a.avisar(); assert.equal(n, 2);
  });
  await teste("cancelar solta quem espera, e dá para avisar de novo", async () => {
    let n = 0; const a = juntarAvisos(async () => { n++; }, 20, 50), p = a.avisar();
    a.cancelar(); await p; assert.equal(n, 0); await a.avisar(); assert.equal(n, 1);
  });

  const t = (id: string, revision = 1, nome = "") => ({ id, revision, nome }), livre = () => false;
  const ids = (r: { tokens: { id: string }[] }) => r.tokens.map((x) => x.id);
  await teste("escondido ou apagado sai", () => {
    const r = encaixarRelidos([t("a"), t("b")], [t("a")], new Set(["a", "b"]), livre);
    assert.deepEqual([ids(r), r.removidos], [["a"], ["b"]]);
  });
  await teste("não volta atrás, e aceita a mesma revisão (PV da ficha não a muda)", () => {
    const r = encaixarRelidos([t("a", 5, "tela"), t("b", 2, "tela")], [t("a", 4, "lido"), t("b", 2, "lido")], new Set(["a", "b"]), livre);
    assert.deepEqual(r.tokens.map((x) => x.nome), ["tela", "lido"]);
  });
  await teste("escrita em curso aqui ganha da leitura", () => {
    assert.equal(encaixarRelidos([t("a", 1, "tela")], [t("a", 2, "lido")], new Set(["a"]), (id) => id === "a").tokens[0].nome, "tela");
  });
  await teste("criado aqui durante a leitura não some", () => {
    const r = encaixarRelidos([t("a"), t("novo")], [t("a")], new Set(["a"]), livre);
    assert.deepEqual([ids(r), r.removidos], [["a", "novo"], []]);
  });
  await teste("apagado aqui durante a leitura não volta", () => {
    assert.deepEqual(ids(encaixarRelidos([t("a")], [t("a"), t("b")], new Set(["a", "b"]), livre)), ["a"]);
  });
  await teste("criado por outra pessoa entra", () => {
    assert.deepEqual(ids(encaixarRelidos([t("a")], [t("a"), t("z")], new Set(["a"]), livre)), ["a", "z"]);
  });
})().catch((e) => { console.error(e); process.exit(1); });
