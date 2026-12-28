"use client";

/** Hesitação e Pacote dentro da faixa: quem reagiu à ação aberta, o que mudou nela e como voltar atrás. */

import { Undo2 } from "lucide-react";
import { Vao } from "./FaixaDaTroca";
import { IconeDaMagia } from "./icones";
import { HESITACAO, magiaDoCombate } from "./magias";
import type { ReacaoNaAcao } from "./troca";

const mudou = (r: ReacaoNaAcao): string => (!r.pegou ? "Sem efeito" : r.magia === HESITACAO ? "–2 no teste" : r.faltou ? "Faltou 1 PA" : "+1 PA na ação");

export function ReacoesNaAcao({ feitas, podeDesfazer, ocupada, onDesfazer }: {
  feitas: readonly ReacaoNaAcao[]; podeDesfazer: (r: ReacaoNaAcao) => boolean; ocupada: boolean; onDesfazer: (id: string) => void;
}) {
  return feitas.filter((r) => !r.desfeita).map((r) => (
    <div key={r.id} className="inf p rna" data-testid="reacao-na-acao" data-magia={r.magia} data-pegou={r.pegou}>
      <IconeDaMagia magia={r.magia} tam={18} traco={1.7} />
      <b>{magiaDoCombate(r.magia)?.nome} de {r.por.nome}</b><small>{mudou(r)}</small><Vao />
      {podeDesfazer(r) && <button type="button" className="u bt" style={{ height: 34 }} disabled={ocupada} onClick={() => onDesfazer(r.id)} data-testid="reacao-desfazer"><Undo2 size={15} strokeWidth={2} />Desfazer</button>}
    </div>
  ));
}
