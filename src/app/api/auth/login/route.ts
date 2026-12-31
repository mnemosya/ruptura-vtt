import { entrarComSenha, pedidoDoProprioSite } from "@/lib/auth/entrada";

/** Login por e-mail e senha. Ver `lib/auth/entrada.ts` sobre por que é rota e não Server Action. */
export async function POST(request: Request) {
  if (!pedidoDoProprioSite(request)) return Response.json({ ok: false, error: "Origem recusada." }, { status: 403 });
  const corpo = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  if (typeof corpo?.email !== "string" || typeof corpo.password !== "string") {
    return Response.json({ ok: false, error: "Pedido inválido." }, { status: 400 });
  }
  return Response.json(await entrarComSenha(corpo.email, corpo.password));
}
