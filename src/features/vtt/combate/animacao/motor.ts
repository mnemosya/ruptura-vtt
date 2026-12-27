/**
 * Animação de ataque: por onde o golpe passa, quando chega e como cada corpo
 * se mexe. Portado das pranchetas ATD-Juntos e ATE-Defesas. Medidas em metros
 * e tempo em segundos da cena; tudo é função do instante `s`, sem estado.
 */

import type { PM } from "../area";
import type { Parada } from "./relogio";

const T2 = Math.PI * 2;
/** Raio de um token médio, a medida dos efeitos. */
export const RT = (0.82 * 0.92) / Math.sqrt(3);
/** Intervalo entre os disparos de uma Rajada e entre os golpes em alvos diferentes. */
const ENTRE_DISPAROS = 0.075, ENTRE_GOLPES = 0.14;
/** Clarão na boca da arma antes de o tiro correr, e a velocidade dele (m/s). */
const CLARAO = 0.045, VELOCIDADE = 95;
/** O alvo reage pouco antes de o tiro chegar, por mais longe que ele venha. */
const ANTECIPA = 0.0925;
/** A meia-volta que o golpe varre e em quanto tempo. */
const ABERTURA = 1.08;
export const VARRE = 0.11;
/** Onde cada disparo da Rajada pega, de um lado ao outro do alvo. */
const DESVIOS = [-0.36, 0.3, -0.04, 0.44, -0.22, 0.14, -0.48, 0.38, -0.12, 0.22, -0.3, 0.06];
/** Quanto a etiqueta fica e quanto leva para sumir. Na prancheta fica 1,3 s; na mesa, a pessoa ainda tem que achar o token. */
export const ETIQUETA_FICA = 3.5, ETIQUETA_SOME = 0.2;

export const lim = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const sai = (u: number): number => 1 - Math.pow(1 - lim(u, 0, 1), 3);
export const sv = (v: number): number => { const u = lim(v, 0, 1); return u * u * (3 - 2 * u); };
/** Em que ponto a `sv` chega a `y`. */
const quandoSv = (y: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * lim(y, 0, 1)) / 3);
export const mola = (s: number, f: number, d: number): number => (s <= 0 ? 0 : Math.exp(-d * s) * Math.sin(T2 * f * s));
/** Vai em `a` segundos, fica até `b` e volta em `c`. */
export const vai = (s: number, a: number, b: number, c: number): number => (s <= 0 ? 0 : s < b ? sai(s / a) : 1 - sv((s - b) / c));

// ── A cena ──────────────────────────────────────────────────────────

/** `desvia`: alguém entortou o caminho do projétil antes de ele chegar. */
export type Desfecho = "acerta" | "bloqueia" | "erra" | "esquiva" | "apara" | "cobre" | "desvia";
export type Icone = "alvo" | "escudo" | "vento" | "espadas" | "parede";
export interface Rotulo { texto: string; tom: "ruim" | "bom"; icone: Icone; /** O dano, que entra ao lado logo depois da palavra. */ numero?: number }
export interface Corpo { id: string; em: PM; /** Do centro ao contorno do token. */ raio: number }
export interface LinhaDeAtaque {
  /** Quem o golpe encontra: o alvo, ou quem bloqueou por ele. */
  alvo: Corpo;
  fim: Desfecho;
  disparos: number;
  /** Por que lado o tiro passa e para que lado a esquiva sai: 1 é a direita de quem ataca. */
  lado: 1 | -1;
  /** `null` quando quem olha não vê o alvo. */
  rotulo: Rotulo | null;
  /** O caminho dobra aqui antes de chegar ao alvo. */
  quina?: PM | null;
  /** Onde a cobertura parou o golpe e o objeto que leva o tranco. */
  cobertura?: { ponto: PM; objeto: string | null } | null;
  /** O corpo não se mexe: não está mais ali, ou quem olha não o vê. */
  parado?: boolean;
}
export interface CenaDeAtaque {
  id: string;
  golpe: boolean;
  /** `null`: quem olha não pode saber de onde veio. */
  de: Corpo | null;
  linhas: LinhaDeAtaque[];
}

