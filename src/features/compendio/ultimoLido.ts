/** Onde a leitura do livro parou, guardado neste navegador. */

import { resolverCorrespondencia } from "@/lib/compendio/referencias";
import type { DestinoLivro, LinhaCapitulo } from "./modelo";

const CHAVE_ULTIMO_LIDO = "ruptura:compendio:ultimo";

/** A chave histórica guarda o pageId literal. As novas guardam também o fragmento. */
export function lerUltimoLido(versao?: string): DestinoLivro | null {
  try {
    if (versao !== "1.5") {
      const pageId = localStorage.getItem(CHAVE_ULTIMO_LIDO);
      if (!localStorage.getItem(`${CHAVE_ULTIMO_LIDO}:1.2`) && pageId) return { pageId };
    }
    const lido = JSON.parse(localStorage.getItem(`${CHAVE_ULTIMO_LIDO}:${versao ?? "1.2"}`) ?? "null");
    return lido && typeof lido.pageId === "string" ? {
      pageId: lido.pageId,
      ancora: typeof lido.ancora === "string" ? lido.ancora : undefined,
    } : null;
  } catch {
    return null;
  }
}

export function gravarUltimoLido(destino: DestinoLivro, versao?: string) {
  try {
    localStorage.setItem(`${CHAVE_ULTIMO_LIDO}:${versao ?? "1.2"}`, JSON.stringify(destino));
    if (versao !== "1.5") localStorage.setItem(CHAVE_ULTIMO_LIDO, destino.pageId);
  } catch {
    // sem armazenamento: nada a fazer
  }
}

/** O último ponto lido, já conferido contra os capítulos que existem no livro. */
export function ultimoLidoNoLivro(linhas: LinhaCapitulo[]): DestinoLivro | null {
  const salvo = lerUltimoLido(linhas[0]?.versaoLivro);
  if (!salvo) return null;
  const destino = resolverCorrespondencia(salvo, linhas.flatMap((l) => l.correspondencias ?? []));
  return linhas.some((c) => c.pageId === destino.pageId) ? destino : null;
}
