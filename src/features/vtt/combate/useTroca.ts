"use client";

/**
 * A troca de ataque e defesa nesta tela: qual mostrar, o que esta pessoa
 * decide nela e os dados que cada decisão joga na mesa.
 *
 * O estado vem do registro da mesa (`lerTrocas`); o que esta tela acabou de
 * gravar entra na hora, sem esperar o registro voltar.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { type BodyRegion, damageDice } from "@/lib/character/attack";
import type { TableLogEntry } from "@/lib/table";
import {
  atacarAction, cancelarAtaqueAction, danoNaCoberturaAction, escolherFerimentoAction, decidirSobrecargaAction, defenderAction, opcoesDeDefesaAction, proporDefesaAction, prumoAction, sairAction, sobressaltoAction,
  type DefesaDisponivel, type PedidoDeAtaque,
} from "../acoes/trocaActions";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type OpcoesDaRolagem, useRolarNaMesa } from "../dados3d/ContextoMesaDados";
import { decidirDado } from "../dados3d/escolhaDeDados";
import { resolverDanoAction } from "../painel/acoes/ataquePainel";
import { avancarDanoAction, desfazerDanoAction } from "../painel/acoes/combatePainel";
import { ferimentoAction } from "../acoes/corpoActions";
import type { Grau } from "./cobertura";
import type { Ferimento, LadoDoCorpo, TipoDeFerimento } from "./estado";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { type AlvoDaTroca, type Lutador, type TipoDeDefesa, type Troca, defesaAutomaticaDe, lerTrocas } from "./troca";

/** O resultado fica à vista por este tempo. */
const RESULTADO_MS = 9000;
const COR = { ataque: "#00d4ff", ataquePn: "#ff6b7d", sobrecarga: "#ff8a1f", defesa: "#9fb4c7", dano: "#ff5f74" };

export type OpcoesDoAtaque = { alvo: DefesaDisponivel | null; aliados: DefesaDisponivel[] };
export type PedidoDaTela = Omit<PedidoDeAtaque, "campaignId" | "sceneId" | "dado" | "dadoSobrecarga"> & { magista: boolean };
export interface Resposta { defesa: TipoDeDefesa | null; reacao: boolean; ajuste: number; porTokenId?: string; cobertura?: Grau }
/** O que há entre quem ataca e quem se defende, visto do mapa. */
export interface NoMeio { grau: Grau; objeto: { id: string; nome: string; grande: boolean } | null }

export interface TrocaNaTela {
  troca: Troca | null;
  /** Quem decide por este lutador é esta pessoa. */
  meu: (l: Lutador) => boolean;
  opcoes: (a: AlvoDaTroca) => OpcoesDoAtaque | null;
  ocupada: boolean;
  atacar: (p: PedidoDaTela, forca: number) => Promise<void>;
  sobrecarga: (t: Troca, usar: boolean, forca: number) => Promise<void>;
  defender: (t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[], forca: number) => Promise<void>;
  liberar: (t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[]) => Promise<void>;
  dano: (t: Troca, golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], forca: number) => Promise<void>;
  cancelar: (t: Troca) => Promise<void>;
  desfazer: (a: AlvoDaTroca, sentido: "desfazer" | "refazer") => Promise<void>;
  prumo: (t: Troca, tokenId: string) => Promise<void>;
  sobressalto: (a: AlvoDaTroca, tokenId: string, forca: number) => Promise<void>;
  /** Para onde o Sobressalto leva; `null` = fica no lugar. */
  sair: (a: AlvoDaTroca, destino: PontoAxial | null, livre: boolean) => Promise<void>;
  /** Dano Massivo: `null` = Sem Ferimento. */
  ferir: (a: AlvoDaTroca, f: { tipo: TipoDeFerimento; lado: LadoDoCorpo | null } | null) => Promise<void>;
  noMeio: (t: Troca, a: AlvoDaTroca) => NoMeio;
  /** Enquanto o ponteiro está em cima, o resultado não sai. */
  segurar: (sim: boolean) => void;
  /** O que a conjuração usa também: o registro, os dados na mesa e uma decisão por vez. */
  mesa: MesaDaTela;
}
export type Fazer = (passo: () => Promise<string | null>) => Promise<void>;
export interface MesaDaTela {
  registro: readonly TableLogEntry[]; receber: (novos: (TableLogEntry | null)[]) => void; reler: () => Promise<unknown>; fazer: Fazer;
  lancar: (dados: { lados: number; cor?: string; brasa?: true }[], cor: string, forca: number, visibilidade?: "public" | "gm", opcoes?: OpcoesDaRolagem) => Promise<number[]>;
}

