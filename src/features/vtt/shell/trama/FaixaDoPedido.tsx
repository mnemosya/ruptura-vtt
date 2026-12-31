"use client";

/** A ação que espera o narrador: o que é, quem pediu, o que saiu no dado e o que acontece. */

import { useState } from "react";
import { resolverTesteTrama } from "@/lib/rulesetV12/trama";
import type { PedidoNaMesa } from "../../acoes/tramaActions";
import { previsao, type Trama } from "../../dominio/tramaSessao";
import { Botao, coresDaFaixa, faixaDe, IconeHex, ICONE_DA_ACAO } from "./pecas";

export function FaixaDoPedido({ trama, pedido: p, rodada, curta, ocupado, onLiberar, onRecusar }: {
  trama: Trama; pedido: PedidoNaMesa; rodada: number | null;
  /** Janela recolhida: só o resultado, sem os efeitos. */
  curta?: boolean;
  ocupado: boolean;
  /** `defesa` é o resultado de quem defende, quando o teste é contestado. */
  onLiberar: (defesa?: number) => void;
  onRecusar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const contra = !!p.teste && p.teste.cd === null, defesa = /^\d{1,3}$/.test(texto.trim()) ? Number(texto) : null;
  const teste = contra && defesa !== null ? resolverTesteTrama({ ...p.teste!, cd: defesa }) : p.teste;
  const pronto = !contra || defesa !== null, f = faixaDe(teste?.faixa), efeitos = pronto ? previsao(trama, { ...p, teste }, rodada).map((e) => e.t).join(" · ") : "";
  const detalhe = [efeitos, p.texto ? `“${p.texto}”` : ""].filter(Boolean).join(" · ");
  return (
    <div className="ped" style={coresDaFaixa(f.cor, !teste?.faixa)} role="status" data-testid="trama-pedido">
      <IconeHex icone={ICONE_DA_ACAO[p.acao]} tamanho={17} />
      <span className="tx"><b>{p.titulo}</b><small>{curta && teste && pronto ? `${teste.total} · ${f.nome}` : p.nome}</small></span>
      {teste && (!curta || contra) && <span className="dd">{teste.total}</span>}
      {contra && (
        <label className="df1"><small>{p.teste!.contra}</small>
          <input inputMode="numeric" placeholder="Total" value={texto} aria-label={`Total de ${p.teste!.contra}`} onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && defesa !== null && !ocupado) onLiberar(defesa); }} />
        </label>
      )}
      {!curta && (teste && pronto ? <span className="tx"><b className="rs">{f.nome}</b><small title={detalhe}>{detalhe}</small></span> : detalhe && !teste ? <span className="tx"><small title={detalhe} style={{ margin: 0 }}>{detalhe}</small></span> : null)}
      <span className="vao" />
      <Botao className="botao botao--neutro botao--outline botao--m" disabled={ocupado} onClick={onRecusar} data-testid="trama-recusar">Recusar</Botao>
      <Botao className="botao botao--solid botao--m" disabled={ocupado || !pronto} onClick={() => onLiberar(defesa ?? undefined)} data-testid="trama-liberar">Liberar</Botao>
    </div>
  );
}
