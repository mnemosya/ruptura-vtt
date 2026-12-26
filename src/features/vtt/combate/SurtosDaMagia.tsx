"use client";

/** Os Surtos que se anunciam ao conjurar: ligar, ver o preço e quais dados entram na mão. */

import type { Character } from "@/lib/character";
import { limiteSobrecarga } from "@/lib/character";
import { d4DeExcesso } from "@/lib/character/overload";
import { Minus, Plus } from "lucide-react";
import { ehMagista } from "./arsenal";
import { BRASA, PrecoDaSobrecarga } from "./BotaoDeSurto";
import type { MagiaDoCombate } from "./magias";
import type { Preparo } from "./mira";
import { type SurtosAoConjurar, impactoNaMagia, pontosDos, surtosQueValem, urgenciaMaxima } from "./surtos";

type Ficha = Character | null | undefined;

/** Os Surtos escolhidos que valem com o preparo de agora. */
export const surtosDoPreparo = (m: MagiaDoCombate, x: Preparo, livre = false): SurtosAoConjurar =>
  surtosQueValem(x.surtos, m, { escolha: x.escolha, emObjeto: x.noObjeto, carga: x.carga === "pa", livre });
/** Quantos d4 de Integridade estes pontos pedem, para caírem junto com os outros. */
export const d4DosSurtos = (ficha: Ficha, s: SurtosAoConjurar): number => (ficha ? d4DeExcesso(ficha.sobrecarga_usada_dia ?? 0, limiteSobrecarga(ficha), pontosDos(s).length) : 0);
/** Os d4 que os Surtos põem na mão de quem conjura. */
export const maoDosSurtos = (ficha: Ficha, s: SurtosAoConjurar) => { const n = pontosDos(s).length; return Array.from({ length: n ? n + d4DosSurtos(ficha, s) : 0 }, () => ({ lados: 4, cor: BRASA })); };

export function SurtosDaMagia({ m, x, ficha, livre = false, painel, onMudar }: { m: MagiaDoCombate; x: Preparo; ficha: Ficha; livre?: boolean; painel?: boolean; onMudar: (x: Preparo) => void }) {
  if (!ficha || !ehMagista(ficha)) return null;
  const s = surtosDoPreparo(m, x, livre), max = urgenciaMaxima(m, x.carga === "pa", livre), impacto = impactoNaMagia(m, x.escolha, x.noObjeto, ficha), pontos = pontosDos(s).length;
  const por = (mudar: Partial<SurtosAoConjurar>) => onMudar({ ...x, surtos: { ...s, ...mudar } });
  const botao = (nome: string, on: boolean, mudar: Partial<SurtosAoConjurar>, efeito: string, id: string) => (
    <button type="button" className="u cmn" aria-pressed={on} onClick={() => por(mudar)} data-testid={`surto-${id}`}>{nome}<small>{efeito}</small></button>
  );
  const corpo = (
    <div className="srt">
      <div className="seg" role="group" aria-label="Surtos de Sobrecarga">
        {max > 0 && botao("Urgência", s.urgencia > 0, { urgencia: s.urgencia ? 0 : 1 }, `–${Math.max(1, s.urgencia)} PA`, "urgencia")}
        {impacto && botao("Impacto", s.impacto, { impacto: !s.impacto }, `+1d${impacto.lados}`, "impacto")}
        {botao("Discrição", s.discricao, { discricao: !s.discricao }, "Sem sinais", "discricao")}
      </div>
      {s.urgencia > 0 && max > 1 && (
        <div className="ajm"><span>Urgência</span><span className="stp">
          <button type="button" className="u" aria-label="Menos Urgência" onClick={() => por({ urgencia: s.urgencia - 1 })}><Minus size={14} strokeWidth={2.2} /></button><b>{s.urgencia}</b>
          <button type="button" className="u" aria-label="Mais Urgência" disabled={s.urgencia >= max} onClick={() => por({ urgencia: Math.min(max, s.urgencia + 1) })} data-testid="surto-urgencia-mais"><Plus size={14} strokeWidth={2.2} /></button>
        </span></div>
      )}
      {pontos > 0 && <div className="prc" data-testid="surtos-preco"><small>{pontos}d4 psíquico</small><PrecoDaSobrecarga ficha={ficha} pontos={pontos} /></div>}
    </div>
  );
  return painel ? <div className="mog"><span className="rot2">Surtos</span>{corpo}</div> : <div className="mgc"><span className="mh sgh">Surtos</span>{corpo}</div>;
}
