import "server-only";
import { createHmac, randomBytes, randomUUID } from "node:crypto";

/**
 * Token do convite DERIVADO do id (HMAC com a chave do servidor), para o
 * narrador poder copiar o link de novo. O banco continua guardando só o
 * hash: sem a chave, o id não revela o link.
 *
 * Fora de `storage.ts` de propósito: lá, todo export vira Server Action.
 */
export function derivarTokenConvite(inviteId: string): string | null {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) return null;
  return createHmac("sha256", chave).update(`convite-de-mesa:v1:${inviteId}`).digest("base64url");
}

/** Id e token de um convite novo. Sem a chave, o token é aleatório e o link só aparece na criação. */
export function novoTokenConvite(): { id: string; rawToken: string } {
  const id = randomUUID();
  return { id, rawToken: derivarTokenConvite(id) ?? randomBytes(32).toString("base64url") };
}
