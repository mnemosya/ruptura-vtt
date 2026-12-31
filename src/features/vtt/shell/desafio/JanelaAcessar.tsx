"use client";

/** O que o jogador vê na porta com desafio: o cartão "Porta trancada" e a janela "Acessar". */

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CircleStop, CircleUserRound, DoorOpen, Hammer, Lock, LockOpen, Minus, MouseRight, Plus, Toolbox, UsersRound, X, type LucideIcon } from "lucide-react";
import { ACCESS_ACTION_PA } from "@/lib/rulesetV12/accessChallenge";
import { PA_DE_ARROMBAR } from "../../combate/prova";
import {
  AUXILIOS_MAX, type DesafioAcesso, geometriaDoCaminho, type LeituraFeita, requisitos, tentativasPorAcao, valoresDescartados, valoresSabidos,
} from "../../dominio/desafioAcesso";
import type { OperadorDaPorta } from "../../acoes/desafioActions";
import { Linha } from "../../combate/Cartao";
import { CartaoNoPalco } from "../CartaoNoPalco";
import { Botao, Hexagono, IconeHex, JanelaDesafio, Leituras, Meta } from "./pecas";

const icone = (Icone: LucideIcon) => <Icone size={18} strokeWidth={1.7} aria-hidden="true" />;
const ordinal = (i: number) => `${i + 1}ª posição`;

export function CartaoPortaTrancada({ desafio: d, porta, operador, auxilios, onAuxilios, onAcessar, onArrombar, onFechar, noPonto }: {
  /** Abre o teste de Arrombar (2 PA). */ onArrombar?: () => void;
  /** Nome do Ponto de Interesse, quando o desafio não é de uma porta. */ noPonto?: string;
  desafio: DesafioAcesso; porta: { x: number; y: number };
  /** `null` enquanto a ficha não chegou. */
  operador: OperadorDaPorta | null;
  auxilios: number; onAuxilios: (n: number) => void;
  onAcessar: () => void; onFechar: () => void;
}) {
  const req = requisitos(d.mecanica);
  const max = operador ? tentativasPorAcao(operador.nivel, auxilios) : null;
  return (
    <CartaoNoPalco ancora={porta} folga={37} junto={d.id} titulo={noPonto ?? "Porta trancada"} refazer={`${!!operador}${d.tolerancia}${!!onArrombar}`} onFechar={() => onFechar()} testId="acesso-cartao">
      <div className="da cc">
        <Meta desafio={d} travada />
        {d.tolerancia === 0 && d.contramedida && <div className="cm"><b>Contramedida</b>{d.contramedida}</div>}
      </div>
      <div className="ls">
        <div className="lg um">{icone(Toolbox)}<span><b>{req.kit}</b><small>Exigido</small></span>
          {operador && (operador.temKit
            ? <Check size={18} strokeWidth={2.4} style={{ color: "#22d3aa" }} aria-label="No inventário" />
            : <X size={18} strokeWidth={2.4} style={{ color: "#ff5f74" }} aria-label="Fora do inventário" />)}
        </div>
        <div className="lg um">{icone(CircleUserRound)}<span><b>{req.pericia}{operador ? ` ${operador.nivel}` : ""}</b><small>{max ? `${max} ${max === 1 ? "tentativa" : "tentativas"}` : "…"}</small></span></div>
        <div className="lg um">{icone(UsersRound)}<span><b>Auxílios</b><small>+1 tentativa cada</small></span>
          <span className="stp">
            <button type="button" className="u" aria-label="Menos Auxílios" disabled={auxilios <= 0} onClick={() => onAuxilios(auxilios - 1)}><Minus size={14} strokeWidth={2.4} aria-hidden="true" /></button>
            <b>{auxilios}</b>
            <button type="button" className="u" aria-label="Mais Auxílios" disabled={auxilios >= AUXILIOS_MAX} onClick={() => onAuxilios(auxilios + 1)}><Plus size={14} strokeWidth={2.4} aria-hidden="true" /></button>
          </span>
        </div>
        <Linha icone={icone(LockOpen)} nome="Acessar" pa={ACCESS_ACTION_PA} desligada={d.presa || !operador} data-testid="acesso-acessar" onClick={onAcessar} />
        {onArrombar && <Linha icone={icone(Hammer)} nome="Arrombar" pa={PA_DE_ARROMBAR} desligada={!operador} data-testid="acesso-arrombar" onClick={onArrombar} />}
      </div>
    </CartaoNoPalco>
  );
}

