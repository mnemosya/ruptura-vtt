"use client";

/** O clima sobre o MapaHex real, com uma cena inventada: dá para conferir sem login nem banco. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapaHex, type CenaMapa, type EstadoVisualToken } from "@/features/vtt/mapa/MapaHex";
import { pegadaEfetiva } from "@/features/vtt/dominio/pegada";
import type { TokenApresentacao } from "@/features/vtt/dominio/tokenApresentacao";
import { FerramentaAmbiente, type PainelDoAmbiente } from "@/features/vtt/shell/ambiente/FerramentaAmbiente";
import { useClimaDaCena } from "@/features/vtt/shell/ambiente/useClimaDaCena";
import { CLIMA_PADRAO, type ClimaDaCena, type TipoEfeito } from "@/features/vtt/dominio/atmosfera";
import { mundoParaAxial } from "@/features/vtt/dominio/escalaMapa";
import type { AberturaParede, ParedeCena } from "@/features/vtt/dominio/paredes";
import { caixaDasCelulas, celulasDaCena, paraMundo, segmentosQueTapam, seVe } from "@/features/vtt/dominio/visao";
import { corpoDoToken } from "@/features/vtt/dominio/semGrade";
import { quantoOGrupoVe, useNevoaDaCena, useNevoaNoMapa, type AreaNaMesa } from "@/features/vtt/mapa/nevoa/useNevoaDaCena";
import { hexParaPixel } from "@/lib/vtt/hex";

const TAM = 26, M = Math.sqrt(3);
const em = (x: number, y: number) => mundoParaAxial(x * M, y * M, 1);
const celula = (x: number, y: number) => { const p = em(x, y), r = Math.round(p.r); return { q: Math.round(p.q), r }; };
const parede = (id: string, ...ps: [number, number][]): ParedeCena => ({ id, sceneId: "bancada", tipo: "parede", bloqueiaMovimento: true, revision: 1, pontos: ps.map(([x, y]) => em(x, y)) });
const PAREDES = [
  parede("fora", [0.5, 0.5], [9.6, 0.5], [18.9, 0.5], [18.9, 15.2], [0.5, 15.2], [0.5, 0.5]),
  parede("meio", [9.6, 0.5], [9.6, 15.2]), parede("lado", [9.6, 7.2], [18.9, 7.2]), parede("dep", [14.3, 7.2], [14.3, 15.2]),
];
const SEM_PAREDES: ParedeCena[] = [];
const COBERTAS = [em(14, 4), em(12, 11), em(16, 11)];

function token(id: string, sigla: string, lado: "pj" | "pn", x: number, y: number, extra: Partial<TokenApresentacao> = {}): TokenApresentacao {
  return {
    id, nome: id, sigla, lado, vertente: "energetica", tamanho: "medio", pos: celula(x, y), offset: { q: 0, r: 0 }, orientacao: 0, direcao: 0,
    pegadaPersonalizada: null, retrato: null, pv: 20, pvMax: 20, pe: null, peMax: null, mana: null, manaMax: null,
    condicoes: [], visivel: true, bloqueado: false, characterId: null, pvPublico: true, pePublico: false, manaPublica: true, podeControlar: true, revision: 1, ...extra,
  } as TokenApresentacao;
}
const caixa = (id: string, tipo: string, ...cs: [number, number][]) => ({ id, nome: id, preset: tipo, tipo, celulas: cs.map(([x, y]) => celula(x, y)), grau: "maior", categoria: "resistente", pd: 12, pdMax: 12 });
const CENA = {
  nome: "Bancada do clima", largura: 20, altura: 18,
  tokens: [
    token("Mara", "MV", "pj", 4.5, 13), token("Kestrel", "KE", "pj", 7, 12), token("Véspera", "VÉ", "pj", 8.5, 10, { tamanho: "grande" }),
    token("Vigia", "VI", "pn", 4.3, 8), token("Batedor", "BA", "pn", 8, 3), token("Capataz", "CA", "pn", 7.8, 6.5), token("Guarda", "GU", "pn", 17, 11),
  ],
  objetos: [
    caixa("c1", "conteiner", [2, 2], [3, 2], [4, 2]), caixa("c2", "conteiner", [2, 4], [3, 4], [4, 4]), caixa("b1", "barril", [2, 6]), caixa("b2", "barril", [3, 6]),
    caixa("c3", "caixa", [6.5, 5]), caixa("c4", "conteiner", [2, 11], [2.5, 12], [3, 13]), caixa("c5", "caixa", [12, 5]),
  ],
} as unknown as CenaMapa;
const SEM_ABERTURAS: AberturaParede[] = [], EXPLORADO = new Set(celulasDaCena(20, 18).map((c) => `${c.q},${c.r}`));
const CAIXA = caixaDasCelulas(celulasDaCena(20, 18));
const disco = (id: string, tipo: TipoEfeito, x: number, y: number, raioM: number, visivel = true): AreaNaMesa =>
  ({ id, params: { tipo: "esfera", origem: em(x, y), raioM } as AreaNaMesa["params"], efeito: { tipo, rodadas: null, desde: null }, visivel });
/** `areas=fumaca:5:9:4,nevoa:14:4:5` — tipo, x, y, raio, visível. */
const lerAreas = (v: string | undefined): AreaNaMesa[] => (v ?? "").split(",").filter(Boolean).map((t, i) => {
  const [tipo, x, y, raio, visivel = "1"] = t.split(":");
  return disco(`area-${i}`, tipo as TipoEfeito, +x, +y, +raio, visivel === "1");
});
const ESTADO: EstadoVisualToken = { selecionado: false, sobCursor: false, turnoAtual: false, podeAgir: true, jaAgiu: false, fragmentado: false, alvo: false } as EstadoVisualToken;
const nada = () => {};
/** `chuva=2&pocas=3&arcana=2&vento=1&nevoeiro=1&claroes=nao`: cada um ligado com o próprio grau. */
const lerClima = (q: Record<string, string | undefined>): ClimaDaCena => {
  const grau = (k: string, padrao: number) => q[k] === undefined || q[k] === "nao" ? padrao : Number(q[k]);
  return {
    chuva: q.chuva !== undefined, nivelDaChuva: grau("chuva", CLIMA_PADRAO.nivelDaChuva), pocas: q.pocas !== "nao", quantasPocas: grau("pocas", CLIMA_PADRAO.quantasPocas),
    tempestade: q.arcana !== undefined, nivelArcano: grau("arcana", CLIMA_PADRAO.nivelArcano), vento: grau("vento", CLIMA_PADRAO.vento), claroes: q.claroes !== "nao",
    nevoeiro: q.nevoeiro !== undefined, densidade: grau("nevoeiro", CLIMA_PADRAO.densidade), cobertas: q.aberto ? [] : COBERTAS,
  };
};

