"use client";

/**
 * O Dado Normal e o de Sobrecarga num teste que a ação resolve de uma vez
 * (resistir, reagir com magia, veneno, Trama): quem é magista rola os dois e,
 * se a troca muda o resultado, escolhe antes de a ação valer.
 *
 * Quem rola nem sempre é quem testa. A pergunta vai para a tela de quem
 * controla o personagem; o narrador vê e pode responder no lugar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { magistasDaCenaAction, pagarDadoAction, voltarDadosAction } from "../acoes/dadoActions";
import { useRolarNaMesa } from "../dados3d/ContextoMesaDados";
import { decidirDado } from "../dados3d/escolhaDeDados";
import { BotaoDoDadoDeSobrecarga } from "./BotaoDeSurto";
import { useRecursosDoToken } from "./CartaoDeRecursos";
import { type ComEscolha, type Escolha, type ParDoTeste, comD4DeIntegridade, comEscolhas, recibosDe } from "./dadoDeSobrecarga";
import { Espera, Vao } from "./FaixaDaTroca";
import type { Pergunta, RecadoDoDado } from "./recadoDoDado";
import { useLugarDaFaixa } from "./useLugarDaFaixa";

/** Quanto se espera por quem escolhe. */
const ESPERA_MS = 60_000;

export interface EscolhaDoDado {
  /** Rola os dois dados: para o que fica na mão. */ magista: (tokenId: string) => boolean;
  /** O mesmo, na hora de lançar: espera a lista chegar. */ saoMagistas: (tokenIds: readonly string[]) => Promise<boolean[]>;
  /** Chama a ação com os pares e, se a troca mudar o resultado, pergunta a quem testa. */
  escolher: <R extends ComEscolha>(pares: ParDoTeste[], agir: (pares: ParDoTeste[]) => Promise<R>) => Promise<R>;
  /** A que está à vista desta pessoa. */ pergunta: Pergunta | null;
  responder: (q: Pergunta, usar: boolean) => Promise<void>;
  decide: (tokenId: string) => boolean;
  narrador: boolean; pagando: boolean; campaignId: string; onErro: (e: string) => void;
}

