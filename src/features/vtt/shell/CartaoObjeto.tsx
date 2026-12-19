"use client";

/** Cartão que abre ao clicar num objeto: o nome e o PD, no mesmo desenho do cartão do token. */

import { useState } from "react";
import { LinhaRecurso } from "./LinhaRecurso";
import { usePosicaoDoCartao, type AncoraDoCartao } from "./usePosicaoDoCartao";

export function CartaoObjeto({ nome, pd, pdMax, podeEditar, ancora, onMudarPd }: {
  nome: string; pd: number; pdMax: number; podeEditar: boolean; ancora: AncoraDoCartao;
  onMudarPd: (delta: number) => Promise<unknown>;
}) {
  // O número muda no clique; a resposta do servidor confirma ou devolve o anterior.
  const [otimista, setOtimista] = useState<number | null>(null);
  const { cartaoRef, estilo, setaX, setaLado } = usePosicaoDoCartao(ancora, ".rv-objeto .rv-area-alca", nome);

  async function gravar(valor: number) {
    const alvo = Math.max(0, Math.min(pdMax, valor));
    if (otimista !== null || alvo === pd) return;
    setOtimista(alvo);
    try { await onMudarPd(alvo - pd); } finally { setOtimista(null); }
  }

  return (
    <div ref={cartaoRef} className="rv-cartao-token" style={estilo} role="dialog" aria-label={`PD de ${nome}`} data-seta-lado={setaLado}>
      <span className="rv-cartao-token__seta" style={{ left: setaX }} aria-hidden="true" />
      <div className="rv-cartao-token__cab" data-com-conteudo>
        <p className="rv-cartao-token__nome">{nome}</p>
      </div>
      <div className="rv-cartao-token__recursos">
        <LinhaRecurso
          id="pd" rotulo="PD" atual={otimista ?? pd} max={pdMax} ocupado={otimista !== null}
          podeEditar={podeEditar} onGravar={(v) => void gravar(v)} testIdPrefix="cartao-objeto"
        />
      </div>
    </div>
  );
}
