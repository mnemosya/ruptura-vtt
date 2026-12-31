/** O desvio da Trajetória Serpentina: quem pode desviar, o que cada destino recebe e o arco no mapa. */

import { damageDice } from "@/lib/character/attack";
import type { DadoExtra } from "./troca";

/** `disparos` que acertaram `de` e seguem para `para`. */
export interface Desvio { de: string; para: string; disparos: number }
/** Quem foi atingido e ainda pode mandar os disparos adiante. */
export interface Origem { tokenId: string; disparos: number }

/** Uma vaga por disparo; nas armas que não repartem a Rajada, uma por criatura atingida. */
export function vagasDoDesvio(origens: readonly Origem[], reparte: boolean): { de: string; disparos: number; nome: string }[] {
  let n = 0;
  return origens.flatMap((o) => {
    const um = n + 1;
    n += o.disparos;
    return reparte ? Array.from({ length: o.disparos }, (_, i) => ({ de: o.tokenId, disparos: 1, nome: String(um + i) })) : [{ de: o.tokenId, disparos: o.disparos, nome: o.disparos > 1 ? `${um} a ${n}` : String(um) }];
  });
}

export interface Vaga { de: string; disparos: number; nome: string; para: string | null }
/** Os desvios já decididos, cada disparo com o número que tem no mapa. */
export function vagasDecididas(alvos: readonly { alvo: { tokenId: string }; disparos: number; segue: readonly { tokenId: string; disparos: number }[] | null }[], reparte: boolean): Vaga[] {
  const origens = alvos.filter((a) => a.segue), filas = new Map(origens.map((a) => [a.alvo.tokenId, a.segue!.flatMap((s) => (reparte ? Array.from({ length: s.disparos }, () => s.tokenId) : [s.tokenId]))]));
  return vagasDoDesvio(origens.map((a) => ({ tokenId: a.alvo.tokenId, disparos: a.disparos })), reparte).map((v) => ({ ...v, para: filas.get(v.de)!.shift() ?? null }));
}
/** "do disparo 2", "dos disparos 1 e 3"; com um disparo só no ataque, não há número a dizer. */
export function quaisDisparos(vagas: readonly Vaga[], para: string): string | null {
  const l = vagas.filter((v) => v.para === para);
  return !l.length || vagas.reduce((s, v) => s + v.disparos, 0) < 2 ? null : `${l.length > 1 || l[0].disparos > 1 ? "dos disparos" : "do disparo"} ${l.map((v) => v.nome).join(", ").replace(/, (?=[^,]*$)/, " e ")}`;
}

/** Os disparos do mesmo par viram um só pedido. */
export const juntarDesvios = (l: readonly Desvio[]): Desvio[] => l.reduce<Desvio[]>((fim, x) => {
  const ja = fim.find((y) => y.de === x.de && y.para === x.para);
  return ja ? fim.map((y) => (y === ja ? { ...y, disparos: y.disparos + x.disparos } : y)) : [...fim, { ...x }];
}, []);

/** O que há de errado no pedido, ou `null`. Alcance e controle quem confere é o servidor. */
export function erroNosDesvios(origens: readonly Origem[], reparte: boolean, desvios: readonly Desvio[]): string | null {
  for (const d of desvios) {
    if (d.para === d.de || !origens.some((o) => o.tokenId === d.de) || !Number.isInteger(d.disparos) || d.disparos < 1) return "Desvio inválido.";
  }
  for (const o of origens) {
    const dele = desvios.filter((d) => d.de === o.tokenId), soma = dele.reduce((s, d) => s + d.disparos, 0);
    if (soma > o.disparos) return "Há mais desvios que disparos.";
    if (!reparte && dele.length && (dele.length > 1 || soma !== o.disparos)) return "Com esta arma, os disparos desviam juntos.";
  }
  return null;
}

