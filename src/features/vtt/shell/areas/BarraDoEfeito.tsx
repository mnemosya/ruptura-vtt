"use client";

/** Ajuste da fumaça ou da névoa de uma área: qual é, quanto mede, quanto dura e quem vê. */

import { Check, Cloudy, CloudFog, Eye, EyeOff, Loader2, Minus, Plus, Trash2, X, type LucideIcon } from "lucide-react";
import { MAX_RODADAS, TIPOS_EFEITO, alcanceDoEfeito, penalidadeDoEfeito, type EfeitoDeArea, type TipoEfeito } from "../../dominio/atmosfera";
import type { MedidaDaArea } from "../../ferramentas/medidaDaArea";
import "./efeitos.css";

export const NOME_EFEITO: Record<TipoEfeito, string> = { fumaca: "Fumaça", nevoa: "Névoa espessa" };
export const ICONE_EFEITO: Record<TipoEfeito, LucideIcon> = { fumaca: Cloudy, nevoa: CloudFog };
export const emRodadas = (r: number | null) => r === null ? "Sem prazo" : `${r} ${r === 1 ? "rodada" : "rodadas"}`;

function Passo({ valor, nome, largo, menos, mais }: { valor: string; nome: string; largo?: boolean; menos: (() => void) | null; mais: (() => void) | null }) {
  return (
    <span className={largo ? "rv-efeito__passo rv-efeito__passo--largo" : "rv-efeito__passo"}>
      <button type="button" aria-label={`Diminuir ${nome}`} disabled={!menos} onClick={menos ?? undefined}><Minus size={14} strokeWidth={2.2} aria-hidden /></button>
      <b aria-live="polite">{valor}</b>
      <button type="button" aria-label={`Aumentar ${nome}`} disabled={!mais} onClick={mais ?? undefined}><Plus size={14} strokeWidth={2.2} aria-hidden /></button>
    </span>
  );
}

export function BarraDoEfeito({ efeito, cenaInteira, medida, visivel, editando, persistindo, onEfeito, onMedida, onVisivel, onExcluir, onCancelar, onManter }: {
  efeito: EfeitoDeArea;
  /** Na cena inteira não há forma nem troca de efeito. */
  cenaInteira?: boolean;
  medida: MedidaDaArea | null;
  visivel: boolean;
  editando: boolean;
  persistindo: boolean;
  onEfeito: (e: EfeitoDeArea) => void;
  onMedida: (passo: -1 | 1) => void;
  onVisivel: (v: boolean) => void;
  onExcluir?: () => void;
  onCancelar: () => void;
  onManter: () => void;
}) {
  const { rodadas } = efeito, alcance = alcanceDoEfeito(efeito.tipo), penalidade = penalidadeDoEfeito(efeito.tipo);
  const metros = medida && (Number.isInteger(medida.metros) ? String(medida.metros) : medida.metros.toFixed(1).replace(".", ","));
  return (
    <div className="rv-efeito" role="group" aria-label={NOME_EFEITO[efeito.tipo]} data-testid="barra-do-efeito" onPointerDown={(e) => e.stopPropagation()}>
      <div className="rv-efeito__miolo">
      <div className="rv-efeito__parte">
      <span className="rv-efeito__quais">
        {(cenaInteira ? (["nevoa"] as const) : TIPOS_EFEITO).map((tipo) => {
          const Icone = ICONE_EFEITO[tipo], este = efeito.tipo === tipo;
          return (
            <button key={tipo} type="button" aria-pressed={este} aria-label={NOME_EFEITO[tipo]} data-dica={este ? undefined : NOME_EFEITO[tipo]} data-testid={`efeito-${tipo}`}
              onClick={() => { if (!este) onEfeito({ ...efeito, tipo }); }}>
              <Icone size={17} strokeWidth={1.9} aria-hidden />{este && <span>{NOME_EFEITO[tipo]}</span>}
            </button>
          );
        })}
      </span>
      </div>
      <div className="rv-efeito__parte">
      {medida && <>
        <span className="rv-efeito__rot">{medida.rotulo}</span>
        <Passo valor={`${metros} m`} nome={medida.rotulo.toLowerCase()} menos={medida.metros > 1 ? () => onMedida(-1) : null} mais={medida.metros < medida.maximo ? () => onMedida(1) : null} />
        <i />
      </>}
      <span className="rv-efeito__rot">Duração</span>
      <Passo largo valor={emRodadas(rodadas)} nome="duração"
        menos={rodadas === null ? null : () => onEfeito({ ...efeito, rodadas: rodadas <= 1 ? null : rodadas - 1 })}
        mais={rodadas !== null && rodadas >= MAX_RODADAS ? null : () => onEfeito({ ...efeito, rodadas: (rodadas ?? 0) + 1 })} />
      {alcance !== null && <>
        <i />
        <span className="rv-efeito__regra">
          <span>Enxerga <b>{alcance} m</b></span>
          {penalidade > 0 && <span>Ataque à distância <b>–{penalidade}</b></span>}
        </span>
      </>}
      <i />
      <span className="rv-efeito__fim">
        <button type="button" className="jf-mini" aria-pressed={!visivel} data-testid="efeito-visivel" aria-label={visivel ? "Esconder dos jogadores" : "Mostrar aos jogadores"} data-dica={visivel ? "Esconder dos jogadores" : "Mostrar aos jogadores"}
          onClick={() => onVisivel(!visivel)}>{visivel ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}</button>
        {editando && onExcluir && (
          <button type="button" className="jf-mini is-perigo" aria-label="Excluir" data-dica="Excluir" data-testid="efeito-excluir" disabled={persistindo} onClick={onExcluir}><Trash2 size={16} aria-hidden /></button>
        )}
        <button type="button" className="jf-mini" aria-label={editando ? "Cancelar" : "Descartar"} data-dica={editando ? "Cancelar" : "Descartar"} data-testid="efeito-cancelar" disabled={persistindo} onClick={onCancelar}><X size={16} aria-hidden /></button>
        <button type="button" className="rv-efeito__ok" aria-label={editando ? "Salvar" : "Manter"} data-dica={editando ? "Salvar" : "Manter"} data-testid="efeito-manter" disabled={persistindo} onClick={onManter}>
          {persistindo ? <Loader2 size={16} className="rv-spin" aria-hidden /> : <Check size={17} strokeWidth={2.4} aria-hidden />}
        </button>
      </span>
      </div>
      </div>
    </div>
  );
}
