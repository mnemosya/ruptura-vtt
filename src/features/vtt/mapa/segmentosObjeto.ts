import { hexDistancia, hexKey, hexLinha, hexParaPixel, pixelParaHex, pixelParaHexExato, type Hex } from "@/lib/vtt/hex";

export interface CelulaObjeto extends Hex {
  /** Pontas do trecho visível nesta célula, relativas ao seu centro. */
  segmento?: [number, number, number, number];
}

export function linhaDoObjeto(inicio: Hex, destino: Hex, ponta: Hex): CelulaObjeto[] {
  if (hexDistancia(inicio, destino) >= 64) return [];
  const linha = hexLinha(inicio, destino);
  const n = linha.length - 1;
  return linha.map((h, i) => {
    const a = n ? Math.max(0, i - 0.5) / n : 0;
    const b = n ? Math.min(n, i + 0.5) / n : 1;
    const dq = ponta.q - inicio.q;
    const dr = ponta.r - inicio.r;
    return { ...h, segmento: [
      inicio.q - h.q + a * dq, inicio.r - h.r + a * dr,
      inicio.q - h.q + b * dq, inicio.r - h.r + b * dr,
    ] };
  });
}

export function gruposContiguos(celulas: readonly CelulaObjeto[]): CelulaObjeto[][] {
  const restantes = new Map(celulas.map(h => [hexKey(h), h]));
  const grupos: CelulaObjeto[][] = [];
  for (const inicio of celulas) {
    if (!restantes.delete(hexKey(inicio))) continue;
    const grupo = [inicio];
    for (const h of grupo) {
      for (const [q,r] of [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]) {
        const chave = hexKey({ q: h.q+q, r: h.r+r });
        const vizinho = restantes.get(chave);
        if (vizinho) { grupo.push(vizinho); restantes.delete(chave); }
      }
    }
    grupos.push(grupo);
  }
  return grupos;
}

/** Recupera o eixo sem depender da ordem em que o banco devolve as células. */
export function eixoDoGrupo(grupo: CelulaObjeto[]): Hex[] | null {
  const preciso = grupo.every(h => h.segmento);
  if (!preciso && grupo.length < 3) return null;
  const pontos = grupo.flatMap(h => {
    if (!preciso || !h.segmento) return [hexParaPixel(h, 1)];
    const [a,b,c,d] = h.segmento;
    return [hexParaPixel({q:h.q+a,r:h.r+b},1), hexParaPixel({q:h.q+c,r:h.r+d},1)];
  });
  const x = pontos.reduce((s,p) => s+p.x,0)/pontos.length;
  const y = pontos.reduce((s,p) => s+p.y,0)/pontos.length;
  let xx = 0, yy = 0, xy = 0;
  for (const p of pontos) {
    xx += (p.x-x)**2; yy += (p.y-y)**2; xy += (p.x-x)*(p.y-y);
  }
  const angulo = Math.atan2(2*xy,xx-yy)/2;
  const dx = Math.cos(angulo), dy = Math.sin(angulo);
  let minimo = Infinity, maximo = -Infinity;
  for (const p of pontos) {
    // Um arrasto reto em hexágonos alternados pode desviar até um raio.
    if (Math.abs((p.x-x)*dy-(p.y-y)*dx) > (preciso ? 0.00001 : 1.00001)) return null;
    const t = (p.x-x)*dx+(p.y-y)*dy;
    minimo = Math.min(minimo,t); maximo = Math.max(maximo,t);
  }
  if (maximo-minimo < 0.00001) return [grupo[0]];
  // Objetos antigos com uma curva curta conservam o desenho original.
  if (!preciso && maximo-minimo < 3.45) return null;
  return [minimo,maximo].map(t => pixelParaHexExato(x+t*dx,y+t*dy,1));
}

/** Uma volta de 60° permuta os eixos do hexágono sem arredondar a pegada. */
export function girarAxial(p: Hex, passos: number): Hex {
  let { q, r } = p;
  for (let i = 0; i < (passos % 6 + 6) % 6; i++) [q, r] = [-r, q + r];
  return { q, r };
}

export function centroObjeto(celulas: readonly Hex[]): Hex {
  return {
    q: celulas.reduce((s,c) => s+c.q,0) / celulas.length,
    r: celulas.reduce((s,c) => s+c.r,0) / celulas.length,
  };
}

export function girarObjeto(celulas: readonly CelulaObjeto[], deslocamento: Hex, passos: number) {
  const centro = centroObjeto(celulas);
  const girado = girarAxial(centro, passos);
  const total = { q: centro.q - girado.q + deslocamento.q, r: centro.r - girado.r + deslocamento.r };
  const p = hexParaPixel(total, 1);
  const base = pixelParaHex(p.x,p.y,1);
  return {
    deslocamento: { q: total.q-base.q, r: total.r-base.r },
    celulas: celulas.map(c => {
      const h = girarAxial(c, passos);
      return { ...c, q: h.q + base.q, r: h.r + base.r };
    }),
  };
}
