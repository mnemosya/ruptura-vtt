"use client";

/**
 * Lixeira (prancheta E4-4): cobre lista e página, os cinco menus juntos.
 * Cada página some de vez 30 dias depois de excluída; Restaurar devolve
 * ao lugar de antes (ou à raiz, se a de fora também foi excluída).
 */

import { useCallback, useEffect, useState } from "react";
import { Clock, Eye, RotateCcw, Trash2, X } from "lucide-react";
import { MenuContexto, type MenuContextoEstado } from "./MenuContexto";
import {
  excluirDeVez, listarLixeira, restaurarPagina, type PaginaNaLixeira,
} from "@/lib/campaign/narrativeActions";
import { menuDe, quando } from "./menus";

const PRAZO_DIAS = 30;

function diasRestantes(excluidaEm: string): number {
  const fim = new Date(excluidaEm).getTime() + PRAZO_DIAS * 86400000;
  return Math.max(0, Math.ceil((fim - Date.now()) / 86400000));
}

const nomeDe = (p: PaginaNaLixeira) => p.titulo?.trim() || (p.tipo === "sessao" ? "Sessão" : "Sem título");

function efeitos(p: PaginaNaLixeira): string[] {
  const m = menuDe(p.tipo);
  const lista: string[] = [];
  if (p.tipo === "sessao") lista.push("Volta para Sessões, na posição pela data.", "As sessões seguintes voltam a ser renumeradas.");
  else if (p.fora) lista.push(`Volta para ${m.nome}, dentro de ${p.fora}.`);
  else if (p.parent_id) lista.push(`Volta para ${m.nome}, fora de qualquer página: a de fora também foi excluída.`);
  else lista.push(`Volta para ${m.nome}.`);
  if (p.dentro === 1) lista.push("A página que estava dentro volta junto.");
  if (p.dentro > 1) lista.push(`As ${p.dentro} páginas que estavam dentro voltam junto.`);
  return lista;
}

function definitivo(p: PaginaNaLixeira): string {
  if (p.dentro === 1) return "A página e a página dentro dela somem e não voltam.";
  if (p.dentro > 1) return `A página e as ${p.dentro} páginas dentro dela somem e não voltam.`;
  if (p.tipo === "sessao") return "A página some e não volta. A numeração continua como está agora.";
  return "A página some e não volta.";
}

