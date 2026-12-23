"use client";

/**
 * A ferramenta Luz no mapa. `SalasDaLuz` fica por baixo dos tokens: a sala
 * toda acende e apaga com um clique. `FocosDaLuz` fica por cima de tudo: a
 * placa de cada sala, os focos e o que se puxa neles.
 */

import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronUp, Lightbulb, LightbulbOff } from "lucide-react";
import type { PontoAxial } from "../../dominio/escalaMapa";
import {
  corDaLuz, type Foco, iluminar, idDeFoco, ligarOuDesligar, METRO, noTraco, pontosArredondados, porFoco, RAIO_MAX, salaDoPonto,
} from "../../dominio/luz";
import { type P, paraAxial, paraMundo } from "../../dominio/visao";
import { NOME_DO_NIVEL } from "../../shell/luz/FerramentaLuz";
import { type LuzNaMesa, type SalaClicavel, useLuzAoVivo } from "../../shell/luz/useLuzDaCena";
import { SOMBRA_DO_FOCO } from "./pintorDaIluminacao";

/** Um token como alvo: o corpo dele no mundo. */
export interface TokenAlvo { id: string; nome: string; centro: P; raio: number }
type PontoNoMapa = (clientX: number, clientY: number) => { x: number; y: number } | null;
/** A caixa da placa, e quanto ela mede de fato com o nome mais longo. */
const LARGURA_PLACA = 180, LARGURA_VISTA = 134, ALTURA_PLACA = 34, LIMIAR = 4, PASSO_GIRO = 15;
const caminho = (ps: readonly P[], tam: number, fecha: boolean) => `M${ps.map((p) => `${p.x * tam} ${p.y * tam}`).join("L")}${fecha ? "Z" : ""}`;
const RAD = Math.PI / 180;

export function SalasDaLuz({ luz, tam }: { luz: LuzNaMesa; tam: number }) {
  const { salas, salaEscolhida, escolha, setEscolha, mexer, ajustarSalas, valor } = luz;
  const desenhos = useMemo(() => salas.map((s) => [s.sala.contorno, ...s.sala.furos].map((c) => caminho(c, tam, true)).join("")), [salas, tam]);
  if (!valor.energia || escolha?.tipo === "colocar") return null;
  // Com um foco escolhido, o clique só larga o foco.
  const clicar = (s: SalaClicavel) => { if (escolha?.tipo === "foco") setEscolha(null); else mexer(ajustarSalas([s], ligarOuDesligar), "luz da sala"); };
  return (
    <g data-testid="vtt-luz-salas" data-luz="">
      {salas.map((s, i) => (
        <path key={s.chave} className={`rv-sala rv-sala--luz${salaEscolhida === s ? " is-escolhida" : ""}`} d={desenhos[i]} fillRule="evenodd" pointerEvents="all" role="button" tabIndex={0}
          aria-label={`Sala ${i + 1}`} onPointerDown={(e) => { if (e.button === 0) e.stopPropagation(); }} onClick={() => clicar(s)}
          onKeyDown={(e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); clicar(s); }} />
      ))}
    </g>
  );
}

/**
 * Onde fica a placa de uma sala: no meio, ou no lugar livre mais perto dele,
 * para não tampar um token nem um foco.
 */
