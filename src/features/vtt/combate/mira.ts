/** Onde a magia vai cair: o lugar que o ponteiro desenha e se ele serve. Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { type Segmento, ondeAVistaPara, paraAxial, paraMundo, poligonoVisivel, seVe } from "../dominio/visao";
import { type PM, adiante, deMetros, emMetros, metrosEntre } from "./area";
import type { Lugar } from "./efeitos";
import { emAxiais, espalhar } from "./espalhar";
import { BARREIRA, type MagiaDoCombate, type OndeNoMapa, noNivel } from "./magias";
import { SEM_SURTOS, type SurtosAoConjurar } from "./surtos";

/** O que a pessoa escolheu no painel antes de conjurar. */
export interface Preparo { escolha: number; nivel: number; esferas: number; forma: "parede" | "domo"; protegido: boolean; noObjeto: boolean; arma: string | null; /** PV ou Mana que se cede. */ quantidade: number; /** Em volta de quem conjura, e não num ponto. */ emVolta: boolean; /** Omissão: quem o alvo deixa de notar. */ quem: string | null; /** O que fazer com a energia absorvida. */ carga: "pa" | "tipo" | null; /** O que se anuncia ao conjurar. */ surtos: SurtosAoConjurar }
export const preparoInicial = (m: MagiaDoCombate, naVertente: number, noObjeto = false): Preparo =>
  ({ escolha: 0, nivel: m.niveis ? Math.max(1, Math.min(m.niveis.length, naVertente)) : 1, esferas: 3, forma: "parede", protegido: false, noObjeto, arma: null, quantidade: 1, emVolta: false, quem: null, carga: null, surtos: SEM_SURTOS });
/** O segundo clique dá a direção: parede, cone ou o lugar para onde o som vai. */
export const pedeRumo = (m: MagiaDoCombate, x: Preparo): boolean => (m.slug === BARREIRA && x.forma === "parede") || !!m.muro?.[x.escolha] || !!m.cone || !!m.destino;

/** De que jeito se aponta com estas escolhas. */
export function ondeMirar(m: MagiaDoCombate, x: Preparo): Exclude<OndeNoMapa, "sonda"> {
  if (x.emVolta && m.emVolta) return "aura";
  if (x.noObjeto || m.uso === "alvo") return m.onde === undefined && m.noObjeto ? "ponto" : "nada";
  if (m.onde === "sonda") return x.escolha === 0 ? "aura" : "dispositivo";
  return m.onde ?? "nada";
}
export const pedeClique = (m: MagiaDoCombate, x: Preparo) => { const o = ondeMirar(m, x); return o !== "nada" && o !== "aura" && o !== "dois" && o !== "gente"; };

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

/** `centro`: onde clicou, ou onde o ponteiro está. `rumo`: com o centro já fixo, o ponteiro gira a parede. */
export function mirar(m: MagiaDoCombate, x: Preparo, de: PontoAxial, centro: PontoAxial | null, rumo: PontoAxial | null, corpos: readonly Corpo[], segmentos: readonly Segmento[], /** O que segura o ar: a janela conta. */ doAr: readonly Segmento[] = segmentos): Mirada {
  const linha = noNivel(m, x.nivel), onde = ondeMirar(m, x), nada: Mirada = { lugar: null, metros: 0, fora: false, ocupado: false };
  if (onde === "nada" || onde === "dois" || onde === "gente") return nada;
  if (onde === "aura") return { ...nada, lugar: areaDaMagia(m, de, "circulo", m.raio ?? 1, doAr) };
  if (!centro) return nada;
  const metros = metrosEntre(de, centro), folga = linha.alcance === 1 ? (m.lado ? 1.4 : 0.6) : 0.3, fora = metros > linha.alcance + folga;
  const muro = m.muro?.[x.escolha] || 0;
  if (m.slug !== BARREIRA && !muro) {
    const lugar: Lugar = m.cone ? coneDaMagia(centro, rumo ?? adiante(centro, de, -1), m.cone, doAr) : m.lado && !x.noObjeto ? areaDaMagia(m, centro, "quadrado", m.lado, doAr)
      : onde === "area" || linha.raio ? areaDaMagia(m, centro, "circulo", linha.raio ?? (m.raios?.[x.escolha] || m.raio) ?? 1, doAr) : { c: centro, forma: "ponto", tam: 0 };
    if (m.destino && rumo) { lugar.a = centro; lugar.b = rumo; lugar.c = rumo; }
    if (m.destino) return { lugar, metros, fora: fora || (!!rumo && metrosEntre(de, rumo) > linha.alcance + folga), ocupado: false };
    return { lugar, metros, fora: fora || !seVe(paraMundo(de), paraMundo(centro), segmentos), ocupado: false };
  }
  const c = emMetros(centro);
  if (x.forma === "domo" && !muro) {
    const r = linha.domo ?? 1;
    return { lugar: { c: centro, forma: "domo", tam: r }, metros, fora, ocupado: corpos.some((q) => Math.abs(metrosEntre(q.c, centro) - r) < 0.42) };
  }
  const eu = emMetros(de), alvo = rumo && metrosEntre(rumo, centro) > 0.35 ? emMetros(rumo) : null;
  // Sem rumo, a parede nasce de frente para quem conjura.
  const v = alvo ? { x: alvo.x - c.x, y: alvo.y - c.y } : { x: -(c.y - eu.y), y: c.x - eu.x }, n = Math.hypot(v.x, v.y) || 1, u = { x: v.x / n, y: v.y / n };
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
