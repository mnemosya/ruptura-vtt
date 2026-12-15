/**
 * Testes PUROS da rolagem base de Ruptura (`lib/dice/rollRuptura.ts`),
 * na regra do cap. 13 (ROLANDO OS DADOS):
 *
 *   Resultado final = 1d10 + Atributo + Perícia + Modificadores
 *
 * contra uma CD ou contra o total de um oponente (contestado, empate
 * a favor de quem iniciou), lido nas seis faixas da Margem de Impacto.
 *
 * A mesa rola o d10 como corpo rígido e lê a face de cima, então
 * precisa aplicar a regra a um dado que já existe — `resolverPericia`.
 * Este arquivo trava que essa porta resolve EXATAMENTE como
 * `rollPericia`, e que as faixas seguem nos limites do capítulo.
 *
 * Uso: npx tsx tests/unit/test-dice-ruptura.ts
 */

import { FACES_DO_TESTE, classificarMargem, lerClassificacaoMargem, resolverPericia, rollPericia } from "../../src/lib/dice";

let passou = 0;
let falhou = 0;
function ok(criterio: string, cond: boolean, detalhe: string) {
  if (cond) { passou++; console.log(`ok - ${criterio}: ${detalhe}`); }
  else { falhou++; console.error(`FALHA - ${criterio}: ${detalhe}`); }
}

const base = { atributoId: "corpo", atributoNome: "Corpo", atributoValor: 3, modificador: 0 };

// ── A conta: d10 + atributo + perícia + modificador ────────────────
{
  const r = resolverPericia({ ...base, periciaId: "balistica", periciaNome: "Balística", periciaValor: 3, modificador: 2 }, [7]);
  ok("1 (o d10 é o dado escolhido)", r.dadoEscolhido === 7 && r.dados.length === 1, `dados=${JSON.stringify(r.dados)}`);
  ok("2 (total = d10 + atributo + perícia + modificador)", r.total === 15, `7+3+3+2=${r.total}`);
}

{
  const r = resolverPericia({ ...base, modificador: -1 }, [5]);
  ok("3 (sem perícia o bônus é 0, não `undefined`)", r.periciaValor === 0 && r.total === 7, `total=${r.total} periciaValor=${r.periciaValor}`);
}

// ── Sem alvo não existe sucesso nem margem ─────────────────────────
{
  const r = resolverPericia({ ...base }, [8]);
  ok(
    "4 (teste aberto: sem CD, nada de sucesso/margem/faixa)",
    r.cd === undefined && r.sucesso === undefined && r.margem === undefined && r.classificacaoMargem === undefined,
    `cd=${r.cd} sucesso=${r.sucesso} margem=${r.margem}`,
  );
}

// ── As SEIS faixas, nos limites do cap. 13 ─────────────────────────
{
  const casos: [number, string][] = [
    [-9, "falha_critica"], [-7, "falha_critica"],
    [-6, "falha_padrao"], [-3, "falha_padrao"],
    [-2, "falha_limitada"], [-1, "falha_limitada"],
    [0, "sucesso_limitado"], [2, "sucesso_limitado"],
    [3, "sucesso_padrao"], [6, "sucesso_padrao"],
    [7, "sucesso_critico"], [12, "sucesso_critico"],
  ];
  const erros = casos.filter(([margem, esperado]) => classificarMargem(margem) !== esperado);
  ok(
    "5 (faixas: ≤−7 / −6..−3 / −2..−1 / 0..2 / 3..6 / ≥7)",
    erros.length === 0,
    erros.length === 0 ? `${casos.length} pontos conferidos` : JSON.stringify(erros),
  );
  // E pela porta de verdade, com a CD movendo a margem.
  const viaCd = casos.filter(([margem, esperado]) => resolverPericia({ ...base, cd: 13 - margem }, [10]).classificacaoMargem !== esperado);
  ok("5b (resolverPericia classifica pelas mesmas faixas)", viaCd.length === 0, viaCd.length ? JSON.stringify(viaCd) : "ok");
}

