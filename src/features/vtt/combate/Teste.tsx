"use client";

/** O pé do cartão que pede uma rolagem: o que entra na conta, o ajuste e o botão. */

import { type ReactNode, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { Arsenal, AtributoId } from "./arsenal";
import type { AcoesDoCartao, Bolso } from "./CartaoDeAcao";
import { Passo, sinal } from "./FaixaDaTroca";
import { BotaoDeRolar } from "./mao";
import type { Participante } from "./modelo";
import { Custo } from "./pecas";
import { type AcaoDaProva, PROVAS, ajustesDaProva } from "./prova";
import type { Parcela } from "./troca";

export interface Ajuste { cego?: boolean; atributo?: AtributoId; pericia?: string; mod: number; aberto: boolean; lista: boolean }
export const SEM_AJUSTE: Ajuste = { mod: 0, aberto: false, lista: false };
export const conta = ({ saldo, livre }: Bolso, pa: number | null) => ({ pa: livre && pa !== null ? 0 : pa, falta: !livre && pa !== null && pa > saldo });

export function AjustesDaRolagem({ arsenal, aj, atributo, pericia, semAtributo, onMudar, children }: {
  arsenal: Arsenal; aj: Ajuste; atributo?: string; pericia?: string; semAtributo?: boolean; onMudar: (a: Ajuste) => void; children?: ReactNode;
}) {
  const escolhida = arsenal.pericias.find((x) => x.id === pericia);
  return (
    <div className="ajs">
      {!semAtributo && <div className="seg" role="group" aria-label="Atributo">
        {arsenal.atributos.map((x) => <button key={x.id} type="button" className="u" aria-pressed={x.id === atributo} onClick={() => onMudar({ ...aj, atributo: x.id })}>{x.nome} <b>{x.valor}</b></button>)}
      </div>}
      <button type="button" className="u ajp" aria-expanded={aj.lista} onClick={() => onMudar({ ...aj, lista: !aj.lista })}>
        <span>Perícia</span><b>{escolhida?.nome ?? "Escolher"}</b><em>{escolhida?.valor}</em><ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {aj.lista && (
        <div className="pgr">
          {arsenal.pericias.map((x) => <button key={x.id} type="button" className={x.valor ? "u" : "u z"} aria-pressed={x.id === pericia} onClick={() => onMudar({ ...aj, pericia: x.id, lista: false })}>{x.nome}<b>{x.valor}</b></button>)}
        </div>
      )}
      {children}
      <div className="ajm"><span>Modificador</span><Passo tam={14} valor={aj.mod ? sinal(aj.mod) : "0"} rotulo="modificador" onMudar={(d) => onMudar({ ...aj, mod: Math.max(-20, Math.min(20, aj.mod + d)) })} /></div>
    </div>
  );
}
export const Conta = ({ parcelas }: { parcelas: readonly Parcela[] }) => <span className="fm"><span> <b>1d10</b></span>{parcelas.map((x, i) => <span key={i}>{x.nome} <b>{sinal(x.valor)}</b></span>)}</span>;
export const BotaoDeAjustar = ({ aj, onMudar }: { aj: Ajuste; onMudar: (a: Ajuste) => void }) => (
  <button type="button" className="u ajb" aria-label="Ajustar rolagem" aria-expanded={aj.aberto} onClick={() => onMudar({ ...aj, aberto: !aj.aberto, lista: false })} data-testid="combate-ajustar"><SlidersHorizontal size={20} strokeWidth={1.8} /></button>
);

/** Usar Perícia começa pela escolha: a pessoa pode não ter nenhuma em mente que o livro sugira. */
export const ajusteInicial = (acao: AcaoDaProva): Ajuste => (acao === "pericia" ? { ...SEM_AJUSTE, aberto: true, lista: true } : SEM_AJUSTE);

/** Uma ação menor com teste. `aj` mora no cartão: ele muda de altura quando o ajuste abre. */
export function Teste({ acao, quem, alvoId, pa = PROVAS[acao].pa, aj, onAjuste, bolso, acoes, onRolar }: {
  acao: AcaoDaProva; quem: Participante; alvoId: string | null; pa?: number; aj: Ajuste; onAjuste: (a: Ajuste) => void; bolso: Bolso; acoes: AcoesDoCartao; /** Quando o caminho vem junto. */ onRolar?: (escolha: { atributoId: string; periciaId: string; ajuste: number }, forca: number) => void;
}) {
  const { arsenal } = acoes, def = PROVAS[acao];
  if (!arsenal) return null;
  const atributo = arsenal.atributos.find((x) => x.id === (aj.atributo ?? def.atributo)), pericia = arsenal.pericias.find((x) => x.id === (aj.pericia ?? (acao === "pericia" ? "" : def.pericia)));
  const parcelas: Parcela[] = [
    ...(atributo ? [{ nome: atributo.nome, valor: atributo.valor }] : []), ...(pericia ? [{ nome: pericia.nome, valor: pericia.valor }] : []),
    ...ajustesDaProva(quem.estado, alvoId ? acoes.estadoDe(alvoId) : null, { acao, pericia: pericia?.id ?? def.pericia, atributo: atributo?.id ?? def.atributo, quemId: quem.id, alvoId, rodada: acoes.rodada }).ajustes,
    ...(aj.mod ? [{ nome: "Ajuste", valor: aj.mod }] : []),
  ];
  const escolha = { atributoId: atributo?.id ?? def.atributo, periciaId: pericia?.id ?? def.pericia, ajuste: aj.mod };
  return (
    <>
      {aj.aberto && <AjustesDaRolagem arsenal={arsenal} aj={aj} atributo={atributo?.id} pericia={pericia?.id} onMudar={onAjuste} />}
      <div className="pf">
        <Conta parcelas={parcelas} />
        <span className="pfb">
          <BotaoDeRolar className="u prim" disabled={acoes.ocupada || !pericia} data-testid="combate-tentar" mao={{ tokenId: quem.id, dados: [{ lados: 10, cor: quem.lado === "pj" ? "#00d4ff" : "#ff6b7d" }] }}
            onRolar={(f) => (onRolar ? onRolar(escolha, f) : acoes.onTentar({ deTokenId: quem.id, acao, paraTokenId: alvoId, ...escolha }, f))}>{def.nome}<Custo {...conta(bolso, pa)} /></BotaoDeRolar>
          <BotaoDeAjustar aj={aj} onMudar={onAjuste} />
        </span>
      </div>
    </>
  );
}
