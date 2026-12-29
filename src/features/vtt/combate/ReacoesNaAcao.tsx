"use client";

/** Hesitação, Pacote, Usurpação e Laplace dentro da faixa: quem reagiu à ação aberta, o que mudou nela e como voltar atrás. */

import { Undo2 } from "lucide-react";
import { Vao } from "./FaixaDaTroca";
import { IconeDaMagia } from "./icones";
import { HESITACAO, USURPACAO, magiaDoCombate } from "./magias";
import type { ReacaoNaAcao } from "./troca";

const mudou = (r: ReacaoNaAcao): string => (!r.pegou ? "Sem efeito" : r.laplace ? (r.laplace.modo === "antecipa" ? `${r.laplace.para.nome} age antes` : r.laplace.lado === "ataque" ? "Outro dado no ataque" : `Outro dado na defesa de ${r.laplace.para.nome}`)
  : r.magia === USURPACAO ? (r.novo ? `Novo alvo: ${r.novo.nome}` : "A máquina obedece") : r.magia === HESITACAO ? "–2 no teste" : r.faltou ? "Faltou 1 PA" : "+1 PA na ação");

export function ReacoesNaAcao({ feitas, podeDesfazer, ocupada, onDesfazer, podeEscolher, onEscolher, alvosDe, onAlvo }: {
  feitas: readonly ReacaoNaAcao[]; podeDesfazer: (r: ReacaoNaAcao) => boolean; ocupada: boolean; onDesfazer: (id: string) => void;
  /** Segundo Desfecho: qual dos dois dados vale. */ podeEscolher?: (r: ReacaoNaAcao) => boolean; onEscolher?: (id: string, vale: 0 | 1) => void;
  /** Usurpação: quem a máquina pode atacar agora. */ alvosDe?: (r: ReacaoNaAcao) => readonly { id: string; nome: string }[]; onAlvo?: (id: string, alvo: string) => void;
}) {
  return feitas.filter((r) => !r.desfeita).map((r) => (
    <div key={r.id} className="inf p rna" data-testid="reacao-na-acao" data-magia={r.magia} data-pegou={r.pegou}>
      <IconeDaMagia magia={r.magia} tam={18} traco={1.7} />
      <b>{magiaDoCombate(r.magia)?.nome} de {r.por.nome}</b><small>{mudou(r)}</small><Vao />
      {r.laplace?.dados && <div className="seg sgr sgd" role="group" aria-label="Dado que vale">{r.laplace.dados.map((n, i) => (
        <button key={i} type="button" className="u" aria-pressed={r.laplace!.vale === i} disabled={ocupada || !podeEscolher?.(r)} onClick={() => onEscolher?.(r.id, i as 0 | 1)} data-testid={`desfecho-${i}`}>{i ? "Segundo" : "Primeiro"}<em>{n}</em></button>))}</div>}
      {!!alvosDe?.(r).length && <><span className="rot2">Novo alvo</span><div className="seg sgr" role="group" aria-label="Novo alvo">{alvosDe(r).map((a) => (
        <button key={a.id} type="button" className="u" disabled={ocupada} onClick={() => onAlvo?.(r.id, a.id)} data-testid="usurpacao-alvo">{a.nome}</button>))}</div></>}
      {podeDesfazer(r) && <button type="button" className="u bt" style={{ height: 34 }} disabled={ocupada} onClick={() => onDesfazer(r.id)} data-testid="reacao-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
    </div>
  ));
}
