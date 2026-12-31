import { getCurrentUser } from "@/lib/auth/session";
import { entregarImagemAutorizada, TTL_DOWNLOAD_SEGUNDOS } from "@/lib/vtt/imageService";
import { seguirSem } from "@/lib/logger";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Imagem da biblioteca de uma campanha por endereço FIXO (retratos).
 *
 * Quem autoriza é `vtt_asset_assinavel_para`, a mesma regra da URL
 * assinada, conferida a cada pedido; sem acesso, 404 sem dizer se o
 * arquivo existe. O conteúdo de um id nunca muda depois do envio (troca
 * de retrato gera id novo), então o navegador pode guardar de vez.
 * Arquivo grande demais para a função sai por desvio a uma URL assinada;
 * o desvio é guardado por menos tempo do que ela vale.
 */
export async function GET(_request: Request, context: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await context.params;
  if (!UUID.test(assetId)) return new Response(null, { status: 404 });
  const usuario = await getCurrentUser().catch(() => null);
  if (!usuario) return new Response(null, { status: 404 });
  const entrega = await entregarImagemAutorizada(assetId, usuario.id).catch(seguirSem("route.entregarImagemAutorizada", null));
  if (!entrega) return new Response(null, { status: 404 });
  if ("desvio" in entrega) {
    return new Response(null, { status: 302, headers: { Location: entrega.desvio, "Cache-Control": `private, max-age=${TTL_DOWNLOAD_SEGUNDOS - 60}` } });
  }
  return new Response(entrega.arquivo.stream(), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" } });
}
