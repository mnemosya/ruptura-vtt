"use client";

import { FRACAO_CRITICA } from "@/lib/character/vitais";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { gatilhoMenuHud, type AncoraMenuHud } from "../hud/MenuContextoHud";
import { MenuDoVital } from "./MenusDaAba";
import "./vitais.css";

/* Geometria do traço (viewBox 426×50, linha de base em y=29). */
const W = 426, Y = 29;
const rnd = (i: number) => { const z = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return z - Math.floor(z); };
const FORMA: Record<"pe" | "mana", (x: number) => number> = {
  pe: (x) => Math.sin(x * 0.33) * 1.1 + Math.sin(x * 0.12) * 0.9 + Math.sin(x * 0.71) * 0.5,
  mana: (x) => Math.sin(x * 0.085) * 2.6 * (0.75 + 0.25 * Math.sin(x * 0.02)),
};
const onda = (f: (x: number) => number, k: number) => {
  const p: string[] = [];
  for (let x = 4; x <= W - 4; x += 1.5) p.push((p.length ? "L" : "M") + x.toFixed(1) + "," + (Y - f(x) * k).toFixed(2));
  return p.join(" ");
};
/** ECG: onda P, QRS e T; a respiração acelera e desacelera o ritmo e às vezes entra uma batida precoce. */
function ecg(rr: number, baixo: boolean, critico: boolean) {
  const P = rr >= 0.5 ? 74 : critico ? 46 : 60, hrv = critico ? 0.32 : baixo ? 0.22 : 0.18;
  const g = (t: number, c: number, sl: number, sr: number, amp: number) => { const s2 = t < c ? sl : sr; return amp * Math.exp(-((t - c) * (t - c)) / (2 * s2 * s2)); };
  const bats: { R: number; a: number; ta: number; pa: number; w: number; per: number }[] = [];
  const ect = critico ? 0.3 : baixo ? 0.16 : 0.1;
  for (let x = -30, i = 0; x < W + 30; i++) {
    const resp = Math.sin(i * 0.95 + 0.7), precoce = i > 0 && rnd(i + 211) < ect;
    let per = P * (1 + 0.24 * resp + hrv * (rnd(i) * 2 - 1));
    if (precoce) per *= 0.68;
    bats.push({
      R: x + per * 0.42,
      a: (critico ? 0.82 : 1) * (1 + 0.2 * Math.sin(i * 0.95 + 2.2) + 0.14 * (rnd(i + 31) * 2 - 1)) * (precoce ? 1.18 : 1),
      ta: precoce ? -1.3 : 1 + 0.35 * (rnd(i + 57) * 2 - 1), pa: precoce ? 0 : 1 + 0.4 * (rnd(i + 83) * 2 - 1), w: precoce ? 1.9 : 1 + 0.18 * (rnd(i + 101) * 2 - 1), per,
    });
    x += per;
  }
  const f = (x: number) => {
    let y = 0.8 * Math.sin(x * 0.009 + 1.3) + 0.35 * Math.sin(x * 0.031 + 0.4) + 0.12 * Math.sin(x * 0.19);
    for (const b of bats) {
      const t = x - b.R;
      if (t < -24 || t > 30) continue;
      const qt = 13 + 0.1 * b.per;
      y += b.a * (g(t, -11.5, 2.4, 2.4, 1.1 * b.pa) + g(t, -2.1 * b.w, 0.8, 0.8, -1.1) + g(t, 0, 0.95 * b.w, 0.9 * b.w, 11) + g(t, 2.2 * b.w, 0.9, 1.3, -2.8) + g(t, qt, 4.2, 3.1, 2.1 * b.ta));
    }
    return y;
  };
  const pts: string[] = [];
  for (let x = 4; x <= W - 4; x += 0.5) pts.push((pts.length ? "L" : "M") + x.toFixed(1) + "," + (Y - f(x)).toFixed(2));
  return pts.join(" ");
}
const pc = (x: number) => +((x / W) * 100).toFixed(2);
const halo = (cor: string, p: number) => `color-mix(in srgb, ${cor} ${p}%, transparent)`;

export type CanalVital = {
  id: "pv" | "pe" | "mana";
  sigla: string;
  cod: string;
  cor: string;
  atual: number;
  max: number;
  /** Menor valor aceito (PE pode ir ao negativo). */
  piso: number;
  /** PV ou Mana temporária: some antes do recurso. */
  temporario?: number;
  /** PV e PE avisam BAIXO/CRÍTICO; Mana não. */
  avisa: boolean;
};

