"use client";

import { JanelaFicha } from "./JanelaFicha";

/** Cor do Colapso por dimensão (a mesma dos vitais). */
export const COR_COLAPSO = { pv: "var(--pf-pv)", pe: "var(--pf-pe)" } as const;

/** Curar alguém morto ou em coma pede confirmação antes de voltar à atividade. */
export function RetornoJanela({ nome, recurso, valor, desfecho, onConfirmar, onFechar }: {
  nome: string;
  recurso: "pv" | "pe";
  valor: number;
  desfecho: "morte" | "coma";
  onConfirmar: () => void;
  onFechar: () => void;
}) {
  const coma = desfecho === "coma";
  const cor = COR_COLAPSO[recurso];
  const quem = nome || "Este personagem";
  return (
    <JanelaFicha
      titulo="Retornar à atividade?"
      acento={cor}
      largura={400}
      sub={[<span key="e" className="pf-tag" style={{ color: cor }}>{coma ? "Em coma" : "Morto"}</span>]}
      onFechar={onFechar}
      rodapePar
      rodape={<>
        <button type="button" className="botao botao--outline botao--neutro" onClick={onFechar}>Cancelar</button>
        <button type="button" className="botao botao--neutro" onClick={onConfirmar}>Retornar</button>
      </>}
    >
      <p className="pf-desc">
        {coma
          ? `${quem} está em coma. Recuperar PE para ${valor} fará o personagem despertar e voltar à atividade.`
          : `${quem} está morto. Recuperar PV para ${valor} fará o personagem voltar à atividade.`}
      </p>
    </JanelaFicha>
  );
}