export function BancadaClima({ inicial }: { inicial: Record<string, string | undefined> }) {
  const n = (k: string, p: number) => inicial[k] === undefined ? p : Number(inicial[k]);
  const [clima, setClima] = useState<ClimaDaCena>(() => lerClima(inicial));
  const [painel, setPainel] = useState<PainelDoAmbiente | null>((inicial.painel as PainelDoAmbiente) ?? null);
  const [pincel, setPincel] = useState<TipoEfeito | null>(null);
  const paredes = inicial.semsalas === undefined ? PAREDES : SEM_PAREDES;
  const cobrindo = painel === "cobertas";
  const mudar = useCallback((campos: Partial<ClimaDaCena>) => setClima((c) => ({ ...c, ...campos })), []);
  const daCena = useClimaDaCena({ valor: clima, paredes, cobrindo, mudar });
  const [zoom, setZoom] = useState(n("zoom", 1));
  const [pan, setPan] = useState({ x: n("x", 0), y: n("y", 0) });
  const [tokens, setTokens] = useState(CENA.tokens);
  const alvo = daCena.clima;
  const cobertas = useMemo(() => daCena.cobertas
    .flatMap((s) => [s.contorno, ...s.furos]).map((c) => c.map((p) => ({ x: p.x * TAM, y: p.y * TAM }))), [daCena.cobertas]);
  const vista = useMemo(() => {
    if (inicial.vista === undefined) return null;
    const p = hexParaPixel(CENA.tokens[1].pos, TAM), r = [20, 10, 3][clima.densidade] * M * TAM;
    return { borda: Math.min(20, r * 0.16), poligonos: [Array.from({ length: 64 }, (_, i) => ({ x: p.x + r * Math.cos(i / 32 * Math.PI), y: p.y + r * Math.sin(i / 32 * Math.PI) }))] };
  }, [inicial.vista, clima.densidade]);
  const noClima = useMemo(() => inicial.sem === undefined ? { cenaId: "bancada", clima: alvo, cobertas, vista } : null, [alvo, cobertas, vista, inicial.sem]);
  // Fumaça e névoa: as mesmas contas da mesa.
  const [areas, setAreas] = useState(() => lerAreas(inicial.areas));
  const atmosfera = useMemo(() => ({ nevoaDaCena: inicial.nevoa !== undefined ? { visivel: true, rodadas: null, desde: null } : null, veFumaca: (inicial.atraves ?? "").split(",") }), [inicial.nevoa, inicial.atraves]);
  const ar = useNevoaDaCena({ areas, atmosfera, clima: inicial.sem === undefined ? alvo : null, cobertas: daCena.cobertas, paredes, aberturas: SEM_ABERTURAS });
  const eu = tokens.find((t) => t.id === inicial.quem) ?? null, corpo = useCallback((t: TokenApresentacao) => corpoDoToken(t.pos, pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: null })), []);
  const segmentos = useMemo(() => segmentosQueTapam(paredes, SEM_ABERTURAS), [paredes]);
  const fontes = useMemo(() => eu ? [{ id: eu.id, de: paraMundo(eu.pos) }] : null, [eu]);
  const { nevoa, vista: vistaNaNevoa, recorte } = useNevoaNoMapa({ ar, cenaId: "bancada", rascunho: null, emEdicao: null, fontes, narrador: !eu, segmentos, caixa: CAIXA, tam: TAM, atmosfera });
  const vistos = useMemo(() => {
    if (!fontes) return null;
    const olhares = fontes.map(ar.olharDe);
    return new Map(tokens.map((t) => { const c = corpo(t), p = paraMundo(c.centro); return [t.id, t.id === inicial.quem ? 2 : seVe(fontes[0].de, p, segmentos) ? quantoOGrupoVe(olhares, p, c.raio) : 0]; }));
  }, [fontes, ar.olharDe, tokens, corpo, segmentos, inicial.quem]);
  const naNevoa = useMemo(() => vistos && { parciais: new Set([...vistos].filter(([, v]) => v === 1).map(([k]) => k)), sumidos: new Set([...vistos].filter(([, v]) => !v).map(([k]) => k)), recorte: recorte ?? [] }, [vistos, recorte]);
  const acima = useMemo(() => eu ? new Set(tokens.filter((t) => t.lado === "pj").map((t) => t.id)) : undefined, [eu, tokens]);
  const noClimaVisto = useMemo(() => noClima && (eu ? { ...noClima, vista: vistaNaNevoa } : noClima), [noClima, eu, vistaNaNevoa]);
  const cena = useMemo(() => ({ ...CENA, tokens: vistos ? tokens.filter((t) => t.lado === "pj" || vistos.get(t.id)) : tokens }), [tokens, vistos]);
  const estado = useCallback(() => ESTADO, []);

  // Para os roteiros de medição: mexer na câmera e nos tokens como a mesa faz.
  const api = useRef({ setPan, setZoom, setClima, setTokens, setAreas });
  useEffect(() => { (window as unknown as { bancada: unknown }).bancada = api.current; }, []);

  return (
    <div className="rv-mesa cl-raiz">
      <div className="rv-palco">
        <MapaHex cena={cena} zoom={zoom} pan={pan} onPan={(dx, dy) => setPan((p) => ({ x: p.x + dx, y: p.y + dy }))} selecionadoId={null} hoverId={null} alvoIds={[]} estadoPorToken={estado} celulasRealce={[]} tipoRealce="alcance"
          onSelecionarToken={nada} ferramenta="interagir" onHoverToken={nada} onAtivarCartaoToken={nada} onFecharCartaoToken={nada}
          paredesJogo={{ paredes, aberturas: [] }} clima={noClimaVisto} nevoa={nevoa} naNevoa={naNevoa} tokensAcimaDoEscuro={acima}
          visao={eu ? { cenaId: "bancada", fontes: [{ id: eu.id, viagem: null, ...eu.pos }], segmentos, opaco: true, explorado: EXPLORADO } : null}
          salas={cobrindo ? { salas: daCena.salas, cobertas: daCena.cobertas, onAlternar: daCena.alternarSala } : null} />
      </div>
      {inicial.limpo === undefined && (
        <FerramentaAmbiente clima={clima} aberto={painel} pincel={pincel} temSalas={daCena.salas.length > 0} aoMudar={mudar}
          aoAbrir={(p) => { setPincel(null); setPainel(p); }} aoPincel={(p) => { setPainel(null); setPincel(p); }} />
      )}
    </div>
  );
}
