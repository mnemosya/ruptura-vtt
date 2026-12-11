"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { RANKINGS_V12, type RankingV12 } from "../../../../../lib/rulesetV12";
import { ArteJanela, JanelaFicha } from "./JanelaFicha";

/** Evoluir ranking: escolhe o alvo acima do atual e abre a Forja de evolução até ele. */
export function RankingJanela({ ranking, onEscolher, onFechar }: {
  ranking: string;
  onEscolher: (alvo: RankingV12) => void;
  onFechar: () => void;
}) {
  const atual = RANKINGS_V12.indexOf(ranking as RankingV12);
  const [alvo, setAlvo] = useState<number | null>(null);
  const passos = alvo == null ? null : alvo - atual;
  return (
    <JanelaFicha
      titulo="Evoluir ranking"
      largura={440}
      onFechar={onFechar}
      arte={
        <ArteJanela ident={[<><span className="pf-tag hx-dim">Ranking atual</span><b className="hx-cy">{ranking}</b></>]}>
          <span className="pf-salto">
            <b className="pf-salto-de">{ranking}</b>
            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
            <b className="pf-salto-para" data-vazio={alvo == null ? "" : undefined}>{alvo == null ? "?" : RANKINGS_V12[alvo]}</b>
          </span>
        </ArteJanela>
      }
      rodape={
        <button type="button" className="pf-rolar" disabled={alvo == null} onClick={() => { if (alvo != null) { onFechar(); onEscolher(RANKINGS_V12[alvo]); } }}>
          Abrir Forja{passos != null && <small>{ranking} → {RANKINGS_V12[alvo!]} · {passos} {passos > 1 ? "rankings" : "ranking"}</small>}
        </button>
      }
    >
      <div className="pf-cab"><b /><h3>Evoluir até</h3><i /></div>
      <div className="pf-ranks" role="radiogroup" aria-label="Ranking alvo">
        {RANKINGS_V12.map((r, i) => (
          <button key={r} type="button" className="pf-opcao" role="radio" aria-checked={alvo === i} aria-pressed={alvo === i}
            disabled={i <= atual} data-atual={i === atual ? "" : undefined} onClick={() => setAlvo(i)}><span>{r}</span></button>
        ))}
      </div>
    </JanelaFicha>
  );
}
