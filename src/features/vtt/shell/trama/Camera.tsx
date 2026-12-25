"use client";

/** A câmera ligada a um Nó: o cone no mapa, o gesto de apontar e a imagem dela na janela de controle. */

import { useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Cctv } from "lucide-react";
import type { PontoDoMapa } from "../../dominio/trama";
import { coneDaCamera, CONE_CAMERA, direcaoPara } from "../../dominio/tramaNoMapa";
import { paraAxial, paraMundo, type Segmento } from "../../dominio/visao";
import { EscolherPonto, Pino } from "./NoMapa";

type P = { x: number; y: number };
type NaTela = (p: PontoDoMapa) => P | null;
type ParaHex = (x: number, y: number) => PontoDoMapa | null;
const pontos = (l: readonly (P | null)[]) => l.filter((p): p is P => !!p).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
/** Para onde a câmera está virada, sem parar em parede nenhuma: não entrega o que há do outro lado. */
const leque = (c: P, dir: number, raio: number) => [c, ...Array.from({ length: 15 }, (_, i) => { const t = ((dir - CONE_CAMERA / 2 + (CONE_CAMERA * i) / 14) * Math.PI) / 180; return { x: c.x + raio * Math.cos(t), y: c.y + raio * Math.sin(t) }; })];

export function ConeNoMapa({ p, dir, segmentos, naTela, livre }: { p: PontoDoMapa; dir: number; segmentos: readonly Segmento[]; naTela: NaTela; livre?: boolean }) {
  const cone = useMemo(() => (livre ? leque(paraMundo(p), dir, 6 * Math.sqrt(3)) : coneDaCamera(paraMundo(p), dir, segmentos)).map(paraAxial), [p, dir, segmentos, livre]);
  return <svg className="cone" aria-hidden="true"><polygon points={pontos(cone.map(naTela))} /></svg>;
}

/** Escolhe a direção com o ponteiro; o clique confirma, Esc ou o botão direito cancela. */
export function ApontarNoMapa({ p, dir, segmentos, naTela, paraHex, livre, onApontar, onCancelar }: {
  p: PontoDoMapa; dir: number; segmentos: readonly Segmento[]; naTela: NaTela; paraHex: ParaHex; livre?: boolean; onApontar: (dir: number) => void; onCancelar: () => void;
}) {
  const [mira, setMira] = useState(dir), em = naTela(p), para = (h: PontoDoMapa) => direcaoPara(paraMundo(p), paraMundo(h));
  return (
    <>
      <ConeNoMapa p={p} dir={mira} segmentos={segmentos} naTela={naTela} livre={livre} />
      {em && <Pino em={em} icone={Cctv} nome="Câmera" className="vv" tabIndex={-1} style={{ left: em.x, top: em.y, pointerEvents: "none" }} />}
      <EscolherPonto naTela={naTela} paraHex={paraHex} onSobre={(h) => setMira(para(h))} onEscolher={(h) => onApontar(para(h))} onCancelar={onCancelar} />
    </>
  );
}

