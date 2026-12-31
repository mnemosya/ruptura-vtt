"use client";

/**
 * ENVIO DE IMAGEM — o modal único dos envios de dentro da mesa (avatar da
 * ficha, retrato e token, companheiro, chat, mapa, capa da campanha).
 *
 * Um fluxo só: o scanner (soltar ou escolher o arquivo), o enquadramento
 * (ou a prévia, quando a imagem vai inteira) e o "usar". Quem abre diz a
 * forma do destino — quadrado, círculo, hexágono ou livre — e faz o
 * envio em `onUsar`; o modal só cuida do arquivo e do recorte.
 *
 * A forma "capa" é o retângulo 16:9 da capa de campanha: a janela fica
 * larga (e o painel lateral desce para baixo dela), e o recorte devolve
 * também a `altura`.
 *
 * Portal para o `body` pelo mesmo motivo da janela de recorte antiga: no
 * VTT ele nasce dentro do HUD, e um ancestral com `filter`/`transform`
 * prenderia o `position: fixed` dentro dele.
 */

import { useEffect, useRef, useState } from "react";
import { useCamada } from "@/hooks/camadas";
import { createPortal } from "react-dom";
import { CircleAlert, Info, Upload, X } from "lucide-react";
import { BYTES_ORIGINAL_MAXIMO } from "@/lib/vtt/imagePreparation";
import { useCentroDoConsole } from "./useCentroDoConsole";
/* Moldura das janelas do VTT (`.pn-jan`): tokens do chassi e a casca/topbar/rodapé. */
import "@/styles/vtt-chassi.css";
import "@/features/vtt/painel/painel.css";
import "./envioImagem.css";


export type FormaEnvio = "quadrado" | "circulo" | "hexagono" | "capa" | "livre";
/** `tamanho` é a largura do recorte (o lado, nas formas quadradas); `altura` só vem na capa. */
export type RecorteEnvio = { x: number; y: number; tamanho: number; altura?: number };

/** Hexágono de ponta para cima, ocupando a caixa de ponta a ponta. */
export const HEXAGONO = "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)";
const LARGURA_HEX = Math.sqrt(3) / 2;
const JANELA = 248;
const PREVIA = 92;
const ZOOM_MAX = 4;
/** Janela da capa: 16:9, ocupando a largura útil da caixa (552) menos o respiro da moldura (8 de cada lado). */
const CAPA_L = 536, CAPA_A = Math.round(536 * 9 / 16);
const MASCARA: Record<Exclude<FormaEnvio, "livre">, string> = {
  quadrado: "M0 0h200v200H0Z",
  capa: "M0 0h200v200H0Z",
  circulo: "M100 0a100 100 0 1 1 0 200a100 100 0 1 1 0-200Z",
  hexagono: "M100 0 186.6 50v100L100 200 13.4 150V50Z",
};

/**
 * "Como vai ficar" no mapa: o token como `MapaHex` desenha — célula
 * hexagonal de ponta para cima, disco escuro com o anel na cor do lado,
 * sombra de contato e a imagem recortada no círculo.
 */