function lugarDaPlaca(meio: P, dentro: (p: P) => boolean, ocupados: readonly { centro: P; raio: number }[], u: number): P {
  const mx = LARGURA_VISTA / 2 * u, my = ALTURA_PLACA / 2 * u;
  const livre = (p: P) => ocupados.every((o) => Math.hypot(Math.max(0, Math.abs(o.centro.x - p.x) - mx), Math.max(0, Math.abs(o.centro.y - p.y) - my)) > o.raio + 4 * u);
  if (livre(meio)) return meio;
  for (let d = 0.5; d <= 5; d += 0.5) for (const [x, y] of [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) {
    const p = { x: meio.x + x * d * METRO, y: meio.y + y * d * METRO };
    if (livre(p) && dentro({ x: p.x - mx, y: p.y }) && dentro({ x: p.x + mx, y: p.y })) return p;
  }
  return meio;
}

function Placas({ luz, tokens, tam, zoom }: { luz: LuzNaMesa; tokens: readonly TokenAlvo[]; tam: number; zoom: number }) {
  const u = 1 / zoom, { salas, salaEscolhida, setEscolha, mexer, ajustarSalas, planta, tokensNaLuz } = luz, l = useLuzAoVivo(luz.rascunho, luz.valor);
  const il = useMemo(() => iluminar(l, planta, tokensNaLuz), [l, planta, tokensNaLuz]);
  // Em degraus de zoom e com os focos já soltos: a placa não foge enquanto a mão se mexe.
  const degrau = 2 ** -(Math.round(Math.log2(zoom) * 2) / 2) / tam, focos = luz.valor.focos;
  const lugares = useMemo(() => {
    const ocupados = [...tokens, ...focos.filter((f) => !f.token).map((f) => ({ centro: f.formato === "linha" ? noTraco(f.pontos.map(paraMundo), 0.5) : paraMundo(f.pontos[0]), raio: 14 * degrau }))];
    return salas.map((s, i) => lugarDaPlaca(s.dentro, (p) => salaDoPonto(planta, p) === i, ocupados, degrau));
  }, [salas, tokens, focos, planta, degrau]);
  return salas.map((s, i) => {
    const { forca, cor, espera } = il.salas[i], escolhida = salaEscolhida === s, ligada = forca > 0;
    return (
      <foreignObject key={s.chave} transform={`translate(${lugares[i].x * tam} ${lugares[i].y * tam}) scale(${u})`} x={-LARGURA_PLACA / 2} y={-ALTURA_PLACA / 2} width={LARGURA_PLACA} height={ALTURA_PLACA} overflow="visible" pointerEvents="none">
        <div className={ligada ? "rv-luz-placa" : "rv-luz-placa is-apagada"} data-testid="vtt-luz-placa" style={{ "--k": corDaLuz(cor).amostra, pointerEvents: "auto" } as React.CSSProperties} onPointerDown={(e) => { if (e.button === 0) e.stopPropagation(); }}>
          <button type="button" className="is-lampada" aria-label={`${ligada || espera ? "Apagar" : "Acender"} a sala ${i + 1}`} onClick={() => mexer(ajustarSalas([s], ligarOuDesligar), "luz da sala")}>
            {ligada ? <Lightbulb size={16} strokeWidth={1.9} aria-hidden /> : <LightbulbOff size={16} strokeWidth={1.9} aria-hidden />}
          </button>
          <button type="button" className="is-nome" aria-label={`Ajustes da sala ${i + 1}`} aria-expanded={escolhida} onClick={() => setEscolha(escolhida ? null : { tipo: "sala", ponto: paraAxial(s.dentro) })}>
            <span>{espera ? "Sensor" : NOME_DO_NIVEL[forca === 1 ? 2 : forca ? 1 : 0]}</span><ChevronUp size={13} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
      </foreignObject>
    );
  });
}

type Puxada = { tipo: "mover" | "alcance" | "ponto"; foco: Foco; i: number; x: number; y: number; de: P; foi: boolean };

/** Pixels de tela por unidade do mapa sem zoom: o mapa se ajusta à janela conforme o tamanho da cena. */
function useAjusteDoMapa(caixa: { l: number; a: number }): [React.RefCallback<SVGGElement>, number] {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null), [ajuste, setAjuste] = useState(1);
  useLayoutEffect(() => {
    if (!svg) return;
    const medir = () => setAjuste(Math.abs(svg.getScreenCTM()?.a ?? 1) || 1), olho = new ResizeObserver(medir);
    medir();
    olho.observe(svg);
    return () => olho.disconnect();
  }, [svg, caixa.l, caixa.a]);
  return [useCallback((g: SVGGElement | null) => setSvg(g?.ownerSVGElement ?? null), []), ajuste];
}

