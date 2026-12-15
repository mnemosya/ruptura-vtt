"use client";

import { SectionError } from "@/app/_boundaries/SectionError";

export default function AdminBibliotecaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <SectionError
      scope="admin.biblioteca"
      message="Não foi possível carregar a Biblioteca."
      backHref="/admin/biblioteca"
      backLabel="Biblioteca"
      error={error}
      reset={reset}
    />
  );
}
