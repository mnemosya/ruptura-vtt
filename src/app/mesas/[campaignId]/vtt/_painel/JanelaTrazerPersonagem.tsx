"use client";

/**
 * "Trazer existente" — copia para esta campanha um personagem da própria
 * conta que está em outra campanha ou sem campanha. O original fica onde
 * está; a cópia nasce aqui (o jogador já recebe o controle).
 *
 * Porte literal da prancheta B · Vitrine da Forja (canvas "Trazer
 * personagem — 3 opções"): abas por origem, trilho de cards com a sigla
 * no hexágono da vertente e o rodapé "origem → destino".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCamada } from "../../../../_design/camadas";
import { ehEnter } from "../../../../_design/teclado";
import { lerPersonagensParaTrazerAction, type PersonagemParaTrazerPainel } from "./acoes/personagensPainel";
import { siglaDoNome } from "./personagensModelo";
import { BuscaDiretorio } from "./Diretorio";
import "./trazer-personagem.css";

const COR_VERTENTE: Record<string, string> = {
  biotica: "#3ccf6e", cognitiva: "#8b5cf6", material: "#f5a200",
  energetica: "#f07a1f", cinetica: "#e0455f", sinaptica: "#35c7d8",
};
const COR_SEM_VERTENTE = "#6b7f8c";

const NOME_CLASSE: Record<string, string> = {
  ancora: "Âncora", cacador: "Caçador", combatente: "Combatente", face: "Face",
  infiltrador: "Infiltrador", tecnico: "Técnico", vanguarda: "Vanguarda",
};

const SEM_CAMPANHA = "__sem__";
const TODAS = "__todas__";

/** Busca sem caixa e sem acento ("tecnico" acha "Técnico"). */
const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const nomeDaClasse = (p: PersonagemParaTrazerPainel) => (p.classe && NOME_CLASSE[p.classe]) ?? p.classe ?? "Sem classe";

const NOME_VERTENTE: Record<string, string> = {
  biotica: "Biótica", cognitiva: "Cognitiva", material: "Material",
  energetica: "Energética", cinetica: "Cinética", sinaptica: "Sináptica",
};
const nomeDaVertente = (p: PersonagemParaTrazerPainel) => (p.vertente && NOME_VERTENTE[p.vertente]) ?? p.vertente ?? "Sem vertente";

const corDe = (p: PersonagemParaTrazerPainel) => (p.vertente && COR_VERTENTE[p.vertente]) || COR_SEM_VERTENTE;
const origemDe = (p: PersonagemParaTrazerPainel) => p.origemCampaignId ?? SEM_CAMPANHA;

function IconeOrigem({ semCampanha }: { semCampanha: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={semCampanha
        ? "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0"
        : "M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"} />
    </svg>
  );
}

