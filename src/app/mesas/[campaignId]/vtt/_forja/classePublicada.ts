"use server";

import { getContentDocument, listContentDocuments } from "../../../../../lib/content/queries";
import { COMPENDIO_V15 } from "../../../../../lib/compendio/configuracao";
import type { ClassContentV12, SubclassContentV12 } from "../../../../../lib/rulesetV12/contracts";

export async function lerClassePublicada(slug: string) {
  if (process.env.COMPENDIO_FONTE !== "novo-livro") return null;
  const classe = await getContentDocument<ClassContentV12>("class", slug);
  if (classe?.source_pack_id !== COMPENDIO_V15.destino.pack) return null;
  const documentos = await listContentDocuments<SubclassContentV12>("subclass");
  const porSlug = new Map(documentos.filter(d => d.payload.classe_slug === slug).map(d => [d.slug, d.payload]));
  const subclasses = classe.payload.subclasses.flatMap(s => {
    const subclasse = porSlug.get(s);
    return subclasse ? [subclasse] : [];
  });
  return subclasses.length === classe.payload.subclasses.length ? { classe: classe.payload, subclasses } : null;
}
