"use client";

/** O cartão de uma peça da malha: a ação principal e as outras que valem agora. */

import { useState } from "react";
import { Settings } from "lucide-react";
import type { CartaoDaPeca as Dados, OpcaoDaPeca } from "../../dominio/tramaDoOperador";
import { CartaoDaTrama, LinhaDaTrama } from "./CartaoDaTrama";
import { Custo, ICONE_DA_ACAO } from "./pecas";

export function CartaoDaPeca({ dados: c, ponto, folga, aEsquerda, junto, parado, onEscolher, onFechar }: {
  dados: Dados; ponto: { x: number; y: number }; folga: number; aEsquerda: boolean; junto: string; parado: boolean;
  onEscolher: (o: OpcaoDaPeca, texto?: string) => void; onFechar: () => void;
}) {
  /** Instalar Vírus pergunta antes o que dispara o vírus. */
  const [virus, setVirus] = useState<OpcaoDaPeca | null>(null), [texto, setTexto] = useState("");
  const escolher = (o: OpcaoDaPeca) => { if (o.acao === "instalar_virus") setVirus(o); else onEscolher(o); };
  const linhas = [...(c.primaria ? [c.primaria] : []), ...c.lista];
  return (
    <CartaoDaTrama key={virus ? "virus" : "peca"} sobreATela ancora={ponto} folga={folga} aEsquerda={aEsquerda} junto={junto} titulo={c.nome} sub={c.sub} corDoSub={c.cor} refazer={`${linhas.length}${c.info}`}
      onVoltar={virus ? () => setVirus(null) : undefined} onFechar={() => onFechar()} testId="trama-cartao">
      {virus ? (
        <form className="fvi" onSubmit={(e) => { e.preventDefault(); if (texto.trim() && !parado) onEscolher(virus, texto.trim()); }}>
          <input type="text" className="cxt" value={texto} maxLength={120} data-foco="" aria-label="Gatilho do vírus" placeholder="O que dispara o vírus" onChange={(e) => setTexto(e.target.value)} />
          <button type="submit" className="botao botao--largo" disabled={parado || virus.falta || !texto.trim()}>{virus.titulo}{virus.custo && <Custo custo={virus.custo} falta={virus.falta} />}</button>
        </form>
      ) : <>
        {c.info && <p className="cnx">{c.info}</p>}
        {linhas.length > 0 && (
          <div className="ls">
            {linhas.map((o) => (
              <LinhaDaTrama key={o.acao} icone={o.acao === "controle" ? Settings : ICONE_DA_ACAO[o.acao]} nome={o.titulo} sub={o.detalhe} custo={o.custo} falta={o.falta} acao={o.acao}
                desligada={o.acao !== "controle" && (parado || o.falta)} onClick={() => escolher(o)} />
            ))}
          </div>
        )}
      </>}
    </CartaoDaTrama>
  );
}
