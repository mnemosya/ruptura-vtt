"use client";

/** O cartão de uma magia sem pessoa como alvo: abre no ponto clicado, ou ao lado de quem conjura. */

import type { Opcao } from "./arsenal";
import { type AcoesDoCartao, type Bolso, CorpoDaMagia, Moldura } from "./CartaoDeAcao";
import { BARREIRA } from "./magias";
import { type Mirada, type Preparo, ondeMirar, raioDaMira } from "./mira";

const emMetros = (metros: number) => `${Math.max(1, Math.round(metros))} m`;

/** O topo do cartão: a que distância e o que se escolheu na mira. */
export function resumoDaMira(m: NonNullable<Opcao["magia"]>, x: Preparo, onde: { mirada: Mirada | null; /** Do ponto de origem ao de destino. */ ate: number | null; /** Quem foi escolhido, a porta ou o dispositivo. */ nome: string | null; /** Quantos estão na área, quando todos testam. */ alvos: number | null }): string {
  const o = ondeMirar(m, x), perto = o === "aura" || o === "nada", raio = raioDaMira(m, x), { alvos, ate, mirada } = onde;
  if (m.destino && mirada && ate !== null) return `${emMetros(mirada.metros)} até a origem · ${emMetros(ate)} até o destino`;
  return [
    perto ? "Em você" : o === "dois" || o === "gente" || !mirada ? null : emMetros(mirada.metros), onde.nome, m.niveis && `Nível ${x.nivel}`, m.slug === BARREIRA && (x.forma === "domo" ? "Domo" : "Parede"),
    alvos !== null ? `${alvos} ${alvos === 1 ? "alvo" : "alvos"}` : raio && `${raio} m de raio`,
  ].filter(Boolean).join(" · ");
}

export function CartaoDaMagia({ ancora, folga, o, x, sub, quemId, voltaAMirar, seguraFora, impedido, semReacao, bolso, acoes, fontes, onMudar, onConjurar, onFechar }: {
  ancora: { x: number; y: number }; folga: number; o: Opcao; x: Preparo; sub: string; quemId: string; /** Há uma mira para onde voltar. */ voltaAMirar: boolean;
  /** O clique no mapa muda o ponto em vez de fechar. */ seguraFora: boolean; impedido: string | null; semReacao: boolean; bolso: Bolso; acoes: AcoesDoCartao; /** Manada: de quem os alvos fogem ou se aproximam. */ fontes?: readonly { id: string; nome: string }[];
  onMudar: (x: Preparo) => void; onConjurar: (x: Preparo, forca: number) => void; onFechar: () => void;
}) {
  return (
    <Moldura ancora={ancora} folga={folga} tipo="vc" titulo={o.nome} sub={sub} refazer={`${JSON.stringify(x)}${impedido}`} voltaAMirar={voltaAMirar} onFora={seguraFora ? () => {} : undefined} onFechar={() => onFechar()}>
      <CorpoDaMagia o={o} x={x} naMira quemId={quemId} mesmoLado={false} impedido={impedido} semReacao={semReacao} bolso={bolso} acoes={acoes} fontes={fontes} onMudar={onMudar} onConjurar={onConjurar} />
    </Moldura>
  );
}
