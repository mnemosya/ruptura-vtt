"use client";

/** A linha de magia, item ou arma nas listas: a mesma do cartão de ataque. Serve aos três pontos e às magias do próprio token. */

import type { ButtonHTMLAttributes } from "react";
import type { Opcao } from "./arsenal";
import { IconeDaOpcao } from "./icones";
import { pagaReacao } from "./magias";
import { Custo } from "./pecas";
import { nomeDoDano } from "./troca";

/** O tipo que aparece embaixo do dano, antes de escolher o alvo. A Rajada Elemental só decide na hora. */
export const danoDaOpcao = ({ golpe, tipoDoDano }: Opcao) => (!golpe ? tipoDoDano : golpe.esferas ? "contundente" : golpe.elemental ? null : golpe.tipoDano);

export function LinhaDaOpcao({ o, lendo, custo, ...botao }: {
  o: Opcao; /** A descrição dela está aberta. */ lendo: boolean;
  /** Quando o custo de agora não é o da ficha. */ custo?: { pa: number | null; mana: number | null; falta?: boolean };
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "className" | "children">) {
  const tipo = danoDaOpcao(o);
  return (
    <div className={`atw${lendo ? " lndo" : ""}`}><button type="button" className="u atk" {...botao}>
      <span className="ibx"><IconeDaOpcao o={o} tam={21} tamArma={22} traco={1.6} /></span>
      <span className="nm"><b>{o.nome}</b><small>{[o.tipo, o.alcance].filter(Boolean).join(" · ")}</small></span>
      {o.dano && <span className="dnc"><span className="dnv"><b>{o.dano}</b>{tipo ? nomeDoDano(tipo) : "dano"}</span></span>}
      <span className="pav"><Custo {...(custo ?? { pa: o.pa, mana: o.mana })} reacao={!!o.magia && pagaReacao(o.magia)} /></span>
    </button></div>
  );
}
