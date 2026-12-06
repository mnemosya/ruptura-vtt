"use client";

/**
 * Pino de handout no mapa (PRD 6.4, pranchetas E6-2, E6-3 e E6-7 K).
 *
 * Losango pequeno, sem ícone e igual para qualquer pele. Escondido fica
 * parado e laranja, só o narrador vê. Visível, o jogador clica, abre e o
 * personagem dele guarda o handout. Desenhado em HTML por cima do mapa,
 * na posição de tela do hex (`mundoParaTela`), como os botões de área.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpenText, Eye, EyeOff, MapPinXInside, MousePointerClick } from "lucide-react";
import { getBrowserSupabaseClient } from "../../../../../lib/supabase/browserClient";
import { abrirPino, mudarPino, pinosDaCena, porPino, type PinoHandout } from "../../../../../lib/campaign/handoutMesaActions";
import { hexParaPixel, type Hex } from "../_mapa/hex";
import { TAM } from "../_mapa/MapaHex";
import { MiniPele } from "./MiniPele";
import { EVENTO_SELECIONAR_PINO, lerNaMesa, pedirOrganizador } from "./mime";
import "./handouts-mesa.css";

type Tela = (mundo: { x: number; y: number }) => { x: number; y: number } | null;

export function usePinosDeHandout(campaignId: string, sceneId: string | null) {
  const [pinos, setPinos] = useState<PinoHandout[]>([]);
  const leitura = useRef(0);
  const reler = useCallback(async () => {
    if (!sceneId) return;
    const n = ++leitura.current;
    const r = await pinosDaCena(campaignId, sceneId);
    if (n === leitura.current && r.ok) setPinos(r.data);
  }, [campaignId, sceneId]);
  useEffect(() => {
    setPinos([]);
    if (!sceneId) return;
    const client = getBrowserSupabaseClient();
    let primeira = true;
    const canal = client?.channel(`campaign:${campaignId}:vtt:handout-pinos`, { config: { private: true } })
      .on("broadcast", { event: "pinos" }, (m) => { if ((m.payload as { sceneId?: string })?.sceneId === sceneId) void reler(); })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (primeira) primeira = false; else void reler();
      });
    void reler();
    return () => { ++leitura.current; if (canal && client) void client.removeChannel(canal); };
  }, [campaignId, sceneId, reler]);
  return { pinos, reler };
}

const lista = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}` : n[0] ?? "");

export function PinosDeHandout({ campaignId, sceneId, pinos, ehNarrador, mundoParaTela, paraHex, onMudou, onErro }: {
  campaignId: string;
  sceneId: string;
  /** Tela → ponto do mapa (axial fracionário), para arrastar o pino. */
  paraHex: (x: number, y: number) => Hex | null;
  pinos: PinoHandout[];
  ehNarrador: boolean;
  mundoParaTela: Tela;
  onMudou: () => void;
  onErro: (m: string) => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  /* Narrador arrasta o pino para qualquer ponto; sem mover, o clique abre o menu. */
  const [arrasto, setArrasto] = useState<{ id: string; q: number; r: number; solto?: boolean } | null>(null);
  useEffect(() => {
    if (!arrasto?.solto) return;
    const p = pinos.find((x) => x.id === arrasto.id);
    if (!p || (Math.abs(p.q - arrasto.q) < 1e-6 && Math.abs(p.r - arrasto.r) < 1e-6)) setArrasto(null);
  }, [pinos, arrasto]);
  const engolirClique = useRef(false);
  function comecarArrasto(e: React.PointerEvent, p: PinoHandout) {
    if (!ehNarrador || e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY;
    let movendo = false, ultimo: Hex | null = null;
    const mover = (ev: PointerEvent) => {
      if (!movendo && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!movendo) { movendo = true; setSel(null); document.documentElement.dataset.arrastandoPino = ""; }
      const h = paraHex(ev.clientX, ev.clientY);
      if (h) { ultimo = h; setArrasto({ id: p.id, q: h.q, r: h.r }); }
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover, true);
      window.removeEventListener("pointerup", soltar, true);
      window.removeEventListener("pointercancel", soltar, true);
      delete document.documentElement.dataset.arrastandoPino;
      if (!movendo) return;
      engolirClique.current = true;
      setTimeout(() => { engolirClique.current = false; }, 0);
      if (!ultimo || (ultimo.q === p.q && ultimo.r === p.r)) { setArrasto(null); return; }
      const destino = ultimo;
      // O pino fica no destino até a lista do servidor chegar com ele (efeito abaixo).
      setArrasto({ id: p.id, q: destino.q, r: destino.r, solto: true });
      void porPino(campaignId, p.entryId, sceneId, destino.q, destino.r).then((r) => {
        if (!r.ok) { onErro(r.error); setArrasto(null); }
        onMudou();
      });
    };
    window.addEventListener("pointermove", mover, true);
    window.addEventListener("pointerup", soltar, true);
    window.addEventListener("pointercancel", soltar, true);
  }

  useEffect(() => {
    if (!ehNarrador) return;
    const ir = (e: Event) => setSel((e as CustomEvent<{ pinoId: string }>).detail.pinoId);
    window.addEventListener(EVENTO_SELECIONAR_PINO, ir);
    return () => window.removeEventListener(EVENTO_SELECIONAR_PINO, ir);
  }, [ehNarrador]);

  useEffect(() => {
    if (!sel) return;
    const fora = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (caixa.current?.contains(t) || t.closest?.("[data-pino-handout]")) return;
      setSel(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSel(null); };
    window.addEventListener("pointerdown", fora, true);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", fora, true); window.removeEventListener("keydown", esc); };
  }, [sel]);

  const telaDe = (p: PinoHandout) => mundoParaTela(hexParaPixel(arrasto?.id === p.id ? arrasto : { q: p.q, r: p.r }, TAM));

  async function mudar(p: PinoHandout, visivel: boolean | null) {
    const r = await mudarPino(campaignId, p.id, visivel);
    if (!r.ok) { onErro(r.error); return; }
    if (visivel === null) setSel(null);
    onMudou();
  }

  async function abrir(p: PinoHandout) {
    if (!p.euTenho) {
      const r = await abrirPino(campaignId, p.id);
      if (!r.ok) { onErro(r.error); onMudou(); return; }
      onMudou();
    }
    lerNaMesa(p.entryId, "aberto");
  }

  const selecionado = pinos.find((p) => p.id === sel) ?? null;
  const posSel = selecionado ? telaDe(selecionado) : null;
  const pSobre = !ehNarrador ? pinos.find((p) => p.id === sobre) ?? null : null;
  const posSobre = pSobre ? telaDe(pSobre) : null;

  return (
    <>
      {pinos.map((p) => {
        const t = telaDe(p);
        if (!t) return null;
        return (
          <button key={p.id} type="button" className={`hm u pino${sel === p.id ? " sel" : ""}${arrasto?.id === p.id && !arrasto.solto ? " arrastando" : ""}`} data-pino-handout={p.id}
            data-testid="handout-pino" data-visivel={p.visivel ? "sim" : "nao"}
            aria-label={ehNarrador ? `${p.titulo}, ${p.visivel ? "visível" : "escondido dos jogadores"}` : `${p.titulo}. Abrir`}
            title={ehNarrador ? p.titulo : undefined}
            style={{ left: t.x, top: t.y }}
            onPointerDown={(e) => { e.stopPropagation(); comecarArrasto(e, p); }}
            // Botão direito: o narrador abre o menu do pino; ninguém vê o menu do mapa por cima.
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); if (ehNarrador) setSel(p.id); }}
            onMouseEnter={() => setSobre(p.id)} onMouseLeave={() => setSobre((s) => (s === p.id ? null : s))}
            onClick={() => (engolirClique.current ? undefined : ehNarrador ? setSel((s) => (s === p.id ? null : p.id)) : void abrir(p))}>
            <span className={`k${p.visivel ? "" : " esc"}`}>{p.visivel ? <i /> : null}</span>
          </button>
        );
      })}

      {pSobre && posSobre ? (
        <div className="hm pino-dica" role="tooltip" style={{ left: posSobre.x, top: posSobre.y - 16 }}>
          <div style={{ font: "700 12px var(--font-oxanium), sans-serif", letterSpacing: ".08em", textTransform: "uppercase", color: "#eaf6ff" }}>{pSobre.titulo}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3, fontSize: 12, color: "#7f95b3" }}>
            <MousePointerClick size={13} strokeWidth={2} aria-hidden="true" />{pSobre.euTenho ? "Clique para ler" : "Clique para abrir"}
          </div>
        </div>
      ) : null}

      {ehNarrador && selecionado && posSel ? (
        <div ref={caixa} className="hm ovl" role="dialog" aria-label={selecionado.titulo} data-testid="handout-pino-menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{ position: "fixed", zIndex: 20, left: Math.min(posSel.x + 20, window.innerWidth - 310), top: Math.max(8, posSel.y - 18), width: 290, padding: 12 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <MiniPele pele={selecionado.pele} />
            <div style={{ minWidth: 0 }}>
              <div style={{ font: "700 13px var(--font-oxanium), sans-serif", letterSpacing: ".06em", textTransform: "uppercase" }}>{selecionado.titulo}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 12.5, color: selecionado.visivel ? "#22d3aa" : "#ff8a1f" }}>
                {selecionado.visivel ? <Eye size={14} strokeWidth={2} aria-hidden="true" /> : <EyeOff size={14} strokeWidth={2} aria-hidden="true" />}
                {selecionado.visivel ? "Visível aos jogadores" : "Escondido dos jogadores"}
              </div>
            </div>
          </div>
          <div style={{ margin: "10px 2px 8px", fontSize: 12.5, lineHeight: 1.45, color: "#7f95b3" }}>
            {!selecionado.visivel
              ? "Só você vê. Ao mostrar, quem clicar abre e o personagem guarda."
              : selecionado.abriram.length
                ? `${lista(selecionado.abriram)} ${selecionado.abriram.length > 1 ? "abriram e guardam" : "abriu e guarda"} o handout.`
                : "Quem clicar abre e o personagem guarda."}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <button type="button" className="u mi" data-testid="handout-pino-alternar" onClick={() => void mudar(selecionado, !selecionado.visivel)}>
              {selecionado.visivel ? <EyeOff size={15} strokeWidth={2} aria-hidden="true" /> : <Eye size={15} strokeWidth={2} aria-hidden="true" />}
              {selecionado.visivel ? "Esconder dos jogadores" : "Mostrar aos jogadores"}
            </button>
            <button type="button" className="u mi" onClick={() => { setSel(null); pedirOrganizador({ menu: "handout", id: selecionado.entryId }); }}>
              <BookOpenText size={15} strokeWidth={2} aria-hidden="true" />Abrir no Organizador
            </button>
            <button type="button" className="u mi perigo" data-testid="handout-pino-tirar" onClick={() => void mudar(selecionado, null)}>
              <MapPinXInside size={15} strokeWidth={2} aria-hidden="true" />Tirar do mapa
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
