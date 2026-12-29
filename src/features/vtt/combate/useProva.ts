"use client";

/**
 * As ações menores nesta tela: qual mostrar, o que esta pessoa decide nela e o
 * que a mesa do narrador faz sozinha (esquivar pelos PN, aplicar, empurrar).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  acordarAction, aplicarProvaAction, cancelarProvaAction, danoDaProvaAction, desfazerProvaAction, desfazerReacaoNaProvaAction, liberarProvaAction, opcoesDaProvaAction, reagirNaProvaAction, responderProvaAction, soltarAgarradoAction, tentarAction,
  type PedidoDeProva, type QuemResponde,
} from "../acoes/provaActions";
import { aindaEspera } from "./fora";
import { reacoesRestantes, type EstadoTrilha } from "./modelo";
import { PROVAS, dadosDoEstrangular, ehManobra, faseDaProva, lerProvas, margemDe, pedeCd, type Muda, type ProvaLida, type RespostaDaProva } from "./prova";
import type { Lutador } from "./troca";
import { LAPLACE } from "./magias";
import { type MaisDaReacao, type MesaDaTela, dadosDaReacao } from "./useTroca";

const RESULTADO_MS = 9000;
const COR = { acao: "#00d4ff", pn: "#ff6b7d", resposta: "#9fb4c7", dano: "#ff5f74" };
/** Desfeito o Pacote que a fez falhar, a ação volta e termina outra vez. */
const chaveDoFim = (x: ProvaLida) => `${x.id}:${x.vez ?? 1}`;
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";

export type PedidoDaAcao = Omit<PedidoDeProva, "campaignId" | "sceneId" | "dado">;
export interface Respondida { tokenId: string; resposta: RespostaDaProva; reacao: boolean; ajuste: number; semResposta?: boolean; chaves?: string[] }
export interface ProvaNaTela {
  atual: ProvaLida | null;
  meu: (l: Lutador) => boolean;
  opcoes: (p: ProvaLida) => QuemResponde[] | null;
  /** O PN se esquiva sozinho. */
  sozinho: (p: ProvaLida) => boolean;
  tentar: (p: PedidoDaAcao, forca: number) => Promise<boolean>;
  responder: (p: ProvaLida, r: Respondida[], forca: number) => Promise<void>;
  liberar: (p: ProvaLida, x?: { cd?: number | null; muda?: Muda; itemId?: string | null }) => Promise<void>;
  rolarDano: (p: ProvaLida, forca: number) => Promise<void>;
  cancelar: (p: ProvaLida) => Promise<void>;
  desfazer: (p: ProvaLida) => Promise<void>;
  /** Hesitação e Pacote: uma Reação contra a ação de outra pessoa. */ reagir: (p: ProvaLida, tokenId: string, magia: string, forca: number, mais?: MaisDaReacao) => Promise<void>;
  desfazerReacao: (p: ProvaLida, id: string) => Promise<void>;
}

