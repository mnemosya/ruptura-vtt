import "server-only";

/**
 * Catálogos OFICIAIS guardados no servidor. São iguais para todas as
 * campanhas e só mudam quando alguém publica, mas eram relidos do banco
 * inteiros a cada entrada na mesa. O que é da campanha (override e
 * homebrew) continua lido na hora, com a RLS de quem pede.
 *
 * Publicar pela Biblioteca ou sincronizar pelo botão derruba o que está
 * guardado (`esquecerCatalogosOficiais`); publicação por script aparece
 * em até `VALIDADE_S`.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { getCharacterRules, listContentDocuments } from "../content/queries";
import type { ContentType } from "../content/types";

export const TAG_OFICIAIS = "catalogos-oficiais";
export const VALIDADE_S = 300;

/** Uma entrada por tipo: o teto do cache é por entrada, e do livro só a lista leve é guardada, em `compendio/acoes.ts`. */
export const listarOficiaisGuardados = unstable_cache(
  (contentType: ContentType) => listContentDocuments(contentType),
  ["catalogo-oficial"],
  { tags: [TAG_OFICIAIS], revalidate: VALIDADE_S },
);

export const regrasDePersonagemGuardadas = unstable_cache(
  () => getCharacterRules(),
  ["regras-de-personagem"],
  { tags: [TAG_OFICIAIS], revalidate: VALIDADE_S },
);

export function esquecerCatalogosOficiais(): void {
  revalidateTag(TAG_OFICIAIS, { expire: 0 });
}