export function JanelaAcessar({ desafio: d, trancada, porta, token, tentativas, riscos, onRiscos, onTentar, onEncerrar, onAbrir, onFechar, noPonto }: {
  /** Nome do Ponto de Interesse, quando o desafio não é de uma porta. */ noPonto?: string;
  desafio: DesafioAcesso; trancada: boolean; porta: { x: number; y: number } | null;
  token: { id: string; sigla: string };
  /** Tentativas de uma ação nova: perícia e Auxílios. */
  tentativas: number;
  /** Valores que esta pessoa riscou, só na tela dela. */
  riscos: ReadonlySet<string>; onRiscos: (r: Set<string>) => void;
  onTentar: (combinacao: number[]) => Promise<boolean>;
  onEncerrar: () => Promise<unknown>;
  onAbrir: () => void; onFechar: () => void;
}) {
  const conf = d.leitura === "confirmacao", n = d.dados.length;
  const g = useMemo(() => geometriaDoCaminho(d.dados), [d.dados]);
  const fora = useMemo(() => valoresDescartados(d), [d]);
  const sabidos = useMemo(() => valoresSabidos(d), [d]);
  /** O que a pessoa escolheu; 0 deixa a posição com o valor que já se sabe, se houver. */
  const [escolha, setEscolha] = useState<number[]>(() => d.dados.map(() => 0));
  const [mexeu, setMexeu] = useState(false);
  const [sobre, setSobre] = useState<LeituraFeita | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aoAbrir] = useState(d.leituras.length);

  // Código novo (outros dados, ou as tentativas recomeçaram): começa do zero.
  const antes = useRef({ dados: d.dados.join(), n: d.leituras.length });
  useEffect(() => {
    const a = antes.current;
    antes.current = { dados: d.dados.join(), n: d.leituras.length };
    if (a.dados !== d.dados.join() || d.leituras.length < a.n) { setEscolha(d.dados.map(() => 0)); setMexeu(false); setSobre(null); }
  }, [d.dados, d.leituras.length]);

  const ultima = d.leituras[d.leituras.length - 1];
  const livre = d.superado || !trancada, zerou = d.tolerancia === 0 && !livre;
  const acao = livre ? undefined : d.acoes[token.id];
  const sel = d.superado && ultima ? ultima.v : d.dados.map((_, i) => escolha[i] || sabidos[i]);
  const repetida = d.leituras.some((l) => l.v.join() === sel.join());
  const trava = livre || d.presa || ocupado || sel.some((v) => !v) || repetida;
  const fim = !acao && !livre && ultima?.f && ultima.f.depois === d.tolerancia && ultima.op.id === token.id && (!mexeu || d.presa) ? ultima.f : null;
  const tem = [true, ...sel.map(Boolean), true];
  const pulso = d.leituras.length > aoAbrir ? `n${d.leituras.length % 2}` : "";

  const escolher = (i: number, v: number) => {
    if (livre) return;
    setMexeu(true);
    setEscolha((s) => s.map((z, j) => (j === i ? v : z)));
    if (riscos.has(`${i}-${v}`)) { const r = new Set(riscos); r.delete(`${i}-${v}`); onRiscos(r); }
  };
  const riscar = (i: number, v: number) => {
    const k = `${i}-${v}`;
    if (!conf || livre || fora.has(k)) return;
    const r = new Set(riscos);
    if (r.has(k)) r.delete(k);
    else { r.add(k); setEscolha((s) => s.map((z, j) => (j === i && z === v ? 0 : z))); }
    onRiscos(r);
  };
  const tentar = async () => {
    if (trava) return;
    setOcupado(true);
    try {
      if (!await onTentar(sel)) return;
      setMexeu(false);
      // Na Direcional ficam só as posições corretas; na Confirmação, a combinação inteira.
      if (!conf) setEscolha(d.dados.map(() => 0));
    } finally { setOcupado(false); }
  };
  const encerrar = async () => {
    setOcupado(true);
    try { await onEncerrar(); setMexeu(false); } finally { setOcupado(false); }
  };

  return (
    <JanelaDesafio titulo="Acessar" largura={g.larguraJanela} porta={porta} onFechar={onFechar} testId="acesso-janela"
      classe={livre ? "verde" : zerou ? "verm" : ""} estilo={{ ["--pal" as string]: g.colunas }}>
      <Meta desafio={d} travada={!livre} />
      <div className="palco">
        <svg className="fio" viewBox={`0 0 ${g.largura} ${g.altura}`} height={g.altura} style={{ width: g.largura }} aria-hidden="true">
          <path className="ps" d={d.leituras.map((l) => g.linha(l.v)).join("") || "M0 0"} />
          <path className="hv" d={sobre ? g.linha(sobre.v) : "M0 0"} />
          {g.partes(sel).map((p, i) => (
            <path key={i} className="sg" d={p} style={{ opacity: tem[i] && tem[i + 1] && (i < n || sel.every(Boolean)) ? 1 : 0 }} />
          ))}
          <path className={`pu ${pulso}`} pathLength={100} d={ultima ? g.linha(ultima.v) : "M0 0"} />
        </svg>
        <div className="rede">
          <span className="pt"><span className="tk" aria-hidden="true">{token.sigla}</span></span>
          {d.dados.map((faces, i) => (
            <div key={i} className="cv" style={{ position: "relative", display: "block", height: g.altura, ["--hf" as string]: g.fundoDoHex[i] }}>
              {Array.from({ length: faces }, (_, k) => faces - k).map((v) => {
                const k = `${i}-${v}`, on = sel[i] === v, x = !on && (fora.has(k) || (conf && riscos.has(k))), c = g.celula(i, v);
                return (
                  <Botao key={v} className={`v ${on ? "on" : x ? "x" : ""}`} data-testid={`acesso-valor-${k}`}
                    style={{ left: c.x, top: c.y, width: c.w, height: c.h, ["--t" as string]: `${c.t}px` }}
                    onClick={() => escolher(i, v)} onContextMenu={(e) => { e.preventDefault(); riscar(i, v); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void tentar(); } }}
                    aria-label={`${ordinal(i)}: ${v}${x ? ", riscado" : ""}`} aria-pressed={on}>
                    <Hexagono /><span>{v}</span>
                  </Botao>
                );
              })}
            </div>
          ))}
          <IconeHex className="fim" icone={livre ? LockOpen : Lock} tamanho={17} traco={2} />
        </div>
        <NomesDosDados dados={d.dados} colunas={g.colunas} />
        {livre ? <div className="leg ve"><b>{d.superado || noPonto ? "Proteção superada" : "Porta destrancada"}</b></div>
          : fim ? <div className="leg am">Fim da ação{fim.antes > fim.depois && <> · Tolerância <b>{fim.antes} → {fim.depois}</b></>}</div>
            : mexeu && repetida ? <div className="leg">Combinação já tentada</div>
              : <div className="leg">Tentativa <b>{acao ? acao.feitas + 1 : 1} de {acao ? acao.max : tentativas}</b></div>}
      </div>
      {zerou && d.contramedida && <div className="cm"><b>Contramedida</b>{d.contramedida}</div>}
      <div className="acao">
        {livre ? <Botao className="botao botao--largo" onClick={onAbrir} data-testid="acesso-abrir">{noPonto ? "Fechar" : <><DoorOpen size={18} strokeWidth={2.2} aria-hidden />Abrir a porta</>}</Botao>
          : <Botao className="botao botao--largo" onClick={() => void tentar()} disabled={trava} data-testid="acesso-tentar">Tentar{!acao && <em>{ACCESS_ACTION_PA} PA</em>}</Botao>}
      </div>
      {d.leituras.length > 0 && (
        <Leituras desafio={d} rotulo="Leituras" altura={zerou ? 126 : 180} sobre={setSobre} novas={aoAbrir} igual={conf ? (i, v) => sel[i] === v : undefined} />
      )}
      {!livre && (acao || conf) && (
        <div className="rod">
          {acao && (
            <Botao className="botao botao--neutro botao--ghost botao--p" onClick={() => void encerrar()} disabled={ocupado} data-testid="acesso-encerrar">
              <CircleStop size={14} strokeWidth={2} aria-hidden />Encerrar ação{d.tolerancia > 0 && <em>−1 Tolerância</em>}
            </Botao>
          )}
          {conf && <span className="rsc" style={{ marginLeft: "auto", minHeight: 32 }}><MouseRight size={15} strokeWidth={1.8} aria-hidden />risca</span>}
        </div>
      )}
    </JanelaDesafio>
  );
}

/** Embaixo de cada coluna, o dado dela — só quando não são todos iguais. */
export function NomesDosDados({ dados, colunas }: { dados: readonly number[]; colunas: string }) {
  if (dados.every((f) => f === dados[0])) return null;
  return <div className="dds" style={{ gridTemplateColumns: colunas }}><span />{dados.map((f, i) => <span key={i} className="dd">d{f}</span>)}</div>;
}
