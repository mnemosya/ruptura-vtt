"use client";

/**
 * Quem vê quem, para o narrador: nada na tela até o mouse parar num token.
 *
 * Num inimigo, uma linha sai de cada personagem que o vê; de quem não vê,
 * a linha pontilhada para no que está no caminho, e o cartão diz o motivo.
 * Num personagem, a área dele fica acesa e o resto escurece. Com o token na
 * mão, tudo acompanha a cópia, quadro a quadro.
 *
 * Tamanhos de TELA divididos pelo zoom no mundo, como nas portas.
 */

import { type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, BrickWall, CloudFog, DoorClosed, Eye, EyeOff, LightbulbOff } from "lucide-react";
import { METRO, PERTO_NO_ESCURO } from "../dominio/luz";
import { vistaDaFonte } from "../dominio/nevoa";
import { type CenaDaVista, comLuzNaMao, comoVe, type Motivo, NOME_DO_MOTIVO, type TokenNaVista } from "../dominio/quemVe";
import { type Caixa, type P, poligonoVisivel } from "../dominio/visao";
import { contornoDaVista } from "./contornoDaVista";
import type { Iluminador } from "./luz/pintorDaIluminacao";

const CIANO = "#00d4ff";
const ICONE = { parede: BrickWall, porta: DoorClosed, objeto: Box, escuro: LightbulbOff, fumaca: CloudFog, nevoa: CloudFog, oculto: EyeOff } as const;
/** Quanto a luz da cena leva para assentar depois de mudar. */
const LUZ_ASSENTA_MS = 260;

export interface TokenQuemVe extends TokenNaVista { nome: string; sigla: string; pj: boolean }
export interface PropsQuemVe {
  tokens: readonly TokenQuemVe[];
  cena: CenaDaVista;
  /** Personagem apontado no menu Visão. */
  apontado: string | null;
}

