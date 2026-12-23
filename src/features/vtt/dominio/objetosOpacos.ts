/**
 * Objeto que bloqueia a visão: a borda dele, como `visao.ts` espera. O próprio
 * objeto continua à vista; some o que está atrás.
 */

import { hexParaPixel, type Hex } from "@/lib/vtt/hex";
import { eixoDoGrupo, gruposContiguos, type CelulaObjeto } from "../mapa/segmentosObjeto";
import { type P, type Segmento } from "./visao";

const RAIZ3 = Math.sqrt(3);
/** Meia largura do desenho de um objeto comprido: ele não enche a célula. */
const MEIA_LARGURA = 0.42 * RAIZ3;

const horario = (c: P[]): P[] => c.reduce((s, p, i) => { const q = c[(i + 1) % c.length]; return s + p.x * q.y - q.x * p.y; }, 0) < 0 ? c.reverse() : c;
const hexagono = (h: Hex): P[] => {
  const c = hexParaPixel(h, 1);
  return horario(Array.from({ length: 6 }, (_, i) => ({ x: c.x + Math.cos(Math.PI / 6 + i * Math.PI / 3), y: c.y + Math.sin(Math.PI / 6 + i * Math.PI / 3) })));
};
const chave = (p: P) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)}`;

export function bordaDoObjeto(celulas: readonly CelulaObjeto[], deslocamento: Hex = { q: 0, r: 0 }): Segmento[] {
  const d = hexParaPixel(deslocamento, 1), levar = (p: P): P => ({ x: p.x + d.x, y: p.y + d.y });
  return gruposContiguos(celulas).flatMap((grupo) => {
    const eixo = eixoDoGrupo(grupo)?.map((h) => levar(hexParaPixel(h, 1)));
    if (eixo?.length === 2) {
      const [a, b] = eixo, l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l * MEIA_LARGURA, uy = (b.y - a.y) / l * MEIA_LARGURA;
      // Sem trecho guardado, o eixo vai de centro a centro: o desenho passa meia célula de cada lado.
      const s = grupo.every((h) => h.segmento) ? 0 : 1;
      const c = horario([
        { x: a.x - ux * s - uy, y: a.y - uy * s + ux }, { x: b.x + ux * s - uy, y: b.y + uy * s + ux },
        { x: b.x + ux * s + uy, y: b.y + uy * s - ux }, { x: a.x - ux * s + uy, y: a.y - uy * s - ux },
      ]);
      const bloco = [c];
      return c.map((p, i) => ({ a: p, b: c[(i + 1) % 4], bloco }));
    }
    // Forma torta: a borda das células juntas, sem os lados de dentro.
    const bloco = grupo.map((h) => hexagono(h).map(levar)), lados = bloco.flatMap((h) => h.map((a, i) => ({ a, b: h[(i + 1) % 6], bloco })));
    const vistos = new Set(lados.map((s) => `${chave(s.a)}>${chave(s.b)}`));
    return lados.filter((s) => !vistos.has(`${chave(s.b)}>${chave(s.a)}`));
  });
}
