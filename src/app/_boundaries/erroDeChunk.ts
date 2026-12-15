/**
 * Erro de CHUNK: o navegador pediu um pedaço de código que não existe
 * mais (o dev recompilou com a aba aberta, ou saiu versão nova). O
 * `reset()` do boundary não resolve — o módulo continua faltando —, só
 * recarregar a página.
 */
const PADRAO = /ChunkLoadError|Loading chunk|module factory is not available|Failed to fetch dynamically imported module/i;

export function eErroDeChunk(error: Error): boolean {
  return PADRAO.test(`${error.name} ${error.message}`);
}
