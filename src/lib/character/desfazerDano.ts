/**
 * Desfazer e reaplicar o dano de um ataque.
 *
 * Ao aplicar, guarda-se só o que o dano MUDOU na ficha (PV, desgaste de
 * proteção, Ímpeto gasto, Colapso). Desfazer reverte essas mudanças sobre
 * a ficha de AGORA: o que aconteceu depois do dano continua valendo.
 */

type Passo = string | { id: string };
export interface MudancaFicha { caminho: Passo[]; antes?: unknown; depois?: unknown }

type Obj = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const listaComId = (v: unknown): v is (Obj & { id: string })[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => ehObjeto(x) && typeof x.id === "string") && new Set(v.map((x) => (x as { id: string }).id)).size === v.length;

function iguais(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => iguais(x, b[i]));
  if (!ehObjeto(a) || !ehObjeto(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => iguais(a[k], b[k]));
}

/** As mudanças de `antes` para `depois`, folha por folha. */
export function mudancasDaFicha(antes: unknown, depois: unknown, caminho: Passo[] = []): MudancaFicha[] {
  if (iguais(antes, depois)) return [];
  if (ehObjeto(antes) && ehObjeto(depois)) {
    return [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
      .filter((k) => !(caminho[0] === "metadados" && k === "atualizado_em"))
      .flatMap((k) => mudancasDaFicha(antes[k], depois[k], [...caminho, k]));
  }
  // Mesmos itens nos dois lados: desce em cada um pelo id, que não muda se o inventário for reordenado.
  if (listaComId(antes) && listaComId(depois) && antes.length === depois.length && antes.every((x) => depois.some((y) => y.id === x.id))) {
    return antes.flatMap((x) => mudancasDaFicha(x, depois.find((y) => y.id === x.id), [...caminho, { id: x.id }]));
  }
  return [{ caminho, antes, depois }];
}

/** Aplica as mudanças de volta (`desfazer`) ou de novo (`refazer`) na ficha atual. */
export function reverterMudancas<T>(ficha: T, mudancas: readonly MudancaFicha[], sentido: "desfazer" | "refazer"): T {
  const nova = structuredClone(ficha);
  for (const m of mudancas) {
    const de = sentido === "desfazer" ? m.depois : m.antes;
    const para = sentido === "desfazer" ? m.antes : m.depois;
    let pai: unknown = nova;
    for (const passo of m.caminho.slice(0, -1)) pai = descer(pai, passo);
    const ultimo = m.caminho[m.caminho.length - 1];
    if (typeof ultimo !== "string" || !ehObjeto(pai)) continue;
    const atual = pai[ultimo];
    if (typeof de === "number" && typeof para === "number" && typeof atual === "number") {
      // Soma a diferença, sem passar do valor que havia nem ficar negativo.
      const delta = para - de;
      pai[ultimo] = delta > 0 ? Math.min(atual + delta, Math.max(atual, para)) : Math.max(atual + delta, Math.min(atual, para, 0));
    } else if (iguais(atual, de)) {
      if (para === undefined) delete pai[ultimo];
      else pai[ultimo] = structuredClone(para);
    }
  }
  return nova;
}

function descer(pai: unknown, passo: Passo): unknown {
  if (typeof passo === "string") return ehObjeto(pai) ? pai[passo] : undefined;
  return Array.isArray(pai) ? pai.find((x) => ehObjeto(x) && x.id === passo.id) : undefined;
}
