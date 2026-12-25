"use client";

/**
 * O arrasto na cena SEM GRADE: a linha por onde o token vai, o espaço que
 * ele ocupa onde a mão está e os metros percorridos.
 *
 * Muda a cada quadro, então guarda o próprio estado: arrastar redesenha só
 * isto, nunca o mapa inteiro.
 */

import { useImperativeHandle, useState, type Ref } from "react";
import { hexParaPixel } from "@/lib/vtt/hex";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { Medicao } from "../dominio/movimento";
import { formatarMetros } from "../dominio/paredes";
import { type Corpo, textoDaMedida } from "../dominio/semGrade";
import { useReservar } from "../combate/reserva";
import { EtiquetaNoMapa, LinhaDoCaminho, LugarDeChegada, corDaChegada, type PlanoDoArrasto } from "../combate/Deslocamento";

export interface QuadroDoArrasto {
  medida: Medicao;
  corpos: readonly Corpo[];
  ocupado: boolean;
  /** O que segura o token, já escrito ("Parede no caminho"). */
  obstaculo: string | null;
}
export interface AlcaArrastoLivre { desenhar(q: QuadroDoArrasto | null): void }

const COR = "#22d3aa", COR_OCUPADO = "#ff5f74", COR_BLOQUEIO = "#ff9d4d";

export function ArrastoLivre({ ref, tam, zoom, custo }: {
  ref: Ref<AlcaArrastoLivre>; tam: number; zoom: number;
  /** Combate novo: quanto custa em PA andar tantos metros. */
  custo?: (metros: number) => PlanoDoArrasto | null;
}) {
  const [q, setQ] = useState<QuadroDoArrasto | null>(null);
  useImperativeHandle(ref, () => ({ desenhar: setQ }), []);
  const plano = q ? custo?.(q.medida.custo) ?? null : null;
  useReservar(plano?.id, plano?.pa ?? 0);
  if (!q) return null;

  const px = (p: PontoAxial) => hexParaPixel(p, tam);
  const { segmentos } = q.medida.rota;
  const cor = q.ocupado ? COR_OCUPADO : COR;
  const lider = q.corpos[0];
  const topo = px(lider.centro);
  const raio = lider.raio * Math.sqrt(3) * tam;
  const distancia = formatarMetros(q.medida.metros);
  const metro = Math.sqrt(3) * tam;
  const linha = plano && segmentos.length > 0 ? [segmentos[0].de, ...segmentos.map((s) => s.para)].map(px) : null;
  let soma = 0;
  return (
    <g pointerEvents="none">
      {plano && linha && (
        <LinhaDoCaminho pontos={linha} acumulado={[0, ...segmentos.map((s) => (soma += s.custo))]} ateAndar={plano.ateAndar} />
      )}
      {!plano && segmentos.map((s, i) => {
        const a = px(s.de), b = px(s.para);
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={s.invalido ? COR_BLOQUEIO : COR}
          strokeWidth={s.invalido ? 3.5 : 2.5} strokeDasharray={s.invalido ? "3 3" : "6 4"} strokeLinecap="round" opacity={0.85} />;
      })}
      <g className="rv-destino-arrasto" data-testid="vtt-destino-arrasto">
        {q.corpos.map((c, i) => {
          const p = px(c.centro);
          if (plano) return <LugarDeChegada key={i} x={p.x} y={p.y} raio={c.raio} metro={metro} cor={q.ocupado ? COR_OCUPADO : corDaChegada(plano, q.medida.custo)} />;
          return <circle key={i} cx={p.x} cy={p.y} r={c.raio * Math.sqrt(3) * tam} fill={cor} fillOpacity={0.2} stroke={cor} strokeWidth={2} />;
        })}
      </g>
      {plano && linha && Math.round(q.medida.metros) > 0 ? (
        <EtiquetaNoMapa pontos={linha} metro={metro} zoom={zoom} metros={q.medida.metros} custo={q.medida.custo} plano={plano}
          obstaculo={q.obstaculo ?? (q.ocupado ? "Espaço ocupado" : q.medida.atravessaBloqueio ? "Caminho bloqueado" : null)} />
      ) : <g className="rv-rotulo-arrasto" data-testid="vtt-rotulo-arrasto" transform={`translate(${topo.x} ${topo.y - raio - 4}) scale(${1 / zoom})`}>
        <foreignObject x={-200} y={-38} width={400} height={40} overflow="visible">
          <div className="rv-mt rv-mt-naTela is-centro">
            <span className={`rv-mt-medida${q.obstaculo || q.ocupado ? " is-ocupado" : q.medida.atravessaBloqueio ? " is-ambar" : ""}`}>
              {q.obstaculo ? <>{distancia} · <b>{q.obstaculo}</b></>
                : q.ocupado ? <>{distancia} · <b>Espaço ocupado</b></>
                : q.medida.atravessaBloqueio ? <>{distancia} · <b>Caminho bloqueado</b></>
                : textoDaMedida(q.medida.metros, q.medida.custo)}
            </span>
          </div>
        </foreignObject>
      </g>}
    </g>
  );
}
