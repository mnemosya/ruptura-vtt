/** Onde a magia vai cair: o lugar que o ponteiro desenha e se ele serve. Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { type Segmento, ondeAVistaPara, paraAxial, paraMundo, poligonoVisivel, seVe } from "../dominio/visao";
import { type PM, adiante, deMetros, emMetros, metrosEntre } from "./area";
import { pontoDoDesvio } from "./arsenalNoMapa";
import { type Lugar, dentroDoLugar } from "./efeitos";
import { emAxiais, espalhar } from "./espalhar";
import { BARREIRA, type MagiaDoCombate, type OndeNoMapa, noNivel } from "./magias";
import { SEM_SURTOS, type SurtosAoConjurar } from "./surtos";

/** O que a pessoa escolheu antes de conjurar. */
export interface Preparo { escolha: number; nivel: number; esferas: number; forma: "parede" | "domo"; protegido: boolean; noObjeto: boolean; arma: string | null; /** PV ou Mana que se cede. */ quantidade: number; /** Em volta de quem conjura, e não num ponto. */ emVolta: boolean; /** Omissão: quem o alvo deixa de notar. */ quem: string | null; /** O que fazer com a energia absorvida. */ carga: "pa" | "tipo" | null; /** O que se anuncia ao conjurar. */ surtos: SurtosAoConjurar; /** Modificador no teste de quem usa uma arma ou um explosivo. */ ajuste?: number }
export const preparoInicial = (m: MagiaDoCombate, naVertente: number, noObjeto = false): Preparo =>
  ({ escolha: 0, nivel: m.niveis ? Math.max(1, Math.min(m.niveis.length, naVertente)) : 1, esferas: 3, forma: "parede", protegido: false, noObjeto, arma: null, quantidade: 1, emVolta: false, quem: null, carga: null, surtos: SEM_SURTOS });
/** Gira antes de pôr, pela faixa ou pela roda do mouse: parede e cone. */
export const gira = (m: MagiaDoCombate, x: Preparo): boolean => (m.slug === BARREIRA && x.forma === "parede") || !!m.muro?.[x.escolha] || (!!m.cone && !m.deMim);
/** Quanto cada toque gira, em graus. */
export const PASSO_DO_GIRO = 15;

/** De que jeito se aponta com estas escolhas. */
export function ondeMirar(m: MagiaDoCombate, x: Preparo): Exclude<OndeNoMapa, "sonda"> {
  if (x.emVolta && m.emVolta) return "aura";
  if (x.noObjeto || m.uso === "alvo") return m.onde === undefined && m.noObjeto ? "ponto" : "nada";
  if (m.onde === "sonda") return x.escolha === 0 ? "aura" : "dispositivo";
  return m.onde ?? "nada";
}
/** Não há o que apontar: vai direto para o cartão. */
export const semMira = (m: MagiaDoCombate, x: Preparo): boolean => { const o = ondeMirar(m, x); return o === "nada" || o === "aura"; };
/** Até onde o clique vale, contando de quem conjura. */
export const limiteDaMira = (m: MagiaDoCombate, x: Preparo): number => { const { alcance } = noNivel(m, x.nivel); return alcance + (m.onde === "porta" ? 0.5 : alcance === 1 ? (m.lado ? 1.4 : 0.6) : 0.3); };
/** O raio da área destas escolhas; `null` quando ela não é um círculo. */
export function raioDaMira(m: MagiaDoCombate, x: Preparo): number | null {
  const o = ondeMirar(m, x);
  if ((o !== "area" && o !== "aura" && o !== "ponto") || m.lado || m.cone || m.linha || m.slug === BARREIRA || m.muro?.[x.escolha] || (x.noObjeto && o === "ponto")) return null;
  return noNivel(m, x.nivel).raio ?? (m.raios?.[x.escolha] || m.raio) ?? null;
}

export interface Mirada { lugar: Lugar | null; metros: number; fora: boolean; ocupado: boolean }
type Corpo = { c: PontoAxial };
const METRO = Math.sqrt(3);

