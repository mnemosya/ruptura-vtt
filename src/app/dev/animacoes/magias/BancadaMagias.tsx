"use client";

/**
 * As magias sobre o MapaHex real, nos lugares e na escala das pranchetas (44
 * px por metro, com as paredes do galpão), para pôr as duas lado a lado.
 * `?cena=estase&t=3` abre parada nesse instante; `k`, `x` e `y` mudam a escala
 * e o centro; `limpo` tira a barra. Sem `t`, toca e encerra na hora da prancheta.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ateParede, em, faixa, type Magia, mix, type Pessoa, type Pt, type Reta, rumoDe, vai } from "@/features/vtt/combate/animacao/magias/base";
import { arpao, campoCongelado, claraoDifuso, conducao, estouro, fixacao, instalado, marDeFogo, ondaAmpla, puxar } from "@/features/vtt/combate/animacao/magias/arsenal";
import { esporos } from "@/features/vtt/combate/animacao/magias/biotica";
import { enterrada, estase, giratoria, troca } from "@/features/vtt/combate/animacao/magias/cinetica";
import { crioforma, encostar, type FormaDoGelo, saturacao } from "@/features/vtt/combate/animacao/magias/energetica";
import { assombrar, BATE_EM, chaveDoSusto, comando, FIM_DE, gaiola, grito, manada, marionete, nublar, SAI, veu } from "@/features/vtt/combate/animacao/magias/cognitiva3";
import { fantasma, hesitacao, muralha, muralhaUsada, tunel, VOLTA } from "@/features/vtt/combate/animacao/magias/cognitiva";
import { barreira, estilhacar } from "@/features/vtt/combate/animacao/magias/material";
import { enlace, isolar, marcador, pacote, ruidoso, ultimoCiclo } from "@/features/vtt/combate/animacao/magias/sinaptica";
import { blackout, chaveDoEvitado, ANTECIPA, laplace, redline, usurpacao } from "@/features/vtt/combate/animacao/magias/sinaptica3";
import { resistida } from "@/features/vtt/combate/animacao/magias/vertentes";
import type { CenaDeAtaque } from "@/features/vtt/combate/animacao/motor";
import { ROTULOS, RT } from "@/features/vtt/combate/animacao/motor";
import type { PintorDoCombate } from "@/features/vtt/combate/animacao/pintorDoCombate";
import { deMetros } from "@/features/vtt/combate/area";
import type { ParedeCena } from "@/features/vtt/dominio/paredes";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";
import { segmentosQueTapam } from "@/features/vtt/dominio/visao";
import { type CenaMapa, type EstadoVisualToken, MapaHex } from "@/features/vtt/mapa/MapaHex";

const M = Math.sqrt(3) * 26, nada = () => {};
/** As paredes do galpão das pranchetas. */
const PAREDES: Reta[] = [[1, 1, 41, 1], [41, 1, 41, 24], [41, 24, 1, 24], [1, 24, 1, 1], [14, 1, 14, 10.5], [28, 1, 28, 10.5], [17, 14.5, 17, 24], [30, 14.5, 30, 24],
  ...([[10.5, [7, 9, 20, 22, 33, 35]], [14.5, [9, 11, 23, 25, 35, 37]]] as [number, number[]][]).flatMap(([y, v]) => { const s: Reta[] = []; let x = 1; for (let i = 0; i < v.length; i += 2) { s.push([x, y, v[i], y]); x = v[i + 1]; } return [...s, [x, y, 41, y] as Reta]; })];
const p = (id: string, x: number, y: number): Pessoa => ({ id, em: [x, y], raio: RT });
const KE = p("KE", 18.5, 12.3), VI = p("VI", 25, 11.6), BA = p("BA", 25.5, 12.466);