type Pulso = { de: number; d: number; txt: string; n: number };

function Canal({ c, editavel, compacta, onDefinir, onMenu }: { c: CanalVital; editavel: boolean; compacta?: boolean; onDefinir: (v: number) => void; onMenu: (ancora: AncoraMenuHud) => void }) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [arrasto, setArrasto] = useState<{ de: number; valor: number } | null>(null);
  const [pulso, setPulso] = useState<Pulso | null>(null);
  const [solto, setSolto] = useState(false);
  const contador = useRef(0);
  const anterior = useRef(c.atual);
  const silencioso = useRef(false);

  // Mudou de fora (dano, gasto, cura, ou o próprio + −): a reação conta a diferença.
  useEffect(() => {
    const de = anterior.current;
    anterior.current = c.atual;
    if (de === c.atual) return;
    if (silencioso.current) {
      silencioso.current = false;
      setSolto(true);
      const t = setTimeout(() => setSolto(false), 600);
      return () => clearTimeout(t);
    }
    const d = c.atual - de;
    contador.current += 1;
    setPulso({ de, d, txt: d > 0 ? `+${d}` : `−${Math.abs(d)}`, n: contador.current });
    const t = setTimeout(() => setPulso(null), 1000);
    return () => clearTimeout(t);
  }, [c.atual]);

  const atual = arrasto ? arrasto.valor : c.atual;
  const deficit = atual < 0;
  const r = c.max > 0 ? atual / c.max : 0, rr = Math.max(0, r), fimX = 4 + (W - 8) * Math.min(1, rr);
  const baixo = c.avisa && (deficit || r < 0.5), critico = c.avisa && (deficit || r <= FRACAO_CRITICA);
  const prof = deficit && c.piso < 0 ? Math.min(1, Math.abs(atual) / Math.abs(c.piso)) : 0;
  const estado = deficit ? "DÉFICIT" : critico ? "CRÍTICO" : "BAIXO";
  const par = pulso && pulso.n % 2 === 0 ? "A" : "B";
  const tipo = !pulso ? "" : pulso.d > 0 ? "cura" : c.id === "mana" ? "gasto" : "dano";
  const fx = (v: number) => 4 + (W - 8) * Math.max(0, Math.min(1, v / c.max));
  const de = pulso ? fx(pulso.de) : fimX, a = Math.min(de, fimX), w = Math.max(0.1, Math.abs(de - fimX));
  const intens = pulso ? Math.max(0.25, Math.min(1, (Math.abs(pulso.d) / c.max) * 2.5)) : 0;
  const estadoDe = pulso ? (pulso.de < 0 ? "DÉFICIT" : c.avisa && pulso.de / c.max <= 0.2 ? "CRÍTICO" : c.avisa && pulso.de / c.max < 0.5 ? "BAIXO" : "") : "";
  const fxCor = tipo === "dano" && c.id === "pv" ? "var(--hx-perigo)" : c.cor;
  const pcls = "fx" + (tipo ? ` ${tipo} p${par}` : "");
  const d = c.id === "pv" ? ecg(rr, baixo, critico) : onda(FORMA[c.id], critico ? 2 : 1);
  const fimP = pc(fimX), segP = pc(a), segWP = pc(w);
  const regua = Array.from({ length: 9 }, (_, k) => { const x = 4 + ((W - 8) * (k + 1)) / 10; return { x: pc(x), h: k === 4 ? 7 : 4, c: x <= fimX ? halo(c.cor, 55) : "var(--pf-regua-off)" }; });
  const classeNum = pulso ? (tipo === "dano" ? `treme${par}` : "pf-mudou") : solto ? "pf-mudou" : "";

  const definir = (v: number) => onDefinir(Math.max(c.piso, Math.min(c.max, Math.round(v))));
  const valorEm = (e: PointerEvent<HTMLDivElement>) => {
    const g = ((e.currentTarget as HTMLElement).closest(".pf-vgraf") as HTMLElement).getBoundingClientRect();
    const x = ((e.clientX - g.left) / g.width) * W;
    return Math.max(0, Math.min(c.max, Math.round(((x - 4) / (W - 8)) * c.max)));
  };
  const aoTeclar = (e: KeyboardEvent) => {
    const passo = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, number>)[e.key];
    if (!passo || !editavel) return;
    e.preventDefault();
    definir(c.atual + passo * (e.shiftKey ? 5 : 1));
  };
  const gravarRascunho = () => {
    const n = Number.parseInt(rascunho ?? "", 10);
    setRascunho(null);
    if (!Number.isNaN(n) && n !== c.atual) definir(n);
  };

  const gatilho = gatilhoMenuHud<HTMLDivElement>(onMenu);
  return (
    <div className="pf-vrow" {...(editavel && rascunho == null ? gatilho : null)} data-arrastando={arrasto ? "" : undefined} data-ro={editavel ? undefined : ""}
      style={{ "--vc": c.cor, gridTemplateColumns: compacta
        ? (editavel ? "50px minmax(0, 1fr) 64px 32px" : "50px minmax(0, 1fr) 80px")
        : (editavel ? "62px minmax(0, 1fr) 64px 22px" : "62px minmax(0, 1fr) 86px") } as CSSProperties}>
      <div className="pf-vlab"><b>{c.sigla}</b><small data-alerta={baixo ? "" : undefined}>{(r * 100).toFixed(1)}%</small></div>
      <div className="pf-vgraf" role="progressbar" aria-label={c.sigla} aria-valuenow={atual} aria-valuemin={c.piso} aria-valuemax={c.max} style={{ "--i": intens.toFixed(2) } as CSSProperties}
        onPointerDown={(e) => {
            // Ctrl+clique no Mac é botão direito: abre o menu, não puxa a barra.
            if (!editavel || e.ctrlKey || (e.button !== undefined && e.button !== 0)) return;
            e.preventDefault();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura, segue */ }
            setPulso(null);
            setRascunho(null);
            // Clicar em qualquer ponto do gráfico leva a alça até ali e já começa a arrastar.
            setArrasto({ de: c.atual, valor: valorEm(e) });
          }}
          onPointerMove={(e) => { if (!arrasto) return; const n = valorEm(e); if (n !== arrasto.valor) setArrasto({ ...arrasto, valor: n }); }}
          onPointerUp={() => {
            if (!arrasto) return;
            const { de: inicio, valor } = arrasto;
            setArrasto(null);
            if (valor !== inicio) { silencioso.current = true; definir(valor); }
          }}
          onPointerCancel={() => setArrasto(null)}>
        <span className="pf-vcod">{c.cod}</span>
        {baixo && <span key={pulso?.n} className={`pf-vest${pulso && estado !== estadoDe ? ` entra${par}` : ""}`}>{estado}</span>}
        <div className="pf-varea" style={{ width: `${fimP}%`, background: `linear-gradient(90deg, transparent, ${halo(c.cor, baixo ? 22 : 14)})`, borderRightColor: atual > 0 ? halo(c.cor, 70) : "transparent" }} />
        <div className="pf-vperda" style={{ left: `${deficit ? 0 : fimP}%`, display: deficit || rr < 1 ? "block" : "none", background: `repeating-linear-gradient(-45deg, ${halo(c.cor, deficit ? Math.round(14 + 20 * prof) : 7)} 0 2px, transparent 2px 8px)` }} />
        <svg className="pf-vfant" viewBox="0 0 426 50" preserveAspectRatio="none" aria-hidden="true">
          <line x1="4" y1="29" x2="422" y2="29" style={{ stroke: c.cor }} strokeWidth="1" strokeOpacity="0.62" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="pf-vapaga" style={{ left: `${deficit ? 0 : fimP}%`, display: deficit || rr < 1 ? "block" : "none" }} />
        <span className="pf-vregua">{regua.map((g, k) => <i key={k} style={{ left: `${g.x}%`, height: g.h, background: g.c }} />)}<b>50</b></span>
        <div key={`fx${pulso?.n ?? 0}`} className={`${pcls} pf-vfx`} style={{ "--k": fxCor } as CSSProperties}><i className="pf-faixa" style={{ left: `${segP}%`, width: `${segWP}%` }} /></div>
        <div className="pf-revela" style={{ width: `${fimP}%` }}>
          <svg viewBox="0 0 426 50" preserveAspectRatio="none" aria-hidden="true">
            <path d={d} fill="none" style={{ stroke: c.cor }} strokeWidth="5" strokeOpacity="0.08" vectorEffect="non-scaling-stroke" />
            <path d={d} fill="none" style={{ stroke: c.cor }} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div key={`sw${pulso?.n ?? 0}`} className={`${pcls} pf-segw`} style={{ "--k": fxCor, left: `${segP}%`, width: `${segWP}%` } as CSSProperties}>
          <svg viewBox="0 0 426 50" preserveAspectRatio="none" aria-hidden="true" style={{ marginLeft: `calc(${segP} * -1cqw)` }}>
            <path className="pf-seg" d={d} fill="none" stroke="var(--pf-brilho)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div className="pf-cab-g" role="slider" tabIndex={editavel ? 0 : -1} aria-label={`Arrastar para mudar ${c.sigla}`} aria-valuenow={atual} aria-valuemin={0} aria-valuemax={c.max}
          style={{ left: `calc(${fimP}% - 10px)` }}
          onKeyDown={aoTeclar}>
          <svg width="20" height="50" viewBox="-10 0 20 50" aria-hidden="true">
            <g key={`g${pulso?.n ?? 0}`} className={pcls} style={{ "--k": fxCor } as CSSProperties}>
              <circle className="pf-anel" cx="0" cy="29" r="4" fill="none" style={{ stroke: c.cor }} strokeWidth="1.2" />
              <rect className="pf-aro" x="-6.5" y="22.5" width="13" height="13" fill="none" style={{ stroke: c.cor }} strokeWidth="1" />
              <rect className="pf-los" x="-3.5" y="25.5" width="7" height="7" style={{ fill: c.cor }} />
            </g>
          </svg>
        </div>
        <span key={`s${pulso?.n ?? 0}`} className={`pf-sobe${pulso ? ` on s${par}` : ""}`} style={{ left: `${fimP}%`, color: tipo === "dano" && c.id === "pv" ? "var(--pf-dano)" : c.cor }}>{pulso?.txt}</span>
      </div>
      <div className="pf-vnum">
        {rascunho != null ? (
          <input className="pf-vin" aria-label={`${c.sigla} atual`} inputMode="numeric" autoFocus value={rascunho}
            onChange={(e) => setRascunho(e.target.value.replace(/[^0-9-]/g, ""))}
            onKeyDown={(e) => {
              // A tecla fica com o campo: Enter grava, Esc cancela; nenhuma das duas chega à janela.
              if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); e.currentTarget.blur(); }
              if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setRascunho(null); }
            }}
            onBlur={gravarRascunho} />
        ) : (
          <button type="button" aria-label={`Editar ${c.sigla}`} disabled={!editavel} onClick={() => setRascunho(String(c.atual))} style={{ cursor: editavel ? "text" : "default" }}>
            <b key={`n${pulso?.n ?? 0}${solto ? "s" : ""}`} className={classeNum}>{atual}</b><small>/{c.max}</small>
          </button>
        )}
      </div>
      {editavel && (
        <span className="pf-vpm">
          <button type="button" aria-label={`Aumentar ${c.sigla}`} aria-disabled={c.atual >= c.max} onClick={() => definir(c.atual + 1)}><Plus size={10} strokeWidth={2.5} /></button>
          <button type="button" aria-label={`Diminuir ${c.sigla}`} aria-disabled={c.atual <= c.piso} onClick={() => definir(c.atual - 1)}><Minus size={10} strokeWidth={2.5} /></button>
        </span>
      )}
    </div>
  );
}

/** Os três canais (PV, PE, Mana). */
export function MonitorVitais({ canais, editavel, compacta, onDefinir }: { canais: CanalVital[]; editavel: boolean; compacta?: boolean; onDefinir: (id: CanalVital["id"], valor: number, temporario?: number) => void }) {
  const [menu, setMenu] = useState<{ id: CanalVital["id"]; ancora: AncoraMenuHud } | null>(null);
  const doMenu = menu && canais.find((c) => c.id === menu.id);
  return (
    <div className="pf-vitais">
      {canais.map((c) => <Canal key={c.id} c={c} editavel={editavel} compacta={compacta} onDefinir={(v) => onDefinir(c.id, v)} onMenu={(ancora) => setMenu({ id: c.id, ancora })} />)}
      {menu && doMenu && <MenuDoVital key={menu.id} canal={doMenu} ancora={menu.ancora} onFechar={() => setMenu(null)} onDefinir={(v, temporario) => onDefinir(menu.id, v, temporario)} />}
    </div>
  );
}
