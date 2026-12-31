"use client";

/**
 * A conjuração nesta tela: qual mostrar, o que esta pessoa decide nela e o
 * que a mesa do narrador faz sozinha (rolar pelos PN, aplicar, empurrar).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  aplicarConjuracaoAction, assustarAction, desfazerSustoAction, cancelarConjuracaoAction, cobrarAction, conjurarAction, continuarConjuracaoAction, desequilibrarAction, desfazerConjuracaoAction, encerrarConjuracaoAction, escolherTesteAction, febreAction, frearAction, liberarConjuracaoAction, soltarEmpurraoAction,
  detonarAction, escondidosAction, mudarEscondidoAction, parasitaAction, reacoesMagicasAction, responderConjuracaoAction, sairDaMagiaAction, sobressaltoNaMagiaAction, soltarAction, terminarRedlineAction, testarContraEfeitoAction, testesDaConjuracaoAction, type Escondido, type PedidoDeConjuracao, type TesteDisponivel,
} from "../acoes/conjuracaoActions";
import type { PontoAxial } from "../dominio/escalaMapa";
import type { TokenApresentacao } from "../dominio/tokenApresentacao";
import { type Guardada, segueGuardada } from "./guardadas";
import { type ConjuracaoLida, type Testada, buscaNoMapa, chaveDaFaixa, chaveDaVez, chaveDoResultado, dadosDepois, esperaOsOutros, faseDe, lerConjuracao, lerConjuracoes, oQueContar, pedeOVeredito, podeDesequilibrar, quemEscolhe, trocaEspera, trocou } from "./conjuracao";
import { condicaoAction, condicaoSemCombateAction } from "../acoes/corpoActions";
import { ARPAO, ARPAO_NO_PONTO, CAMPO_CONGELADO, ESCONDIDA, MAR_DE_FOGO, METROS_DO_FILAMENTO, MINA, VERTENTE_DO_ARSENAL, dadosDoUso, ehInstalado } from "./arsenalNoMapa";
import { metrosEntre } from "./area";
import { type Dispositivo, type Efeito, type Lugar, type RespostaAoSusto, dentroDoLugar, efeitoNovo, lugarAgora, metrosDentro, prazoDe } from "./efeitos";
import { acabaram, cobraDeQuemIgnorou } from "./mente";
import { PARASITA, REDLINE, TROCA, dadosDaConjuracao, dadosDoGolpe, magiaDoCombate, testaTecnomagia } from "./magias";
import { aindaEspera } from "./fora";
import { type EstadoTrilha, encerrouTurno, reacoesRestantes } from "./modelo";
import { pontosDos } from "./surtos";
import type { Lutador } from "./troca";
import type { MesaDaTela } from "./useTroca";
import { type ParDoTeste, dadosDoTeste, paresDe } from "./dadoDeSobrecarga";

const RESULTADO_MS = 9000, CONTAR_MS = 30000, ESPERA_MS = 8000;
/** Já decidida: nada nela espera uma pessoa. */
const sozinha = (c: ConjuracaoLida): boolean => faseDe(c) === "aplicar" || (faseDe(c) === "liberar" && !pedeOVeredito(c));
const COR = { magia: "#5cc8ff", teste: "#9fb4c7", dano: "#ff5f74" };
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";

