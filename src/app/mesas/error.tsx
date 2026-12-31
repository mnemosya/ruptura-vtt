"use client";

import { SectionError } from "@/components/layout/boundaries/SectionError";
import { SemCortina } from "@/features/campanhas/global/EntradaNaMesa";

export default function MesasError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <SemCortina />
      <SectionError
        scope="mesas"
        message="Não foi possível carregar suas campanhas."
        backHref="/mesas"
        backLabel="Minhas campanhas"
        error={error}
        reset={reset}
      />
    </>
  );
}
