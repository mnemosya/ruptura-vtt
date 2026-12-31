"use client";

/**
 * As Tramas da cena: leitura, aviso de mudança (`versao`, do canal das
 * paredes) e escrita.
 *
 * O narrador muda na hora: a mudança é uma função sobre a Trama, aplicada
 * por cima do que o banco já confirmou, e as gravações vão uma atrás da
 * outra. O jogador só pede e espera a resposta.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import {
  desfazerTramaAction, gravarTramaAction, lerTramasAction, liberarPedidoAction, pedirNaTramaAction, removerTramaAction, tirarPedidoAction,
  type AcaoDoOperador, type AcaoResolvida, type MudancaTrama, type PedidoNaMesa, type TramaDoJogador, type TramaDoNarrador, type TramasDaCena,
} from "../../acoes/tramaActions";
import { MODELOS_TRAMA, tramaNova, type ModeloTrama } from "../../dominio/trama";
import { acomodar, estadoZero, verTrama, type Trama } from "../../dominio/tramaSessao";
import type { EstadoPorta } from "../../dominio/paredes";

export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };
const FALHA = { ok: false as const, erro: "Falha de rede." };

export interface DadosDasTramas {
  /** Já respondeu a primeira leitura desta cena. */
  carregado: boolean;
  /** Inteiras. Só para o narrador; vazio para os outros. */
  tramas: readonly TramaDoNarrador[];
  /** O que os jogadores sabem de cada uma. */
  vistas: readonly TramaDoJogador[];
  pedidos: readonly PedidoNaMesa[];
  criar: (m: ModeloTrama) => { id: string; ponto: string };
  /** `fn` recebe a Trama como está e diz o que muda. `semPasso` não entra no Desfazer. */
  mexer: (id: string, fn: (t: Trama) => MudancaTrama | null, semPasso?: boolean) => void;
  remover: (id: string) => void;
  liberar: (p: PedidoNaMesa, o: { rodada: number | null; defesa?: number; porta?: EstadoPorta }) => Promise<Resposta<AcaoResolvida>>;
  recusar: (p: PedidoNaMesa) => Promise<Resposta<null>>;
  desfazer: (id: string, pedidoId?: string) => Promise<Resposta<AcaoResolvida>>;
  pedir: (tramaId: string, tokenId: string, a: AcaoDoOperador) => Promise<Resposta<PedidoNaMesa>>;
}

/** A mudança do narrador na tela, antes de o banco responder. */
export function comMudanca(t: TramaDoNarrador, muda: MudancaTrama | null, semPasso?: boolean): TramaDoNarrador {
  if (!muda) return t;
  const n: TramaDoNarrador = { ...t, ...muda, temDesfazer: t.temDesfazer || !semPasso };
  if (muda.malha || muda.estado) { n.estado = structuredClone(n.estado); acomodar(n); }
  return n;
}
export function tramaDoModelo(id: string, m: ModeloTrama): { trama: TramaDoNarrador; ponto: string } {
  const { classe, malha } = tramaNova(m);
  return {
    trama: { id, revision: 0, temDesfazer: false, nome: "Nova Trama", classe, auto: false, malha, estado: estadoZero() },
    ponto: Object.keys(malha.els).find((k) => malha.els[k].t === "ent") ?? "",
  };
}
export const paraJogador = (t: TramaDoNarrador): TramaDoJogador => ({ ...verTrama(t), id: t.id, revision: t.revision, desfaz: t.auto && t.temDesfazer });