/** A área com o que as paredes deixam dela: espalha, atravessa ou para em linha reta. */
export function areaDaMagia(m: Pick<MagiaDoCombate, "espalha" | "atravessa">, c: PontoAxial, forma: "circulo" | "quadrado", tam: number, segmentos: readonly Segmento[]): Lugar {
  const o = paraMundo(c), alem = (forma === "circulo" ? tam : tam / Math.SQRT2) * METRO, livre: Lugar = { c, forma, tam };
  const perto = m.atravessa ? [] : segmentos.filter((s) => Math.min(s.a.x, s.b.x) < o.x + alem && Math.max(s.a.x, s.b.x) > o.x - alem && Math.min(s.a.y, s.b.y) < o.y + alem && Math.max(s.a.y, s.b.y) > o.y - alem);
  if (!perto.length) return livre;
  const pol = m.espalha && forma === "circulo" ? emAxiais(espalhar(c, tam, perto))
    : poligonoVisivel(o, perto, { minX: o.x - alem - 1, minY: o.y - alem - 1, maxX: o.x + alem + 1, maxY: o.y + alem + 1 }, forma === "circulo" ? () => alem : (dx, dy) => ((tam / 2) * METRO) / Math.max(Math.abs(dx), Math.abs(dy))).map(paraAxial);
  return pol.length < 3 ? livre : { c, forma: "contorno", tam, pol };
}
/** Os estilhaços: 45 graus a partir do objeto, na direção do ponteiro. */
export function coneDaMagia(c: PontoAxial, rumo: PontoAxial, metros: number, segmentos: readonly Segmento[]): Lugar {
  const o = paraMundo(c), r = paraMundo(rumo), meio = Math.atan2(r.y - o.y, r.x - o.x), N = 30;
  const pol = Array.from({ length: N + 1 }, (_, i) => {
    const a = meio + (i / N - 0.5) * (Math.PI / 4), fim = { x: o.x + Math.cos(a) * metros * METRO, y: o.y + Math.sin(a) * metros * METRO };
    return paraAxial(ondeAVistaPara(o, fim, segmentos)?.ponto ?? fim);
  });
  return { c, forma: "contorno", tam: metros, pol: [c, ...pol] };
}

/** Uma linha de 1 m de largura, de quem usa até a primeira parede de cada lado. */
export function linhaDaMagia(c: PontoAxial, rumo: PontoAxial, metros: number, segmentos: readonly Segmento[]): Lugar {
  const o = paraMundo(c), r = paraMundo(rumo), a = Math.atan2(r.y - o.y, r.x - o.x), N = 4;
  const pontas = Array.from({ length: N + 1 }, (_, i) => {
    const l = (i / N - 0.5) * METRO, de = { x: o.x - Math.sin(a) * l, y: o.y + Math.cos(a) * l }, fim = { x: de.x + Math.cos(a) * metros * METRO, y: de.y + Math.sin(a) * metros * METRO };
    // Encostado numa parede, a beira da linha não começa do outro lado dela.
    return seVe(o, de, segmentos) ? { de, ate: ondeAVistaPara(de, fim, segmentos)?.ponto ?? fim } : { de: o, ate: o };
  });
  return { c, forma: "contorno", tam: metros, pol: [pontas[0].de, ...pontas.map((x) => x.ate), pontas[N].de].map(paraAxial) };
}

/** Metade da parede: anda de 25 em 25 cm até bater em algo. */
function ateBater(c: PM, u: PM, max: number, segmentos: readonly Segmento[]): number {
  const de = deMetros(c);
  let bom = 0;
  for (let d = 0.25; d <= max + 1e-6; d += 0.25) {
    if (!seVe(paraMundo(de), paraMundo(deMetros({ x: c.x + u.x * d, y: c.y + u.y * d })), segmentos)) break;
    bom = d;
  }
  return bom;
}
const ateSegmento = (p: PM, a: PM, b: PM) => {
  const dx = b.x - a.x, dy = b.y - a.y, n = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / n));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};

/** O ponto `p` depois de girar em volta de `c`. */
function girado(c: PontoAxial, p: PontoAxial, giro: number): PontoAxial {
  const o = emMetros(c), q = emMetros(p), g = (giro * Math.PI) / 180, x = q.x - o.x, y = q.y - o.y;
  return deMetros({ x: o.x + x * Math.cos(g) - y * Math.sin(g), y: o.y + x * Math.sin(g) + y * Math.cos(g) });
}

