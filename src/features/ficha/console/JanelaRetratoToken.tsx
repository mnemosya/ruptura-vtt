"use client";

/**
 * "Retrato e token" — a janela do avatar da ficha, portada da prancheta
 * "Retrato · A6" (canvas Aba Personagem).
 *
 * Enquadra a imagem dentro da moldura do token, escolhe moldura, cor e
 * brilho, e mostra como o token fica no mapa nos zooms do VTT. O
 * retrato que sobe continua sendo o quadrado recortado de sempre (é o
 * mesmo da ficha); moldura, cor, brilho e a posição dos olhos vão para o payload do
 * personagem e os tokens dele herdam.
 */

import { ScannerImagem } from "./EnvioImagem";
import "./envioImagem.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImageUp, Minus, Plus, X } from "lucide-react";
import { useCamada } from "@/hooks/camadas";
import { TokenMoldurado, molduraPorId } from "@/components/ui/MolduraToken";
import { MOLDURAS_TOKEN, CORES_MOLDURA } from "@/lib/vtt/moldurasToken";
import { ESTILO_TOKEN_PADRAO, OLHOS_PADRAO, corDoEstilo, limitarOlhos, type EstiloToken } from "@/lib/vtt/estiloToken";
import "./retratoToken.css";
import { SeletorCor } from "@/components/ui/SeletorCor";

/** Os limites do zoom do mapa (`ZOOM_MIN`/`ZOOM_MAX` do VttClient). */
const MAPA_ZOOM_MIN = 0.5;
const MAPA_ZOOM_MAX = 2.4;
/** Caixa do token no editor (px). */
const EDITOR = 224;
const TIPOS = "image/png,image/jpeg,image/webp";

export interface RecorteRetrato { x: number; y: number; tamanho: number }

/** Grade de hexágonos do "No mapa": hex de raio 42, token de 88 px. */
const GRADE_MAPA = (() => {
  const R = 42, W = Math.sqrt(3) * R, out: { pts: string; centro: boolean }[] = [];
  for (let row = -6; row <= 6; row++) for (let col = -13; col <= 13; col++) {
    const cx = col * W + (row % 2 ? W / 2 : 0), cy = row * 1.5 * R;
    const pts = Array.from({ length: 6 }, (_, k) => {
      const a = (Math.PI / 180) * 60 * k;
      return `${(cx + R * Math.sin(a)).toFixed(1)},${(cy - R * Math.cos(a)).toFixed(1)}`;
    }).join(" ");
    out.push({ pts, centro: row === 0 && col === 0 });
  }
  return out;
})();