interface Cena { gente: (Pessoa & { /** Graus. */ g?: number })[]; avisos?: [string, number][]; /** Magias que tocam depois da primeira. */ depois?: [number, Magia][]; c: Pt; magia?: Magia; fim?: number; golpes?: number[]; /** Fim da volta. */ T: number; rajada?: "ignea" | "gelida" | "eletrica"; /** Quantas em órbita e quantas vão. */ esferas?: [number, number] }
const gelo = (forma: FormaDoGelo, C: Pt): Cena => { const ke = p("KE", 19.5, 12.6), e = forma === "degraus" ? encostar(C, PAREDES) : null; return { gente: [ke, p("VI", 21, 8.5)], c: [21, 11.2], magia: crioforma({ de: ke, forma, centro: e?.centro ?? C, giro: e?.giro ?? 0 }), golpes: [5.5], fim: 6.3, T: 8 }; };
const g = (q: Pessoa, graus: number) => ({ ...q, g: graus }), graus = (a: Pt, b: Pt) => rumoDe(a, b) * 180 / Math.PI;
/** Os lugares de ATM, ATG, ATJ e ATK: a célula `q, r` a partir do meio da sala de cima. */
const H = (id: string, q: number, r: number): Pessoa => p(id, 19.5 + q + r / 2, 6.055 + r * Math.sqrt(3) / 2), naSala = (x: number, y: number): Pt => [19.5 + x, 6.055 + y];
const explode = (tipo: Parameters<typeof estouro>[0]["tipo"], raio: number, de: Pessoa, centro: Pt, alvos: Pessoa[], c: Pt, T = 3.2): Cena => ({ gente: [de, ...alvos], c, magia: estouro({ tipo, de, centro, raio, alvos: alvos.map((quem) => ({ quem, leva: true })), paredes: PAREDES }), T });
const dois = (tipo: "explosiva" | "luz" | "irritante" | "carga") => explode(tipo, 2, H("KE", -3, 0), naSala(0.5, 0), [H("VI", 1, -1), H("BA", 0, 1)], naSala(-0.2, 0.2));
const tres = (tipo: "criogenica" | "acido" | "choque" | "pem") => explode(tipo, 3, H("KE", -3, 1), naSala(1.4, 0.866), [H("VI", 1, 0), H("BA", 1, 2)], naSala(0.9, 0.6));
const abre = (c: Pt, a: number, R: number): Pt[] => [c, ...Array.from({ length: 31 }, (_, i) => { const x = a + (i / 30 - 0.5) * Math.PI / 4; return em(c, x, ateParede(c, x, R, PAREDES)); })];
const SUSTOS: [string, number][] = [[1.7, 0, 25], [3.4, 1, 200], [5.1, 2, -30]].map(([em, n, a]) => [chaveDoSusto(n, a * Math.PI / 180), em]);
const impulso = (medo: boolean): Cena => { const ke = p("KE", 16.6, 13.2), f = p("VE", 21.6, 12.5), l = [p("BA", 26.2, 11.6), p("CA", 26.6, 13.5), p("VI", 24.6, 13.7)]; return { gente: [g(ke, graus(ke.em, f.em)), p("MV", 15.6, 12.1), f, ...l.map((q) => g(q, graus(q.em, f.em)))], c: [21.5, 12.6], magia: manada({ de: ke, fonte: f, alvos: l.map((quem) => ({ quem, pega: true })), medo }), avisos: medo ? [[`${BATE_EM}BA`, 4.3]] : [], fim: 6.6, T: 8 }; };
/** `t`: o instante pedido, para quem anda durante a cena; `null` ao tocar. */
const CENAS: Record<string, (t: number | null) => Cena> = {
  explosiva: () => dois("explosiva"), criogenica: () => tres("criogenica"), acido: () => tres("acido"), choque: () => tres("choque"), luz: () => dois("luz"), irritante: () => dois("irritante"), pem: () => tres("pem"), remota: () => dois("carga"),
  fumaca: () => explode("fumaca", 5, H("KE", -3, 0), naSala(2.2, 0), [H("VI", 2, -1), H("BA", 3, 1)], naSala(1.7, -0.155)),
  explodeMina: () => explode("mina", 2, H("KE", -3, 0), naSala(0.3, 0), [p("VI", 21.6, 6.055)], naSala(0.3, 0.2)),
  mina: () => ({ gente: [H("KE", -3, 0)], c: naSala(0.3, 0.2), magia: instalado({ tipo: "mina", centro: naSala(0.3, 0), raio: 2, paredes: PAREDES, oculta: false }), fim: 3, T: 4 }),
  minaOculta: () => ({ gente: [H("KE", -3, 0)], c: naSala(0.3, 0.2), magia: instalado({ tipo: "mina", centro: naSala(0.3, 0), raio: 2, paredes: PAREDES, oculta: true }), fim: 3, T: 4 }),
  carga: () => ({ gente: [H("KE", -3, 0)], c: naSala(0.3, 0.2), magia: instalado({ tipo: "carga", centro: naSala(0.3, 0), raio: 2, paredes: PAREDES, oculta: false }), fim: 3, T: 4 }),
  clarao: () => { const ke = p("KE", 19, 6.921), vi = p("VI", 21.5, 6.055), ba = p("BA", 21, 5.189), a = (rumoDe(ke.em, vi.em) + rumoDe(ke.em, ba.em)) / 2; return { gente: [ke, vi, ba], c: naSala(0.9, 0.2), magia: claraoDifuso({ de: ke, centro: ke.em, rumo: a, alcance: 4, area: abre(ke.em, a, 4), alvos: [vi, ba].map((quem) => ({ quem, leva: true })) }), T: 1.5 }; },
  ampla: () => { const ke = H("KE", -2, 0), vi = H("VI", 1, 0); return { gente: [ke, vi], c: naSala(0, 0.2), magia: ondaAmpla({ de: ke, centro: ke.em, rumo: 0, alcance: 4, area: abre(ke.em, 0, 4), alvos: [{ quem: vi, leva: true, ate: null }] }), T: 1.5 }; },
  amplaEmpurra: () => { const ke = H("KE", -2, 0), vi = H("VI", 1, 0); return { gente: [ke, vi], c: naSala(1, 0.2), magia: ondaAmpla({ de: ke, centro: ke.em, rumo: 0, alcance: 4, area: abre(ke.em, 0, 4), alvos: [{ quem: vi, leva: true, ate: [vi.em[0] + 3, vi.em[1]] }] }), T: 1.5 }; },
  campo: () => { const ke = H("KE", -2, 0); return { gente: [ke, H("VI", 1, 0)], c: naSala(0, 0.2), magia: campoCongelado({ centro: ke.em, rumo: 0, alcance: 4, area: abre(ke.em, 0, 4) }), fim: 2.6, T: 3.2 }; },
  marDeFogo: () => ({ gente: [H("KE", -2, 0), H("VI", 1, 0)], c: naSala(0, 0.2), magia: marDeFogo({ centro: naSala(1, 0), raio: 1, paredes: PAREDES }), fim: 2.6, T: 3.2 }),
  arpao: () => { const de = H("KE", -2, 0), alvo = H("VI", 2, 0); return { gente: [de, alvo], c: naSala(0, 0.2), magia: arpao({ de, alvo, ponto: null }), fim: 2.6, T: 3.2 }; },
  conducao: () => { const de = H("KE", -1, 0), alvo = H("VI", 1, 0); return { gente: [de, alvo], c: naSala(0, 0.2), magia: conducao({ de, alvo, resistiu: false }), T: 1.2 }; },
  puxar: () => { const de = H("KE", -2, 0), alvo = H("VI", 2, 0); return { gente: [de, alvo], c: naSala(0, 0.2), magia: puxar({ de, alvo, ate: naSala(0, 0) }), T: 1.2 }; },
  fixacao: () => { const de = p("KE", 17, 6.921), alvo = p("VI", 18.5, 9.519), dy = 10.47 - alvo.em[1]; return { gente: [de, alvo], c: [19, 8.35], magia: fixacao({ de, alvo, parede: [alvo.em[0] + dy / Math.sqrt(3), 10.47] }), fim: 2.6, T: 3.2 }; },
  fantasma: () => { const ke = p("KE", 18.2, 12.5), ba = p("BA", 23.6, 12.4); return { gente: [p("MV", 17, 13.6), g(p("CA", 25.5, 13.4), 180), ke, g(ba, 180)], c: [21.6, 12.5], magia: fantasma({ de: ke, alvo: ba }), T: 6.5 }; },
  hesitacao: () => { const ke = p("KE", 18.4, 11.6), ve = p("VE", 21.9, 12.9), ba = p("BA", 26, 12.35); return { gente: [g(ke, graus(ke.em, ba.em)), g(ve, graus(ve.em, ba.em)), g(p("CA", 28.5, 11.35), 176), g(ba, graus(ba.em, ve.em))], c: [23, 12.5], magia: hesitacao({ de: ke, alvo: ba }), T: 7 }; },
  tunel: (t) => {
    const ke = p("KE", 17, 12.6), ba = p("BA", 22, 12.5), u = vai(faixa(t ?? 0, 2.9, 4.5)), w = vai(faixa(t ?? 0, 2.6, 4.4)), a = Math.sin(faixa(t ?? 0, 4.9, 5.4) * Math.PI);
    const mv = p("MV", mix(19.2, 21.1, w) + 0.5 * a, mix(14, 13.5, w) - 0.45 * a);
    return { gente: [ke, g(p("CA", 23.3, 11.4), 160), g(mv, graus(mv.em, ba.em)), g(p("VE", mix(26.4, 25.6, u), mix(11.7, 13.7, u)), 180), g(ba, 200)], c: [22, 12.6], magia: tunel({ de: ke, alvo: ba, foco: "VE" }), avisos: [[`${VOLTA}MV`, 4.95]], fim: 6.4, T: 8 };
  },
  muralha: () => { const ke = p("KE", 18.5, 12.99), mv = p("MV", 21, 13.856), ca = p("CA", 26, 12.124); return { gente: [ke, p("VE", 21, 12.124), mv, g(ca, graus(ca.em, mv.em))], c: [22.2, 12.8], magia: muralha({ de: ke, alvo: mv }), depois: [[2.9, muralhaUsada({ de: ca, alvo: mv })]], T: 7 }; },
  ruido: (t) => { const ke = p("KE", 15.2, 12.6), u = vai(faixa(t ?? 0, 2.1, 6.2)); return { gente: [ke, g(p("VI", 21.7, 13.6), 205), g(p("BA", mix(26.7, 20.8, u), mix(11.8, 12.4, u)), 174)], c: [21.5, 12.5], magia: ruidoso({ de: ke, centro: [23, 12.5], raio: 5, pol: null }), fim: 6.6, T: 8 }; },
  isolar: (t) => { const ke = p("KE", 15.6, 12.8), mq = p("MQ", 23.6, 12.3), a = t ?? 0; return { gente: [ke, g(p("BA", 27.5, 13.4), 200), g(mq, 172 + 26 * Math.sin(a * 1.1) + 9 * Math.sin(a * 2.3 + 1))], c: [21.5, 12.5], magia: isolar({ de: ke, alvo: mq, fontes: [[26.3, 10.95], [21.3, 14.05]] }), fim: 6.6, T: 8 }; },
  pacote: () => { const ke = p("KE", 17.8, 13), ve = p("VE", 22.3, 11.9), mq = p("MQ", 25.4, 12.5); return { gente: [g(ke, graus(ke.em, mq.em)), ve, g(p("CA", 27.1, 11.7), 180), g(p("BA", 24, 13.7), 180), g(mq, graus(mq.em, ve.em))], c: [22.4, 12.6], magia: pacote({ de: ke, alvo: mq }), T: 7 }; },
  "ultimo-ciclo": (t) => { const ke = p("KE", 17.8, 13.1), uc = p("UC", 23.3, 12.3), ba = p("BA", 26.5, 11.9); return { gente: [g(ke, graus(ke.em, uc.em)), g(ba, graus(ba.em, uc.em)), g(p("CA", 26.9, 13.5), 180), g(uc, mix(0, graus(uc.em, ba.em), vai(faixa(t ?? 0, 3.1, 3.45))))], c: [22.5, 12.6], magia: ultimoCiclo({ de: ke, alvo: uc }), fim: 4.35, T: 8 }; },
  enlace: () => { const ke = p("KE", 19.2, 12.6), ve = p("VE", 23.4, 8.4), mv = p("MV", 21.2, 16.8); return { gente: [ke, g(ve, 90), g(mv, -60), g(p("BA", 26, 12.12), 180)], c: [22.6, 12.6], magia: enlace({ de: ke, gente: [ke, ve, mv] }), depois: [[2.45, marcador({ quem: "KE", gente: [ke, ve, mv], em: [26, 12.12], alvo: p("BA", 26, 12.12), giro: Math.PI })], [5, marcador({ quem: "MV", gente: [ke, ve, mv], em: [19.5, 18.19], alvo: null, giro: 0 })]], T: 7 }; },
  "enlace-marca": (t) => { const ke = p("KE", 19.2, 12.6), ve = p("VE", 23.4, 8.4), mv = p("MV", 21.2, 16.8), u = vai(faixa(t ?? 0, 3.5, 4.6)); return { gente: [ke, g(ve, 90), g(mv, -60), g(p("BA", mix(26, 29.5, u), mix(12.12, 12.99, u)), 180)], c: [22.6, 12.6], magia: marcador({ quem: "KE", gente: [ke, ve, mv], em: [26, 12.12], alvo: p("BA", 26, 12.12), giro: Math.PI }), fim: 6.5, T: 7 }; },
  grito: () => { const ke = p("KE", 16.8, 12.6), l = [p("BA", 22.7, 11.9), p("CA", 24.3, 13.1), p("VI", 26.1, 12.2)]; return { gente: [ke, p("MV", 15.6, 13.6), ...l.map((q) => g(q, 180))], c: [21.4, 12.5], magia: grito({ de: ke, alvos: l.map((quem) => ({ quem, pega: true })) }), T: 7 }; },
  "grito-resistiu": () => { const ke = p("KE", 16.8, 12.6), l = [p("BA", 22.7, 11.9), p("CA", 24.3, 13.1), p("VI", 26.1, 12.2)]; return { gente: [ke, ...l.map((q) => g(q, 180))], c: [21.4, 12.5], magia: grito({ de: ke, alvos: l.map((quem, i) => ({ quem, pega: i !== 1 })) }), T: 4 }; },
  assombrar: () => { const ke = p("KE", 17.2, 12.5), ca = p("CA", 23.8, 12.5); return { gente: [ke, p("MV", 16, 13.6), g(p("BA", 29.3, 12.7), 180), g(ca, 180)], c: [22.4, 12.5], magia: assombrar({ de: ke, alvo: ca }), avisos: SUSTOS, fim: 7, T: 8 }; },
  gaiola: (t) => { const ke = p("KE", 18.2, 12.2), ba = p("BA", 25.6, 12.7); return { gente: [ke, p("VE", 17.4, 13.5), g(p("CA", mix(29.5, 27.6, vai(faixa(t ?? 0, 4, 5.4))), 11.5), 170), g(ba, 180)], c: [23, 12.5], magia: gaiola({ de: ke, alvo: ba }), fim: 6.3, T: 8 }; },
  marionete: () => { const ke = p("KE", 19.6, 12.5), ba = p("BA", 23.8, 12.6); return { gente: [ke, g(p("VE", 18.4, 13.6), -6), g(p("CA", 27.6, 11.6), 180), g(ba, 180)], c: [23, 12.5], magia: marionete({ de: ke, alvo: ba }), fim: 6.6, T: 8 }; },
  comando: () => { const ke = p("KE", 18.8, 12.6), l = [p("BA", 24.2, 12.6), p("CA", 26.2, 11.5), p("VI", 21.9, 11.7)]; return { gente: [ke, p("VE", 17.6, 13.7), ...l.map((q) => g(q, 180))], c: [23, 12.5], magia: comando({ de: ke, alvos: l.map((quem) => ({ quem, pega: true })) }), avisos: [[`${FIM_DE}BA`, 3.7], [`${FIM_DE}CA`, 5.3]], fim: 6.9, T: 8 }; },
  atracao: () => impulso(false), medo: () => impulso(true),
  veu: () => { const ke = p("KE", 18.5, 12.99), ve = p("VE", 21, 12.124), mv = p("MV", 21, 13.856); return { gente: [ke, ve, mv, g(p("CA", 26, 12.124), 180)], c: [22.2, 12.8], magia: veu({ de: ke, alvos: [ke, ve, mv] }), avisos: [[`${BATE_EM}VE`, 3.3]], fim: 6.5, T: 7 }; },
  nublar: (t) => { const ke = p("KE", 22.5, 12.99), ve = p("VE", 21.5, 12.99), mv = p("MV", 22, 13.856), ba = p("BA", mix(28, 24.2, vai(faixa(t ?? 0, 2.2, 4.4))), 11.6); return { gente: [ke, ve, mv, g(ba, 170)], c: [23.5, 12.4], magia: nublar({ de: ke, raio: 3, protegidos: [ke, ve, mv], pegos: [{ quem: ba, pega: true }] }), avisos: [[`${SAI}VE`, 5.7]], fim: 7.3, T: 8 }; },
  blackout: (t) => { const ke = p("KE", 4.6, 12.6), mq = p("MQ", mix(33.2, 39.4, vai(faixa(t ?? 0, 2.4, 5.6))), 12.55); return { gente: [ke, g(p("VI", 24.2, 12.4), 190), g(p("BA", 29, 13.3), 180), g(p("CA", 17.4, 6.2), 120), p("VE", 5.4, 13.9), { ...mq, maquina: true }], c: [21, 12.5], magia: blackout({ de: ke, centro: [22, 12.5], raio: 15, aparelhos: [[12.4, 10.95], [20.4, 14.05], [26.6, 10.95], [31.5, 14.05], [21.2, 3.4], [18.4, 21.2], [38.7, 10.95], [3.1, 14.05]] }), fim: 6.7, T: 8 }; },
  usurpacao: () => { const ke = p("KE", 17.8, 13), ve = p("VE", 22.3, 11.9), mq = p("MQ", 25.4, 12.5), ba = p("BA", 24, 13.7); return { gente: [g(ke, graus(ke.em, mq.em)), ve, g(p("CA", 27.1, 11.7), 180), g(ba, 180), g(mq, graus(mq.em, ve.em))], c: [22.4, 12.6], magia: usurpacao({ de: ke, alvo: mq, novo: ba }), T: 7 }; },
  laplace: (t) => {
    const um = vai(faixa(t ?? 0, 3.4, 4.2)), ke = p("KE", mix(18.6, 21.1, um), mix(12.2, 12.5, um)), mv = p("MV", 17.6, 13.8), ba = p("BA", 26.6, 11.6), ca = p("CA", 27.9, 13.4);
    return { gente: [g(ke, (t ?? 0) < 3 ? 5 : (t ?? 0) < 4.6 ? 6.8 : graus(ke.em, ca.em)), g(mv, graus(mv.em, ba.em)), g(ba, 180), g(ca, graus(ca.em, ke.em))], c: [22.5, 13], magia: laplace({ de: ke }), avisos: [[`${ANTECIPA}1`, 4.9], [chaveDoEvitado("a", "MV", em(mv.em, rumoDe(mv.em, ba.em), RT * 1.5), [27.1, 10.6]), 7.1]], fim: 9.2, T: 10 };
  },
  redline: (t) => { const ke = p("KE", 17.8, 13.1), a = vai(faixa(t ?? 0, 1.75, 2.1)), b = vai(faixa(t ?? 0, 3.2, 3.55)), mq = p("MQ", mix(mix(20.2, 22.4, a), 23.5, b), mix(mix(12.5, 11.7, a), 13.3, b)); return { gente: [ke, g(p("BA", 26.5, 11.9), 180), g(p("CA", 26.9, 13.5), 180), mq], c: [22.5, 12.6], magia: redline({ de: ke, alvo: mq }), fim: 5.7, T: 8 }; },
  "sinaptica-resistiu": () => ({ gente: [KE, VI, BA], c: [22.5, 12.2], magia: resistida({ de: KE, alvo: VI, vertente: "sinaptica" }), T: 3 }),
  "cognitiva-resistiu": () => ({ gente: [KE, VI, BA], c: [22.5, 12.2], magia: resistida({ de: KE, alvo: VI, vertente: "cognitiva" }), T: 3 }),
  ignea: () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], rajada: "ignea", T: 5 }),
  gelida: () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], rajada: "gelida", T: 5 }),
  eletrica: () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], rajada: "eletrica", T: 3 }),
  giratoria: () => { const ke = p("KE", 23.5, 19), vi = p("VI", 24.5, 19); return { gente: [ke, vi, p("BA", 19.2, 16.6)], c: [23.5, 19.2], magia: giratoria({ de: ke, empurrados: [{ quem: vi, ate: [27.5, 19] }] }), fim: 6.7, T: 8 }; },
  estilhacar: () => { const ke = p("KE", 24.5, 8.8), vi = p("VI", 22, 4.6), ba = p("BA", 21.2, 6.2); return { gente: [ke, vi, ba], c: [22.5, 6.2], magia: estilhacar({ de: ke, fonte: [25.9, 5.2], rumo: Math.PI, alvos: [{ quem: vi, pega: true }, { quem: ba, pega: true }], paredes: PAREDES }), T: 7 }; },
  esporos: () => ({ gente: [KE, VI, BA], c: [22.5, 13], magia: esporos({ de: KE, centro: [24, 13.2], ofuscados: [VI, BA], paredes: PAREDES }), fim: 6.2, T: 8 }),
  estase: () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], magia: estase({ de: KE, alvo: VI }), fim: 5.3, T: 7 }),
  "estase-resistiu": () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], magia: estase({ de: KE, alvo: VI, resistiu: true }), T: 3 }),
  troca: () => { const a = p("VE", 19.5, 17), b = p("BA", 27, 21.5), ke = p("KE", 22, 22); return { gente: [ke, b, a], c: [23.25, 19.25], magia: troca({ de: ke, a, b, resistiu: false }), T: 4 }; },
  "troca-resistiu": () => { const a = p("VE", 19.5, 17), b = p("BA", 27, 21.5), ke = p("KE", 22, 22); return { gente: [ke, b, a], c: [23.25, 19.25], magia: troca({ de: ke, a, b, resistiu: true }), T: 4 }; },
  "enterrada-parede": () => { const ke = p("KE", 20, 18.5), vi = p("VI", 25, 19); return { gente: [ke, vi], c: [24.5, 18.2], magia: enterrada({ de: ke, alvo: vi, ate: [29.5, 19], parede: true, resistiu: false }), T: 7 }; },
  "enterrada-chao": () => { const ke = p("KE", 20, 18.5), vi = p("VI", 25, 19); return { gente: [ke, vi], c: [24.5, 18.2], magia: enterrada({ de: ke, alvo: vi, ate: null, parede: false, resistiu: false }), T: 7 }; },
  "enterrada-resistiu": () => { const ke = p("KE", 20, 18.5), vi = p("VI", 25, 19); return { gente: [ke, vi], c: [24.5, 18.2], magia: enterrada({ de: ke, alvo: vi, ate: null, parede: false, resistiu: true }), T: 3 }; },
  barreira: () => { const ke = p("KE", 18.5, 12.5); return { gente: [ke, VI, BA], c: [22, 12.5], magia: barreira({ de: ke, forma: { a: [22, 10.5], b: [22, 14.5] } }), golpes: [5], fim: 5.8, T: 8 }; },
  domo: () => { const ke = p("KE", 19.6, 19.2); return { gente: [ke, p("VI", 27, 18.4)], c: [23.9, 19.2], magia: barreira({ de: ke, forma: { centro: [23.5, 19.2], raio: 2 } }), golpes: [5], fim: 5.8, T: 8 }; },
  bloco: () => gelo("bloco", [21, 10.5]), coluna: () => gelo("coluna", [22.6, 12.45]), degraus: () => gelo("degraus", [23.15, 11.3]), rampa: () => gelo("rampa", [22.6, 12.45]), superficie: () => gelo("superficie", [22.6, 12.5]),
  alta: () => { const ke = p("KE", 13.5, 12.4); return { gente: [ke, VI, BA, p("MV", 20.5, 13.2)], c: [22, 12.5], magia: saturacao({ de: ke, centro: [23.5, 12.5], alta: true }), fim: 6.4, T: 8 }; },
  baixa: () => { const ke = p("KE", 13.5, 12.4); return { gente: [ke, VI, BA, p("MV", 20.5, 13.2)], c: [22, 12.5], magia: saturacao({ de: ke, centro: [23.5, 12.5], alta: false }), fim: 6.4, T: 8 }; },
  esferas: () => ({ gente: [KE, VI, BA], c: [21.9, 12.2], esferas: [5, 2], T: 6 }),
};

