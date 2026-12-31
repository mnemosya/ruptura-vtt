"use client";

/**
 * Handouts na tela do jogador (PRD 6.4, pranchetas E6-1, E6-3, E6-4 e E6-5).
 *
 * - Mostrar ao grupo: o documento abre na tela de quem está na mesa.
 * - Entregar e Liberar: aviso "Você recebeu", com Abrir.
 * - Ao entrar: "Enquanto você estava fora", com o que chegou e não foi visto.
 * - Pino no mapa: abre o documento ("Encontrado no mapa").
 *
 * O aviso chega pelo canal `campaign:<id>:vtt:handouts`; a carga só traz
 * ids, e o documento vem de `lerHandout`, que confere a posse.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import { getBrowserSupabaseClient } from "@/lib/supabase/browserClient";
import { lerHandout, marcarHandoutsVistos, meusHandouts, mostrarHandoutAoGrupo, type MeuHandout } from "@/lib/campaign/handoutMesaActions";
import type { DocHandout } from "@/lib/campaign/narrativeActions";
import { LeitorHandout } from "../painel/janelas/organizador/handout/PaginaHandout";
import { MiniPele } from "./MiniPele";
import { GuardarItem } from "./GuardarItem";
import { EVENTO_FECHAR_HANDOUT, EVENTO_HANDOUT_NA_TELA, EVENTO_LER_HANDOUT, lerNaMesa, type ComoChegou } from "./mime";
import "./handouts-mesa.css";

const lista = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "");
const TAG: Record<ComoChegou, string> = {
  mostrado: "Mostrado pelo narrador", entregue: "Entregue pelo narrador", liberado: "Liberado pelo narrador",
  mapa: "Encontrado no mapa", aberto: "Encontrado no mapa",
};
const COMO: Record<ComoChegou, string> = {
  mostrado: "Mostrada ao grupo", entregue: "Entregue", liberado: "Liberada", mapa: "Encontrada no mapa", aberto: "Encontrada no mapa",
};

/** A área do mapa: da esquerda até o painel lateral. */
function areaDoMapa() {
  const painel = document.querySelector(".rv-painel")?.getBoundingClientRect();
  const largura = painel && painel.left > 200 ? painel.left : window.innerWidth;
  return { largura, altura: window.innerHeight };
}

type Leitura = { entryId: string; como: ComoChegou; titulo: string; handout: DocHandout; com: string[] };