export function JanelaRetratoToken({
  nome, atual, arquivoInicial, estiloInicial, erro, aviso, enviando = false, semEstilo = false, onUsar, fechar,
}: {
  /** Só a imagem: esconde moldura, cor e brilho (o token do mapa, cujo estilo mora na ficha). */
  semEstilo?: boolean;
  nome?: string;
  /** URL do avatar já gravado. */
  atual?: string | null;
  arquivoInicial?: File | null;
  estiloInicial?: EstiloToken | null;
  erro?: string | null;
  /** Recado neutro, sem cor de erro. */
  aviso?: string | null;
  enviando?: boolean;
  /** `arquivo`/`recorte` nulos quando só o estilo mudou. Devolve se deu certo. */
  onUsar: (p: { arquivo: File | null; recorte: RecorteRetrato | null; estilo: EstiloToken }) => Promise<boolean> | boolean;
  fechar: () => void;
}) {
  const [montado, setMontado] = useState(false);
  const [sobre, setSobre] = useState(false);
  useEffect(() => { setMontado(true); }, []);
  const raizRef = useRef<HTMLDivElement>(null);
  useCamada({ aberta: montado, fechar: enviando ? null : fechar, raiz: raizRef, modal: true });

  const inicial = estiloInicial ?? ESTILO_TOKEN_PADRAO;
  const [mold, setMold] = useState(inicial.moldura);
  const corEhHex = inicial.cor.startsWith("#");
  const [corId, setCorId] = useState(corEhHex ? "pers" : inicial.cor);
  const [pers, setPers] = useState(corEhHex ? inicial.cor : "#c8a2ff");
  const [halo, setHalo] = useState(inicial.brilho);
  const [olhos, setOlhos] = useState<[number, number] | null>(inicial.olhos ?? null);
  const editorRef = useRef<HTMLDivElement>(null);
  const pegouOlhos = useRef<{ x: number; y: number; de: [number, number] } | null>(null);
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [amostraPers, setAmostraPers] = useState<HTMLButtonElement | null>(null);
  const fecharSeletor = useCallback(() => setSeletorAberto(false), []);
  const [mz, setMz] = useState(1);

  // A imagem: arquivo novo ou o avatar atual.
  const [arquivo, setArquivo] = useState<File | null>(arquivoInicial ?? null);
  const [url, setUrl] = useState<string | null>(atual ?? null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [z, setZ] = useState(1);
  const [fx, setFx] = useState(0.5);
  const [fy, setFy] = useState(0.5);
  const [arr, setArr] = useState(false);
  const iniRef = useRef<{ x: number; y: number; fx: number; fy: number; w: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!arquivo) return;
    const u = URL.createObjectURL(arquivo);
    setUrl(u); setZ(1); setFx(0.5); setFy(0.5);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);
  useEffect(() => {
    if (!url) { setNatural(null); return; }
    const img = new Image();
    img.onload = () => setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
  }, [url]);

  const etapa = url ? "enquadrar" : "vazio";
  const m = molduraPorId(mold);
  const pc = corId === "pers";
  const v = CORES_MOLDURA.find((c) => c.id === corId);
  const cor = pc ? pers : (v?.cor ?? corDoEstilo(ESTILO_TOKEN_PADRAO.cor));
  const corNome = pc ? "Personalizada" : (v?.nome ?? "");
  const pos = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`;
  const imgStyle: React.CSSProperties = { objectPosition: pos, transform: `scale(${z})`, transformOrigin: pos };
  const arte = url ? <img src={url} alt="" draggable={false} style={imgStyle} /> : null;
  const lim = (n: number) => Math.max(0, Math.min(1, n));
  const zs = (n: number) => setZ(Math.max(1, Math.min(3, Math.round(n * 100) / 100)));
  const mzs = (n: number) => setMz(Math.min(MAPA_ZOOM_MAX, Math.max(MAPA_ZOOM_MIN, Math.round(n * 10) / 10)));

  function escolher(f: File | undefined) { if (f) setArquivo(f); }

  /** Converte enquadramento (object-position + escala) em quadrado na imagem original. */
  function recorte(): RecorteRetrato | null {
    if (!natural) return null;
    const S = EDITOR, menor = Math.min(natural.w, natural.h), b = S / menor;
    const left = (S - natural.w * b) * fx, top = (S - natural.h * b) * fy;
    const ox = fx * S, oy = fy * S;
    const tamanho = menor / z;
    const x = (ox - ox / z - left) / b, y = (oy - oy / z - top) / b;
    return {
      x: Math.round(Math.max(0, Math.min(natural.w - tamanho, x))),
      y: Math.round(Math.max(0, Math.min(natural.h - tamanho, y))),
      tamanho: Math.round(tamanho),
    };
  }

  async function usar() {
    if (enviando || !url) return;
    const estilo: EstiloToken = { moldura: mold, cor: pc ? pers : corId, brilho: halo, ...(olhos ? { olhos } : {}) };
    // Avatar atual sem arquivo novo e sem mexer no enquadramento: só o estilo.
    const semMudarImagem = !arquivo && z === 1 && fx === 0.5 && fy === 0.5;
    if (semMudarImagem) { if (await onUsar({ arquivo: null, recorte: null, estilo })) fechar(); return; }
    let f = arquivo;
    if (!f && url) {
      try { const r = await fetch(url); const blob = await r.blob(); f = new File([blob], "avatar", { type: blob.type || "image/webp" }); }
      catch { f = null; }
    }
    if (!f) { if (await onUsar({ arquivo: null, recorte: null, estilo })) fechar(); return; }
    if (await onUsar({ arquivo: f, recorte: recorte(), estilo })) fechar();
  }

  if (!montado) return null;
  return createPortal(
    <div ref={raizRef} className="rt-janela rc-cursor-scope">
      <div className="rt-fundo" onClick={enviando ? undefined : fechar} />
      <div className="rt-dialogo" role="dialog" aria-modal="true" aria-label="Retrato do personagem">
        <div className="rtm-edge rtm-ch"><div className="rtm-casco rtm-ch">
          <button type="button" className="rtm-fechar rtm-hex" aria-label="Fechar" onClick={fechar} disabled={enviando}><X size={14} strokeWidth={2} /></button>
          <div className="rtm-titulo" style={{ background: "linear-gradient(180deg, #00d4ff0f, transparent), #081925" }}>
            <span style={{ position: "absolute", left: 0, right: 0, top: 0, height: 2, background: "linear-gradient(90deg, #00d4ff, transparent 70%)" }} />
            <h2>Retrato e token</h2>
            <div className="rtm-sub rt-sub">{nome && <><span className="rtm-tag" style={{ color: "#00d4ff" }}>{nome}</span><i /></>}<span className="rtm-tag rtm-dim">Ficha e token</span></div>
          </div>
          <div className="rtm-corpo">
            <input ref={inputRef} type="file" accept={TIPOS} hidden onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = ""; }} />
            {etapa === "vazio" ? (
              <div className="ev-escopo"><ScannerImagem altura={520} sobre={sobre} setSobre={setSobre} onEscolherClique={() => inputRef.current?.click()} onSoltar={escolher} /></div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "260px minmax(0, 1fr)", gap: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div
                    ref={editorRef} className="rt-editor" data-arrasta={arr}
                    onPointerDown={(e) => { iniRef.current = { x: e.clientX, y: e.clientY, fx, fy, w: EDITOR }; e.currentTarget.setPointerCapture(e.pointerId); setArr(true); }}
                    onPointerMove={(e) => { const a = iniRef.current; if (!a) return; setFx(lim(a.fx - (e.clientX - a.x) / (a.w * z))); setFy(lim(a.fy - (e.clientY - a.y) / (a.w * z))); }}
                    onPointerUp={() => { iniRef.current = null; setArr(false); }}
                    onPointerCancel={() => { iniRef.current = null; setArr(false); }}
                    onWheel={(e) => zs(z - Math.sign(e.deltaY) * 0.05)}
                  >
                    <TokenMoldurado moldura={mold} cor={cor} brilho={halo} arte={arte} style={{ ["--fundo" as string]: "#05101a" }} />
                    {olhos && !semEstilo && (
                      <button type="button" className="rt-olhos" aria-label="Olhos no retrato" data-testid="retrato-olhos" style={{ left: `calc(50% + ${(olhos[0] * EDITOR) / 2}px)`, top: `calc(50% - ${(olhos[1] * EDITOR) / 2}px)` }}
                        onPointerDown={(e) => { e.stopPropagation(); pegouOlhos.current = { x: e.clientX, y: e.clientY, de: olhos }; e.currentTarget.setPointerCapture(e.pointerId); }}
                        onPointerMove={(e) => { const a = pegouOlhos.current; if (!a) return; e.stopPropagation(); setOlhos(limitarOlhos(a.de[0] + ((e.clientX - a.x) * 2) / EDITOR, a.de[1] - ((e.clientY - a.y) * 2) / EDITOR)); }}
                        onPointerUp={(e) => { e.stopPropagation(); pegouOlhos.current = null; }} onPointerCancel={() => { pegouOlhos.current = null; }}
                        onKeyDown={(e) => { const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]; if (d) { e.preventDefault(); setOlhos(limitarOlhos(olhos[0] + d[0], olhos[1] + d[1])); } }}
                      ><i /><i /></button>
                    )}
                    <span className="rt-leit"><span>Zoom ×{z.toFixed(2)}</span><span>{m.nome}</span></span>
                  </div>
                  <div className="rtm-linhas"><div><span className="rtm-tag rtm-dim">Zoom</span><span className="rtm-passo">
                    <button type="button" aria-label="Afastar" disabled={z <= 1} onClick={() => zs(z - 0.25)}><Minus size={12} strokeWidth={2.5} /></button>
                    <span>×{z.toFixed(2)}</span>
                    <button type="button" aria-label="Aproximar" disabled={z >= 3} onClick={() => zs(z + 0.25)}><Plus size={12} strokeWidth={2.5} /></button>
                  </span></div></div>
                  <div className="rt-rot" style={{ marginTop: 4 }}><span className="rtm-tag rtm-dim">No mapa</span><span className="rtm-passo">
                    <button type="button" aria-label="Afastar" disabled={mz <= MAPA_ZOOM_MIN} onClick={() => mzs(mz - 0.2)}><Minus size={12} strokeWidth={2.5} /></button>
                    <span>{Math.round(mz * 100)}%</span>
                    <button type="button" aria-label="Aproximar" disabled={mz >= MAPA_ZOOM_MAX} onClick={() => mzs(mz + 0.2)}><Plus size={12} strokeWidth={2.5} /></button>
                  </span></div>
                  <div className="rt-mapa" onWheel={(e) => mzs(mz - Math.sign(e.deltaY) * 0.1)} style={{ ["--map" as string]: "88px", flex: "1 1 auto", minHeight: 150, background: "#05101a", overflow: "hidden" }}>
                    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", transform: `scale(${mz})`, transition: "transform .12s ease-out" }}>
                      <svg viewBox="-940 -380 1880 760" width="1880" height="760" style={{ position: "absolute", left: "50%", top: "50%", margin: "-380px 0 0 -940px" }} aria-hidden="true">
                        {GRADE_MAPA.map((h, i) => <polygon key={i} points={h.pts} fill={h.centro ? "rgba(0,212,255,.06)" : "none"} stroke="#00d4ff" strokeOpacity={h.centro ? 0.35 : 0.12} />)}
                      </svg>
                      <span style={{ position: "relative", display: "grid", filter: "drop-shadow(0 4px 6px rgba(0,0,0,.6))" }}>
                        <TokenMoldurado moldura={mold} cor={cor} brilho={halo} arte={arte} style={{ ["--fundo" as string]: "#05101a" }} />
                      </span>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <button type="button" className="botao botao--outline botao--neutro botao--p" onClick={() => inputRef.current?.click()} disabled={enviando}><ImageUp size={14} strokeWidth={2} aria-hidden="true" />Escolher outra</button>
                    <span className="rt-dica">Arraste a imagem dentro da moldura</span>
                  </div>
                  {!semEstilo && <>
                  <div>
                    <div className="rt-rot"><span className="rtm-tag rtm-dim">Moldura</span><b>{m.nome}</b></div>
                    <div className="rt-galeria" role="group" aria-label="Moldura">
                      {MOLDURAS_TOKEN.map((x) => (
                        <button type="button" key={x.id} className="rt-mold" aria-pressed={x.id === mold} aria-label={x.nome} title={x.nome} onClick={() => setMold(x.id)}>
                          <TokenMoldurado moldura={x.id} cor={cor} brilho={false} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="rt-rot"><span className="rtm-tag rtm-dim">Cor da moldura</span><b style={{ color: cor }}>{corNome}</b></div>
                    <div className="rt-sw" role="radiogroup" aria-label="Cor da moldura">
                      {CORES_MOLDURA.map((c) => (
                        <button type="button" key={c.id} className="rt-cor2" role="radio" aria-checked={c.id === corId} aria-label={c.nome} title={c.nome} style={{ ["--c" as string]: c.cor }} onClick={() => setCorId(c.id)} />
                      ))}
                      {/* Personalizada: abre o seletor do VTT preso à amostra; um segundo clique fecha. */}
                      <button type="button" ref={setAmostraPers} className="rt-cor2" data-pers="" role="radio" aria-checked={pc} aria-expanded={seletorAberto} aria-label="Personalizada" title="Personalizada" style={{ ["--pc" as string]: pers }}
                        onClick={() => { if (!pc) { setCorId("pers"); setSeletorAberto(true); } else setSeletorAberto((x) => !x); }} />
                      {seletorAberto && pc && (
                        <SeletorCor valor={pers} onMudar={setPers} ancora={amostraPers} raiz={raizRef.current} fechar={fecharSeletor} />
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="rt-rot"><span className="rtm-tag rtm-dim">Brilho</span></div>
                    <div className="rt-chips"><button type="button" className="rt-chip" aria-pressed={halo} onClick={() => setHalo(!halo)}>{halo ? "Ligado" : "Desligado"}</button></div>
                  </div>
                  <div>
                    <div className="rt-rot"><span className="rtm-tag rtm-dim">Olhos</span></div>
                    <div className="rt-chips" role="group" aria-label="Olhos">
                      <button type="button" className="rt-chip" aria-pressed={!olhos} onClick={() => setOlhos(null)}>Padrão</button>
                      <button type="button" className="rt-chip" aria-pressed={!!olhos} onClick={() => { setOlhos((o) => o ?? [...OLHOS_PADRAO]); /* Numa janela baixa, o retrato já rolou para fora. */ editorRef.current?.scrollIntoView({ block: "nearest" }); }}>Marcar no retrato</button>
                    </div>
                  </div>
                  </>}
                </div>
              </div>
            )}
            {erro ? <p className="rt-erro" role="alert">{erro}</p> : aviso ? <p className="rt-erro rt-aviso">{aviso}</p> : null}
          </div>
          <div className="rtm-rodape"><button type="button" className="botao botao--neutro botao--largo" disabled={!url || enviando} onClick={() => void usar()}>{enviando ? "Enviando…" : "Usar retrato"}</button></div>
        </div></div>
      </div>
    </div>,
    document.body,
  );
}
