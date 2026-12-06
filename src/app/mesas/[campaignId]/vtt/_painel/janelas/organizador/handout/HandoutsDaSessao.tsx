"use client";

/**
 * Seção automática "Handouts" da página da sessão (PRD 6.5): o que foi
 * entregue naquela sessão e para quem. Como "Mencionada em", não se
 * edita nem sai no Markdown; sem entregas, não aparece.
 */

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { handoutsDaSessao, type EntregaHandout, type PaginaResumo } from "../../../../../../../../lib/campaign/narrativeActions";
import type { Ficha } from "../../../../../../../../lib/campaign/fichasDoOrganizador";
import { TIPO } from "./peles";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function HandoutsDaSessao({ campaignId, sessionId, paginas, fichas, onAbrir }: {
  campaignId: string;
  sessionId: string;
  paginas: PaginaResumo[];
  fichas: Record<string, Ficha>;
  onAbrir: (id: string) => void;
}) {
  const [lista, setLista] = useState<EntregaHandout[] | null>(null);
  useEffect(() => {
    let vivo = true;
    void handoutsDaSessao(campaignId, sessionId).then((r) => { if (vivo) setLista(r.ok ? r.data : []); });
    return () => { vivo = false; };
  }, [campaignId, sessionId]);
  if (!lista?.length) return null;

  const nomes = (ids: string[]) => {
    const n = ids.map((x) => fichas[x]?.nome).filter((x): x is string => !!x);
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "—";
  };

  return (
    <section className="og-mencionada" aria-label="Handouts" data-testid="organizador-handouts-da-sessao">
      <div className="og-mencionada-cab">
        <span>Handouts</span>
        <span className="og-tag">{lista.length}</span>
        <i />
        <span className="og-tag">automático</span>
      </div>
      <div className="og-mencionada-lista">
        {lista.map((e) => {
          const p = paginas.find((x) => x.id === e.entryId);
          const t = TIPO[e.modo] ?? TIPO.entregue!;
          return (
            <button key={e.id} type="button" className="og-mz" style={{ boxShadow: `inset 0 0 0 1px rgba(0,212,255,.1), inset 3px 0 0 ${t.cor}` }}
              onClick={() => { if (p) onAbrir(p.id); }} disabled={!p} data-testid="organizador-handout-da-sessao">
              <span className="og-mz-cab">
                <span style={{ color: t.cor }}><FileText size={14} strokeWidth={1.9} aria-hidden="true" /></span>
                <span className="og-mz-nome">{p?.titulo?.trim() || "Handout na lixeira"}</span>
                <span style={{ flex: 1 }} />
                <span className="og-tag">{hora(e.em)}</span>
              </span>
              <span className="og-mz-trecho">{t.como} · {e.grupo ? "Grupo inteiro" : nomes(e.personagens)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