export function HandoutsNaMesa({ campaignId, ehNarrador }: { campaignId: string; ehNarrador: boolean }) {
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  /** Handout que esta pessoa acabou de mostrar ao grupo. */
  const [mostrado, setMostrado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<MeuHandout | null>(null);
  const [fora, setFora] = useState<MeuHandout[]>([]);
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const vistos = useRef(new Set<string>());

  const marcar = useCallback((ids: string[]) => {
    const novos = ids.filter((i) => !vistos.current.has(i));
    novos.forEach((i) => vistos.current.add(i));
    if (novos.length) void marcarHandoutsVistos(campaignId, novos);
  }, [campaignId]);

  const abrir = useCallback(async (entryId: string, como: ComoChegou) => {
    const r = await lerHandout(campaignId, entryId);
    if (!r.ok || !r.data) return;
    setArea(areaDoMapa());
    window.dispatchEvent(new Event(EVENTO_HANDOUT_NA_TELA));
    setLeitura({ entryId, como, ...r.data });
    marcar([entryId]);
  }, [campaignId, marcar]);

  // Ao entrar: o que chegou e ainda não foi visto.
  useEffect(() => {
    if (ehNarrador) return;
    let vivo = true;
    void lerDaMesa(campaignId, "meusHandouts").then((r) => {
      if (vivo && r.ok) setFora(r.data.filter((h) => !h.visto));
    }).catch(() => {});
    return () => { vivo = false; };
  }, [campaignId, ehNarrador]);

  // Ao vivo: mostrado abre na tela; entregue e liberado avisam.
  useEffect(() => {
    if (ehNarrador) return;
    const client = getBrowserSupabaseClient();
    // Volta de queda: o que chegou com o canal fora do ar não é reenviado.
    let jaAssinou = false;
    const canal = client?.channel(`campaign:${campaignId}:vtt:handouts`, { config: { private: true } })
      .on("broadcast", { event: "handout" }, (m) => {
        const c = m.payload as { entryId?: string; modo?: ComoChegou };
        if (!c?.entryId || !c.modo || c.modo === "aberto") return;
        void meusHandouts(campaignId).then((r) => {
          if (!r.ok) return;
          const h = r.data.find((x) => x.entryId === c.entryId);
          if (!h) return;
          setFora((f) => f.filter((x) => x.entryId !== h.entryId));
          if (c.modo === "mostrado") { void abrir(h.entryId, "mostrado"); return; }
          if (h.visto) return;
          setAviso(h);
          marcar([h.entryId]);
        });
      })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (jaAssinou) void lerDaMesa(campaignId, "meusHandouts").then((r) => { if (r.ok) setFora(r.data.filter((h) => !h.visto)); }).catch(() => {});
        jaAssinou = true;
      });
    return () => { if (canal && client) void client.removeChannel(canal); };
  }, [campaignId, ehNarrador, abrir, marcar]);

  // Pino no mapa e "Abrir" de qualquer aviso.
  useEffect(() => {
    const ler = (e: Event) => {
      const d = (e as CustomEvent<{ entryId: string; como: ComoChegou }>).detail;
      if (d?.entryId) void abrir(d.entryId, d.como);
    };
    window.addEventListener(EVENTO_LER_HANDOUT, ler);
    return () => window.removeEventListener(EVENTO_LER_HANDOUT, ler);
  }, [abrir]);

  // Uma página do Arquivo abriu: ela toma o lugar do handout.
  useEffect(() => {
    const fechar = () => setLeitura(null);
    window.addEventListener(EVENTO_FECHAR_HANDOUT, fechar);
    return () => window.removeEventListener(EVENTO_FECHAR_HANDOUT, fechar);
  }, []);

  useEffect(() => {
    if (!leitura) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setLeitura(null); };
    const mede = () => setArea(areaDoMapa());
    window.addEventListener("keydown", esc);
    window.addEventListener("resize", mede);
    return () => { window.removeEventListener("keydown", esc); window.removeEventListener("resize", mede); };
  }, [leitura]);

  const fecharFora = () => { marcar(fora.map((h) => h.entryId)); setFora([]); };
  const mostraFora = !leitura && fora.length > 0;
  const quemFora = lista([...new Set(fora.flatMap((h) => h.com))]);

  return (
    <>
      {/* No body, como o Console: dentro do contêiner da mesa, a camada da
          leitura ficava presa abaixo dele e "Examinar" abria escondido.
          `key` por handout: abrir outro fecha o anterior e o novo surge. */}
      {leitura && typeof document !== "undefined" ? createPortal(
        <>
          <div className="hm leitura-fundo" style={{ width: area.largura, height: area.altura }} onClick={() => setLeitura(null)} />
          <div key={leitura.entryId} className="hm leitura" role="dialog" aria-label={leitura.titulo} data-testid="handout-na-tela" data-como={leitura.como}
            style={{ left: area.largura / 2, top: "50%", width: Math.min(640, area.largura - 48) }}>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="tag" style={{ color: "#ff8a1f" }}>{TAG[leitura.como]}</div>
                <div style={{ marginTop: 6, font: "800 22px var(--font-oxanium), sans-serif", letterSpacing: ".04em", textTransform: "uppercase", color: "#eaf6ff" }}>{leitura.titulo}</div>
              </div>
              {!ehNarrador && mostrado !== leitura.entryId && (
                <button type="button" className="botao botao--laranja botao--tonal botao--p" data-testid="handout-mostrar-ao-grupo"
                  onClick={() => { const id = leitura.entryId; setMostrado(id); void mostrarHandoutAoGrupo(campaignId, id).then((r) => { if (!r.ok) setMostrado(null); }).catch(() => setMostrado(null)); }}>
                  Mostrar ao grupo
                </button>
              )}
              <button type="button" className="u quad" aria-label="Fechar" data-testid="handout-na-tela-fechar" onClick={() => setLeitura(null)}>
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="leitura-doc"><LeitorHandout campaignId={campaignId} titulo={leitura.titulo} handout={leitura.handout} /></div>
            {leitura.handout.pele === "item" ? <GuardarItem campaignId={campaignId} entryId={leitura.entryId} /> : null}
          </div>
        </>,
        document.body,
      ) : null}

      {aviso && !leitura ? (
        <div role="status" className="hm ch6" data-testid="handout-voce-recebeu"
          style={{ position: "fixed", zIndex: 60, right: window.innerWidth - areaDoMapa().largura + 80, top: 112, width: 360, boxShadow: "0 16px 34px rgba(0,0,0,.55)" }}>
          <div className="ch6 anel6" style={{ display: "flex", gap: 12, padding: 12, background: "linear-gradient(180deg, #0c1828, #08111c)" }}>
            <MiniPele pele={aviso.pele} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="tag" style={{ color: "#ff8a1f" }}>Você recebeu</div>
              <div style={{ marginTop: 4, font: "700 14px var(--font-oxanium), sans-serif", letterSpacing: ".06em", textTransform: "uppercase", color: "#eaf6ff" }}>{aviso.titulo}</div>
              <div style={{ marginTop: 2, fontSize: 12.5, color: "#7f95b3" }}>
                {aviso.modo === "liberado" ? "Liberado para" : "Entregue a"} {lista(aviso.com)} pelo narrador.
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button type="button" className="botao botao--laranja botao--tonal botao--m" data-testid="handout-voce-recebeu-abrir"
                  onClick={() => { const a = aviso; setAviso(null); lerNaMesa(a.entryId, a.modo); }}>
                  <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />Abrir
                </button>
              </div>
            </div>
            <button type="button" className="u" aria-label="Fechar aviso" onClick={() => setAviso(null)}
              style={{ alignSelf: "flex-start", display: "grid", placeItems: "center", width: 24, height: 24, color: "#7f95b3" }}>
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {mostraFora ? (
        <div role="dialog" aria-label="Enquanto você estava fora" className="hm ch6" data-testid="handout-ao-entrar"
          style={{ position: "fixed", zIndex: 60, left: areaDoMapa().largura / 2, top: "40%", width: 420, transform: "translate(-50%, -50%)", boxShadow: "0 20px 44px rgba(0,0,0,.6)" }}>
          <div className="ch6 anel6" style={{ padding: 16, background: "linear-gradient(180deg, #0c1828, #08111c)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1 }}>
                <div className="tag" style={{ color: "#ff8a1f" }}>Enquanto você estava fora</div>
                <div style={{ marginTop: 5, font: "800 17px var(--font-oxanium), sans-serif", letterSpacing: ".04em", textTransform: "uppercase", color: "#eaf6ff" }}>
                  {quemFora || "Você"} recebeu {fora.length === 1 ? "1 handout" : `${fora.length} handouts`}
                </div>
              </div>
              <button type="button" className="u" aria-label="Fechar" data-testid="handout-ao-entrar-fechar" onClick={fecharFora}
                style={{ display: "grid", placeItems: "center", width: 26, height: 26, color: "#7f95b3" }}>
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 14 }}>
              {fora.map((h) => (
                <div key={h.entryId} style={{ display: "flex", alignItems: "center", gap: 12, padding: 8, background: "rgba(5,16,26,.6)", boxShadow: "inset 0 0 0 1px rgba(0,212,255,.12)" }}>
                  <MiniPele pele={h.pele} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ font: "700 12.5px var(--font-oxanium), sans-serif", letterSpacing: ".06em", textTransform: "uppercase", color: "#cfeff4" }}>{h.titulo}</div>
                    <div style={{ marginTop: 3, fontSize: 12, color: "#7f95b3" }}>{COMO[h.modo]}{h.sessao ? ` · Sessão ${h.sessao}` : ""}</div>
                  </div>
                  <button type="button" className="botao botao--laranja botao--tonal botao--p" data-testid="handout-ao-entrar-abrir"
                    onClick={() => { setFora((f) => f.filter((x) => x.entryId !== h.entryId)); lerNaMesa(h.entryId, h.modo); }}>
                    Abrir
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
