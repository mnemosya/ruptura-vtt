"use client";

/** Todas as perícias numa lista que rola, em ordem alfabética, com o total já somado. */

import { useLayoutEffect, useRef } from "react";
import { SKILL_ICONS } from "@/features/ficha/console/skillIcons";
import type { Arsenal, AtributoId } from "./arsenal";
import { sinal } from "./FaixaDaTroca";

export interface PericiaEscolhida { pericia: string; atributo: AtributoId }

export const IconeDaPericia = ({ id, tam, traco = 1.7 }: { id: string; tam: number; traco?: number }) => {
  const Icone = SKILL_ICONS[id];
  return Icone ? <Icone size={tam} strokeWidth={traco} /> : null;
};

export function ListaDePericias({ arsenal, atual, padrao, vertente, onEscolher }: {
  arsenal: Arsenal; atual?: string | null;
  /** A perícia da ação, que pode usar um atributo que não é o dela. */ padrao?: { pericia: string | null; atributo: AtributoId } | null;
  /** Esferas e Rajada Elemental somam a Vertente no lugar do atributo. */ vertente?: number;
  onEscolher: (p: PericiaEscolhida) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  // Abre com a escolhida à vista.
  useLayoutEffect(() => {
    const lista = el.current, linha = lista?.querySelector('[aria-pressed="true"]');
    if (lista && linha) lista.scrollTop += linha.getBoundingClientRect().top - lista.getBoundingClientRect().top - (lista.clientHeight - linha.clientHeight) / 2;
  }, []);

  const valorDe = (a: AtributoId) => arsenal.atributos.find((x) => x.id === a)?.valor ?? 0;
  const todas = arsenal.pericias.map((p) => {
    const atributo = p.id === padrao?.pericia ? padrao.atributo : p.atributo;
    return { ...p, atributo, total: (vertente ?? valorDe(atributo)) + p.valor };
  }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const linha = (p: (typeof todas)[number]) => (
    <button key={p.id} type="button" className={`u atk per ${p.atributo}${p.valor > 0 ? "" : " z"}`} aria-pressed={p.id === atual} onClick={() => onEscolher({ pericia: p.id, atributo: p.atributo })} data-testid={`combate-pericia-${p.id}`}>
      <span className="ibx" aria-hidden="true"><IconeDaPericia id={p.id} tam={19} /></span><b>{p.nome}</b><em>{sinal(p.total)}</em>
    </button>
  );
  return (
    <div ref={el} className="ats rol pgr" role="group" aria-label="Perícias">
      {todas.map(linha)}
    </div>
  );
}