const token = ({ id, em, g: olha = 0 }: Cena["gente"][number]): TokenApresentacao => ({
  id, nome: id, sigla: id, lado: id === "KE" || id === "MV" || id === "VE" ? "pj" : "pn", vertente: "energetica", tamanho: "medio", pos: deMetros({ x: em[0], y: em[1] }), offset: { q: 0, r: 0 }, orientacao: 0, direcao: -olha / 60,
  pegadaPersonalizada: null, retrato: null, retratoImageId: null, origemRetrato: "nenhum", pv: 14, pvMax: 20, pe: null, peMax: null, mana: null, manaMax: null,
  condicoes: [], visivel: true, bloqueado: false, characterId: null, pvPublico: true, pePublico: false, manaPublica: true, podeControlar: true, revision: 1, estilo: null,
} as unknown as TokenApresentacao);
const PAREDES_DO_MAPA = PAREDES.map(([a, b, c, d], i) => ({ id: `p${i}`, sceneId: "bancada", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: [deMetros({ x: a, y: b }), deMetros({ x: c, y: d })] })) as unknown as ParedeCena[];
const SEGMENTOS = segmentosQueTapam(PAREDES_DO_MAPA, []);
const ESTADO = { selecionado: false, sobCursor: false, turnoAtual: false, podeAgir: false, jaAgiu: false, fragmentado: false, alvo: false } as EstadoVisualToken;

