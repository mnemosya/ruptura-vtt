"use client";

import { useEffect, useId, useRef, useState } from "react";
import { JanelaFicha } from "../personagem/JanelaFicha";

type Modo = "preco" | "desconto";

const fmt = (n: number) => `Ⱥ ${n.toLocaleString("pt-BR")}`;
const percentual = (de: number, para: number) => (de > 0 ? Math.round((para / de - 1) * 1000) / 10 : 0);

/** Preço combinado para esta compra, em valor ou em desconto. O catálogo não muda. */
export function AjustarPrecoJanela({ nome, precoOriginal, precoAtual, quantidade, onAplicar, onFechar }: {
  nome: string;
  precoOriginal: number;
  precoAtual: number;
  quantidade: number;
  onAplicar: (preco: number) => void;
  onFechar: () => void;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [modo, setModo] = useState<Modo>("preco");
  const [texto, setTexto] = useState(String(precoAtual));
  /** O preço por trás do desconto que a troca preencheu: sem ele, ir e voltar mudaria o valor por arredondamento. */
  const [exato, setExato] = useState<{ texto: string; preco: number } | null>(null);
  useEffect(() => { campo.current?.focus(); campo.current?.select(); }, [modo]);

  const valor = Number(texto.replace(",", "."));
  const valido = texto.trim() !== "" && Number.isFinite(valor) && (modo === "preco" || valor <= 100);
  const preco = !valido ? null : modo === "preco" ? valor : exato?.texto === texto ? exato.preco : Math.round(precoOriginal * (1 - valor / 100));
  const variacao = preco === null ? 0 : percentual(precoOriginal, preco);

  const trocar = (novo: Modo) => {
    if (novo === modo) return;
    const base = preco ?? precoAtual;
    const desconto = String(Math.max(0, -percentual(precoOriginal, base))).replace(".", ",");
    setModo(novo);
    setTexto(novo === "preco" ? String(base) : desconto);
    setExato(novo === "desconto" && base <= precoOriginal ? { texto: desconto, preco: base } : null);
  };
  const dePara = (vezes: number) => (
    <span className="pf-de-para">
      <span>{fmt(precoOriginal * vezes)}</span><i aria-hidden="true">→</i>
      <b>{preco === null ? "—" : fmt(preco * vezes)}</b>
    </span>
  );

  return (
    <JanelaFicha titulo="Ajustar preço" tom="var(--hx-amb)" largura={400} classe="hm-ajuste" naTela onFechar={onFechar} rodapePar
      sub={[<span key="item" className="pf-tag hx-dim">{nome}</span>]}
      rodape={<>
        <button type="button" className="botao botao--outline botao--neutro" onClick={onFechar}>Cancelar</button>
        <button type="submit" form={id} className="botao" disabled={preco === null}>Aplicar</button>
      </>}>
      <div className="pf-escolha" role="group" aria-label="Como ajustar">
        <button type="button" className="pf-opcao" aria-pressed={modo === "preco"} onClick={() => trocar("preco")}><span>Preço</span><b>Ⱥ</b></button>
        <button type="button" className="pf-opcao" aria-pressed={modo === "desconto"} onClick={() => trocar("desconto")}><span>Desconto</span><b>%</b></button>
      </div>
      <form id={id} onSubmit={(e) => { e.preventDefault(); if (preco !== null) onAplicar(preco); }}>
        <label className="hm-ajuste-campo">
          <span className="pf-tag hx-dim">{modo === "desconto" ? "Desconto" : quantidade > 1 ? "Preço por unidade" : "Preço"}</span>
          <span className="hm-ajuste-valor">
            {modo === "preco" && <i aria-hidden="true">Ⱥ</i>}
            <input ref={campo} inputMode="decimal" autoComplete="off" placeholder="0" value={texto} aria-invalid={!valido || undefined}
              onChange={(e) => setTexto(modo === "preco" ? e.target.value.replace(/\D/g, "").slice(0, 9) : e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))} />
            {modo === "desconto" && <i aria-hidden="true">%</i>}
          </span>
        </label>
        {!valido && texto !== "" && <p role="alert" className="hm-ajuste-erro">O desconto vai de 0 a 100%.</p>}
      </form>
      <div className="pf-linhas" aria-live="polite">
        <div>
          <span className="pf-tag hx-dim">{quantidade > 1 ? "Por unidade" : "Total"}</span>
          <span className="hm-ajuste-linha">
            {dePara(1)}
            {variacao !== 0 && <small data-sobe={variacao > 0 || undefined}>{variacao > 0 ? "+" : "−"}{Math.abs(variacao).toLocaleString("pt-BR")}%</small>}
          </span>
        </div>
        {quantidade > 1 && <div><span className="pf-tag hx-dim">Total · {quantidade} unidades</span>{dePara(quantidade)}</div>}
      </div>
    </JanelaFicha>
  );
}
