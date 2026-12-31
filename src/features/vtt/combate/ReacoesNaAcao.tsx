"use client";

/** Hesitação, Pacote, Usurpação e Laplace dentro da faixa: quem reagiu à ação aberta, o que mudou nela e como voltar atrás. */

import { useState } from "react";
import { Crosshair, Replace, Undo2 } from "lucide-react";
import { Vao } from "./FaixaDaTroca";
import { IconeDaMagia } from "./icones";
import { HESITACAO, USURPACAO, magiaDoCombate } from "./magias";
import type { ReacaoNaAcao } from "./troca";

const mudou = (r: ReacaoNaAcao): string => (!r.pegou ? "Sem efeito" : r.laplace ? (r.laplace.modo === "antecipa" ? `${r.laplace.para.nome} age antes` : r.laplace.lado === "ataque" ? "Outro dado no ataque" : `Outro dado na defesa de ${r.laplace.para.nome}`)
  : r.magia === USURPACAO ? (r.novo ? `Novo alvo: ${r.novo.nome}` : "A máquina obedece") : r.magia === HESITACAO ? "–2 no teste" : r.faltou ? "Faltou 1 PA" : "+1 PA na ação");

export function ReacoesNaAcao({ feitas, podeDesfazer, ocupada, onDesfazer, podeEscolher, onEscolher, alvosDe, onAlvo, podeSubstituir, onSubstituir, pa }: {
  feitas: readonly ReacaoNaAcao[]; podeDesfazer: (r: ReacaoNaAcao) => boolean; ocupada: boolean; onDesfazer: (id: string) => void;
  /** Segundo Desfecho: qual dos dois dados vale. */ podeEscolher?: (r: ReacaoNaAcao) => boolean; onEscolher?: (id: string, vale: 0 | 1) => void;
  /** Usurpação: quem a máquina pode atacar agora. */ alvosDe?: (r: ReacaoNaAcao) => readonly { id: string; nome: string }[]; onAlvo?: (id: string, alvo: string) => void;
  podeSubstituir?: (r: ReacaoNaAcao) => boolean; /** Usurpação: abre as ações da máquina. */ onSubstituir?: (r: ReacaoNaAcao) => void; /** O PA que a ação da máquina já gastou. */ pa?: number;
}) {
  const [redireciona, setRedireciona] = useState<string | null>(null);
  return feitas.filter((r) => !r.desfeita).flatMap((r) => [
    <div key={r.id} className="inf p rna" data-testid="reacao-na-acao" data-magia={r.magia} data-pegou={r.pegou}>
      <IconeDaMagia magia={r.magia} tam={18} traco={1.7} />
      <b>{magiaDoCombate(r.magia)?.nome} de {r.por.nome}</b><small>{mudou(r)}</small><Vao />
      {r.laplace?.dados && <div className="seg sgr sgd" role="group" aria-label="Dado que vale">{r.laplace.dados.map((n, i) => (
        <button key={i} type="button" className="u" aria-pressed={r.laplace!.vale === i} disabled={ocupada || !podeEscolher?.(r)} onClick={() => onEscolher?.(r.id, i as 0 | 1)} data-testid={`desfecho-${i}`}>{i ? "Segundo" : "Primeiro"}<em>{n}</em></button>))}</div>}
      {podeDesfazer(r) && <button type="button" className="botao botao--neutro botao--m" disabled={ocupada} onClick={() => onDesfazer(r.id)} data-testid="reacao-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
    </div>,
    ...(!alvosDe?.(r).length && !(onSubstituir && podeSubstituir?.(r)) ? [] : [redireciona === r.id ? (
      <div key={`${r.id}:alvo`} className="inf"><span className="rot2">Novo alvo</span><div className="seg sgr" role="group" aria-label="Novo alvo">{alvosDe?.(r).map((a) => (
        <button key={a.id} type="button" className="u" disabled={ocupada} onClick={() => onAlvo?.(r.id, a.id)} data-testid="usurpacao-alvo">{a.nome}</button>))}</div><Vao />
        <button type="button" className="botao botao--neutro botao--outline" onClick={() => setRedireciona(null)} data-testid="usurpacao-voltar">Voltar</button></div>
    ) : (
      <div key={`${r.id}:escolha`} className="inf">
        <button type="button" className="u opc t" disabled={ocupada || !alvosDe?.(r).length} onClick={() => setRedireciona(r.id)} data-testid="usurpacao-redirecionar"><Crosshair size={19} strokeWidth={1.7} aria-hidden="true" />Redirecionar<small style={{ marginLeft: "auto" }}>outro alvo, o mesmo ataque</small></button>
        <button type="button" className="u opc t" disabled={ocupada} onClick={() => onSubstituir?.(r)} data-testid="usurpacao-substituir"><Replace size={19} strokeWidth={1.7} aria-hidden="true" />Substituir<small style={{ marginLeft: "auto" }}>outra ação de até {pa ?? 1} PA</small></button>
      </div>)]),
  ]);
}
