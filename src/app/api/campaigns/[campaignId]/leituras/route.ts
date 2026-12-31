import { LEITURAS, type NomeLeitura } from "@/features/vtt/leituras/registro";

/** POST só porque a lista de ids não cabe numa URL; nada aqui grava. Ver `leituras/registro.ts`. */
export async function POST(request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const corpo = await request.json().catch(() => null) as { leitura?: unknown; extra?: unknown } | null;
  const nome = corpo?.leitura;
  const extra = corpo?.extra;
  const extraValido = extra === undefined || typeof extra === "string"
    || (Array.isArray(extra) && extra.every((x) => typeof x === "string"));
  if (typeof nome !== "string" || !Object.hasOwn(LEITURAS, nome) || !extraValido) {
    return Response.json({ ok: false, erro: "Leitura desconhecida." }, { status: 400 });
  }
  const ler = LEITURAS[nome as NomeLeitura] as (campaignId: string, extra?: string | string[]) => Promise<unknown>;
  return Response.json(await ler(campaignId, extra), { headers: { "Cache-Control": "private, no-store" } });
}
