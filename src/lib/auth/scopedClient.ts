/**
 * Cliente Supabase "scoped" à sessão da request atual — checkpoint v0.16.
 *
 * Sempre usa SUPABASE_URL + SUPABASE_ANON_KEY (nunca a service role key).
 * A diferença para `createAnonAuthClient()` (anonClient.ts, usado só
 * para as próprias operações de login/signup) é que este client tenta
 * anexar o access token do narrador logado, quando existir:
 *
 *   - Sem sessão (cookie ausente/ inválido, ou fora de um contexto de
 *     request — ex.: scripts node): retorna um client anon puro, IDÊNTICO
 *     ao comportamento de sempre. O modo dev anon não muda em nada.
 *   - Com sessão: o access token do cookie httpOnly vai direto no
 *     `Authorization: Bearer` de cada requisição — é isso que faz
 *     `auth.uid()` resolver nas policies RLS owner-scoped (migration
 *     0006). Nenhuma ida à rede aqui: quem valida o token é o próprio
 *     banco, a cada consulta. Antes um `auth.setSession` conferia o
 *     login no Supabase a cada client criado, e uma falha nessa
 *     conferência virava leitura anônima em silêncio.
 *   - Token vencido (o `middleware.ts` não conseguiu renovar): anon
 *     puro, como deslogado.
 *
 * `client.auth.*` não existe neste client com sessão. Para mudar a
 * própria conta, `getScopedAuthClient()`.
 *
 * NUNCA cacheado como singleton: cada chamada lê o cookie da request
 * atual e monta um client novo (a criação não faz I/O; só as
 * consultas batem rede). Cachear misturaria a
 * sessão de um narrador com a de outro entre requests diferentes.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { logWarn } from "../logger";
import { readAuthTokens, type AuthTokens } from "./session";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `[auth/scopedClient] Variável de ambiente obrigatória ausente: ${name}. ` +
        "Mesmas variáveis server-side já usadas pelo resto do projeto — nunca a service role key.",
    );
  }
  return value;
}

async function lerTokens(): Promise<AuthTokens | null> {
  try {
    return await readAuthTokens();
  } catch {
    // Fora de um contexto de request (ex.: script node) — segue anon.
    return null;
  }
}

function vencido(accessToken: string): boolean {
  try {
    const { exp } = JSON.parse(Buffer.from(accessToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { exp?: unknown };
    return typeof exp !== "number" || exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/** Só `lib/vtt/comoMesa.ts` usa: dentro de `fazer`, todo o domínio fala com o banco por `cliente`. */
const contexto = new AsyncLocalStorage<SupabaseClient>();
export const comCliente = <T>(cliente: SupabaseClient, fazer: () => Promise<T>): Promise<T> => contexto.run(cliente, fazer);

/**
 * Cliente Supabase para as Server Actions de mesa/perfil/log
 * (src/lib/table/storage.ts). Autenticado com a conta logada quando há
 * sessão válida; anon puro caso contrário.
 */
export async function getScopedTableClient(): Promise<SupabaseClient> {
  const doContexto = contexto.getStore();
  if (doContexto) return doContexto;
  const url = requireEnv("SUPABASE_URL");
  const anonKey = requireEnv("SUPABASE_ANON_KEY");
  const auth = { persistSession: false, autoRefreshToken: false };

  const tokens = await lerTokens();
  if (!tokens) return createClient(url, anonKey, { auth });
  if (vencido(tokens.access_token)) {
    logWarn("auth.scopedClient", "Token vencido sem renovação; a leitura segue como deslogado.");
    return createClient(url, anonKey, { auth });
  }
  return createClient(url, anonKey, { auth, accessToken: async () => tokens.access_token });
}

/**
 * Client com a sessão carregada em `client.auth` — só para a conta
 * mudar a si mesma (`auth.updateUser`). Confere o login na rede, então
 * não serve para leitura comum. Sem sessão, o próprio `updateUser` erra.
 */
export async function getScopedAuthClient(): Promise<SupabaseClient> {
  const client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const tokens = await lerTokens();
  if (tokens) await client.auth.setSession(tokens);
  return client;
}