export function CamadaQuemVe({ tokens: parados, cena: parada, foco, tam, zoom, caixa, naMao, maoRef, iluminador, svgRef }: Omit<PropsQuemVe, "apontado"> & {
  foco: string;
  tam: number;
  zoom: number;
  caixa: Caixa;
  naMao: readonly string[] | null;
  maoRef: RefObject<SVGGElement | null>;
  iluminador: RefObject<Iluminador | null>;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const id = useId(), s = 1 / zoom;
  const mao = useLugaresNaMao(naMao, maoRef, tam);
  const tokens = useMemo(() => !mao ? parados : parados.map((t) => {
    const p = mao.get(t.id);
    return p ? { ...t, centro: p, disco: { x: t.disco.x + p.x - t.centro.x, y: t.disco.y + p.y - t.centro.y } } : t;
  }), [parados, mao]);
  const cena = useMemo(() => mao && parada.il ? { ...parada, il: comLuzNaMao(parada.il, mao) } : parada, [parada, mao]);
  const alvo = tokens.find((t) => t.id === foco);
  const linhas = useMemo(() => {
    if (!alvo) return [];
    const outros = tokens.filter((t) => t.pj !== alvo.pj).map((t) => ({ t, ...(alvo.pj ? comoVe(alvo, t, cena) : comoVe(t, alvo, cena)) }));
    const veem = outros.filter((o) => o.motivo === "ve");
    return alvo.pj ? veem : [...veem, ...outros.filter((o) => o.motivo !== "ve")];
  }, [alvo, tokens, cena]);

  // A claridade é pintada fora do React: depois de mudar, olha de novo quando ela assenta.
  const [, assentou] = useState(0);
  useEffect(() => {
    if (!parada.il?.emUso) return;
    const t = window.setTimeout(() => assentou((n) => n + 1), LUZ_ASSENTA_MS);
    return () => window.clearTimeout(t);
  }, [parada.il, foco, naMao]);
  const area = (() => {
    if (!alvo?.pj) return "";
    const olhar = cena.olharDe({ id: alvo.id, de: alvo.centro }), escuro = !!cena.il?.emUso && !cena.veNoEscuro.includes(alvo.id);
    return contornoDaVista({
      vistas: vistaDaFonte(olhar, cena.segmentos, caixa), caixa, claridade: escuro ? iluminador.current?.claridade() ?? null : null,
      perto: escuro ? poligonoVisivel(alvo.centro, cena.segmentos, caixa, () => PERTO_NO_ESCURO * METRO) : null,
    });
  })();

  if (!alvo) return null;
  const veem = new Set(linhas.filter((l) => l.motivo === "ve").map((l) => l.t.id));
  const longe = tokens.filter((t) => t.id !== foco && !veem.has(t.id) && !naMao?.includes(t.id));
  const noMapa = (p: P) => ({ x: p.x * tam, y: p.y * tam });
  /** Da borda de um token à do outro (ou até o que tapa). */
  const trecho = (de: TokenQuemVe, ate: P, folga: number) => {
    const a = noMapa(de.disco), b = noMapa(ate), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = de.raioM * METRO * tam * 0.92 + 4 * s;
    if (d <= r + folga) return null;
    const k = (q: number) => ({ x: a.x + (b.x - a.x) * q / d, y: a.y + (b.y - a.y) * q / d });
    return { a: k(r), b: k(d - folga) };
  };
  const doAlvo = alvo.raioM * METRO * tam * 0.92 + 4 * s;
  const riscos = alvo.pj ? [] : linhas.filter((l) => l.motivo !== "oculto").map((l) => {
    const chega = l.ponto === alvo.centro, r = trecho(l.t, chega ? alvo.disco : l.ponto, chega ? doAlvo + (l.motivo === "ve" ? 0 : 10 * s) : 0);
    return { l, r };
  });
  // Vários param no mesmo escuro, encostados no alvo: um ícone basta.
  const sinais = riscos.flatMap(({ l, r }) => (r && l.motivo !== "ve" ? [{ id: l.t.id, motivo: l.motivo, p: r.b }] : []))
    .filter((a, i, todos) => !todos.slice(0, i).some((b) => b.motivo === a.motivo && Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < 40 * s));
  const p = caixa, moldura = `M${p.minX} ${p.minY}H${p.maxX}V${p.maxY}H${p.minX}Z`;
  return (
    <g className="rv-quem-ve" pointerEvents="none" aria-hidden="true" data-testid="vtt-quem-ve">
      <style>{`${longe.map((t) => `.rv-mapa .rv-token[data-token-id="${t.id}"]`).join(",") || ".rv-quem-ve-nada"}{opacity:.45}${area ? ".rv-camada-visao{opacity:0}" : ""}`}</style>
      {area && (
        <g transform={`scale(${tam})`}>
          <clipPath id={id}><path d={area} /></clipPath>
          <path d={moldura + area} fillRule="evenodd" fill="#04080c" opacity={0.66} />
          <path d={area} fill={CIANO} opacity={0.05} />
          <path d={area} fill="none" stroke={CIANO} strokeWidth={(5 * s) / tam} strokeLinejoin="round" clipPath={`url(#${id})`} opacity={0.95} />
        </g>
      )}
      {riscos.map(({ l, r }) => r && (l.motivo === "ve" ? (
        <g key={l.t.id} data-ve="">
          <line x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} stroke="#04080c" strokeWidth={5 * s} opacity={0.5} />
          <line x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} stroke={CIANO} strokeWidth={2 * s} />
        </g>
      ) : (
        <line key={l.t.id} x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} stroke="#7f95b3" strokeWidth={1.5 * s} strokeDasharray={`${3 * s} ${5 * s}`} opacity={0.75} />
      )))}
      {sinais.map((q) => <Sinal key={q.id} motivo={q.motivo} p={q.p} s={s} />)}
      <Cartao alvo={alvo} linhas={linhas} tokens={tokens} tam={tam} zoom={zoom} svgRef={svgRef} />
    </g>
  );
}

function Sinal({ motivo, p, s }: { motivo: Exclude<Motivo, "ve">; p: P; s: number }) {
  const Icone = ICONE[motivo];
  return (
    <g transform={`translate(${p.x} ${p.y}) scale(${s})`} data-motivo={motivo}>
      <circle r={10} fill="#0c1f2b" stroke="#33566b" strokeWidth={1.2} />
      <Icone x={-6} y={-6} width={12} height={12} color="#a9c2d6" strokeWidth={1.9} />
    </g>
  );
}

