/**
 * Animação de ataque: por onde o golpe passa, quando chega e como cada corpo
 * se mexe. Portado das pranchetas ATD-Juntos e ATE-Defesas; os números de cada
 * arma estão em `cenas.ts`. Medidas em metros e tempo em segundos da cena;
 * tudo é função do instante `s`, sem estado. O golpe ou o tiro sai em 0: antes
 * disso, a arma se prepara.
 */

import type { PM } from "../area";
import { type CenaDeArma, fogoDe, MORDE, type NaMao, naMaoDe, noCaminhoDe, type PecaNaMao } from "./cenas";
import { AGULHA, assentaEm, CONDICAO_EM, type CriticoMontado, type CriticoNaCena, FORCA, PARADA, poseDoCritico, quietoEm, someEm } from "./criticos";
import { montarFamilia } from "./familias";
import type { Familia, FamiliaMontada } from "./familias/base";
import type { Parada } from "./relogio";

const T2 = Math.PI * 2;
/** Raio de um token médio, a medida dos efeitos. */
export const RT = (0.82 * 0.92) / Math.sqrt(3);
/** Intervalo entre os disparos de uma Rajada e entre os golpes em alvos diferentes. */
const ENTRE_DISPAROS = 0.075, ENTRE_GOLPES = 0.14;
/** O mesmo, com uma arma que volta à mão antes do golpe seguinte. */
const ENTRE_BOTES = 0.35;
/** Clarão na boca da arma antes de o tiro correr, e a velocidade dele (m/s). */
const CLARAO = 0.045, VELOCIDADE = 95;
/** O alvo reage pouco antes de o tiro chegar, por mais longe que ele venha. */
const ANTECIPA = 0.0925;
/** A meia-volta que o golpe varre e em quanto tempo. */
const ABERTURA = 1.08;
export const VARRE = 0.11;
/** Onde cada disparo da Rajada pega, de um lado ao outro do alvo. */
const DESVIOS = [-0.36, 0.3, -0.04, 0.44, -0.22, 0.14, -0.48, 0.38, -0.12, 0.22, -0.3, 0.06];
/** Até quanto o cano fica torto em relação ao alvo antes de quem atira se virar. */
const TORTO = Math.PI / 6;
/** Numa arma de um tiro só, a Rajada tira força de cada disparo, como no traço comum. */
const NA_RAJADA = { empurra: 0.5 / 0.82, coice: 0.32 / 0.46 };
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
/** Sempre o mesmo acaso, de 0 a 1, para os mesmos números: a cena sai igual em todas as telas. */
export const acaso = (i: number, j: number): number => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

// ── A cena ──────────────────────────────────────────────────────────

/** `desvia`: alguém entortou o caminho do projétil antes de ele chegar. */
export type Desfecho = "acerta" | "bloqueia" | "erra" | "esquiva" | "apara" | "cobre" | "desvia";
export type Icone = "alvo" | "escudo" | "vento" | "espadas" | "parede";
export interface Rotulo { texto: string; tom: "ruim" | "bom"; icone: Icone; /** A condição, quando ela é a notícia: vem com o símbolo dela. */ slug?: string; /** A magia que ficou valendo: vem com o símbolo dela. */ magia?: string; /** O dano, que entra ao lado logo depois da palavra. */ numero?: number }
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
  /** O que quem apara tem na mão, quando se sabe. */
  apara?: PecaNaMao | null;
  /** Sucesso crítico. */
  critico?: CriticoNaCena | null;
  /** O projétil chega de outro alvo, e não de quem atacou. */
  vemDe?: Corpo | null;
  /** A condição que o golpe deixou sem ser pelo sucesso crítico. */
  fica?: CriticoNaCena["condicao"];
}
export interface CenaDeAtaque {
  id: string;
  golpe: boolean;
  /** `null`: quem olha não pode saber de onde veio. */
  de: Corpo | null;
  linhas: LinhaDeAtaque[];
  /** Magia de área ou de efeito: o desenho é do pintor das magias; aqui, só a etiqueta e quando ela pega em cada um (s). */ magia?: readonly { em: number; condicao: CriticoNaCena["condicao"] }[];
  /** A cena da arma; sem ela, o traço comum. */
  arma?: CenaDeArma | null;
  /** A habilidade da arma, por cima da cena dela. */
  familia?: Familia | null;
}
/** O que se escreve por último sobre o alvo. */
export function condicaoDaLinha({ critico, fica }: Pick<LinhaDeAtaque, "critico" | "fica">): CriticoNaCena["condicao"] {
  const a = critico?.condicao;
  return a && fica ? { slug: a.slug, texto: `${a.texto} e ${fica.texto}` } : a ?? fica ?? null;
}

