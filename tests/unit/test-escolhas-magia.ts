/** Magias para aprender: vagas de Vertente, magia de Ranking e Mergulho automático. Puro, sem Supabase. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createInitialCharacter, escolhasDeMagia, faltaPreRequisito, faltamNaEscolha, forgetSpell, getLearnedSpells,
  isSpellLearned, learnSpell, MAGIAS_POR_NIVEL_DE_VERTENTE, normalizeCharacter, normalizeSpellContent, vertentesConhecidas, type Character,
} from "../../src/lib/character";

const bruto = JSON.parse(readFileSync("content/v12/db_magias_vertentes_v1_2.json", "utf8")) as { magias: Record<string, unknown>[] };
const magias = bruto.magias.map(normalizeSpellContent);
const de = (vertente: string, nivel: number, n: number, pular = 0) =>
  magias.filter((m) => m.vertente === vertente && m.estatisticas.nivel === nivel && m.slug !== "sinaptica_mergulho").slice(pular, pular + n).map((m) => m.slug);
const AGORA = "2026-12-22T00:00:00.000Z";
const nivel = (vertente: string, n: number) => ({ tipo: "magias_nivel_vertente", vertente, nivel: n, origem: "x" });
const adicional = (r: string) => ({ tipo: "magia_adicional", origem: `Ranking ${r}` });
const ficha = (niveis: Record<string, number>, pendentes: unknown[]) =>
  ({ ...createInitialCharacter(null), niveis_vertente: niveis, magia: { niveis_vertente: niveis, escolhas_pendentes: pendentes } }) as unknown as Character;
const aprende = (c: Character, slugs: string[], escolha?: "ranking") => slugs.reduce((x, s) => learnSpell(x, s, AGORA, escolha), c);
const conta = (c: Character) => escolhasDeMagia(c, magias).map((e) => `${e.vertente ?? `R${e.ranking}`}${e.nivel ?? ""} ${e.slugs.length}/${e.total}`);

// Ficha sem o campo (v1 ou criação pendente): nenhuma escolha.
assert.deepEqual(escolhasDeMagia(createInitialCharacter(null), magias), []);

// Criação: três de nível 1, e desfazer devolve a vaga.
let c = ficha({ energetica: 1 }, [nivel("energetica", 1)]);
assert.deepEqual(conta(c), ["energetica1 0/3"]);
c = aprende(c, de("energetica", 1, 3));
assert.deepEqual(conta(c), ["energetica1 3/3"]);
assert.equal(faltamNaEscolha(escolhasDeMagia(c, magias)[0]), 0);
assert.deepEqual(conta(forgetSpell(c, c.magias_aprendidas![1].id)), ["energetica1 2/3"]);
// Além do limite (concedida pelo narrador, ou aprendida quando eram quatro): a conta para em 3.
assert.deepEqual(conta(aprende(c, de("energetica", 1, 1, 3))), ["energetica1 3/3"]);

// Nível 2: aceita nível 1 e 2; as três antigas não descontam das novas.
c = ficha({ energetica: 2 }, [nivel("energetica", 1), nivel("energetica", 2)]);
const l1 = de("energetica", 1, 5), l2 = de("energetica", 2, 5);
assert.deepEqual(conta(aprende(c, [...l1.slice(0, 3), l2[0], l1[4]])), ["energetica1 3/3", "energetica2 2/3"]);
// Só de nível 2: não ocupam as vagas de nível 1.
assert.deepEqual(conta(aprende(c, l2)), ["energetica1 0/3", "energetica2 3/3"]);

// Cotas dos cinco níveis.
c = ficha({ cinetica: 5 }, [1, 2, 3, 4, 5].map((n) => nivel("cinetica", n)));
assert.deepEqual(escolhasDeMagia(c, magias).map((e) => e.total), [3, 3, 3, 2, 1]);
// A Forja mostra o total acumulado da mesma progressão, e o texto de cada nível diz a mesma quantidade.
const forja = JSON.parse(readFileSync("src/features/forja/acervo/vertentesTexto.json", "utf8")) as Record<string, { prog: { lv: number; n: number }[]; levels: { lv: number; note: string }[] }>;
const POR_EXTENSO = ["", "uma magia", "duas magias", "três magias"];
for (const [nome, v] of Object.entries(forja)) {
  assert.deepEqual(v.prog.map((p) => p.n), [3, 6, 9, 11, 12], nome);
  for (const l of v.levels) assert.ok(l.note.includes(`escolha ${POR_EXTENSO[MAGIAS_POR_NIVEL_DE_VERTENTE[l.lv]]} de nível`), `${nome} ${l.lv}: ${l.note}`);
}

// Ranking: qualquer Vertente conhecida, mesmo com vagas de Vertente abertas.
c = ficha({ energetica: 1, biotica: 1 }, [nivel("energetica", 1), nivel("biotica", 1), adicional("D")]);
assert.deepEqual(conta(aprende(c, de("energetica", 1, 1), "ranking")), ["energetica1 0/3", "biotica1 0/3", "RD 1/1"], "escolhida pelo Ranking ocupa a do Ranking");
assert.deepEqual(conta(aprende(c, de("biotica", 1, 1), "ranking")), ["energetica1 0/3", "biotica1 0/3", "RD 1/1"]);
assert.deepEqual(conta(aprende(c, de("energetica", 1, 1))), ["energetica1 1/3", "biotica1 0/3", "RD 0/1"]);
assert.deepEqual(conta(aprende(c, de("energetica", 1, 4))), ["energetica1 3/3", "biotica1 0/3", "RD 1/1"], "a quarta de Energética sobra para o Ranking");
// Vertente sem ponto e nível acima do alcançado não servem.
assert.deepEqual(conta(aprende(c, de("material", 1, 1), "ranking")).at(-1), "RD 0/1");
assert.deepEqual(conta(aprende(c, l2.slice(0, 1), "ranking")).at(-1), "RD 0/1");
// Dois Rankings, uma vaga cada.
c = ficha({ energetica: 1 }, [adicional("D"), adicional("B")]);
assert.deepEqual(conta(aprende(c, l1.slice(0, 1), "ranking")), ["RD 1/1", "RB 0/1"]);
assert.equal(new Set(escolhasDeMagia(c, magias).map((e) => e.chave)).size, 2);
assert.deepEqual(vertentesConhecidas({ niveis_vertente: { biotica: 1, energetica: 2, material: 0 } }, ["energetica", "material", "biotica"]), ["energetica", "biotica"]);

// A marca de Ranking sobrevive à leitura da ficha.
assert.equal(normalizeCharacter(JSON.parse(JSON.stringify(aprende(c, l1.slice(0, 1), "ranking")))).magias_aprendidas![0].escolha, "ranking");

// Mergulho: vem com Sináptica 1, pode ser conjurado e não ocupa vaga.
c = ficha({ sinaptica: 1 }, [nivel("sinaptica", 1)]);
assert.ok(isSpellLearned(c, "sinaptica_mergulho"));
assert.equal(getLearnedSpells(c).length, 1);
assert.deepEqual(conta(c), ["sinaptica1 0/3"]);
assert.deepEqual(conta(aprende(c, ["sinaptica_mergulho"])), ["sinaptica1 0/3"]);
assert.equal(getLearnedSpells(aprende(c, ["sinaptica_mergulho"])).length, 1, "não duplica");
assert.ok(!isSpellLearned(ficha({ energetica: 1 }, []), "sinaptica_mergulho"));

// Pré-requisito.
assert.ok(faltaPreRequisito("Precisão 2", { precisao: 1 }));
assert.ok(!faltaPreRequisito("Precisão 2", { precisao: 2 }));
assert.ok(faltaPreRequisito("Biologia 1", {}));
assert.ok(!faltaPreRequisito(null, {}));
// Todo pré-requisito publicado é lido (com Perícias altas, nenhum reprova; zeradas, todos reprovam).
for (const m of magias) assert.ok(faltaPreRequisito(m.estatisticas.preRequisito, {}), `${m.slug}: ${m.estatisticas.preRequisito}`);

console.log("escolhas de magia: ok");
