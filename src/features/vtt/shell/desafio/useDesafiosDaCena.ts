"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import {
  encerrarAcessoAction, gravarDesafioAction, lerDesafiosAction, tentarAcessoAction, type PortaDepois,
} from "../../acoes/desafioActions";
import { aplicarNoDesafio, type DesafioAcesso, type DesafioGravado, fotoDoDesafio } from "../../dominio/desafioAcesso";
import type { EstadoPorta } from "../../dominio/paredes";

interface Foto { desafio: DesafioGravado | null; estado: EstadoPorta }
type Resposta<T = PortaDepois> = { ok: true; dados: T } | { ok: false; erro: string };
const FALHA = { ok: false as const, erro: "Falha de rede." };

/**
 * Desafios de acesso da cena, por porta: leitura, aviso de mudança
 * (`versao`, que vem do canal das paredes) e escrita.
 *
 * O narrador muda na hora e o servidor confirma. O jogador espera a
 * resposta: é ela que diz a Leitura.
 */
export function useDesafiosDaCena({ campaignId, sceneId, versao, versaoVolta, onPorta, onRecusa }: {
  campaignId: string; sceneId: string | null; versao: number; versaoVolta: number;
  /** Estado da porta que muda junto com o desafio; `revision` nula enquanto o servidor não confirma. */
  onPorta: (id: string, estado: EstadoPorta, revision: number | null) => void;
  /** O servidor recusou uma escrita: as portas precisam ser relidas. */
  onRecusa: () => void;
}) {
  const [desafios, setDesafios] = useState<ReadonlyMap<string, DesafioAcesso>>(() => new Map());
  const desafiosRef = useRef(desafios);
  const cenaRef = useRef(sceneId);
  cenaRef.current = sceneId;
  const leituraRef = useRef(0);
  const onPortaRef = useRef(onPorta);
  onPortaRef.current = onPorta;
  const onRecusaRef = useRef(onRecusa);
  onRecusaRef.current = onRecusa;
  /** Escritas do narrador vão uma atrás da outra: a resposta de uma nunca passa por cima da seguinte. */
  const filaRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendentesRef = useRef(0);
  const [desfazer, setDesfazer] = useState<ReadonlyMap<string, Foto[]>>(() => new Map());

  const guardar = useCallback((m: Map<string, DesafioAcesso>) => { desafiosRef.current = m; setDesafios(m); }, []);
  const por = useCallback((id: string, d: DesafioAcesso | null) => {
    const m = new Map(desafiosRef.current);
    if (d) m.set(id, d); else m.delete(id);
    guardar(m);
  }, [guardar]);
  const esquecerDesfazer = useCallback((id: string) => setDesfazer((h) => {
    if (!h.has(id)) return h;
    const m = new Map(h); m.delete(id); return m;
  }), []);

  const reler = useCallback(async (primeira = false) => {
    if (!sceneId) return;
    const seq = ++leituraRef.current;
    const r = await (primeira ? lerDaMesa(campaignId, "desafios", sceneId) : lerDesafiosAction({ campaignId, sceneId })).catch(() => FALHA);
    // Com escrita em curso a leitura pode ser de antes dela: a resposta da escrita é que vale.
    if (seq !== leituraRef.current || cenaRef.current !== sceneId || !r.ok || pendentesRef.current > 0) return;
    for (const d of r.dados) {
      // Tentativa nova de alguém: desfazer uma mudança antiga a apagaria.
      const antes = desafiosRef.current.get(d.id);
      if (antes && d.leituras.length > antes.leituras.length) esquecerDesfazer(d.id);
    }
    guardar(new Map(r.dados.map((d) => [d.id, d])));
  }, [campaignId, sceneId, guardar, esquecerDesfazer]);

  useEffect(() => {
    ++leituraRef.current;
    guardar(new Map());
    setDesfazer(new Map());
    void reler(true);
    return () => { ++leituraRef.current; };
  }, [reler, guardar]);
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

  const receber = useCallback((id: string, r: Resposta) => {
    if (!r.ok) return;
    ++leituraRef.current;
    por(id, r.dados.desafio);
    onPortaRef.current(id, r.dados.estado, r.dados.revision);
  }, [por]);

  const escrever = useCallback((id: string, desafio: Partial<DesafioGravado> | null, estado?: EstadoPorta): Promise<Resposta> => {
    const cena = sceneId;
    por(id, desafio ? aplicarNoDesafio(desafiosRef.current.get(id) ?? null, id, desafio) : null);
    if (estado) onPortaRef.current(id, estado, null);
    pendentesRef.current++;
    const vez = filaRef.current.then(async () => {
      const r = await gravarDesafioAction({ campaignId, portaId: id, desafio, estado }).catch(() => FALHA);
      pendentesRef.current--;
      if (cenaRef.current !== cena) return r;
      if (!r.ok) { void reler(); onRecusaRef.current(); }
      else if (pendentesRef.current === 0) receber(id, r);
      else onPortaRef.current(id, r.dados.estado, r.dados.revision);
      return r;
    });
    filaRef.current = vez;
    return vez;
  }, [campaignId, sceneId, por, receber, reler]);

  /** Mudança do narrador. `desfazivel`: o estado da porta antes dela, para o Desfazer trazer tudo de volta. */
  const gravar = useCallback((id: string, desafio: Partial<DesafioGravado> | null, op?: { estado?: EstadoPorta; desfazivel?: EstadoPorta }) => {
    if (op?.desfazivel) {
      const d = desafiosRef.current.get(id);
      const foto: Foto = { desafio: d ? fotoDoDesafio(d) : null, estado: op.desfazivel };
      setDesfazer((h) => new Map(h).set(id, [...(h.get(id) ?? []), foto].slice(-20)));
    }
    return escrever(id, desafio, op?.estado);
  }, [escrever]);

  const voltar = useCallback((id: string): Promise<Resposta> | null => {
    const pilha = desfazer.get(id);
    const foto = pilha?.[pilha.length - 1];
    if (!pilha || !foto) return null;
    setDesfazer((h) => { const m = new Map(h); if (pilha.length > 1) m.set(id, pilha.slice(0, -1)); else m.delete(id); return m; });
    return escrever(id, foto.desafio, foto.estado);
  }, [desfazer, escrever]);

  const tentar = useCallback(async (id: string, tokenId: string, combinacao: number[], auxilios: number) => {
    const d = desafiosRef.current.get(id);
    if (!d) return { ok: false as const, erro: "Esta porta não tem desafio." };
    const r = await tentarAcessoAction({ campaignId, portaId: id, tokenId, mecanica: d.mecanica, combinacao, auxilios }).catch(() => FALHA);
    receber(id, r);
    if (!r.ok) void reler();
    return r;
  }, [campaignId, receber, reler]);

  const encerrar = useCallback(async (id: string, tokenId: string) => {
    const r = await encerrarAcessoAction({ campaignId, portaId: id, tokenId }).catch(() => FALHA);
    receber(id, r);
    if (!r.ok) void reler();
    return r;
  }, [campaignId, receber, reler]);

  return useMemo(() => ({
    desafios, gravar, tentar, encerrar, voltar, esquecerDesfazer,
    temDesfazer: (id: string) => (desfazer.get(id)?.length ?? 0) > 0,
  }), [desafios, gravar, tentar, encerrar, voltar, esquecerDesfazer, desfazer]);
}
export type DesafiosDaCena = ReturnType<typeof useDesafiosDaCena>;