export function LixeiraOrganizador({
  campaignId, onSair, onRestaurada, onToast,
}: {
  campaignId: string;
  onSair: () => void;
  /** A página voltou: a janela recarrega as listas e abre ela. */
  onRestaurada: (id: string, tipo: PaginaNaLixeira["tipo"]) => void;
  onToast: (m: string, erro?: boolean) => void;
}) {
  const [itens, setItens] = useState<PaginaNaLixeira[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [confirma, setConfirma] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    listarLixeira(campaignId).then((r) => {
      if (!r.ok) { onToast(r.error, true); setItens([]); return; }
      setItens(r.data); setSel(r.data[0]?.id ?? null);
    });
  }, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Botão direito numa linha: Ver, Restaurar, Excluir de vez (com a confirmação de sempre).
  const [ctx, setCtx] = useState<MenuContextoEstado | null>(null);
  const fecharCtx = useCallback(() => setCtx(null), []);
  // Esc fecha primeiro a confirmação, depois sai da lixeira (sem fechar a janela).
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || ctx) return;
      e.stopPropagation(); e.preventDefault();
      if (confirma) setConfirma(false); else onSair();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [confirma, onSair, ctx]);

  const atual = itens?.find((p) => p.id === sel) ?? null;
  const tirar = (id: string) => {
    const resto = (itens ?? []).filter((p) => p.id !== id);
    setItens(resto); setSel(resto[0]?.id ?? null);
  };

  async function restaurar(alvo: PaginaNaLixeira | null = atual) {
    if (!alvo || ocupado) return;
    setOcupado(true);
    const r = await restaurarPagina(campaignId, alvo.id);
    setOcupado(false);
    if (!r.ok) { onToast(r.error, true); return; }
    onToast(`${nomeDe(alvo)} voltou para ${menuDe(alvo.tipo).nome}.`);
    tirar(alvo.id);
    onRestaurada(alvo.id, alvo.tipo);
  }

  async function excluir() {
    if (!atual || ocupado) return;
    setOcupado(true);
    const r = await excluirDeVez(campaignId, atual.id);
    setOcupado(false); setConfirma(false);
    if (!r.ok) { onToast(r.error, true); return; }
    onToast(`Página excluída de vez: ${nomeDe(atual)}.`);
    tirar(atual.id);
  }

  return (
    <div className="og-lixeira" data-testid="organizador-lixeira">
      {ctx && <MenuContexto estado={ctx} onFechar={fecharCtx} />}
      <section>
        <div className="og-lix-cab">
          <div>
            <h3>Lixeira <span>{itens?.length ?? ""}</span></h3>
            <button type="button" className="og-quad" onClick={onSair} aria-label="Sair da lixeira"><X size={18} strokeWidth={2} aria-hidden="true" /><span className="og-dica" aria-hidden="true">Sair da lixeira · Esc</span></button>
          </div>
          <p>Cada página some de vez 30 dias depois de excluída.</p>
        </div>
        <div className="og-itens og-rol">
          {itens?.map((p) => {
            const d = diasRestantes(p.excluida_em);
            return (
              <button key={p.id} type="button" className="og-row" aria-current={p.id === sel} onClick={() => setSel(p.id)}
                onContextMenu={(e) => {
                  e.preventDefault(); setSel(p.id); setConfirma(false);
                  setCtx({ x: e.clientX, y: e.clientY, titulo: nomeDe(p), itens: [
                    { rotulo: "Ver", icone: <Eye size={16} aria-hidden="true" />, acao: () => setSel(p.id) },
                    { rotulo: "Restaurar", icone: <RotateCcw size={16} aria-hidden="true" />, acao: () => void restaurar(p), testid: "organizador-ctx-restaurar" },
                    { tipo: "sep" },
                    { rotulo: "Excluir de vez…", icone: <Trash2 size={16} aria-hidden="true" />, perigo: true, acao: () => { setSel(p.id); setConfirma(true); }, testid: "organizador-ctx-excluir-de-vez" },
                  ] });
                }}>
                <b style={{ background: "#4f7086" }} />
                <span>
                  <span className="og-row-nome" style={{ color: "var(--og-texto)" }}>{nomeDe(p)}</span>
                  <span className="og-row-meta">{menuDe(p.tipo).nome} · {quando(p.excluida_em)}</span>
                </span>
                <span className="og-tag" style={{ color: d <= 3 ? "#ff5f74" : "#4f7086", letterSpacing: ".06em" }}>{d} {d === 1 ? "dia" : "dias"}</span>
              </button>
            );
          })}
          {itens && !itens.length && <div className="og-vz-lix">Lixeira vazia</div>}
        </div>
      </section>
      <article className="og-pagina">
        {atual && (
          <>
            <div className="og-lix-faixa">
              <Clock size={16} aria-hidden="true" />
              <span>Na lixeira · some de vez em {diasRestantes(atual.excluida_em)} dias</span>
              <button type="button" className="botao botao--tonal botao--m" onClick={() => void restaurar()} disabled={ocupado} data-testid="organizador-restaurar">Restaurar</button>
              <button type="button" className="botao botao--vermelho botao--outline botao--m" onClick={() => setConfirma(true)} disabled={ocupado}>Excluir de vez</button>
            </div>
            <div className="og-lix-doc og-rol">
              <div className="og-pg">
                <div className="og-tag">{menuDe(atual.tipo).nome} · excluída {quando(atual.excluida_em)}</div>
                <h1>{nomeDe(atual)}</h1>
                {atual.corpo?.trim() && <p>{atual.corpo.length > 1200 ? `${atual.corpo.slice(0, 1200)}…` : atual.corpo}</p>}
                <div className="og-tag" style={{ margin: "22px 0 8px", letterSpacing: ".14em" }}>Ao restaurar</div>
                <ul className="og-ul">{efeitos(atual).map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            </div>
          </>
        )}
        {confirma && atual && (
          <div className="og-confirma">
            <div role="alertdialog" aria-label="Excluir de vez">
              <div className="og-tag">Excluir de vez</div>
              <h4>{nomeDe(atual)}</h4>
              <p>{definitivo(atual)}</p>
              <div>
                <button type="button" className="botao botao--neutro botao--outline botao--m" onClick={() => setConfirma(false)} autoFocus>Cancelar</button>
                <button type="button" className="botao botao--vermelho botao--outline botao--m" onClick={excluir} disabled={ocupado}>Excluir de vez</button>
              </div>
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