/** Cada destino uma vez só, com tudo o que chega nele. */
export function porDestino(desvios: readonly Desvio[]): { para: string; disparos: number; origens: Origem[] }[] {
  const fim = new Map<string, { para: string; disparos: number; origens: Origem[] }>();
  for (const d of juntarDesvios(desvios)) {
    const x = fim.get(d.para) ?? { para: d.para, disparos: 0, origens: [] };
    x.disparos += d.disparos; x.origens.push({ tokenId: d.de, disparos: d.disparos });
    fim.set(d.para, x);
  }
  return [...fim.values()];
}

export const DESVIO_NO_DANO = "Desvio";
/** O desvio em quem o tiro já acertou: metade do dano dele, somada ao golpe. */
export function extraDoDesvio(formula: string | null | undefined): DadoExtra | null {
  const d = damageDice(formula, false), fixo = /^\s*\d+\s*$/.test(formula ?? "") ? Number(formula) : null;
  return d ? { nome: DESVIO_NO_DANO, sinal: 1, n: d.quantidade, lados: d.lados, mod: d.mod, efeitoId: null, metade: true } : fixo ? { nome: DESVIO_NO_DANO, sinal: 1, n: 0, mod: fixo, efeitoId: null, metade: true } : null;
}

// ── O arco ──────────────────────────────────────────────────────────

type P = readonly [number, number];
export interface Ponta { x: number; y: number; /** O raio do token, em pixels. */ raio: number; /** Para onde olha, em graus na tela; sem ele, a ponta não precisa parar antes da seta. */ graus?: number }
export interface Arco { /** O traço cheio, com a ponta. */ cheio: string; /** Só a linha, para a prévia tracejada. */ fio: string; /** Quanto vale `fio` em traços inteiros, para `pathLength`. */ conta: number; /** Onde o arco nasce: o número do disparo. */ inicio: { x: number; y: number }; /** Logo adiante, quando outro número já está no começo. */ adiante: { x: number; y: number }; /** O ponto mais aberto. */ topo: { x: number; y: number } }
/** As medidas da prancheta, com o token de 26,3 px de raio. */
const RAIO_DA_PRANCHETA = 26.3, SAI = 29, CHEGA = 34, FOLGA = 40;
/** Encostados, o traço sai de dentro de um e a ponta entra no outro: o vão entre eles não diz de quem é. */
const DENTRO = { sai: 18, chega: 17, folga: 20 };
const f = (n: number) => n.toFixed(2);
const preso = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Um arco de círculo de um centro ao outro, aparado nos dois anéis: a curvatura é a mesma do
 * começo ao fim. O traço engrossa até a ponta, e a ponta faz parte dele.
 * `metros`: a distância de verdade, que diz o quanto ele abre. `lado`: 1 ou -1.
 */
