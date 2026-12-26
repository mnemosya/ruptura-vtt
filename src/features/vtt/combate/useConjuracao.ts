"use client";

/**
 * A conjuração nesta tela: qual mostrar, o que esta pessoa decide nela e o
 * que a mesa do narrador faz sozinha (rolar pelos PN, aplicar, empurrar).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  aplicarConjuracaoAction, cancelarConjuracaoAction, conjurarAction, continuarConjuracaoAction, desfazerConjuracaoAction, escolherTesteAction, febreAction, frearAction, liberarConjuracaoAction,
  parasitaAction, reacoesMagicasAction, responderConjuracaoAction, sairDaMagiaAction, sobressaltoNaMagiaAction, soltarAction, testarContraEfeitoAction, testesDaConjuracaoAction, type PedidoDeConjuracao, type TesteDisponivel,
} from "../acoes/conjuracaoActions";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type ConjuracaoLida, type Testada, dadosDepois, esperaOsOutros, faseDe, lerConjuracoes, oQueContar, trocou } from "./conjuracao";
import { condicaoAction } from "../acoes/corpoActions";
import { type Dispositivo, dentroDoLugar, lugarAgora } from "./efeitos";
import { PARASITA, TROCA, dadosDaConjuracao, magiaDoCombate, testaTecnomagia } from "./magias";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import type { Lutador } from "./troca";
import type { MesaDaTela } from "./useTroca";

const RESULTADO_MS = 9000;
const COR = { magia: "#5cc8ff", teste: "#9fb4c7", dano: "#ff5f74" };
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";

export type PedidoDaMagia = Omit<PedidoDeConjuracao, "campaignId" | "sceneId" | "dados" | "teste">;
export interface QuemReage { tokenId: string; nome: string; pn: boolean; magias: string[]; bonus: number; cinetica: number }
export interface ConjuracaoNaTela {
  atual: ConjuracaoLida | null;
  meu: (l: Lutador) => boolean;
  testes: (c: ConjuracaoLida) => TesteDisponivel[] | null;
  /** O PN rola sozinho nesta conjuração. */
  sozinho: (c: ConjuracaoLida) => boolean;
  reagem: readonly QuemReage[];
  /** Devolve o id da conjuração, ou `null` se não saiu. */
  conjurar: (p: PedidoDaMagia, forca: number) => Promise<string | null>;
  escolherTeste: (c: ConjuracaoLida, t: "Vigor" | "Mobilidade") => Promise<void>;
  responder: (c: ConjuracaoLida, r: { testada: Testada; reacao: boolean; ajuste: number; semDefesa?: boolean }, forca: number) => Promise<void>;
  liberar: (c: ConjuracaoLida, mais?: { passou?: boolean }) => Promise<void>;
  rolarDado: (c: ConjuracaoLida, forca: number) => Promise<void>;
  levar: (c: ConjuracaoLida, destino: PontoAxial, metros: number) => Promise<void>;
  cancelar: (c: ConjuracaoLida) => Promise<void>;
  desfazer: (c: ConjuracaoLida) => Promise<void>;
  frear: (c: ConjuracaoLida, tokenId: string) => Promise<void>;
  repetir: (efeitoId: string, tokenId: string) => Promise<void>;
  /** O narrador diz que alguém pisou. */ ativar: (efeitoId: string, tokenId: string) => Promise<void>;
  sobressalto: (c: ConjuracaoLida, tokenId: string, forca: number) => Promise<void>;
  sair: (c: ConjuracaoLida, destino: PontoAxial | null, livre: boolean) => Promise<void>;
}

