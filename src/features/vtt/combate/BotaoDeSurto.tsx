"use client";

/** O que gasta Sobrecarga no meio de uma jogada: o Dado e os Surtos, com o preço à vista. */

import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { type Character, limiteSobrecarga } from "@/lib/character";
import { d4DeExcesso } from "@/lib/character/overload";
import { d4DoProximoPonto } from "@/lib/character/sobrecargaCobranca";
import type { Mao } from "../dados3d/maoDeDados";
import { BRASA, maoDoTeste } from "./dadoDeSobrecarga";
import { BotaoDeRolar } from "./mao";

export { BRASA };
const TESTE = "#9fb4c7";
type Ficha = Character | null | undefined;

/** Os losangos de Sobrecarga e o que os próximos pontos provocam. */
export function PrecoDaSobrecarga({ ficha, pontos = 1 }: { ficha: Ficha; pontos?: number }) {
  if (!ficha) return null;
  const usada = ficha.sobrecarga_usada_dia ?? 0, limite = limiteSobrecarga(ficha), proximo = usada + pontos;
  const rompe = usada < limite && proximo >= limite && ficha.ruptura_desde_descanso !== true, d4 = d4DeExcesso(usada, limite, pontos);
  const aviso = [rompe ? "Ruptura" : "", d4 ? `–${d4}d4 de Integridade` : ""].filter(Boolean).join(" e ");
  return (
    <>
      <span className="dv" />
      <span className="lz2" role="img" aria-label={`Sobrecarga vai de ${usada} para ${proximo}`}>
        {Array.from({ length: Math.max(limite, proximo) }, (_, i) => <span key={i} className={`ce1${i < usada ? " c" : i < proximo ? " p" : ""}${i >= limite ? " x" : ""}`} />)}
      </span>
      {aviso && <small className="rpt">{aviso}</small>}
    </>
  );
}

/** Trocar o Dado Normal pelo de Sobrecarga: o total de antes, o de depois e o preço. */
export function BotaoDoDadoDeSobrecarga({ de, para, ficha, ocupada, onUsar, testid }: { de: ReactNode; para: ReactNode; ficha: Ficha; ocupada: boolean; onUsar: () => void; testid: string }) {
  return (
    <button type="button" className="u opc so sbl" disabled={ocupada} onClick={onUsar} data-testid={testid}>
      <i className="lo1" />Usar o Dado de Sobrecarga<b className="pas">{de}<ArrowRight size={11} strokeWidth={3} aria-hidden="true" />{para}</b><PrecoDaSobrecarga ficha={ficha} />
    </button>
  );
}

/** Quantos d4 de Integridade este ponto pede, para caírem junto com os outros. */
const d4De = (ficha: Ficha) => (ficha ? d4DoProximoPonto(ficha, limiteSobrecarga(ficha)) : 0);

/** Rola o d10 do teste, o 1d4 de dano psíquico e, além do limite, os de Integridade. */
export function BotaoDeSurto({ ficha, tokenId, magista, ocupada, preco = true, onUsar, children, ...resto }: {
  ficha: Ficha; tokenId: string; /** Quem rola de novo é magista. */ magista?: boolean; ocupada: boolean; preco?: boolean; onUsar: (forca: number, d4: number) => void; children: ReactNode; "data-testid"?: string;
}) {
  const d4 = d4De(ficha), mao: Mao = { tokenId, dados: [...maoDoTeste(TESTE, magista), ...Array.from({ length: 1 + d4 }, () => ({ lados: 4, cor: BRASA }))] };
  return (
    <BotaoDeRolar className="u opc so sbn" disabled={ocupada} mao={mao} onRolar={(f) => onUsar(f, d4)} data-testid={resto["data-testid"]}>
      <i className="lo1" />{children}{preco && <PrecoDaSobrecarga ficha={ficha} />}
    </BotaoDeRolar>
  );
}