export function useEscolhaDoDado(p: {
  campaignId: string; sceneId: string | null; narrador: boolean; /** Quem está na cena, e de que lado. */ tokens: readonly { id: string; lado: string }[]; rodada: number;
  podeComandar: (tokenId: string) => boolean; onErro: (e: string) => void;
  /** `enviar` leva às outras telas; o canal chama `receber`. */ canal: { enviar: (r: RecadoDoDado) => void; receber: (r: RecadoDoDado) => void };
}): EscolhaDoDado {
  const { campaignId, sceneId, narrador, tokens, rodada, canal, onErro } = p, rolar = useRolarNaMesa();
  const ref = useRef(p);
  ref.current = p;

  const carga = useRef<Promise<ReadonlySet<string> | null>>(Promise.resolve(null));
  const [magistas, setMagistas] = useState<ReadonlySet<string>>(new Set()), quem = tokens.map((t) => t.id).join();
  useEffect(() => {
    if (!sceneId) return;
    let vale = true;
    const ler = async (vez = 0): Promise<ReadonlySet<string> | null> => {
      const r = await magistasDaCenaAction({ campaignId, sceneId }).catch(() => null);
      return r?.ok && r.dados ? new Set(r.dados) : vez < 2 && vale ? ler(vez + 1) : null;
    };
    const lendo = ler();
    carga.current = lendo;
    void lendo.then((s) => { if (vale && s) setMagistas(s); });
    return () => { vale = false; };
  }, [campaignId, sceneId, quem, rodada]);
  const magista = useCallback((id: string) => magistas.has(id), [magistas]), magistasRef = useRef(magistas);
  magistasRef.current = magistas;
  const saoMagistas = useCallback(async (ids: readonly string[]) => {
    const lista = await carga.current ?? magistasRef.current;
    return ids.map((id) => lista.has(id));
  }, []);
  const decide = useCallback((id: string) => (narrador ? tokens.find((t) => t.id === id)?.lado !== "pj" : p.podeComandar(id)), [narrador, tokens, p.podeComandar]); // eslint-disable-line react-hooks/exhaustive-deps -- a função já vem estável

  const [perguntas, setPerguntas] = useState<readonly Pergunta[]>([]), [pagando, setPagando] = useState(false);
  const esperam = useRef(new Map<string, (pago: string | null) => void>()), minhas = useRef(new Set<string>());
  const fechar = useCallback((id: string, pago: string | null) => {
    setPerguntas((l) => l.filter((x) => x.id !== id));
    const f = esperam.current.get(id);
    esperam.current.delete(id);
    if (f) f(pago);
    // Outra resposta chegou antes: o ponto desta não foi usado.
    else if (pago && minhas.current.has(id)) void voltarDadosAction({ campaignId, recibos: [pago] });
  }, [campaignId]);
  useEffect(() => {
    canal.receber = (r) => {
      if ("solta" in r) decidirDado(null);
      else if ("resposta" in r) fechar(r.resposta.id, r.resposta.pago);
      else if (ref.current.narrador || ref.current.podeComandar(r.pergunta.tokenId)) {
        setPerguntas((l) => [...l.filter((x) => x.id !== r.pergunta.id), r.pergunta]);
        setTimeout(() => setPerguntas((l) => l.filter((x) => x.id !== r.pergunta.id)), Math.max(0, Math.min(ESPERA_MS, r.pergunta.ate - Date.now())));
      }
    };
    return () => { canal.receber = () => {}; };
  }, [canal, fechar]);

  const perguntar = useCallback((e: Escolha) => new Promise<string | null>((pronto) => {
    const q: Pergunta = { ...e, id: crypto.randomUUID(), ate: Date.now() + ESPERA_MS };
    minhas.current.add(q.id);
    const prazo = setTimeout(() => { fechar(q.id, null); canal.enviar({ resposta: { id: q.id, pago: null } }); }, ESPERA_MS);
    esperam.current.set(q.id, (pago) => { clearTimeout(prazo); pronto(pago); });
    setPerguntas((l) => [...l, q]);
    if (!decide(q.tokenId)) canal.enviar({ pergunta: q });
  }), [canal, decide, fechar]);
  const escolher: EscolhaDoDado["escolher"] = useCallback(async (pares, agir) => {
    const tinha = pares.some((x) => typeof x.outro === "number");
    const desistir = () => { const recibos = recibosDe(pares); if (recibos.length) void voltarDadosAction({ campaignId, recibos }).catch(() => undefined); };
    try {
      const r = await comEscolhas(pares, agir, perguntar);
      if (!r.ok && !r.precisaD4) desistir();
      return r;
    } catch (e) {
      desistir();
      throw e;
    } finally {
      if (tinha) { decidirDado(null); canal.enviar({ solta: true }); }
    }
  }, [campaignId, canal, perguntar]);

  const emCurso = useRef(false);
  const responder = useCallback(async (q: Pergunta, usar: boolean) => {
    if (emCurso.current || !sceneId) return;
    emCurso.current = true; setPagando(true);
    try {
      let pago: string | null = null;
      if (usar) {
        const lancar = async (dados: { lados: number }[], cor: string, forca: number) => {
          if (!rolar) throw new Error("A mesa de dados não abriu.");
          return (await rolar(dados.map((d, i) => ({ id: `integridade-${i}`, sides: d.lados })), cor, forca, "public", { mao: q.tokenId })).map((d) => d.value);
        };
        const r = await comD4DeIntegridade((d4) => pagarDadoAction({ campaignId, sceneId, tokenId: q.tokenId, ...(d4 ? { d4 } : {}) }), lancar, 0);
        if (!r.ok || !r.dados) { onErro(r.erro ?? "Falha de rede."); return; }
        pago = r.dados;
      }
      if (!esperam.current.has(q.id)) canal.enviar({ resposta: { id: q.id, pago } });
      else if (!decide(q.tokenId)) canal.enviar({ resposta: { id: q.id, pago: null } });
      fechar(q.id, pago);
    } catch (e) {
      onErro(e instanceof Error ? e.message : "Falha de rede.");
    } finally { emCurso.current = false; setPagando(false); }
  }, [campaignId, sceneId, rolar, canal, decide, fechar, onErro]);

  const pergunta = perguntas.find((q) => decide(q.tokenId)) ?? perguntas[0] ?? null;
  return useMemo(() => ({ magista, saoMagistas, escolher, pergunta, responder, decide, narrador, pagando, campaignId, onErro }), [magista, saoMagistas, escolher, pergunta, responder, decide, narrador, pagando, campaignId, onErro]);
}

/** No lugar da faixa do teste, enquanto quem testa escolhe o dado. */
export function FaixaDoDado({ escolha, pergunta: q }: { escolha: EscolhaDoDado; pergunta: Pergunta }) {
  const lugar = useLugarDaFaixa(), { narrador, pagando, campaignId, onErro } = escolha, [por, setPor] = useState<string | null>(null);
  const decide = escolha.decide(q.tokenId) || (narrador && por === q.id), ficha = useRecursosDoToken(campaignId, decide ? q.tokenId : null, 0, onErro).dados?.character;
  return (
    <div {...lugar} className="fa" role="dialog" aria-label="Escolher o dado" data-testid="escolha-do-dado">
      <div className="jb"><div className="ji">
        {decide ? (
          <div className="inf">
            <span className="rot2">{q.nome}</span>
            <button type="button" className="u opc" disabled={pagando} onClick={() => void escolha.responder(q, false)} data-testid="dado-ficar">Ficar com {q.de}</button>
            <BotaoDoDadoDeSobrecarga de={q.de} para={q.para} ficha={ficha} ocupada={pagando} onUsar={() => void escolha.responder(q, true)} testid="dado-sobrecarga" />
          </div>
        ) : (
          <div className="inf p" style={narrador ? { justifyContent: "flex-start", paddingLeft: 24 } : undefined}>
            <Espera>{q.nome} escolhe o dado</Espera>
            {narrador && <><Vao /><button type="button" className="botao botao--neutro botao--m" onClick={() => setPor(q.id)} data-testid="dado-responder">Responder por {q.nome}</button></>}
          </div>
        )}
      </div></div>
    </div>
  );
}
