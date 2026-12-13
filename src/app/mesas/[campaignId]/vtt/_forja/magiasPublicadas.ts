"use server";

import { getContentDocument, listSpells } from "../../../../../lib/content/queries";
import { COMPENDIO_V15 } from "../../../../../lib/compendio/configuracao";
import { PAGINAS_VERTENTES } from "../../../../../lib/compendio/catalogosEditoriais";
import type { CapituloCompendio, TextosVertente } from "../../../../../lib/compendio/tipos";
import { normalizeSpellContent } from "../../../../../lib/character/spells";
import type { MagiaGrimorio, VertenteId } from "./acervo/vertentes";

export async function lerMagiasPublicadas(id: VertenteId): Promise<{ niveis: Record<number, MagiaGrimorio[]>; textos: TextosVertente | null } | null> {
  if (process.env.COMPENDIO_FONTE !== "novo-livro") return null;
  const paginaId = PAGINAS_VERTENTES.get(id);
  if (!paginaId) return null;
  const [docs, pagina] = await Promise.all([listSpells({ vertente: id }), getContentDocument<CapituloCompendio>("capitulo", paginaId)]);
  const textos = pagina?.source_pack_id === COMPENDIO_V15.destino.pack ? pagina.payload.textosVertente ?? null : null;
  const niveis: Record<number, MagiaGrimorio[]> = {};
  for (const doc of docs) {
    if (doc.source_pack_id !== COMPENDIO_V15.destino.pack) continue;
    const m = normalizeSpellContent(doc.payload as Record<string, unknown>);
    if (m.disponivelCatalogo === false) continue;
    const mana = m.estatisticas.custoManaTexto?.toUpperCase();
    const conjuracao = m.estatisticas.conjuracaoTexto?.toUpperCase();
    const tags = [mana && (mana.includes("MANA") ? mana : mana + " MANA"), conjuracao]
      .filter((tag): tag is string => !!tag);
    (niveis[m.estatisticas.nivel] ??= []).push({
      n: m.nome, tags, type: m.estatisticas.tipo_magia,
      range: m.estatisticas.alcanceTexto ?? "", dur: m.estatisticas.duracaoTexto ?? "",
      req: m.estatisticas.preRequisito ?? "", d: m.descricao_longa ?? "",
    });
  }
  return Object.keys(niveis).length ? { niveis, textos } : null;
}