export interface Caminho {
  /** Do cano ao alvo; com quina, três pontos. */
  ida: PM[];
  /** Onde some, se passou do alvo. */
  alem: PM | null;
}
export interface Disparo extends Caminho {
  /** A vez dele no ataque todo. */
  n: number;
  /** Quando sai, quando chega e, se passou do alvo, quando some. */
  t0: number; t1: number; t2: number;
  /** Arma de fogo: a bala ou cada grão do chumbo. */
  graos?: Caminho[];
}
/** O arco do golpe, em volta de quem ataca. */
export interface Arco { raio: number; abertura: number; /** Segundos até encontrar o que o recebe. */ tc: number; /** Não termina a volta: a outra arma, o escudo ou a cobertura o seguram. */ para: boolean; /** Para que lado o escudo vira. */ escudo: number }
/** A arma na mão, do punho até onde pega. */
export interface Bote {
  rumo: PM; angulo: number;
  /** Onde pega: no alvo, no escudo, na outra arma, na cobertura ou ao lado. */ pega: PM;
  /** Aonde chega o ponto que guia a arma. */ ate: PM;
  /** Como no arco. */ tc: number; para: boolean;
}
export interface LinhaMontada extends Omit<LinhaDeAtaque, "critico"> {
  critico: CriticoMontado | null;
  /** A direção do golpe ao sair e ao chegar, e o lado direito de quem chega. */
  saida: PM; chegada: PM; lateral: PM;
  /** Para onde a arma aponta: numa Rajada curta em vários, o cano quase não muda. */
  cano: PM;
  angulo: number; distancia: number;
  tiros: Disparo[];
  arco: Arco | null; bote: Bote | null;
  /** Quando a condição aparece; `null` se não ficou nenhuma. */ condicaoEm: number | null;
}
export interface CenaMontada {
  cena: CenaDeAtaque; rt: number; rajada: boolean; linhas: LinhaMontada[];
  /** `null`: o traço comum. */ arma: CenaDeArma | null;
  /** `null`: a cena comum da arma. */ familia: FamiliaMontada | null;
  /** Quando a arma começa a se preparar: 0 ou antes. */ inicio: number;
  /** Quando os corpos já pararam. */ assenta: number;
  /** Quando o último estojo, a fumaça ou a arma cravada sumiu. */ limpo: number;
  /** Quando a última etiqueta sumiu. */ fim: number;
  /** O instante mostrado a quem pediu menos movimento. */ quieto: number;
  /** Onde o quadro para um instante. */ paradas: readonly Parada[];
}

export const mais = (p: PM, d: PM, m: number): PM => ({ x: p.x + d.x * m, y: p.y + d.y * m });
export const entre = (a: PM, b: PM): number => Math.hypot(b.x - a.x, b.y - a.y);
export const rumo = (a: PM, b: PM): PM => { const d = entre(a, b); return d > 1e-6 ? { x: (b.x - a.x) / d, y: (b.y - a.y) / d } : { x: 1, y: 0 }; };
const direita = (u: PM): PM => ({ x: -u.y, y: u.x });
const girar = (u: PM, a: number): PM => ({ x: u.x * Math.cos(a) - u.y * Math.sin(a), y: u.x * Math.sin(a) + u.y * Math.cos(a) });
/** `u`, ou o mais perto dela que fica a até `folga` de `v`. */
const semTorcer = (u: PM, v: PM, folga: number): PM => { const a = Math.atan2(v.x * u.y - v.y * u.x, v.x * u.x + v.y * u.y); return Math.abs(a) <= folga ? u : girar(v, Math.sign(a) * folga); };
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

