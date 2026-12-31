/**
 * A TRAMA NO MAPA FÍSICO: distância até o Ponto de Acesso, câmeras e o que
 * elas mostram. Módulo puro.
 */
import { hexDistancia, type Hex } from "../../../lib/vtt/hex";
import type { PontoAxial } from "./escalaMapa";
import { distanciaMetros } from "./paredes";
import { projetarPegada, type Pegada } from "./pegada";
import { celulaDe, corpoDoToken } from "./semGrade";
import type { PontoDoMapa } from "./trama";
import { ondeAVistaPara, type Segmento } from "./visao";

/** Abertura da imagem de uma câmera, em graus, e até onde ela enxerga, em metros. */
export const CONE_CAMERA = 84;
export const ALCANCE_CAMERA_M = 20;

/** Metros inteiros do personagem até um ponto do mapa, para o alcance do Deck. */
export function metrosAteOPonto(t: { q: number; r: number; offsetQ?: number; offsetR?: number }, pegada: Pegada, ponto: PontoDoMapa, usaGrade: boolean): number {
  if (usaGrade) { const c = celulaDe(ponto); return Math.min(...projetarPegada({ q: t.q, r: t.r } as Hex, pegada).map((p) => hexDistancia(p, c))); }
  const corpo = corpoDoToken({ q: t.q + (t.offsetQ ?? 0), r: t.r + (t.offsetR ?? 0) }, pegada);
  return Math.max(0, Math.round(distanciaMetros(corpo.centro, ponto as PontoAxial) - (corpo.raio - 0.5)));
}

/** O que a Trama muda no que o jogador vê do mapa. */
export interface OlharDaTrama {
  /** Tokens em Sessão: não percebem o mundo físico, então quem os controla vê o que o resto do grupo vê. */
  conectados: readonly string[];
  /** Câmeras pelas quais ele está vendo. */
  cameras: readonly { id: string; p: PontoDoMapa; dir: number }[];
}

const RAIZ3 = Math.sqrt(3);
type P = { x: number; y: number };
/** Direção de um ponto a outro, em graus inteiros (0 = direita, 90 = baixo). */
export const direcaoPara = (de: P, para: P) => Math.round((Math.atan2(para.y - de.y, para.x - de.x) * 180) / Math.PI);
/** Contorno do que a câmera filma: o cone, parado nas paredes. */
export function coneDaCamera(camera: P, dir: number, segmentos: readonly Segmento[], abertura = CONE_CAMERA): P[] {
  const alcance = ALCANCE_CAMERA_M * RAIZ3, meia = abertura / 2, desvios: number[] = [meia];
  for (let a = -meia; a < meia; a += 1.5) desvios.push(a);
  for (const s of segmentos) for (const p of [s.a, s.b]) {
    if (Math.hypot(p.x - camera.x, p.y - camera.y) > alcance) continue;
    const d = ((Math.atan2(p.y - camera.y, p.x - camera.x) * 180) / Math.PI - dir + 540) % 360 - 180;
    for (const e of [d - 0.02, d, d + 0.02]) if (Math.abs(e) < meia) desvios.push(e);
  }
  const fim = desvios.sort((a, b) => a - b).map((d) => {
    const t = ((dir + d) * Math.PI) / 180, alvo = { x: camera.x + alcance * Math.cos(t), y: camera.y + alcance * Math.sin(t) };
    return ondeAVistaPara(camera, alvo, segmentos)?.ponto ?? alvo;
  });
  return abertura < 360 ? [camera, ...fim] : fim;
}
/** O ponto está dentro do que a câmera filma? Em coordenadas do mundo da visão (1 m = √3). */
export function naCamera(camera: P, dir: number, alvo: P): boolean {
  const dx = alvo.x - camera.x, dy = alvo.y - camera.y, d = Math.hypot(dx, dy);
  if (d / RAIZ3 > ALCANCE_CAMERA_M) return false;
  if (d < 0.01) return true;
  const a = ((Math.atan2(dy, dx) * 180) / Math.PI - dir + 540) % 360 - 180;
  return Math.abs(a) <= CONE_CAMERA / 2;
}
