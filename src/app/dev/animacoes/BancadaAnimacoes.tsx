"use client";

/**
 * Os ataques sobre o MapaHex real, com cenas inventadas, na escala das
 * pranchetas: toca ou para em qualquer instante, sem login nem banco.
 * `?cena=tiro-acerta&s=0.3&limpo` abre parada e sem a barra. `fim`, `apara` e
 * `disparos` trocam o desfecho, a arma de quem apara e o tamanho da Rajada.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EtiquetasDoAtaque } from "@/features/vtt/combate/animacao/AnimacoesDeCombate";
import { type CenaDeArma, FOGO, naMaoDe, NA_MAO, NO_CAMINHO, type PecaNaMao } from "@/features/vtt/combate/animacao/cenas";
import type { Familia } from "@/features/vtt/combate/animacao/familias/base";
import { PECAS } from "@/features/vtt/combate/animacao/figuras";
import { type CenaDeAtaque, type Corpo, type Desfecho, entre, type LinhaDeAtaque, mais, montarCena, ROTULOS, RT, rumo } from "@/features/vtt/combate/animacao/motor";
import type { PintorDoCombate } from "@/features/vtt/combate/animacao/pintorDoCombate";
import { raioDoDesenho } from "@/features/vtt/combate/animacao/roteiro";
import { emMetros, type PM } from "@/features/vtt/combate/area";
import { METROS_DO_EMPURRAO, ondeCai, type PropriedadeDeCritico } from "@/features/vtt/combate/criticos";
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

interface Roteiro { de: Hex; ate: Hex[]; fim: Desfecho; golpe?: boolean; /** Em cada alvo. */ disparos?: number | number[]; outro?: Hex; objeto?: Hex; quina?: Hex; ver?: [number, number]; oculto?: boolean; arma?: CenaDeArma; /** Sucesso crítico com estas propriedades. */ critico?: PropriedadeDeCritico[]; /** A habilidade da arma; `onde`: os pontos dela. */ familia?: Omit<Familia, "pontos" | "parte">; onde?: PM[]; parte?: Hex; /** O último alvo recebe o projétil que passou pelo primeiro. */ segue?: boolean; fica?: { slug: string; texto: string } }
/** A cena de uma arma, hexágono por hexágono como na prancheta dela. */
const daArma = (arma: CenaDeArma, de: Hex, ate: Hex, resto: Partial<Roteiro> = {}): Roteiro => ({ arma, de, ate: [ate], fim: "acerta", golpe: arma === "corte" || !!naMaoDe(arma), ver: [0, 0.2], ...resto });
/** As oito primeiras são as das pranchetas ATD-Juntos e ATE-Defesas, hexágono por hexágono. */
/** Uma habilidade de família: a cena da arma e o que muda nela. */
const daFamilia = (nome: Familia["nome"], arma: CenaDeArma, de: Hex, ate: Hex, resto: Partial<Roteiro> & { mais?: Partial<Familia> } = {}): Roteiro => { const { mais: x, ...r } = resto; return daArma(arma, de, ate, { familia: { nome, ...x }, ...r }); };
const CENAS = {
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
  // ATP-ArmasDeFogo
  bolso: daArma("bolso", [-2, 0], [1, 0]),
  revolver: daArma("revolver", [-2, 0], [2, 0]),
  pesada: daArma("pesada", [-2, 0], [2, 0]),
  submetralhadora: daArma("submetralhadora", [-2, 0], [2, 0], { ate: [[2, 0], [1, 1]], disparos: [2, 1] }),
  carabina: daArma("carabina", [-2, 0], [2, 0]),
  escopeta: daArma("escopeta", [-1, 0], [1, 0]),
  espingarda: daArma("espingarda", [-2, 0], [1, 0]),
  assalto: daArma("assalto", [-2, 0], [2, 0]),
  precisao: daArma("precisao", [-3, 0], [3, 0]),
  metralhadora: daArma("metralhadora", [-2, 0], [2, 0], { ate: [[2, 0], [1, 1]], disparos: [3, 1] }),
  // ATN-CorpoACorpo
  soco: daArma("soco", [-1, 0], [0, 0]),
  estocada: daArma("estocada", [-1, 0], [0, 0]),
  corte: daArma("corte", [-1, 0], [0, 0]),
  haste: daArma("haste", [-1, 0], [1, 0]),
  marreta: daArma("marreta", [-1, 0], [0, 0]),
  nunchaku: daArma("nunchaku", [-1, 0], [0, 0]),
  motosserra: daArma("motosserra", [-1, 0], [0, 0]),
  machadinha: daArma("machadinha", [-2, 0], [2, 0]),
  // ATF-Armas
  feixe: daArma("feixe", [-3, 1], [3, 0], { ver: [0, 0] }),
  descarga: daArma("descarga", [-2, -1], [2, 1], { ver: [0, 0] }),
  faca: daArma("faca", [-4, 0], [1, 0], { ver: [0, 0] }),
  flecha: daArma("flecha", [-1, 0], [3, 0], { ver: [-0.25, 0] }),
  // ATG-Frio, ATJ-Energia e ATK-Flechas; o que fica no chão está em /dev/animacoes/magias
  jato: daArma("jato", [-2, 0], [1, 0], { ver: [0.5, 0.2] }),
  onda: daArma("onda", [-2, 0], [2, 0]),
  plasma: daArma("plasma", [-2, 0], [1, 0], { ver: [0.5, 0.2] }),
  incinerador: daArma("incinerador", [-2, 0], [1, 0], { ver: [0.5, 0.2] }),
  ofuscador: daArma("ofuscador", [-2, 0], [2, 0]),
  arpao: daArma("arpao", [-2, 0], [2, 0]),
  flecha_eletrica: daArma("flecha_eletrica", [-2, 0], [2, 0]),
  flecha_explosiva: daArma("flecha_explosiva", [-2, 0], [1, 0], { outro: [2, -1], ver: [0.5, 0.2] }),
  fixacao: daArma("fixacao", [-1, -6], [-1, -3], { ver: [0, 0] }),
  flamejante: daArma("flamejante", [-2, 0], [2, 0]),
  toxica: daArma("toxica", [-2, 0], [2, 0]),
  // MG1A e ESA: nos lugares da prancheta, em /dev/animacoes/magias
  ignea: daArma("ignea", [-3, 1], [3, 0], { ver: [0, 0] }),
  gelida: daArma("gelida", [-3, 1], [3, 0], { ver: [0, 0] }),
  eletrica: daArma("eletrica", [-3, 1], [3, 0], { ver: [0, 0] }),
  esfera: daArma("esfera", [-3, 1], [3, 0], { ver: [0, 0], disparos: 2 }),
  // ATR-CriticosOpcoes, opção B, e ATS-SangueEFogo, opção E
  "critico-sinal": daArma("pesada", [-2, 0], [2, 0], { critico: [] }),
  "critico-sangramento": daArma("pesada", [-2, 0], [2, 0], { critico: ["sangramento"] }),
  "critico-atordoamento": daArma("escopeta", [-1, 0], [1, 0], { critico: ["atordoamento"] }),
  "critico-contusao": daArma("soco", [-1, 0], [0, 0], { ver: [-0.5, 0.2], critico: ["contusao"] }),
  "critico-ofuscamento": daArma("revolver", [-2, 0], [2, 0], { critico: ["ofuscamento"] }),
  "critico-queimadura": daArma("feixe", [-2, 0], [1, 0], { ver: [-0.5, 0.2], critico: ["queimadura"] }),
  "critico-empurrao": daArma("marreta", [-2, 0], [-1, 0], { ver: [-0.5, 0.2], critico: ["empurrao"] }),
  "critico-precisao": daArma("carabina", [-2, 0], [2, 0], { critico: ["precisao"] }),
  "critico-desarme": daArma("nunchaku", [-1, 0], [0, 0], { ver: [-0.5, 0.2], critico: ["desarme"] }),
  // ATH-Familias, ATO-Variacoes e ATT-FamiliasDetalhes
  "flatline-sintonia": daFamilia("sintonia", "corte", [-2, 0], [-1, 0], { mais: { sintoniza: true } }),
  "flatline-ressonancia": daFamilia("sintonia", "corte", [-2, 0], [-1, 0], { mais: { ressoa: true, sintoniza: true } }),
  "flatline-colapso": daFamilia("sintonia", "corte", [-1, 0], [0, 0], { ver: [0, 0.2], mais: { ressoa: true, sintoniza: true, racha: true } }),
  "flatline-estocada": daFamilia("sintonia", "estocada", [-1, 0], [0, 0], { ver: [0, 0.2], mais: { sintoniza: true } }),
  revenant: daFamilia("revenant", "faca", [-3, 0], [1, 0], { ver: [1, 0] }),
  "revenant-machado": daFamilia("revenant", "machadinha", [-2, 0], [2, 0], { mais: { machado: true } }),
  "revenant-chamada": daFamilia("chamada", "machadinha", [-3, 0], [0, 0], { ver: [1.3, 0.3], mais: { machado: true }, onde: [{ x: 2.6, y: 0 }, { x: 2.4, y: -0.6 }, { x: 1, y: 2 }] }),
  striker: daFamilia("striker", "flecha", [-3, 1], [3, 0], { ver: [0, 0], disparos: 2, mais: { cargas: 1, maximo: 1 } }),
  "striker-composto": daFamilia("striker", "flecha", [-3, 1], [3, 0], { ver: [0, 0], mais: { cargas: 2, maximo: 2 } }),
  sidewinder: daFamilia("serpentina", "carabina", [-3, 0], [1, 0], { ate: [[1, 0], [-1, 3]], segue: true, ver: [-0.69, 1], objeto: [0, 0] }),
  "sidewinder-rajada": daFamilia("serpentina", "submetralhadora", [-3, 0], [1, 0], { ate: [[1, 0], [-1, 3]], segue: true, disparos: [3, 3], ver: [0.5, 0.5] }),
  aftershock: daFamilia("aftershock", "assalto", [-5, 0], [5, 0], { ver: [0.85, -0.1] }),
  "aftershock-wrecker": daFamilia("aftershock", "precisao", [-5, 0], [5, 0], { objeto: [2, 0], parte: [2, 0], ver: [0, 0] }),
  deadlock: daFamilia("deadlock", "assalto", [-4, 0], [1, 0], { disparos: 3, ver: [0, 0] }),
  blackbloom: daFamilia("aberto", "espingarda", [-1, 2], [0, -2], { ate: [[0, -2], [2, -2]], mais: { cone: 5 }, ver: [0.5, -0.42] }),
  "blackbloom-3": daFamilia("aberto", "escopeta", [-1, 0], [2, -1], { ate: [[2, -1], [1, 1]], mais: { cone: 3 }, ver: [0, 0.2] }),
  "blackbloom-6": daFamilia("aberto", "espingarda", [-3, 0], [2, 0], { ate: [[2, 0], [0, 2]], mais: { cone: 6 }, ver: [0, 0.2] }),
  "blackbloom-concentrado": daFamilia("concentrado", "espingarda", [-2, 0], [2, 0]),
  // ATI-Knockout
  "ko-punho": daFamilia("punho", "soco", [-2, 0], [2, 0]),
  "ko-varredura": daFamilia("varredura", "soco", [-1, 2], [0, -1], { ate: [[0, -1], [2, -1]], ver: [0.25, -0.233] }),
  "ko-uppercut": daFamilia("uppercut", "soco", [-1, 0], [0, 0], { ver: [0, 0.2], fica: { slug: "caido", texto: "Caído" } }),
  "ko-ariete": daFamilia("ariete", "soco", [-1, 0], [0, 0], { ver: [0.5, 0.2] }),
  "ko-sismico": daFamilia("sismico", "soco", [-2, 1], [1, 0], { ate: [[1, 0], [1, -1]], mais: { cone: 3 }, ver: [-0.1, 0.2], fica: { slug: "caido", texto: "Caído" } }),
  "ko-martelo": daFamilia("martelo", "soco", [-1, 0], [0, 0], { ver: [0, 0.2] }),
  // ATJ-Energia
  "feixe-concentrado": daFamilia("feixe", "feixe", [-2, 0], [2, 0]),
  disruptor: daFamilia("disruptor", "descarga", [-2, 0], [2, 0]),
  "varredura-voltaica": daFamilia("voltaica", "descarga", [-2, 0], [2, 0], { ate: [[2, 0], [1, -2], [0, 2]], disparos: [2, 1, 1] }),
  neurochoque: daFamilia("neurochoque", "descarga", [-2, 0], [2, 0]),
  // ATL-Cristalideo
  vibora: daFamilia("vibora", "estocada", [-1, 0], [0, 0], { ver: [0, 0.2] }),
  espectro: daFamilia("espectro", "pesada", [-2, 0], [2, 0]),
  brasa: daFamilia("brasa", "corte", [-1, 0], [0, 0], { ver: [0, 0.2] }),
  "brasa-labareda": daFamilia("labareda", "corte", [-2, 1], [1, 0], { ate: [[1, 0], [1, -1]], mais: { cone: 3 }, ver: [-0.1, -0.23] }),
  voragem: daFamilia("voragem", "corte", [-1, 0], [0, 0], { mais: { cargas: 1 }, ver: [0, 0.2] }),
  fulminante: daFamilia("fulminante", "haste", [-1, 0], [1, 0]),
  vigilia: daFamilia("vigilia", "flecha", [-3, 0], [1, 0], { mais: { pulso: true }, onde: [{ x: 2, y: -1.732 }, { x: 0, y: 1.732 }], ver: [0.7, 0.1] }),
  sombra: daFamilia("sombra", "flecha", [-2, 0], [2, 0]),
  "sombra-velada": daFamilia("sombra", "flecha", [-2, 0], [2, 0], { mais: { velado: true } }),
  ruina: daFamilia("ruina", "corte", [-1, 0], [0, 0], { ver: [0, 0.2] }),
} satisfies Record<string, Roteiro> & Record<keyof typeof FOGO | keyof typeof NO_CAMINHO | keyof typeof NA_MAO, Roteiro>;