export function JanelaTrazerPersonagem({
  aberto,
  campaignId,
  onFechar,
  onTrazer,
}: {
  aberto: boolean;
  campaignId: string;
  onFechar: () => void;
  /** Cria a cópia; devolve a mensagem de erro, ou `null` quando deu certo. */
  onTrazer: (characterId: string) => Promise<string | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const trilhoRef = useRef<HTMLDivElement>(null);
  const abridorRef = useRef<HTMLElement | null>(null);
  const [montado, setMontado] = useState(false);
  const [lista, setLista] = useState<PersonagemParaTrazerPainel[] | null>(null);
  const [destino, setDestino] = useState("");
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [aba, setAba] = useState(TODAS);
  const [busca, setBusca] = useState("");
  const [selId, setSelId] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => setMontado(true), []);

  const fechar = useCallback(() => {
    if (ocupado) return;
    onFechar();
    abridorRef.current?.focus?.({ preventScroll: true });
  }, [ocupado, onFechar]);

  useCamada({ aberta: aberto, fechar, raiz: ref, modal: true });

  useEffect(() => {
    if (!aberto) return;
    abridorRef.current = document.activeElement as HTMLElement | null;
    setLista(null); setErroLista(null); setErro(null); setAba(TODAS); setBusca(""); setSelId(null);
    let vivo = true;
    lerPersonagensParaTrazerAction(campaignId)
      .then((r) => {
        if (!vivo) return;
        if (r.ok && r.dados) {
          setLista(r.dados.personagens);
          setDestino(r.dados.destino);
          setSelId(r.dados.personagens[0]?.characterId ?? null);
        } else setErroLista(r.erro ?? "Falha ao carregar seus personagens.");
      })
      .catch(() => { if (vivo) setErroLista("Falha ao carregar seus personagens."); });
    const t = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => { vivo = false; cancelAnimationFrame(t); };
  }, [aberto, campaignId]);

  const abas = useMemo(() => {
    if (!lista) return [];
    const origens = new Map<string, { nome: string; qtd: number }>();
    for (const p of lista) {
      const k = origemDe(p);
      const atual = origens.get(k);
      if (atual) atual.qtd += 1;
      else origens.set(k, { nome: p.origemNome ?? "Sem campanha", qtd: 1 });
    }
    // "Sem campanha" por último, como na prancheta.
    const ordenadas = [...origens.entries()].sort(([a], [b]) => (a === SEM_CAMPANHA ? 1 : b === SEM_CAMPANHA ? -1 : 0));
    return [{ id: TODAS, nome: "Todas", qtd: lista.length }, ...ordenadas.map(([id, o]) => ({ id, ...o }))];
  }, [lista]);

  const visiveis = useMemo(() => {
    const q = normalizar(busca.trim());
    return (lista ?? []).filter((p) =>
      (aba === TODAS || origemDe(p) === aba)
      && (!q || normalizar(p.nome).includes(q) || normalizar(nomeDaClasse(p)).includes(q) || normalizar(nomeDaVertente(p)).includes(q)));
  }, [lista, aba, busca]);
  const sel = lista?.find((p) => p.characterId === selId) ?? null;

  const trazer = useCallback(async () => {
    if (!sel || ocupado) return;
    setOcupado(true); setErro(null);
    const falha = await onTrazer(sel.characterId);
    setOcupado(false);
    if (falha) { setErro(falha); return; }
    onFechar();
  }, [sel, ocupado, onTrazer, onFechar]);

  const rolar = (sentido: 1 | -1) => trilhoRef.current?.scrollBy({ left: sentido * (180 + 14) * 2, behavior: "smooth" });

  if (!aberto || !montado) return null;

  return createPortal(
    <>
      <div className="rv-tp-fundo" role="presentation" onClick={fechar} />
      <section
        ref={ref}
        className="rv-tp"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rv-tp-titulo"
        data-testid="janela-trazer-personagem"
        onKeyDown={(e) => {
          if (ehEnter(e) && (e.target as HTMLElement).closest(".rv-tp-aba, .rv-tp-ghost") === null) {
            e.preventDefault();
            void trazer();
          }
        }}
      >
        <div className="rv-tp-in">
          <header className="rv-tp-cab">
            <h2 className="rv-tp-titulo" id="rv-tp-titulo">Trazer personagem</h2>
            <button type="button" className="rv-tp-ghost rv-tp-fechar" aria-label="Fechar" onClick={fechar} disabled={ocupado}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </header>

          <div className="rv-tp-abas">
            {abas.map((a) => (
              <button key={a.id} type="button" className="rv-tp-aba" aria-pressed={aba === a.id} onClick={() => setAba(a.id)}>
                {a.nome}<span className="rv-tp-aba-qtd">{a.qtd}</span>
              </button>
            ))}
            <span className="rv-tp-setas">
              <button type="button" className="rv-tp-ghost rv-tp-seta" aria-label="Anteriores" onClick={() => rolar(-1)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <button type="button" className="rv-tp-ghost rv-tp-seta" aria-label="Próximos" onClick={() => rolar(1)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
            </span>
          </div>

          <div className="rv-tp-busca rv-pn-linha-busca">
            <BuscaDiretorio
              valor={busca}
              onMudar={setBusca}
              rotulo="Buscar personagem por nome ou classe"
              placeholder="Buscar personagem…"
              testId="trazer-personagem-busca"
            />
          </div>

          <div className="rv-tp-trilho" ref={trilhoRef}>
            {erroLista ? (
              <p className="rv-tp-estado" role="alert">{erroLista}</p>
            ) : !lista ? (
              <p className="rv-tp-estado" role="status">Carregando seus personagens…</p>
            ) : lista.length === 0 ? (
              <p className="rv-tp-estado" role="status">Você não tem personagens fora desta campanha.</p>
            ) : visiveis.length === 0 ? (
              <p className="rv-tp-estado" role="status">Nenhum personagem com esse nome.</p>
            ) : (
              visiveis.map((p) => (
                <button
                  key={p.characterId}
                  type="button"
                  className="rv-tp-card"
                  aria-pressed={p.characterId === selId}
                  style={{ "--v": corDe(p) } as React.CSSProperties}
                  onClick={() => { setSelId(p.characterId); setErro(null); }}
                  data-testid="trazer-personagem-card"
                >
                  <span className="rv-tp-cc">
                    <span className="rv-tp-holo">
                      {p.ranking && <span className="rv-tp-rank">Rank {p.ranking}</span>}
                      {/* Com avatar, a cara ocupa o hexágono; sem, a sigla no hexágono duplo. */}
                      {p.avatarUrl && <img className="rv-tp-avatar" src={p.avatarUrl} alt="" draggable={false} />}
                      <svg className="rv-tp-hex" width="86" height="96" viewBox="0 0 86 96" aria-hidden="true">
                        <path d="M43 3 81 25v46L43 93 5 71V25z" fill="none" stroke="var(--v)" strokeOpacity=".7" strokeWidth="1.4" />
                        {!p.avatarUrl && <path d="M43 13 72 30v36L43 83 14 66V30z" fill="var(--v)" fillOpacity=".1" stroke="var(--v)" strokeOpacity=".25" />}
                      </svg>
                      {!p.avatarUrl && <span className="rv-tp-sigla">{siglaDoNome(p.nome) || "?"}</span>}
                    </span>
                    <span className="rv-tp-info">
                      <span className="rv-tp-nome">{p.nome}</span>
                      <span className="rv-tp-classe"><span className="rv-tp-losango" />{nomeDaClasse(p)}</span>
                      <span className="rv-tp-classe"><span className="rv-tp-losango" />{nomeDaVertente(p)}</span>
                      <span className="rv-tp-origem"><IconeOrigem semCampanha={!p.origemCampaignId} />{p.origemNome ?? "Sem campanha"}</span>
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>

          <footer className="rv-tp-rodape" style={sel ? ({ "--v": corDe(sel) } as React.CSSProperties) : undefined}>
            {sel && (
              <>
                <span className="rv-tp-face" aria-hidden="true">
                  {sel.avatarUrl ? <img src={sel.avatarUrl} alt="" draggable={false} /> : siglaDoNome(sel.nome) || "?"}
                </span>
                <span className="rv-tp-sel">
                  <span className="rv-tp-sel-nome">{sel.nome}</span>
                  <span className="rv-tp-rota">
                    {sel.origemNome ?? "Sem campanha"}
                    <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true"><path d="M0 4h19M16 1l3 3-3 3" fill="none" stroke="#00d4ff" strokeWidth="1.2" /></svg>
                    <span className="rv-tp-rota-destino">{destino}</span>
                  </span>
                </span>
              </>
            )}
            {erro && <span className="rv-tp-erro" role="alert">{erro}</span>}
            <span className="rv-tp-acoes">
              <button type="button" className="rv-tp-ghost rv-tp-cancelar" onClick={fechar} disabled={ocupado}>Cancelar</button>
              <button type="button" className="rv-tp-prim" onClick={() => void trazer()} disabled={!sel || ocupado} data-testid="trazer-personagem-confirmar">
                Trazer cópia<span className="rv-tp-kbd">↵</span>
              </button>
            </span>
          </footer>
        </div>
      </section>
    </>,
    document.body,
  );
}