function ataque(nome: string, x: Cena, id: string): CenaDeAtaque {
  const noAxial = (q: Pessoa) => ({ id: q.id, em: { x: q.em[0], y: q.em[1] }, raio: q.raio });
  return { id, golpe: false, de: noAxial(KE), arma: x.rajada ?? "esfera", linhas: [{ alvo: noAxial(VI), fim: "acerta", disparos: x.esferas?.[1] ?? 1, lado: 1, rotulo: ROTULOS.acerta, quina: null, cobertura: null, apara: null, critico: null }] };
}
interface Pedido { cena: string; t: number | null; k: number; c: Pt | null }

export function BancadaMagias({ inicial }: { inicial: Record<string, string | undefined> }) {
  const [q, setQ] = useState<Pedido>({ cena: inicial.cena && inicial.cena in CENAS ? inicial.cena : "estase", t: inicial.t === undefined ? null : Number(inicial.t), k: Number(inicial.k ?? 44), c: inicial.x ? [Number(inicial.x), Number(inicial.y)] : null });
  const [vez, setVez] = useState(0), [camera, setCamera] = useState({ zoom: 1, x: 0, y: 0 });
  const raiz = useRef<HTMLDivElement>(null), palco = useRef<HTMLDivElement>(null), pintor = useRef<PintorDoCombate | null>(null);
  const x = useMemo(() => CENAS[q.cena](q.t), [q.cena, q.t]), [cx, cy] = q.c ?? x.c;
  const mapa = useMemo(() => ({ nome: "Bancada das magias", largura: 44, altura: 29, tokens: x.gente.map(token), objetos: [] }) as unknown as CenaMapa, [x]);

  useLayoutEffect(() => {
    const svg = raiz.current?.querySelector<SVGSVGElement>("svg.rv-mapa");
    if (!svg) return;
    const enquadrar = () => {
      const v = svg.viewBox.baseVal, k = Math.min(svg.clientWidth / v.width, svg.clientHeight / v.height);
      if (k) setCamera({ zoom: q.k / M / k, x: v.x + v.width / 2 - (cx * q.k) / k, y: v.y + v.height / 2 - (cy * q.k) / k });
    };
    enquadrar();
    const medida = new ResizeObserver(enquadrar);
    medida.observe(svg);
    return () => medida.disconnect();
  }, [cx, cy, q.k]);

  const noPalco = useCallback(() => ({ el: palco.current, paredes: SEGMENTOS, gente: () => x.gente }), [x]);
  useEffect(() => {
    const d = pintor.current;
    if (!d) return;
    if (q.t === null) d.limpar();
    const orbita = (n: number, presas: { cena: string; alvos: { id: string; q: number }[] }[]) => d.porEsferas([{ id: "o", de: "KE", raio: RT, n, presas }], noPalco());
    if (q.t !== null) {
      // As telas das magias em cadeia contam no mesmo relógio da prancheta.
      const agora = x.depois?.filter(([em]) => em <= q.t!).at(-1)?.[1] ?? x.magia;
      if (agora) d.mostrarMagia(agora, agora === x.magia ? q.t : agora.inicio + q.t - x.depois!.find(([, m]) => m === agora)![0], noPalco(), x.fim, x.golpes?.filter((g) => g <= q.t!), x.avisos?.filter(([, em]) => em <= q.t!));
      else if (x.rajada) d.mostrar(ataque(q.cena, x, "a"), q.t, noPalco());
      return;
    }
    const horas: ReturnType<typeof setTimeout>[] = [], em = (s: number, fn: () => void) => horas.push(setTimeout(fn, s * 1000));
    if (x.magia) {
      const { inicio } = x.magia;
      d.porMagia("m", x.magia, noPalco());
      x.golpes?.forEach((g) => em(g - inicio, () => d.golpearMagia("m")));
      x.avisos?.forEach(([a, s]) => em(s - inicio, () => d.avisarMagia("m", a)));
      x.depois?.forEach(([s, m], i) => em(s - inicio, () => d.porMagia(`d${i}`, m, noPalco())));
      if (x.fim) em(x.fim - inicio, () => d.acabarMagia("m"));
    } else if (x.rajada) d.tocar(ataque(q.cena, x, `a${vez}`), noPalco());
    else if (x.esferas) {
      const [n, vao] = x.esferas;
      orbita(n, []);
      em(2, () => orbita(n - vao, [{ cena: "a", alvos: [{ id: "VI", q: vao }] }]));
      em(3.2, () => d.tocar(ataque(q.cena, x, "a"), noPalco()));
      em(5.5, () => orbita(0, []));
    }
    return () => horas.forEach(clearTimeout);
  }, [q.cena, q.t, x, vez, noPalco]);
  useEffect(() => { (window as unknown as { magias: unknown }).magias = { por: setQ, tocar: () => setVez((v) => v + 1) }; }, []);

  const pan = useMemo(() => ({ x: camera.x, y: camera.y }), [camera]), estado = useCallback(() => ESTADO, []);
  return (
    <div className="rv-mesa an-raiz" ref={raiz}>
      <div className="rv-palco">
        <MapaHex key={q.cena} cena={mapa} zoom={camera.zoom} pan={pan} onPan={nada} selecionadoId={null} hoverId={null} alvoIds={[]} estadoPorToken={estado} celulasRealce={[]} tipoRealce="alcance"
          onSelecionarToken={nada} ferramenta="interagir" onHoverToken={nada} onAtivarCartaoToken={nada} onFecharCartaoToken={nada}
          paredesJogo={{ paredes: PAREDES_DO_MAPA, aberturas: [] }} ataques={{ pintor, recorte: null }} />
      </div>
      <div className="cbt cbt-frente" ref={palco} />
      {inicial.limpo === undefined && (
        <div className="an-barra">
          <select aria-label="Magia" value={q.cena} onChange={(e) => setQ({ ...q, cena: e.target.value, t: null })}>{Object.keys(CENAS).map((n) => <option key={n}>{n}</option>)}</select>
          <button type="button" onClick={() => { setQ({ ...q, t: null }); setVez((v) => v + 1); }}>Tocar</button>
          <input type="range" aria-label="Instante" min={x.magia?.inicio ?? -0.6} max={x.T} step={0.01} value={q.t ?? 0} onChange={(e) => setQ({ ...q, t: Number(e.target.value) })} />
          <output>{q.t === null ? "tocando" : `${q.t.toFixed(2)} s`}</output>
        </div>
      )}
    </div>
  );
}
