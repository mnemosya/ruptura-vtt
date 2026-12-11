"use client";

/**
 * Cabeçalho da página de sessão (PRD, Parte 1; prancheta E4-1): número,
 * ao vivo ou "não conta", título, data e duração, e os presentes
 * (pessoa · personagem), com a correção à mão marcada como manual.
 */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, NotebookPen, PenLine } from "lucide-react";
import {
  lerPresentes, setSessionParticipant, type InfoSessao, type Presente,
} from "../../../../../../../lib/campaign/narrativeActions";

const TZ = "America/Sao_Paulo";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ });
const semana = (iso: string) => {
  const d = new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", timeZone: TZ }).replace("-feira", "");
  return d.charAt(0).toUpperCase() + d.slice(1);
};
const duracao = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
};
const hoje = (iso: string) => data(iso) === data(new Date().toISOString());

export function CabecalhoSessao({
  campaignId, sessionId, numero, naoConta, info, titulo, preparo, onAbrirPreparo, onErro,
}: {
  campaignId: string;
  sessionId: string | null;
  numero: number | null;
  naoConta: boolean;
  info: InfoSessao | null;
  /** O campo do título, que é da página. */
  titulo: ReactNode;
  preparo: { id: string; nome: string } | null;
  onAbrirPreparo: (id: string) => void;
  onErro: (m: string) => void;
}) {
  const [presentes, setPresentes] = useState<Presente[] | null>(null);
  const [corrigindo, setCorrigindo] = useState(false);
  const [, setAgora] = useState(0);
  const aoVivo = !!info?.aoVivo;

  const carregar = useCallback(async () => {
    if (!sessionId) { setPresentes([]); return; }
    const r = await lerPresentes(campaignId, sessionId);
    if (r.ok) setPresentes(r.data); else onErro(r.error);
  }, [campaignId, sessionId, onErro]);
  useEffect(() => { void carregar(); }, [carregar]);

  // Ao vivo: o relógio anda e a presença se atualiza sozinha.
  useEffect(() => {
    if (!aoVivo) return;
    const t = setInterval(() => { setAgora(Date.now()); void carregar(); }, 30000);
    return () => clearInterval(t);
  }, [aoVivo, carregar]);

  async function alternar(p: Presente) {
    if (!sessionId) return;
    const r = await setSessionParticipant(campaignId, sessionId, p.userId, !p.incluido);
    if (!r.ok) { onErro(r.error); return; }
    await carregar();
  }

  const cor = aoVivo ? "var(--og-am)" : naoConta ? "var(--og-faint)" : "var(--og-cy)";
  let quando = "";
  if (info) {
    if (aoVivo) quando = `${hoje(info.inicio) ? "Hoje" : semana(info.inicio)}, ${data(info.inicio)} · começou às ${hora(info.inicio)}`;
    else quando = `${semana(info.inicio)}, ${data(info.inicio)} · ${hora(info.inicio)}${info.fim && info.fim !== info.inicio ? `–${hora(info.fim)} · ${duracao(Date.parse(info.fim) - Date.parse(info.inicio))}` : ""}`;
    if (info.manual) quando += " · registrada à mão";
  }
  const visiveis = (presentes ?? []).filter((p) => corrigindo || p.origem !== null);
  const contados = presentes ? presentes.filter((p) => p.incluido).length : info?.presentes ?? 0;

  return (
    <div className="og-cab" data-testid="organizador-cab-sessao">
      <div className="og-cab-num">
        <div className="og-tag">Sessão</div>
        <div style={{ color: cor }}>{naoConta || !numero ? "—" : numero}</div>
      </div>
      <div className="og-cab-corpo">
        {(aoVivo || naoConta) && (
          <div className="og-cab-selos">
            {aoVivo && <span className="og-ao-vivo"><b />AO VIVO</span>}
            {naoConta && <span className="og-nao-conta">NÃO CONTA</span>}
            {aoVivo && preparo && (
              <button type="button" className="og-men" style={{ height: 22, fontSize: 11.5 }} onClick={() => onAbrirPreparo(preparo.id)}>
                <NotebookPen size={12} strokeWidth={1.9} aria-hidden="true" /><span>{preparo.nome}</span>
              </button>
            )}
          </div>
        )}
        {titulo}
        {info && (
          <div className="og-cab-quando">
            {quando}{aoVivo && <> · <span style={{ color: "var(--og-am)" }}>{duracao(Date.now() - Date.parse(info.inicio))} até agora</span></>}
          </div>
        )}
        <div className="og-cab-pres">
          <span className="og-tag">Presentes · {contados}</span>
          <i />
          {sessionId && (
            <button type="button" onClick={() => setCorrigindo((c) => !c)} data-testid="organizador-corrigir">
              {corrigindo ? <Check size={13} aria-hidden="true" /> : <PenLine size={13} aria-hidden="true" />}{corrigindo ? "Pronto" : "Corrigir"}
            </button>
          )}
        </div>
        <div className="og-chips" data-testid="organizador-presentes">
          {visiveis.map((p) => {
            const saiu = aoVivo && p.incluido && p.ultimo && Date.now() - Date.parse(p.ultimo) > 3 * 60000;
            const Tag = corrigindo ? "button" : "span";
            return (
              <Tag key={p.userId} type={corrigindo ? "button" : undefined} className="og-chip-p" data-fora={!p.incluido || undefined}
                data-vivo={aoVivo && p.incluido && !saiu ? "" : undefined} aria-pressed={corrigindo ? p.incluido : undefined}
                onClick={corrigindo ? () => void alternar(p) : undefined} data-testid="organizador-presente">
                <b />{p.narrador ? "Você" : p.nome}
                {p.personagem && <span className="og-chip-p-x">· {p.personagem}</span>}
                {p.origem === "manual" && !p.narrador && <span className="og-tag" style={{ color: "var(--og-am)", letterSpacing: ".1em" }}>manual</span>}
                {saiu && <span className="og-tag" style={{ color: "var(--og-am)", letterSpacing: ".1em" }}>saiu {hora(p.ultimo!)}</span>}
              </Tag>
            );
          })}
        </div>
      </div>
    </div>
  );
}
