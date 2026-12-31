/** O que fica no corpo de quem foi atingido, das mesmas pranchetas. */

import { acaso, sai, sv } from "../motor";
import { anelDe, BRA, dali, fio, type Pt, T2, type Tamanhos, type Tela, virado } from "../pincel";

/** Riscos tortos a partir de onde pegou: o veneno que corre, a armadura rachada. */
export function veias(g: Tela, M: Pt, raio: number, fi: number, { rt, w }: Tamanhos, z: number, cor: string, n: number, sem: number, fica: number) {
  const a = Math.min(1, z / 0.1) * (1 - sv((z - fica) / 0.5)), cresce = sai(z / 0.4);
  if (z < 0 || a <= 0) return;
  g.save(); g.beginPath(); g.arc(M[0], M[1], raio * 0.96, 0, T2); g.clip();
  for (let i = 0; i < n; i++) {
    const u = virado(fi + (i - (n - 1) / 2) * 0.5);
    fio(g, Array.from({ length: 6 }, (_, j) => dali(M, u, raio * (-1 + 1.7 * cresce * j / 5), j ? (acaso(i * 7 + j, sem) - 0.5) * rt * 0.3 : 0)), cor, a, 1.6 * w);
  }
  g.restore();
}
/** Quem volta ao chão. */
export function pouso(g: Tela, p: Pt, raio: number, { rt, w }: Tamanhos, z: number) {
  if (z < 0 || z > 0.32) return;
  anelDe(g, p, raio + rt * 0.4 * sai(z / 0.2), "4,10,14", 0.5 * (1 - z / 0.32), 3 * w);
  anelDe(g, p, raio + rt * (0.05 + 0.75 * sai(z / 0.32)), BRA, 0.65 * (1 - z / 0.32), (2.6 - 1.8 * z / 0.32) * w);
}
/** A sombra de quem saiu do chão. `h`: a altura, de 0 a 1. */
export function sombra(g: Tela, p: Pt, raio: number, h: number) {
  if (h <= 0.01) return;
  g.fillStyle = `rgba(4,10,14,${0.42 * Math.min(1, h * 3)})`; g.beginPath(); g.arc(p[0], p[1], raio * (1 - 0.2 * h), 0, T2); g.fill();
}
/** Escurece quem ficou Caído. */
export function escurece(g: Tela, p: Pt, raio: number, quanto: number) {
  if (quanto <= 0.01) return;
  g.fillStyle = `rgba(4,10,14,${0.4 * quanto})`; g.beginPath(); g.arc(p[0], p[1], raio * 1.03, 0, T2); g.fill();
}
