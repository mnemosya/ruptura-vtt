/**
 * Endereço FIXO de uma imagem da biblioteca: `/api/imagens/<id>`. Ao
 * contrário da URL assinada, não vence — a rota confere a permissão a
 * cada pedido — e o navegador guarda o arquivo. É o endereço dos
 * retratos e das imagens de documento (Organizador, handouts), que
 * ficam em telas abertas por horas. As imagens da CENA seguem assinadas
 * e renovadas por `useImagensDaCena`. Sem servidor aqui: o cliente
 * também monta este endereço.
 */
export function enderecoFixoDaImagem(assetId: string): string {
  return `/api/imagens/${assetId}`;
}
