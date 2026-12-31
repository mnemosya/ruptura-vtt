"use client";

/**
 * MAGIAS PARA APRENDER — os avisos do grimório e a bandeja de vagas do
 * catálogo (board "Magias para aprender").
 *
 * A magia de Ranking não pertence a Vertente nenhuma: tem linha, cor
 * (ciano) e bandeja próprias, e mostra as Vertentes que a personagem
 * conhece. Só apresentação; a conta vem de `escolhasDeMagia`.
 */

import type { CSSProperties } from "react";
import { ChevronRight, ChevronsUp, Plus, X } from "lucide-react";
import { faltamNaEscolha, type EscolhaDeMagia } from "@/lib/character";
import { Glifo, VERT } from "./vertentesHud";
import "./hud-base.css";
import "./escolha-magias.css";

const CIANO = "#00d4ff";
const cor = (k: string, resto?: CSSProperties) => ({ ["--k" as string]: k, ...resto }) as CSSProperties;
const plural = (n: number) => (n === 1 ? "magia" : "magias");
const ateNivel = (n: number) => (n === 1 ? "nível 1" : `até nível ${n}`);
const soma = (es: EscolhaDeMagia[]) => es.reduce((s, e) => s + faltamNaEscolha(e), 0);

export type EscolhasHud = {
  escolhas: EscolhaDeMagia[];
  /** Vertentes com ao menos 1 ponto: onde a magia de Ranking vale. */
  conhecidas: string[];
};
export const abertas = (es: EscolhaDeMagia[]) => es.filter((e) => faltamNaEscolha(e) > 0);
export const doRanking = (es: EscolhaDeMagia[]) => abertas(es).filter((e) => e.tipo === "ranking");
export const daVertente = (es: EscolhaDeMagia[], v: string) => abertas(es).filter((e) => e.vertente === v).sort((a, b) => a.nivel! - b.nivel!);
export const faltam = soma;
export const corDaEscolha = (e: EscolhaDeMagia) => (e.vertente ? VERT(e.vertente).c : CIANO);
/** "Ranking D", "Rankings D e B", "Rankings D, B e S". */
export function rotuloRanking(es: EscolhaDeMagia[]): string {
  const letras = [...new Set(es.map((e) => e.ranking).filter(Boolean))] as string[];
  return letras.length > 1 ? `Rankings ${letras.slice(0, -1).join(", ")} e ${letras.at(-1)}` : `Ranking${letras[0] ? ` ${letras[0]}` : ""}`;
}
const tetoDe = (es: EscolhaDeMagia[]) => ateNivel(Math.max(...es.map((e) => e.nivel ?? 1)));

export const IcoRanking = ({ tam = 18 }: { tam?: number }) => <ChevronsUp size={tam} strokeWidth={1.8} aria-hidden="true" />;
export const Selo = ({ n, c }: { n: number; c: string }) => <span className="mp-selo" style={cor(c)}>+{n}</span>;

/** Vaga de magia: hexágono do anel (54×48); vazia = contorno tracejado com +, preenchida = cor da Vertente. */
function Vaga({ v, cheia, w = 54 }: { v: string | null; cheia?: boolean; w?: number }) {
  const c = v ? VERT(v).c : CIANO, h = Math.round((w * 48) / 54);
  return <span className="mp-vaga" style={{ width: w, height: h, color: c }}>
    <svg width={w} height={h} viewBox="0 0 54 48" aria-hidden="true"><path d="M14 1 40 1 53 24 40 47 14 47 1 24Z" fill={c} fillOpacity={cheia ? 1 : .07} stroke={c} strokeOpacity={cheia ? 1 : .6} strokeWidth={(54 / w) * 1.2} strokeDasharray={cheia ? undefined : "4 4"} /></svg>
    <span className="mp-vaga-ico">{cheia && v ? <Glifo v={VERT(v)} tam={w * .42} cor="#031014" /> : <Plus size={w * .34} strokeWidth={2} aria-hidden="true" />}</span>
  </span>;
}

function Conhecidas({ ids, nomes }: { ids: string[]; nomes?: boolean }) {
  return <span className="mp-conhece">{ids.map((id) => <span key={id} title={nomes ? undefined : VERT(id).nome}><Glifo v={VERT(id)} tam={16} />{nomes ? VERT(id).nome : <span className="mp-so-leitor">{VERT(id).nome}</span>}</span>)}</span>;
}

/** Grimório da Vertente ainda vazio, com magias a escolher nela. */
export function VazioPendente({ escolhas, vertente, onEscolher }: { escolhas: EscolhaDeMagia[]; vertente: string; onEscolher: (chave: string) => void }) {
  const es = daVertente(escolhas, vertente), v = VERT(vertente), n = soma(es);
  return <div className="hx-vazio hx-rise mp-vazio" style={cor(v.c, { ["--hx-vazio-cor" as string]: v.c })}>
    <span className="mp-vagas">{es.flatMap((e) => Array.from({ length: e.total }, (_, i) => <Vaga key={e.chave + i} v={vertente} cheia={i < e.slugs.length} />))}</span>
    <h3 className="hx-vazio-titulo">{n} {plural(n)} para aprender</h3>
    <p className="hx-vazio-descricao"><span style={{ color: v.c }}>{v.nome}</span> · {tetoDe(es)}</p>
    <button type="button" className="botao botao--solid mp-pri" onClick={() => onEscolher(es[0].chave)}>Escolher magias</button>
  </div>;
}