export type PedidoDaMagia = Omit<PedidoDeConjuracao, "campaignId" | "sceneId" | "dados" | "teste" | "facesDosSurtos" | "direcao" | "quedas"> & { /** Arremesso: onde cai com cada desvio, na direção do d6. */ cair?: (direcao: number) => { lugar: Lugar; atingidos: string[] }[]; /** Quantos dados o Impacto põe junto com os da magia e quantos d4 de Integridade os Surtos pedem. */ impacto?: { lados: number; dados: number } | null; d4DosSurtos?: number };
export interface QuemReage { tokenId: string; nome: string; pn: boolean; magias: string[]; bonus: number; cinetica: number }
export interface ConjuracaoNaTela {
  atual: ConjuracaoLida | null;
  /** Como está a que aparece, enquanto espera alguém; `null` = já é resultado. */ comoEsta: Guardada | null;
  /** As que o narrador tirou da frente e ainda esperam alguém. */ fechadas: readonly ConjuracaoLida[];
  /** O resultado sai da tela agora. */ limpar: () => void;
  meu: (l: Lutador) => boolean;
  testes: (c: ConjuracaoLida) => TesteDisponivel[] | null;
  /** O PN rola sozinho nesta conjuração. */
  sozinho: (c: ConjuracaoLida) => boolean;
  reagem: readonly QuemReage[];
  /** Rola os dois dados. */ magista: (tokenId: string) => boolean;
  /** Devolve o id da conjuração, ou `null` se não saiu. */
  conjurar: (p: PedidoDaMagia, forca: number) => Promise<string | null>;
  escolherTeste: (c: ConjuracaoLida, t: "Vigor" | "Mobilidade") => Promise<void>;
  responder: (c: ConjuracaoLida, r: { testada: Testada; reacao: boolean; ajuste: number; semDefesa?: boolean }, forca: number) => Promise<void>;
  liberar: (c: ConjuracaoLida, mais?: { passou?: boolean }) => Promise<void>;
  rolarDado: (c: ConjuracaoLida, forca: number) => Promise<void>;
  levar: (c: ConjuracaoLida, destino: PontoAxial, metros: number) => Promise<void>;
  /** Desarme: o que o alvo solta. */ soltarItem: (c: ConjuracaoLida, item: string) => Promise<void>;
  cancelar: (c: ConjuracaoLida) => Promise<void>;
  /** Narrador: para a magia sem devolver o custo, ou volta a esperar do mesmo ponto. Diz se deu certo. */
  encerrar: (id: string, reabrir?: boolean) => Promise<boolean>;
  desfazer: (c: ConjuracaoLida) => Promise<void>;
  /** Quem passou no teste e ainda pode ser forçado a rolar de novo: o alvo ou, numa área, cada um deles. */
  passaram: (c: ConjuracaoLida) => readonly ConjuracaoLida[];
  desequilibrar: (c: ConjuracaoLida, forca: number, d4: number) => Promise<void>;
  /** Quem conjurou fica com o resultado. */ aceitar: (c: ConjuracaoLida) => void;
  /** Troca: ainda falta alguém testar, e ninguém saiu do lugar. */ esperando: (c: ConjuracaoLida) => boolean;
  frear: (c: ConjuracaoLida, tokenId: string) => Promise<void>;
  /** Deixar o empurrão seguir. */ soltar: (c: ConjuracaoLida) => Promise<void>;
  repetir: (efeitoId: string, tokenId: string) => Promise<void>;
  /** O narrador diz que alguém pisou. */ ativar: (efeitoId: string, tokenId: string) => Promise<void>;
  /** Assombrar: de que lado a sombra vem, em graus no mapa. */ assustar: (efeitoId: string, rumo: number) => Promise<void>;
  /** Fugir, Confrontar (rola na hora) ou Ignorar. Diz se valeu. */ responderSusto: (efeitoId: string, resposta: RespostaAoSusto, x?: { forca?: number; onde?: PontoAxial }) => Promise<boolean>;
  desfazerSusto: (efeitoId: string) => Promise<boolean>;
  sobressalto: (c: ConjuracaoLida, tokenId: string, forca: number) => Promise<void>;
  sair: (c: ConjuracaoLida, destino: PontoAxial | null, livre: boolean) => Promise<void>;
  /** Minas e cargas que só esta pessoa (ou o narrador) sabe onde estão. */ escondidos: readonly Efeito[];
  detonar: (objetoId: string, onde: { lugar: Lugar; atingidos: string[] }) => Promise<void>;
  /** Passa a aparecer para todos ou sai do mapa. */ mudarEscondido: (objetoId: string, mostrar: boolean) => Promise<void>;
}

