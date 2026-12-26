/** Onde a magia vai cair: o lugar que o ponteiro desenha e se ele serve. Puro. */

import type { PontoAxial } from "../dominio/escalaMapa";
import { type Segmento, paraMundo, seVe } from "../dominio/visao";
import { type PM, adiante, deMetros, emMetros, metrosEntre } from "./area";
import type { Lugar } from "./efeitos";
import { BARREIRA, type MagiaDoCombate, noNivel } from "./magias";

/** O que a pessoa escolheu no painel antes de conjurar. */
export interface Preparo { escolha: number; nivel: number; esferas: number; forma: "parede" | "domo"; protegido: boolean; noObjeto: boolean; arma: string | null }
export const preparoInicial = (m: MagiaDoCombate, naVertente: number, noObjeto = false): Preparo =>
  ({ escolha: 0, nivel: m.niveis ? Math.max(1, Math.min(m.niveis.length, naVertente)) : 1, esferas: 3, forma: "parede", protegido: false, noObjeto, arma: null });

/** De que jeito se aponta com estas escolhas. */
export function ondeMirar(m: MagiaDoCombate, x: Preparo): "nada" | "aura" | "area" | "ponto" | "dispositivo" | "porta" {
  if (x.noObjeto || m.uso === "alvo") return m.onde === undefined && m.noObjeto ? "ponto" : "nada";
  if (m.onde === "sonda") return x.escolha === 0 ? "aura" : "dispositivo";
  return m.onde ?? "nada";
}
export const pedeClique = (m: MagiaDoCombate, x: Preparo) => { const o = ondeMirar(m, x); return o !== "nada" && o !== "aura"; };

export interface Mirada { lugar: Lugar | null; metros: number; fora: boolean; ocupado: boolean }
type Corpo = { c: PontoAxial };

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
export function mirar(m: MagiaDoCombate, x: Preparo, de: PontoAxial, centro: PontoAxial | null, rumo: PontoAxial | null, corpos: readonly Corpo[], segmentos: readonly Segmento[]): Mirada {
  const linha = noNivel(m, x.nivel), onde = ondeMirar(m, x), nada: Mirada = { lugar: null, metros: 0, fora: false, ocupado: false };
  if (onde === "nada") return nada;
  if (onde === "aura") return { ...nada, lugar: { c: de, forma: "circulo", tam: m.raio ?? 1 } };
  if (!centro) return nada;
  const metros = metrosEntre(de, centro), folga = linha.alcance === 1 ? (m.lado ? 1.4 : 0.6) : 0.3, fora = metros > linha.alcance + folga;
  if (m.slug !== BARREIRA) {
    const lugar: Lugar = m.lado && !x.noObjeto ? { c: centro, forma: "quadrado", tam: m.lado } : onde === "area" || linha.raio ? { c: centro, forma: "circulo", tam: linha.raio ?? m.raio ?? 1 } : { c: centro, forma: "ponto", tam: 0 };
    return { lugar, metros, fora: fora || !seVe(paraMundo(de), paraMundo(centro), segmentos), ocupado: false };
  }
  const c = emMetros(centro);
  if (x.forma === "domo") {
    const r = linha.domo ?? 1;
    return { lugar: { c: centro, forma: "domo", tam: r }, metros, fora, ocupado: corpos.some((q) => Math.abs(metrosEntre(q.c, centro) - r) < 0.42) };
  }
  const eu = emMetros(de), alvo = rumo && metrosEntre(rumo, centro) > 0.35 ? emMetros(rumo) : null;
  // Sem rumo, a parede nasce de frente para quem conjura.
  const v = alvo ? { x: alvo.x - c.x, y: alvo.y - c.y } : { x: -(c.y - eu.y), y: c.x - eu.x }, n = Math.hypot(v.x, v.y) || 1, u = { x: v.x / n, y: v.y / n };
  const meia = (linha.parede?.[0] ?? 2) / 2, da = ateBater(c, { x: -u.x, y: -u.y }, meia, segmentos), db = ateBater(c, u, meia, segmentos);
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
