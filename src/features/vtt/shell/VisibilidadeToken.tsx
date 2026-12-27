"use client";

/**
 * As peças da visibilidade marcada no token (prancheta "Visibilidade no
 * token"): o ícone do menu, o selo no mapa, as linhas do cartão e as da
 * rolagem. A regra é de `@/lib/vtt/visibilidade`.
 */

import { Check, CloudFog, Contrast, HeartCrack, Moon, type LucideIcon } from "lucide-react";
import { EFEITO_VISIBILIDADE, NOME_VISIBILIDADE, type LinhaVisibilidade, type MarcaVisibilidade } from "@/lib/vtt/visibilidade";
import "../tema/visibilidade-token.css";

export const ICONE_VISIBILIDADE: Readonly<Record<MarcaVisibilidade, LucideIcon>> = {
  iluminacao_baixa: Contrast,
  escuridao: Moon,
  nevoa: CloudFog,
};

export function IconeVisibilidade({ marca, size, strokeWidth }: { marca: MarcaVisibilidade; size: number; strokeWidth?: number }) {
  const Icone = ICONE_VISIBILIDADE[marca];
  return <Icone className="vt-ico" size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}

/** No canto de cima, à esquerda do disco. A segunda marca segue a borda para baixo. */
export function SeloVisibilidade({ marcas, raio }: { marcas: readonly MarcaVisibilidade[]; raio: number }) {
  return marcas.map((marca, i) => {
    const angulo = (-135 - i * 50) * Math.PI / 180, r = raio + 1, Icone = ICONE_VISIBILIDADE[marca];
    return (
      <g key={marca} className="vt-selo" data-marca={marca} pointerEvents="none" aria-hidden="true"
        transform={`translate(${(Math.cos(angulo) * r).toFixed(1)} ${(Math.sin(angulo) * r).toFixed(1)})`}>
        <circle r={8.6} />
        <Icone className="vt-ico" x={-5.8} y={-5.8} size={11.6} strokeWidth={2.5} />
      </g>
    );
  });
}

/** Caça Persistente: a presa está com metade dos PV máximos ou menos. */
export function SeloMetadeDosPv({ y }: { y: number }) {
  return (
    <g className="vt-selo" data-marca="metade" pointerEvents="none" aria-hidden="true" transform={`translate(0 ${y})`}>
      <circle r={8.6} />
      <HeartCrack className="vt-ico" x={-5.8} y={-5.8} size={11.6} strokeWidth={2.5} />
    </g>
  );
}
export const MetadeDosPvNoCartao = () => (
  <div className="vt-cartao" role="group" aria-label="Caça Persistente">
    <div className="vt-cl"><i><HeartCrack size={13} strokeWidth={2} /></i><span>Metade dos PV ou menos</span></div>
  </div>
);

export function VisibilidadeNoCartao({ marcas }: { marcas: readonly MarcaVisibilidade[] }) {
  return (
    <div className="vt-cartao" role="group" aria-label="Visibilidade">
      {marcas.map((marca) => (
        <div key={marca} className="vt-cl"><i><IconeVisibilidade marca={marca} size={13} strokeWidth={2} /></i><span>{NOME_VISIBILIDADE[marca]}</span><b>{EFEITO_VISIBILIDADE[marca]}</b></div>
      ))}
    </div>
  );
}

const comSinal = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** Linhas de `.pf-linhas`, acima do Modificador. Com valor, um clique tira ou põe. */
export function VisibilidadeNaRolagem({ linhas, fora, onAlternar }: {
  linhas: readonly LinhaVisibilidade[];
  /** Marcas que a pessoa tirou desta rolagem. */
  fora: ReadonlySet<MarcaVisibilidade>;
  onAlternar: (marca: MarcaVisibilidade) => void;
}) {
  return linhas.map((l) => {
    const dentro = l.valor !== undefined && !fora.has(l.marca);
    return (
      <div key={l.marca} className="vt-sug" data-on={dentro || undefined}>
        <span className="vt-sug-ic"><IconeVisibilidade marca={l.marca} size={15} strokeWidth={1.9} /></span>
        <span className="vt-sug-tx"><b>{l.nome}</b>{l.detalhe && <small>{l.detalhe}</small>}</span>
        {l.valor !== undefined && (
          <button type="button" className="vt-chip" aria-pressed={dentro} aria-label={`${l.nome}: ${comSinal(l.valor)}`} onClick={() => onAlternar(l.marca)}>
            {comSinal(l.valor)}<i>{dentro && <Check size={11} strokeWidth={3.2} aria-hidden="true" />}</i>
          </button>
        )}
      </div>
    );
  });
}
