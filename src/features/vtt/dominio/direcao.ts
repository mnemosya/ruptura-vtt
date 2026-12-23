/**
 * Para onde o token olha. Conta em passos de 60° no sentido anti-horário da
 * tela, a partir da direita: 0 a 5 são os seis lados da célula. Na cena sem
 * grade o número tem casas decimais e o token olha para qualquer ângulo.
 */

/** Uma direção sempre de 0 até antes de 6, com três casas. */
export const normalizarDirecao = (d: number): number => (Math.round((((d % 6) + 6) % 6) * 1000) / 1000) % 6;
/** Graus na tela: 0 à direita, 90 para baixo. */
export const grausDaDirecao = (d: number | null | undefined): number => (360 - normalizarDirecao(d ?? 0) * 60) % 360;
/** Do centro do token até a mão. `livre`: qualquer ângulo; senão, o lado mais perto. */
export function direcaoDoVetor(dx: number, dy: number, livre: boolean): number {
  const d = -Math.atan2(dy, dx) * 3 / Math.PI;
  return normalizarDirecao(livre ? d : Math.round(d));
}
