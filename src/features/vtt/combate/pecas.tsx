"use client";

/** Peças pequenas repetidas nas telas do combate. */

import type { CSSProperties } from "react";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import type { Lado } from "./modelo";

const COR_PJ = "#f07a1f", COR_PN = "#ff6b7d";
export const corDoLado = (lado: Lado | "neutro") => (lado === "pj" ? COR_PJ : COR_PN);
/** Os traços de PA da placa: ciano para PJ, vermelho para PN. */
export const corDosTracos = (lado: Lado) => (lado === "pj" ? "#00d4ff" : COR_PN);

export const estiloVar = (v: Record<`--${string}`, string>) => v as CSSProperties;
export const fundo = (url: string): CSSProperties => ({ backgroundImage: `url(${JSON.stringify(url)})` });

/** Custo: um losango por PA e a Mana ao lado. Zero vira "Livre"; `null` = custa outra coisa. Sem PA (ou Reação) para pagar, essa parte sai cortada. */
export function Custo({ pa, mana, falta, reacao }: { pa: number | null; mana?: number | null; falta?: boolean; reacao?: boolean }) {
  return (
    <span className={falta ? "ct fal" : "ct"}>
      {(reacao || pa !== null) && <span className="cp">{reacao ? <em>1 Reação</em> : pa! > 0 ? <>{Array.from({ length: pa! }, (_, i) => <i key={i} />)}<em>PA</em></> : <em>Livre</em>}</span>}
      {!!mana && <span className="r mnc">{mana} <em>Mana</em></span>}
    </span>
  );
}

/** O retrato redondo do token, com o anel do lado (tracejado por dentro nos PN). */
export function Retrato({ token, lado }: { token: TokenApresentacao | undefined; lado: Lado }) {
  return (
    <>
      <svg viewBox="-21 -21 42 42" aria-hidden="true">
        <circle className="kr" r="19.6" fill="#0d141b" strokeWidth="2" />
        <circle className="kr" r="16.1" fill="none" strokeWidth="1.4" strokeDasharray="2 3" opacity={lado === "pn" ? 1 : 0} />
        <circle className="kf" r="18.6" opacity=".12" />
        <circle className="kf" cy="-3.5" r="6.7" opacity=".55" />
        <path className="kf" d="M-11.4 14.4A11.4 9 0 0 1 11.4 14.4A18.6 18.6 0 0 1 -11.4 14.4Z" opacity=".42" />
        <text y="4" textAnchor="middle" fontSize="12.2" fontWeight="700" fill="#fff">{token?.sigla ?? "??"}</text>
      </svg>
      {token?.retrato && <span className="rsto" style={fundo(token.retrato)} />}
    </>
  );
}

/** O retrato que abre a ficha: na barra do turno e, sem combate, na barra de ferramentas. */
export function RetratoDaFicha({ token, lado, nome, testid, onAbrir, onAquecer }: { token: TokenApresentacao | undefined; lado: Lado; nome: string; testid: string; onAbrir: () => void; onAquecer?: () => void }) {
  return (
    <button type="button" className="u cd quem" style={estiloVar({ "--k": corDoLado(lado) })} aria-label={`Abrir a ficha de ${nome}`} data-testid={testid} onPointerEnter={onAquecer} onFocus={onAquecer} onClick={onAbrir}>
      <span className="ps"><Retrato token={token} lado={lado} /></span><span className="di2 ac">Abrir ficha</span>
    </button>
  );
}