const GRADE = 42, RAIO_TOKEN = GRADE * 0.82, CENTRO = { x: 116, y: 76 };
const VIZINHOS: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [-1, 1], [2, -1], [-2, 1], [1, 1], [-1, -1]];
const celula = (q: number, r: number) => {
  const cx = CENTRO.x + GRADE * Math.sqrt(3) * (q + r / 2), cy = CENTRO.y + GRADE * 1.5 * r;
  return Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(cx + GRADE * Math.cos(a)).toFixed(1)},${(cy + GRADE * Math.sin(a)).toFixed(1)}`; }).join(" ");
};
function TokenNaGrade({ fonte, largura, altura, pos, cor }: { fonte: string; largura: number; altura: number; pos: { x: number; y: number }; cor: string }) {
  const k = (RAIO_TOKEN * 2) / JANELA;
  return <svg className="ev-grade" viewBox="0 0 232 152" width="232" height="152" aria-hidden="true">
    <defs><clipPath id="ev-token-recorte"><circle cx={CENTRO.x} cy={CENTRO.y} r={RAIO_TOKEN - 1} /></clipPath></defs>
    {VIZINHOS.map(([q, r]) => <polygon key={`${q},${r}`} points={celula(q, r)} className="ev-grade-celula" />)}
    <ellipse cx={CENTRO.x} cy={CENTRO.y + RAIO_TOKEN * 0.72} rx={RAIO_TOKEN * 0.78} ry={RAIO_TOKEN * 0.26} fill="#04070b" opacity="0.6" />
    <circle cx={CENTRO.x} cy={CENTRO.y} r={RAIO_TOKEN} fill="#0d141b" stroke={cor} strokeWidth="2" />
    <g clipPath="url(#ev-token-recorte)">
      <image href={fonte} x={CENTRO.x - RAIO_TOKEN + pos.x * k} y={CENTRO.y - RAIO_TOKEN + pos.y * k} width={largura * k} height={altura * k} preserveAspectRatio="none" />
    </g>
  </svg>;
}

function peso(bytes: number) {
  const kb = bytes / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
}

export function EnvioImagem({
  titulo, contexto, forma, atual, arquivoInicial, rotuloUsar = "USAR IMAGEM",
  aviso, erro, enviando = false, cor, centralizarNoConsole = false, semPack = false, previaToken, onUsar, onRemover, fechar,
}: {
  /** "IMAGEM DO COMPANHEIRO", "AVATAR DA FICHA"… */
  titulo: string;
  /** Linha pequena acima do título: de quem é a imagem. */
  contexto?: string;
  /** Código de canal da moldura antiga; a janela do VTT não o exibe. */
  canal?: string;
  forma: FormaEnvio;
  /** Imagem que já está lá: aparece no scanner e libera o "remover". */
  atual?: string | null;
  /** Arquivo que a pessoa já soltou em outro lugar: abre direto no enquadramento. */
  arquivoInicial?: File | null;
  rotuloUsar?: string;
  /** Recado neutro (ex.: "fora de uma mesa a imagem vale só nesta sessão"). */
  aviso?: string | null;
  erro?: string | null;
  enviando?: boolean;
  /** Cor de destaque; o padrão é o ciano do VTT. */
  cor?: string;
  centralizarNoConsole?: boolean;
  /** Mesas e Conta ainda usam os botões antigos. */
  semPack?: boolean;
  /** A imagem vira token no mapa: a prévia mostra o token na grade, com o anel nesta cor. */
  previaToken?: string;
  /** Faz o envio. `recorte` é o quadrado escolhido (null na forma livre). Devolve se deu certo. */
  onUsar: (arquivo: File, recorte: RecorteEnvio | null) => Promise<boolean> | boolean;
  onRemover?: () => Promise<boolean> | boolean;
  fechar: () => void;
}) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fonte, setFonte] = useState<{ url: string; w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [desloc, setDesloc] = useState({ x: 0, y: 0 });
  const [arrastando, setArrastando] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [recado, setRecado] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const [montado, setMontado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const arrasto = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const fecharBotao = useRef<HTMLButtonElement>(null);
  const centro = useCentroDoConsole();
  const sair = () => setSaindo(true);
  const raizRef = useRef<HTMLDivElement>(null);
  // Esc pela pilha de camadas, com o foco onde estiver: o envio é a
  // camada de cima, então fecha antes do modal que o abriu.
  useCamada({ aberta: montado && !saindo, fechar: sair, raiz: raizRef, modal: true });
  const livre = forma === "livre";

  useEffect(() => { setMontado(true); }, []);
  useEffect(() => { if (montado) fecharBotao.current?.focus({ preventScroll: true }); }, [montado]);
  useEffect(() => () => { if (fonte) URL.revokeObjectURL(fonte.url); }, [fonte]);

  const escolher = (f: File | null | undefined) => {
    setRecado(null);
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { setRecado("Formato inválido. Use PNG, JPEG ou WebP."); return; }
    if (f.size > BYTES_ORIGINAL_MAXIMO) { setRecado("Imagem grande demais. O limite é 30 MB."); return; }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { setArquivo(f); setFonte({ url, w: img.naturalWidth, h: img.naturalHeight }); setZoom(1); setDesloc({ x: 0, y: 0 }); };
    img.onerror = () => { URL.revokeObjectURL(url); setRecado("Não foi possível abrir esta imagem."); };
    img.src = url;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (arquivoInicial) escolher(arquivoInicial); }, [arquivoInicial]);

  // Enquadramento: a imagem sempre cobre a janela; o deslocamento é preso às bordas.
  const capa = forma === "capa";
  const janelaL = capa ? CAPA_L : JANELA, janelaA = capa ? CAPA_A : JANELA;
  const escala = fonte ? Math.max(janelaL / fonte.w, janelaA / fonte.h) * zoom : 1;
  const largura = fonte ? fonte.w * escala : 0, altura = fonte ? fonte.h * escala : 0;
  const prender = (x: number, y: number) => ({ x: Math.max(janelaL - largura, Math.min(0, x)), y: Math.max(janelaA - altura, Math.min(0, y)) });
  const pos = prender((janelaL - largura) / 2 + desloc.x, (janelaA - altura) / 2 + desloc.y);
  const mover = (x: number, y: number) => { const p = prender(x, y); setDesloc({ x: p.x - (janelaL - largura) / 2, y: p.y - (janelaA - altura) / 2 }); };
  const passo = (delta: number) => setZoom(z => Math.max(1, Math.min(ZOOM_MAX, Math.round((z + delta) * 100) / 100)));
  const k = PREVIA / janelaA;
  const larguraPrevia = forma === "hexagono" ? PREVIA * LARGURA_HEX : capa ? Math.round(PREVIA * 16 / 9) : PREVIA;
  const recuo = forma === "hexagono" ? (JANELA * (1 - LARGURA_HEX)) / 2 : 0;
  const recortePrevia = forma === "hexagono" ? HEXAGONO : forma === "circulo" ? "circle(50%)" : undefined;

  const usar = async () => {
    if (!arquivo) return;
    const ok = await onUsar(arquivo, livre ? null : { x: -pos.x / escala, y: -pos.y / escala, tamanho: janelaL / escala, ...(capa ? { altura: janelaA / escala } : {}) });
    if (ok) sair();
  };
  const remover = async () => { if (onRemover && await onRemover()) sair(); };
  const canto = <><i className="ev-canto" data-c="1" /><i className="ev-canto" data-c="2" /><i className="ev-canto" data-c="3" /><i className="ev-canto" data-c="4" /></>;

  if (!montado) return null;
  const estilo = { ...(cor ? { "--ev": cor, "--rv-cy": cor, "--botao-cor": cor } : {}), ...(centralizarNoConsole && centro ? { "--ev-x": `${centro.x}px`, "--ev-y": `${centro.y}px` } : {}) } as React.CSSProperties;

  return createPortal(<div className="rc-cursor-scope ev-modal" data-saindo={saindo} onAnimationEnd={e => { if (saindo && e.target === e.currentTarget) fechar(); }}>
    <div className="pn-jan-fundo" aria-hidden="true" onClick={sair} />
    <div ref={raizRef} className="pn-jan pn-dialogo ev-jan" data-console={centralizarNoConsole && !!centro} style={estilo} role="dialog" aria-modal="true" aria-label={contexto ? `${titulo} · ${contexto}` : titulo}>
      <div className="pn-jan-top">
        <span className="pn-jan-titulo">{titulo}{contexto && <span style={{ opacity: 0.6 }}> · {contexto}</span>}</span>
        <div className="pn-jan-btns">
          <button ref={fecharBotao} type="button" className="pn-jan-btn pn-jan-btn--fechar" aria-label="Fechar" onClick={sair}><X size={13} aria-hidden="true" /></button>
        </div>
      </div>
      <div className="pn-jan-corpo ev-corpo">
      <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { escolher(e.target.files?.[0]); e.target.value = ""; }} />
      {!fonte ? <ScannerImagem forma={forma} atual={atual} sobre={sobre} setSobre={setSobre} onEscolherClique={() => entrada.current?.click()} onSoltar={escolher} /> : livre ? <div className="ev-livre">
        <div className="ev-livre-quadro">{canto}<img src={fonte.url} alt="" draggable={false} /><span className="ev-varre" aria-hidden="true" /></div>
        <div className="ev-livre-lado">
          <span className="ev-rotulo">PRÉVIA</span>
          <p>A imagem vai inteira, sem recorte.</p>
          <dl className="ev-dados"><div><dt>DIMENSÕES</dt><dd>{fonte.w} × {fonte.h}</dd></div><div><dt>ARQUIVO</dt><dd>{peso(arquivo?.size ?? 0)}</dd></div></dl>
          <button type="button" className={!semPack ? "botao botao--outline botao--neutro botao--m ev-trocar" : "ev-fj ev-fj-fantasma ev-trocar"} onClick={() => entrada.current?.click()}>Escolher outra</button>
        </div>
      </div> : <div className="ev-enquadra" data-forma={forma}>
        <div className="ev-janela-moldura">
          <div className="ev-janela" data-arrastando={arrastando} style={{ width: janelaL, height: janelaA }}
            onPointerDown={e => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); arrasto.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y }; setArrastando(true); }}
            onPointerMove={e => { const a = arrasto.current; if (a) mover(a.ox + e.clientX - a.x, a.oy + e.clientY - a.y); }}
            onPointerUp={() => { arrasto.current = null; setArrastando(false); }}
            onWheel={e => setZoom(z => Math.max(1, Math.min(ZOOM_MAX, z - e.deltaY * 0.002)))}>
            <img src={fonte.url} alt="" draggable={false} style={{ width: largura, height: altura, transform: `translate(${pos.x}px, ${pos.y}px)` }} />
            <svg className="ev-mascara" viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true">
              {forma !== "quadrado" && !capa && <path fillRule="evenodd" d={`M0 0h200v200H0Z ${MASCARA[forma]}`} />}
              <path className="ev-contorno" d={MASCARA[forma]} />
            </svg>
            {forma !== "capa" && <span className="ev-varre" aria-hidden="true" />}
          </div>
          {canto}
          <span className="ev-leitura" aria-hidden="true"><span>ZOOM ×{zoom.toFixed(2)}</span><span>{capa ? "SAÍDA 16:9" : "SAÍDA 512 PX"}</span></span>
        </div>
        <div className="ev-enquadra-lado">
          <span className="ev-rotulo">ENQUADRAR</span>
          <div className="ev-zoom">
            <button type="button" aria-label="Afastar" disabled={zoom <= 1} onClick={() => passo(-0.25)}>−</button>
            <input type="range" min={1} max={ZOOM_MAX} step={0.01} value={zoom} aria-label="Zoom" style={{ "--p": `${((zoom - 1) / (ZOOM_MAX - 1)) * 100}%` } as React.CSSProperties} onChange={e => setZoom(Number(e.target.value))} />
            <button type="button" aria-label="Aproximar" disabled={zoom >= ZOOM_MAX} onClick={() => passo(0.25)}>+</button>
          </div>
          {!capa && <><span className="ev-rotulo">{previaToken ? "COMO VAI FICAR NO MAPA" : "COMO VAI FICAR"}</span>
          {previaToken ? <TokenNaGrade fonte={fonte.url} largura={largura} altura={altura} pos={pos} cor={previaToken} />
            : <div className="ev-previa"><span style={{ width: larguraPrevia, height: PREVIA, clipPath: recortePrevia }}><img src={fonte.url} alt="" style={{ width: largura * k, height: altura * k, transform: `translate(${(pos.x - recuo) * k}px, ${pos.y * k}px)` }} /></span></div>}</>}
          <button type="button" className={!semPack ? "botao botao--outline botao--neutro botao--m ev-trocar" : "ev-fj ev-fj-fantasma ev-trocar"} onClick={() => entrada.current?.click()}>Escolher outra</button>
        </div>
      </div>}

      {(recado || erro || aviso) && <p className="ev-aviso" data-tom={recado || erro ? "erro" : undefined} role={recado || erro ? "alert" : undefined}>{recado || erro ? <CircleAlert size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}<span>{recado ?? erro ?? aviso}</span></p>}
      {enviando && <div className="ev-transmite" role="status"><span>TRANSMITINDO</span><i /></div>}
      </div>
      <div className="pn-dialogo-acoes ev-acoes">
        {atual && onRemover && !fonte && <button type="button" className={!semPack ? "botao botao--ghost botao--vermelho ev-remover" : "ev-fj ev-fj-fantasma ev-remover"} disabled={enviando} onClick={() => void remover()}>Remover imagem</button>}
        <button type="button" className={!semPack ? "botao botao--outline botao--neutro" : "ev-fj ev-fj-fantasma"} onClick={sair}>Cancelar</button>
        <button type="button" className={!semPack ? "botao botao--neutro" : "ev-fj ev-fj-primario"} disabled={!fonte || enviando} aria-busy={enviando || undefined} onClick={() => void usar()}>{enviando ? "Enviando…" : rotuloUsar}</button>
      </div>
    </div>
  </div>, document.body);
}

/**
 * O scanner (área de soltar ou escolher a imagem) — o padrão de todo envio de
 * imagem. Fora do `EnvioImagem`, envolva num `.ev-escopo` para herdar as cores.
 */
export function ScannerImagem({ forma = "quadrado", atual, sobre, setSobre, onEscolherClique, onSoltar, altura }: {
  forma?: FormaEnvio; atual?: string | null; sobre: boolean; setSobre: (v: boolean) => void;
  onEscolherClique: () => void; onSoltar: (f: File | undefined) => void; altura?: number;
}) {
  return <button type="button" className="ev-solta" data-sobre={sobre} style={altura ? { height: altura } : undefined} onClick={onEscolherClique}
    onDragOver={e => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
    onDrop={e => { e.preventDefault(); setSobre(false); onSoltar(e.dataTransfer.files?.[0]); }}>
    <span className="ev-solta-forma" data-forma={forma}>
      {atual ? <span><img src={atual} alt="" /></span>
        : <Upload size={32} strokeWidth={1.6} aria-hidden="true" />}
    </span>
    {/* A capa não tem o scanner (nem a varredura): o texto não fala em escanear. */}
    <strong>{forma === "capa"
      ? (sobre ? "Solte para usar" : atual ? "Trocar a capa" : "Solte a imagem aqui")
      : (sobre ? "Solte para escanear" : atual ? "Trocar a imagem" : "Solte a imagem no scanner")}</strong>
    <span>ou clique para escolher · PNG, JPEG ou WebP · até 30 MB</span>
  </button>;
}
