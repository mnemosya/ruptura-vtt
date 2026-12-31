"use client";

/**
 * O que a tela de quem joga sente pelo próprio personagem: o clarão do
 * golpe, a borda pulsando com PV críticos ou PE em déficit, e a imagem
 * que se desfaz no Colapso. Fica por baixo dos controles.
 */

import { useEffect, useRef, useState } from "react";
import { espelhoDaFicha } from "./estado";
import { pvCriticos, useAteDepoisDoImpacto, useRecursosDoToken, useSegurado } from "./CartaoDeRecursos";
import "./dano.css";

const semErro = () => {};
type Golpe = { n: number; tipo: "pv" | "pe"; de: { x: number; y: number } | null };

export function DanoNaTela({ campaignId, tokenId, revisao, centro, deOndeVeio }: {
  campaignId: string; tokenId: string; revisao: number | string;
  /** O token na tela, em pixels do palco: o túnel do Colapso fecha em volta dele. */ centro: () => { x: number; y: number } | null;
  /** De que lado veio o último golpe, em pixels do palco. */ deOndeVeio?: () => { x: number; y: number } | null;
}) {
  const { dados } = useRecursosDoToken(campaignId, tokenId, revisao, semErro);
  const camada = useRef<HTMLDivElement>(null);
  // Coreografia: o clarão e a borda entram quando o golpe chega no mapa; o Colapso, no instante seguinte.
  const recursos = useSegurado(useAteDepoisDoImpacto(tokenId, "golpe"), dados?.resources), pv = recursos?.pv, pe = recursos?.pe, c = dados?.character;
  const queda = useSegurado(useAteDepoisDoImpacto(tokenId, "selo"), c ? espelhoDaFicha(c, pe?.max ?? 1).queda : null);
  const caiu = queda && !queda.fim ? (queda.dim === "mente" ? "delirando" : "morrendo") : null;
  const critico = !caiu && !!pv && pvCriticos(pv.atual, pv.max), deficit = !caiu && !!pe && pe.max > 0 && pe.atual <= 0;

  // O golpe: PV ou PE que caiu desde a última leitura deste token.
  const antes = useRef<{ id: string; pv?: number; pe?: number } | null>(null);
  const [golpe, setGolpe] = useState<Golpe | null>(null);
  const pvAtual = pv?.atual, peAtual = pe?.atual, lido = dados?.tokenId;
  useEffect(() => {
    if (!lido) return;
    const a = antes.current;
    antes.current = { id: lido, pv: pvAtual, pe: peAtual };
    if (!a || a.id !== lido) return;
    const tipo = a.pv != null && pvAtual != null && pvAtual < a.pv ? "pv" : a.pe != null && peAtual != null && peAtual < a.pe ? "pe" : null;
    if (tipo) setGolpe((g) => ({ n: (g?.n ?? 0) + 1, tipo, de: tipo === "pv" ? deOndeVeio?.() ?? null : null }));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `deOndeVeio` é lido na hora do golpe
  }, [lido, pvAtual, peAtual]);

  // A imagem do mapa: a cor some no Morrendo, o foco no Delirando.
  useEffect(() => {
    const palco = camada.current?.parentElement;
    if (!palco || !caiu) return;
    palco.dataset.dano = caiu;
    return () => { delete palco.dataset.dano; };
  }, [caiu]);

  const palco = camada.current?.parentElement?.getBoundingClientRect(), em = caiu === "morrendo" ? centro() : null;
  const tunel = palco && em ? { "--tx": `${((em.x - palco.left) / palco.width) * 100}%`, "--ty": `${((em.y - palco.top) / palco.height) * 100}%` } as React.CSSProperties : undefined;
  // O clarão pesa do lado de onde o golpe veio: um ponto na borda, na direção de quem atacou.
  const lado = (() => {
    const eu = golpe?.de && palco ? centro() : null;
    if (!golpe?.de || !palco || !eu) return undefined;
    const dx = golpe.de.x - eu.x, dy = golpe.de.y - eu.y, d = Math.hypot(dx, dy);
    if (d < 1) return undefined;
    const meio = { x: palco.width / 2, y: palco.height / 2 }, t = Math.min(dx ? meio.x / Math.abs(dx) : Infinity, dy ? meio.y / Math.abs(dy) : Infinity);
    return { "--gx": `${((meio.x + dx * t) / palco.width) * 100}%`, "--gy": `${((meio.y + dy * t) / palco.height) * 100}%`, "--ga": ".4" } as React.CSSProperties;
  })();

  return <CamadaDoDano ref={camada} tokenId={tokenId} caiu={caiu} critico={critico} deficit={deficit} golpe={golpe} tunel={tunel} lado={lado} />;
}