/** O que cada propriedade deixa no alvo. */
const FICA: Partial<Record<PropriedadeDeCritico, { slug: string; texto: string }>> = {
  sangramento: { slug: "sangrando", texto: "Sangrando" }, atordoamento: { slug: "atordoado", texto: "Atordoado" }, contusao: { slug: "contundido", texto: "Contundido" },
  ofuscamento: { slug: "ofuscado", texto: "Ofuscado" }, queimadura: { slug: "queimando", texto: "Queimando" },
};

function token(id: string, lado: "pj" | "pn", onde: Hex, estilo: EstiloToken | null): TokenApresentacao {
  return {
    id, nome: id, sigla: id.slice(0, 2).toUpperCase(), lado, vertente: "energetica", tamanho: "medio", pos: no(onde), offset: { q: 0, r: 0 }, orientacao: 0, direcao: 0,
    pegadaPersonalizada: null, retrato: null, retratoImageId: null, origemRetrato: "nenhum", pv: 14, pvMax: 20, pe: null, peMax: null, mana: null, manaMax: null,
    condicoes: [], visivel: true, bloqueado: false, characterId: null, pvPublico: true, pePublico: false, manaPublica: true, podeControlar: true, revision: 1, estilo,
  } as TokenApresentacao;
}
/** O que trocar na cena escolhida. */
interface Troca { fim: string; apara: string; disparos: string }
const FINS: Desfecho[] = ["acerta", "bloqueia", "erra", "esquiva", "apara", "cobre", "desvia"];
function montar(nome: string, estilo: EstiloToken | null, t: Troca): { mapa: CenaMapa; cena: CenaDeAtaque; centro: PM } {
  const feita: Roteiro = CENAS[nome as keyof typeof CENAS], b: Roteiro = { ...feita, fim: FINS.find((f) => f === t.fim) ?? feita.fim, disparos: t.disparos ? t.disparos.split(",").map(Number) : feita.disparos }, golpe = !!b.golpe, m = (h: Hex) => emMetros(no(h)), raio = raioDoDesenho("medio", !!estilo), tipo = b.objeto ? "conteiner" : null;
  const de: Corpo = { id: "Kestrel", em: m(b.de), raio }, alvos = b.ate.map((h, i): Corpo => ({ id: `Vigia-${i + 1}`, em: m(h), raio }));
  const linhas = alvos.map((alvo, i): LinhaDeAtaque => {
    const u = rumo(de.em, alvo.em), o = b.objeto && m(b.objeto), quantos = b.disparos ?? 1;
    // Nas armas vale a regra da mesa: o que erra passa por cima, longe da barra, e a esquiva sai por baixo.
    const lado = b.arma && u.x > 0.35 && b.fim === "erra" ? -1 : 1;
    return {
      alvo, fim: b.fim, disparos: typeof quantos === "number" ? quantos : quantos[Math.min(i, quantos.length - 1)], lado, rotulo: ROTULOS[b.fim === "desvia" ? "erra" : b.fim], quina: b.quina ? m(b.quina) : null,
      cobertura: b.fim !== "cobre" ? null : o ? { ponto: mais(o, u, -0.37), objeto: "objeto" } : { ponto: mais(alvo.em, u, -Math.min(1, entre(de.em, alvo.em) / 2)), objeto: null },
      apara: b.fim === "apara" && t.apara in PECAS ? (t.apara as PecaNaMao) : null,
      vemDe: b.segue && i ? alvos[0] : null, fica: b.fica ?? null,
      critico: b.critico ? { efeitos: b.critico, empurra: b.critico.includes("empurrao") ? mais(alvo.em, u, METROS_DO_EMPURRAO) : null, cai: b.critico.includes("desarme") ? ondeCai(de.em, alvo.em, RT) : null, condicao: b.critico.map((x) => FICA[x]).find(Boolean) ?? null } : null,
    };
  });
  const a = alvos[0].em, [vx, vy] = b.ver ?? [0, 0];
  return {
    centro: { x: (de.em.x + a.x) / 2 + vx, y: (de.em.y + a.y) / 2 + vy },
    cena: { id: nome, golpe, de: b.oculto ? null : de, linhas, arma: b.arma, familia: b.familia ? { ...b.familia, pontos: b.onde?.map((p) => ({ x: m([0, 0]).x + p.x, y: m([0, 0]).y + p.y })), parte: b.parte && m(b.parte) } : null },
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
  const [nome, setNome] = useState(() => inicial.cena && inicial.cena in CENAS ? inicial.cena : "tiro-acerta");
  const [troca, setTroca] = useState<Troca>({ fim: inicial.fim ?? "", apara: inicial.apara ?? "", disparos: inicial.disparos ?? "" });
  /** `null` = tocando. */
  const [s, setS] = useState<number | null>(inicial.s === undefined ? null : Number(inicial.s));
  const [vez, setVez] = useState(0);
  const [camera, setCamera] = useState({ zoom: 1, x: 0, y: 0 });
  const raiz = useRef<HTMLDivElement>(null), palco = useRef<HTMLDivElement>(null), pintor = useRef<PintorDoCombate | null>(null);
  const estilo = useMemo(() => inicial.moldura ? ({ moldura: inicial.moldura, cor: "ciano" } as unknown as EstiloToken) : null, [inicial.moldura]);
  const { mapa, cena, centro } = useMemo(() => montar(nome, estilo, troca), [nome, estilo, troca]);
  const { inicio, limpo } = useMemo(() => montarCena(cena), [cena]);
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
  useEffect(() => { (window as unknown as { bancada: unknown }).bancada = { setNome, setS, setTroca, tocar: () => { setS(null); setVez((v) => v + 1); }, cena }; }, [cena]);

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
          <select aria-label="Desfecho" value={troca.fim} onChange={(e) => setTroca({ ...troca, fim: e.target.value })}><option value="">como na prancheta</option>{FINS.map((f) => <option key={f}>{f}</option>)}</select>
          {cena.linhas[0].fim === "apara" && <select aria-label="Quem apara usa" value={troca.apara} onChange={(e) => setTroca({ ...troca, apara: e.target.value })}><option value="">não se sabe</option>{Object.keys(PECAS).map((x) => <option key={x}>{x}</option>)}</select>}
          <button type="button" onClick={() => { setS(null); setVez((v) => v + 1); }}>Tocar</button>
          <input type="range" aria-label="Instante" min={inicio} max={Math.max(2, limpo)} step={0.005} value={s ?? inicio} onChange={(e) => setS(Number(e.target.value))} />
          <output>{s === null ? "tocando" : `${s.toFixed(3)} s`}</output>
        </div>
      )}
    </div>
  );
}
