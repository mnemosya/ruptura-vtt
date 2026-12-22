"use client";

/**
 * O que a ficha precisa da mesa quando é aberta FORA dela (`/ficha`, em
 * página ou por cima de Personagens): o palco dos dados 3D, sem o qual
 * nenhum teste rola, e o tempo real autenticado, sem o qual o que muda
 * na mesa não chega aqui — e a ficha, que grava o personagem inteiro,
 * passaria por cima.
 *
 * Os dados rolados aqui caem na tela de quem está na mesa. Na ficha em
 * outra aba eles nem aparecem: a mesa, ao lado, é o lugar de vê-los.
 */

import { useEffect, useMemo, type ReactNode } from "react";
import { useConsoleEmPagina } from "./console/ConsoleCloseContext";
import { useRealtimeAuth } from "@/lib/realtime/useRealtimeAuth";
import { ProvedorMesaDados } from "@/features/vtt/dados3d/ContextoMesaDados";
import { MesaDadosOverlay } from "@/features/vtt/dados3d/MesaDadosOverlay";
import type { CanalDeDados } from "@/features/vtt/dados3d/transmissao";
import { subscribeToVttTokenMovement } from "@/features/vtt/realtime/vttRealtime";

export function MesaDaFicha({ campaignId, realtimeAccessToken, children }: {
  /** `null` = personagem sem mesa: os dados rolam só nesta tela. */
  campaignId: string | null;
  realtimeAccessToken: string | null;
  children: ReactNode;
}) {
  const emPagina = useConsoleEmPagina();
  const pronta = useRealtimeAuth(realtimeAccessToken);
  const canal = useMemo<CanalDeDados | undefined>(
    () => (campaignId ? { campaignId, publicar: () => {}, receber: () => {} } : undefined),
    [campaignId],
  );
  useEffect(() => {
    if (!pronta || !canal) return;
    const { publicarDados, unsubscribe } = subscribeToVttTokenMovement({
      campaignId: canal.campaignId, onMovimento: () => {}, onDados: () => {},
    });
    canal.publicar = publicarDados;
    return () => {
      unsubscribe();
      canal.publicar = () => {};
    };
  }, [pronta, canal]);

  return (
    <ProvedorMesaDados>
      {pronta && children}
      <MesaDadosOverlay canal={canal} assistir={false} oculto={emPagina && !!canal} />
    </ProvedorMesaDados>
  );
}
