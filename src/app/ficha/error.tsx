"use client";

import { SectionError } from "@/components/layout/boundaries/SectionError";

export default function FichaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <SectionError
      scope="ficha"
      message="Não foi possível carregar a ficha."
      backHref="/mesas"
      backLabel="Minhas campanhas"
      error={error}
      reset={reset}
    />
  );
}
