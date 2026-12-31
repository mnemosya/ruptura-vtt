"use client";

/**
 * As ações menores nesta tela: qual mostrar, o que esta pessoa decide nela e o
 * que a mesa do narrador faz sozinha (esquivar pelos PN, aplicar, empurrar).
 */

import { EVENTO_HANDOUT_NA_TELA } from "../handouts/mime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  acordarAction, aplicarProvaAction, cancelarProvaAction, danoDaProvaAction, desfazerProvaAction, desfazerReacaoNaProvaAction, escolherDadoDaProvaAction, liberarProvaAction, opcoesDaProvaAction, reagirNaProvaAction, responderProvaAction, soltarAgarradoAction, tentarAction,
  type PedidoDeProva, type QuemResponde,
} from "../acoes/provaActions";
import { decidirDado } from "../dados3d/escolhaDeDados";
import { type ParDoTeste, comD4DeIntegridade, dadosDoTeste } from "./dadoDeSobrecarga";
import { aindaEspera } from "./fora";
import { reacoesRestantes, type EstadoTrilha } from "./modelo";
import { PROVAS, dadosDaProva, ehManobra, faseDaProva, lerProvas, margemDe, pedeCd, provaEspera, semResposta, type Muda, type ProvaLida, type RespostaDaProva } from "./prova";
import type { Lutador } from "./troca";
import { LAPLACE } from "./magias";
import { type MaisDaReacao, type MesaDaTela, testeDaReacao } from "./useTroca";

const RESULTADO_MS = 9000;
const COR = { acao: "#00d4ff", pn: "#ff6b7d", resposta: "#9fb4c7", dano: "#ff5f74" };
/** Desfeito o Pacote que a fez falhar, a ação volta e termina outra vez. */
const chaveDoFim = (x: ProvaLida) => `${x.id}:${x.vez ?? 1}`;
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";

export type PedidoDaAcao = Omit<PedidoDeProva, "campaignId" | "sceneId" | "dado" | "dadoSobrecarga"> & { magista?: boolean };
export interface Respondida { tokenId: string; resposta: RespostaDaProva; reacao: boolean; ajuste: number; semResposta?: boolean; chaves?: string[] }
export interface ProvaNaTela {
  campaignId: string;
  atual: ProvaLida | null;
  meu: (l: Lutador) => boolean;
  opcoes: (p: ProvaLida) => QuemResponde[] | null;
  /** O PN se esquiva sozinho. */
  sozinho: (p: ProvaLida) => boolean;
  tentar: (p: PedidoDaAcao, forca: number) => Promise<boolean>;
  responder: (p: ProvaLida, r: Respondida[], forca: number) => Promise<void>;
  liberar: (p: ProvaLida, x?: { cd?: number | null; muda?: Muda; itemId?: string | null }) => Promise<void>;
  rolarDano: (p: ProvaLida, forca: number) => Promise<void>;
  /** Ficar com o Dado Normal ou trocar pelo de Sobrecarga. */ escolherDado: (p: ProvaLida, tokenId: string, usar: boolean) => Promise<void>;
  /** Só o narrador: o que fazer quando a ação valer, se alguém ainda escolhe o dado. */ noFim: (id: string, fazer: (p: ProvaLida) => void) => void;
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
  const { registro, receber, reler, fazer, lancar, testar } = mesa;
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
  // Um documento abriu na tela: o resultado que ainda estava à mostra fecha antes dele.
  useEffect(() => {
    const fechar = () => { for (const k of prontas.current.em.keys()) prontas.current.em.set(k, 0); setAgora(Date.now()); };
    window.addEventListener(EVENTO_HANDOUT_NA_TELA, fechar);
    return () => window.removeEventListener(EVENTO_HANDOUT_NA_TELA, fechar);
  }, []);
  const atual = useMemo(() => {
    const abertas = todas.filter((x) => { const f = faseDaProva(x); return f !== "fim" && f !== "cancelada" && aindaEspera(x, trilha.rodada); });
    const minhas = abertas.filter((x) => provaEspera(x, narrador, meu));
    return minhas[minhas.length - 1] ?? abertas[0] ?? todas.find((x) => x.fim && (prontas.current.em.get(chaveDoFim(x)) ?? 0) + RESULTADO_MS > Math.max(agora, Date.now() - 500)) ?? null;
  }, [todas, trilha.rodada, narrador, meu, agora]);