export function useProva(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean; mesa: MesaDaTela; meu: (l: Lutador) => boolean;
  /** Só o narrador: move quem foi empurrado, manobrou ou saltou. */ valer: (p: ProvaLida) => void;
  onErro: (e: string) => void;
}): ProvaNaTela {
  const { campaignId, sceneId, trilha, narrador, mesa, meu } = p;
  const { registro, receber, reler, fazer, lancar } = mesa;
  const ref = useRef(p);
  ref.current = p;
  const todas = useMemo(() => (sceneId ? lerProvas(registro, sceneId) : []), [registro, sceneId]);

  // ── Qual mostrar ──────────────────────────────────────────────────
  const prontas = useRef<{ cena: string | null; em: Map<string, number> }>({ cena: null, em: new Map() });
  const [agora, setAgora] = useState(0);
  useEffect(() => {
    const primeira = prontas.current.cena !== sceneId;
    if (primeira) prontas.current = { cena: sceneId, em: new Map() };
    let novas = false;
    for (const x of todas) if (x.fim && !prontas.current.em.has(chaveDoFim(x))) { prontas.current.em.set(chaveDoFim(x), primeira && Date.now() - x.mudou > 4000 ? 0 : Date.now()); novas = true; }
    if (novas) setAgora(Date.now());
  }, [todas, sceneId]);
  useEffect(() => {
    const faltam = [...prontas.current.em.values()].map((em) => em + RESULTADO_MS - Date.now()).filter((ms) => ms > 0);
    if (!faltam.length) return;
    const r = setTimeout(() => setAgora(Date.now()), Math.min(...faltam) + 30);
    return () => clearTimeout(r);
  }, [agora]);
  const atual = useMemo(() => {
    const abertas = todas.filter((x) => { const f = faseDaProva(x); return f !== "fim" && f !== "cancelada" && aindaEspera(x, trilha.rodada); });
    const pede = (x: ProvaLida) => { const f = faseDaProva(x); return f === "cd" || f === "liberar" ? narrador : f === "resposta" ? x.rivais.some((r) => !r.respondeu && meu(r.quem)) : f === "dano" && meu(x.de); };
    const minhas = abertas.filter(pede);
    return minhas[minhas.length - 1] ?? abertas[0] ?? todas.find((x) => x.fim && (prontas.current.em.get(chaveDoFim(x)) ?? 0) + RESULTADO_MS > Math.max(agora, Date.now() - 500)) ?? null;
  }, [todas, trilha.rodada, narrador, meu, agora]);

  // ── O que cada um pode responder ──────────────────────────────────
  const [lidos, setLidos] = useState<Record<string, QuemResponde[]>>({});
  const pedidos = useRef(new Set<string>());
  useEffect(() => {
    const f = atual && faseDaProva(atual);
    if (!atual || pedidos.current.has(atual.id) || !(f === "resposta" || (f === "liberar" && atual.acao === "desarmar"))) return;
    if (!atual.rivais.some((r) => narrador || meu(r.quem))) return;
    const id = atual.id;
    pedidos.current.add(id);
    void opcoesDaProvaAction({ campaignId, id }).then((r) => { if (r.ok && r.dados) { const d = r.dados; setLidos((l) => ({ ...l, [id]: d })); } else pedidos.current.delete(id); }).catch(() => { pedidos.current.delete(id); });
  }, [atual, narrador, meu, campaignId]);

  // ── Decisões ──────────────────────────────────────────────────────
  const passo = useCallback((f: () => Promise<{ ok: boolean; erro?: string; dados?: Parameters<typeof receber>[0][number] }>) => fazer(async () => {
    const r = await f();
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [fazer, receber]);
  const tentar = useCallback(async (pedido: PedidoDaAcao, forca: number) => {
    let saiu = false;
    await fazer(async () => {
      if (!sceneId) return "Cena indisponível.";
      const pn = !!ref.current.trilha.participantes.find((x) => x.id === pedido.deTokenId && x.lado !== "pj");
      const [dado] = await lancar([{ lados: 10 }], pn ? COR.pn : COR.acao, forca, "public", { mao: pedido.deTokenId });
      const r = await tentarAction({ ...pedido, campaignId, sceneId, dado });
      if (!r.ok) return erroDe(r);
      receber([r.dados ?? null]);
      saiu = true;
      return null;
    });
    return saiu;
  }, [campaignId, sceneId, fazer, lancar, receber]);
  /** A rolagem que só o narrador viu cai para todos quando ele libera. */
  const guardadas = useRef(new Map<string, (() => void)[]>());
  const guardar = (id: string) => (soltar: () => void) => { guardadas.current.set(id, [...(guardadas.current.get(id) ?? []), soltar]); };
  const responder = useCallback((x: ProvaLida, l: Respondida[], forca: number) => passo(async () => {
    // O PN rola escondido até o narrador liberar.
    const escondido = narrador && !ref.current.trilha.liberacaoAutomatica && l.every((r) => x.rivais.find((q) => q.quem.tokenId === r.tokenId)?.quem.pn), rolam = l.filter((r) => !r.semResposta);
    const faces = rolam.length ? await lancar(rolam.map(() => ({ lados: 10 })), COR.resposta, forca, escondido ? "gm" : "public", escondido ? { guardar: guardar(x.id) } : { mao: rolam[0].tokenId }) : [];
    return responderProvaAction({ campaignId, id: x.id, guardar: escondido, respostas: l.map((r) => ({ tokenId: r.tokenId, resposta: r.resposta, reacao: r.reacao, ajuste: r.ajuste, chaves: r.chaves, dado: r.semResposta ? null : faces[rolam.indexOf(r)] })) });
  }), [campaignId, narrador, passo, lancar]);
  const liberar = useCallback((x: ProvaLida, mais?: { cd?: number | null; muda?: Muda; itemId?: string | null }) => passo(async () => {
    guardadas.current.get(x.id)?.forEach((f) => f());
    guardadas.current.delete(x.id);
    return liberarProvaAction({ campaignId, id: x.id, ...mais });
  }), [campaignId, passo]);
  const rolarDano = useCallback((x: ProvaLida, forca: number) => passo(async () => {
    const n = dadosDoEstrangular(margemDe(x) ?? 0);
    return danoDaProvaAction({ campaignId, id: x.id, dados: await lancar(Array.from({ length: n }, () => ({ lados: 4 })), COR.dano, forca, "public", { mao: x.de.tokenId }) });
  }), [campaignId, passo, lancar]);
  const cancelar = useCallback((x: ProvaLida) => passo(async () => { guardadas.current.delete(x.id); return cancelarProvaAction({ campaignId, id: x.id }); }), [campaignId, passo]);
  const reagir = useCallback((x: ProvaLida, tokenId: string, magia: string, forca: number, mais: MaisDaReacao = {}) => fazer(async () => {
    const r = await reagirNaProvaAction({ campaignId, id: x.id, tokenId, magia, ...(mais.para ? { para: mais.para } : {}), dados: magia === LAPLACE ? [] : await lancar(...dadosDaReacao(magia, tokenId, x.de.tokenId, forca, mais.semOperador)) });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, lancar, receber]);
  const desfazerReacao = useCallback((x: ProvaLida, id: string) => fazer(async () => {
    const r = await desfazerReacaoNaProvaAction({ campaignId, id: x.id, reacao: id });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const desfazer = useCallback((x: ProvaLida) => passo(() => desfazerProvaAction({ campaignId, id: x.id })), [campaignId, passo]);

  // ── O que a mesa do narrador faz sozinha ──────────────────────────
  const sozinho = (x: ProvaLida) => narrador && trilha.defesaAutomatica && ehManobra(x.acao) && x.acao !== "estrangular" && !!x.para?.pn && faseDaProva(x) === "resposta"
    && trilha.participantes.find((q) => q.id === x.para!.tokenId)?.defesaPreferida !== "escolho";
  const sozinhoRef = useRef(sozinho);
  sozinhoRef.current = sozinho;
  const tentadas = useRef(new Set<string>()), valeram = useRef(new Set<string>()), voltaram = useRef(new Set<string>()), jaVistas = useRef<string | null>(null);
  useEffect(() => {
    if (!narrador) return;
    // O que já tinha acabado quando a tela abriu não move ninguém de novo.
    if (jaVistas.current !== sceneId) { jaVistas.current = sceneId; for (const x of todas) { if (x.fim) valeram.current.add(x.id); if (x.desfeita || x.cancelada) voltaram.current.add(x.id); } }
    for (const x of todas) {
      const chave = `${x.id}:${x.passo}`, f = faseDaProva(x);
      if (x.fim && !x.desfeita && !valeram.current.has(x.id)) { valeram.current.add(x.id); ref.current.valer(x); }
      if ((x.desfeita || x.cancelada) && !voltaram.current.has(x.id)) { voltaram.current.add(x.id); ref.current.valer(x); }
      if (!aindaEspera(x, trilha.rodada) || tentadas.current.has(chave)) continue;
      const mandar = (acao: Promise<{ ok: boolean; erro?: string; dados?: Parameters<typeof receber>[0][number] }>) =>
        void acao.then((r) => (r.ok ? receber([r.dados ?? null]) : void reler()), () => { tentadas.current.delete(chave); });
      if (f === "aplicar") { tentadas.current.add(chave); mandar(aplicarProvaAction({ campaignId, id: x.id })); }
      else if (f === "liberar" && !pedeCd(x) && trilha.liberacaoAutomatica) { tentadas.current.add(chave); mandar(liberarProvaAction({ campaignId, id: x.id })); }
      else if (sozinhoRef.current(x)) {
        tentadas.current.add(chave);
        const direto = trilha.liberacaoAutomatica, quem = trilha.participantes.find((q) => q.id === x.para!.tokenId);
        void (async () => {
          const [dado] = await lancar([{ lados: 10 }], COR.resposta, 0.35, direto ? "public" : "gm", direto ? undefined : { guardar: guardar(x.id) });
          const r = await responderProvaAction({ campaignId, id: x.id, guardar: !direto, respostas: [{ tokenId: x.para!.tokenId, resposta: "esquivar", dado, reacao: quem ? reacoesRestantes(quem) > 0 : true, ajuste: 0 }] });
          if (r.ok) receber([r.dados ?? null]); else ref.current.onErro(erroDe(r));
        })().catch(() => { tentadas.current.delete(chave); });
      }
    }
  }, [narrador, todas, sceneId, trilha, campaignId, receber, reler, lancar]);

  // Largou, caiu ou deixou escapar: quem estava preso volta a se mexer.
  const presos = useRef<string[] | null>(null);
  useEffect(() => {
    if (!narrador || !sceneId) return;
    const agoraPresos = trilha.participantes.flatMap((x) => (x.estado.agarra ? [x.estado.agarra] : []));
    for (const id of presos.current ?? []) if (!agoraPresos.includes(id)) void soltarAgarradoAction({ campaignId, sceneId, tokenId: id }).catch(() => undefined);
    presos.current = agoraPresos;
  }, [narrador, trilha, campaignId, sceneId]);

  // Quem foi estrangulado acorda depois das rodadas que a margem deu.
  const acordados = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador) return;
    for (const x of todas) {
      if (x.acao !== "estrangular" || !x.fim?.rodadas || x.desfeita || acordados.current.has(x.id) || trilha.rodada <= x.rodada + x.fim.rodadas) continue;
      const e = trilha.participantes.find((q) => q.id === x.para!.tokenId)?.estado;
      if (!e?.cond.inconsciente || e.queda || (e.condEm.inconsciente ?? 0) > x.rodada) continue;
      acordados.current.add(x.id);
      void acordarAction({ campaignId, tokenId: x.para!.tokenId }).catch(() => { acordados.current.delete(x.id); });
    }
  }, [narrador, todas, trilha, campaignId]);

  return { atual, meu, opcoes: (x) => lidos[x.id] ?? null, sozinho, tentar, responder, liberar, rolarDano, cancelar, desfazer, reagir, desfazerReacao };
}
export const temReacao = (x: ProvaLida) => !!PROVAS[x.acao].reacao;