export interface Disparo {
  /** Quando sai, quando chega e, se passou do alvo, quando some. */
  t0: number; t1: number; t2: number;
  /** Do cano ao alvo; com quina, três pontos. */
  ida: PM[];
  /** Onde some, se passou do alvo. */
  alem: PM | null;
}
/** O arco do golpe, em volta de quem ataca. */
export interface Arco { raio: number; abertura: number; /** Segundos até encontrar o que o recebe. */ tc: number; /** Não termina a volta: a outra arma, o escudo ou a cobertura o seguram. */ para: boolean; /** Para que lado o escudo vira. */ escudo: number }
export interface LinhaMontada extends LinhaDeAtaque {
  /** A direção do golpe ao sair e ao chegar, e o lado direito de quem chega. */
  saida: PM; chegada: PM; lateral: PM;
  angulo: number; distancia: number;
  tiros: Disparo[];
  arco: Arco | null;
}
export interface CenaMontada {
  cena: CenaDeAtaque; rt: number; rajada: boolean; linhas: LinhaMontada[];
  /** Quando os corpos já pararam. */ assenta: number;
  /** Quando a última etiqueta sumiu. */ fim: number;
  /** O instante mostrado a quem pediu menos movimento. */ quieto: number;
  /** Onde o quadro para um instante. */ paradas: readonly Parada[];
}

export const mais = (p: PM, d: PM, m: number): PM => ({ x: p.x + d.x * m, y: p.y + d.y * m });
export const entre = (a: PM, b: PM): number => Math.hypot(b.x - a.x, b.y - a.y);
export const rumo = (a: PM, b: PM): PM => { const d = entre(a, b); return d > 1e-6 ? { x: (b.x - a.x) / d, y: (b.y - a.y) / d } : { x: 1, y: 0 }; };
const direita = (u: PM): PM => ({ x: -u.y, y: u.x });
const girar = (u: PM, a: number): PM => ({ x: u.x * Math.cos(a) - u.y * Math.sin(a), y: u.x * Math.sin(a) + u.y * Math.cos(a) });
export const comprimento = (ps: readonly PM[]): number => ps.reduce((n, p, i) => (i ? n + entre(ps[i - 1], p) : 0), 0);

/** O arco: inteiro, curto, ou até encontrar o que o segura. */
function arcoDe(l: LinhaDeAtaque, A: PM, D: number, fi: number): Arco {
  const { alvo: { raio }, fim } = l, abertura = ABERTURA * Math.min(1, 1 / D), livre = { raio: D - raio * 0.38, abertura, tc: 0.055, para: false, escudo: 0 };
  const ate = (th: number) => VARRE * quandoSv((th + abertura) / (2 * abertura));
  if (fim === "apara") return { ...livre, tc: 0.037, para: true };
  if (fim === "erra") return { ...livre, raio: Math.max(raio * 0.4, D - raio * 1.4) };
  if (fim === "bloqueia") {
    // Onde a volta da lâmina encontra o escudo, que se vira para ela.
    const R = livre.raio, E = raio * 1.3, x = (D * D + R * R - E * E) / (2 * D), y = Math.sqrt(Math.max(0, R * R - x * x)), th = Math.max(-abertura * 0.8, -Math.atan2(y, x));
    return { ...livre, tc: ate(th), para: true, escudo: 0.55 * Math.atan2(y, D - x) };
  }
  if (fim === "cobre" && l.cobertura) {
    const p = l.cobertura.ponto, a = Math.atan2(p.y - A.y, p.x - A.x) - fi, th = lim(Math.atan2(Math.sin(a), Math.cos(a)), -abertura * 0.8, abertura * 0.8);
    return { ...livre, raio: Math.max(raio * 0.4, entre(A, p)), tc: ate(th), para: true };
  }
  return livre;
}

