import { ChevronRight } from "lucide-react";
import "@/features/vtt/painel/compendio-aba.css";

export function BotaoParteLivro({ titulo, capitulos, aberta, controla, onClick, testId, capa }: {
  titulo: string;
  capitulos: number;
  aberta: boolean;
  controla: string;
  onClick: () => void;
  testId?: string;
  capa?: { arte?: string; espelharArte?: boolean };
}) {
  return (
    <button type="button" className="cp-parte" aria-expanded={aberta} aria-controls={controla}
      onClick={onClick} data-testid={testId}>
      {capa?.arte && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="cp-parte-arte" data-espelhada={capa.espelharArte || undefined} src={capa.arte} alt="" loading="lazy" />
      )}
      <span className="cp-parte-t">
        <b>{titulo}</b>
        <small>{capitulos} {capitulos === 1 ? "capítulo" : "capítulos"}</small>
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}
