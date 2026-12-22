/** `exp` (ms desde epoch) de um JWT, ou `null` se ilegível. Nunca lança — token malformado só desativa o timer de expiração, não quebra a página. */
export function decodificarExpiracaoJwt(token: string): number | null {
  try {
    const payloadBase64Url = token.split(".")[1];
    if (!payloadBase64Url) return null;
    const payloadBase64 = payloadBase64Url.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(payloadBase64)) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}
