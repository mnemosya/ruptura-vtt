"use client";

import { useContext, useEffect, useState } from "react";
import { lerAjustes } from "@/lib/campaign/ajustes";
import { CampaignSessionContext } from "./CampaignRealtimeProvider";

/** Queda de conexão do narrador mais curta que isto não pausa a mesa. */
const TOLERANCIA_MS = 60_000;

/**
 * "Pausar a mesa sem o narrador" (Configurações da mesa): verdadeiro
 * para o JOGADOR enquanto o narrador está fora há mais de um minuto.
 *
 * Lê a presença do canal da campanha. Sem notícia de quem está na mesa
 * (canal ainda conectando, ou caído), vale que o narrador está: a pausa
 * nunca nasce de uma falha de conexão de quem joga.
 *
 * É uma trava da interface, feita para a mesa combinar o que acontece
 * quando o narrador sai. A autorização de cada gravação segue no banco.
 */
export function useMesaPausada(): boolean {
  const sessao = useContext(CampaignSessionContext);
  const liga = !!sessao && !sessao.isNarrator && lerAjustes(sessao.campaign?.ajustes).pausarSemNarrador;
  const dono = sessao?.campaign?.owner_id ?? null;
  const fora = liga && !!dono && sessao!.presenceSyncStatus === "subscribed" && !sessao!.onlineUserIds.has(dono);
  const [pausada, setPausada] = useState(false);

  useEffect(() => {
    if (!fora) { setPausada(false); return; }
    const t = setTimeout(() => setPausada(true), TOLERANCIA_MS);
    return () => clearTimeout(t);
  }, [fora]);

  return pausada && fora;
}
