"use client";

/**
 * A prova da distorção: o mapa de verdade e, por cima, o mesmo pedaço
 * redesenhado numa tela pelo `fotoDoMapa`. As duas imagens têm que ser iguais.
 * `?foto` cobre o mapa com a foto; `?lente` entorta um disco sobre os tokens;
 * `?zoom=1.7` muda a escala.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { criarFotografo } from "@/features/vtt/combate/animacao/fotoDoMapa";
import type { PintorDoCombate } from "@/features/vtt/combate/animacao/pintorDoCombate";
import type { MapaTerreno } from "@/features/vtt/dominio/movimento";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";
import { type CenaMapa, type EstadoVisualToken, MapaHex } from "@/features/vtt/mapa/MapaHex";
import type { EstiloToken } from "@/lib/vtt/estiloToken";
import type { ImagemCena } from "@/lib/vtt/imagemCena";

const nada = () => {};
const token = (id: string, lado: "pj" | "pn", q: number, r: number, mais: object = {}): TokenApresentacao => ({
  id, nome: id, sigla: id.slice(0, 2).toUpperCase(), lado, vertente: "energetica", tamanho: "medio", pos: { q, r }, offset: { q: 0, r: 0 }, orientacao: 0, direcao: 0,
  pegadaPersonalizada: null, retrato: null, retratoImageId: null, origemRetrato: "nenhum", pv: 14, pvMax: 20, pe: null, peMax: null, mana: null, manaMax: null,
  condicoes: [], visivel: true, bloqueado: false, characterId: null, pvPublico: true, pePublico: false, manaPublica: true, podeControlar: true, revision: 1, estilo: null, ...mais,
} as unknown as TokenApresentacao);
const ROSTO = "/forja/subclasses/guardiao.webp";
const CENA = {
  nome: "Prova da foto", largura: 24, altura: 18,
  tokens: [
    token("Kestrel", "pj", 5, 7, { retrato: ROSTO }), token("Vigia", "pn", 8, 6), token("Moldura", "pj", 7, 9, { retrato: ROSTO, estilo: { moldura: "circuito", cor: "ciano", brilho: true } as unknown as EstiloToken }),
    token("Grande", "pn", 11, 6, { tamanho: "grande" }), token("Oculto", "pn", 9, 9, { visivel: false }),
  ],
  objetos: [
    { id: "o1", nome: "Contêiner", preset: "conteiner", tipo: "conteiner", celulas: [{ q: 6, r: 5 }, { q: 7, r: 5 }], grau: "maior", categoria: "resistente", pd: 12, pdMax: 12 },
    { id: "o2", nome: "Barril", preset: "barril", tipo: "barril", celulas: [{ q: 10, r: 8 }], grau: "menor", categoria: "fragil", pd: 4, pdMax: 4 },
  ],
} as unknown as CenaMapa;
const FUNDO: ImagemCena = { id: "f", imageId: "f", papel: "fundo", centroQ: 7, centroR: 8, larguraM: 20, alturaM: null, rotacaoGraus: 4, opacidade: 0.9, camada: "abaixo_grade", z: 0, visivel: true, travado: true, revision: 1, widthPx: 1200, heightPx: 731 };
const TERRENO: MapaTerreno = new Map([["6,8", "dificil"], ["5,8", "dificil"], ["9,7", "bloqueado"]]);
const ESTADO = { selecionado: false, sobCursor: false, turnoAtual: false, podeAgir: false, jaAgiu: false, fragmentado: false, alvo: false } as EstadoVisualToken;

export function ProvaDaFoto({ inicial }: { inicial: Record<string, string | undefined> }) {
  const raiz = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), pintor = useRef<PintorDoCombate | null>(null);
  const zoom = Number(inicial.zoom ?? 1.3), pan = useMemo(() => ({ x: Number(inicial.x ?? 0), y: Number(inicial.y ?? 0) }), [inicial]);
  const estado = useCallback(({ id }: TokenApresentacao) => ({ ...ESTADO, selecionado: id === "Vigia", turnoAtual: id === "Kestrel" }) as EstadoVisualToken, []);
  const foto = inicial.foto !== undefined, lente = inicial.lente !== undefined;

  useEffect(() => {
    if (!foto && !lente) return;
    const svg = raiz.current!.querySelector<SVGSVGElement>("svg.rv-mapa")!, cv = tela.current!, g = cv.getContext("2d")!, limite = svg.querySelector('[data-testid="vtt-ataques"]')!;
    let raf = 0;
    const pedir = () => { if (!raf) raf = requestAnimationFrame(quadro); };
    const f = criarFotografo(svg, pedir);
    const w = window as unknown as { foto: { pronta: boolean; ms: number[] } };
    w.foto = { pronta: false, ms: [] };
    function quadro() {
      raf = 0;
      const dpr = Math.min(2, devicePixelRatio), L = svg.clientWidth, A = svg.clientHeight, m = svg.querySelector<SVGGElement>("#rv-mapa-mundo")!.getScreenCTM()!, r = svg.getBoundingClientRect();
      if (cv.width !== L * dpr) { cv.width = L * dpr; cv.height = A * dpr; }
      const t0 = performance.now(), camera = { x: m.e - r.x, y: m.f - r.y, k: m.a, largura: L, altura: A };
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      const pronta = f.revelar(g, camera, dpr, { x: 0, y: 0, l: L, a: A }, limite);
      w.foto.ms.push(performance.now() - t0);
      if (lente && pronta) {
        const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; c.getContext("2d")!.drawImage(cv, 0, 0);
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        const X = (L / 2) * dpr, Y = (A / 2) * dpr, R = 120 * dpr;
        for (let j = 0; j < 24; j++) { const z = R * (1 - j / 24), a = Math.max(1, z * (1 - 0.5 * (1 - (z / R) ** 2))); g.save(); g.beginPath(); g.arc(X, Y, z, 0, Math.PI * 2); g.clip(); g.drawImage(c, X - a, Y - a, 2 * a, 2 * a, X - z, Y - z, 2 * z, 2 * z); g.restore(); }
      }
      w.foto.pronta = pronta;
      if (!pronta) pedir();
    }
    pedir();
    return () => { cancelAnimationFrame(raf); f.parar(); };
  }, [foto, lente]);

  return (
    <div className="rv-mesa an-raiz" ref={raiz}>
      <div className="rv-palco">
        <MapaHex cena={CENA} zoom={zoom} pan={pan} onPan={nada} selecionadoId="Vigia" hoverId={null} alvoIds={[]} estadoPorToken={estado} celulasRealce={[]} tipoRealce="alcance"
          onSelecionarToken={nada} ferramenta="interagir" onHoverToken={nada} onAtivarCartaoToken={nada} onFecharCartaoToken={nada} terrenoPintado={TERRENO}
          imagensCena={[FUNDO]} urlsImagens={{ f: "/compendio/capas-v15/mercado-noturno.jpg" }} ataques={{ pintor, recorte: null }} />
      </div>
      <canvas ref={tela} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />
    </div>
  );
}
