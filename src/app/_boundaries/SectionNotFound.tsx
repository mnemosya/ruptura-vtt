import { TelaFalha } from "./TelaFalha";

/**
 * "Não encontrado" compartilhado pelos `not-found.tsx` de rota fora da
 * mesa, parametrizado por título/mensagem e o link de volta certo para a
 * seção. Visual: `TelaFalha` (moldura do login).
 */
export function SectionNotFound({
  title = "Página não encontrada",
  selo = "Endereço inexistente",
  message,
  backHref,
  backLabel,
}: {
  title?: string;
  selo?: string;
  message: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <TelaFalha
      titulo={title}
      selo={selo}
      mensagem={message}
      tom="aviso"
      voltar={{ href: backHref, rotulo: backLabel }}
    />
  );
}