function Cartao({ alvo, linhas, tokens, tam, zoom, svgRef }: {
  alvo: TokenQuemVe;
  linhas: readonly { t: TokenQuemVe; motivo: Motivo }[];
  tokens: readonly TokenQuemVe[];
  tam: number;
  zoom: number;
  svgRef: RefObject<SVGSVGElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null), marco = useRef<SVGGElement>(null), lugar = useRef({ foco: "", i: 0 });
  const [casa, setCasa] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setCasa(svgRef.current?.parentElement ?? null), [svgRef]);
  // Fica do lado que não cobre token nem linha, sem trocar de lado à toa no meio do arrasto.
  useLayoutEffect(() => {
    const el = ref.current, m = marco.current?.getScreenCTM();
    if (!el || !m || !casa) return;
    const base = casa.getBoundingClientRect(), painel = document.querySelector(".rv-painel")?.getBoundingClientRect();
    const naTela = (p: P) => ({ x: p.x * tam * m.a + m.e - base.left, y: p.y * tam * m.d + m.f - base.top });
    const u = naTela(alvo.disco), r = alvo.raioM * METRO * tam * m.a + 10, l = el.offsetWidth, h = el.offsetHeight;
    const maxX = Math.min(base.width, painel && painel.width > 80 ? painel.left - base.left : base.width) - 8, maxY = base.height - 88;
    const pontos = tokens.map((t) => ({ ...naTela(t.disco), peso: t.id === alvo.id ? 40 : 5 }));
    if (!alvo.pj) for (const { t } of linhas) { const a = naTela(t.disco); for (let i = 0; i < 14; i++) pontos.push({ x: a.x + (u.x - a.x) * i / 14, y: a.y + (u.y - a.y) * i / 14, peso: 1 }); }
    const lados = [[u.x + r, u.y - 22], [u.x - r - l, u.y - 22], [u.x - l / 2, u.y + r + 20], [u.x - l / 2, u.y - r - h], [u.x + r, u.y + 24], [u.x - r - l, u.y + 24], [u.x - r - 14 - l, u.y + 10 - h], [u.x + r + 14, u.y + 10 - h]].map(([a, b], i) => {
      const x = Math.max(8, Math.min(maxX - l, a)), y = Math.max(84, Math.min(maxY - h, b));
      const custo = i * 0.1 + (x !== a || y !== b ? 3 : 0) + pontos.reduce((n, q) => n + (q.x > x - 22 && q.x < x + l + 22 && q.y > y - 22 && q.y < y + h + 22 ? q.peso : 0), 0);
      return { x, y, i, custo };
    });
    const atual = lugar.current.foco === alvo.id ? lados[lugar.current.i] : null, melhor = lados.reduce((a, b) => (b.custo < a.custo ? b : a));
    const fica = atual && atual.custo < melhor.custo + 4 ? atual : melhor;
    lugar.current = { foco: alvo.id, i: fica.i };
    el.style.transform = `translate(${Math.round(fica.x)}px, ${Math.round(fica.y)}px)`;
    el.style.visibility = "visible";
  }, [casa, alvo, linhas, tokens, tam, zoom]);
  const titulo = alvo.pj ? `${alvo.nome} vê` : linhas.some((l) => l.motivo === "ve") ? `Quem vê ${alvo.nome}` : `Ninguém vê ${alvo.nome}`;
  return (
    <>
      <g ref={marco} />
      {casa && createPortal(
        <div ref={ref} className="rv-qv" style={{ visibility: "hidden" }} data-testid="vtt-quem-ve-cartao">
          <b>{titulo}</b>
          {linhas.map(({ t, motivo }) => (
            <span key={t.id} className="rv-qv__linha" data-ve={motivo === "ve" || undefined}>
              <i>{t.sigla}</i><span>{t.nome}</span>
              {motivo !== "ve" && <em>{NOME_DO_MOTIVO[motivo]}</em>}
              {motivo === "ve" ? <Eye size={14} /> : <EyeOff size={14} />}
            </span>
          ))}
          {!linhas.length && <span className="rv-qv__linha">Ninguém à vista</span>}
        </div>, casa)}
    </>
  );
}

/** Onde está cada token que está na mão, relido a cada quadro. */
function useLugaresNaMao(naMao: readonly string[] | null, maoRef: RefObject<SVGGElement | null>, tam: number): ReadonlyMap<string, P> | null {
  const [lugares, setLugares] = useState<ReadonlyMap<string, P> | null>(null);
  useLayoutEffect(() => {
    if (!naMao) { setLugares(null); return; }
    let raf = 0, antes = "";
    const ler = () => {
      raf = requestAnimationFrame(ler);
      const mao = maoRef.current, onde = mao?.getAttribute("transform") ?? "";
      if (!mao || onde === antes) return;
      antes = onde;
      const de = (el: Element | undefined) => /translate\((\S+) (\S+)\)/.exec(el?.getAttribute("transform") ?? ""), a = de(mao);
      if (a) setLugares(new Map(naMao.flatMap((id, i) => { const b = de(mao.children[i]); return b ? [[id, { x: (Number(a[1]) + Number(b[1])) / tam, y: (Number(a[2]) + Number(b[2])) / tam }] as const] : []; })));
    };
    ler();
    return () => cancelAnimationFrame(raf);
  }, [naMao, maoRef, tam]);
  return lugares;
}
