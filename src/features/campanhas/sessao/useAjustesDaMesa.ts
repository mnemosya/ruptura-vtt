"use client";

import { useContext, useEffect, useMemo, useRef } from "react";
import { AJUSTES_PADRAO, lerAjustes, type AjustesDaCampanha } from "@/lib/campaign/ajustes";
import { CampaignSessionContext } from "./CampaignRealtimeProvider";

export interface AjustesDaMesa {
  ajustes: AjustesDaCampanha;
  /** Falso também fora de uma campanha. */
  ehNarrador: boolean;
  /** Dentro de uma campanha. Fora dela (ficha solta), nenhum ajuste se aplica. */
  naMesa: boolean;
  /** Ranking em que os personagens da campanha começam. */
  rankingInicial: string;
}

/**
 * Os ajustes da campanha em que a tela está (Configurações da mesa).
 * Chegam ao vivo: o provider recarrega a campanha quando ela muda.
 * Fora de uma campanha devolve o padrão, sem lançar: a ficha solta usa
 * os mesmos painéis.
 */
export function useAjustesDaMesa(): AjustesDaMesa {
  const sessao = useContext(CampaignSessionContext);
  const bruto = sessao?.campaign?.ajustes;
  const ajustes = useMemo(() => (sessao ? lerAjustes(bruto) : AJUSTES_PADRAO), [sessao, bruto]);
  return {
    ajustes,
    ehNarrador: !!sessao?.isNarrator,
    naMesa: !!sessao,
    rankingInicial: sessao?.campaign?.initial_ranking ?? "F",
  };
}

/** Com "Esconder as rolagens do narrador", a rolagem do narrador já começa marcada como só dele. */
export function useVisibilidadeInicialDaRolagem(): "public" | "gm" {
  const { ajustes, ehNarrador } = useAjustesDaMesa();
  return ehNarrador && ajustes.rolagensEscondidas ? "gm" : "public";
}

/**
 * "Passar a narração": o papel de cada um vem do carregamento da página.
 * Quando o narrador da campanha muda, a mesa recarrega para todo mundo
 * entrar no papel novo.
 */
export function useRecarregarSeONarradorMudar(): void {
  const dono = useContext(CampaignSessionContext)?.campaign?.owner_id ?? null;
  const inicial = useRef(dono);
  useEffect(() => {
    if (dono && inicial.current && dono !== inicial.current) window.location.reload();
  }, [dono]);
}
