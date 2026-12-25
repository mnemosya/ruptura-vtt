"use client";

/**
 * A malha na tela: fundo por nível, trilhas, espaços, peças, nomes e
 * avatares. Só desenha; quem trata os cliques é a janela em volta, pelos
 * atributos `data-peca` e `data-espaco`.
 */

import { Fragment, memo, useId, useMemo, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { azulejo, type CorDaDivisa, type DesenhoDaTrama, type MedidasTrama } from "../../dominio/tramaDesenho";
import type { Espaco } from "../../dominio/trama";
import { Hexagono, TokenDaRede, type Rosto } from "./pecas";
import type { CameraDaMalha } from "./useCameraDaMalha";

export interface AparenciaDaPeca { classe: string; icone: LucideIcon | null; rotulo: string }
export interface AvatarNaMalha { id: string; x: number; y: number; rosto: Rosto; pulsa?: boolean; passoMs?: number }

const TINTA: Record<CorDaDivisa, [string, number]> = { ativa: ["#ff8a1f", 0.85], transicao: ["#00d4ff", 0.6], aberta: ["#22d3aa", 0.38] };
const CORES = Object.keys(TINTA) as CorDaDivisa[];

export const RedeDesenhada = memo(function RedeDesenhada({ desenho: d, medidas, cam, parada, aparencia, nivelNovo, semFoco, avatares = [], children }: {
  desenho: DesenhoDaTrama; medidas: MedidasTrama; cam: CameraDaMalha;
  /** Sem deslizar: a câmera está na mão de alguém. */
  parada?: boolean;
  aparencia: (id: string) => AparenciaDaPeca;
  nivelNovo?: (c: Espaco) => boolean;
  /** Só leitura: nada recebe foco. */
  semFoco?: boolean;
  avatares?: readonly AvatarNaMalha[];
  children?: ReactNode;
}) {
  const uid = useId().replace(/[^\w-]/g, ""), u = (n: string) => `tm${uid}${n}`, az = useMemo(() => azulejo(medidas), [medidas]);
  const foco = semFoco ? -1 : undefined;
  return (
    <div className={`mun${parada ? " ar" : ""}`} style={{ transform: `translate(${cam.x.toFixed(1)}px, ${cam.y.toFixed(1)}px) scale(${cam.z.toFixed(4)})` }}>
      <svg className="fundo" width="2800" height="1800" viewBox="-1400 -900 2800 1800" aria-hidden="true">
        <defs>
          <pattern id={u("ponto")} width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="1.1" fill="#00d4ff" fillOpacity=".055" /></pattern>
          <pattern id={u("hex")} width={az.w} height={az.h} patternUnits="userSpaceOnUse"><path d={az.d} fill="none" stroke="#2f7389" strokeWidth="1" strokeOpacity=".34" /></pattern>
          <radialGradient id={u("halo")}><stop offset="0" stopColor="#134256" stopOpacity=".95" /><stop offset=".55" stopColor="#0d2f3f" stopOpacity=".62" /><stop offset="1" stopColor="#0a2230" stopOpacity="0" /></radialGradient>
          <radialGradient id={u("some")}><stop offset="0" stopColor="#fff" /><stop offset=".62" stopColor="#fff" stopOpacity=".75" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          {CORES.map((c) => (
            <Fragment key={c}>
              <linearGradient id={u(c + "s")} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={TINTA[c][0]} stopOpacity="0" /><stop offset="1" stopColor={TINTA[c][0]} stopOpacity={TINTA[c][1]} /></linearGradient>
              <linearGradient id={u(c + "d")} x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={TINTA[c][0]} stopOpacity="0" /><stop offset="1" stopColor={TINTA[c][0]} stopOpacity={TINTA[c][1]} /></linearGradient>
            </Fragment>
          ))}
          <mask id={u("onde")} maskUnits="userSpaceOnUse" x="-6000" y="-4000" width="12000" height="8000">
            {d.niveis.map((n) => <ellipse key={n.chave} cx={n.x} cy={n.y} rx={n.rx} ry={n.ry} fill={`url(#${u("some")})`} />)}
          </mask>
        </defs>
        <rect className="pts" x="-6006" y="-4004" width="12012" height="8008" fill={`url(#${u("ponto")})`} />
        {d.niveis.map((n) => <ellipse key={n.chave} cx={n.x} cy={n.y} rx={n.rx} ry={n.ry} fill={`url(#${u("halo")})`} />)}
        <rect className="hxf" x="-6000" y="-4000" width="12000" height="8000" fill={`url(#${u("hex")})`} />
        <rect x="-6000" y="-4000" width="12000" height="8000" fill={`url(#${u("hex")})`} mask={`url(#${u("onde")})`} />
        {d.divisas.map((m, i) => <rect key={i} x={m.x} y={m.y} width="2" height={Math.max(0, m.h)} fill={`url(#${u(m.cor + (m.sobe ? "s" : "d"))})`} />)}
        {d.conexoes.map((l) => <path key={l} className="cnx" d={l} />)}
        {d.linhas.map((l) => <path key={l} className="tl" d={l} />)}
        {d.rota && <path className="tl r" d={d.rota} />}
      </svg>
      {d.niveis.map((n) => <span key={n.chave} className={`nv${nivelNovo?.(n.c) ? " novo" : ""}`} style={{ left: n.tx, top: n.ty }}>Nível {n.n}</span>)}
      {d.espacos.map((c) => (
        <button key={c.k} type="button" tabIndex={foco} className={`rv-mt-tm u esp${c.naRota ? " r" : ""}`} style={{ left: c.x, top: c.y }} data-espaco={c.k} aria-label="Espaço">
          <svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,2 43,13 43,35 24,46 5,35 5,13" /></svg>
        </button>
      ))}
      {d.pecas.map((p) => {
        const a = aparencia(p.id), Icone = a.icone;
        return (
          <button key={p.id} type="button" tabIndex={foco} className={`rv-mt-tm u elo ${a.classe}`} style={{ left: p.x, top: p.y }} data-peca={p.id} aria-label={a.rotulo}>
            <Hexagono />{Icone && <Icone size={25} strokeWidth={1.7} aria-hidden />}
          </button>
        );
      })}
      {d.nomes.map((n) => (
        <div key={n.id} className={`rot${n.emCima ? " cima" : ""}`} style={{ left: n.x, top: n.y }}><b>{n.nome}</b><small className={n.cor}>{n.sub}</small></div>
      ))}
      {children}
      {avatares.map((t) => (
        <div key={t.id} className="ava" style={{ left: t.x, top: t.y, ["--pt" as string]: `${t.passoMs ?? 60}ms` }} data-avatar={t.id} aria-label={t.rosto.nome}>
          {t.pulsa && <svg viewBox="-30 -30 60 60" aria-hidden="true"><circle className="pulso" r="21" /></svg>}
          <TokenDaRede rosto={t.rosto} />
        </div>
      ))}
    </div>
  );
});