/** `centro`: onde clicou, ou onde o ponteiro está. `rumo`: o segundo ponto, para onde o som vai. `giro`: em graus; 0 deixa a parede deitada na tela e o cone para longe de quem conjura. */
export function mirar(m: MagiaDoCombate, x: Preparo, de: PontoAxial, centro: PontoAxial | null, rumo: PontoAxial | null, giro: number, corpos: readonly Corpo[], segmentos: readonly Segmento[], /** O que segura o ar: a janela conta. */ doAr: readonly Segmento[] = segmentos): Mirada {
  const linha = noNivel(m, x.nivel), onde = ondeMirar(m, x), nada: Mirada = { lugar: null, metros: 0, fora: false, ocupado: false };
  if (onde === "nada" || onde === "dois" || onde === "gente") return nada;
  if (onde === "aura") return { ...nada, lugar: areaDaMagia(m, de, "circulo", m.raio ?? 1, doAr) };
  if (!centro) return nada;
  // O cone da arma nasce em quem atira e segue o ponteiro: qualquer clique diz a direção.
  if (m.cone && m.deMim) return { ...nada, lugar: coneDaMagia(de, centro, m.cone, doAr), metros: m.cone };
  if (m.linha) return { ...nada, lugar: linhaDaMagia(de, centro, m.linha, doAr), metros: m.linha };
  const metros = metrosEntre(de, centro), limite = limiteDaMira(m, x), fora = metros > limite;
  const muro = m.muro?.[x.escolha] || 0;
  if (m.slug !== BARREIRA && !muro) {
    const lugar: Lugar = m.cone ? coneDaMagia(centro, girado(centro, adiante(centro, de, -1), giro), m.cone, doAr) : m.lado && !x.noObjeto ? areaDaMagia(m, centro, "quadrado", m.lado, doAr)
      : onde === "area" || linha.raio ? areaDaMagia(m, centro, "circulo", linha.raio ?? (m.raios?.[x.escolha] || m.raio) ?? 1, doAr) : { c: centro, forma: "ponto", tam: 0 };
    if (m.destino && rumo) { lugar.a = centro; lugar.b = rumo; lugar.c = rumo; }
    if (m.destino) return { lugar, metros, fora: fora || (!!rumo && metrosEntre(de, rumo) > limite), ocupado: false };
    // A porta faz parte da parede: a linha até ela sempre esbarra nela mesma.
    return { lugar, metros, fora: fora || (onde !== "porta" && !seVe(paraMundo(de), paraMundo(centro), segmentos)), ocupado: false };
  }
  const c = emMetros(centro);
  if (x.forma === "domo" && !muro) {
    const r = linha.domo ?? 1;
    return { lugar: { c: centro, forma: "domo", tam: r }, metros, fora, ocupado: corpos.some((q) => Math.abs(metrosEntre(q.c, centro) - r) < 0.42) };
  }
  const graus = (giro * Math.PI) / 180, u = { x: Math.cos(graus), y: Math.sin(graus) };
  const meia = (muro || linha.parede?.[0] || 2) / 2, da = ateBater(c, { x: -u.x, y: -u.y }, meia, segmentos), db = ateBater(c, u, meia, segmentos);
  const a = { x: c.x - u.x * da, y: c.y - u.y * da }, b = { x: c.x + u.x * db, y: c.y + u.y * db }, tam = Math.round(da + db);
  return { lugar: { c: centro, forma: "parede", tam, a: deMetros(a), b: deMetros(b) }, metros, fora, ocupado: tam < 1 || corpos.some((q) => ateSegmento(emMetros(q.c), a, b) < 0.55) };
}

/** Para onde um empurrão leva: na direção de quem puxa, ou na contrária. */
export const destinoDoEmpurrao = (alvo: PontoAxial, de: PontoAxial, metros: number, puxa: boolean): PontoAxial => adiante(alvo, de, puxa ? Math.min(metros, Math.max(0, metrosEntre(alvo, de) - 1)) : -metros);

/** Anda em linha reta até `max` metros, sem passar por parede. */
export function pararNaParede(de: PontoAxial, para: PontoAxial, max: number, segmentos: readonly Segmento[]): { ponto: PontoAxial; metros: number } {
  const a = emMetros(de), b = emMetros(para), n = Math.hypot(b.x - a.x, b.y - a.y);
  if (n < 0.05) return { ponto: de, metros: 0 };
  const u = { x: (b.x - a.x) / n, y: (b.y - a.y) / n }, ate = Math.min(n, max), livre = ateBater(a, u, ate, segmentos), bateu = livre < ate - 0.25;
  // Encostado na parede, o corpo fica do lado de cá.
  const metros = bateu ? Math.max(0, livre - 0.25) : ate;
  return { ponto: deMetros({ x: a.x + u.x * metros, y: a.y + u.y * metros }), metros: bateu ? Math.floor(metros) : Math.round(metros) };
}

const abertura = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** Onde a fuga termina nesta direção: o Andar inteiro, para longe da sombra. `null` = não dá para completar. */
export function pontoDaFuga(de: PontoAxial, direcao: number, rumo: number, metros: number, segmentos: readonly Segmento[]): PontoAxial | null {
  if (metros < 1 || abertura(direcao, rumo) <= 90) return null;
  const a = emMetros(de), r = (direcao * Math.PI) / 180, fim = pararNaParede(de, deMetros({ x: a.x + Math.cos(r) * metros, y: a.y + Math.sin(r) * metros }), metros, segmentos);
  return fim.metros >= metros ? fim.ponto : null;
}

/** Onde a granada cai com 0, 1, 2 e 3 m de desvio nesta direção, e quem cada queda pega. A parede segura o desvio e a explosão. */
export function quedasDoArremesso(m: MagiaDoCombate, mira: PontoAxial, direcao: number, corpos: readonly { id: string; c: PontoAxial }[], segmentos: readonly Segmento[], doAr: readonly Segmento[]): { lugar: Lugar; atingidos: string[] }[] {
  return [0, 1, 2, 3].map((desvio) => {
    const c = desvio ? pararNaParede(mira, pontoDoDesvio(mira, desvio, direcao), desvio, segmentos).ponto : mira, lugar = areaDaMagia(m, c, "circulo", m.raio ?? 1, doAr);
    return { lugar, atingidos: corpos.filter((q) => dentroDoLugar(q.c, lugar)).map((q) => q.id) };
  });
}
