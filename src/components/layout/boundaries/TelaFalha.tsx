"use client";

/**
 * Tela de falha fora da mesa: erro de rota e "não encontrado".
 *
 * Mesma moldura do login e do convite (`AuthMoldura`, `auth.css`) — é a
 * tela que o resto do app já usa quando não há mesa em volta. O erro do
 * convite (`join/[token]/error.tsx`) foi o modelo: título grande, selo
 * decodificando, aviso no `rv-alert`, ação ciano e a volta em mono.
 *
 * A mesa tem a sua (`mesas/[campaignId]/error.tsx` e `not-found.tsx`),
 * na linguagem das janelas da mesa.
 */

import Link from "next/link";
import { AuthMoldura, Decodifica } from "@/features/auth/LoginForm";

export function TelaFalha({
  titulo,
  selo,
  mensagem,
  tom = "erro",
  acao,
  voltar,
}: {
  titulo: string;
  selo: string;
  mensagem: string;
  /** "erro" pinta o aviso de vermelho; "aviso" (não encontrado) de ciano. */
  tom?: "erro" | "aviso";
  acao?: { rotulo: string; onClick: () => void };
  voltar: { href: string; rotulo: string };
}) {
  return (
    <AuthMoldura>
      <div className="rv-header">
        <div className="rv-brand">
          <h1 className="rv-join-titulo">{titulo}</h1>
          <p className="rv-subtitle"><Decodifica texto={selo} atraso={250} /></p>
        </div>
      </div>
      <div className="rv-form">
        <div className={`rv-alert ${tom === "erro" ? "rv-alert--error" : "rv-alert--info"}`} role={tom === "erro" ? "alert" : undefined}>
          <span>{mensagem}</span>
        </div>
        {acao && (
          <button type="button" onClick={acao.onClick} className="auth-submit-btn auth-submit-btn--cyan">
            {acao.rotulo.toUpperCase()}
          </button>
        )}
        <Link href={voltar.href} className="rv-join-voltar">← {voltar.rotulo.toUpperCase()}</Link>
      </div>
    </AuthMoldura>
  );
}