export function useConjuracao(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean; mesa: MesaDaTela; meu: (l: Lutador) => boolean;
  tokenPorId: ReadonlyMap<string, TokenApresentacao>; lugarDe: (id: string) => { centro: PontoAxial } | null;
  /** Só o narrador vê: o que a Varredura da Sonda acha. */ dispositivosPerto: (c: PontoAxial, raio: number) => Dispositivo[];
  /** Só o narrador: move o alvo, abre a porta. */ valer: (c: ConjuracaoLida) => void;
  onErro: (e: string) => void; onAviso: (e: string) => void;
}): ConjuracaoNaTela {
  const { campaignId, sceneId, trilha, narrador, mesa, meu } = p;
  const { registro, receber, reler, fazer, lancar } = mesa;
  const ref = useRef(p);
  ref.current = p;
  const todas = useMemo(() => (sceneId ? lerConjuracoes(registro, sceneId) : []), [registro, sceneId]);

  // ── Qual mostrar ──────────────────────────────────────────────────
  const prontas = useRef<{ cena: string | null; em: Map<string, number> }>({ cena: null, em: new Map() });
  const [agora, setAgora] = useState(0);
  useEffect(() => {
    const primeira = prontas.current.cena !== sceneId;
    if (primeira) prontas.current = { cena: sceneId, em: new Map() };
    let novas = false;
    for (const c of todas) if (c.fim && !prontas.current.em.has(c.id)) { prontas.current.em.set(c.id, primeira && Date.now() - c.mudou > 4000 ? 0 : Date.now()); novas = true; }
    if (novas) setAgora(Date.now());
  }, [todas, sceneId]);
  useEffect(() => {
    const faltam = [...prontas.current.em.values()].map((em) => em + RESULTADO_MS - Date.now()).filter((ms) => ms > 0);
    if (!faltam.length) return;
    const r = setTimeout(() => setAgora(Date.now()), Math.min(...faltam) + 30);
    return () => clearTimeout(r);
  }, [agora]);
  const atual = useMemo(() => {
    const abertas = todas.filter((c) => { const f = faseDe(c); return f !== "fim" && f !== "cancelada" && Math.abs(c.rodada - trilha.rodada) <= 1; });
    const pede = (c: ConjuracaoLida) => { const f = faseDe(c); return f === "teste" || f === "liberar" ? narrador : f === "resposta" ? !!c.para && meu(c.para) : f === "saida" ? !!c.para && (meu(c.para) || meu(c.sobressalto!.por)) : (f === "dano" || f === "destino") && meu(c.de) && !esperaOsOutros(c, todas); };
    const minhas = abertas.filter(pede);
    return minhas[minhas.length - 1] ?? abertas[0] ?? todas.find((c) => c.fim && (prontas.current.em.get(c.id) ?? 0) + RESULTADO_MS > Math.max(agora, Date.now() - 500)) ?? null;
  }, [todas, trilha.rodada, narrador, meu, agora]);

  // ── O que cada alvo pode testar ───────────────────────────────────
  const [lidos, setLidos] = useState<Record<string, TesteDisponivel[]>>({});
  const pedidos = useRef(new Map<string, Promise<TesteDisponivel[]>>());
  const chaveDoTeste = (c: ConjuracaoLida) => `${c.id}:${c.testada ?? ""}`;
  const lerTestes = useCallback((c: ConjuracaoLida) => {
    const chave = `${c.id}:${c.testada ?? ""}`;
    let r = pedidos.current.get(chave);
    if (!r) {
      r = testesDaConjuracaoAction({ campaignId, id: c.id }).then((x) => {
        if (!x.ok || !x.dados) { pedidos.current.delete(chave); return []; }
        const dados = x.dados;
        setLidos((l) => ({ ...l, [chave]: dados }));
        return dados;
      }).catch(() => { pedidos.current.delete(chave); return []; });
      pedidos.current.set(chave, r);
    }
    return r;
  }, [campaignId]);
  useEffect(() => {
    if (!atual?.para || !(narrador || meu(atual.para))) return;
    const f = faseDe(atual);
    if (f === "teste" || f === "resposta") void lerTestes(atual);
  }, [atual, narrador, meu, lerTestes]);

  // ── Decisões ──────────────────────────────────────────────────────
  const passo = useCallback((f: () => Promise<{ ok: boolean; erro?: string; dados?: Parameters<typeof receber>[0][number] }>) => fazer(async () => {
    const r = await f();
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [fazer, receber]);

  const conjurar = useCallback(async (pedido: PedidoDaMagia, forca: number) => {
    let id: string | null = null;
    await fazer(async () => {
      const m = magiaDoCombate(pedido.magia);
      if (!sceneId || !m) return "Cena indisponível.";
      const lados = dadosDaConjuracao(m, pedido.escolha, pedido.emObjeto === true), lado = (id?: string | null) => ref.current.tokenPorId.get(id ?? "")?.lado === "pj", testa = testaTecnomagia(m, pedido.protegido === true, !!pedido.paraTokenId && lado(pedido.paraTokenId) !== lado(pedido.deTokenId));
      const faces = lados.length || testa ? await lancar([...lados.map((l) => ({ lados: l })), ...(testa ? [{ lados: 10 }] : [])], COR.magia, forca, "public", { mao: pedido.deTokenId }) : [];
      const r = await conjurarAction({ ...pedido, campaignId, sceneId, dados: faces.slice(0, lados.length), teste: testa ? faces[lados.length] : null });
      if (!r.ok) return erroDe(r);
      receber([r.dados ?? null]);
      id = (r.dados?.payload.workflowId as string | undefined) ?? null;
      return null;
    });
    return id;
  }, [campaignId, sceneId, fazer, lancar, receber]);
  const escolherTeste = useCallback((c: ConjuracaoLida, testada: "Vigor" | "Mobilidade") => passo(() => escolherTesteAction({ campaignId, id: c.id, testada })), [campaignId, passo]);
  const responder = useCallback((c: ConjuracaoLida, r: { testada: Testada; reacao: boolean; ajuste: number; semDefesa?: boolean }, forca: number) => passo(async () => {
    const dado = r.semDefesa ? null : (await lancar([{ lados: 10 }], COR.teste, forca, "public", { mao: c.para!.tokenId }))[0];
    return responderConjuracaoAction({ campaignId, id: c.id, testada: r.testada, dado, reacao: r.reacao, ajuste: r.ajuste });
  }), [campaignId, passo, lancar]);
  /** A rolagem que só o narrador viu cai para todos quando ele libera. */
  const guardadas = useRef(new Map<string, () => void>());
  const liberar = useCallback((c: ConjuracaoLida, mais?: { passou?: boolean }) => passo(async () => {
    guardadas.current.get(c.id)?.();
    guardadas.current.delete(c.id);
    const eu = c.magia === "sinaptica_sonda" && c.escolha === 0 ? ref.current.lugarDe(c.de.tokenId) : null;
    return liberarConjuracaoAction({ campaignId, id: c.id, ...mais, ...(eu ? { dispositivos: ref.current.dispositivosPerto(eu.centro, 15) } : {}) });
  }), [campaignId, passo]);
  const rolarDado = useCallback((c: ConjuracaoLida, forca: number) => passo(async () => {
    const dados = await lancar(dadosDepois(c).map((lados) => ({ lados })), COR.dano, forca, "public", { mao: c.de.tokenId });
    const r = await continuarConjuracaoAction({ campaignId, id: c.id, dados });
    if (c.grupo) void reler();
    return r;
  }), [campaignId, passo, lancar, reler]);
  const levar = useCallback((c: ConjuracaoLida, destino: PontoAxial, metros: number) => passo(() => continuarConjuracaoAction({ campaignId, id: c.id, destino, metros })), [campaignId, passo]);
  const cancelar = useCallback((c: ConjuracaoLida) => passo(async () => { guardadas.current.delete(c.id); return cancelarConjuracaoAction({ campaignId, id: c.id }); }), [campaignId, passo]);
  const desfazer = useCallback((c: ConjuracaoLida) => passo(() => desfazerConjuracaoAction({ campaignId, id: c.id })), [campaignId, passo]);
  const frear = useCallback((c: ConjuracaoLida, tokenId: string) => passo(() => frearAction({ campaignId, id: c.id, tokenId })), [campaignId, passo]);
  const repetir = useCallback((efeitoId: string, tokenId: string) => passo(() => testarContraEfeitoAction({ campaignId, sceneId: sceneId!, efeitoId, tokenId, tipo: "repetir" })), [campaignId, sceneId, passo]);

  const ativar = useCallback((efeitoId: string, tokenId: string) => passo(() => testarContraEfeitoAction({ campaignId, sceneId: sceneId!, efeitoId, tokenId, tipo: "pisar", denovo: true })), [campaignId, sceneId, passo]);
  const sobressalto = useCallback((c: ConjuracaoLida, tokenId: string, forca: number) => passo(async () => {
    const [dado] = await lancar([{ lados: 10 }], COR.teste, forca, "public", { mao: tokenId });
    return sobressaltoNaMagiaAction({ campaignId, id: c.id, tokenId, dado });
  }), [campaignId, passo, lancar]);
  const sair = useCallback((c: ConjuracaoLida, destino: PontoAxial | null, livre: boolean) => passo(() => sairDaMagiaAction({ campaignId, id: c.id, destino, livre })), [campaignId, passo]);

  // ── Quem pode reagir com magia ────────────────────────────────────
  const [reagem, setReagem] = useState<QuemReage[]>([]);
  const quantos = trilha.participantes.length;
  useEffect(() => {
    if (!sceneId) return;
    let vale = true;
    void reacoesMagicasAction({ campaignId, sceneId }).then((r) => { if (vale && r.ok && r.dados) setReagem(r.dados); }).catch(() => undefined);
    return () => { vale = false; };
  }, [campaignId, sceneId, quantos, trilha.rodada]);

  // ── O que a mesa do narrador faz sozinha ──────────────────────────
  const preferida = (l: Lutador | null) => trilha.participantes.find((x) => x.id === l?.tokenId)?.defesaPreferida;
  const sozinho = (c: ConjuracaoLida) => narrador && !!c.para?.pn && faseDe(c) === "resposta" && trilha.defesaAutomatica && !(c.teste === "Esquivar" && preferida(c.para) === "escolho");
  const sozinhoRef = useRef(sozinho);
  sozinhoRef.current = sozinho;
  const tentadas = useRef(new Set<string>()), valeram = useRef(new Set<string>()), jaVistas = useRef<string | null>(null);
  useEffect(() => {
    if (!narrador) return;
    // O que já tinha acabado quando a tela abriu não empurra ninguém de novo.
    if (jaVistas.current !== sceneId) { jaVistas.current = sceneId; for (const c of todas) if (c.fim && !(c.magia === TROCA && trocou(c, todas) === null)) valeram.current.add(c.id); }
    for (const c of todas) {
      const chave = `${c.id}:${c.passo}`, f = faseDe(c);
      if (f === "fim" && c.magia === TROCA && c.tipo === "conjurar" && !c.desfeita && !valeram.current.has(c.id) && trocou(c, todas) !== true) { if (trocou(c, todas) === false) valeram.current.add(c.id); continue; }
      if (f === "fim" && !valeram.current.has(c.id)) { valeram.current.add(c.id); if (!c.desfeita) ref.current.valer(c); }
      if (Math.abs(c.rodada - trilha.rodada) > 1 || tentadas.current.has(chave)) continue;
      if (f === "aplicar") {
        tentadas.current.add(chave);
        void aplicarConjuracaoAction({ campaignId, id: c.id }).then((r) => (r.ok ? receber([r.dados ?? null]) : void reler()), () => { tentadas.current.delete(chave); });
      } else if (sozinhoRef.current(c)) {
        tentadas.current.add(chave);
        void (async () => {
          const testes = await lerTestes(c), direto = trilha.liberacaoAutomatica && !oQueContar(c), quem = trilha.participantes.find((x) => x.id === c.para!.tokenId);
          const t = testes.find((x) => x.testada === (quem?.defesaPreferida === "bloquear" ? "Bloquear" : c.testada)) ?? testes.find((x) => x.testada === c.testada) ?? null;
          const dado = t ? (await lancar([{ lados: 10 }], COR.teste, 0.35, direto ? "public" : "gm", direto ? undefined : { guardar: (soltar) => guardadas.current.set(c.id, soltar) }))[0] : null;
          const r = await responderConjuracaoAction({ campaignId, id: c.id, testada: t?.testada ?? c.testada!, dado, reacao: quem ? reacoesRestantes(quem) > 0 : true, ajuste: 0, guardar: !direto });
          if (r.ok) receber([r.dados ?? null]); else ref.current.onErro(erroDe(r));
        })().catch(() => { tentadas.current.delete(chave); });
      }
    }
  }, [narrador, todas, sceneId, trilha, campaignId, receber, reler, lerTestes, lancar]);

  // Febre: o 3º PA da rodada esquenta de novo.
  const febres = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador || !sceneId) return;
    for (const e of trilha.efeitos) {
      const q = e.magia === "biotica_febre" && e.usadoEm !== trilha.rodada ? trilha.participantes.find((x) => x.id === e.em) : null, chave = `${e.id}:${trilha.rodada}`;
      if (!q || q.paGasto < 3 || febres.current.has(chave)) continue;
      febres.current.add(chave);
      void (async () => {
        const [dado] = await lancar([{ lados: 4 }], COR.dano, 0.35);
        const r = await febreAction({ campaignId, sceneId, efeitoId: e.id, dado });
        if (r.ok && r.dados) ref.current.onAviso(`Febre: ${r.dados.nome} sofre ${r.dados.dano} de dano tóxico`);
      })().catch(() => { febres.current.delete(chave); });
    }
  }, [narrador, sceneId, trilha, campaignId, lancar]);

  // O Parasita age quando quem o carrega começa o primeiro turno da rodada.
  useEffect(() => {
    if (!narrador || !sceneId) return;
    for (const e of trilha.efeitos) {
      const q = e.magia === PARASITA && e.usadoEm !== trilha.rodada ? trilha.participantes.find((x) => x.id === e.em) : null, chave = `${e.id}:${trilha.rodada}`;
      if (!q || !(q.aberto || q.paGasto > 0) || febres.current.has(chave)) continue;
      febres.current.add(chave);
      void (async () => {
        const [dado] = await lancar([{ lados: 4 }], COR.dano, 0.35);
        const r = await parasitaAction({ campaignId, sceneId, efeitoId: e.id, dado });
        if (r.ok && r.dados) ref.current.onAviso(`Parasita: ${r.dados.nome} perde ${r.dados.dano} PV${r.dados.cura ? `, ${r.dados.dono} recupera ${r.dados.cura}` : ""}`);
      })().catch(() => { febres.current.delete(chave); });
    }
  }, [narrador, sceneId, trilha, campaignId, lancar]);

  // A Estase acaba e o alvo volta ao chão.
  const suspensos = useRef<string[] | null>(null);
  useEffect(() => {
    if (!narrador) return;
    const agoraNoAr = trilha.efeitos.flatMap((e) => (e.magia === "cinetica_estase" && e.em ? [e.em] : []));
    for (const id of suspensos.current ?? []) if (!agoraNoAr.includes(id)) void soltarAction({ campaignId, tokenId: id }).catch(() => undefined);
    suspensos.current = agoraNoAr;
  }, [narrador, trilha, campaignId]);

  // Quem cruza uma área: a Colônia avisa quem a criou, a armadilha testa.
  const dentro = useRef<Map<string, boolean> | null>(null), condicoesDaArea = useRef(new Map<string, { tokenId: string; slug: string }>());
  const { tokenPorId } = p;
  useEffect(() => {
    const novo = new Map<string, boolean>(), antes = dentro.current;
    for (const e of trilha.efeitos) {
      const m = magiaDoCombate(e.magia);
      const area = lugarAgora(e, (id) => ref.current.lugarDe(id)?.centro ?? null), saturacao = m?.enquantoDentro?.[e.escolha];
      if (!area || e.feito || (!saturacao && m?.slug !== "biotica_colonia_sentinela" && !m?.pisar?.[e.escolha])) continue;
      for (const t of tokenPorId.values()) {
        const l = ref.current.lugarDe(t.id), chave = `${e.id}:${t.id}`;
        if (!l || (t.id === e.de && (e.em === e.de || m?.slug === "biotica_colonia_sentinela" || m?.slug === "material_armadilha"))) continue;
        const esta = dentroDoLugar(l.centro, area), estava = saturacao ? antes?.get(chave) ?? t.condicoes.includes(saturacao as never) : antes?.get(chave);
        novo.set(chave, esta);
        if (estava === undefined || esta === estava) continue;
        if (saturacao) {
          if (narrador && sceneId) { condicoesDaArea.current.set(chave, { tokenId: t.id, slug: saturacao }); void condicaoAction({ campaignId, sceneId, tokenId: t.id, slug: saturacao, por: esta }).catch(() => undefined); }
        } else if (m!.slug === "biotica_colonia_sentinela") {
          const dono = trilha.participantes.find((x) => x.id === e.de);
          if (narrador || (dono && meu({ tokenId: dono.id, characterId: null, nome: dono.nome, pn: dono.lado === "pn" }))) ref.current.onAviso(`Colônia Sentinela: ${t.nome} ${esta ? "entrou" : "saiu"}`);
        } else if (esta && narrador && sceneId) {
          void testarContraEfeitoAction({ campaignId, sceneId, efeitoId: e.id, tokenId: t.id, tipo: "pisar" }).then((r) => { if (r.ok) receber([r.dados ?? null]); }, () => undefined);
        }
      }
    }
    // A área acabou: a saturação que ela dava também.
    for (const [chave, x] of condicoesDaArea.current) if (antes?.get(chave) && !novo.has(chave)) { condicoesDaArea.current.delete(chave); if (narrador && sceneId) void condicaoAction({ campaignId, sceneId, tokenId: x.tokenId, slug: x.slug, por: false }).catch(() => undefined); }
    dentro.current = novo;
  }, [trilha, tokenPorId, narrador, meu, campaignId, sceneId, receber]);

  return { atual, meu, testes: (c) => lidos[chaveDoTeste(c)] ?? null, sozinho, reagem, conjurar, escolherTeste, responder, liberar, rolarDado, levar, cancelar, desfazer, frear, repetir, ativar, sobressalto, sair };
}
