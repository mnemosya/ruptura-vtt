"use client";

/**
 * Boundary de erro compartilhado pelos `error.tsx` de rota fora da mesa,
 * parametrizado por escopo/mensagem/link de volta. Loga no logger
 * central com o escopo da rota. Visual: `TelaFalha` (moldura do login).
 * Erro de chunk troca "Tentar de novo" por "Recarregar".
 */

import { useEffect } from "react";
import { logError } from "../../lib/logger";
import { TelaFalha } from "./TelaFalha";
import { eErroDeChunk } from "./erroDeChunk";

export function SectionError({
  scope,
  title = "Algo deu errado",
  selo = "Falha ao carregar",
  message = "Esta página parou ao carregar.",
  backHref,
  backLabel,
  error,
  reset,
}: {
  scope: string;
  title?: string;
  selo?: string;
  message?: string;
  backHref: string;
  backLabel: string;
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logError(scope, error);
  }, [scope, error]);

  const deChunk = eErroDeChunk(error);

  return (
    <TelaFalha
      titulo={title}
      selo={deChunk ? "Versão nova disponível" : selo}
      mensagem={deChunk ? "O app foi atualizado enquanto esta página estava aberta. Recarregue para continuar." : message}
      acao={deChunk
        ? { rotulo: "Recarregar", onClick: () => window.location.reload() }
        : { rotulo: "Tentar de novo", onClick: reset }}
      voltar={{ href: backHref, rotulo: backLabel }}
    />
  );
}
