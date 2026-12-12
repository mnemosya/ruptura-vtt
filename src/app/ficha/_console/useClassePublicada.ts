"use client";

import { useEffect, useState } from "react";
import { lerClassePublicada } from "../../mesas/[campaignId]/vtt/_forja/classePublicada";

export function useClassePublicada(slug: string | null | undefined) {
  const [publicado, setPublicado] = useState<NonNullable<Awaited<ReturnType<typeof lerClassePublicada>>> | null>(null);
  useEffect(() => {
    if (!slug) return;
    let ativo = true;
    void lerClassePublicada(slug).then(resultado => {
      if (ativo) setPublicado(resultado);
    }).catch(() => {});
    return () => { ativo = false; };
  }, [slug]);
  return publicado?.classe.slug === slug ? publicado : null;
}