/** A câmera que o narrador está ligando: arrastar o pino leva, arrastar a ponta vira, clicar tira. */
export function CameraDoNarrador({ p, dir, segmentos, naTela, paraHex, mexe, onMudar, onTirar }: {
  p: PontoDoMapa; dir: number; segmentos: readonly Segmento[]; naTela: NaTela; paraHex: ParaHex; mexe: boolean; onMudar: (m: { p?: PontoDoMapa; dir?: number }) => void; onTirar: () => void;
}) {
  const [novo, setNovo] = useState<{ p: PontoDoMapa; dir: number } | null>(null), mao = useRef<{ x: number; y: number; moveu: boolean; vira: boolean } | null>(null), engolir = useRef(false);
  const v = novo ?? { p, dir }, em = naTela(v.p), c = paraMundo(v.p), t = (v.dir * Math.PI) / 180, ponta = naTela(paraAxial({ x: c.x + 5 * Math.cos(t), y: c.y + 5 * Math.sin(t) }));
  if (!em || !ponta) return null;
  const gesto = (vira: boolean) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => { e.stopPropagation(); engolir.current = false; if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); mao.current = { x: e.clientX, y: e.clientY, moveu: false, vira }; },
    onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => {
      const m = mao.current;
      if (!m || (!m.moveu && Math.hypot(e.clientX - m.x, e.clientY - m.y) < 5)) return;
      m.moveu = true;
      const h = paraHex(e.clientX, e.clientY);
      if (h) setNovo(m.vira ? { p: v.p, dir: direcaoPara(c, paraMundo(h)) } : { p: { q: h.q, r: h.r }, dir: v.dir });
    },
    onPointerUp: () => { const m = mao.current; mao.current = null; if (!m?.moveu) return; engolir.current = true; if (novo) onMudar(m.vira ? { dir: novo.dir } : { p: novo.p }); setNovo(null); },
    onPointerCancel: () => { mao.current = null; setNovo(null); },
  });
  return (
    <>
      <ConeNoMapa p={v.p} dir={v.dir} segmentos={segmentos} naTela={naTela} />
      <Pino em={em} icone={Cctv} nome="Câmera" className="vv" data-coisa="camera" {...(mexe ? gesto(false) : {})} style={{ left: em.x, top: em.y, pointerEvents: mexe ? undefined : "none" }}
        onClick={() => { if (engolir.current) { engolir.current = false; return; } onTirar(); }} />
      {mexe && <button type="button" className="rv-mt-tm u vira" aria-label="Virar a câmera" style={{ left: ponta.x, top: ponta.y }} {...gesto(true)} />}
    </>
  );
}

const W = 438, H = 244, FOLGA = 14;
/** A imagem é o próprio mapa, recortado no que a câmera filma. Com `mirando`, o ponteiro escolhe para onde virar. */
export function Monitor({ p, dir, segmentos, tam, mirando, onApontar }: { p: PontoDoMapa; dir: number; segmentos: readonly Segmento[]; tam: number; mirando: boolean; onApontar: (dir: number) => void }) {
  const id = useId(), [mira, setMira] = useState<number | null>(null), svg = useRef<SVGSVGElement>(null);
  const { c, cone, vb, k } = useMemo(() => {
    const m = paraMundo(p), noMapa = (q: P) => ({ x: q.x * tam, y: q.y * tam }), c = noMapa(m), tudo = coneDaCamera(m, 0, segmentos, 360).map(noMapa);
    const xs = tudo.map((q) => q.x), ys = tudo.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // A imagem não muda de tamanho quando a câmera vira.
    const k = Math.min((W - 2 * FOLGA) / Math.max(1, x1 - x0), (H - 2 * FOLGA) / Math.max(1, y1 - y0), 14 / tam);
    return { c, k, cone: coneDaCamera(m, dir, segmentos).map(noMapa), vb: { x: (x0 + x1) / 2 - W / 2 / k, y: (y0 + y1) / 2 - H / 2 / k } };
  }, [p, dir, segmentos, tam]);
  const para = (e: { clientX: number; clientY: number }) => { const r = svg.current!.getBoundingClientRect(); return direcaoPara(c, { x: vb.x + (e.clientX - r.left) / k, y: vb.y + (e.clientY - r.top) / k }); };
  return (
    <div className={`monit${mirando ? " mira" : ""}`} data-testid="trama-monitor" onPointerMove={mirando ? (e) => setMira(para(e)) : undefined} onPointerLeave={() => setMira(null)} onClick={mirando ? (e) => { setMira(null); onApontar(para(e)); } : undefined}>
      <svg ref={svg} width={W} height={H} viewBox={`${vb.x} ${vb.y} ${W / k} ${H / k}`} aria-hidden="true">
        <clipPath id={id}><polygon points={pontos(cone)} /></clipPath>
        <g clipPath={`url(#${id})`}><use href="#rv-mapa-mundo" /></g>
        <polygon className="bo" points={pontos(cone)} />
        {mirando && mira !== null && <polygon className="lq" points={pontos(leque(c, mira, 6 * Math.sqrt(3) * tam))} />}
      </svg>
      {mirando && <span className="leg">Clique para apontar</span>}
    </div>
  );
}
