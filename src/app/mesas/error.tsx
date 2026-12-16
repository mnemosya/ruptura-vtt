"use client";

import { SectionError } from "@/components/layout/boundaries/SectionError";

export default function MesasError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <SectionError
      scope="mesas"
      message="Não foi possível carregar suas campanhas."
      backHref="/mesas"
      backLabel="Minhas campanhas"
      error={error}
      reset={reset}
    />
  );
}