/** Até onde vai a arma na mão: dentro do alvo, até o que a segura, ou ao lado de quem escapou. */
function boteDe(l: LinhaDeAtaque, { chega, fundo, ponta }: NaMao, A: PM, D: number, chegada: PM, lateral: PM, rt: number): Bote {
  const { alvo: { em: B, raio: rb }, fim, lado, cobertura } = l, para = fim === "bloqueia" || fim === "apara" || fim === "cobre", inteiro = !para && fim !== "erra";
  const pega = fim === "erra" ? mais(B, lateral, lado * (rb + rt * 0.35)) : fim === "cobre" && cobertura ? cobertura.ponto : mais(A, chegada, Math.max(0.05, D - rb - (para ? rt * 0.3 : 0)));
  const r = inteiro ? chegada : rumo(A, pega);
  return { rumo: r, angulo: Math.atan2(r.y, r.x), pega, ate: inteiro ? mais(B, chegada, -(rb + rt * (fundo - 1))) : mais(pega, r, -rt * ponta), tc: chega, para };
}

/** Nada se mexe nem se pinta: só as etiquetas, cada uma na sua hora. */
function soEtiquetas(cena: CenaDeAtaque, quando: NonNullable<CenaDeAtaque["magia"]>, rt: number): CenaMontada {
  const zero = { x: 0, y: 0 }, linhas = cena.linhas.map((l, i): LinhaMontada => {
    const t = quando[i].em, h: Disparo = { n: i, t0: t, t1: t, t2: 0, ida: [l.alvo.em, l.alvo.em], alem: null };
    return { ...l, critico: quando[i].condicao ? { efeitos: [], empurra: null, cai: null, condicao: quando[i].condicao, t: t - CONDICAO_EM + 0.12, agulha: l.alvo.em } : null, saida: zero, chegada: zero, lateral: zero, cano: zero, angulo: 0, distancia: 0, tiros: [h], arco: null, bote: null, condicaoEm: quando[i].condicao ? t + 0.12 : null };
  });
  return { cena, arma: null, familia: null, rt, rajada: false, linhas, inicio: 0, assenta: 0, limpo: 0, fim: Math.max(0, ...linhas.map((l) => l.tiros[0].t1 + ETIQUETA_FICA + ETIQUETA_SOME)), quieto: 0, paradas: [] };
}