export function FocosDaLuz({ luz, tokens, zoom: zoomDoMapa, tam, pontoMundo, caixa }: {
  luz: LuzNaMesa;
  tokens: readonly TokenAlvo[];
  zoom: number;
  tam: number;
  /** Do ponteiro para o mapa, em pixels do mundo. */
  pontoMundo: PontoNoMapa;
  /** Onde o clique vale, em pixels do mundo. */
  caixa: { x: number; y: number; l: number; a: number };
}) {
  const { escolha, setEscolha, rascunho, mexer, valor, tokensNaLuz, puxando, setPuxando } = luz;
  // As placas e as alças têm sempre o mesmo tamanho na tela.
  const [raiz, ajuste] = useAjusteDoMapa(caixa), zoom = zoomDoMapa * ajuste, u = 1 / zoom;
  const l = useLuzAoVivo(rascunho, valor);
  const puxada = useRef<Puxada | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const colocar = escolha?.tipo === "colocar" ? escolha : null, escolhido = escolha?.tipo === "foco" ? escolha.id : null;

  const noMundo = (e: { clientX: number; clientY: number }): P | null => { const p = pontoMundo(e.clientX, e.clientY); return p && { x: p.x / tam, y: p.y / tam }; };
  const tokenEm = (p: P) => {
    let melhor: TokenAlvo | null = null, menor = Infinity;
    for (const t of tokens) { const d = Math.hypot(t.centro.x - p.x, t.centro.y - p.y); if (d <= t.raio && d < menor) { melhor = t; menor = d; } }
    return melhor;
  };
  const doToken = (id: string) => tokensNaLuz.find((t) => t.id === id);
  const guardado = (p: P): PontoAxial => pontosArredondados([paraAxial(p)])[0];

  // Clicar em outro lugar do mapa larga o que está escolhido.
  const temEscolha = !!escolha && !colocar;
  useEffect(() => {
    if (!temEscolha) return;
    const largar = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.button === 0 && el?.closest(".rv-mapa") && !el.closest("[data-luz]")) setEscolha(null);
    };
    window.addEventListener("pointerdown", largar, true);
    return () => window.removeEventListener("pointerdown", largar, true);
  }, [temEscolha, setEscolha]);

  // ── Pôr um foco ──
  const novo = (p: P, comToken: boolean): Foco => {
    const { modelo, pontos } = colocar!, linha = modelo.formato === "linha", t = comToken && !linha ? tokenEm(p) : null;
    return { ...modelo, id: SOMBRA_DO_FOCO, token: t?.id ?? null, pontos: linha ? [...pontos, guardado(p)] : [guardado(t?.centro ?? p)] };
  };
  const ensaiar = (e: ReactPointerEvent) => {
    const p = noMundo(e);
    if (!p) return;
    const f = novo(p, true);
    setSobre(f.token);
    rascunho.por(porFoco(valor, f));
  };
  const largarEnsaio = () => { setSobre(null); if (rascunho.ler()?.focos.some((f) => f.id === SOMBRA_DO_FOCO)) rascunho.por(null); };
  const armado = !!colocar;
  useEffect(() => { if (armado) return () => { setSobre(null); if (rascunho.ler()?.focos.some((f) => f.id === SOMBRA_DO_FOCO)) rascunho.por(null); }; }, [armado, rascunho]);
  const por = (f: Foco) => {
    largarEnsaio();
    const id = idDeFoco();
    mexer((x) => porFoco(x, { ...f, id }), "novo foco de luz");
    setEscolha({ tipo: "foco", id });
  };
  const clicarNoMapa = (e: React.MouseEvent) => {
    const p = noMundo(e);
    if (!p || !colocar) return;
    if (colocar.modelo.formato !== "linha") { por(novo(p, true)); return; }
    const fim = colocar.pontos.at(-1), perto = fim && Math.hypot(paraMundo(fim).x - p.x, paraMundo(fim).y - p.y) * tam * zoom < 10;
    if (perto || e.detail > 1) { if (colocar.pontos.length > 1) por({ ...colocar.modelo, id: "", token: null, pontos: colocar.pontos }); return; }
    if (colocar.pontos.length < 64) setEscolha({ ...colocar, pontos: [...colocar.pontos, guardado(p)] });
  };

  // ── Mexer num foco ──
  const pegar = (e: ReactPointerEvent, foco: Foco, tipo: Puxada["tipo"], i = 0) => {
    if (e.button) return;
    e.stopPropagation();
    const de = noMundo(e);
    if (!de) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    puxada.current = { tipo, foco, i, x: e.clientX, y: e.clientY, de, foi: false };
  };
  const centroDe = (f: Foco): P => (f.token ? doToken(f.token)?.centro : null) ?? (f.formato === "linha" ? noTraco(f.pontos.map(paraMundo), 0.5) : paraMundo(f.pontos[0]));
  const puxar = (e: ReactPointerEvent) => {
    const g = puxada.current, p = noMundo(e);
    if (!g || !p) return;
    if (!g.foi) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < LIMIAR) return;
      g.foi = true;
      setPuxando(g.foco.id);
      if (escolhido !== g.foco.id) setEscolha({ tipo: "foco", id: g.foco.id });
    }
    const { foco } = g;
    let campos: Partial<Foco>;
    if (g.tipo === "mover") {
      const dx = p.x - g.de.x, dy = p.y - g.de.y;
      campos = { pontos: pontosArredondados(foco.pontos.map((q) => { const m = paraMundo(q); return paraAxial({ x: m.x + dx, y: m.y + dy }); })) };
      if (foco.formato !== "linha") setSobre(tokenEm(p)?.id ?? null);
    } else if (g.tipo === "ponto") campos = { pontos: foco.pontos.map((q, i) => i === g.i ? guardado(p) : q) };
    else {
      const c = centroDe(foco);
      const d = foco.formato === "linha" ? distanciaDoTraco(foco.pontos.map(paraMundo), p) : Math.hypot(p.x - c.x, p.y - c.y);
      campos = { raio: Math.max(1, Math.min(RAIO_MAX, Math.round(d / METRO))) };
      if (foco.formato === "cone" && !foco.token) {
        const a = Math.atan2(p.y - c.y, p.x - c.x) / RAD, passo = e.shiftKey ? PASSO_GIRO : 1;
        campos.direcao = Math.round(a / passo) * passo;
      }
    }
    const base = rascunho.ler() ?? valor, atual = base.focos.find((y) => y.id === foco.id);
    if (atual) rascunho.por(porFoco(base, { ...atual, ...campos }));
  };
  const soltar = (e: ReactPointerEvent) => {
    const g = puxada.current;
    puxada.current = null;
    if (!g) return;
    setPuxando(null);
    setSobre(null);
    if (!g.foi) { if (g.tipo === "mover") setEscolha(escolhido === g.foco.id ? null : { tipo: "foco", id: g.foco.id }); return; }
    const p = noMundo(e), t = g.tipo === "mover" && g.foco.formato !== "linha" && p ? tokenEm(p) : null;
    mexer((x) => { const atual = x.focos.find((y) => y.id === g.foco.id); return t && atual ? porFoco(x, { ...atual, token: t.id }) : x; }, t ? "prender a luz ao token" : ROTULO[g.tipo]);
  };
  const largar = () => { puxada.current = null; setPuxando(null); setSobre(null); rascunho.por(null); };
  const largarRef = useRef(largar);
  largarRef.current = largar;
  // Esc no meio do arrasto devolve o foco para onde estava.
  useEffect(() => {
    if (!puxando) return;
    const tecla = (e: KeyboardEvent) => { if (e.key !== "Escape") return; e.preventDefault(); e.stopPropagation(); largarRef.current(); };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [puxando]);
  useEffect(() => () => setPuxando(null), [setPuxando]);
  const gestos = { onPointerMove: puxar, onPointerUp: soltar, onPointerCancel: largar };

  const alvoSobre = sobre ? tokens.find((t) => t.id === sobre) : null;
  return (
    <g ref={raiz} className="rv-focos" data-testid="vtt-luz-focos" data-luz="">
      {valor.energia && !colocar && <Placas luz={luz} tokens={tokens} tam={tam} zoom={zoom} />}
      {l.focos.map((f) => {
        const este = f.id === escolhido || f.id === SOMBRA_DO_FOCO;
        // Presa, a luz é do token: só o alcance aparece, e só quando ela está escolhida.
        if (f.token && !doToken(f.token) || f.token && !este) return null;
        const c = centroDe(f), r = f.raio * METRO * tam, linha = f.formato === "linha", pontos = f.pontos.map(paraMundo);
        const giro = f.token ? doToken(f.token)!.direcao : f.direcao, a = f.formato === "cone" ? giro * RAD : linha ? perpendicular(pontos) : 0;
        const longe = c.x * tam + r > caixa.x + caixa.l - 40 * u, sentido = f.formato === "redondo" && longe ? Math.PI : a;
        // O rótulo fica do lado de fora da alça, sem encostar nela em nenhum ângulo.
        const fora = 1 / Math.max(Math.abs(Math.cos(sentido)) / 34, Math.abs(Math.sin(sentido)) / 24);
        const ax = Math.cos(sentido) * r, ay = Math.sin(sentido) * r, aceso = f.nivel > 0 && (l.energia || !f.eletrico || !!f.token);
        return (
          <g key={f.id} className={`rv-foco${aceso ? " is-aceso" : ""}${este ? " is-escolhido" : ""}${puxando === f.id ? " is-na-mao" : ""}`} data-testid="vtt-luz-foco"
            style={{ "--k": corDaLuz(f.cor).amostra, pointerEvents: colocar ? "none" : undefined } as React.CSSProperties}>
            {este && (linha ? <AlcanceDaLinha id={f.id} d={caminho(pontos, tam, false)} r={r} u={u} caixa={caixa} />
              : <path className="rv-foco__alcance" transform={`translate(${c.x * tam} ${c.y * tam})`} d={f.formato === "cone" ? setor(r, a, f.abertura * RAD) : circulo(r)} />)}
            {linha && <path className="rv-foco__traco" d={caminho(pontos, tam, false)} opacity={este ? 1 : 0.5} />}
            {este && linha && pontos.map((p, i) => (
              <g key={i} className="rv-foco__alca is-livre" transform={`translate(${p.x * tam} ${p.y * tam}) scale(${u})`} onPointerDown={(e) => pegar(e, f, "ponto", i)} {...gestos}>
                <circle r={12} fill="transparent" /><rect x={-4} y={-4} width={8} height={8} />
              </g>
            ))}
            {este && f.id !== SOMBRA_DO_FOCO && (
              <g className={`rv-foco__alca${f.formato === "cone" && !f.token ? " is-livre" : ""}`} role="slider" aria-label="Alcance da luz" aria-valuemin={1} aria-valuemax={RAIO_MAX} aria-valuenow={f.raio} data-testid="vtt-luz-alca"
                transform={`translate(${c.x * tam + ax} ${c.y * tam + ay}) scale(${u})`} onPointerDown={(e) => pegar(e, f, "alcance")} {...gestos}>
                <circle r={14} fill="transparent" /><rect x={-5} y={-5} width={10} height={10} transform="rotate(45)" />
                <foreignObject x={Math.cos(sentido) * fora - 22} y={Math.sin(sentido) * fora - 12} width={44} height={24} pointerEvents="none"><span className="rv-foco__metros">{f.raio} m</span></foreignObject>
              </g>
            )}
            {!f.token && (
              <g className="rv-foco__ponto" role="button" tabIndex={0} aria-label={`Foco de luz, raio ${f.raio} m`} aria-pressed={este} transform={`translate(${c.x * tam} ${c.y * tam}) scale(${u})`}
                onPointerDown={(e) => pegar(e, f, "mover")} {...gestos} onKeyDown={(e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); setEscolha({ tipo: "foco", id: f.id }); }}>
                <circle r={16} fill="transparent" />
                <rect className="rv-foco__aro" x={-9.5} y={-9.5} width={19} height={19} transform="rotate(45)" />
                <rect className="rv-foco__miolo" x={-4.5} y={-4.5} width={9} height={9} transform="rotate(45)" />
              </g>
            )}
          </g>
        );
      })}
      {alvoSobre && <circle className="rv-foco__token" cx={alvoSobre.centro.x * tam} cy={alvoSobre.centro.y * tam} r={alvoSobre.raio * tam + 3 * u} />}
      {colocar && (
        <rect className="rv-foco__captura" data-testid="vtt-luz-colocar" x={caixa.x} y={caixa.y} width={caixa.l} height={caixa.a} fill="transparent"
          onPointerDown={(e) => { if (e.button === 0) e.stopPropagation(); }} onPointerMove={ensaiar} onPointerLeave={largarEnsaio} onClick={clicarNoMapa} />
      )}
    </g>
  );
}
const ROTULO = { mover: "mover o foco", alcance: "alcance do foco", ponto: "traço do foco" } as const;
const circulo = (r: number) => `M${r} 0A${r} ${r} 0 1 1 ${-r} 0A${r} ${r} 0 1 1 ${r} 0Z`;
const setor = (r: number, a: number, abre: number) =>
  `M0 0L${r * Math.cos(a - abre / 2)} ${r * Math.sin(a - abre / 2)}A${r} ${r} 0 ${abre > Math.PI ? 1 : 0} 1 ${r * Math.cos(a + abre / 2)} ${r * Math.sin(a + abre / 2)}Z`;