/** `ateAParede`: onde o caminho entre dois pontos bate numa parede; sem parede, o segundo ponto. */
export function montarCena(cena: CenaDeAtaque, { rt = RT, ateAParede = (_: PM, p: PM) => p }: { rt?: number; ateAParede?: (de: PM, ate: PM) => PM } = {}): CenaMontada {
  const { golpe, de } = cena, rajada = !golpe && cena.linhas.reduce((n, l) => n + l.disparos, 0) > 1;
  let quantos = 0;
  const linhas = cena.linhas.map((l): LinhaMontada => {
    const { alvo: { em: B, raio: rb }, fim, lado } = l, quina = golpe ? null : l.quina ?? null;
    const A = de?.em ?? B, ra = de?.raio ?? 0, saida = rumo(A, quina ?? B), chegada = rumo(quina ?? A, B), lateral = direita(chegada);
    const D = Math.max(0.2, entre(A, B)), angulo = Math.atan2(chegada.y, chegada.x);
    const arco = golpe && de ? arcoDe(l, A, D, angulo) : null, passa = fim === "erra" || fim === "esquiva";
    const quais = golpe ? [0] : l.disparos > 1 ? Array.from({ length: l.disparos }, (_, i) => DESVIOS[i % DESVIOS.length]) : [0];
    const tiros = quais.map((o): Disparo => {
      const t0 = quantos++ * (golpe ? ENTRE_GOLPES : ENTRE_DISPAROS);
      if (!de) return { t0, t1: t0 + CLARAO, t2: 0, ida: [B, B], alem: null };
      if (arco) return { t0, t1: t0 + arco.tc, t2: 0, ida: [A, B], alem: null };
      let p1 = fim === "acerta" ? mais(mais(B, lateral, rb * o), chegada, -rb * Math.sqrt(1 - o * o)) : mais(mais(B, lateral, rb * o), chegada, -(rb + rt * 0.5)), alem: PM | null = null;
      if (passa) p1 = mais(B, lateral, fim === "erra" ? lado * (rb + rt * 0.5) : 0);
      if (passa && o) p1 = mais(p1, lateral, rt * o * 0.5);
      if (fim === "cobre" && l.cobertura) p1 = o ? mais(l.cobertura.ponto, lateral, rt * o * 0.6) : l.cobertura.ponto;
      if (fim === "desvia") p1 = mais(mais(B, chegada, -(rb + rt * 1.6)), lateral, rt * o * 0.3);
      // Encostado no alvo, o cano não passa do ponto onde o tiro chega.
      const cano = quina ? ra * 1.1 : Math.max(0, Math.min(ra * 1.1, entre(A, p1) - 0.03));
      const p0 = mais(mais(A, saida, cano), direita(saida), rt * o * 0.2), ida = quina ? [p0, quina, p1] : [p0, p1], reta = rumo(quina ?? p0, p1);
      if (passa) alem = ateAParede(p1, mais(p1, reta, 1.6));
      if (fim === "desvia") alem = ateAParede(p1, mais(p1, girar(reta, lado * (0.85 + o * 0.3)), 2));
      const voa = (metros: number) => t0 + CLARAO + metros / VELOCIDADE, m = comprimento(ida);
      return { t0, t1: voa(m), t2: alem ? voa(m + entre(p1, alem)) : 0, ida, alem };
    });
    // Cada disparo da Rajada chega aonde o alvo já foi empurrado pelos anteriores.
    if (fim === "acerta" && de && !golpe && !l.parado) tiros.forEach((h, i) => {
      let d = 0;
      for (let j = 0; j < i; j++) d += rt * (rajada ? 0.5 : 0.82) * mola(h.t1 - tiros[j].t1, 3.1, 9.5);
      if (d) h.ida = [...h.ida.slice(0, -1), mais(h.ida[h.ida.length - 1], chegada, d)];
    });
    return { ...l, quina, saida, chegada, lateral, angulo, distancia: D, tiros, arco };
  });
  const ultimo = Math.max(...linhas.flatMap((l) => l.tiros.map((h) => h.t1))), assenta = ultimo + 0.65, primeiro = linhas[0].tiros[0].t1;
  const fim = Math.max(assenta, ...linhas.filter((l) => l.rotulo).map((l) => l.tiros[0].t1 + ETIQUETA_FICA + ETIQUETA_SOME));
  return { cena, rt, rajada, linhas, assenta, fim, quieto: golpe ? 0.12 : Math.max(0.16, primeiro + 0.055), paradas: [] };
}

// ── Os corpos ───────────────────────────────────────────────────────

/** Quanto o corpo saiu do lugar (m), encolheu, corou e o aro acendeu. */
export interface Pose { dx: number; dy: number; esc: number; tinta: number; anel: number; tom: "ruim" | "bom" }

/** Quem bate avança e volta; se a arma é parada, é jogado para trás. */
const avanco = (q: number, { tc, para }: Arco): number => {
  if (q <= 0) return 0;
  const z = q - tc;
  return para ? (z < 0 ? 0.34 * sai(q / tc) : 0.34 * Math.exp(-38 * z) - 0.42 * (Math.exp(-7.5 * z) - Math.exp(-38 * z))) : 0.62 * (q < VARRE ? sai(q / 0.075) : 1 - sv((q - VARRE) / 0.2));
};

