"use client";

/**
 * "Mencionada em" (PRD 4.4; prancheta E3-5): montada sozinha no fim da
 * página, com o trecho em volta de cada menção. Sessões primeiro, da
 * mais recente para a mais antiga. Não é editável nem sai no Markdown.
 */

import { useContext, useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { mencionadaEm, type Mencao, type PaginaResumo } from "../../../../../../../lib/campaign/narrativeActions";
import { ContextoMencoes, ICONE_TIPO, NOME_TIPO, type TipoAlvo } from "./editor/mencoes";
import { diaMes, tituloDe } from "./menus";

const COR: Record<string, string> = { sessao: "#00d4ff", lugar: "#00d4ff", anotacao: "#ff8a1f", npc: "#ff8a1f", handout: "#22d3aa" };

export function MencionadaEm({ campaignId, id, numeros, onAbrir }: {
  campaignId: string;
  id: string;
  numeros: Map<string, number>;
  onAbrir: (id: string) => void;
}) {
  const ctx = useContext(ContextoMencoes);
  const [lista, setLista] = useState<Mencao[] | null>(null);

  useEffect(() => {
    let vivo = true;
    void mencionadaEm(campaignId, id).then((r) => { if (vivo) setLista(r.ok ? r.data : []); });
    return () => { vivo = false; };
  }, [campaignId, id]);

  if (!lista) return null;
  const sessoes = lista.filter((m) => m.tipo === "sessao")
    .sort((a, b) => (b.acontecida_em ?? b.criado_em).localeCompare(a.acontecida_em ?? a.criado_em));
  const paginas = lista.filter((m) => m.tipo !== "sessao");

  const nomeAtual = (mid: string, nome: string) => ctx?.alvos.find((a) => a.id === mid)?.nome ?? ctx?.apagados.get(mid) ?? nome;

  const cartao = (m: Mencao) => {
    const Icone = ICONE_TIPO[m.tipo as TipoAlvo] ?? FileText;
    const cor = COR[m.tipo] ?? "#00d4ff";
    return (
      <button key={m.id} type="button" className="og-mz" style={{ boxShadow: `inset 0 0 0 1px rgba(0,212,255,.1), inset 3px 0 0 ${cor}` }}
        onClick={() => onAbrir(m.id)} data-testid="organizador-mencionada">
        <span className="og-mz-cab">
          <span style={{ color: cor }}><Icone size={14} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="og-mz-nome">{tituloDe(m as PaginaResumo, numeros)}</span>
          <span style={{ flex: 1 }} />
          <span className="og-tag">{m.tipo === "sessao" ? diaMes(m.acontecida_em ?? m.criado_em) : NOME_TIPO[m.tipo as TipoAlvo]}</span>
        </span>
        {m.trecho.length > 0 && (
          <span className="og-mz-trecho">
            {m.trecho.map((p, i) => {
              if ("t" in p) return <span key={i}>{p.t}</span>;
              const vivo = ctx?.alvos.find((a) => a.id === p.m.id);
              const I = ICONE_TIPO[(vivo?.tipo ?? (p.m.alvo === "cena" ? "cena" : "anotacao")) as TipoAlvo] ?? FileText;
              return <span key={i} className="og-men" data-morta={!vivo || undefined}><I size={12} strokeWidth={1.9} aria-hidden="true" />{nomeAtual(p.m.id, p.m.nome)}</span>;
            })}
          </span>
        )}
      </button>
    );
  };

  return (
    <section className="og-mencionada" aria-label="Mencionada em" data-testid="organizador-mencionada-em">
      <div className="og-mencionada-cab">
        <span>Mencionada em</span>
        <span className="og-tag">{lista.length}</span>
        <i />
        <span className="og-tag">automático</span>
      </div>
      {!lista.length && <p className="og-mencionada-nada">Nenhuma página cita esta ainda. Use @ em outra página para citar.</p>}
      {sessoes.length > 0 && (
        <>
          <div className="og-tag og-mencionada-grupo">Sessões</div>
          <div className="og-mencionada-lista">{sessoes.map(cartao)}</div>
        </>
      )}
      {paginas.length > 0 && (
        <>
          <div className="og-tag og-mencionada-grupo" style={sessoes.length ? { marginTop: 16 } : undefined}>Páginas</div>
          <div className="og-mencionada-lista">{paginas.map(cartao)}</div>
        </>
      )}
    </section>
  );
}
