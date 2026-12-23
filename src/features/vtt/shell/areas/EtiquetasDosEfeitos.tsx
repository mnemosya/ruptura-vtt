"use client";

/** O que cada fumaça ou névoa é e quanto falta, em cima dela no mapa. Só o narrador vê. */

import { EyeOff } from "lucide-react";
import type { TipoEfeito } from "../../dominio/atmosfera";
import { ICONE_EFEITO, NOME_EFEITO, emRodadas } from "./BarraDoEfeito";
import "./efeitos.css";

export interface EtiquetaDeEfeito {
  id: string;
  tipo: TipoEfeito;
  /** Já descontadas as rodadas que passaram; `null` sem prazo. */
  faltam: number | null;
  visivel: boolean;
  /** Na tela, no alto da área; `"alto"` é o topo da mesa, para a cena inteira. */
  em: { x: number; y: number } | "alto" | null;
}

export const textoDaEtiqueta = ({ tipo, faltam }: Pick<EtiquetaDeEfeito, "tipo" | "faltam">): string => {
  if (faltam === 0) return "Tempo esgotado";
  if (faltam === null) return NOME_EFEITO[tipo];
  return tipo === "fumaca" ? emRodadas(faltam) : `${NOME_EFEITO[tipo]} · ${emRodadas(faltam)}`;
};

export function EtiquetasDosEfeitos({ etiquetas, onAbrir, onTirar }: { etiquetas: readonly EtiquetaDeEfeito[]; onAbrir: (id: string) => void; onTirar: (id: string) => void }) {
  return etiquetas.map((e) => {
    if (!e.em) return null;
    const Icone = e.visivel ? ICONE_EFEITO[e.tipo] : EyeOff, fim = e.faltam === 0;
    return (
      <div key={e.id} className={`rv-etiqueta${fim ? " is-fim" : ""}${e.em === "alto" ? " is-alto" : ""}`} style={e.em === "alto" ? undefined : { left: e.em.x, top: e.em.y }} data-testid="etiqueta-de-efeito" data-area-id={e.id} onPointerDown={(ev) => ev.stopPropagation()}>
        <button type="button" aria-label={`Ajustar ${NOME_EFEITO[e.tipo]}: ${textoDaEtiqueta(e)}${e.visivel ? "" : ", escondido dos jogadores"}`} onClick={() => onAbrir(e.id)}>
          <Icone size={e.visivel ? 17 : 16} strokeWidth={1.9} aria-hidden />{textoDaEtiqueta(e)}
        </button>
        {fim && <button type="button" className="rv-etiqueta__tirar" onClick={() => onTirar(e.id)}>Tirar</button>}
      </div>
    );
  });
}