/** Quanto o alvo sai do lugar: na direção do golpe e para o lado, em raios de token médio. */
function reacao(l: LinhaMontada, s: number, rajada: boolean): [number, number] {
  const { fim, lado, tiros, arco } = l, { t0, t1 } = tiros[0], z = s - t1, ultimo = tiros[tiros.length - 1].t1, ini = Math.max(t0, t1 - ANTECIPA), q = s - ini;
  if (fim === "acerta") return [tiros.reduce((d, h) => d + (rajada ? 0.5 : 0.82) * mola(s - h.t1, 3.1, 9.5), 0), 0];
  if (q <= 0) return [0, 0];
  if (fim === "bloqueia") return [z < 0 ? -0.2 * sai(q / 0.085) : -0.2 * Math.exp(-11 * z) * Math.cos(T2 * 3.6 * z), 0];
  if (fim === "apara") return [z < 0 ? -0.16 * sai(q / (t1 - ini)) : -0.16 * Math.exp(-11 * z) * Math.cos(T2 * 3.6 * z), 0];
  if (fim === "esquiva") {
    const v = vai(q, 0.085, Math.max(0.2, ultimo + 0.06 - ini), 0.26);
    // Do golpe se foge recuando; do tiro, só saindo da frente.
    return arco ? [0.95 * v, lado * 0.6 * v] : [0, lado * 1.2 * v];
  }
  if (fim === "erra") { const v = 0.18 * vai(q, 0.07, ultimo + 0.06 - ini, 0.24); return arco ? [v, 0] : [0, -lado * v]; }
  return [0, 0];
}

/** Os corpos e os objetos no instante `s`: quem não está no resultado não se mexe. */
export function posesDaCena(m: CenaMontada, s: number): { corpos: Map<string, Pose>; objetos: Map<string, PM> } {
  const { cena: { de }, rt, rajada, linhas } = m, corpos = new Map<string, Pose>(), objetos = new Map<string, PM>();
  const mexer = (id: string): Pose => { let p = corpos.get(id); if (!p) corpos.set(id, p = { dx: 0, dy: 0, esc: 1, tinta: 0, anel: 0, tom: "bom" }); return p; };
  if (s <= 0) return { corpos, objetos };
  for (const l of linhas) {
    if (de) {
      const p = mexer(de.id), d = l.arco ? rt * avanco(s - l.tiros[0].t0, l.arco) : -l.tiros.reduce((n, h) => n + rt * (rajada ? 0.32 : 0.46) * mola(s - h.t0, 5.2, 15), 0);
      p.dx += l.saida.x * d; p.dy += l.saida.y * d;
    }
    if (l.cobertura?.objeto && l.fim === "cobre" && de) {
      const d = l.tiros.reduce((n, h) => n + 0.13 * (rajada ? 0.6 : 1) * mola(s - h.t1, 3.4, 10), 0), o = objetos.get(l.cobertura.objeto) ?? { x: 0, y: 0 };
      objetos.set(l.cobertura.objeto, mais(o, l.chegada, d));
    }
    if (l.parado) continue;
    const p = mexer(l.alvo.id);
    // Sem mostrar quem atacou, o corpo não entrega a direção.
    if (de) {
      const [d, x] = reacao(l, s, rajada);
      p.dx += rt * (l.chegada.x * d + l.lateral.x * x); p.dy += rt * (l.chegada.y * d + l.lateral.y * x);
    }
    const acertou = l.fim === "acerta";
    if (acertou || l.fim === "apara" || (!de && l.fim === "bloqueia")) for (const h of l.tiros) {
      const sh = s - h.t1;
      if (sh < 0) continue;
      const a = 1 - sh / 0.3;
      if (a > p.anel) { p.anel = a; p.tom = acertou ? "ruim" : "bom"; }
      if (acertou) { p.tinta = Math.max(p.tinta, 0.45 * (1 - sh / 0.17)); p.esc = Math.min(p.esc, 1 - 0.05 * Math.exp(-16 * sh)); }
    }
  }
  return { corpos, objetos };
}

// ── A etiqueta ──────────────────────────────────────────────────────

export const ROTULOS: Record<Exclude<Desfecho, "desvia">, Rotulo> = {
  acerta: { texto: "Atingido", tom: "ruim", icone: "alvo" },
  bloqueia: { texto: "Bloqueou", tom: "bom", icone: "escudo" },
  erra: { texto: "Escapou", tom: "bom", icone: "vento" },
  esquiva: { texto: "Esquivou", tom: "bom", icone: "vento" },
  apara: { texto: "Aparou", tom: "bom", icone: "espadas" },
  cobre: { texto: "Coberto", tom: "bom", icone: "parede" },
};

/** A etiqueta `z` segundos depois do impacto: quanto aparece, quanto falta subir (px) e a escala. */
export function etiquetaEm(z: number, some = ETIQUETA_FICA): { alfa: number; desce: number; escala: number } | null {
  const alfa = Math.min(1, z / 0.06) * (1 - sv((z - some) / ETIQUETA_SOME)), en = sai(z / 0.16);
  return z < 0 || alfa <= 0 ? null : { alfa, desce: 7 * (1 - en), escala: 0.94 + 0.06 * en };
}
