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

/** Metade do arco das costas, em graus: são 120° ao todo, opostos ao olhar. */
const MEIO_ARCO = 60;
/**
 * Quem está em (dx, dy), contando do centro do token, está às costas dele?
 * A borda do arco não conta: com grade, corpo a corpo, só o hexágono de trás.
 */
export function pelasCostas(direcao: number | null | undefined, dx: number, dy: number): boolean {
  if (Math.hypot(dx, dy) < 1e-6) return false;
  const ate = (Math.atan2(dy, dx) * 180) / Math.PI, fora = Math.abs(((((ate - grausDaDirecao(direcao)) % 360) + 360) % 360) - 180);
  return fora < MEIO_ARCO - 0.01;
}

/**
 * Para onde fica olhando quem andou por `pontos` (na tela): a reta do trecho
 * final, de `recuo` de comprimento, para um desvio de última hora não virar o
 * token. `null` = mal saiu do lugar.
 */
export function direcaoDoCaminho(pontos: readonly { x: number; y: number }[], recuo: number, livre: boolean): number | null {
  const fim = pontos.at(-1);
  if (!fim) return null;
  let falta = recuo, de = fim;
  for (let i = pontos.length - 2; i >= 0 && falta > 0; i--) {
    const q = pontos[i], n = Math.hypot(q.x - de.x, q.y - de.y);
    if (n > falta) { de = { x: de.x + ((q.x - de.x) / n) * falta, y: de.y + ((q.y - de.y) / n) * falta }; break; }
    falta -= n; de = q;
  }
  const dx = fim.x - de.x, dy = fim.y - de.y;
  return Math.hypot(dx, dy) < recuo / 8 ? null : direcaoDoVetor(dx, dy, livre);
}
