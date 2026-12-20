"use client";

/**
 * Os dados que OUTRA pessoa da mesa rolou, caindo nesta tela.
 *
 * Uma rolagem por vez, e nunca por cima da que esta pessoa está fazendo:
 * o que chega espera a vez guardado (`Reproducao`). A rolagem local não
 * espera ninguém — quem rolou está aguardando o resultado dela.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArenaSobDemanda } from "./ArenaSobDemanda";
import type { EstiloDado } from "./estilosDado";
import { Reproducao, VALIDADE_MS, validarLote, type CanalDeDados } from "./transmissao";

/** Quantas rolagens podem esperar a vez; e quantos ids encerrados lembrar, para ignorar lote atrasado. */
const MAX_FILA = 8;
const MAX_ENCERRADAS = 50;

export function DadosDosOutros({ canal, mesaOcupada, leituraMs, saidaMs }: {
  canal: CanalDeDados; mesaOcupada: boolean; leituraMs: number; saidaMs: number;
}) {
  const [atual, setAtual] = useState<Reproducao | null>(null);
  const [saindo, setSaindo] = useState(false);
  const atualRef = useRef<Reproducao | null>(null);
  const filaRef = useRef<Reproducao[]>([]);
  const encerradasRef = useRef<string[]>([]);
  const ocupadaRef = useRef(mesaOcupada);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const encerrar = useCallback((id: string) => {
    encerradasRef.current = [...encerradasRef.current, id].slice(-MAX_ENCERRADAS);
  }, []);

  const chamarProxima = useCallback(() => {
    if (atualRef.current || ocupadaRef.current) return;
    const agora = performance.now();
    filaRef.current = filaRef.current.filter((r) => {
      const vale = agora - r.chegouEm < VALIDADE_MS;
      if (!vale) encerrar(r.id);
      return vale;
    });
    const i = filaRef.current.findIndex((r) => r.podeComecar());
    if (i < 0) return;
    const [proxima] = filaRef.current.splice(i, 1);
    atualRef.current = proxima;
    setSaindo(false);
    setAtual(proxima);
  }, [encerrar]);

  useEffect(() => {
    canal.receber = (bruto) => {
      const lote = validarLote(bruto, canal.campaignId);
      if (!lote || encerradasRef.current.includes(lote.id)) return;
      const agora = performance.now();
      const conhecida = atualRef.current?.id === lote.id ? atualRef.current : filaRef.current.find((r) => r.id === lote.id);
      if (conhecida) conhecida.receber(lote, agora);
      else if (filaRef.current.length < MAX_FILA) filaRef.current.push(new Reproducao(lote, agora));
      chamarProxima();
    };
    return () => { canal.receber = () => {}; };
  }, [canal, chamarProxima]);

  useEffect(() => {
    ocupadaRef.current = mesaOcupada;
    chamarProxima();
  }, [mesaOcupada, chamarProxima]);

  useEffect(() => () => { timersRef.current.forEach(clearTimeout); timersRef.current = []; }, []);

  const dice = useMemo(() => atual?.mesa.dados.map((d, i) => ({ id: `remoto-${i}`, ...d })) ?? [], [atual]);
  if (!atual) return null;

  const aoParar = () => {
    timersRef.current = [
      setTimeout(() => setSaindo(true), Math.max(leituraMs - saidaMs, 0)),
      setTimeout(() => {
        encerrar(atual.id);
        atualRef.current = null;
        setAtual(null);
        chamarProxima();
      }, leituraMs),
    ];
  };

  return createPortal(
    <div className="rv-mesa-dados-overlay" data-origem="outra-pessoa" data-saindo={saindo || undefined} aria-hidden="true">
      <ArenaSobDemanda
        key={atual.id}
        dice={dice}
        rollToken={1}
        accent={atual.mesa.accent}
        estilo={atual.mesa.estilo as EstiloDado}
        perfil="mesa"
        reproducao={atual}
        onSettled={aoParar}
      />
    </div>,
    document.body,
  );
}
