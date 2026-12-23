"use client";

import { useCallback, useMemo } from "react";
import { climaNoMapa, type ClimaDaCena } from "../../dominio/atmosfera";
import type { ParedeCena } from "../../dominio/paredes";
import { alternarCobertura, salasCobertas, salasFechadas } from "../../dominio/salas";
import type { PontoAxial } from "../../dominio/escalaMapa";

/** O que o mapa desenha do clima da cena, e as salas que ficam a coberto. */
export function useClimaDaCena({ valor, paredes, cobrindo, mudar }: {
  valor: ClimaDaCena;
  paredes: readonly ParedeCena[];
  /** O narrador está escolhendo salas. */
  cobrindo: boolean;
  mudar: (campos: Partial<ClimaDaCena>) => void;
}) {
  const clima = useMemo(() => climaNoMapa(valor), [valor]);
  // Sem sala marcada nem ninguém marcando, a conta das salas nem acontece.
  const precisaSalas = cobrindo || valor.cobertas.length > 0;
  const salas = useMemo(() => precisaSalas ? salasFechadas(paredes) : [], [precisaSalas, paredes]);
  const cobertas = useMemo(() => salasCobertas(salas, valor.cobertas), [salas, valor.cobertas]);
  const alternarSala = useCallback((ponto: PontoAxial) => {
    const novas = alternarCobertura(salas, valor.cobertas, ponto);
    if (novas) mudar({ cobertas: novas });
  }, [salas, valor.cobertas, mudar]);
  return { clima, salas, cobertas, alternarSala };
}
