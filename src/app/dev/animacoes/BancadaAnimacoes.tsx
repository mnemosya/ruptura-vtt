"use client";

/**
 * Os ataques sobre o MapaHex real, com cenas inventadas, na escala das
 * pranchetas: toca ou para em qualquer instante, sem login nem banco.
 * `?cena=tiro-acerta&s=0.3&limpo` abre parada e sem a barra.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EtiquetasDoAtaque } from "@/features/vtt/combate/animacao/AnimacoesDeCombate";
import { type CenaDeAtaque, type Corpo, type Desfecho, type LinhaDeAtaque, ROTULOS, rumo } from "@/features/vtt/combate/animacao/motor";
import type { PintorDoCombate } from "@/features/vtt/combate/animacao/pintorDoCombate";
import { raioDoDesenho } from "@/features/vtt/combate/animacao/roteiro";
import { emMetros, type PM } from "@/features/vtt/combate/area";
import type { ParedeCena } from "@/features/vtt/dominio/paredes";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";
import { caixaDasCelulas, celulasDaCena, paraMundo, segmentosQueTapam } from "@/features/vtt/dominio/visao";
import { type CenaMapa, type EstadoVisualToken, MapaHex } from "@/features/vtt/mapa/MapaHex";
import type { EstiloToken } from "@/lib/vtt/estiloToken";

type Hex = [number, number];
/** Um metro no mapa e quantos pixels ele tem nas pranchetas. */
const M = Math.sqrt(3) * 26, PX = 64, LARGURA = 24, ALTURA = 20, BASE: Hex = [7, 10];
const no = ([q, r]: Hex) => ({ q: q + BASE[0], r: r + BASE[1] });
const nada = () => {};

interface Roteiro { de: Hex; ate: Hex[]; fim: Desfecho; golpe?: boolean; disparos?: number; outro?: Hex; objeto?: Hex; quina?: Hex; ver?: [number, number]; oculto?: boolean }
/** As oito primeiras são as das pranchetas ATD-Juntos e ATE-Defesas, hexágono por hexágono. */
const CENAS: Record<string, Roteiro> = {
  "tiro-acerta": { de: [-3, 1], ate: [[3, 0]], fim: "acerta" },
  "tiro-bloqueia": { de: [-2, -1], ate: [[2, 1]], fim: "bloqueia" },
  "golpe-acerta": { de: [0, 0], ate: [[1, 0]], fim: "acerta", golpe: true, outro: [3, -1] },
  "rajada-acerta": { de: [-4, 0], ate: [[1, 0]], fim: "acerta", disparos: 3 },
  "tiro-erra": { de: [-1, 2], ate: [[1, -2]], fim: "erra", ver: [0, -0.5] },
  "tiro-esquiva": { de: [-4, 0], ate: [[1, 0]], fim: "esquiva" },
  "golpe-apara": { de: [0, 0], ate: [[1, 0]], fim: "apara", golpe: true, outro: [3, -1] },
  "tiro-cobre": { de: [-3, 0], ate: [[1, 0]], fim: "cobre", objeto: [0, 0], ver: [-0.69, 1] },
  "tiro-desvia": { de: [-3, 1], ate: [[3, 0]], fim: "desvia" },
  "rajada-em-dois": { de: [-3, 1], ate: [[2, -1], [2, 1]], fim: "acerta", disparos: 2 },
  "golpe-em-dois": { de: [0, 0], ate: [[1, -1], [1, 0]], fim: "acerta", golpe: true },
  "tiro-ricochete": { de: [-3, 2], ate: [[3, -1]], fim: "acerta", quina: [1, 2] },
  "de-um-oculto": { de: [-3, 1], ate: [[3, 0]], fim: "acerta", oculto: true },
};

