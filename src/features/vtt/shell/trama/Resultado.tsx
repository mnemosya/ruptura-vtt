"use client";

/** A faixa de cada ação de quem opera: o dado, o que aconteceu, ou a espera pelo narrador. */

import { useEffect, useRef, useState } from "react";
import { Undo2 } from "lucide-react";
import { NOME_PERICIA_TRAMA, passou, type TesteTramaV12 } from "@/lib/rulesetV12/trama";
import type { PedidoNaMesa, TramaDoJogador } from "../../acoes/tramaActions";
import { naoEspera, precisaDoNarrador, type EfeitoTrama } from "../../dominio/tramaSessao";
import { Botao, coresDaFaixa, Efeitos, faixaDe, ICONE_DA_ACAO } from "./pecas";

export interface ResultadoDaAcao { id: string; token: string; teste: TesteTramaV12 | null; efeitos: readonly EfeitoTrama[] }
const FICA_MS = 6500, DEMORA_MS = 1500;
const ehEntrada = (p: PedidoNaMesa) => p.acao === "conectar" || p.acao === "mergulho" || p.acao === "credencial";

/** O pedido em espera e o último resultado dos tokens que esta pessoa controla. */
export function useResultado(carregado: boolean, vistas: readonly TramaDoJogador[], pedidos: readonly PedidoNaMesa[], meus: ReadonlySet<string>) {
  const pedido = pedidos.find((p) => meus.has(p.token) && !naoEspera(p)) ?? null;
  const [res, setRes] = useState<ResultadoDaAcao | null>(null);
  const antes = useRef<{ ult: Map<string, string | null>; entrada: { p: PedidoNaMesa; det: number; alerta: boolean } | null } | null>(null);
  useEffect(() => {
    if (!carregado) { antes.current = null; return; }
    const ult = new Map<string, string | null>(), a = antes.current;
    let novo: ResultadoDaAcao | null = null;
    for (const v of vistas) for (const s of v.sessoes) {
      if (!meus.has(s.token)) continue;
      const ch = `${v.id}:${s.token}`;
      ult.set(ch, s.ult?.id ?? null);
      if (a && s.ult && a.ult.get(ch) !== s.ult.id && (s.ult.teste || s.ult.efeitos.length)) novo = { id: s.ult.id, token: s.token, teste: s.ult.teste, efeitos: s.ult.efeitos };
    }
    // Uma entrada que falhou não deixa Sessão: o que se vê é a Detecção que ela somou.
    const e = a?.entrada;
    if (e && !pedidos.some((p) => p.id === e.p.id) && !passou(e.p.teste)) {
      const v = vistas.find((x) => x.id === e.p.trama), q = v ? v.det - e.det : 0;
      if (v && (q > 0 || v.alerta !== e.alerta)) novo = { id: e.p.id, token: e.p.token, teste: e.p.teste, efeitos: [...(q > 0 ? [{ t: `+${q} Detecção`, c: "am" as const }] : []), ...(v.alerta && !e.alerta ? [{ t: "Alerta acionado", c: "dg" as const }] : [])] };
    }
    const v = pedido && ehEntrada(pedido) ? vistas.find((x) => x.id === pedido.trama) : null;
    antes.current = { ult, entrada: pedido && v ? (e?.p.id === pedido.id ? e : { p: pedido, det: v.det, alerta: v.alerta }) : null };
    if (novo) setRes(novo);
  }, [carregado, vistas, pedidos, pedido, meus]);
  const resId = res?.id;
  useEffect(() => { if (!resId) return; const t = window.setTimeout(() => setRes(null), FICA_MS); return () => window.clearTimeout(t); }, [resId]);
  useEffect(() => { if (pedido?.id) setRes(null); }, [pedido?.id]);

  // No automático a resposta vem logo; só aparece a espera se ela demorar.
  const sozinho = !!pedido && !precisaDoNarrador(pedido) && !!vistas.find((v) => v.id === pedido.trama)?.auto;
  const [demora, setDemora] = useState<string | null>(null), pid = pedido?.id;
  useEffect(() => { if (!sozinho || !pid) return; const t = window.setTimeout(() => setDemora(pid), DEMORA_MS); return () => window.clearTimeout(t); }, [sozinho, pid]);
  return { pedido, espera: pedido && (!sozinho || demora === pedido.id) ? pedido : null, res };
}

export function Resultado({ espera: p, res, x, onCancelar, onDesfazer }: {
  espera: PedidoNaMesa | null; res: ResultadoDaAcao | null;
  /** Meio da área livre do mapa. */
  x: number; onCancelar: () => void; onDesfazer?: () => void;
}) {
  const teste = p ? p.teste : res?.teste ?? null, efeitos = p ? [] : res?.efeitos ?? [];
  if (!p && !res) return null;
  const f = faixaDe(teste?.faixa), Icone = p ? ICONE_DA_ACAO[p.acao] : f.icone, Marca = f.icone;
  return (
    <div key={p?.id ?? res?.id} className="fx" style={{ ...coresDaFaixa(f.cor, !teste?.faixa), left: x }} role="status" data-testid="trama-resultado">
      {teste && <>
        <span className="tt">{teste.total}</span>
        <span>
          <span className="v">{teste.faixa ? <><Marca size={17} strokeWidth={2.4} aria-hidden />{f.nome}</> : p?.titulo ?? NOME_PERICIA_TRAMA[teste.pericia]}</span>
          <span className="p">
            <span>d10 <b>{teste.dado}</b></span><span>+ Mente <b>{teste.mente}</b></span><span>+ {NOME_PERICIA_TRAMA[teste.pericia]} <b>{teste.nivel}</b></span>
            {teste.vantagem > 0 && <span>+ Vantagem <b>{teste.vantagem}</b></span>}
            {teste.cd !== null ? <span>{teste.contra ?? "CD"} <b>{teste.cd}</b></span> : teste.contra && <span>contra {teste.contra}</span>}
          </span>
        </span>
      </>}
      {p && !teste && <span className="nm"><Icone size={18} strokeWidth={1.8} aria-hidden />{p.titulo}</span>}
      {p && <span className="agu"><i />Aguardando o narrador</span>}
      {p && !teste && <Botao className="botao botao--neutro botao--outline botao--m" onClick={onCancelar} data-testid="trama-cancelar">Cancelar</Botao>}
      {efeitos.length > 0 && <span className={`ef${teste ? "" : " so"}`}><Efeitos lista={efeitos} /></span>}
      {!p && onDesfazer && <Botao className="botao botao--neutro botao--m" style={{ marginLeft: 8 }} onClick={onDesfazer}><Undo2 size={15} strokeWidth={2} aria-hidden />Desfazer</Botao>}
    </div>
  );
}
