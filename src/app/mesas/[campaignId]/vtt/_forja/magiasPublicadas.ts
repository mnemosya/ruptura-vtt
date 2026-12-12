"use server";

import { listSpells } from "../../../../../lib/content/queries";
import { COMPENDIO_V15 } from "../../../../../lib/compendio/configuracao";
import { normalizeSpellContent } from "../../../../../lib/character/spells";
import type { MagiaGrimorio, VertenteId } from "./acervo/vertentes";

export async function lerMagiasPublicadas(id: VertenteId): Promise<Record<number, MagiaGrimorio[]> | null> {
  if (process.env.COMPENDIO_FONTE !== "novo-livro") return null;
  const docs = await listSpells({ vertente: id });
  const niveis: Record<number, MagiaGrimorio[]> = {};
  for (const doc of docs) {
    if (doc.source_pack_id !== COMPENDIO_V15.destino.pack) continue;
    const m = normalizeSpellContent(doc.payload as Record<string, unknown>);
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
  return Object.keys(niveis).length ? niveis : null;
}