{
  const r = resolverPericia({ ...base, cd: 10 }, [7]);
  ok("6 (sucesso é total >= CD, e margem é total − CD)", r.sucesso === true && r.margem === 0, `total=${r.total} cd=10 margem=${r.margem}`);
  const f = resolverPericia({ ...base, cd: 11 }, [7]);
  ok("6b (abaixo da CD é falha, com margem negativa)", f.sucesso === false && f.margem === -1 && f.classificacaoMargem === "falha_limitada", `margem=${f.margem}`);
}

// ── Contestado: maior vence; empate vai para quem iniciou ──────────
{
  const vence = resolverPericia({ ...base, oponente: { resultado: 8, iniciou: "oponente" } }, [9]);
  ok("7 (contestado: total acima do oponente vence pela margem)", vence.sucesso === true && vence.margem === 4 && vence.classificacaoMargem === "sucesso_padrao", `margem=${vence.margem}`);
  const perde = resolverPericia({ ...base, oponente: { resultado: 14, iniciou: "eu" } }, [4]);
  ok("7b (contestado: abaixo do oponente perde)", perde.sucesso === false && perde.margem === -7 && perde.classificacaoMargem === "falha_critica", `margem=${perde.margem}`);
  const empateEu = resolverPericia({ ...base, oponente: { resultado: 9, iniciou: "eu" } }, [6]);
  ok("8 (empate com quem rola tendo iniciado: sucesso limitado)", empateEu.sucesso === true && empateEu.empate === "eu" && empateEu.classificacaoMargem === "sucesso_limitado", JSON.stringify({ s: empateEu.sucesso, e: empateEu.empate }));
  const empateOp = resolverPericia({ ...base, oponente: { resultado: 9, iniciou: "oponente" } }, [6]);
  ok("8b (empate com o oponente tendo iniciado: falha, sem faixa)", empateOp.sucesso === false && empateOp.empate === "oponente" && empateOp.classificacaoMargem === undefined, JSON.stringify({ s: empateOp.sucesso, e: empateOp.empate }));
  const comCd = resolverPericia({ ...base, cd: 99, oponente: { resultado: 2, iniciou: "eu" } }, [5]);
  ok("8c (o oponente tem precedência sobre a CD)", comCd.sucesso === true && comCd.cd === undefined, `cd=${comCd.cd}`);
}

// ── `rollPericia` continua sendo "sortear + resolver" ──────────────
{
  const amostras = Array.from({ length: 300 }, () => rollPericia({ ...base, atributoValor: 4, cd: 10 }));
  const umD10 = amostras.every((r) => r.dados.length === 1 && Number.isInteger(r.dados[0]) && r.dados[0] >= 1 && r.dados[0] <= FACES_DO_TESTE);
  ok("9 (rollPericia rola exatamente um d10, entre 1 e 10)", umD10, `${amostras.length} amostras`);
  const faces = new Set(amostras.map((r) => r.dados[0]));
  ok("9b (todas as dez faces aparecem)", faces.size === 10, `faces vistas: ${[...faces].sort((a, b) => a - b).join(",")}`);

  const divergentes = amostras.filter((r) => {
    const eq = resolverPericia({ ...base, atributoValor: 4, cd: 10 }, r.dados);
    return eq.total !== r.total || eq.classificacaoMargem !== r.classificacaoMargem || eq.sucesso !== r.sucesso;
  });
  ok(
    "10 (resolverPericia e rollPericia resolvem IDÊNTICO sobre o mesmo dado)",
    divergentes.length === 0,
    divergentes.length === 0 ? `${amostras.length}/${amostras.length} iguais` : `${divergentes.length} divergência(s)`,
  );
}

// ── Logs antigos: a chave "falha" virou "falha_padrao" ─────────────
{
  ok(
    "11 (lerClassificacaoMargem lê o log antigo e recusa lixo)",
    lerClassificacaoMargem("falha") === "falha_padrao" && lerClassificacaoMargem("sucesso_critico") === "sucesso_critico" && lerClassificacaoMargem("x") === null,
    "falha→falha_padrao",
  );
}

console.log(`\n${passou} ok, ${falhou} falha(s).`);
if (falhou > 0) process.exit(1);