/** Só o desenho, sem ler nada: a página de estudo também usa. */
export function CamadaDoDano({ ref, tokenId, caiu, critico, deficit, golpe, tunel, lado }: {
  ref?: React.Ref<HTMLDivElement>; tokenId: string; caiu: "morrendo" | "delirando" | null; critico: boolean; deficit: boolean;
  golpe: { n: number; tipo: "pv" | "pe" } | null; tunel?: React.CSSProperties; lado?: React.CSSProperties;
}) {
  return (
    <>
    {/* Por baixo dos controles: o que mexe na imagem do mapa. */}
    <div ref={ref} className="cbt-dano" aria-hidden="true" data-testid="dano-na-tela" data-estado={caiu ?? (critico ? "critico" : deficit ? "deficit" : undefined)}>
      {caiu === "morrendo" && <div className="ent"><div className="tn" style={tunel} /></div>}
      {caiu === "delirando" && (
        <div className="ent">
          <div className="ff" />
          <svg width="0" height="0" style={{ position: "absolute" }}>
            <filter id="cbt-delirio" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feColorMatrix in="SourceGraphic" type="matrix" values=".545 0 0 0 0  0 .42 0 0 0  0 0 .949 0 0  0 0 0 .5 0" result="t1" />
              <feOffset in="t1" dx="10" dy="-4" result="g1">
                <animate attributeName="dx" values="10;-6;10" dur="5.8s" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" repeatCount="indefinite" />
                <animate attributeName="dy" values="-4;4;-4" dur="5.8s" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" repeatCount="indefinite" />
              </feOffset>
              <feColorMatrix in="SourceGraphic" type="matrix" values=".878 0 0 0 0  0 .271 0 0 0  0 0 .557 0 0  0 0 0 .34 0" result="t2" />
              <feOffset in="t2" dx="-9" dy="5" result="g2">
                <animate attributeName="dx" values="-9;7;-9" dur="7.4s" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" repeatCount="indefinite" />
                <animate attributeName="dy" values="5;-5;5" dur="7.4s" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1" repeatCount="indefinite" />
              </feOffset>
              <feBlend in="g1" in2="SourceGraphic" mode="screen" result="a" />
              <feBlend in="g2" in2="a" mode="screen" />
            </filter>
          </svg>
          {/* Quem delira não reconhece ninguém: o rosto dos outros se apaga. */}
          <style>{`.rv-palco[data-dano="delirando"] .rv-mapa .rv-token:not([data-token-id="${CSS.escape(tokenId)}"]) .rv-token-avatar{filter:blur(2.6px) saturate(.5) contrast(.9)}.rv-palco[data-dano="delirando"] .cbt .trs [data-testid="combate-placa-${CSS.escape(tokenId)}"] .tfc{filter:none}`}</style>
        </div>
      )}
    </div>
    {/* Por cima deles: a borda. Os fundos escuros dos controles cortariam a cor. */}
    <div className="cbt-dano cima" aria-hidden="true">
      {caiu === "morrendo" && <div className="ent"><div className="vm" /></div>}
      {caiu === "delirando" && <div className="ent"><div className="vd" /></div>}
      {critico && <div className="ent"><div className="vc" /></div>}
      {deficit && <div className="ent"><div className="vp" /></div>}
      {golpe && <div key={golpe.n} className={`gp ${golpe.tipo}`} style={lado} />}
    </div>
    </>
  );
}