function token(id: string, lado: "pj" | "pn", onde: Hex, estilo: EstiloToken | null): TokenApresentacao {
  return {
    id, nome: id, sigla: id.slice(0, 2).toUpperCase(), lado, vertente: "energetica", tamanho: "medio", pos: no(onde), offset: { q: 0, r: 0 }, orientacao: 0, direcao: 0,
    pegadaPersonalizada: null, retrato: null, retratoImageId: null, origemRetrato: "nenhum", pv: 14, pvMax: 20, pe: null, peMax: null, mana: null, manaMax: null,
    condicoes: [], visivel: true, bloqueado: false, characterId: null, pvPublico: true, pePublico: false, manaPublica: true, podeControlar: true, revision: 1, estilo,
  } as TokenApresentacao;
}
function montar(nome: string, estilo: EstiloToken | null): { mapa: CenaMapa; cena: CenaDeAtaque; centro: PM } {
  const b = CENAS[nome], golpe = !!b.golpe, m = (h: Hex) => emMetros(no(h)), raio = raioDoDesenho("medio", !!estilo), tipo = b.objeto ? "conteiner" : null;
  const de: Corpo = { id: "Kestrel", em: m(b.de), raio }, alvos = b.ate.map((h, i): Corpo => ({ id: `Vigia-${i + 1}`, em: m(h), raio }));
  const linhas = alvos.map((alvo): LinhaDeAtaque => {
    const u = rumo(de.em, alvo.em), o = b.objeto && m(b.objeto);
    return {
      alvo, fim: b.fim, disparos: b.disparos ?? 1, lado: 1, rotulo: ROTULOS[b.fim === "desvia" ? "erra" : b.fim], quina: b.quina ? m(b.quina) : null,
      cobertura: o ? { ponto: { x: o.x - u.x * 0.37, y: o.y - u.y * 0.37 }, objeto: "objeto" } : null,
    };
  });
  const a = alvos[0].em, [vx, vy] = b.ver ?? [0, 0];
  return {
    centro: { x: (de.em.x + a.x) / 2 + vx, y: (de.em.y + a.y) / 2 + vy },
    cena: { id: nome, golpe, de: b.oculto ? null : de, linhas },
    mapa: {
      nome: "Bancada dos ataques", largura: LARGURA, altura: ALTURA,
      tokens: [
        ...(b.oculto ? [] : [token("Kestrel", "pj", b.de, estilo)]), ...b.ate.map((h, i) => token(`Vigia-${i + 1}`, "pn", h, estilo)), ...(b.outro ? [token("Batedor", "pn", b.outro, estilo)] : []),
      ],
      objetos: b.objeto ? [{ id: "objeto", nome: "Contêiner", preset: tipo, tipo, celulas: [no(b.objeto)], grau: "maior", categoria: "resistente", pd: 12, pdMax: 12 }] : [],
    } as unknown as CenaMapa,
  };
}
const CELULAS = celulasDaCena(LARGURA, ALTURA), EXPLORADO = new Set(CELULAS.map((c) => `${c.q},${c.r}`)), CAIXA = caixaDasCelulas(CELULAS);
const ESTADO = { selecionado: false, sobCursor: false, turnoAtual: false, podeAgir: false, jaAgiu: false, fragmentado: false, alvo: false } as EstadoVisualToken;