const juntar = (extras: readonly TableLogEntry[], logs: readonly TableLogEntry[]): TableLogEntry[] => {
  const ids = new Set(logs.map((l) => l.id)), novos = extras.filter((l) => !ids.has(l.id));
  return novos.length ? [...novos, ...logs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)) : [...logs];
};
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";
const passou = (t: Troca) => t.fase === "fim" || t.fase === "dano";

/** `avisar`: o ataque mudou aqui, as outras telas conferem. `conferir`: o que esta faz ao ser avisada. */
export interface CanalDaTroca { avisar: () => void; conferir: () => void }

export function useTroca(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean;
  podeComandar: (tokenId: string) => boolean; onErro: (e: string) => void;
  canal: CanalDaTroca;
  noMeio: (deId: string, ateId: string) => NoMeio;
}): TrocaNaTela {
  const { campaignId, sceneId, narrador, trilha } = p;
  const { logs, reloadLogs } = useCampaignSession();
  const rolar = useRolarNaMesa();
  const { canal } = p;
  useEffect(() => { canal.conferir = () => void reloadLogs(); return () => { canal.conferir = () => {}; }; }, [canal, reloadLogs]);
  const ref = useRef(p);
  ref.current = p;

  const [extras, setExtras] = useState<TableLogEntry[]>([]);
  const receber = useCallback((novos: (TableLogEntry | null)[]) => {
    const l = novos.filter((x): x is TableLogEntry => !!x);
    if (!l.length) return;
    setExtras((e) => [...l, ...e].slice(0, 60));
    ref.current.canal.avisar();
  }, []);
  const registro = useMemo(() => juntar(extras, logs), [extras, logs]);
  const trocas = useMemo(() => (sceneId ? lerTrocas(registro, sceneId) : []), [registro, sceneId]);
  const trocasRef = useRef(trocas);
  trocasRef.current = trocas;

  const { podeComandar } = p;
  const meu = useCallback((l: Lutador) => (narrador ? l.pn : podeComandar(l.tokenId)), [narrador, podeComandar]);

  // ── Qual mostrar ──────────────────────────────────────────────────
  // O que já estava pronto quando a tela abriu não volta a aparecer.
  const prontas = useRef<{ cena: string | null; em: Map<string, number> }>({ cena: null, em: new Map() });
  const [agora, setAgora] = useState(0);
  const parado = useRef(false);
  const segurar = useCallback((sim: boolean) => {
    if (parado.current && !sim) { for (const k of prontas.current.em.keys()) if (prontas.current.em.get(k)! > 0) prontas.current.em.set(k, Date.now()); setAgora(Date.now()); }
    parado.current = sim;
  }, []);
  useEffect(() => {
    const primeira = prontas.current.cena !== sceneId;
    if (primeira) prontas.current = { cena: sceneId, em: new Map() };
    let novas = false;
    for (const t of trocas) {
      const chave = `${t.grupoId}:${t.fase}`;
      if (passou(t) && !prontas.current.em.has(chave)) { prontas.current.em.set(chave, primeira ? 0 : Date.now()); novas = true; }
    }
    if (novas && !primeira) setAgora(Date.now());
  }, [trocas, sceneId]);
  useEffect(() => {
    const faltam = [...prontas.current.em.values()].map((em) => em + RESULTADO_MS - Date.now()).filter((ms) => ms > 0);
    if (!faltam.length) return;
    const r = setTimeout(() => { if (!parado.current) setAgora(Date.now()); }, Math.min(...faltam) + 30);
    return () => clearTimeout(r);
  }, [agora]);

  const troca = useMemo(() => {
    const pede = (t: Troca) => (t.fase === "sobrecarga" || t.fase === "regiao" || t.fase === "ferimento" ? meu(t.atacante) : t.alvos.some((a) => a.fase === "defesa" && (meu(a.alvo) || (!!a.sobressalto?.aberto && meu(a.sobressalto.por)))));
    // Um ataque deixado para trás há mais de uma rodada não prende a faixa.
    const abertas = trocas.filter((t) => !passou(t) && t.fase !== "cancelada" && (t.rodada === null || (t.rodada <= trilha.rodada && t.rodada >= trilha.rodada - 1)));
    const minha = abertas.filter(pede);
    if (minha.length) return minha[minha.length - 1];
    if (abertas.length) return abertas[0];
    return trocas.find((t) => passou(t) && (prontas.current.em.get(`${t.grupoId}:${t.fase}`) ?? 0) + RESULTADO_MS > Math.max(agora, Date.now() - 500)) ?? null;
  }, [trocas, meu, trilha.rodada, agora]);

  // ── Dados na mesa ─────────────────────────────────────────────────
  const lancar = useCallback(async (dados: { lados: number; cor?: string; brasa?: true }[], cor: string, forca: number, visibilidade: "public" | "gm" = "public", opcoes?: OpcoesDaRolagem) => {
    if (!rolar) throw new Error("A mesa de dados não abriu.");
    const caidos = await rolar(dados.map((d, i) => ({ id: d.brasa ? `sobrecarga-${i}` : `troca-${i}`, sides: d.lados, ...(d.brasa ? { sobrecarga: true, accent: COR.sobrecarga, corpo: "brasa" as const } : {}) })), cor, forca, visibilidade, opcoes);
    return caidos.map((d) => d.value);
  }, [rolar]);

  const emCurso = useRef(0);
  const [ocupada, setOcupada] = useState(false);
  /** Uma decisão por vez nesta tela: o segundo clique não rola de novo. */
  const fazer = useCallback(async (passo: () => Promise<string | null>) => {
    if (emCurso.current) return;
    emCurso.current++;
    setOcupada(true);
    try {
      const erro = await passo();
      if (erro) { ref.current.onErro(erro); void reloadLogs(); }
    } catch (e) {
      ref.current.onErro(e instanceof Error ? e.message : "Falha de rede.");
    } finally {
      emCurso.current--;
      setOcupada(false);
    }
  }, [reloadLogs]);

  // ── Com que cada alvo pode se defender ────────────────────────────
  const [lidas, setLidas] = useState<Record<string, OpcoesDoAtaque>>({});
  const pedidas = useRef(new Map<string, Promise<OpcoesDoAtaque | null>>());
  const lerOpcoes = useCallback((a: AlvoDaTroca) => {
    let r = pedidas.current.get(a.logId);
    if (!r) {
      r = opcoesDeDefesaAction({ campaignId, workflowId: a.workflowId }).then((x) => {
        if (!x.ok || !x.dados) { pedidas.current.delete(a.logId); return null; }
        const dados = x.dados;
        setLidas((l) => ({ ...l, [a.logId]: dados }));
        return dados;
      }).catch(() => { pedidas.current.delete(a.logId); return null; });
      pedidas.current.set(a.logId, r);
    }
    return r;
  }, [campaignId]);
  useEffect(() => {
    if (troca?.fase !== "defesa") return;
    for (const a of troca.alvos) if (a.fase === "defesa" && (narrador || !a.alvo.pn || meu(a.alvo))) void lerOpcoes(a);
  }, [troca, narrador, meu, lerOpcoes]);

  // ── Decisões ──────────────────────────────────────────────────────
  const atacar = useCallback((pedido: PedidoDaTela, forca: number) => fazer(async () => {
    if (!sceneId) return "Cena indisponível.";
    const { magista, ...resto } = pedido;
    const pn = !!ref.current.trilha.participantes.find((x) => x.id === pedido.atacanteTokenId && x.lado === "pn");
    // As Esferas têm um teste por turno: as seguintes usam o mesmo.
    const orbe = pedido.esferas ? ref.current.trilha.efeitos.find((e) => e.id === pedido.esferas!.efeitoId) : null, feito = orbe?.teste?.rodada === ref.current.trilha.rodada ? orbe.teste : null;
    const [dado, sobrecarga] = feito ? [feito.dado] : await lancar([{ lados: 10 }, ...(magista ? [{ lados: 10, brasa: true as const }] : [])], pn ? COR.ataquePn : COR.ataque, forca, "public",
      { mao: pedido.atacanteTokenId, ...(magista ? { escolha: true } : {}) });
    const r = await atacarAction({ ...resto, campaignId, sceneId, dado, dadoSobrecarga: sobrecarga ?? null });
    if (!r.ok) { decidirDado(null); return erroDe(r); }
    receber(r.dados ?? []);
    return null;
  }), [campaignId, sceneId, fazer, lancar, receber]);

  const sobrecarga = useCallback((t: Troca, usar: boolean, forca: number) => fazer(async () => {
    let r = await decidirSobrecargaAction({ campaignId, grupoId: t.grupoId, usar });
    if (!r.ok && r.precisaD4) {
      const d4 = await lancar(Array.from({ length: r.precisaD4 }, () => ({ lados: 4 })), COR.sobrecarga, forca);
      r = await decidirSobrecargaAction({ campaignId, grupoId: t.grupoId, usar, d4 });
    }
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, lancar, receber]);

  const noMeio = useCallback((t: Troca, a: AlvoDaTroca): NoMeio => (t.corpoACorpo ? { grau: 0, objeto: null } : ref.current.noMeio(t.atacante.tokenId, a.alvo.tokenId)), []);
  const mandar = useCallback(async (respostas: { alvo: AlvoDaTroca; resposta: Resposta; dado: number | null }[]) => {
    let erro: string | null = null;
    for (const { alvo, resposta, dado } of respostas) {
      const t = trocasRef.current.find((x) => x.alvos.some((a) => a.workflowId === alvo.workflowId)), meio = t ? noMeio(t, alvo) : null, cobertura = resposta.cobertura ?? meio?.grau ?? 0;
      const r = await defenderAction({ campaignId, workflowId: alvo.workflowId, defesa: resposta.defesa, porTokenId: resposta.porTokenId ?? null, reacao: resposta.reacao, ajuste: resposta.ajuste, dado, cobertura, objeto: cobertura ? meio?.objeto ?? null : null });
      if (r.ok) receber([r.dados ?? null]); else erro = erroDe(r);
    }
    return erro;
  }, [campaignId, receber, noMeio]);

  const defender = useCallback((t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[], forca: number) => fazer(async () => {
    const rolam = respostas.filter((x) => x.resposta.defesa), mao = respostas.length === 1 ? respostas[0].resposta.porTokenId ?? respostas[0].alvo.alvo.tokenId : undefined;
    const dados = rolam.length ? await lancar(rolam.map(() => ({ lados: 10 })), COR.defesa, forca, "public", { mao }) : [];
    return mandar(respostas.map((x) => ({ ...x, dado: x.resposta.defesa ? dados[rolam.indexOf(x)] : null })));
  }), [fazer, lancar, mandar]);

  /** A rolagem que só o narrador viu cai para todos quando ele libera. */
  const guardadas = useRef(new Map<string, () => void>());
  const liberar = useCallback((t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[]) => fazer(async () => {
    guardadas.current.get(t.grupoId)?.();
    guardadas.current.delete(t.grupoId);
    return mandar(respostas.map((x) => ({ ...x, dado: x.alvo.proposta?.dado ?? null })));
  }), [fazer, mandar]);

  const dano = useCallback((t: Troca, golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], forca: number) => fazer(async () => {
    const pedidos = golpes.map((g) => ({ ...g, dados: damageDice(g.alvo.danoFormula, g.regiao !== null && (g.alvo.margem ?? 0) >= 7) }));
    const todos = pedidos.flatMap((g) => [...(g.dados ? Array.from({ length: g.dados.quantidade }, () => ({ lados: g.dados!.lados })) : []), ...g.alvo.extras.map(() => ({ lados: 4 }))]);
    const faces = todos.length ? await lancar(todos, COR.dano, forca, "public", { mao: t.atacante.tokenId }) : [];
    let i = 0, erro: string | null = null;
    for (const g of pedidos) {
      const n = g.dados?.quantidade ?? 0, mais = g.alvo.extras.length;
      const r = await resolverDanoAction({ campaignId, logId: g.alvo.logId, regiao: g.regiao, ...(n ? { dados: faces.slice(i, i + n) } : {}), ...(mais ? { extras: faces.slice(i + n, i + n + mais) } : {}) });
      i += n + mais;
      if (r.ok) receber([r.dados ?? null]); else erro = erroDe(r);
    }
    return erro;
  }), [campaignId, fazer, lancar, receber]);

  const cancelar = useCallback((t: Troca) => fazer(async () => {
    const r = await cancelarAtaqueAction({ campaignId, grupoId: t.grupoId });
    if (!r.ok) return erroDe(r);
    guardadas.current.delete(t.grupoId);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);

  const desfazer = useCallback((a: AlvoDaTroca, sentido: "desfazer" | "refazer") => fazer(async () => {
    const r = await desfazerDanoAction({ campaignId, workflowId: a.workflowId, sentido });
    if (!r.ok) return erroDe(r);
    await reloadLogs();
    return null;
  }), [campaignId, fazer, reloadLogs]);

  const ferir = useCallback((a: AlvoDaTroca, ferimento: { tipo: TipoDeFerimento; lado: LadoDoCorpo | null } | null) => fazer(async () => {
    const r = await escolherFerimentoAction({ campaignId, workflowId: a.workflowId, ferimento });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber]);

  // ── Reações mágicas ───────────────────────────────────────────────
  const prumo = useCallback((t: Troca, tokenId: string) => fazer(async () => {
    const r = await prumoAction({ campaignId, grupoId: t.grupoId, tokenId });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const sobressalto = useCallback((a: AlvoDaTroca, tokenId: string, forca: number) => fazer(async () => {
    const [dado] = await lancar([{ lados: 10 }], COR.defesa, forca, "public", { mao: tokenId });
    const r = await sobressaltoAction({ campaignId, workflowId: a.workflowId, tokenId, dado });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, lancar, receber]);
  const sair = useCallback((a: AlvoDaTroca, destino: PontoAxial | null, livre: boolean) => fazer(async () => {
    const r = await sairAction({ campaignId, workflowId: a.workflowId, destino, livre });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber]);

  // ── O dado escolhido fica aceso, o outro sai ──────────────────────
  const pendentes = useRef(new Set<string>());
  useEffect(() => {
    for (const t of trocas) {
      if (t.sobrecarga?.estado === "pendente" && t.fase !== "cancelada") pendentes.current.add(t.grupoId);
      else if (pendentes.current.delete(t.grupoId)) decidirDado(t.fase === "cancelada" ? null : t.sobrecarga?.estado === "usada" ? 1 : 0);
    }
  }, [trocas]);

  // ── O que a mesa do narrador faz sozinha ──────────────────────────
  // O dano rolado vale na hora: uma tentativa por passo do registro.
  const avancados = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador) return;
    for (const a of trocas.flatMap((t) => t.alvos)) {
      if (a.fase !== "dano") continue;
      const chave = `${a.logId}:${logs.filter((l) => l.payload.workflowId === a.workflowId || l.payload.ataqueLogId === a.logId).length}`;
      if (avancados.current.has(chave)) continue;
      avancados.current.add(chave);
      void (a.naCobertura ? danoNaCoberturaAction({ campaignId, workflowId: a.workflowId }) : avancarDanoAction({ campaignId, logId: a.logId })).then(
        (r) => (r.ok ? reloadLogs() : ref.current.onErro(erroDe(r))), () => { avancados.current.delete(chave); });
    }
  }, [narrador, trocas, logs, campaignId, reloadLogs]);

  // O Ferimento escolhido vai para a ficha; desfazer o dano leva ele junto.
  const feridos = useRef(new Map<string, boolean>());
  useEffect(() => {
    if (!narrador || !sceneId) return;
    for (const a of trocas.flatMap((t) => t.alvos)) {
      if (!a.ferimento || !a.aplicado) continue;
      const f = a.ferimento, quem = a.defesa?.por ?? a.alvo, estado = ref.current.trilha.participantes.find((x) => x.id === quem.tokenId)?.estado;
      const igual = (x: Ferimento) => x.parte === f.parte && x.lado === f.lado && x.tipo === f.tipo, tem = estado?.ferimentos.find(igual), quer = !a.aplicado.desfeito, antes = feridos.current.get(a.workflowId);
      if (antes === quer) continue;
      feridos.current.set(a.workflowId, quer);
      // Ao abrir a tela, o que já foi resolvido não se repete.
      if (antes === undefined && (!quer || Date.now() - trocas.find((t) => t.alvos.includes(a))!.mudou > 60_000)) continue;
      if (quer === !!tem) continue;
      void ferimentoAction({ campaignId, sceneId, tokenId: quem.tokenId, ...(quer ? { por: f } : { tirar: tem!.id }) }).then((r) => { if (!r.ok) ref.current.onErro(erroDe(r)); }, () => { feridos.current.delete(a.workflowId); });
    }
  }, [narrador, trocas, campaignId, sceneId]);

  // Os PN rolam a própria defesa: uma rolagem só, que o narrador vê antes.
  const automaticas = useRef(new Set<string>());
  const { defesaAutomatica, liberacaoAutomatica } = trilha;
  useEffect(() => {
    if (!narrador || !defesaAutomatica) return;
    for (const t of trocas) {
      if (t.fase !== "defesa" || Math.abs((t.rodada ?? trilha.rodada) - trilha.rodada) > 1) continue;
      const faltam = t.alvos.filter((a) => a.fase === "defesa" && a.alvo.pn && !a.proposta && !automaticas.current.has(a.logId));
      if (!faltam.length) continue;
      for (const a of faltam) automaticas.current.add(a.logId);
      void (async () => {
        const quem = (a: AlvoDaTroca) => ref.current.trilha.participantes.find((x) => x.id === a.alvo.tokenId);
        const lista = await Promise.all(faltam.map(async (a) => {
          const o = await lerOpcoes(a), q = quem(a);
          return { a, sem: o?.alvo?.opcoes.length === 0, defesa: o?.alvo ? defesaAutomaticaDe(q?.defesaPreferida ?? "esquivar", o.alvo.opcoes) : null, reacao: q ? reacoesRestantes(q) >= (a.duas ? 2 : 1) : true };
        }));
        const rolam = lista.filter((x) => x.defesa), direto = ref.current.trilha.liberacaoAutomatica;
        if (rolam.length) {
          const faces = await lancar(rolam.map(() => ({ lados: 10 })), COR.defesa, 0.35, direto ? "public" : "gm", direto ? undefined : { guardar: (soltar) => guardadas.current.set(t.grupoId, soltar) });
          for (const [i, x] of rolam.entries()) {
            if (direto) { const e = await mandar([{ alvo: x.a, resposta: { defesa: x.defesa!.tipo, reacao: x.reacao, ajuste: 0 }, dado: faces[i] }]); if (e) ref.current.onErro(e); continue; }
            const r = await proporDefesaAction({ campaignId, workflowId: x.a.workflowId, defesa: x.defesa!.tipo, reacao: x.reacao, dado: faces[i] });
            if (r.ok) receber([r.dados ?? null]); else ref.current.onErro(erroDe(r));
          }
        }
        if (direto) { const e = await mandar(lista.filter((x) => x.sem).map((x) => ({ alvo: x.a, resposta: { defesa: null, reacao: false, ajuste: 0 }, dado: null }))); if (e) ref.current.onErro(e); }
      })().catch(() => { for (const a of faltam) automaticas.current.delete(a.logId); });
    }
  }, [narrador, defesaAutomatica, liberacaoAutomatica, trocas, trilha.rodada, lerOpcoes, lancar, mandar, campaignId, receber]);

  const mesa = useMemo<MesaDaTela>(() => ({ registro, receber, reler: reloadLogs, fazer, lancar }), [registro, receber, reloadLogs, fazer, lancar]);
  return { troca, meu, opcoes: (a) => lidas[a.logId] ?? null, ocupada, atacar, sobrecarga, defender, liberar, dano, cancelar, desfazer, prumo, sobressalto, sair, ferir, noMeio, segurar, mesa };
}