/** `ateAParede`: onde o caminho entre dois pontos bate numa parede; sem parede, o segundo ponto. */
export function montarCena(cena: CenaDeAtaque, { rt = RT, ateAParede = (_: PM, p: PM) => p }: { rt?: number; ateAParede?: (de: PM, ate: PM) => PM } = {}): CenaMontada {
  if (cena.magia) return soEtiquetas(cena, cena.magia, rt);
  const { golpe, de } = cena, arma = de ? cena.arma ?? null : null, fogo = fogoDe(arma), voo = noCaminhoDe(arma), mao = golpe ? naMaoDe(arma) : null;
  /** De que linha é cada disparo, na ordem em que saem. */
  const ordem = cena.linhas.flatMap((l, i) => Array.from({ length: golpe ? 1 : l.disparos }, () => i)), rajada = !golpe && ordem.length > 1;
  // A metralhadora varre os alvos e volta ao primeiro.
  if (arma === "metralhadora" && cena.linhas.length > 1 && cena.linhas[0].disparos > 2) ordem.push(ordem.shift()!);
  const passo = fogo?.passo ?? (mao ? ENTRE_BOTES : golpe ? ENTRE_GOLPES : voo?.passo ?? ENTRE_DISPAROS), [fixo, veloz] = fogo ? [fogo.voo, Infinity] : voo ? [voo.voo, voo.velocidade] : [CLARAO, VELOCIDADE];
  const frente = rumo(de?.em ?? cena.linhas[0].alvo.em, cena.linhas[0].quina ?? cena.linhas[0].alvo.em);
  const linhas = cena.linhas.map((l, qual): LinhaMontada => {
    const { alvo: { em: B, raio: rb }, fim, lado } = l, quina = golpe ? null : l.quina ?? null;
    const sai0 = (de && l.vemDe) || de, A = sai0?.em ?? B, ra = sai0?.raio ?? 0, saida = rumo(A, quina ?? B), chegada = rumo(quina ?? A, B), lateral = direita(chegada), cano = fogo && !l.vemDe ? semTorcer(frente, saida, TORTO) : saida;
    const D = Math.max(0.2, entre(A, B)), angulo = Math.atan2(chegada.y, chegada.x);
    const bote = mao && de ? boteDe(l, mao, A, D, chegada, lateral, rt) : null, arco = golpe && de && !bote ? arcoDe(l, A, D, angulo) : null, passa = fim === "erra" || fim === "esquiva";
    const chumbo = fogo?.chumbo ?? 1, largo = fogo ? Math.min(rb, rt) : rb;
    /** Por onde vai o que pega `o` ao lado do centro do alvo; os grãos saem todos da mesma boca. */
    const caminho = (o: number, boca?: PM): Caminho => {
      let p1 = mais(mais(B, lateral, largo * o), chegada, -(fim !== "acerta" ? rb + rt * 0.5 : fogo ? rb : rb * Math.sqrt(1 - o * o))), alem: PM | null = null;
      if (passa) p1 = mais(B, lateral, (fim === "erra" ? lado * (rb + rt * 0.5) : chumbo > 1 ? -lado * rt * 0.25 : 0) + rt * o * 0.5);
      if (fim === "cobre" && l.cobertura) p1 = o ? mais(l.cobertura.ponto, lateral, rt * o * 0.6) : l.cobertura.ponto;
      if (fim === "desvia") p1 = mais(mais(B, chegada, -(rb + rt * 1.6)), lateral, rt * o * 0.3);
      // Encostado no alvo, o cano não passa do ponto onde o tiro chega.
      const longe = ra * (fogo ? 1.05 : 1.1), frenteDaMao = quina ? longe : Math.max(0, Math.min(longe, entre(A, p1) - 0.03));
      const p0 = boca ?? (fogo ? mais(A, cano, frenteDaMao) : mais(mais(A, saida, frenteDaMao), direita(saida), rt * o * 0.2)), reta = rumo(quina ?? p0, p1);
      if (passa) alem = ateAParede(p1, mais(p1, reta, 1.6));
      if (fim === "desvia") alem = ateAParede(p1, mais(p1, girar(reta, lado * (0.85 + o * 0.3)), 2));
      return { ida: quina ? [p0, quina, p1] : [p0, p1], alem };
    };
    const tiros = ordem.flatMap((q, n) => (q === qual ? [n] : [])).map((n, j): Disparo => {
      const t0 = n * passo;
      if (!de) return { n, t0, t1: t0 + CLARAO, t2: 0, ida: [B, B], alem: null };
      if (arco || bote) return { n, t0, t1: t0 + (bote ?? arco)!.tc, t2: 0, ida: [A, bote?.pega ?? B], alem: null };
      const c = caminho(fogo ? (chumbo > 1 ? 0 : (acaso(n, 3) - 0.5) * 0.5) : l.disparos > 1 ? DESVIOS[j % DESVIOS.length] : 0);
      const m = comprimento(c.ida) || 1, chega = (metros: number) => t0 + (veloz < Infinity ? fixo + metros / veloz : fixo * metros / m);
      const graos = chumbo > 1 ? Array.from({ length: chumbo }, (_, p) => caminho((p - (chumbo - 1) / 2) / chumbo * fogo!.abre, c.ida[0])) : [c];
      return { n, t0, t1: chega(m), t2: c.alem ? chega(m + entre(c.ida[c.ida.length - 1], c.alem)) : 0, ...c, ...(fogo ? { graos } : {}) };
    });
    // Cada disparo da Rajada chega aonde o alvo já foi empurrado pelos anteriores.
    if (fim === "acerta" && de && !golpe && !fogo && !voo?.parado && !l.parado) tiros.forEach((h, i) => {
      let d = 0;
      for (let j = 0; j < i; j++) d += rt * (rajada ? 0.5 : 0.82) * tranco(l) * mola(h.t1 - tiros[j].t1, 3.1, 9.5);
      if (d) h.ida = [...h.ida.slice(0, -1), mais(h.ida[h.ida.length - 1], chegada, d)];
    });
    return { ...l, critico: null, quina, saida, chegada, lateral, cano, angulo, distancia: D, tiros, arco, bote, condicaoEm: null };
  });
  const familia = de && cena.familia ? montarFamilia({ f: cena.familia, cena, de, linhas, rt, ateAParede }) : null, pega = (l: LinhaMontada) => familia?.pulsos?.(l).map(([t]) => t) ?? pancadas(arma, l);
  linhas.forEach((l, i) => {
    const c = l.fim === "acerta" ? cena.linhas[i].critico : null, atras = mais(l.alvo.em, l.chegada, l.alvo.raio), t = pega(l)[0];
    if (c) l.critico = { ...c, t, agulha: ateAParede(atras, mais(atras, l.chegada, AGULHA)) };
    if (condicaoDaLinha(l)) l.condicaoEm = l.fica && familia?.ficaEm !== undefined ? (typeof familia.ficaEm === "function" ? familia.ficaEm(l) : familia.ficaEm) : t + CONDICAO_EM;
  });
  const criticos = linhas.flatMap((l) => (l.critico ? [l.critico] : []));
  const [l1] = linhas, primeiro = l1.tiros[0].t1, cheio = l1.fim === "acerta", assenta = Math.max(Math.max(...linhas.flatMap(pega)) + 0.65, familia?.assenta ?? 0, ...criticos.map((c) => c.t + assentaEm(c)));
  // Antes do golpe: a arma se arma, o braço vai, a mira aparece, e quem não foi atingido já reage.
  const antes = familia?.propria ? 0 : mao ? mao.inicio : voo?.arremesso ? -BRACO : voo?.prepara ? -voo.prepara : fogo?.mira ? -0.42 : 0, inicio = Math.min(familia?.inicio ?? 0, propria(arma) ? Math.min(0, ...linhas.flatMap(({ fim, tiros: [h] }) => [h.t0 + antes, ...(fim === "acerta" ? [] : [h.t1 - ANTECIPA])])) : 0);
  const sobra = (l: LinhaMontada) => familia?.propria ? 0 : fogo ? 1 : voo?.sobra ? (l.fim === "acerta" ? voo.sobra : voo.rastro ?? 0.7) : l.fim === "acerta" || l.fim === "cobre" ? voo?.crava ?? (l.fim === "acerta" ? mao?.sobra : 0) ?? 0 : 0;
  const limpo = Math.max(assenta, familia?.limpo ?? 0, ...criticos.map((c) => c.t + someEm(c)), ...linhas.flatMap((l) => l.tiros.map((h) => Math.max(h.t0 + sobra(l), voo?.resta && l.fim === "acerta" ? h.t1 + voo.resta : 0))));
  const fim = Math.max(limpo, ...linhas.filter((l) => l.rotulo).map((l) => l.tiros[0].t1 + ETIQUETA_FICA + ETIQUETA_SOME));
  const quieto = criticos.length ? criticos[0].t + quietoEm(criticos[0]) : familia ? (cheio ? familia.quieto ?? primeiro + 0.05 : primeiro + 0.05) : fogo || mao ? (cheio ? (fogo ?? mao)!.quieto : primeiro + 0.05) : voo && !rajada ? primeiro + (cheio ? voo.quieto : 0.05) : golpe ? 0.12 : Math.max(0.16, primeiro + 0.055);
  return { cena, arma, familia, rt, rajada, linhas, inicio, assenta, limpo, fim, quieto, paradas: [...new Set(criticos.map((c) => c.t))].sort((a, b) => a - b).map((em) => ({ em, dura: PARADA })) };
}