/** Para que lado sai a alça de uma linha: atravessada ao traço, no meio dele. */
function perpendicular(ps: readonly P[]): number {
  const a = noTraco(ps, 0.49), b = noTraco(ps, 0.51);
  return Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
}
function distanciaDoTraco(ps: readonly P[], p: P): number {
  let menor = Infinity;
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1], dx = ps[i].x - a.x, dy = ps[i].y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    menor = Math.min(menor, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y));
  }
  return menor;
}
/** O contorno do alcance de um traço: o traço engrossado, com o miolo recortado. */
function AlcanceDaLinha({ id, d, r, u, caixa }: { id: string; d: string; r: number; u: number; caixa: { x: number; y: number; l: number; a: number } }) {
  const nome = `rv-foco-alcance-${id}`, traco = { d, fill: "none", strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return (
    <g pointerEvents="none" opacity={0.6}>
      <mask id={nome} maskUnits="userSpaceOnUse" x={caixa.x - 2 * r} y={caixa.y - 2 * r} width={caixa.l + 4 * r} height={caixa.a + 4 * r}>
        <path {...traco} stroke="#fff" strokeWidth={2 * r + 1.5 * u} /><path {...traco} stroke="#000" strokeWidth={2 * r - 1.5 * u} />
      </mask>
      <path {...traco} stroke="#00d4ff" strokeWidth={2 * r + 1.5 * u} mask={`url(#${nome})`} />
    </g>
  );
}
