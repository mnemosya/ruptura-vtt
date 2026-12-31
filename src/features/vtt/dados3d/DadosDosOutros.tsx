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
import { ArenaDaMao, cenaDaMao } from "./ArenaDaMao";
import { ArenaSobDemanda } from "./ArenaSobDemanda";
import { DEPOIS_DA_ESCOLHA_MS, ESPERA_DA_ESCOLHA_MS, aoDecidirDado } from "./escolhaDeDados";
import type { EstiloDado } from "./estilosDado";
import { mesmosDados, validarAvisoDaMao, type DadoNaMao, type OndeEsta } from "./maoDeDados";
import { Reproducao, VALIDADE_MS, validarLote, type CanalDeDados } from "./transmissao";

/** Quantas rolagens podem esperar a vez; e quantos ids encerrados lembrar, para ignorar lote atrasado. */
const MAX_FILA = 8;
const MAX_ENCERRADAS = 50;
/** Quem segurava sumiu (fechou a aba): os dados não ficam girando. */
const MAO_ESQUECIDA_MS = 20000;

/** Dados na mão de outra pessoa; `rolagem`: o lançamento que saiu dela. */
interface MaoAlheia { chave: string; tokenId: string; dados: DadoNaMao[]; ha: number; estilo?: EstiloDado; meia?: { meiaX: number; meiaZ: number }; guardou?: true; rolagem?: string }