// ── Os corpos ───────────────────────────────────────────────────────

/** Quanto o corpo saiu do lugar (m), encolheu, corou e o aro acendeu. */
export interface Pose {
  dx: number; dy: number; esc: number; tinta: number; anel: number; tom: "ruim" | "bom";
  /** `dx` e `dy` contam daqui, e não de onde o token está: no Empurrão, ele já mudou de lugar. */ base?: PM;
  /** Achatado na direção do golpe. */ amassa?: { angulo: number; x: number; y: number };
  /** Giro do corpo, em radianos. */ rot?: number; /** Quanto saiu do chão, de 0 a 1. */ alt?: number; /** No voo, a barra e o nome saem da frente. */ semPlacas?: boolean;
  /** Cópias do corpo, medidas do mesmo ponto que a pose. */ fantasmas?: { dx: number; dy: number; alfa: number }[];
  /** Quanto o corpo e as barras aparecem, quanto ele perde a cor e quanto a seta gira: só as magias mexem. */ alfa?: number; alfaDaBarra?: number; cinza?: number; setaCinza?: boolean; vira?: number;
}

/** Em quanto tempo o braço vai, antes de a arma arremessada sair da mão, e quanto ele avança. */
const BRACO = 0.07, ARREMESSO = 0.34;
/** O traço comum e o arco não têm preparo. */
const propria = (arma: CenaDeArma | null): boolean => !!arma && arma !== "corte";
/** Quando cada golpe empurra o alvo: a motosserra só solta depois de morder. */
const pancadas = (arma: CenaDeArma | null, l: LinhaMontada): number[] => l.tiros.map((h) => h.t1 + (arma === "motosserra" && l.fim === "acerta" ? MORDE : 0));
/** A motosserra encostada: quanto ela sacode o alvo (m) e quanto ele cora. */
export function mordida(m: CenaMontada, l: LinhaMontada, s: number): { treme: PM; tinta: number } | null {
  const [{ t0, t1 }] = l.tiros, q = Math.floor((s - t0) / 0.035);
  return m.arma === "motosserra" && l.fim === "acerta" && s > t1 && s < t1 + MORDE ? { treme: { x: (acaso(q, 1) - 0.5) * 3 / 64, y: (acaso(q, 2) - 0.5) * 3 / 64 }, tinta: 0.25 + 0.15 * acaso(q, 3) } : null;
}

