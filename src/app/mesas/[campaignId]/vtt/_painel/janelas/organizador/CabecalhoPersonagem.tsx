"use client";

/**
 * Cabeçalho da página de PN/PJ (PRD, Parte 4; prancheta E4-2): ligado à
 * ficha e sempre atual, não editável aqui. Página sem ficha tem título
 * livre e o botão Associar ficha.
 */

import { useState, type ReactNode } from "react";
import { FileUser, Link2, Radio, UserRound } from "lucide-react";
import type { Ficha } from "../../../../../../../lib/campaign/fichasDoOrganizador";

export function CabecalhoPersonagem({
  ficha, temFicha, fichaExcluida, titulo, livres, onAbrirFicha, onAssociar,
}: {
  ficha: Ficha | null;
  /** A página aponta para uma ficha (que pode ter deixado a campanha). */
  temFicha: boolean;
  fichaExcluida: boolean;
  titulo: ReactNode;
  /** Fichas da campanha que ainda podem ser associadas. */
  /** Todas as fichas; `comPagina` vai para a lixeira ao associar (5.5). */
  livres: (Ficha & { comPagina?: boolean })[];
  onAbrirFicha: (characterId: string) => void;
  onAssociar: (characterId: string) => void;
}) {
  const [escolhendo, setEscolhendo] = useState(false);
  const sumiu = (temFicha && !ficha) || (!temFicha && fichaExcluida);

  if (ficha) {
    const atributos = [
      ["Classe", ficha.classe], ["Vertente", ficha.vertente], ["Rank", ficha.rank],
      ["Região", ficha.regiao], ["Antecedente", ficha.antecedente],
    ].filter(([, v]) => v) as [string, string][];
    return (
      <div className="og-cab og-cab-pj" data-testid="organizador-cab-personagem">
        <div className="og-cab-ret" style={ficha.retrato ? { backgroundImage: `url(${ficha.retrato})` } : undefined}>
          {!ficha.retrato && <UserRound size={40} strokeWidth={1.4} aria-hidden="true" />}
        </div>
        <div className="og-cab-corpo" style={{ gap: 6 }}>
          <div className="og-cab-selos">
            <span className="og-tag" style={{ color: ficha.pj ? "var(--og-cy)" : "var(--og-am)" }}>
              {ficha.pj ? `PJ${ficha.jogador ? ` · de ${ficha.jogador}` : ""}` : "PN"}
            </span>
            <span style={{ flex: 1 }} />
            <span className="og-tag" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--og-faint)", letterSpacing: ".12em" }}>
              <Radio size={12} aria-hidden="true" />da ficha, ao vivo
            </span>
          </div>
          {titulo}
          {ficha.codinome && <div className="og-cab-cod">{ficha.codinome}</div>}
          {atributos.length > 0 && (
            <div className="og-chips" style={{ marginTop: 6 }}>
              {atributos.map(([k, v]) => <span key={k} className="og-cab-atr"><span className="og-tag">{k}</span><span>{v}</span></span>)}
            </div>
          )}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="og-cab-btn" style={{ color: "var(--og-cy)" }} onClick={() => onAbrirFicha(ficha.id)} data-testid="organizador-abrir-ficha">
              <FileUser size={15} aria-hidden="true" />Abrir ficha
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="og-cab og-cab-pj" data-testid="organizador-cab-personagem" style={{ position: "relative" }}>
      <div className="og-cab-ret" data-sem><UserRound size={40} strokeWidth={1.4} aria-hidden="true" /></div>
      <div className="og-cab-corpo">
        <span className="og-tag" style={{ color: "var(--og-am)" }}>{sumiu ? "PN/PJ · ficha excluída" : "PN · sem ficha"}</span>
        {titulo}
        <div className="og-cab-cod" style={{ color: "var(--og-apagado)" }}>
          {sumiu ? "A ficha deste personagem não existe mais." : "Sem ficha associada."}
        </div>
        {!temFicha && (
          <div style={{ marginTop: 6 }}>
            <button type="button" className="og-cab-btn" style={{ color: "var(--og-am)" }} onClick={() => setEscolhendo((e) => !e)}
              disabled={!livres.length} data-testid="organizador-associar">
              <Link2 size={15} aria-hidden="true" />Associar ficha
            </button>
          </div>
        )}
      </div>
      {escolhendo && (
        <div className="og-ovl og-rol" role="menu" aria-label="Associar ficha" style={{ left: 144, top: 150, width: 300, maxHeight: 320, padding: 6 }}>
          <div className="og-tag" style={{ padding: "6px 10px 8px", color: "var(--og-am)" }}>Fichas da campanha</div>
          {livres.map((f) => (
            <button key={f.id} type="button" role="menuitem" className="og-mi" onClick={() => { setEscolhendo(false); onAssociar(f.id); }}>
              <span className="og-mi-dois"><span>{f.nome}</span><span>{f.pj ? `PJ${f.jogador ? ` · ${f.jogador}` : ""}` : "PN"}{f.classe ? ` · ${f.classe}` : ""}{f.comPagina ? " · já tem página" : ""}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
