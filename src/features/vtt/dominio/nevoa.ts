/**
 * Fumaça e névoa: até onde se espalham e quanto deixam ver. Geometria pura,
 * no mesmo plano de `visao.ts` (mundo com raio 1, 1 m = √3).
 *
 * As duas param em parede, porta fechada e vidro. O mapa continua à vista;
 * quem some são os tokens. Na fumaça só se enxerga o que está bem perto; na
 * névoa a vista acaba depois de alguns metros, contando só o trecho que passa
 * por dentro dela.
 */

import { type RegiaoArea } from "./areaEfeito";
import { type P, type Segmento, type Caixa, dentroDoPoligono, poligonoVisivel, seVe } from "./visao";

const RAIZ3 = Math.sqrt(3);
/** Em volta de quem está na fumaça, 1,5 m continuam limpos. */
export const VAO_NA_FUMACA_M = 1.5;
/** O disco do token na tela é um pouco menor que o espaço que ele ocupa. */
const DISCO = 0.84;

export interface Nuvem {
  /** Juntas, cobrem o que o efeito ocupa de verdade. Uma só, a não ser em forma torta. */
  partes: P[][];
  /** De onde cada parte se espalha. */
  origens: P[];
}

const meio = (c: readonly P[]): P => ({ x: c.reduce((s, p) => s + p.x, 0) / c.length, y: c.reduce((s, p) => s + p.y, 0) / c.length });
const lados = (c: readonly P[]): Segmento[] => c.map((a, i) => ({ a, b: c[(i + 1) % c.length] }));
const crescer = (c: readonly P[], o: P, folga: number): P[] => c.map((p) => {
  const l = Math.hypot(p.x - o.x, p.y - o.y) || 1, k = Math.max(0.05, 1 + folga / l);
  return { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k };
});

/** Os pedaços da forma, sem parede nenhuma, e de onde cada um se espalha. `folga` em unidades do mundo. */
export function formaDaRegiao(regiao: RegiaoArea, folga = 0): { origem: P; contorno: P[] }[] {
  switch (regiao.forma) {
    case "disco": {
      const r = Math.max(0.05, regiao.raio + folga);
      return [{ origem: regiao.centro, contorno: Array.from({ length: 96 }, (_, i) => ({ x: regiao.centro.x + Math.cos(i * Math.PI / 48) * r, y: regiao.centro.y + Math.sin(i * Math.PI / 48) * r })) }];
    }
    case "setor": {
      const { centro: c, direcaoRad: t, meiaAberturaRad: m } = regiao, r = Math.max(0.05, regiao.raio + folga);
      const arco = Array.from({ length: 17 }, (_, i) => { const u = t - m + (i * 2 * m) / 16; return { x: c.x + Math.cos(u) * r, y: c.y + Math.sin(u) * r }; });
      return [{ origem: { x: c.x + Math.cos(t) * r * 0.6, y: c.y + Math.sin(t) * r * 0.6 }, contorno: [c, ...arco] }];
    }
    case "poligono":
      if (regiao.pecas.length <= 1) return [{ origem: meio(regiao.contorno), contorno: crescer(regiao.contorno, meio(regiao.contorno), folga) }];
      return regiao.pecas.map((c) => ({ origem: meio(c), contorno: crescer(c, meio(c), folga) }));
    case "corredor":
      return regiao.pecas.map((c) => ({ origem: meio(c), contorno: crescer(c, meio(c), folga) }));
    case "segmento": {
      const dx = regiao.b.x - regiao.a.x, dy = regiao.b.y - regiao.a.y, l = Math.hypot(dx, dy) || 1, k = Math.max(0.05, RAIZ3 / 2 + folga), nx = -dy / l * k, ny = dx / l * k;
      const c = [{ x: regiao.a.x + nx, y: regiao.a.y + ny }, { x: regiao.b.x + nx, y: regiao.b.y + ny }, { x: regiao.b.x - nx, y: regiao.b.y - ny }, { x: regiao.a.x - nx, y: regiao.a.y - ny }];
      return [{ origem: meio(c), contorno: c }];
    }
  }
}

