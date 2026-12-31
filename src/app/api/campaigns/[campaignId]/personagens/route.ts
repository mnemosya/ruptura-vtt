import { lerDiretorioPersonagensAction } from "@/features/vtt/painel/acoes/personagensPainel";

/**
 * A lista da aba Personagens. É rota, e não Server Action chamada do
 * cliente, porque o Next despacha as actions uma de cada vez: na entrada
 * da mesa a lista esperava mais de dez leituras que não têm a ver com ela.
 * O acesso é conferido na própria leitura.
 */
export async function GET(request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const incluirArquivados = new URL(request.url).searchParams.get("arquivados") === "1";
  return Response.json(await lerDiretorioPersonagensAction(campaignId, { incluirArquivados }), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
