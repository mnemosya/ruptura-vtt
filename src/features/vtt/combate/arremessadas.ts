/**
 * A arma arremessada fica onde caiu até alguém pegar. Cada peça tem o próprio
 * id, com o ataque que a lançou: o Desfazer acha as dele, e um kit só acaba
 * quando a última peça sai da mão. Puro.
 */

const DO_KIT: Readonly<Record<string, number>> = { armas_facas_de_arremesso: 4, armas_shuriken: 6, armas_rv_4_shiv_faca: 2, armas_rv_12_razorstar_shuriken: 3 };
/** As da Revenant voltam à mão, a menos que quem lançou deixe onde caíram. */
export const ficaOndeCai = (slug: string): boolean => !slug.startsWith("armas_rv_");

interface Arma { id: string; itemSlug: string; quantidade: number }
export const idDaPeca = (arma: string, workflowId: string, n: number): string => `${arma}#${workflowId}#${n}`;
export const lancadaPor = (id: string, workflowId: string): boolean => id.includes(`#${workflowId}#`);
export const pecasNoChao = (caidas: readonly string[], arma: string): string[] => caidas.filter((x) => x.startsWith(`${arma}#`));
export const pecasNaMao = (caidas: readonly string[], i: Arma): number =>
  (caidas.includes(i.id) ? 0 : Math.max(0, Math.max(1, i.quantidade) * (DO_KIT[i.itemSlug] ?? 1) - pecasNoChao(caidas, i.id).length));

/** Acertou: cai ao pé do alvo. Errou: passa dele. As da mesma Rajada abrem em leque. */
export function ondeFicaCaida(de: { x: number; y: number }, alvo: { x: number; y: number }, raio: number, acertou: boolean, n: number): { x: number; y: number } {
  const rumo = Math.atan2(alvo.y - de.y, alvo.x - de.x) + (acertou ? 0.95 : 0.12) + n * 0.6, longe = acertou ? raio * 2.1 : raio + 1;
  return { x: alvo.x + Math.cos(rumo) * longe, y: alvo.y + Math.sin(rumo) * longe };
}