/** Quem bate avança e volta; se a arma é parada, é jogado para trás. */
const avanco = (q: number, { tc, para }: Pick<Arco, "tc" | "para">): number => {
  if (q <= 0) return 0;
  const z = q - tc;
  return para ? (z < 0 ? 0.34 * sai(q / tc) : 0.34 * Math.exp(-38 * z) - 0.42 * (Math.exp(-7.5 * z) - Math.exp(-38 * z))) : 0.62 * (q < VARRE ? sai(q / 0.075) : 1 - sv((q - VARRE) / 0.2));
};

/** Quanto quem ataca sai do lugar, para onde a arma aponta e em raios de token médio: golpeia, arremessa ou leva o coice. */
export function deQuemAtaca({ arma, rajada }: CenaMontada, { arco, bote, fim, tiros }: LinhaMontada, s: number): number {
  const q = s - tiros[0].t0, mao = naMaoDe(arma), fogo = fogoDe(arma), voo = noCaminhoDe(arma);
  if (arco) return avanco(q, arco);
  if (bote && mao) {
    const [recua, desde, em] = mao.impulso, [vaiAte, sobe, fica, volta] = mao.avanco, serra = arma === "motosserra";
    if (q < 0) return -recua * sv((q + desde) / em);
    return (bote.para ? avanco(q, bote) : vaiAte * vai(q, sobe, serra && fim !== "acerta" ? 0.15 : fica, volta)) - (serra && !bote.para ? 0 : recua * Math.exp(-40 * q));
  }
  if (voo?.arremesso) return ARREMESSO * Math.max(...tiros.map((h) => vai(s - h.t0 + BRACO, BRACO, 0.1, 0.22)));
  const [forca, freq, freio] = fogo ? [fogo.coice * (rajada && !fogo.rajada ? NA_RAJADA.coice : 1), 5, 14] : [voo ? voo.coice : rajada ? 0.32 : 0.46, 5.2, 15];
  return -tiros.reduce((n, h) => n + forca * mola(s - h.t0, freq, freio), 0);
}

/** No sucesso crítico, o alvo recua mais; no Empurrão, quem o leva é a regra. */
const tranco = (l: LinhaDeAtaque): number => (!l.critico ? 1 : l.critico.empurra ? 0 : FORCA);
/** Quanto o alvo sai do lugar: na direção do golpe e para o lado, em raios de token médio. */
function reacao({ arma, rajada, familia }: CenaMontada, l: LinhaMontada, s: number): [number, number] {
  const { fim, lado, tiros, arco, bote } = l, { t0, t1 } = tiros[0], z = s - t1, ultimo = tiros[tiros.length - 1].t1, ini = propria(arma) ? t1 - ANTECIPA : Math.max(t0, t1 - ANTECIPA), q = s - ini, fogo = fogoDe(arma);
  if (fim === "acerta") {
    if (familia?.pulsos) return [familia.pulsos(l).reduce((d, [t, forca]) => d + tranco(l) * 0.82 * forca * mola(s - t, 3.1, 9.5), 0), 0];
    if (noCaminhoDe(arma)?.parado) return [0, 0];
    const forca = fogo ? 0.82 * fogo.forca * (rajada && !fogo.rajada ? NA_RAJADA.empurra : 1) : rajada ? 0.5 : 0.82 * (naMaoDe(arma)?.forca ?? noCaminhoDe(arma)?.forca ?? 1);
    return [pancadas(arma, l).reduce((d, t) => d + tranco(l) * forca * mola(s - t, 3.1, 9.5), 0), 0];
  }
  if (q <= 0) return [0, 0];
  if (fim === "bloqueia") return [z < 0 ? -0.2 * sai(q / 0.085) : -0.2 * Math.exp(-11 * z) * Math.cos(T2 * 3.6 * z), 0];
  if (fim === "apara") return [z < 0 ? -0.16 * sai(q / (t1 - ini)) : -0.16 * Math.exp(-11 * z) * Math.cos(T2 * 3.6 * z), 0];
  if (fim === "esquiva") {
    const v = vai(q, 0.085, Math.max(0.2, ultimo + 0.06 - ini), 0.26);
    // Do golpe se foge recuando; do tiro, só saindo da frente.
    return arco || bote ? [0.95 * v, lado * 0.6 * v] : [0, lado * 1.2 * v];
  }
  if (fim === "erra") { const v = 0.18 * vai(q, 0.07, ultimo + 0.06 - ini, 0.24); return arco ? [v, 0] : [0, -lado * v]; }
  return [0, 0];
}