export function DadosDosOutros({ canal, mesaOcupada, leituraMs, saidaMs, onChegou, onde }: {
  canal: CanalDeDados; mesaOcupada: boolean; leituraMs: number; saidaMs: number;
  /** Chegou uma rolagem: os dados daqui que já pararam dão lugar. */ onChegou: () => void;
  onde?: OndeEsta;
}) {
  const [atual, setAtual] = useState<Reproducao | null>(null);
  const [saindo, setSaindo] = useState(false);
  const atualRef = useRef<Reproducao | null>(null);
  const filaRef = useRef<Reproducao[]>([]);
  const encerradasRef = useRef<string[]>([]);
  const ocupadaRef = useRef(mesaOcupada);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [mao, setMao] = useState<MaoAlheia | null>(null);
  const relogioDaMao = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ondeRef = useRef(onde);
  ondeRef.current = onde;

  const encerrar = useCallback((id: string) => {
    encerradasRef.current = [...encerradasRef.current, id].slice(-MAX_ENCERRADAS);
  }, []);

  /** A que está na tela já parou: a próxima a tira na hora. */
  const paradaRef = useRef(false);
  const tirar = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (atualRef.current) encerrar(atualRef.current.id);
    atualRef.current = null;
    paradaRef.current = false;
    setAtual(null);
    setMao((m) => (m?.rolagem ? null : m));
  }, [encerrar]);

  const chamarProxima = useCallback(() => {
    if ((atualRef.current && !paradaRef.current) || ocupadaRef.current) return;
    const agora = performance.now();
    filaRef.current = filaRef.current.filter((r) => {
      const vale = agora - r.chegouEm < VALIDADE_MS;
      if (!vale) encerrar(r.id);
      return vale;
    });
    const i = filaRef.current.findIndex((r) => r.podeComecar());
    if (i < 0) return;
    const [proxima] = filaRef.current.splice(i, 1);
    if (atualRef.current) tirar();
    atualRef.current = proxima;
    setSaindo(false);
    setAtual(proxima);
    const { mao: de, dados, estilo, accent, meiaX, meiaZ } = proxima.mesa;
    clearTimeout(relogioDaMao.current);
    if (!de || !cenaDaMao() || !ondeRef.current?.(de)) { setMao(null); return; }
    // Sem mão antes (clique curto, ou o aviso se perdeu), os dados aparecem já saindo do token.
    setMao((m) => (m && !m.guardou && !m.rolagem && m.tokenId === de && mesmosDados(m.dados, dados) ? { ...m, rolagem: proxima.id }
      : { chave: proxima.id, tokenId: de, ha: 0, estilo: estilo as EstiloDado, meia: { meiaX, meiaZ }, rolagem: proxima.id, dados: dados.map((d) => ({ lados: d.sides, cor: d.accent ?? accent, ...(d.corpo ? { brasa: true as const } : {}) })) }));
  }, [encerrar, tirar]);

  const onChegouRef = useRef(onChegou);
  onChegouRef.current = onChegou;
  useEffect(() => {
    const largarEm = (ms: number) => { clearTimeout(relogioDaMao.current); relogioDaMao.current = setTimeout(() => setMao((m) => (m?.rolagem ? m : null)), ms); };
    canal.receber = (bruto) => {
      const aviso = validarAvisoDaMao(bruto, canal.campaignId);
      if (aviso?.t === "desiste") { setMao((m) => (m && !m.rolagem && m.tokenId === aviso.tokenId ? { ...m, guardou: true } : m)); largarEm(180); return; }
      if (aviso) {
        if (!cenaDaMao() || !ondeRef.current?.(aviso.tokenId) || (atualRef.current && !paradaRef.current)) return;
        onChegouRef.current();
        if (atualRef.current) tirar();
        const { tokenId, dados, meiaX, meiaZ, ha } = aviso;
        setMao({ chave: crypto.randomUUID(), tokenId, dados, ha, estilo: (["atual", "resina", "vidro", "metal"] as const).find((x) => x === aviso.estilo), meia: { meiaX, meiaZ } });
        largarEm(MAO_ESQUECIDA_MS);
        return;
      }
      const lote = validarLote(bruto, canal.campaignId);
      if (!lote || encerradasRef.current.includes(lote.id)) return;
      const agora = performance.now();
      const conhecida = atualRef.current?.id === lote.id ? atualRef.current : filaRef.current.find((r) => r.id === lote.id);
      if (conhecida) conhecida.receber(lote, agora);
      else if (filaRef.current.length < MAX_FILA) { filaRef.current.push(new Reproducao(lote, agora)); onChegouRef.current(); }
      chamarProxima();
    };
    return () => { canal.receber = () => {}; };
  }, [canal, chamarProxima, tirar]);

  useEffect(() => {
    ocupadaRef.current = mesaOcupada;
    if (mesaOcupada && paradaRef.current) tirar();
    chamarProxima();
  }, [mesaOcupada, chamarProxima, tirar]);

  useEffect(() => () => { timersRef.current.forEach(clearTimeout); timersRef.current = []; clearTimeout(relogioDaMao.current); }, []);

  const sairEm = useCallback((ms: number) => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [setTimeout(() => setSaindo(true), Math.max(ms - saidaMs, 0)), setTimeout(() => { tirar(); chamarProxima(); }, ms)];
  }, [saidaMs, tirar, chamarProxima]);
  useEffect(() => {
    if (!atual?.mesa.escolha) return;
    // A escolha pode chegar antes de os dados pararem aqui: vale quando pararem.
    return aoDecidirDado((i) => { if (paradaRef.current) sairEm(i === null ? saidaMs : DEPOIS_DA_ESCOLHA_MS); });
  }, [atual, sairEm, saidaMs]);

  const dice = useMemo(() => atual?.mesa.dados.map((d, i) => ({ id: `remoto-${i}`, ...d })) ?? [], [atual]);
  if (!atual && (!mao || mesaOcupada)) return null;

  const aoParar = () => {
    if (!atual) return;
    paradaRef.current = true;
    sairEm(atual.mesa.escolha ? ESPERA_DA_ESCOLHA_MS : leituraMs);
    chamarProxima();
  };

  if (mao && onde && (!atual || mao.rolagem === atual.id)) return createPortal(
    <div className="rv-mesa-dados-overlay" data-origem="outra-pessoa" data-saindo={(atual && saindo) || undefined} aria-hidden="true">
      <ArenaDaMao key={mao.chave} tokenId={mao.tokenId} dados={mao.dados} ha={mao.ha} estilo={mao.estilo} meia={mao.meia} onde={onde} desistiu={mao.guardou}
        reproducao={atual ?? undefined} escolha={atual?.mesa.escolha} onParou={aoParar} />
    </div>,
    document.body,
  );
  if (!atual) return null;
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
        escolha={atual.mesa.escolha}
      />
    </div>,
    document.body,
  );
}