type Lista = TramaDoNarrador[];
export function useTramasDaCena({ campaignId, sceneId, versao, versaoVolta, onErro }: {
  campaignId: string; sceneId: string | null; versao: number; versaoVolta: number; onErro: (erro: string) => void;
}): DadosDasTramas {
  const [lido, setLido] = useState<{ cena: string; dados: TramasDaCena } | null>(null);
  const [tramas, setTramas] = useState<Lista>([]);
  const confirmadas = useRef<Lista>([]);
  const pendentes = useRef<{ aplica: (l: Lista) => Lista }[]>([]);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const cena = useRef(sceneId), leitura = useRef(0), devendo = useRef(false), erroRef = useRef(onErro);
  cena.current = sceneId; erroRef.current = onErro;

  const mostrar = useCallback(() => setTramas(pendentes.current.reduce((l, p) => p.aplica(l), confirmadas.current)), []);

  const reler = useCallback(async (primeira = false) => {
    if (!sceneId) return;
    if (pendentes.current.length) { devendo.current = true; return; }
    const n = ++leitura.current;
    const r: Resposta<TramasDaCena> = await (primeira ? lerDaMesa(campaignId, "tramas", sceneId) : lerTramasAction({ campaignId, sceneId })).catch(() => FALHA);
    if (n !== leitura.current || cena.current !== sceneId) return;
    // Com gravação em curso a leitura pode ser de antes dela.
    if (pendentes.current.length) { devendo.current = true; return; }
    if (!r.ok) return;
    confirmadas.current = r.dados.narrador ? r.dados.tramas : [];
    setLido({ cena: sceneId, dados: r.dados });
    mostrar();
  }, [campaignId, sceneId, mostrar]);
  const relerRef = useRef(reler);
  relerRef.current = reler;

  useEffect(() => {
    ++leitura.current;
    confirmadas.current = []; pendentes.current = []; devendo.current = false;
    setLido(null); setTramas([]);
    void reler(true);
    return () => { ++leitura.current; };
  }, [reler]);
  const versaoRef = useRef(versao);
  useEffect(() => {
    if (versaoRef.current === versao) return;
    versaoRef.current = versao;
    void reler();
  }, [versao, reler]);

  // Volta de queda do canal: relê pela rota, em paralelo com as outras releituras.
  const voltaRef = useRef(versaoVolta);
  useEffect(() => {
    if (voltaRef.current === versaoVolta) return;
    voltaRef.current = versaoVolta;
    void reler(true);
  }, [versaoVolta, reler]);

  /** Uma gravação de cada vez. `aplica` mostra o resultado esperado até ela terminar. */
  const enfileirar = useCallback(<T,>(aplica: (l: Lista) => Lista, tarefa: () => Promise<Resposta<T>>, receber: (dados: T) => void): Promise<Resposta<T>> => {
    const item = { aplica }, onde = cena.current;
    pendentes.current.push(item);
    mostrar();
    const vez = fila.current.then(async () => {
      if (cena.current !== onde) return FALHA;
      const r = await tarefa().catch(() => FALHA);
      if (cena.current !== onde) return r;
      ++leitura.current;
      pendentes.current = pendentes.current.filter((p) => p !== item);
      if (r.ok) receber(r.dados); else devendo.current = true;
      mostrar();
      if (devendo.current && !pendentes.current.length) { devendo.current = false; void relerRef.current(); }
      return r;
    });
    fila.current = vez;
    return vez;
  }, [mostrar]);
  const confirmar = useCallback((t: TramaDoNarrador) => {
    const l = confirmadas.current;
    confirmadas.current = l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t];
  }, []);
  const semPedido = useCallback((id: string) => setLido((v) => (v ? { ...v, dados: { ...v.dados, pedidos: v.dados.pedidos.filter((p) => p.id !== id) } as TramasDaCena } : v)), []);
  const avisar = (r: Resposta<unknown>) => { if (!r.ok) erroRef.current(r.erro); };

  const criar = useCallback((m: ModeloTrama) => {
    const id = crypto.randomUUID(), { trama, ponto } = tramaDoModelo(id, m);
    void enfileirar((l) => [...l, trama], () => gravarTramaAction({ campaignId, sceneId: sceneId!, id, nova: true, muda: { nome: trama.nome, classe: trama.classe, malha: trama.malha } }), confirmar).then(avisar);
    return { id, ponto };
  }, [campaignId, sceneId, confirmar, enfileirar]);

  const mexer = useCallback<DadosDasTramas["mexer"]>((id, fn, semPasso) => {
    void enfileirar<TramaDoNarrador | null>(
      (l) => l.map((t) => (t.id === id ? comMudanca(t, fn(t), semPasso) : t)),
      async () => {
        const atual = confirmadas.current.find((t) => t.id === id), muda = atual ? fn(atual) : null;
        return muda ? gravarTramaAction({ campaignId, sceneId: sceneId!, id, muda, passo: !semPasso }) : { ok: true, dados: null };
      },
      (t) => { if (t) confirmar(t); },
    ).then(avisar);
  }, [campaignId, sceneId, confirmar, enfileirar]);

  const remover = useCallback((id: string) => {
    void enfileirar((l) => l.filter((t) => t.id !== id), () => removerTramaAction({ campaignId, id }), () => { confirmadas.current = confirmadas.current.filter((t) => t.id !== id); }).then(avisar);
  }, [campaignId, enfileirar]);

  const liberar = useCallback<DadosDasTramas["liberar"]>((p, o) =>
    enfileirar((l) => l, () => liberarPedidoAction({ campaignId, sceneId: sceneId!, pedidoId: p.id, ...o }), (d) => { confirmar(d.trama); semPedido(p.id); }),
  [campaignId, sceneId, confirmar, enfileirar, semPedido]);
  const desfazer = useCallback<DadosDasTramas["desfazer"]>((id, pedidoId) =>
    enfileirar((l) => l, () => desfazerTramaAction({ campaignId, sceneId: sceneId!, id, pedidoId }), (d) => { confirmar(d.trama); if (pedidoId) semPedido(pedidoId); }),
  [campaignId, sceneId, confirmar, enfileirar, semPedido]);

  const recusar = useCallback<DadosDasTramas["recusar"]>(async (p) => {
    const r = await tirarPedidoAction({ campaignId, pedidoId: p.id, ...(p.pagos ? { pagos: p.pagos } : {}) }).catch(() => FALHA);
    if (r.ok) semPedido(p.id); else void relerRef.current();
    return r;
  }, [campaignId, semPedido]);

  const pedir = useCallback<DadosDasTramas["pedir"]>(async (tramaId, tokenId, pedido) => {
    const onde = sceneId, r = await pedirNaTramaAction({ campaignId, sceneId: sceneId!, tramaId, tokenId, pedido }).catch(() => FALHA);
    if (r.ok && cena.current === onde) {
      // Uma leitura começada antes do pedido não pode apagá-lo.
      ++leitura.current;
      setLido((v) => (v ? { ...v, dados: { ...v.dados, pedidos: [...v.dados.pedidos.filter((p) => p.id !== r.dados.id), r.dados] } as TramasDaCena } : v));
    }
    if (cena.current === onde) void relerRef.current();
    return r;
  }, [campaignId, sceneId]);

  const dados = lido?.cena === sceneId ? lido.dados : null, narra = !!dados?.narrador;
  const vistas = useMemo(() => (!dados ? [] : dados.narrador ? tramas.map(paraJogador) : dados.tramas), [dados, tramas]);
  return useMemo(() => ({
    carregado: !!dados, tramas: narra ? tramas : [], vistas, pedidos: dados?.pedidos ?? [], criar, mexer, remover, liberar, recusar, desfazer, pedir,
  }), [dados, narra, tramas, vistas, criar, mexer, remover, liberar, recusar, desfazer, pedir]);
}