export function useConjuracao(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean; mesa: MesaDaTela; meu: (l: Lutador) => boolean;
  tokenPorId: ReadonlyMap<string, TokenApresentacao>; lugarDe: (id: string) => { centro: PontoAxial } | null;
  guardadas: ReadonlyMap<string, Guardada>; /** A que o narrador acabou de reabrir. */ naFrente: string | null;
  /** Só o narrador vê: o que a Varredura da Sonda acha. */ dispositivosPerto: (c: PontoAxial, raio: number) => Dispositivo[];
  /** Só o narrador: move o alvo, abre a porta. */ valer: (c: ConjuracaoLida) => void; /** O narrador desfez: quem saiu do lugar volta. */ desvaler: (c: ConjuracaoLida) => void;
  /** O que a explosão neste ponto pega. */ explosaoEm: (c: PontoAxial) => { lugar: Lugar; atingidos: string[] }; tirarEfeito: (id: string) => void;
  onErro: (e: string) => void; onAviso: (e: string) => void;
}): ConjuracaoNaTela {
  const { campaignId, sceneId, trilha, narrador, mesa, meu } = p;
  const { registro, receber, reler, fazer, lancar, surtos, testar, escolha } = mesa;
  const ref = useRef(p);
  ref.current = p;
  // Hesitação e Pacote aparecem na faixa da ação em que entraram.
  const todas = useMemo(() => (sceneId ? lerConjuracoes(registro, sceneId).filter((c) => !c.naAcao) : []), [registro, sceneId]);

  // ── Qual mostrar ──────────────────────────────────────────────────
  const prontas = useRef<{ cena: string | null; ate: Map<string, number> }>({ cena: null, ate: new Map() });
  const [agora, setAgora] = useState(0);
  useEffect(() => {
    const primeira = prontas.current.cena !== sceneId;
    if (primeira) prontas.current = { cena: sceneId, ate: new Map() };
    let novas = false;
    // O que o narrador tem a contar fica mais tempo na tela dele.
    const marcar = (chave: string, c: ConjuracaoLida) => { if (prontas.current.ate.has(chave)) return; prontas.current.ate.set(chave, primeira && Date.now() - c.mudou > 4000 ? 0 : Date.now() + (narrador && oQueContar(c) ? CONTAR_MS : RESULTADO_MS)); novas = true; };
    for (const c of todas) if (c.fim) marcar(chaveDoResultado(c), c);
    // Decidida, só falta valer: ninguém precisa esperar olhando.
    for (const c of todas) if (sozinha(c)) marcar(`${chaveDaVez(c)}:sozinha`, c);
    if (novas) setAgora(Date.now());
  }, [todas, sceneId, narrador]);
  useEffect(() => {
    const faltam = [...prontas.current.ate.values()].map((ate) => ate - Date.now()).filter((ms) => ms > 0);
    if (!faltam.length) return;
    const r = setTimeout(() => setAgora(Date.now()), Math.min(...faltam) + 30);
    return () => clearTimeout(r);
  }, [agora]);
  // O resultado que o Desequilíbrio ainda muda fica para quem conjurou, até decidir ou agir de novo.
  const [aceitas, setAceitas] = useState<ReadonlySet<string>>(new Set());
  const aceitar = useCallback((c: ConjuracaoLida) => setAceitas((s) => new Set([...s, c.grupo ?? c.id])), []);
  const passaram = useCallback((c: ConjuracaoLida) => (!meu(c.de) || aceitas.has(c.grupo ?? c.id) ? [] : (c.grupo ? todas.filter((x) => x.grupo === c.grupo) : [c]).filter(podeDesequilibrar)), [todas, meu, aceitas]);
  const emAberto = useMemo(() => todas.find((c) => {
    if (!c.fim || c.rodada !== trilha.rodada || !passaram(c).length) return false;
    const depois = (id: unknown, em: number) => id === c.de.tokenId && em > c.em;
    return !todas.some((x) => x.id !== c.id && (!c.grupo || x.grupo !== c.grupo) && depois(x.de.tokenId, x.em)) && !registro.some((l) => l.type === "attack_declared" && depois(l.payload.actorTokenId, Date.parse(l.created_at)));
  }) ?? null, [todas, registro, trilha.rodada, passaram]);
  const { guardadas, naFrente } = p, { participantes, defesaAutomatica } = trilha;
  /** O PN rola sozinho: não é a vez de ninguém clicar. */
  const sozinho = useCallback((c: ConjuracaoLida) => narrador && !!c.para?.pn && faseDe(c) === "resposta" && defesaAutomatica && !(c.teste === "Esquivar" && participantes.find((x) => x.id === c.para!.tokenId)?.defesaPreferida === "escolho"), [narrador, defesaAutomatica, participantes]);
  const { atual, comoEsta, fechadas } = useMemo(() => {
    const abertas = todas.filter((c) => { const f = faseDe(c); return f !== "fim" && f !== "cancelada" && f !== "encerrada" && aindaEspera(c, trilha.rodada) && (!sozinha(c) || (prontas.current.ate.get(`${chaveDaVez(c)}:sozinha`) ?? c.mudou + RESULTADO_MS) > Math.max(agora, Date.now() - 500)); });
    const pede = (c: ConjuracaoLida) => { const f = faseDe(c); return f === "teste" || pedeOVeredito(c) ? narrador : f === "freio" ? c.segura!.por.some((id) => meu({ tokenId: id, characterId: null, nome: "", pn: false })) : f === "resposta" ? !!c.para && meu(c.para) : f === "saida" ? !!c.para && (meu(c.para) || meu(c.sobressalto!.por)) : (f === "dano" || f === "destino" || f === "item") && meu(f === "item" ? quemEscolhe(c) : c.de) && !esperaOsOutros(c, todas); };
    const como = (c: ConjuracaoLida): Guardada => ({ fase: faseDe(c), pede: pede(c) && !sozinho(c) }), guardada = (c: ConjuracaoLida) => segueGuardada(guardadas.get(chaveDaFaixa(c)), como(c));
    const soltas = abertas.filter((c) => !guardada(c)), minhas = soltas.filter(pede), fora = abertas.filter((c) => guardada(c) && !soltas.some((x) => chaveDaFaixa(x) === chaveDaFaixa(c)));
    const aberta = (naFrente && (minhas.find((c) => chaveDaFaixa(c) === naFrente) ?? soltas.find((c) => chaveDaFaixa(c) === naFrente))) || (minhas[minhas.length - 1] ?? soltas[0]);
    if (aberta) return { atual: aberta, comoEsta: como(aberta), fechadas: fora };
    const pronta = todas.find((c) => c === emAberto || (c.fim && !(guardadas.has(c.id) && trocaEspera(c, todas)) && !fora.some((x) => chaveDaFaixa(x) === chaveDaFaixa(c)) && !(c.magia === TROCA && c.tipo === "conjurar" && !c.desfeita && trocou(c, todas) === false) && (prontas.current.ate.get(chaveDoResultado(c)) ?? 0) > Math.max(agora, Date.now() - 500))) ?? null;
    return { atual: pronta, comoEsta: pronta && trocaEspera(pronta, todas) ? { fase: "teste", pede: true } : null, fechadas: fora };
  }, [todas, trilha.rodada, narrador, meu, agora, emAberto, guardadas, naFrente, sozinho]);
  const limpar = useCallback(() => { for (const k of prontas.current.ate.keys()) if (!k.endsWith(":sozinha")) prontas.current.ate.set(k, 0); setAgora(Date.now()); }, []);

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

  const conjurar = useCallback(async ({ impacto, d4DosSurtos = 0, cair, ...pedido }: PedidoDaMagia, forca: number) => {
    let id: string | null = null;
    await fazer(async () => {
      const m = magiaDoCombate(pedido.magia);
      if (!sceneId || !m) return "Cena indisponível.";
      const daMagia = dadosDaConjuracao(m, pedido.escolha, pedido.emObjeto === true), lados = [...daMagia, ...Array.from({ length: daMagia.length ? impacto?.dados ?? 0 : 0 }, () => impacto!.lados)], lado = (id?: string | null) => ref.current.tokenPorId.get(id ?? "")?.lado === "pj", testa = testaTecnomagia(m, pedido.protegido === true, !!pedido.paraTokenId && lado(pedido.paraTokenId) !== lado(pedido.deTokenId));
      const pontos = pedido.surtos ? pontosDos(pedido.surtos).length : 0, uso = testa ? [10] : dadosDoUso(m);
      // O d10 do teste de quem conjura ou usa; o de Sobrecarga dele fica no fim.
      const magista = uso.length > 0 && (await escolha.saoMagistas([pedido.deTokenId]))[0], nBase = lados.length + uso.length;
      let pares: ParDoTeste[] | null = null;
      const r = await surtos({ tokenId: pedido.deTokenId, forca, dados: [...[...lados, ...uso].map((l) => ({ lados: l })), ...(magista ? [{ lados: 10, brasa: true as const }] : [])], cor: COR.magia, pontos, d4: d4DosSurtos }, (faces, facesDosSurtos) => escolha.escolher(pares ??= uso.length ? [{ dado: faces[lados.length], ...(magista ? { outro: faces[nBase] } : {}) }] : [], ([par]) =>
        conjurarAction({ ...pedido, campaignId, sceneId, dados: faces.slice(0, lados.length), teste: par?.dado ?? null, ...(par?.outro ? { outro: par.outro } : {}), ...(par?.pago ? { pago: par.pago } : {}), ...(m.arremesso ? { direcao: faces[lados.length + 1], quedas: cair?.(faces[lados.length + 1]) } : {}), ...(pontos ? { facesDosSurtos } : {}) })));
      if (!r.ok) return erroDe(r);
      receber([r.dados ?? null]);
      // Os testes de quem foi atingido são outras linhas do registro.
      if (r.dados && lerConjuracao(r.dados)?.atingidos?.length) void reler();
      id = (r.dados?.payload.workflowId as string | undefined) ?? null;
      return null;
    });
    return id;
  }, [campaignId, sceneId, fazer, surtos, escolha, receber, reler]);
  const escolherTeste = useCallback((c: ConjuracaoLida, testada: "Vigor" | "Mobilidade") => passo(() => escolherTesteAction({ campaignId, id: c.id, testada })), [campaignId, passo]);
  const responder = useCallback((c: ConjuracaoLida, r: { testada: Testada; reacao: boolean; ajuste: number; semDefesa?: boolean }, forca: number) => passo(async () => {
    const pedir = (par: ParDoTeste | null) => responderConjuracaoAction({ campaignId, id: c.id, testada: r.testada, reacao: r.reacao, ajuste: r.ajuste, dado: null, ...par });
    return r.semDefesa ? pedir(null) : testar({ quem: [{ tokenId: c.para!.tokenId, cor: COR.teste }], forca, mao: c.para!.tokenId }, ([par]) => pedir(par));
  }), [campaignId, passo, testar]);
  const liberar = useCallback((c: ConjuracaoLida, mais?: { passou?: boolean }) => passo(async () => {
    return liberarConjuracaoAction({ campaignId, id: c.id, ...mais });
  }), [campaignId, passo]);
  const rolarDado = useCallback((c: ConjuracaoLida, forca: number) => passo(async () => {
    const dados = await lancar(dadosDepois(c).map((lados) => ({ lados })), COR.dano, forca, "public", { mao: c.de.tokenId });
    const r = await continuarConjuracaoAction({ campaignId, id: c.id, dados });
    if (c.grupo) void reler();
    return r;
  }), [campaignId, passo, lancar, reler]);
  const levar = useCallback((c: ConjuracaoLida, destino: PontoAxial, metros: number) => passo(() => continuarConjuracaoAction({ campaignId, id: c.id, destino, metros })), [campaignId, passo]);
  const soltarItem = useCallback((c: ConjuracaoLida, item: string) => passo(() => continuarConjuracaoAction({ campaignId, id: c.id, item })), [campaignId, passo]);
  const cancelar = useCallback((c: ConjuracaoLida) => passo(async () => {
    const r = await cancelarConjuracaoAction({ campaignId, id: c.id });
    if (c.grupo) void reler();
    return r;
  }), [campaignId, passo, reler]);
  const encerrar = useCallback(async (id: string, reabrir = false) => {
    let foi = false;
    await fazer(async () => {
      const r = await encerrarConjuracaoAction({ campaignId, id, reabrir });
      if (!r.ok) return erroDe(r);
      receber(r.dados ?? []);
      foi = true;
      return null;
    });
    return foi;
  }, [campaignId, fazer, receber]);
  const desfazer = useCallback((c: ConjuracaoLida) => passo(async () => {
    // Num ataque em área, a faixa é de um alvo só, mas o que se desfaz é o ataque.
    const mae = magiaDoCombate(c.magia)?.vertente === VERTENTE_DO_ARSENAL && c.grupo ? todas.find((x) => x.id === c.grupo && !x.desfeita) : undefined;
    const r = await desfazerConjuracaoAction({ campaignId, id: (mae ?? c).id });
    if (mae) void reler();
    return r;
  }), [campaignId, passo, todas, reler]);
  const desequilibrar = useCallback((c: ConjuracaoLida, forca: number, d4: number) => passo(async () => {
    // Quem rola de novo é o alvo: o Dado de Sobrecarga, se houver, é dele.
    const [magista] = await escolha.saoMagistas([c.para!.tokenId]);
    let pares: ParDoTeste[] | null = null;
    const r = await surtos({ tokenId: c.de.tokenId, forca, dados: dadosDoTeste(magista), cor: COR.teste, pontos: 1, d4 }, (dados, faces) => escolha.escolher(pares ??= paresDe([magista], dados), ([par]) => desequilibrarAction({ campaignId, id: c.id, ...par, faces })));
    if (c.grupo) void reler();
    return r;
  }), [campaignId, passo, surtos, escolha, reler]);
  const frear = useCallback((c: ConjuracaoLida, tokenId: string) => passo(() => frearAction({ campaignId, id: c.id, tokenId })), [campaignId, passo]);
  const soltar = useCallback((c: ConjuracaoLida) => passo(() => soltarEmpurraoAction({ campaignId, id: c.id })), [campaignId, passo]);
  const repetir = useCallback((efeitoId: string, tokenId: string) => passo(() => testarContraEfeitoAction({ campaignId, sceneId: sceneId!, efeitoId, tokenId, tipo: "repetir" })), [campaignId, sceneId, passo]);

  const assustar = useCallback((efeitoId: string, rumo: number) => passo(() => assustarAction({ campaignId, sceneId: sceneId!, efeitoId, rumo })), [campaignId, sceneId, passo]);
  const responderSusto = useCallback(async (efeitoId: string, resposta: RespostaAoSusto, x: { forca?: number; onde?: PontoAxial } = {}) => {
    const veio: { foi: boolean; teste: ConjuracaoLida | null } = { foi: false, teste: null };
    await passo(async () => {
      const r = await assustarAction({ campaignId, sceneId: sceneId!, efeitoId, resposta, ...(x.onde ? { onde: x.onde } : {}) });
      if (r.ok) { veio.foi = true; veio.teste = r.dados ? lerConjuracao(r.dados) : null; }
      return r;
    });
    // O clique que paga já é o que rola; o PN com defesa automática rola sozinho.
    if (veio.teste && !sozinho(veio.teste)) await responder(veio.teste, { testada: "Vontade", reacao: false, ajuste: 0 }, x.forca ?? 0.5);
    return veio.foi;
  }, [campaignId, sceneId, passo, responder, sozinho]);
  const desfazerSusto = useCallback(async (efeitoId: string) => {
    let foi = false;
    await passo(async () => { const r = await desfazerSustoAction({ campaignId, sceneId: sceneId!, efeitoId }); foi = r.ok; return r; });
    return foi;
  }, [campaignId, sceneId, passo]);
  const ativar = useCallback((efeitoId: string, tokenId: string) => passo(() => testarContraEfeitoAction({ campaignId, sceneId: sceneId!, efeitoId, tokenId, tipo: "pisar", denovo: true })), [campaignId, sceneId, passo]);
  const sobressalto = useCallback((c: ConjuracaoLida, tokenId: string, forca: number) => passo(async () => {
    return testar({ quem: [{ tokenId, cor: COR.teste }], forca, mao: tokenId }, ([par]) => sobressaltoNaMagiaAction({ campaignId, id: c.id, tokenId, ...par }));
  }), [campaignId, passo, testar]);
  const sair = useCallback((c: ConjuracaoLida, destino: PontoAxial | null, livre: boolean) => passo(() => sairDaMagiaAction({ campaignId, id: c.id, destino, livre })), [campaignId, passo]);

  // ── Quem pode reagir com magia ────────────────────────────────────
  const [reagem, setReagem] = useState<QuemReage[]>([]);
  const quantos = trilha.participantes.length;
  useEffect(() => {
    // Sem combate ninguém reage com magia, e o que restou da última luta sai.
    if (trilha.rodada === 0) { setReagem((l) => (l.length ? [] : l)); return; }
    if (!sceneId) return;
    let vale = true;
    void reacoesMagicasAction({ campaignId, sceneId }).then((r) => { if (vale && r.ok && r.dados) setReagem(r.dados); }).catch(() => undefined);
    return () => { vale = false; };
  }, [campaignId, sceneId, quantos, trilha.rodada]);

  // Ninguém segurou o empurrão a tempo: a magia segue.
  const esperas = useRef(new Set<string>());
  useEffect(() => {
    for (const c of todas) {
      if (faseDe(c) !== "freio" || esperas.current.has(c.id) || !(narrador || meu(c.de))) continue;
      esperas.current.add(c.id);
      setTimeout(() => { void soltarEmpurraoAction({ campaignId, id: c.id }).then((r) => (r.ok ? receber([r.dados ?? null]) : void reler()), () => { esperas.current.delete(c.id); void reler(); }); }, ESPERA_MS + (narrador ? 0 : 1500));
    }
  }, [todas, narrador, meu, campaignId, receber, reler]);

  // ── O que a mesa do narrador faz sozinha ──────────────────────────
  const sozinhoRef = useRef(sozinho);
  sozinhoRef.current = sozinho;
  const [denovo, setDenovo] = useState(0), falhas = useRef(new Map<string, number>());
  const tentadas = useRef(new Set<string>()), valeram = useRef(new Set<string>()), desvaleram = useRef(new Set<string>()), jaVistas = useRef<string | null>(null);
  useEffect(() => {
    if (!narrador) return;
    // O que já tinha acabado quando a tela abriu não empurra ninguém de novo.
    if (jaVistas.current !== sceneId) { jaVistas.current = sceneId; for (const c of todas) if (c.fim && !(c.magia === TROCA && c.tipo === "conjurar" && trocou(c, todas) !== true)) valeram.current.add(chaveDaVez(c)); }
    for (const c of todas) {
      const chave = `${c.id}:${c.passo}`, vez = chaveDaVez(c), f = faseDe(c);
      if (f === "fim" && c.magia === TROCA && c.tipo === "conjurar" && !c.desfeita && !valeram.current.has(vez) && trocou(c, todas) !== true) continue;
      if (f === "fim" && !valeram.current.has(vez)) { valeram.current.add(vez); if (!c.desfeita) ref.current.valer(c); }
      if (c.desfeita && !desvaleram.current.has(vez)) { desvaleram.current.add(vez); if (Date.now() - c.mudou < 12_000 && magiaDoCombate(c.magia)?.vertente === VERTENTE_DO_ARSENAL) ref.current.desvaler(c); }
      if (!aindaEspera(c, trilha.rodada) || tentadas.current.has(chave)) continue;
      if (sozinha(c)) {
        tentadas.current.add(chave);
        const eu = f === "liberar" && buscaNoMapa(c) ? ref.current.lugarDe(c.de.tokenId) : null;
        // Falhou: tenta de novo daqui a pouco, até cinco vezes.
        const outraVez = () => {
          const n = (falhas.current.get(chave) ?? 0) + 1;
          falhas.current.set(chave, n);
          if (n < 5) setTimeout(() => { tentadas.current.delete(chave); setDenovo((x) => x + 1); }, 6000);
        };
        void (f === "liberar" ? liberarConjuracaoAction({ campaignId, id: c.id, ...(eu ? { dispositivos: ref.current.dispositivosPerto(eu.centro, 15) } : {}) }) : aplicarConjuracaoAction({ campaignId, id: c.id })).then((r) => { if (r.ok) receber([r.dados ?? null]); else { void reler(); outraVez(); } }, outraVez);
      } else if (sozinhoRef.current(c)) {
        tentadas.current.add(chave);
        void (async () => {
          const testes = await lerTestes(c), quem = trilha.participantes.find((x) => x.id === c.para!.tokenId);
          const t = testes.find((x) => x.testada === (quem?.defesaPreferida === "bloquear" ? "Bloquear" : c.testada)) ?? testes.find((x) => x.testada === c.testada) ?? null;
          const pedir = (par: ParDoTeste | null) => responderConjuracaoAction({ campaignId, id: c.id, testada: t?.testada ?? c.testada!, reacao: quem ? reacoesRestantes(quem) > 0 : true, ajuste: 0, dado: null, ...par });
          const r = await (t ? testar({ quem: [{ tokenId: c.para!.tokenId, cor: COR.teste }], forca: 0.35 }, ([par]) => pedir(par)) : pedir(null));
          if (r.ok) receber([r.dados ?? null]); else ref.current.onErro(erroDe(r));
        })().catch(() => { tentadas.current.delete(chave); });
      }
    }
  }, [narrador, todas, sceneId, trilha, campaignId, receber, reler, lerTestes, testar, denovo]);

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
        const dados = await lancar(Array.from({ length: 1 + (e.impacto ?? 0) }, () => ({ lados: 4 })), COR.dano, 0.35);
        const r = await parasitaAction({ campaignId, sceneId, efeitoId: e.id, dados });
        if (r.ok && r.dados) ref.current.onAviso(`Parasita: ${r.dados.nome} perde ${r.dados.dano} PV${r.dados.cura ? `, ${r.dados.dono} recupera ${r.dados.cura}` : ""}`);
      })().catch(() => { febres.current.delete(chave); });
    }
  }, [narrador, sceneId, trilha, campaignId, lancar]);

  // A Manada e o Assombrar cobram depois de postos, e Nublar e Marionete podem acabar sozinhos.
  const cobradas = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador || !sceneId) return;
    for (const e of trilha.efeitos) {
      const ignorou = cobraDeQuemIgnorou(e, trilha.participantes.find((x) => x.id === e.em) ?? null, trilha.rodada), dado = ignorou ? "1d6" : e.deve?.dado, chave = `${e.id}:${ignorou ? trilha.rodada : e.deve?.rodada}`;
      if (!dado || cobradas.current.has(chave)) continue;
      cobradas.current.add(chave);
      void (async () => {
        const dados = await lancar(dadosDoGolpe(dado).map((lados) => ({ lados })), COR.dano, 0.35), r = await cobrarAction({ campaignId, sceneId, efeitoId: e.id, dados });
        if (r.ok) receber([r.dados ?? null]);
      })().catch(() => { cobradas.current.delete(chave); });
    }
    for (const e of acabaram(trilha, (id) => ref.current.lugarDe(id)?.centro ?? null)) {
      if (cobradas.current.has(e.id)) continue;
      cobradas.current.add(e.id);
      ref.current.onAviso(`${magiaDoCombate(e.magia)!.nome} termina`);
      ref.current.tirarEfeito(e.id);
    }
  }, [narrador, sceneId, trilha, p.tokenPorId, campaignId, lancar, receber]);

  // O Redline acaba e cobra da máquina.
  const redlines = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador || !sceneId) return;
    const valem = new Set(trilha.efeitos.flatMap((e) => (e.magia === REDLINE ? [e.id] : [])));
    for (const id of valem) redlines.current.add(id);
    for (const c of todas) {
      if (c.magia !== REDLINE || c.tipo !== "conjurar" || !c.fim || c.desfeita || valem.has(c.id) || cobradas.current.has(c.id) || todas.some((x) => x.origem === c.id && x.tipo === "sofrer")) continue;
      // O registro pode chegar antes do efeito.
      if (!redlines.current.has(c.id) && Date.now() - c.mudou < 20000) continue;
      cobradas.current.add(c.id);
      void (async () => {
        const [dado] = await lancar([{ lados: 6 }], COR.dano, 0.35), r = await terminarRedlineAction({ campaignId, sceneId, id: c.id, dado });
        if (r.ok) receber([r.dados ?? null]);
      })().catch(() => { cobradas.current.delete(c.id); });
    }
  }, [narrador, sceneId, trilha.efeitos, todas, campaignId, lancar, receber]);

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
    const daArea = async (x: { campaignId: string; sceneId: string; tokenId: string; slug: string; por: boolean }) => (trilha.rodada === 0 ? condicaoSemCombateAction({ ...x, nivel: null }) : condicaoAction(x));
    for (const e of trilha.efeitos) {
      const m = magiaDoCombate(e.magia);
      const area = lugarAgora(e, (id) => ref.current.lugarDe(id)?.centro ?? null), saturacao = m?.enquantoDentro?.[e.escolha];
      if (!area || e.feito || m?.aoAndar || (!saturacao && m?.slug !== "biotica_colonia_sentinela" && !m?.pisar?.[e.escolha])) continue;
      for (const t of tokenPorId.values()) {
        const l = ref.current.lugarDe(t.id), chave = `${e.id}:${t.id}`;
        if (!l || (t.id === e.de && (e.em === e.de || m?.slug === "biotica_colonia_sentinela" || m?.slug === "material_armadilha"))) continue;
        const esta = dentroDoLugar(l.centro, area), estava = saturacao ? antes?.get(chave) ?? t.condicoes.includes(saturacao as never) : antes?.get(chave);
        novo.set(chave, esta);
        if (estava === undefined || esta === estava) continue;
        if (saturacao) {
          if (narrador && sceneId) { condicoesDaArea.current.set(chave, { tokenId: t.id, slug: saturacao }); void daArea({ campaignId, sceneId, tokenId: t.id, slug: saturacao, por: esta }).catch(() => undefined); }
        } else if (m!.slug === "biotica_colonia_sentinela") {
          const dono = trilha.participantes.find((x) => x.id === e.de);
          if (narrador || (dono && meu({ tokenId: dono.id, characterId: null, nome: dono.nome, pn: dono.lado === "pn" }))) ref.current.onAviso(`Colônia Sentinela: ${t.nome} ${esta ? "entrou" : "saiu"}`);
        } else if (esta && narrador && sceneId) {
          void testarContraEfeitoAction({ campaignId, sceneId, efeitoId: e.id, tokenId: t.id, tipo: "pisar" }).then((r) => { if (r.ok) receber([r.dados ?? null]); }, () => undefined);
        }
      }
    }
    // A área acabou: a saturação que ela dava também.
    for (const [chave, x] of condicoesDaArea.current) if (antes?.get(chave) && !novo.has(chave)) { condicoesDaArea.current.delete(chave); if (narrador && sceneId) void daArea({ campaignId, sceneId, tokenId: x.tokenId, slug: x.slug, por: false }).catch(() => undefined); }
    dentro.current = novo;
  }, [trilha, tokenPorId, narrador, meu, campaignId, sceneId, receber]);

  // ── Minas e cargas escondidas ─────────────────────────────────────
  // Só chegam por esta leitura, que devolve apenas o que esta pessoa pode ler.
  const [lidosDoMapa, setLidosDoMapa] = useState<{ cena: string; itens: Escondido[] } | null>(null);
  const mexeuNosEscondidos = useMemo(() => registro.filter((l) => { const c = l.payload.conjuracao as { escondida?: boolean; magia?: string } | undefined; return l.type === "objeto_fora" || c?.escondida || c?.magia?.startsWith("explosao_"); }).map((l) => l.id).join(), [registro]);
  useEffect(() => {
    if (!sceneId) return;
    let vale = true;
    void escondidosAction({ campaignId, sceneId }).then((r) => { if (vale && r.ok && r.dados) setLidosDoMapa({ cena: sceneId, itens: r.dados }); }).catch(() => undefined);
    return () => { vale = false; };
  }, [campaignId, sceneId, mexeuNosEscondidos]);
  const escondidos = useMemo(() => (lidosDoMapa?.cena !== sceneId ? [] : lidosDoMapa.itens.filter((x) => !trilha.efeitos.some((e) => e.id === x.id))
    .map((x) => efeitoNovo({ id: x.id, magia: x.magia, de: x.de.tokenId, vertente: 0, escolha: ESCONDIDA, lugar: x.lugar, ...prazoDe(x.magia, trilha) }))), [lidosDoMapa, sceneId, trilha]);
  const detonar = useCallback((objetoId: string, onde: { lugar: Lugar; atingidos: string[] }) => passo(async () => {
    const r = await detonarAction({ campaignId, sceneId: sceneId!, objetoId, ...onde });
    if (r.ok) void reler();
    return r;
  }), [campaignId, sceneId, passo, reler]);
  const mudarEscondido = useCallback((objetoId: string, mostrar: boolean) => passo(() => mudarEscondidoAction({ campaignId, sceneId: sceneId!, objetoId, mostrar })), [campaignId, sceneId, passo]);

  // ── Quem anda perto do que o Arsenal deixou no mapa ───────────────
  const ondeEstavam = useRef(new Map<string, PontoAxial>()), jaNoMapa = useRef(new Set<string>()), encerrados = useRef(new Set<string>()), feitas = useRef(new Set<string>()), andaram = useRef(new Map<string, number>());
  useEffect(() => {
    if (!narrador || !sceneId) return;
    const lugares = new Map([...tokenPorId.keys()].flatMap((id) => { const c = ref.current.lugarDe(id)?.centro; return c ? [[id, c] as const] : []; })), noMapaAgora = [...trilha.efeitos, ...escondidos];
    const fecharam = new Set(trilha.participantes.filter(encerrouTurno).map((x) => `${x.id}:${trilha.rodada}`));
    const pisar = (e: Efeito, tokenId: string, chave: string, dado?: string) => {
      if (feitas.current.has(chave)) return;
      feitas.current.add(chave);
      void (async () => {
        const dados = dado ? await lancar(dadosDoGolpe(dado).map((lados) => ({ lados })), COR.dano, 0.35) : undefined;
        const r = await testarContraEfeitoAction({ campaignId, sceneId, efeitoId: e.id, tokenId, tipo: "pisar", ...(dados ? { dados } : {}) });
        if (r.ok) receber([r.dados ?? null]);
      })().catch(() => { feitas.current.delete(chave); });
    };
    for (const e of noMapaAgora) {
      if (e.magia === ARPAO || e.magia === ARPAO_NO_PONTO) {
        const a = lugares.get(e.de), b = e.em ? lugares.get(e.em) : e.lugar?.c;
        if (a && b && metrosEntre(a, b) > METROS_DO_FILAMENTO + 0.5 && !feitas.current.has(e.id)) { feitas.current.add(e.id); ref.current.onAviso("O filamento do arpão rompeu"); ref.current.tirarEfeito(e.id); }
        continue;
      }
      if (!e.lugar || !jaNoMapa.current.has(e.id) || (e.magia !== MINA && e.magia !== CAMPO_CONGELADO && e.magia !== MAR_DE_FOGO)) continue;
      const m = magiaDoCombate(e.magia)!, area: Lugar = e.magia === MINA ? { c: e.lugar.c, forma: "circulo", tam: m.raio! } : e.lugar;
      for (const [id, agora] of lugares) {
        const antes = ondeEstavam.current.get(id), chave = `${e.id}:${id}:${trilha.rodada}`;
        if (e.magia === MAR_DE_FOGO && fecharam.has(`${id}:${trilha.rodada}`) && !encerrados.current.has(`${id}:${trilha.rodada}`) && dentroDoLugar(agora, area)) pisar(e, id, chave, m.golpe!.dado);
        const metros = antes && metrosEntre(antes, agora) > 0.05 ? metrosDentro(antes, agora, area) : 0;
        if (!metros) continue;
        if (e.magia === CAMPO_CONGELADO) {
          const total = (andaram.current.get(chave) ?? 0) + metros;
          andaram.current.set(chave, total);
          if (total >= m.aoAndar! - 0.1) pisar(e, id, chave);
        } else if (!dentroDoLugar(antes!, area)) {
          if (e.magia === MAR_DE_FOGO) pisar(e, id, chave, m.golpe!.dado);
          else if (!feitas.current.has(e.id)) {
            feitas.current.add(e.id);
            void detonarAction({ campaignId, sceneId, objetoId: e.id, ...ref.current.explosaoEm(e.lugar.c) }).then((r) => { if (r.ok) { receber([r.dados ?? null]); void reler(); } else ref.current.onErro(erroDe(r)); }, () => { feitas.current.delete(e.id); });
          }
        }
      }
    }
    // A mina que voltou com o Desfazer pode explodir de novo.
    for (const id of jaNoMapa.current) if (!noMapaAgora.some((e) => e.id === id)) feitas.current.delete(id);
    ondeEstavam.current = lugares; jaNoMapa.current = new Set(noMapaAgora.filter((e) => e.lugar || ehInstalado(e.magia)).map((e) => e.id)); encerrados.current = fecharam;
  }, [narrador, sceneId, trilha, escondidos, tokenPorId, campaignId, lancar, receber, reler]);

  return { escondidos, detonar, mudarEscondido, atual, comoEsta, fechadas, limpar, meu, testes: (c) => lidos[chaveDoTeste(c)] ?? null, magista: escolha.magista, sozinho, reagem, conjurar, escolherTeste, responder, liberar, rolarDado, levar, soltarItem, cancelar, encerrar, desfazer, passaram, desequilibrar, aceitar, esperando: (c) => trocaEspera(c, todas), frear, soltar, repetir, assustar, responderSusto, desfazerSusto, ativar, sobressalto, sair };
}