export function arcoDoDesvio(a: Ponta, b: Ponta, metros: number, lado: 1 | -1): Arco | null {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), ea = a.raio / RAIO_DA_PRANCHETA, eb = b.raio / RAIO_DA_PRANCHETA, k = preso(Math.min(ea, eb), 0.55, 1.5);
  if (d < 1) return null;
  const colados = d - a.raio - b.raio < 26 * k, SAI_ = colados ? DENTRO.sai : SAI, CHEGA_ = colados ? DENTRO.chega : CHEGA, FOLGA_ = colados ? DENTRO.folga : FOLGA;
  const sobra = (g: number) => { const m = (g * Math.PI) / 180, raio = d / 2 / Math.sin(m), corda = (c: number) => 2 * Math.asin(Math.min(1, c / 2 / raio)); return (2 * m - corda(SAI_ * ea) - corda(CHEGA_ * eb)) * raio; };
  let graus = preso(58 - 6 * metros, 28, 50);
  while (graus < 110 && sobra(graus) < 42 * k) graus += 3;
  const abre = (graus * Math.PI) / 180, R = d / 2 / Math.sin(abre), h = R * Math.cos(abre);
  const cx = (a.x + b.x) / 2 + (dy / d) * h * lado, cy = (a.y + b.y) / 2 - (dx / d) * h * lado;
  const a0 = Math.atan2(a.y - cy, a.x - cx), giro = -lado, ang = (corda: number) => 2 * Math.asin(Math.min(1, corda / 2 / R));
  const em = (t: number, fora = 0): P => { const x = a0 + giro * t; return [cx + Math.cos(x) * (R + fora), cy + Math.sin(x) * (R + fora)]; };
  const pt = (q: P) => `${f(q[0])} ${f(q[1])}`;
  // Chegando de frente para a seta do olhar, a ponta para antes dela.
  const w = em(2 * abre - ang(CHEGA_ * eb)), giroDoOlhar = b.graus === undefined ? Math.PI : Math.atan2(w[1] - b.y, w[0] - b.x) - (b.graus * Math.PI) / 180;
  const olhar = Math.abs(Math.atan2(Math.sin(giroDoOlhar), Math.cos(giroDoOlhar)));
  const ini = ang(SAI_ * ea), fim = 2 * abre - ang((!colados && olhar < 0.26 ? CHEGA + 9 : CHEGA_) * eb);
  // Um em cima do outro: não sobra lugar para o traço e a ponta.
  if ((fim - ini) * R < 16 * k) return null;
  const pesc = fim - (9.5 * k) / R, asa = fim - (12.5 * k) / R, meio = (ini + pesc) / 2, v = giro > 0 ? 1 : 0;
  const raioDe = ([p, q, r]: readonly [P, P, P]) => { const l = (x: P, y: P) => Math.hypot(x[0] - y[0], x[1] - y[1]), area = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])); return (l(p, q) * l(q, r) * l(p, r)) / (2 * Math.max(area, 1e-6)); };
  const borda = (o: number) => [em(ini, o * 0.6 * k), em(meio, o * k), em(pesc, o * 1.4 * k)] as const, F = borda(1), D = borda(-1), rf = f(raioDe(F)), rd = f(raioDe(D));
  const i2 = ang(FOLGA_ * ea), f2 = 2 * abre - ang(FOLGA_ * eb), n = Math.max(2, Math.round((R * (f2 - i2) + 6) / 8)), q = em(ini), s = em(ini + 21 / R), c = em(abre);
  return {
    cheio: `M${pt(F[0])}A${rf} ${rf} 0 0 ${v} ${pt(F[2])}L${pt(em(asa, 5.4 * k))}Q${pt(em(fim - (5 * k) / R, 2.2 * k))} ${pt(em(fim))}Q${pt(em(fim - (5 * k) / R, -2.2 * k))} ${pt(em(asa, -5.4 * k))}L${pt(D[2])}A${rd} ${rd} 0 0 ${1 - v} ${pt(D[0])}Z`,
    fio: f2 > i2 ? `M${pt(em(i2))}A${f(R)} ${f(R)} 0 0 ${v} ${pt(em(f2))}` : "", conta: n * 8 - 6, inicio: { x: q[0], y: q[1] }, adiante: { x: s[0], y: s[1] }, topo: { x: c[0], y: c[1] },
  };
}
/** O tamanho do número, em pixels: dois começos mais perto que isto se encostam. */
export const NUMERO = 19;
/**
 * O arco pelo lado mais vazio: longe dos outros tokens, dos arcos já feitos e, antes de tudo, sem
 * nascer em cima de outro número. `antes`: o lado do outro disparo do mesmo par; este vai pelo oposto.
 */
export function arcoLivre(a: Ponta, b: Ponta, metros: number, outros: readonly Ponta[], feitos: readonly Arco[], antes?: 1 | -1): (Arco & { lado: 1 | -1 }) | null {
  const de = (lado: 1 | -1) => { const x = arcoDoDesvio(a, b, metros, lado); return x && { ...x, lado }; };
  if (antes) return de(antes === 1 ? -1 : 1);
  const x = de(-1), y = de(1), perto = Math.min(a.raio, b.raio), ate = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
  if (!x || !y) return x ?? y;
  const vazio = (q: Arco) => Math.min(perto * 2, ...outros.map((o) => ate(o, q.topo) - o.raio + perto), ...feitos.map((o) => ate(o.topo, q.topo))) - 50 * Math.max(0, ...feitos.map((o) => NUMERO - ate(o.inicio, q.inicio)));
  return vazio(y) > vazio(x) + 1 ? y : x;
}
