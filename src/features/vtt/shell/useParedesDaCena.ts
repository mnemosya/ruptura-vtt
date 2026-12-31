"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lerDaMesa } from "@/features/vtt/leituras/lerDaMesa";
import { getBrowserSupabaseClient } from "@/lib/supabase/browserClient";
import type { CargaInicial } from "../acoes/cargaCena";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type AberturaParede, barreirasDasParedes, passagensPorJanela, trechosFechados, type EstadoPorta, type ParedeCena, type TipoAbertura, type TipoTraco } from "../dominio/paredes";
import {
  atualizarAberturaAction, atualizarParedeAction, criarAberturaAction, criarParedeAction, definirParedesVisiveisAction, definirVisaoAction, esquecerExploradoAction,
  lerExploradoAction, lerParedesAction, marcarExploradoAction, usarPortaAction,
  removerAberturaAction, removerParedeAction,
} from "../acoes/paredeActions";

const SEM_PAREDES: readonly ParedeCena[] = [];

/**
 * Paredes e aberturas da cena: leitura, aviso de mudança por canal privado e escrita do narrador.
 *
 * `inicial` é o que veio junto com a cena: com ele a visão já vale no
 * primeiro quadro, e a releitura só confere o que mudou no caminho.
 * `magicas` barram o movimento sem fazer parte da planta: não se editam.
 */
