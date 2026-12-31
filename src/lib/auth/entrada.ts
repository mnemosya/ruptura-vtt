/**
 * Login e cadastro por e-mail e senha, chamados pelas rotas
 * `POST /api/auth/login` e `POST /api/auth/cadastro`.
 *
 * Por que rota de API e não Server Action: uma Server Action que grava
 * cookie faz o Next renderizar de novo a página atual na mesma resposta.
 * Na `/login`, essa nova renderização já encontrava a sessão e
 * redirecionava para `/mesas` no meio da saída de cena, e o
 * `location.assign` do formulário levava para `/mesas` uma segunda vez
 * (o véu "ENTRANDO NA MALHA" aparecia duas vezes). Gravar o cookie numa
 * rota não dispara essa renderização.
 *
 * Em troca, a rota não tem a checagem de origem que as Server Actions
 * trazem prontas: `pedidoDoProprioSite` faz esse papel.
 */

import { activatePendingEmailInvites } from "../table/storage";
import type { AuthActionResult } from "./actions";
import { createAnonAuthClient } from "./anonClient";
import { traduzirErroAuth } from "./mensagens";
import { writeAuthTokens } from "./session";

/**
 * Recusa pedidos vindos de outro site, para ninguém conseguir logar uma
 * pessoa numa conta alheia por um formulário de terceiros. Navegadores
 * mandam `Origin` em todo POST; sem ele, o pedido também é recusado.
 */
export function pedidoDoProprioSite(request: Request): boolean {
  const origem = request.headers.get("origin");
  if (!origem) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return Boolean(host) && new URL(origem).host === host;
  } catch {
    return false;
  }
}

/** Login. Em sucesso, grava a sessão no cookie httpOnly e ativa convites por e-mail pendentes. */
export async function entrarComSenha(email: string, password: string): Promise<AuthActionResult> {
  try {
    const supabase = createAnonAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session) {
      return { ok: false, error: error ? traduzirErroAuth(error, "Não foi possível entrar. Tente de novo.") : "Login não retornou sessão." };
    }
    await writeAuthTokens({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    // `cookies()` já devolve o cookie gravado acima, então os convites
    // são ativados com a sessão nova. Nunca lança.
    await activatePendingEmailInvites();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: traduzirErroAuth(err, err instanceof Error ? err.message : "Erro desconhecido no login.") };
  }
}

/**
 * Cadastro pela própria anon key (o mesmo self-service signup de
 * qualquer cliente Supabase): não cria campanha nem concede papel, que
 * é sempre derivado por campanha. O nome vai para
 * `user_metadata.display_name`, o mesmo lugar que "Conta e
 * preferências" edita depois.
 *
 * Se o projeto exigir confirmação de e-mail, `data.session` vem nula e
 * devolvemos `needsConfirmation` sem gravar cookie.
 */
export async function criarContaComSenha(email: string, password: string, displayName?: string): Promise<AuthActionResult> {
  try {
    const supabase = createAnonAuthClient();
    const trimmedName = displayName?.trim();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      ...(trimmedName ? { options: { data: { display_name: trimmedName } } } : {}),
    });
    if (error) return { ok: false, error: traduzirErroAuth(error, "Não foi possível criar a conta. Tente de novo.") };
    if (!data.session) return { ok: true, needsConfirmation: true };
    await writeAuthTokens({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    await activatePendingEmailInvites();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: traduzirErroAuth(err, err instanceof Error ? err.message : "Erro desconhecido no cadastro.") };
  }
}
