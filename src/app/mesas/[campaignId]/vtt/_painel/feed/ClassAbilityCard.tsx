"use client";

import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ACCENTS, DadosRolados, INK_DIM, MONO, OXANIUM, TEKO } from "@/app/mesas/[campaignId]/vtt/_dados3d/ResultadoRolagem";
import { CartaoBase } from "../ui/CartaoBase";
import { cabecalhoDe } from "./CabecalhoPersonagem";
import { acentoDoCartao, type CartaoHabilidade } from "./contratos";

export function ClassAbilityCard({ cartao, hora, visibilidade }: {
  cartao: CartaoHabilidade;
  hora: string;
  visibilidade?: ReactNode;
}) {
  const { alvo, detalhe, formula, resultado, custoPa, custoClasse, dado } = cartao;
  const pendente = !!formula && !resultado;
  const cor = resultado ? "var(--pn-a)" : pendente ? ACCENTS.slate.hex : ACCENTS.cyan.hex;
  const variacao = resultado?.antes != null && resultado.depois != null;
  const valor = resultado ? `${variacao && resultado.valor > 0 ? "+" : ""}${resultado.valor}` : null;
  const complemento = [
    alvo,
    variacao ? `${resultado.antes} → ${resultado.depois}` : null,
    !dado ? formula : null,
  ].filter(Boolean).join(" · ");
  const custos = [custoPa > 0 ? `−${custoPa} PA` : null, custoClasse].filter(Boolean);

  return (
    <CartaoBase
      tipo="Habilidade de classe"
      icone={<Sparkles />}
      acento={acentoDoCartao(cartao)}
      autor={`${cartao.autoria.nome} · ${cartao.nome}`}
      hora={hora}
      horaISO={cartao.criadoEm}
      cabecalho={cabecalhoDe(cartao.autoria)}
      visibilidade={visibilidade}
      semSubtitulo
      testId="painel-feed-habilidade"
      atributos={{ "data-kind": "habilidade" }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {valor != null ? <strong style={{ flex: "none", font: `600 44px/.75 ${TEKO}`, color: cor }}>{valor}</strong> : null}
        <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
          <span style={{ font: `800 12px ${OXANIUM}`, letterSpacing: ".12em", textTransform: "uppercase", color: cor }}>
            {resultado?.rotulo ?? (pendente ? "Recuperação pendente" : detalhe ?? "Habilidade usada")}
          </span>
          {complemento ? (
            <span style={{ font: `10px ${MONO}`, textTransform: "uppercase", letterSpacing: ".05em", color: INK_DIM }}>
              {complemento}
            </span>
          ) : null}
        </div>
      </div>
      {dado || custos.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          {dado ? <DadosRolados dados={[dado.valor]} maiorDado={dado.valor} faces={dado.faces} /> : null}
          {dado && dado.bonus > 0 ? <span style={{
            padding: "2px 6px", border: "1px dashed rgba(127,149,179,.35)",
            font: `700 10px/14px ${MONO}`, color: INK_DIM,
          }}>+{dado.bonus} bônus</span> : null}
          {custos.map((custo) => <span key={custo} style={{
            padding: "2px 6px", border: "1px dashed rgba(127,149,179,.35)",
            font: `700 10px/14px ${MONO}`, color: "var(--pn-am)",
          }}>{custo}</span>)}
        </div>
      ) : null}
    </CartaoBase>
  );
}