export const caixaDe = (contornos: readonly (readonly P[])[], folga = 0): Caixa => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contornos) for (const p of c) { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  return { minX: minX - folga, minY: minY - folga, maxX: maxX + folga, maxY: maxY + folga };
};
const pertoDaCaixa = (s: Segmento, c: Caixa) =>
  Math.max(s.a.x, s.b.x) >= c.minX && Math.min(s.a.x, s.b.x) <= c.maxX && Math.max(s.a.y, s.b.y) >= c.minY && Math.min(s.a.y, s.b.y) <= c.maxY;

/** O espaço que o efeito ocupa, já parado nas paredes. */
export function nuvemDaRegiao(regiao: RegiaoArea, paredes: readonly Segmento[], folga = 0): Nuvem {
  const formas = formaDaRegiao(regiao, folga);
  // Forma torta: vai de pedaço em pedaço a partir do meio, sem atravessar parede.
  let alcancadas = formas;
  if (formas.length > 1) {
    const c = meio(formas.map((f) => f.origem)), longe = (f: { origem: P }) => Math.hypot(f.origem.x - c.x, f.origem.y - c.y);
    const fila = [formas.reduce((a, b) => longe(b) < longe(a) ? b : a)], resto = new Set(formas);
    resto.delete(fila[0]);
    for (const f of fila) for (const g of [...resto]) if (seVe(f.origem, g.origem, paredes)) { resto.delete(g); fila.push(g); }
    alcancadas = fila;
  }
  const partes: P[][] = [], origens: P[] = [];
  for (const { origem, contorno } of alcancadas) {
    const caixa = caixaDe([contorno], 0.5), perto = paredes.filter((s) => pertoDaCaixa(s, caixa));
    const parte = perto.length ? poligonoVisivel(origem, [...perto, ...lados(contorno)], caixa) : contorno;
    if (parte.length > 2) { partes.push(parte); origens.push(origem); }
  }
  return { partes, origens };
}

export const dentroDaNuvem = (p: P, n: Nuvem) => n.partes.some((c) => dentroDoPoligono(p, c));

/** Um nevoeiro e até quantos metros se enxerga nele. */
export interface Banco {
  alcanceM: number;
  /** `null`: a cena inteira, menos o que está a coberto. */
  nuvem: Nuvem | null;
  /** Só na cena inteira: cada sala é uma lista de contornos (o de fora e os furos). */
  cobertas?: readonly (readonly (readonly P[])[])[];
}

/** Trechos da reta que passam por dentro dos contornos (par-ímpar), em distância da origem. */
function trechosDentro(o: P, dx: number, dy: number, contornos: readonly (readonly P[])[]): [number, number][] {
  const ts: number[] = [];
  let dentro = false;
  for (const c of contornos) {
    if (dentroDoPoligono(o, c)) dentro = !dentro;
    for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
      const a = c[j], b = c[i], ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const fx = a.x - o.x, fy = a.y - o.y, t = (fx * ey - fy * ex) / den, u = (fx * dy - fy * dx) / den;
      if (t > 1e-6 && u >= 0 && u < 1) ts.push(t);
    }
  }
  ts.sort((a, b) => a - b);
  if (dentro) ts.unshift(0);
  const out: [number, number][] = [];
  for (let i = 0; i < ts.length; i += 2) out.push([ts[i], ts[i + 1] ?? Infinity]);
  return out;
}

const semCobertas = (o: P, dx: number, dy: number, cobertas: Banco["cobertas"]): [number, number][] => {
  const dentro = (cobertas ?? []).flatMap((s) => trechosDentro(o, dx, dy, s)).sort((a, b) => a[0] - b[0]), out: [number, number][] = [];
  let de = 0;
  for (const [a, b] of dentro) { if (a > de) out.push([de, a]); de = Math.max(de, b); }
  if (de < Infinity) out.push([de, Infinity]);
  return out;
};