export function useParedesDaCena(campaignId: string, sceneId: string | null, inicial: CargaInicial | null, magicas: readonly ParedeCena[] = SEM_PAREDES) {
  const [paredes, setParedes] = useState<ParedeCena[]>([]);
  const [aberturas, setAberturas] = useState<AberturaParede[]>([]);
  const [visaoLigada, setVisaoLigada] = useState(false);
  /** Paredes à vista no jogo; desligado quando a imagem do mapa já as mostra. */
  const [paredesVisiveis, setParedesVisiveis] = useState(true);
  /** Cena cuja primeira leitura já chegou. Antes disso não se sabe se a visão está ligada. */
  const [carregadoDe, setCarregadoDe] = useState<string | null>(null);
  /** Sobe quando um desafio de acesso muda: ele usa este mesmo canal (`useDesafiosDaCena`). */
  const [versaoDesafios, setVersaoDesafios] = useState(0);
  /** Sobe quando uma Trama da cena, ou um pedido nela, muda: mesmo canal (`useTramaDaCena`). */
  const [versaoTrama, setVersaoTrama] = useState(0);
  /** Sobe quando o canal volta de uma queda: desafios e Tramas releem pela rota, fora da fila de actions. */
  const [versaoVolta, setVersaoVolta] = useState(0);
  /** Sobe quando o narrador esquece o explorado: a última posição dos inimigos vai junto. */
  const [versaoEsquecida, setVersaoEsquecida] = useState(0);
  /** Células já vistas pelo grupo, como "q,r". */
  const [explorado, setExplorado] = useState<ReadonlySet<string>>(() => new Set());
  const exploradoRef = useRef(explorado);
  exploradoRef.current = explorado;
  const leituraExploradoRef = useRef(0);
  const [erro, setErro] = useState<string | null>(null);
  const sceneIdRef = useRef(sceneId);
  sceneIdRef.current = sceneId;
  const paredesRef = useRef(paredes);
  paredesRef.current = paredes;
  const aberturasRef = useRef(aberturas);
  aberturasRef.current = aberturas;
  const leituraRef = useRef(0);
  const inicialRef = useRef(inicial);
  inicialRef.current = inicial;

  // Durante o render, não num efeito: um efeito deixaria passar um quadro no escuro.
  const [semeado, setSemeado] = useState<CargaInicial | null>(null);
  if (sceneId && inicial && inicial !== semeado) {
    setSemeado(inicial);
    if (inicial.paredes) {
      setParedes(inicial.paredes.paredes); setAberturas(inicial.paredes.aberturas);
      setVisaoLigada(inicial.paredes.visaoLigada); setParedesVisiveis(inicial.paredes.paredesVisiveis);
      setCarregadoDe(sceneId); setErro(null);
    }
    if (inicial.explorado) setExplorado(new Set(inicial.explorado.map(([q, r]) => `${q},${r}`)));
  }

  /** Só a primeira leitura sai da fila de actions; as outras podem vir atrás de uma escrita. */
  const reler = useCallback(async (primeira = false) => {
    if (!sceneId) return;
    const sequencia = ++leituraRef.current;
    try {
      const r = await (primeira ? lerDaMesa(campaignId, "paredes", sceneId) : lerParedesAction({ campaignId, sceneId }));
      if (sequencia !== leituraRef.current || sceneIdRef.current !== sceneId) return;
      if (r.ok) {
        setParedes(r.dados.paredes); setAberturas(r.dados.aberturas); setVisaoLigada(r.dados.visaoLigada);
        setParedesVisiveis(r.dados.paredesVisiveis); setCarregadoDe(sceneId); setErro(null);
      } else setErro(r.erro);
    } catch { if (sequencia === leituraRef.current && sceneIdRef.current === sceneId) setErro("Falha ao carregar paredes."); }
  }, [campaignId, sceneId]);

  const relerExplorado = useCallback(async (primeira = false) => {
    if (!sceneId) return;
    const sequencia = ++leituraExploradoRef.current;
    try {
      const r = await (primeira ? lerDaMesa(campaignId, "explorado", sceneId) : lerExploradoAction({ campaignId, sceneId }));
      if (sequencia !== leituraExploradoRef.current || sceneIdRef.current !== sceneId || !r.ok) return;
      setExplorado(new Set(r.dados.celulas.map(([q, rr]) => `${q},${rr}`)));
    } catch { /* fica o que já havia; a próxima reconexão relê */ }
  }, [campaignId, sceneId]);

  useEffect(() => {
    ++leituraRef.current;
    ++leituraExploradoRef.current;
    const semente = sceneId ? inicialRef.current : null;
    if (!semente?.explorado) setExplorado(new Set());
    if (!semente?.paredes) {
      setCarregadoDe(null); // volta a uma cena já lida sem semente: escuro até reler
      setParedes([]);
      setAberturas([]);
      setVisaoLigada(false);
      setParedesVisiveis(true);
    }
    setErro(null);
    if (!sceneId) return;
    const client = getBrowserSupabaseClient();
    let primeira = true;
    const canal = client?.channel(`campaign:${campaignId}:scene:${sceneId}:vtt:walls-changed`, { config: { private: true } })
      .on("broadcast", { event: "walls_changed" }, () => { void reler(); })
      .on("broadcast", { event: "access_changed" }, () => setVersaoDesafios((v) => v + 1))
      .on("broadcast", { event: "trama_changed" }, () => setVersaoTrama((v) => v + 1))
      .on("broadcast", { event: "explored_changed" }, (msg: { payload?: { esquecer?: boolean; celulas?: unknown } }) => {
        const p = msg.payload;
        if (p?.esquecer) { ++leituraExploradoRef.current; setExplorado(new Set()); setVersaoEsquecida((v) => v + 1); return; }
        if (!Array.isArray(p?.celulas)) return;
        const novas = (p.celulas as unknown[]).filter((c): c is [number, number] =>
          Array.isArray(c) && c.length === 2 && Number.isInteger(c[0]) && Number.isInteger(c[1]));
        if (!novas.length) return;
        setExplorado((atual) => {
          const faltam = novas.filter(([q, r]) => !atual.has(`${q},${r}`));
          if (!faltam.length) return atual;
          const prox = new Set(atual);
          for (const [q, r] of faltam) prox.add(`${q},${r}`);
          return prox;
        });
      })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (primeira) primeira = false;
        else { void reler(true); void relerExplorado(true); setVersaoVolta((v) => v + 1); } // reconexão: recupera o que passou
      });
    void reler(true);
    void relerExplorado(true);
    return () => { ++leituraRef.current; if (canal && client) void client.removeChannel(canal); };
  }, [campaignId, sceneId, reler, relerExplorado]);

  // A primeira leitura falhou: o jogador ficaria no escuro até recarregar a página.
  useEffect(() => {
    if (!erro || !sceneId || carregadoDe === sceneId) return;
    const t = window.setInterval(() => { void reler(); }, 3000);
    return () => window.clearInterval(t);
  }, [erro, sceneId, carregadoDe, reler]);

  /** Soma ao explorado o que os personagens veem agora. Só manda as células que faltam. */
  const marcarExplorado = useCallback(async (celulas: readonly string[]) => {
    if (!sceneId) return;
    const faltam = celulas.filter((k) => !exploradoRef.current.has(k));
    if (!faltam.length) return;
    setExplorado((atual) => {
      const prox = new Set(atual);
      for (const k of faltam) prox.add(k);
      return prox;
    });
    try {
      for (let i = 0; i < faltam.length; i += 5000) {
        const lote = faltam.slice(i, i + 5000).map((k) => k.split(",").map(Number) as [number, number]);
        const r = await marcarExploradoAction({ campaignId, sceneId, celulas: lote });
        if (!r.ok) { void relerExplorado(); return; }
      }
    } catch { void relerExplorado(); }
  }, [campaignId, sceneId, relerExplorado]);

  /** Porta no jogo: muda na hora e volta se o servidor recusar. */
  const usarPorta = useCallback(async (id: string, estado: EstadoPorta) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    const antes = aberturasRef.current.find((a) => a.id === id);
    if (!antes) return { ok: false as const, erro: "Porta não encontrada." };
    ++leituraRef.current;
    setAberturas((l) => l.map((a) => (a.id === id ? { ...a, estado } : a)));
    try {
      const r = await usarPortaAction({ campaignId, id, estado });
      if (sceneIdRef.current !== sceneId) return r;
      if (r.ok) setAberturas((l) => l.map((a) => (a.id === id ? { ...a, estado: r.dados.estado, revision: r.dados.revision } : a)));
      else setAberturas((l) => l.map((a) => (a.id === id ? { ...a, estado: antes.estado } : a)));
      return r;
    } catch {
      setAberturas((l) => l.map((a) => (a.id === id ? { ...a, estado: antes.estado } : a)));
      return { ok: false as const, erro: "Falha de rede." };
    }
  }, [campaignId, sceneId]);

  /** Estado de porta mudado pelo desafio de acesso. Sem `revision`, ainda falta o servidor confirmar. */
  const aplicarPorta = useCallback((id: string, estado: EstadoPorta, revision: number | null) => {
    ++leituraRef.current;
    setAberturas((l) => l.map((a) => (a.id === id && (revision === null || a.revision <= revision)
      ? { ...a, estado, revision: revision ?? a.revision } : a)));
  }, []);

  const esquecerExplorado = useCallback(async () => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    ++leituraExploradoRef.current;
    setExplorado(new Set());
    try {
      const r = await esquecerExploradoAction({ campaignId, sceneId });
      if (r.ok) setVersaoEsquecida((v) => v + 1);
      else { setErro(r.erro); void relerExplorado(); }
      return r;
    } catch { setErro("Falha de rede ao esquecer o explorado."); void relerExplorado(); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, relerExplorado]);

  const aplicar = useCallback((fn: (a: ParedeCena[]) => ParedeCena[]) => {
    ++leituraRef.current;
    setParedes(fn);
    setErro(null);
  }, []);

  const criar = useCallback(async (pontos: PontoAxial[], tipo: TipoTraco = "parede", bloqueiaMovimento = true) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await criarParedeAction({ campaignId, sceneId, tipo, pontos, bloqueiaMovimento });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) aplicar((a) => [...a.filter((x) => x.id !== r.dados.id), r.dados]);
        else setErro(r.erro);
      }
      return r;
    } catch { setErro("Falha de rede ao criar parede."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicar]);

  const atualizar = useCallback(async (id: string, revision: number, patch: { pontos?: PontoAxial[]; bloqueiaMovimento?: boolean }) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await atualizarParedeAction({ campaignId, sceneId, id, revision, ...patch });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) aplicar((a) => a.map((x) => x.id === id ? r.dados : x));
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao editar parede."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicar, reler]);

  const remover = useCallback(async (id: string, revision: number) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await removerParedeAction({ campaignId, sceneId, id, revision });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) { aplicar((a) => a.filter((x) => x.id !== id)); setAberturas((a) => a.filter((x) => x.paredeId !== id)); }
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao remover parede."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicar, reler]);

  const aplicarAberturas = useCallback((fn: (a: AberturaParede[]) => AberturaParede[]) => {
    ++leituraRef.current;
    setAberturas(fn);
    setErro(null);
  }, []);

  const criarAbertura = useCallback(async (dados: {
    paredeId: string; tipo: TipoAbertura; segmento: number; t: number; larguraM: number; estado: EstadoPorta | null;
  }) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await criarAberturaAction({ campaignId, sceneId, ...dados });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) aplicarAberturas((a) => [...a.filter((x) => x.id !== r.dados.id), r.dados]);
        else setErro(r.erro);
      }
      return r;
    } catch { setErro("Falha de rede ao colocar abertura."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicarAberturas]);

  const atualizarAbertura = useCallback(async (id: string, revision: number, patch: { t?: number; larguraM?: number; estado?: EstadoPorta }) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await atualizarAberturaAction({ campaignId, sceneId, id, revision, ...patch });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) aplicarAberturas((a) => a.map((x) => x.id === id ? r.dados : x));
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao editar abertura."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicarAberturas, reler]);

  const removerAbertura = useCallback(async (id: string, revision: number) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    try {
      const r = await removerAberturaAction({ campaignId, sceneId, id, revision });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) aplicarAberturas((a) => a.filter((x) => x.id !== id));
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao tirar abertura."); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, aplicarAberturas, reler]);

  const definirVisao = useCallback(async (ligada: boolean) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    ++leituraRef.current;
    setVisaoLigada(ligada);
    try {
      const r = await definirVisaoAction({ campaignId, sceneId, ligada });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) setVisaoLigada(r.dados.ligada);
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao ligar a visão."); void reler(); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, reler]);

  const definirParedesVisiveis = useCallback(async (visiveis: boolean) => {
    if (!sceneId) return { ok: false as const, erro: "Cena indisponível." };
    ++leituraRef.current;
    setParedesVisiveis(visiveis);
    try {
      const r = await definirParedesVisiveisAction({ campaignId, sceneId, visiveis });
      if (sceneIdRef.current === sceneId) {
        if (r.ok) setParedesVisiveis(r.dados.visiveis);
        else { setErro(r.erro); void reler(); }
      }
      return r;
    } catch { setErro("Falha de rede ao mudar as paredes."); void reler(); return { ok: false as const, erro: "Falha de rede." }; }
  }, [campaignId, sceneId, reler]);

  const todas = useMemo(() => (magicas.length ? [...paredes, ...magicas] : paredes), [paredes, magicas]);
  const barreiras = useMemo(() => barreirasDasParedes(todas, aberturas), [todas, aberturas]);
  const janelas = useMemo(() => passagensPorJanela(paredes, aberturas), [paredes, aberturas]);
  const trechos = useMemo(() => trechosFechados(todas, aberturas), [todas, aberturas]);

  return {
    paredes, paredesRef, aberturas, aberturasRef, barreiras, janelas, trechos, erro, visaoLigada, definirVisao,
    explorado, marcarExplorado, esquecerExplorado, versaoEsquecida, usarPorta, aplicarPorta, versaoDesafios, versaoTrama, versaoVolta, paredesVisiveis, definirParedesVisiveis,
    carregado: !!sceneId && carregadoDe === sceneId,
    criar, atualizar, remover, criarAbertura, atualizarAbertura, removerAbertura, reler,
  };
}
