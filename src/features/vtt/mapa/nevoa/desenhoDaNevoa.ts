/** Da área com efeito ao que o pintor desenha. O mundo de raio 1 vira unidades do mapa (× `tam`). */

import type { EfeitoDeArea } from "../../dominio/atmosfera";
import type { RegiaoArea } from "../../dominio/areaEfeito";
import { caixaDe, formaDaRegiao, nuvemDaRegiao, type Nuvem } from "../../dominio/nevoa";
import type { P, Segmento } from "../../dominio/visao";
import { montarFumaca } from "./rolos";
import type { Pintada } from "./pintorDaNevoa";
import { semente } from "../clima/semente";

const RAIZ3 = Math.sqrt(3);

export interface AreaComEfeito {
  id: string;
  /** No mundo de raio 1. */
  regiao: RegiaoArea;
  /** O que ela ocupa, parada nas paredes. */
  nuvem: Nuvem;
  efeito: EfeitoDeArea;
  escondida: boolean;
}

const curto = (v: unknown) => JSON.stringify(v, (_, x) => typeof x === "number" ? Math.round(x * 100) / 100 : x);

/** Guarda o que já foi montado: só a área ou a parede que mudou refaz. */
export function criarDesenhista(tam: number) {
  const guardadas = new Map<string, Pintada>();
  const ampliar = (cs: readonly (readonly P[])[]) => cs.map((c) => c.map((p) => ({ x: p.x * tam, y: p.y * tam })));
  return (areas: readonly AreaComEfeito[], paredes: readonly Segmento[], resto: (a: AreaComEfeito) => number | null): Pintada[] => {
    const usadas = new Set<string>();
    const out = areas.map((a): Pintada => {
      const c = caixaDe(a.nuvem.partes.length ? a.nuvem.partes : [[{ x: 0, y: 0 }]], 4);
      const perto = paredes.filter((s) => Math.max(s.a.x, s.b.x) >= c.minX && Math.min(s.a.x, s.b.x) <= c.maxX && Math.max(s.a.y, s.b.y) >= c.minY && Math.min(s.a.y, s.b.y) <= c.maxY);
      const fumaca = a.efeito.tipo === "fumaca", chave = `${fumaca ? "f" : "n"}${curto(a.regiao)}${curto(perto.map((s) => [s.a.x, s.a.y, s.b.x, s.b.y]))}`;
      usadas.add(a.id);
      const v = guardadas.get(a.id), numero = semente(a.id) % 97;
      const mesma = v?.chave === chave ? v : null;
      let p: Pintada;
      if (fumaca) {
        p = mesma?.tipo === "fumaca" ? { ...mesma, escondida: a.escondida } : {
          id: a.id, chave, numero, tipo: "fumaca", escondida: a.escondida,
          desenho: montarFumaca({
            raio: a.regiao.forma === "disco" ? a.regiao.raio * tam : null, centro: centroDe(a, tam), area: areaDe(a.regiao) * tam * tam,
            partes: ampliar(a.nuvem.partes), paredes: perto.map((s) => ({ a: { x: s.a.x * tam, y: s.a.y * tam }, b: { x: s.b.x * tam, y: s.b.y * tam } })), semente: numero,
          }),
        };
      } else {
        const comum = { tipo: "nevoa" as const, escondida: a.escondida, resto: resto(a) };
        p = mesma && mesma.tipo !== "fumaca" ? { ...mesma, ...comum } : {
          id: a.id, chave, numero, ...comum, forma: ampliar(formaDaRegiao(a.regiao, -14 / 45 * RAIZ3).map((f) => f.contorno)), corte: ampliar(nuvemDaRegiao(a.regiao, perto, 40 / 45 * RAIZ3).partes),
        };
      }
      guardadas.set(a.id, p);
      return p;
    });
    for (const id of guardadas.keys()) if (!usadas.has(id)) guardadas.delete(id);
    return out;
  };
}

function centroDe({ regiao, nuvem }: AreaComEfeito, tam: number): P {
  const c = regiao.forma === "disco" ? regiao.centro : nuvem.origens.length === 1 ? nuvem.origens[0] : meioDaCaixa(nuvem);
  return { x: c.x * tam, y: c.y * tam };
}
const meioDaCaixa = (n: Nuvem): P => { const c = caixaDe(n.partes.length ? n.partes : [[{ x: 0, y: 0 }]]); return { x: (c.minX + c.maxX) / 2, y: (c.minY + c.maxY) / 2 }; };
function areaDe(r: RegiaoArea): number {
  return formaDaRegiao(r).reduce((s, { contorno: c }) => s + Math.abs(c.reduce((z, p, i) => { const q = c[(i + 1) % c.length]; return z + p.x * q.y - q.x * p.y; }, 0)) / 2, 0);
}
