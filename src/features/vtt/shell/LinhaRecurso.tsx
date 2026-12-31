"use client";

import { ResourceValueCard } from "@/features/ficha/console/panels/ResourceValueCard";

/** Uma linha do cartão do mapa: rótulo, barra e −/valor/+. Serve ao token e ao objeto. */
export function LinhaRecurso({ id, rotulo, atual, max, ocupado, podeEditar, onGravar, testIdPrefix }: {
  id: string; rotulo: string; atual: number; max: number;
  ocupado: boolean; podeEditar: boolean; onGravar: (valor: number) => void; testIdPrefix: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
  return (
    <div className="rv-cartao-token__linha" data-recurso={id} aria-busy={ocupado || undefined}>
      <span className="rv-cartao-token__rot">{rotulo}</span>
      <span
        className="rv-cartao-token__trilho"
        role="progressbar" aria-label={rotulo}
        aria-valuenow={atual} aria-valuemin={0} aria-valuemax={max}
      >
        <span className="rv-cartao-token__barra" style={{ width: `${pct}%` }} />
      </span>
      {/* OS BOTÕES FLANQUEIAM O NÚMERO: menos à esquerda, mais à direita,
          os três colados. Sem controle (só leitura), sobra a fração
          sozinha nesta coluna. */}
      <span className="rv-cartao-token__ctrl">
        {podeEditar && (
          <button
            type="button" className="rv-cartao-token__pip"
            onClick={() => onGravar(Math.max(0, atual - 1))}
            disabled={ocupado || atual <= 0}
            aria-label={`Reduzir ${rotulo} em 1`}
          >
            <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5h6" /></svg>
          </button>
        )}
        <ResourceValueCard
          atual={atual}
          max={max}
          rotulo={rotulo}
          className="rv-cartao-token__val"
          inputClassName="rv-cartao-token__input"
          readOnly={!podeEditar}
          disabled={ocupado}
          onGravar={onGravar}
          testIdPrefix={testIdPrefix}
        />
        {podeEditar && (
          <button
            type="button" className="rv-cartao-token__pip"
            onClick={() => onGravar(Math.min(max, atual + 1))}
            disabled={ocupado || atual >= max}
            aria-label={`Aumentar ${rotulo} em 1`}
          >
            <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5h6M5 2v6" /></svg>
          </button>
        )}
      </span>
    </div>
  );
}
