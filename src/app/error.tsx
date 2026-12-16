"use client";

/**
 * Boundary de erro da RAIZ: pega o que nenhum `error.tsx` de seção pegou.
 * Visual e log via `SectionError` (moldura do login, escopo "root").
 */

import { SectionError } from "@/components/layout/boundaries/SectionError";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <SectionError
      scope="root"
      message="Esta página parou ao carregar."
      backHref="/mesas"
      backLabel="Minhas campanhas"
      error={error}
      reset={reset}
    />
  );
}
