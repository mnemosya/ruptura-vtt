/** Fila de escritas por token. Uso: npx tsx tests/unit/test-vtt-fila-token.ts */
import { criarFilaDoToken } from "../../src/features/vtt/dominio/filaDoToken";

let passou = 0, falhou = 0;
const ok = (nome: string, cond: boolean) => { if (cond) { passou++; console.log(`ok - ${nome}`); } else { falhou++; console.error(`FALHA - ${nome}`); } };
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Banco de mentira: recusa revisão velha, como as RPCs. */
function banco() {
  const rev = new Map<string, number>([["a", 1], ["b", 1]]);
  return async (id: string, esperada: number, ms = 5) => {
    await espera(ms);
    if (rev.get(id) !== esperada) return { ok: false as const };
    rev.set(id, esperada + 1);
    return { ok: true as const, revision: esperada + 1 };
  };
}

(async () => {
  {
    const escrever = banco();
    const r = await Promise.all([escrever("a", 1, 10), escrever("a", 1, 12)]);
    ok("sem fila, o segundo gesto seguido é recusado (o erro que aparecia)", r[0].ok && !r[1].ok);
  }
  {
    const fila = criarFilaDoToken(), feito: string[] = [];
    void fila.enfileirar(["a"], async () => { await espera(15); feito.push("a"); });
    void fila.enfileirar(["b"], async () => { await espera(5); throw new Error("recusado"); }).catch(() => feito.push("b"));
    await fila.assentar();
    ok("assentar espera todos os movimentos em curso, até o recusado", feito.includes("a") && feito.includes("b"));
    await fila.assentar();
    ok("assentar com a fila vazia não prende", !fila.pendente("a"));
  }
  {
    const escrever = banco(), fila = criarFilaDoToken();
    const gesto = () => fila.enfileirar(["a"], async () => {
      const r = await escrever("a", fila.revisao("a", 1));
      if (r.ok) fila.confirmarRevisao("a", r.revision);
      return r;
    });
    const r = await Promise.all([gesto(), gesto(), gesto(), gesto()]);
    ok("com fila, quatro gestos seguidos passam com a tela ainda na revisão 1", r.every((x) => x.ok));
    ok("fila esvazia", !fila.pendente("a"));
  }
  {
    const fila = criarFilaDoToken(), ordem: string[] = [];
    await Promise.all([
      fila.enfileirar(["a"], async () => { await espera(20); ordem.push("a"); }),
      fila.enfileirar(["b"], async () => { ordem.push("b"); }),
      fila.enfileirar(["a", "b"], async () => { ordem.push("grupo"); }),
    ]);
    ok("tokens diferentes não se esperam; o grupo espera os dois", ordem.join() === "b,a,grupo");
  }
  {
    const fila = criarFilaDoToken();
    const ruim = fila.enfileirar(["a"], async () => { fila.confirmarLugar("a", { q: 1, r: 1 }); throw new Error("rede"); }).catch(() => "caiu");
    const lugar = await fila.enfileirar(["a"], async () => fila.lugar("a"));
    ok("falha de rede não trava a fila, e o seguinte sabe onde o token ficou", (await ruim) === "caiu" && lugar?.q === 1);
    await espera(0);
    ok("lugar some quando a fila esvazia", fila.lugar("a") === null);
  }
  console.log(`\n${passou} ok, ${falhou} falha(s).`);
  process.exit(falhou ? 1 : 0);
})();