  // ── O que cada um pode responder ──────────────────────────────────
  const [lidos, setLidos] = useState<Record<string, QuemResponde[]>>({});
  const jaLidos = useRef(lidos);
  jaLidos.current = lidos;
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
  const tentar = useCallback(async ({ magista, ...pedido }: PedidoDaAcao, forca: number) => {
    let saiu = false;
    await fazer(async () => {
      if (!sceneId) return "Cena indisponível.";
      const pn = !!ref.current.trilha.participantes.find((x) => x.id === pedido.deTokenId && x.lado !== "pj");
      const [dado, dadoSobrecarga = null] = await lancar(dadosDoTeste(magista), pn ? COR.pn : COR.acao, forca, "public", { mao: pedido.deTokenId, ...(magista ? { escolha: true } : {}) });
      const r = await tentarAction({ ...pedido, campaignId, sceneId, dado, dadoSobrecarga });
      if (!r.ok) { decidirDado(null); return erroDe(r); }
      receber([r.dados ?? null]);
      saiu = true;
      return null;
    });
    return saiu;
  }, [campaignId, sceneId, fazer, lancar, receber]);
  /** A rolagem que só o narrador viu cai para todos quando ele libera. */
  const guardadas = useRef(new Map<string, (() => void)[]>());
  const guardar = (id: string) => (soltar: () => void) => { guardadas.current.set(id, [...(guardadas.current.get(id) ?? []), soltar]); };
  /** Um d10 por pessoa, e o de Sobrecarga de quem é magista. Isso vem da ficha: se ela ainda não chegou, espera. */
  const rolarRespostas = useCallback(async (x: ProvaLida, tokens: string[], forca: number, escondido: boolean, naMao = true) => {
    if (!tokens.length) return [];
    const lida = jaLidos.current[x.id] ? null : await opcoesDaProvaAction({ campaignId, id: x.id }), quem = jaLidos.current[x.id] ?? (lida?.ok ? lida.dados : null) ?? [];
    const pares = tokens.map((id) => dadosDoTeste(quem.find((q) => q.tokenId === id)?.magista)), escolha = pares.length === 1 && pares[0].length > 1 ? { escolha: true } : {};
    const faces = await lancar(pares.flat(), COR.resposta, forca, escondido ? "gm" : "public", escondido ? { guardar: guardar(x.id) } : { ...(naMao ? { mao: tokens[0] } : {}), ...escolha });
    return pares.map((l) => { const [dado, dadoSobrecarga = null] = faces.splice(0, l.length); return { dado, dadoSobrecarga }; });
  }, [campaignId, lancar]);
  const responder = useCallback((x: ProvaLida, l: Respondida[], forca: number) => passo(async () => {
    // O PN rola escondido até o narrador liberar.
    const escondido = narrador && !ref.current.trilha.liberacaoAutomatica && l.every((r) => x.rivais.find((q) => q.quem.tokenId === r.tokenId)?.quem.pn), rolam = l.filter((r) => !r.semResposta);
    const caiu = await rolarRespostas(x, rolam.map((r) => r.tokenId), forca, escondido);
    const saiu = await responderProvaAction({ campaignId, id: x.id, guardar: escondido, respostas: l.map((r) => ({ tokenId: r.tokenId, resposta: r.resposta, reacao: r.reacao, ajuste: r.ajuste, chaves: r.chaves, ...(r.semResposta ? { dado: null } : caiu[rolam.indexOf(r)]) })) });
    if (!saiu.ok && caiu.some((c) => c.dadoSobrecarga)) decidirDado(null);
    return saiu;
  }), [campaignId, narrador, passo, rolarRespostas]);
  const liberar = useCallback((x: ProvaLida, mais?: { cd?: number | null; muda?: Muda; itemId?: string | null }) => passo(async () => {
    guardadas.current.get(x.id)?.forEach((f) => f());
    guardadas.current.delete(x.id);
    return liberarProvaAction({ campaignId, id: x.id, ...mais });
  }), [campaignId, passo]);
  const rolarDano = useCallback((x: ProvaLida, forca: number) => passo(async () => {
    const { n, lados } = dadosDaProva(x);
    return danoDaProvaAction({ campaignId, id: x.id, dados: await lancar(Array.from({ length: n }, () => ({ lados })), x.acao === "reparar" ? COR.acao : COR.dano, forca, "public", { mao: x.de.tokenId }) });
  }), [campaignId, passo, lancar]);
  const escolherDado = useCallback((x: ProvaLida, tokenId: string, usar: boolean) => passo(() =>
    comD4DeIntegridade((d4) => escolherDadoDaProvaAction({ campaignId, id: x.id, tokenId, usar, ...(d4 ? { d4 } : {}) }), lancar, 0)), [campaignId, passo, lancar]);
  const aoValer = useRef(new Map<string, (x: ProvaLida) => void>());
  const noFim = useCallback((id: string, fazer: (x: ProvaLida) => void) => { aoValer.current.set(id, fazer); }, []);
  // Saiu o resultado, os dois dados saem da frente dele.
  const comDados = useRef(new Set<string>());
  useEffect(() => {
    for (const x of todas) {
      const f = faseDaProva(x), dois = x.sobrecarga?.estado === "pendente" || x.rivais.some((r) => r.sobrecarga?.estado === "pendente");
      if (dois && (f === "resposta" || f === "cd" || f === "liberar")) comDados.current.add(x.id);
      else if (comDados.current.delete(x.id)) decidirDado(null);
    }
  }, [todas]);
  const cancelar = useCallback((x: ProvaLida) => passo(async () => { guardadas.current.delete(x.id); return cancelarProvaAction({ campaignId, id: x.id }); }), [campaignId, passo]);
  const reagir = useCallback((x: ProvaLida, tokenId: string, magia: string, forca: number, mais: MaisDaReacao = {}) => fazer(async () => {
    const pedir = (pares: ParDoTeste[]) => reagirNaProvaAction({ campaignId, id: x.id, tokenId, magia, ...(mais.para ? { para: mais.para } : {}), pares });
    const r = await (magia === LAPLACE ? pedir([]) : testar(testeDaReacao(magia, tokenId, x.de.tokenId, forca, mais.semOperador), pedir));
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, testar, receber]);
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
      if (x.fim && !x.desfeita && !valeram.current.has(x.id)) { valeram.current.add(x.id); ref.current.valer(x); aoValer.current.get(x.id)?.(x); aoValer.current.delete(x.id); }
      if ((x.desfeita || x.cancelada) && !voltaram.current.has(x.id)) { voltaram.current.add(x.id); ref.current.valer(x); }
      if (!aindaEspera(x, trilha.rodada) || tentadas.current.has(chave)) continue;
      const mandar = (acao: Promise<{ ok: boolean; erro?: string; dados?: Parameters<typeof receber>[0][number] }>) =>
        void acao.then((r) => (r.ok ? receber([r.dados ?? null]) : void reler()), () => { tentadas.current.delete(chave); });
      if (f === "aplicar") { tentadas.current.add(chave); mandar(aplicarProvaAction({ campaignId, id: x.id })); }
      else if (f === "liberar" && !pedeCd(x) && !semResposta(x) && trilha.liberacaoAutomatica) { tentadas.current.add(chave); mandar(liberarProvaAction({ campaignId, id: x.id })); }
      else if (sozinhoRef.current(x)) {
        tentadas.current.add(chave);
        const direto = trilha.liberacaoAutomatica, quem = trilha.participantes.find((q) => q.id === x.para!.tokenId);
        void (async () => {
          const [caiu] = await rolarRespostas(x, [x.para!.tokenId], 0.35, !direto, false);
          const r = await responderProvaAction({ campaignId, id: x.id, guardar: !direto, respostas: [{ tokenId: x.para!.tokenId, resposta: "esquivar", ...caiu, reacao: quem ? reacoesRestantes(quem) > 0 : true, ajuste: 0 }] });
          if (r.ok) receber([r.dados ?? null]); else ref.current.onErro(erroDe(r));
        })().catch(() => { tentadas.current.delete(chave); });
      }
    }
  }, [narrador, todas, sceneId, trilha, campaignId, receber, reler, rolarRespostas]);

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

  return { campaignId, atual, meu, opcoes: (x) => lidos[x.id] ?? null, sozinho, tentar, responder, liberar, escolherDado, noFim, rolarDano, cancelar, desfazer, reagir, desfazerReacao };
}
export const temReacao = (x: ProvaLida) => !!PROVAS[x.acao].reacao;