/** Faixa acima do grimório: uma escolha só, ou uma linha por Vertente e pelo Ranking. */
export function FaixaMagias({ escolhas, conhecidas, onEscolher }: EscolhasHud & { onEscolher: (chave: string) => void }) {
  const total = soma(escolhas), rk = doRanking(escolhas);
  const vertentes = [...new Set(abertas(escolhas).flatMap((e) => e.vertente ?? []))].map((id) => ({ v: VERT(id), es: daVertente(escolhas, id) }));
  if (!total) return null;
  if (vertentes.length + (rk.length ? 1 : 0) === 1) {
    const uma = vertentes[0];
    return <div className="hx-ch mp-faixa" style={cor(uma?.v.c ?? CIANO)}><div className="hx-ch mp-faixa-in">
      <span className="hx-display mp-num">{total}</span>
      <span className="mp-txt"><strong className="hx-display">{plural(total)} para aprender</strong>
        {uma ? <small className="hx-mono">{uma.v.nome} · {tetoDe(uma.es)}</small> : <small className="hx-mono mp-rank-sub">{rotuloRanking(rk)}<Conhecidas ids={conhecidas} /></small>}</span>
      <button type="button" className="botao botao--solid botao--m" onClick={() => onEscolher((uma?.es ?? rk)[0].chave)}>Escolher</button>
    </div></div>;
  }
  return <div className="hx-ch mp-faixa mp-faixa--varias" style={cor(CIANO)}><div className="hx-ch mp-faixa-in mp-faixa-col">
    <div className="mp-faixa-topo"><span className="hx-display mp-num">{total}</span><span className="mp-txt"><strong className="hx-display">magias para aprender</strong></span></div>
    <div className="mp-linhas">
      {vertentes.map(({ v, es }) => <button type="button" key={v.id} className="mp-linha" style={cor(v.c)} onClick={() => onEscolher(es[0].chave)}>
        <Glifo v={v} tam={18} /><span className="hx-display mp-linha-nome">{v.nome}</span><small className="hx-mono">{tetoDe(es)}</small><b className="hx-display">{soma(es)}</b><ChevronRight className="mp-seta" size={14} aria-hidden="true" /></button>)}
      {rk.length > 0 && <button type="button" className="mp-linha" style={cor(CIANO)} onClick={() => onEscolher(rk[0].chave)}>
        <IcoRanking /><span className="hx-display mp-linha-nome">{rotuloRanking(rk)}</span><Conhecidas ids={conhecidas} /><b className="hx-display">{soma(rk)}</b><ChevronRight className="mp-seta" size={14} aria-hidden="true" /></button>}
    </div>
  </div></div>;
}

/** Vagas da escolha aberta, no topo do catálogo. O × devolve a magia. */
export function BandejaMagias({ escolha: e, conhecidas, magias, proxima, onDesfazer, onProxima, onFechar }: {
  escolha: EscolhaDeMagia; conhecidas: string[]; magias: { slug: string; nome: string; vertente: string }[];
  /** Outra escolha ainda aberta, para onde seguir quando esta terminar. */
  proxima: EscolhaDeMagia | null;
  onDesfazer: (slug: string) => void; onProxima: (chave: string) => void; onFechar: () => void;
}) {
  const n = e.slugs.length, um = e.total === 1;
  return <div className="mp-bandeja" style={cor(corDaEscolha(e))}>
    <div className="mp-conta" role="status"><span className="hx-display"><b>{n}</b> de {e.total}</span><small className="hx-mono">{e.vertente ? `${VERT(e.vertente).nome} · ${ateNivel(e.nivel ?? 1)}` : rotuloRanking([e])}</small></div>
    <div className="mp-slots">
      {Array.from({ length: e.total }, (_, i) => {
        const m = magias.find((x) => x.slug === e.slugs[i]);
        return m ? <div key={i} className={`mp-slot${um ? " mp-slot--um" : ""}`} data-cheio style={cor(VERT(m.vertente).c)}><Vaga v={m.vertente} cheia w={34} /><strong className="hx-display">{m.nome}</strong><button type="button" className="mp-tira" aria-label={`Desfazer ${m.nome}`} onClick={(ev) => { if (ev.detail < 2) onDesfazer(m.slug); }}><X size={14} aria-hidden="true" /></button></div>
          : <div key={i} className={`mp-slot${um ? " mp-slot--um" : ""}`}><Vaga v={e.vertente} w={34} /><span className="hx-mono">Magia {i + 1}</span></div>;
      })}
      {e.tipo === "ranking" && <Conhecidas ids={conhecidas} nomes />}
    </div>
    {n >= e.total && (proxima
      ? <button type="button" className="botao botao--m mp-fim" onClick={() => onProxima(proxima.chave)}>Próxima escolha</button>
      : <button type="button" className="botao botao--m mp-fim" onClick={onFechar}>Ver grimório</button>)}
  </div>;
}