/** Até onde a vista vai nesta direção antes de a névoa fechar. Fora dela a vista não gasta. */
export function alcanceNaNevoa(o: P, dx: number, dy: number, bancos: readonly Banco[]): number {
  if (!bancos.length) return Infinity;
  const linhas = bancos.map((b) => ({
    gasto: 1 / (b.alcanceM * RAIZ3),
    trechos: b.nuvem ? b.nuvem.partes.flatMap((c) => trechosDentro(o, dx, dy, [c])) : semCobertas(o, dx, dy, b.cobertas),
  }));
  const cortes = [...new Set([0, ...linhas.flatMap((l) => l.trechos.flat())])].sort((a, b) => a - b);
  let gasto = 0;
  for (let i = 0; i < cortes.length; i++) {
    const de = cortes[i], ate = cortes[i + 1] ?? Infinity;
    if (de === Infinity) break;
    const m = ate === Infinity ? de + 1 : (de + ate) / 2;
    // Onde duas névoas se encontram, vale a mais fechada.
    const ritmo = Math.max(0, ...linhas.filter((l) => l.trechos.some(([a, b]) => m > a && m < b)).map((l) => l.gasto));
    if (!ritmo) continue;
    if (gasto + ritmo * (ate - de) >= 1) return de + (1 - gasto) / ritmo;
    gasto += ritmo * (ate - de);
  }
  return Infinity;
}

/** `alvo` cai dentro do que a névoa deixa ver de `o`? */
export function alcancaNaNevoa(o: P, alvo: P, bancos: readonly Banco[]): boolean {
  const d = Math.hypot(alvo.x - o.x, alvo.y - o.y);
  return d < 1e-6 || !bancos.length || d <= alcanceNaNevoa(o, (alvo.x - o.x) / d, (alvo.y - o.y) / d, bancos);
}

export interface Olhar {
  de: P;
  /** Fumaças que tapam a vista desta fonte. */
  fumacas: readonly Nuvem[];
  bancos: readonly Banco[];
}

/** 2: o token inteiro. 1: só a parte à vista. 0: não aparece. */
export type QuantoSeVe = 0 | 1 | 2;

/** Quanto se vê de um token, sem contar parede (quem chama já conferiu com `seVe`). */
export function quantoSeVe({ de, fumacas, bancos }: Olhar, centro: P, raioM: number): QuantoSeVe {
  const d = Math.hypot(centro.x - de.x, centro.y - de.y), r = raioM * DISCO * RAIZ3;
  if (d < 1e-6) return 2;
  const dx = (centro.x - de.x) / d, dy = (centro.y - de.y) / d;
  let modo: QuantoSeVe = 2;
  if (fumacas.some((n) => n.partes.some((c) => trechosDentro(de, dx, dy, [c]).some(([a]) => a < d)))) {
    const vao = VAO_NA_FUMACA_M * RAIZ3;
    modo = d + r <= vao ? 2 : d - r < vao ? 1 : 0;
  }
  if (!modo || !bancos.length) return modo;
  const L = alcanceNaNevoa(de, dx, dy, bancos);
  return d + r <= L ? modo : d - r < L ? 1 : 0;
}

/** O que uma fonte vê do chão para cima: o pedaço livre de fumaça e névoa, e o vão em volta dela. */
export function vistaDaFonte({ de, fumacas, bancos }: Olhar, segmentos: readonly Segmento[], caixa: Caixa): P[][] {
  const teto = bancos.length ? (dx: number, dy: number) => alcanceNaNevoa(de, dx, dy, bancos) : undefined;
  if (!fumacas.length) return [poligonoVisivel(de, segmentos, caixa, teto)].filter((p) => p.length > 2);
  const r = VAO_NA_FUMACA_M * RAIZ3, roda = Array.from({ length: 48 }, (_, i) => ({ x: de.x + Math.cos(i * Math.PI / 24) * r, y: de.y + Math.sin(i * Math.PI / 24) * r }));
  const vao = poligonoVisivel(de, [...segmentos, ...lados(roda)], caixa, teto);
  const longe = fumacas.some((n) => dentroDaNuvem(de, n)) ? []
    : poligonoVisivel(de, [...segmentos, ...fumacas.flatMap((n) => n.partes.flatMap(lados))], caixa, teto);
  return [longe, vao].filter((p) => p.length > 2);
}
