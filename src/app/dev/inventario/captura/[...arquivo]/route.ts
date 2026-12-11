import { existsSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";

/** Serve as capturas de `docs/inventario-ui/capturas/` — só fora de produção. */
export async function GET(_req: Request, { params }: { params: Promise<{ arquivo: string[] }> }) {
  if (process.env.NODE_ENV === "production" && process.env.DEV_ROUTES_ENABLED !== "true") return new Response("não encontrado", { status: 404 });
  const { arquivo } = await params;
  const base = join(process.cwd(), "docs", "inventario-ui", "capturas");
  const alvo = normalize(join(base, ...arquivo.map(decodeURIComponent)));
  if (!alvo.startsWith(base) || !existsSync(alvo)) return new Response("não encontrado", { status: 404 });
  const tipo = alvo.endsWith(".jpg") ? "image/jpeg" : "image/png";
  return new Response(readFileSync(alvo), { headers: { "content-type": tipo, "cache-control": "no-store" } });
}
