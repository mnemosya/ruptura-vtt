import { createHash } from "node:crypto";
import { carregarCatalogosConsoleAction } from "@/features/vtt/painel/acoes/consolePainel";

/**
 * Os catálogos da ficha (1,5 MB). É rota, e não Server Action, para não
 * segurar a fila de actions na entrada da mesa, e leva ETag: quem volta à
 * mesa sem nada publicado no meio recebe um 304 em vez de baixar de novo.
 */
export async function GET(request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const corpo = JSON.stringify(await carregarCatalogosConsoleAction(campaignId));
  const etag = `W/"${createHash("sha1").update(corpo).digest("base64url")}"`;
  const headers = { "Cache-Control": "private, no-cache", ETag: etag };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(corpo, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
}
