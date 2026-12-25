"use client";

/** O cartão de uma peça da malha: a ação principal e as outras que valem agora. */

import { useState } from "react";
import { Settings, X } from "lucide-react";
import type { CartaoDaPeca as Dados, OpcaoDaPeca } from "../../dominio/tramaDoOperador";
import { Botao, Cartao, Custo, ICONE_DA_ACAO, Mini } from "./pecas";

export function CartaoDaPeca({ dados: c, ponto, folga, fuga, parado, onEscolher, onFechar }: {
  dados: Dados; ponto: { x: number; y: number }; folga: number; fuga?: "direita" | "esquerda"; parado: boolean;
  onEscolher: (o: OpcaoDaPeca, texto?: string) => void; onFechar: () => void;
}) {
  /** Instalar Vírus pergunta antes o que dispara o vírus. */
  const [virus, setVirus] = useState<OpcaoDaPeca | null>(null), [texto, setTexto] = useState("");
  const escolher = (o: OpcaoDaPeca) => { if (o.acao === "instalar_virus") setVirus(o); else onEscolher(o); };
  const p = virus ? null : c.primaria, ls = virus ? [] : c.lista;
  return (
    <Cartao ponto={ponto} folga={folga} fuga={fuga} rotulo={c.nome} testId="trama-cartao">
      <div className="cb">
        <span><b>{c.nome}</b>{c.sub && <small className={c.cor}>{c.sub}</small>}{c.info && !virus && <small className="inf">{c.info}</small>}</span>
        <Mini rotulo="Fechar" icone={X} onClick={onFechar} />
      </div>
      {virus && (
        <form className="bl" onSubmit={(e) => { e.preventDefault(); if (texto.trim() && !parado) onEscolher(virus, texto.trim()); }}>
          <input className="cxt" value={texto} maxLength={120} autoFocus aria-label="Gatilho do vírus" placeholder="O que dispara o vírus" onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setVirus(null); } }} />
          <button type="submit" className="rv-mt-tm u prim" disabled={parado || virus.falta || !texto.trim()}>{virus.titulo}{virus.custo && <Custo custo={virus.custo} falta={virus.falta} />}</button>
        </form>
      )}
      {p && (
        <div className="bl">
          <Botao className="prim" disabled={p.acao !== "controle" && (parado || p.falta)} data-acao={p.acao} onClick={() => escolher(p)}>{p.titulo}{p.custo && <Custo custo={p.custo} falta={p.falta} />}</Botao>
          {p.detalhe && <span className="meta">{p.detalhe}</span>}
        </div>
      )}
      {ls.length > 0 && (
        <div className="ls">
          {ls.map((o) => {
            const Icone = o.acao === "controle" ? Settings : ICONE_DA_ACAO[o.acao];
            return (
              <Botao key={o.acao} className="lg" disabled={o.acao !== "controle" && (parado || o.falta)} data-acao={o.acao} onClick={() => escolher(o)}>
                <Icone size={18} strokeWidth={1.7} aria-hidden /><span><b>{o.titulo}</b>{o.detalhe && <small>{o.detalhe}</small>}</span>{o.custo && <Custo custo={o.custo} falta={o.falta} />}
              </Botao>
            );
          })}
        </div>
      )}
    </Cartao>
  );
}