/** Os corpos e os objetos no instante `s`: quem não está no resultado não se mexe. */
export function posesDaCena(m: CenaMontada, s: number): { corpos: Map<string, Pose>; objetos: Map<string, PM> } {
  const { cena: { de }, arma, familia, rt, rajada, linhas } = m, corpos = new Map<string, Pose>(), objetos = new Map<string, PM>();
  const mexer = (id: string): Pose => { let p = corpos.get(id); if (!p) corpos.set(id, p = { dx: 0, dy: 0, esc: 1, tinta: 0, anel: 0, tom: "bom" }); return p; };
  if (s <= m.inicio) return { corpos, objetos };
  // Em dois alvos, o braço do arremesso vai para o meio deles, e não duas vezes mais longe.
  const passos = linhas.map((l) => (de && !familia?.quem ? deQuemAtaca(m, l, s) : 0)), junto = noCaminhoDe(arma)?.arremesso ? ARREMESSO / Math.max(ARREMESSO, passos.reduce((a, b) => a + b, 0)) : 1;
  if (de && familia?.quem) { const p = mexer(de.id), u = familia.eixo ?? linhas[0].cano, d = rt * familia.quem(s); p.dx += u.x * d; p.dy += u.y * d; }
  for (const [i, l] of linhas.entries()) {
    if (de && !familia?.quem) {
      const p = mexer(de.id), d = rt * passos[i] * junto;
      p.dx += l.cano.x * d; p.dy += l.cano.y * d;
    }
    if (l.cobertura?.objeto && l.fim === "cobre" && de) {
      const d = l.tiros.reduce((n, h) => n + 0.13 * (rajada ? 0.6 : 1) * mola(s - h.t1, 3.4, 10), 0), o = objetos.get(l.cobertura.objeto) ?? { x: 0, y: 0 };
      objetos.set(l.cobertura.objeto, mais(o, l.chegada, d));
    }
    if (l.parado) continue;
    const p = mexer(l.alvo.id);
    // Sem mostrar quem atacou, o corpo não entrega a direção.
    if (de) {
      const [d, x] = reacao(m, l, s), morde = familia?.propria ? null : mordida(m, l, s);
      p.dx += rt * (l.chegada.x * d + l.lateral.x * x); p.dy += rt * (l.chegada.y * d + l.lateral.y * x);
      if (morde) { p.dx += rt * l.chegada.x * 0.12 + morde.treme.x; p.dy += rt * l.chegada.y * 0.12 + morde.treme.y; p.anel = 1; p.tom = "ruim"; p.tinta = morde.tinta; continue; }
    }
    poseDoCritico(p, l, s);
    const acertou = l.fim === "acerta";
    if (acertou && !familia && noCaminhoDe(arma)?.parado) continue;
    if (acertou || l.fim === "apara" || (!de && l.fim === "bloqueia")) for (const t of (acertou && familia?.pulsos?.(l).map(([q]) => q)) || pancadas(arma, l)) {
      const sh = s - t;
      if (sh < 0) continue;
      const a = 1 - sh / 0.3;
      if (a > p.anel) { p.anel = a; p.tom = acertou ? "ruim" : "bom"; }
      if (acertou) { p.tinta = Math.max(p.tinta, 0.45 * (1 - sh / 0.17)); p.esc = Math.min(p.esc, 1 - 0.05 * Math.exp(-16 * sh)); }
    }
    if (acertou) familia?.alvo?.(p, l, s);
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