export function BancadaAnimacoes({ inicial }: { inicial: Record<string, string | undefined> }) {
  const [nome, setNome] = useState(() => inicial.cena && CENAS[inicial.cena] ? inicial.cena : "tiro-acerta");
  /** `null` = tocando. */
  const [s, setS] = useState<number | null>(inicial.s === undefined ? null : Number(inicial.s));
  const [vez, setVez] = useState(0);
  const [camera, setCamera] = useState({ zoom: 1, x: 0, y: 0 });
  const raiz = useRef<HTMLDivElement>(null), palco = useRef<HTMLDivElement>(null), pintor = useRef<PintorDoCombate | null>(null);
  const estilo = useMemo(() => inicial.moldura ? ({ moldura: inicial.moldura, cor: "ciano" } as unknown as EstiloToken) : null, [inicial.moldura]);
  const { mapa, cena, centro } = useMemo(() => montar(nome, estilo), [nome, estilo]);
  const cenas = useMemo(() => [cena], [cena]);

  // `?parede=0.5`: uma parede a esses metros à direita do centro, vista pelos olhos do Kestrel.
  const paredes = useMemo((): ParedeCena[] => inicial.parede === undefined ? [] : [{
    id: "p", sceneId: "bancada", tipo: "parede", bloqueiaMovimento: true, revision: 1,
    pontos: [-3, 3].map((dy) => { const x = centro.x + Number(inicial.parede), y = centro.y + dy, r = y / (Math.sqrt(3) / 2); return { q: x - r / 2, r }; }),
  }], [centro, inicial.parede]);
  const segmentos = useMemo(() => segmentosQueTapam(paredes, []), [paredes]);
  const eu = inicial.parede === undefined ? null : mapa.tokens[0], acima = useMemo(() => eu ? new Set([eu.id]) : undefined, [eu]);

  // 64 px por metro, com o meio do caminho no centro da janela, como nas pranchetas.
  useLayoutEffect(() => {
    const svg = raiz.current?.querySelector<SVGSVGElement>("svg.rv-mapa");
    if (!svg) return;
    const enquadrar = () => {
      const { x, y, width, height } = svg.viewBox.baseVal, L = svg.clientWidth, A = svg.clientHeight, k = Math.min(L / width, A / height);
      if (!k) return;
      setCamera({ zoom: PX / M / k, x: x + width / 2 - (centro.x * PX) / k, y: y + height / 2 - (centro.y * PX) / k });
    };
    enquadrar();
    const medida = new ResizeObserver(enquadrar);
    medida.observe(svg);
    return () => medida.disconnect();
  }, [centro]);

  const noPalco = useCallback(() => ({ el: palco.current, paredes: segmentos }), [segmentos]);
  useEffect(() => {
    const p = pintor.current;
    if (!p) return;
    if (s === null) p.tocar(cena, noPalco()); else p.mostrar(cena, s, noPalco());
  }, [cena, s, vez, noPalco, camera]);
  useEffect(() => { (window as unknown as { bancada: unknown }).bancada = { setNome, setS, tocar: () => { setS(null); setVez((v) => v + 1); }, cena }; }, [cena]);

  const pan = useMemo(() => ({ x: camera.x, y: camera.y }), [camera]), estado = useCallback(() => ESTADO, []);
  const alvos = cena.linhas.map((l) => {
    const r = PX / 2;
    return { id: l.alvo.id, r, x: (l.alvo.em.x - centro.x) * PX, y: (l.alvo.em.y - centro.y) * PX };
  });
  return (
    <div className="rv-mesa an-raiz" ref={raiz}>
      <div className="rv-palco">
        <MapaHex key={nome} cena={mapa} zoom={camera.zoom} pan={pan} onPan={nada} selecionadoId={null} hoverId={null} alvoIds={[]} estadoPorToken={estado} celulasRealce={[]} tipoRealce="alcance"
          onSelecionarToken={nada} ferramenta="interagir" onHoverToken={nada} onAtivarCartaoToken={nada} onFecharCartaoToken={nada}
          paredesJogo={{ paredes, aberturas: [] }} tokensAcimaDoEscuro={acima} ataques={{ pintor, recorte: null }}
          visao={eu ? { cenaId: "bancada", fontes: [{ id: eu.id, viagem: null, ...eu.pos }], segmentos, opaco: true, explorado: EXPLORADO } : null} />
      </div>
      <div className="cbt cbt-frente" ref={palco}>
        {alvos.map((a) => <span key={a.id} data-corpo-de={a.id} className="cbt-alvo al" style={{ left: `calc(50% + ${a.x - a.r}px)`, top: `calc(50% + ${a.y - a.r}px)`, width: a.r * 2, height: a.r * 2 }} />)}
        <EtiquetasDoAtaque cenas={cenas} />
      </div>
      {inicial.limpo === undefined && (
        <div className="an-barra">
          <select aria-label="Cena" value={nome} onChange={(e) => { setNome(e.target.value); setS(null); }}>{Object.keys(CENAS).map((n) => <option key={n}>{n}</option>)}</select>
          <button type="button" onClick={() => { setS(null); setVez((v) => v + 1); }}>Tocar</button>
          <input type="range" aria-label="Instante" min={0} max={2} step={0.005} value={s ?? 0} onChange={(e) => setS(Number(e.target.value))} />
          <output>{s === null ? "tocando" : `${s.toFixed(3)} s`}</output>
        </div>
      )}
    </div>
  );
}
