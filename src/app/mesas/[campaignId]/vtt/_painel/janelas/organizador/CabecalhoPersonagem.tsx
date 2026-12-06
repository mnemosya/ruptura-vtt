"use client";

/**
 * Cabeçalho da página de PN/PJ (PRD, Parte 4; prancheta E4-2): ligado à
 * ficha e sempre atual, não editável aqui. Página sem ficha tem título
 * livre e o botão Associar ficha.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileUser, ImagePlus, Link2, Radio, UserRound, X } from "lucide-react";
import { enviarImagem, urlDaImagem } from "./editor/ImagemBloco";
import type { Ficha } from "../../../../../../../lib/campaign/fichasDoOrganizador";

/** Retrato da página sem ficha: clicar ou soltar um arquivo escolhe a imagem. */
function RetratoLivre({ campaignId, assetId, onMudar, onErro }: {
  campaignId: string; assetId: string | null; onMudar: (assetId: string | null) => void; onErro: (m: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [sobre, setSobre] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let vivo = true;
    setUrl(null);
    if (assetId) void urlDaImagem(campaignId, assetId).then((u) => { if (vivo) setUrl(u); });
    return () => { vivo = false; };
  }, [campaignId, assetId]);
  async function subir(f: File | undefined) {
    if (!f) return;
    setEnviando(true);
    try { onMudar((await enviarImagem(campaignId, f)).assetId); }
    catch (e) { onErro(e instanceof Error ? e.message : "Não foi possível enviar a imagem."); }
    finally { setEnviando(false); }
  }
  return (
    <div className="og-cab-ret og-ret-livre" data-sem={!assetId || undefined} data-sobre={sobre || undefined} data-enviando={enviando || undefined}
      style={url ? { backgroundImage: `url(${url})` } : undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setSobre(true); } }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setSobre(false); void subir(e.dataTransfer.files[0]); }}>
      <button type="button" className="og-ret-escolher" onClick={() => input.current?.click()} disabled={enviando}
        aria-label={assetId ? "Trocar imagem do personagem" : "Escolher imagem do personagem"} data-testid="organizador-retrato">
        {!assetId && <UserRound size={40} strokeWidth={1.4} aria-hidden="true" className="og-ret-pessoa" />}
        <span className="og-ret-acao"><ImagePlus size={18} strokeWidth={1.8} aria-hidden="true" />{enviando ? "Enviando" : assetId ? "Trocar" : "Imagem"}</span>
      </button>
      {assetId && !enviando && (
        <button type="button" className="og-ret-tirar" aria-label="Tirar a imagem" onClick={() => onMudar(null)} data-testid="organizador-retrato-tirar">
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
        onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}

export function CabecalhoPersonagem({
  ficha, temFicha, fichaExcluida, titulo, livres, onAbrirFicha, onAssociar, campaignId, retrato, onRetrato, onErro,
}: {
  campaignId: string;
  /** Imagem escolhida para a página sem ficha. */
  retrato: string | null;
  onRetrato: (assetId: string | null) => void;
  onErro: (m: string) => void;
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
      <RetratoLivre campaignId={campaignId} assetId={retrato} onMudar={onRetrato} onErro={onErro} />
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
