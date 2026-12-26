"use client";

/** As faixas que o narrador tirou da frente e ainda esperam alguém. Um clique reabre. */

import { Swords, X } from "lucide-react";
import type { Aba } from "./guardadas";
import { IconeDaMagia } from "./icones";

export function AbasDasFaixas({ abas, onAbrir }: { abas: readonly Aba[]; onAbrir: (chave: string) => void }) {
  if (!abas.length) return null;
  return (
    <div className="abas" role="group" aria-label="Faixas fechadas" data-testid="combate-abas">
      {abas.map((a) => (
        <button key={a.chave} type="button" className={a.pede ? "u aba pd" : "u aba"} onClick={() => onAbrir(a.chave)} data-testid="combate-aba">
          <span>{a.magia ? <IconeDaMagia magia={a.magia} tam={15} traco={1.8} /> : <Swords size={15} strokeWidth={1.8} aria-hidden="true" />}<b>{a.nome}</b><small>{a.estado}</small></span>
        </button>
      ))}
    </div>
  );
}

export function FecharFaixa({ onFechar }: { onFechar: () => void }) {
  return <button type="button" className="u fx" aria-label="Fechar" onClick={onFechar} data-testid="faixa-fechar"><X size={16} strokeWidth={2} /></button>;
}
