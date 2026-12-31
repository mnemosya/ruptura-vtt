"use client";

/**
 * A troca de ataque e defesa nesta tela: qual mostrar, o que esta pessoa
 * decide nela e os dados que cada decisão joga na mesa.
 *
 * O estado vem do registro da mesa (`lerTrocas`); o que esta tela acabou de
 * gravar entra na hora, sem esperar o registro voltar.
 */

import { type Guardada, segueGuardada } from "./guardadas";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCampaignSession } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { type BodyRegion, damageDice } from "@/lib/character/attack";
import type { TableLogEntry } from "@/lib/table";
import type { AcaoDaMaquina } from "./substituir";
import {
  atacarAction, escolherDadoDaDefesaAction, magistasDosPnAction, desviarAction, voltarDesvioAction, cancelarAtaqueAction, corrigirDefesaAction, mudarCdDoAtaqueAction, defesaDosPnAction, desfazerReacaoNoAtaqueAction, reagirNoAtaqueAction, segundoDesfechoAction, escolherDesfechoAction, redirecionarAction, acoesDaUsurpacaoAction, substituirAction, desfazerSubstituirAction, danoNaCoberturaAction, escolherFerimentoAction, decidirSobrecargaAction, defenderAction, encerrarAtaqueAction, opcoesDeDefesaAction, proporDefesaAction, prumoAction, sairAction, sobressaltoAction, defletirAction, segurarDanoAction, empurraoAction, toxinaAction, voltarAntesDoDanoAction,
  type DefesaDisponivel, type PedidoDeAtaque,
} from "../acoes/trocaActions";
import type { PontoAxial } from "../dominio/escalaMapa";
import { type OpcoesDaRolagem, useRolarNaMesa } from "../dados3d/ContextoMesaDados";
import { decidirDado } from "../dados3d/escolhaDeDados";
import { type ComEscolha, type ParDoTeste, comD4DeIntegridade, dadosDoTeste, maoDoTeste, paresDe } from "./dadoDeSobrecarga";
import type { EscolhaDoDado } from "./useEscolhaDoDado";
import { resolverDanoAction } from "../painel/acoes/ataquePainel";
import { avancarDanoAction } from "../painel/acoes/combatePainel";
import { ferimentoAction } from "../acoes/corpoActions";
import type { Grau } from "./cobertura";
import { lerConjuracoes } from "./conjuracao";
import { HESITACAO, LAPLACE } from "./magias";
import type { Ferimento, LadoDoCorpo, TipoDeFerimento } from "./estado";
import type { EmpurraoDoCritico } from "./criticos";
import { aindaEspera } from "./fora";
import { type EstadoTrilha, reacoesRestantes } from "./modelo";
import { pontosDos } from "./surtos";
import type { Desvio } from "./serpentina";
import { type AlvoDaTroca, type Lutador, type TipoDeDefesa, type Troca, dadosDosExtras, extrasDosGolpes, defesaAutomaticaDe, esquivouComFolga, largouODado, lerTrocas, quemDecide, teveDano } from "./troca";

/** O resultado fica à vista por este tempo. */
const RESULTADO_MS = 9000;
/** Quanto a faixa espera o dado de dano cair antes de voltar. */
const NO_AR_MS = 20000;
/** Do dado do ataque parado ao da defesa: o bastante para ler o número. */
const LER_O_ATAQUE_MS = 1000;
/** Quem atacou fechou a página: passado isto, a tela do narrador rola pelo PN. */
const QUEM_ATACOU_MS = 12000;
const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));
const COR = { ataque: "#00d4ff", ataquePn: "#ff6b7d", sobrecarga: "#ff8a1f", defesa: "#9fb4c7", dano: "#ff5f74" };

export type OpcoesDoAtaque = { alvo: DefesaDisponivel | null; aliados: DefesaDisponivel[] };
export type PedidoDaTela = Omit<PedidoDeAtaque, "campaignId" | "sceneId" | "dado" | "dadoSobrecarga" | "facesDosSurtos"> & { magista: boolean; /** Os d4 de Integridade que os Surtos pedem. */ d4DosSurtos?: number };
export interface Resposta { defesa: TipoDeDefesa | null; reacao: boolean; ajuste: number; porTokenId?: string; cobertura?: Grau; /** Narrador, sem defesa: a CD do ataque. */ cd?: number }
export interface Correcao { defesa: TipoDeDefesa; reacao: boolean; ajuste: number; cobertura: Grau }
/** O que há entre quem ataca e quem se defende, visto do mapa. */
export interface NoMeio { grau: Grau; objeto: { id: string; nome: string; grande: boolean } | null; /** O objeto está encostado no alvo. */ colado?: boolean }

export interface TrocaNaTela {
  troca: Troca | null;
  /** Como está a que aparece, enquanto espera alguém; `null` = já é resultado. */ comoEsta: Guardada | null;
  /** As que o narrador tirou da frente e ainda esperam alguém. */ fechadas: readonly Troca[];
  /** O resultado sai da tela agora. */ limpar: () => void;
  /** Quem decide por este lutador é esta pessoa. */
  meu: (l: Lutador) => boolean;
  opcoes: (a: AlvoDaTroca) => OpcoesDoAtaque | null;
  ocupada: boolean;
  atacar: (p: PedidoDaTela, forca: number) => Promise<void>;
  sobrecarga: (t: Troca, usar: boolean, forca: number) => Promise<void>;
  /** O mesmo, para quem se defendeu. */ sobrecargaDaDefesa: (a: AlvoDaTroca, usar: boolean) => Promise<void>;
  defender: (t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[], forca: number) => Promise<void>;
  liberar: (t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[]) => Promise<void>;
  /** Narrador: com o mesmo dado, o PN se defende de outro jeito. Vale até o dano sair. */
  corrigir: (t: Troca, a: AlvoDaTroca, x: Correcao) => Promise<void>;
  /** Narrador: outra CD para quem não se defendeu. Vale até o dano sair. */
  mudarCd: (a: AlvoDaTroca, cd: number) => Promise<void>;
  dano: (t: Troca, golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], forca: number) => Promise<void>;
  cancelar: (t: Troca) => Promise<void>;
  /** Narrador: para o ataque sem devolver o gasto, ou volta a esperar do mesmo ponto. Diz se deu certo. */
  encerrar: (grupoId: string, reabrir?: boolean) => Promise<boolean>;
  /** Narrador: o ataque que acabou de tirar vida e ainda dá para desfazer. */ desfazivel: Troca | null;
  /** Narrador: a vida volta e o ataque espera de novo a Região, com a defesa por corrigir. */
  voltar: (t: Troca) => Promise<void>;
  /** Trajetória Serpentina: para onde os disparos seguem; `null` = volta a escolher. */
  desviar: (t: Troca, desvios: Desvio[] | null) => Promise<void>;
  prumo: (t: Troca, tokenId: string) => Promise<void>;
  sobressalto: (a: AlvoDaTroca, tokenId: string, forca: number) => Promise<void>;
  defletir: (t: Troca, tokenId: string, forca: number) => Promise<void>;
  /** Hesitação e Pacote: uma Reação contra o ataque de outra pessoa. */ reagir: (t: Troca, tokenId: string, magia: string, forca: number, mais?: MaisDaReacao) => Promise<void>;
  desfazerReacao: (t: Troca, id: string) => Promise<void>;
  /** Laplace: o ataque ou uma defesa ganha outro dado, e depois se escolhe qual vale. */ segundo: (t: Troca, tokenId: string, x: { lado: "ataque" | "defesa"; golpe?: string; mao: string }, forca: number) => Promise<void>;
  escolherDesfecho: (t: Troca, id: string, vale: 0 | 1) => Promise<void>;
  /** Usurpação: quem a máquina ataca agora. */ redirecionar: (t: Troca, id: string, alvo: string) => Promise<void>;
  /** Usurpação: o que a máquina pode fazer no lugar do ataque. */ acoesDaMaquina: (t: Troca, id: string) => Promise<AcaoDaMaquina[] | null>;
  substituir: (t: Troca, id: string, x: { chave: string; alvo?: string; destino?: PontoAxial; origem?: PontoAxial }) => Promise<void>; desfazerSubstituir: (t: Troca) => Promise<void>;
  /** Desta rodada: os ataques que deram lugar a outra ação, e os que voltaram a esperar. */ substituidas: readonly Troca[];
  /** O ataque que a máquina fez no lugar deste. */ noLugarDe: (t: Troca) => Troca | null;
  /** Absorver Energia e Escudo Instintivo: depois da defesa, antes do dano. */ segurarDano: (a: AlvoDaTroca, tokenId: string, magia: string) => Promise<void>;
  /** Para onde o Sobressalto leva; `null` = fica no lugar. */
  sair: (a: AlvoDaTroca, destino: PontoAxial | null, livre: boolean) => Promise<void>;
  /** Dano Massivo: `null` = Sem Ferimento. */
  ferir: (a: AlvoDaTroca, f: { tipo: TipoDeFerimento; lado: LadoDoCorpo | null } | null) => Promise<void>;
  noMeio: (t: Troca, a: AlvoDaTroca) => NoMeio;
  /** O PN não conseguiu registrar a defesa sozinho. */ desistiu: (a: AlvoDaTroca) => boolean;
  /** Enquanto o ponteiro está em cima, o resultado não sai. */
  segurar: (sim: boolean) => void;
  /** O que a conjuração usa também: o registro, os dados na mesa e uma decisão por vez. */
  mesa: MesaDaTela;
}
export type Fazer = (passo: () => Promise<string | null>) => Promise<void>;
export interface MesaDaTela {
  registro: readonly TableLogEntry[]; receber: (novos: (TableLogEntry | null)[]) => void; reler: () => Promise<unknown>; fazer: Fazer;
  /** Rola o d10 do teste com os dados do Surto e chama a ação; se a ficha mudou e faltou d4, rola o que faltou. */
  surtos: <R extends { ok: boolean; precisaD4?: number }>(x: { tokenId: string; forca: number; dados: { lados: number; brasa?: true }[]; cor: string; pontos: number; d4: number }, agir: (dados: number[], faces: { psiquicos: number[]; d4: number[] }) => Promise<R>) => Promise<R>;
  lancar: (dados: { lados: number; cor?: string; brasa?: true }[], cor: string, forca: number, visibilidade?: "public" | "gm", opcoes?: OpcoesDaRolagem) => Promise<number[]>;
  /** Um d10 de teste por pessoa, com o de Sobrecarga de quem é magista, e a troca antes de a ação valer. `mao`: quem lança. */
  testar: <R extends ComEscolha>(x: { quem: { tokenId: string; cor: string }[]; forca: number; mao?: string }, agir: (pares: ParDoTeste[]) => Promise<R>) => Promise<R>;
  escolha: EscolhaDoDado;
}

const juntar = (extras: readonly TableLogEntry[], logs: readonly TableLogEntry[]): TableLogEntry[] => {
  const ids = new Set(logs.map((l) => l.id)), novos = extras.filter((l) => !ids.has(l.id));
  return novos.length ? [...novos, ...logs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)) : [...logs];
};
interface Par { dado: number; dadoSobrecarga: number | null }
const erroDe = (r: { erro?: string }) => r.erro ?? "Falha de rede.";
const passou = (t: Troca) => t.fase === "fim" || t.fase === "dano";
/** O resultado que aparece por um tempo. Trocar o dado traz outro, e também o dano depois de um erro corrigido ou desfeito. */
const chaveDoFim = (t: Troca) => `${t.grupoId}:${t.fase}:${t.sobrecarga?.estado === "usada"}:${t.alvos.filter((a) => a.sobrecarga?.estado === "usada").length}:${teveDano(t) ? t.alvos.map((a) => a.workflowId).join() : ""}`;

const DADO_DA_MAGIA = "#5cc8ff";
/** `semOperador`: o sistema responde com a própria CD, sem dado. `para`: quem age antes, na Antecipação. */
export interface MaisDaReacao { semOperador?: boolean; para?: string }
/** Na Hesitação rola o alvo; no Pacote e na Usurpação, quem reage e quem opera o sistema. */
export const testeDaReacao = (magia: string, tokenId: string, alvo: string, forca: number, semOperador = false) => ({
  quem: magia === HESITACAO ? [{ tokenId: alvo, cor: COR.defesa }] : [{ tokenId, cor: DADO_DA_MAGIA }, ...(semOperador ? [] : [{ tokenId: alvo, cor: COR.defesa }])], forca, mao: magia === HESITACAO ? alvo : tokenId,
});

/** `avisar`: o ataque mudou aqui, as outras telas conferem. `conferir`: o que esta faz ao ser avisada. */
export interface CanalDaTroca { avisar: () => void; conferir: () => void; /** Conta às outras telas que o dado de dano destes golpes saiu da mão. */ lancou: (golpes: string[]) => void; /** O mesmo, vindo delas. */ lancaram: (golpes: string[]) => void }

export function useTroca(p: {
  campaignId: string; sceneId: string | null; trilha: EstadoTrilha; narrador: boolean;
  podeComandar: (tokenId: string) => boolean; onErro: (e: string) => void;
  canal: CanalDaTroca; escolhaDoDado: EscolhaDoDado;
  guardadas: ReadonlyMap<string, Guardada>; /** A que o narrador acabou de reabrir. */ naFrente: string | null;
  /** `desde`: rebatido, o que conta é o último trecho. */ noMeio: (deId: string, ateId: string, desde: PontoAxial | null) => NoMeio;
  /** Até onde o Empurrão do sucesso crítico leva o alvo, e quem o leva. */ empurrao: (t: Troca, a: AlvoDaTroca) => { caminho: EmpurraoDoCritico; ir: () => void } | null;
  desempurrar: (tokenId: string, e: EmpurraoDoCritico) => void;
}): TrocaNaTela {
  const { campaignId, sceneId, narrador, trilha } = p;
  const { logs, reloadLogs } = useCampaignSession();
  const rolar = useRolarNaMesa();
  const { canal } = p;
  useEffect(() => { canal.conferir = () => void reloadLogs(); return () => { canal.conferir = () => {}; }; }, [canal, reloadLogs]);
  const ref = useRef(p);
  ref.current = p;

  /** Golpes com o dado de dano no ar: a faixa já saiu da frente. Se o resultado não vier, ela volta. Quem rolou sabe do erro na hora, e por isso espera mais. */
  const [noAr, setNoAr] = useState<ReadonlySet<string>>(new Set());
  const voar = useCallback((golpes: string[], teto = NO_AR_MS) => {
    const pousar = () => setNoAr((s) => { const n = new Set(s); for (const g of golpes) n.delete(g); return n; });
    setNoAr((s) => new Set([...s, ...golpes]));
    setTimeout(pousar, teto);
    return pousar;
  }, []);
  useEffect(() => { canal.lancaram = (golpes) => void voar(golpes); return () => { canal.lancaram = () => {}; }; }, [canal, voar]);

  const [extras, setExtras] = useState<TableLogEntry[]>([]);
  const receber = useCallback((novos: (TableLogEntry | null)[]) => {
    const l = novos.filter((x): x is TableLogEntry => !!x);
    if (!l.length) return;
    setExtras((e) => [...l, ...e].slice(0, 60));
    ref.current.canal.avisar();
  }, []);
  const registro = useMemo(() => juntar(extras, logs), [extras, logs]);
  const { podeComandar } = p;
  const meu = useCallback((l: Lutador) => (narrador ? l.pn : podeComandar(l.tokenId)), [narrador, podeComandar]);
  // Quando nada espera pela troca do dado, ela é só de quem escolhe, até o ataque seguinte: para o resto da mesa, acabou.
  const trocas = useMemo(() => {
    const lidas = sceneId ? lerTrocas(registro, sceneId) : [];
    return lidas.map((t) => ((t.fase === "sobrecarga" || t.fase === "escolha") && !t.prende && (!quemDecide(t).some(meu) || largouODado(t, lidas)) ? { ...t, fase: "fim" as const } : t));
  }, [registro, sceneId, meu]);
  const trocasRef = useRef(trocas);
  trocasRef.current = trocas;

  // O Vigor do crítico e a escolha do item ainda são deste golpe: a cada passo deles, o Desfazer conta o tempo de novo.
  const passosDoCritico = useMemo(() => new Map((sceneId ? lerConjuracoes(registro, sceneId) : []).filter((c) => c.golpe).map((c) => [c.id, c.passo])), [registro, sceneId]);
  const chaveDaTroca = useCallback((t: Troca) => `${chaveDoFim(t)}:${t.alvos.flatMap((a) => (a.doCritico?.testes ?? []).map((x) => passosDoCritico.get(x.id) ?? "")).join()}`, [passosDoCritico]);

  // ── Qual mostrar ──────────────────────────────────────────────────
  // O que já estava pronto quando a tela abriu não volta a aparecer.
  const prontas = useRef<{ cena: string | null; em: Map<string, number> }>({ cena: null, em: new Map() });
  const [agora, setAgora] = useState(0);
  const parado = useRef<number | null>(null);
  const segurar = useCallback((sim: boolean) => {
    if (sim) { parado.current ??= Date.now(); return; }
    if (parado.current === null) return;
    // Só o que ainda estava à vista ganha mais tempo: o que já tinha saído não volta.
    for (const [k, em] of prontas.current.em) if (em + RESULTADO_MS > parado.current) prontas.current.em.set(k, Date.now());
    parado.current = null;
    setAgora(Date.now());
  }, []);
  useEffect(() => {
    const primeira = prontas.current.cena !== sceneId;
    if (primeira) prontas.current = { cena: sceneId, em: new Map() };
    let novas = false;
    for (const t of trocas) {
      const chave = chaveDaTroca(t);
      if (passou(t) && !prontas.current.em.has(chave)) { prontas.current.em.set(chave, primeira ? 0 : Date.now()); novas = true; }
    }
    if (novas && !primeira) setAgora(Date.now());
  }, [trocas, sceneId, chaveDaTroca]);
  useEffect(() => {
    const faltam = [...prontas.current.em.values()].map((em) => em + RESULTADO_MS - Date.now()).filter((ms) => ms > 0);
    if (!faltam.length) return;
    const r = setTimeout(() => { if (parado.current === null) setAgora(Date.now()); }, Math.min(...faltam) + 30);
    return () => clearTimeout(r);
  }, [agora]);

  const [lidas, setLidas] = useState<Record<string, OpcoesDoAtaque>>({});
  const [desistiu, setDesistiu] = useState<ReadonlySet<string>>(new Set());
  const { guardadas: tiradas, naFrente } = p, { participantes, defesaAutomatica: rolamSozinhos } = trilha;
  const { troca, comoEsta, fechadas, desfazivel } = useMemo(() => {
    const pede = (t: Troca) => (t.fase !== "defesa" ? quemDecide(t).some(meu) : t.alvos.some((a) => a.fase === "defesa" && (meu(a.alvo) || (!!a.sobressalto?.aberto && meu(a.sobressalto.por)))));
    // Um ataque deixado para trás há mais de uma rodada não prende a faixa.
    const abertas = trocas.filter((t) => !passou(t) && t.fase !== "cancelada" && !(t.fase === "regiao" && t.alvos.some((a) => noAr.has(a.workflowId))) && aindaEspera(t, trilha.rodada) && (t.rodada === null || t.rodada <= trilha.rodada));
    // O PN que ainda está rolando não pede nada a ninguém; o que já rolou espera ser liberado.
    const rolando = (a: AlvoDaTroca) => (!!a.sozinha && !a.proposta && !desistiu.has(a.logId)) || (narrador && a.alvo.pn && rolamSozinhos && !a.proposta && !desistiu.has(a.logId) && lidas[a.logId]?.alvo?.opcoes.length !== 0 && participantes.find((x) => x.id === a.alvo.tokenId)?.defesaPreferida !== "escolho");
    const como = (t: Troca): Guardada => ({ fase: `${t.fase}:${t.alvos.filter((a) => a.proposta).length}`, pede: pede(t) && !(t.fase === "defesa" && t.alvos.every((a) => a.fase !== "defesa" || !meu(a.alvo) || rolando(a)) && !t.alvos.some((a) => a.sobressalto?.aberto)) });
    const guardada = (t: Troca) => segueGuardada(tiradas.get(t.grupoId), como(t)), soltas = abertas.filter((t) => !guardada(t)), fora = abertas.filter(guardada);
    const minha = soltas.filter(pede);
    const pressa = minha.filter((t) => t.prende || (t.fase !== "sobrecarga" && t.fase !== "escolha"));
    const aberta = (naFrente && soltas.find((t) => t.grupoId === naFrente)) || (pressa[pressa.length - 1] ?? minha[0] ?? soltas[0]);
    // A que acabou agora ainda não foi anotada: sem contar como nova, a faixa sumiria por um instante e voltaria do zero.
    const semNota = prontas.current.cena === sceneId ? Date.now() : 0;
    // Com o ponteiro na faixa o tempo para também aqui: mudar a CD não pode fechá-la na mão de quem mudou.
    const relogio = parado.current ?? Math.max(agora, Date.now() - 500);
    const recentes = trocas.filter((t) => passou(t) && (prontas.current.em.get(chaveDaTroca(t)) ?? semNota) + RESULTADO_MS > relogio);
    const desfazivel = (narrador && recentes.find((t) => t.fase === "fim" && teveDano(t) && !t.alvos.some((a) => a.aplicado?.desfeito))) || null;
    if (aberta) return { troca: aberta, comoEsta: como(aberta), fechadas: fora, desfazivel };
    // O dano se vê no mapa e a conta fica no chat: a faixa só continua para quem escapou no mesmo golpe e pode dar um passo.
    return { comoEsta: null, fechadas: fora, desfazivel, troca: recentes.find((t) => !t.encerrada && (!teveDano(t) || t.alvos.some((a) => esquivouComFolga(a) && meu(a.alvo)))) ?? null };
  }, [trocas, sceneId, meu, trilha.rodada, agora, narrador, tiradas, naFrente, participantes, rolamSozinhos, desistiu, lidas, noAr, chaveDaTroca]);
  const limpar = useCallback(() => { parado.current = null; for (const k of prontas.current.em.keys()) prontas.current.em.set(k, 0); setAgora(Date.now()); }, []);

  // ── Dados na mesa ─────────────────────────────────────────────────
  const lancar = useCallback(async (dados: { lados: number; cor?: string; brasa?: true }[], cor: string, forca: number, visibilidade: "public" | "gm" = "public", opcoes?: OpcoesDaRolagem) => {
    if (!rolar) throw new Error("A mesa de dados não abriu.");
    const caidos = await rolar(dados.map((d, i) => ({ id: d.brasa ? `sobrecarga-${i}` : `troca-${i}`, sides: d.lados, ...(d.brasa ? { sobrecarga: true, accent: COR.sobrecarga, corpo: "brasa" as const } : d.cor ? { accent: d.cor } : {}) })), cor, forca, visibilidade, opcoes);
    return caidos.map((d) => d.value);
  }, [rolar]);

  const { escolhaDoDado } = p;
  const testar: MesaDaTela["testar"] = useCallback(async ({ quem, forca, mao }, agir) => {
    const sao = await escolhaDoDado.saoMagistas(quem.map((q) => q.tokenId)), opcoes = { ...(mao ? { mao } : {}), ...(sao.includes(true) ? { escolha: true } : {}) };
    const faces = await lancar(quem.flatMap((q, i) => maoDoTeste(q.cor, sao[i])), quem[0].cor, forca, "public", opcoes);
    return escolhaDoDado.escolher(paresDe(sao, faces), agir);
  }, [lancar, escolhaDoDado]);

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
  const surtos: MesaDaTela["surtos"] = useCallback(async ({ tokenId, forca, dados, cor, pontos, d4 }, agir) => {
    const deBrasa = (n: number) => Array.from({ length: n }, () => ({ lados: 4, cor: COR.sobrecarga })), todos = [...dados, ...deBrasa(pontos ? pontos + d4 : 0)];
    const caidos = todos.length ? await lancar(todos, dados.length ? cor : COR.sobrecarga, forca, "public", { mao: tokenId }) : [];
    const proprios = caidos.slice(0, dados.length), psiquicos = caidos.slice(dados.length, dados.length + pontos), resto = caidos.slice(dados.length + pontos), r = await agir(proprios, { psiquicos, d4: resto });
    if (r.ok || !r.precisaD4 || r.precisaD4 <= resto.length) return r;
    return agir(proprios, { psiquicos, d4: [...resto, ...await lancar(deBrasa(r.precisaD4 - resto.length), COR.sobrecarga, forca, "public", { mao: tokenId })] });
  }, [lancar]);
  /** Os ataques feitos nesta tela, e quando o dado de cada um parou. */
  const daqui = useRef(new Map<string, number>());
  const atacar = useCallback((pedido: PedidoDaTela, forca: number) => fazer(async () => {
    if (!sceneId) return "Cena indisponível.";
    const { magista, d4DosSurtos = 0, ...resto } = pedido, pontos = pedido.surtos ? pontosDos(pedido.surtos).length : 0;
    const pn = !!ref.current.trilha.participantes.find((x) => x.id === pedido.atacanteTokenId && x.lado === "pn");
    // As Esferas têm um teste por turno: as seguintes usam o mesmo.
    const orbe = pedido.esferas ? ref.current.trilha.efeitos.find((e) => e.id === pedido.esferas!.efeitoId) : null, feito = orbe?.teste?.rodada === ref.current.trilha.rodada ? orbe.teste : null;
    // Os d4 dos Surtos caem antes: o Dado Normal e o de Sobrecarga ficam na mesa à espera da escolha.
    let caidos: { psiquicos: number[]; d4: number[] } = { psiquicos: [], d4: [] };
    const brasas = (n: number) => lancar(Array.from({ length: n }, () => ({ lados: 4 })), COR.sobrecarga, forca, "public", { mao: pedido.atacanteTokenId });
    if (pontos) { const f = await brasas(pontos + d4DosSurtos); caidos = { psiquicos: f.slice(0, pontos), d4: f.slice(pontos) }; }
    const agir = async (dado: number, dadoSobrecarga: number | null) => {
      const mandar = () => atacarAction({ ...resto, campaignId, sceneId, dado, dadoSobrecarga, ...(pontos ? { facesDosSurtos: caidos } : {}) }), r = await mandar();
      if (r.ok || !r.precisaD4 || r.precisaD4 <= caidos.d4.length) return r;
      caidos = { ...caidos, d4: [...caidos.d4, ...await brasas(r.precisaD4 - caidos.d4.length)] };
      return mandar();
    };
    const [dado, sobrecarga] = feito ? [feito.dado] : await lancar(dadosDoTeste(magista), pn ? COR.ataquePn : COR.ataque, forca, "public",
      { mao: pedido.atacanteTokenId, ...(magista ? { escolha: true } : {}) });
    const parou = feito ? 0 : Date.now(), r = await agir(dado, sobrecarga ?? null);
    if (!r.ok) { decidirDado(null); return erroDe(r); }
    const grupo = r.dados?.[0]?.payload.grupoId;
    if (typeof grupo === "string") daqui.current.set(grupo, parou);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, sceneId, fazer, lancar, receber]);

  const sobrecarga = useCallback((t: Troca, usar: boolean, forca: number) => fazer(async () => {
    const r = await comD4DeIntegridade((d4) => decidirSobrecargaAction({ campaignId, grupoId: t.grupoId, usar, ...(d4 ? { d4 } : {}) }), lancar, forca);
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, lancar, receber]);

  const sobrecargaDaDefesa = useCallback((a: AlvoDaTroca, usar: boolean) => fazer(async () => {
    const r = await comD4DeIntegridade((d4) => escolherDadoDaDefesaAction({ campaignId, workflowId: a.workflowId, usar, ...(d4 ? { d4 } : {}) }), lancar, 0);
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, lancar, receber]);

  const noMeio = useCallback((t: Troca, a: AlvoDaTroca): NoMeio => {
    const m: NoMeio = t.corpoACorpo ? { grau: 0, objeto: null } : ref.current.noMeio(t.atacante.tokenId, a.alvo.tokenId, t.quique?.ponto ?? null);
    // Dispersão, no alcance eficaz: a cobertura parcial colada no alvo não segura.
    return a.dispersao === "perto" && m.grau === 1 && m.colado ? { ...m, grau: 0 } : m;
  }, []);
  const mandar = useCallback(async (respostas: { alvo: AlvoDaTroca; resposta: Resposta; dado: number | null; dadoSobrecarga?: number | null }[]) => {
    let erro: string | null = null;
    for (const { alvo, resposta, dado, dadoSobrecarga } of respostas) {
      const t = trocasRef.current.find((x) => x.alvos.some((a) => a.workflowId === alvo.workflowId)), meio = t ? noMeio(t, alvo) : null, cobertura = resposta.cobertura ?? meio?.grau ?? 0;
      const r = await defenderAction({ campaignId, workflowId: alvo.workflowId, defesa: resposta.defesa, porTokenId: resposta.porTokenId ?? null, reacao: resposta.reacao, ajuste: resposta.ajuste, dado, dadoSobrecarga, cd: resposta.cd, cobertura, objeto: cobertura ? meio?.objeto ?? null : null });
      if (r.ok) receber([r.dados ?? null]); else erro = erroDe(r);
    }
    return erro;
  }, [campaignId, receber, noMeio]);

  /** Um d10 por defesa, e o de Sobrecarga de quem é magista. */
  const rolarDefesas = useCallback(async (magistas: (boolean | undefined)[], forca: number, visibilidade?: "public" | "gm", opcoes?: OpcoesDaRolagem): Promise<Par[]> => {
    if (!magistas.length) return [];
    const pares = magistas.map(dadosDoTeste), faces = await lancar(pares.flat(), COR.defesa, forca, visibilidade, opcoes);
    return pares.map((l) => { const [dado, dadoSobrecarga = null] = faces.splice(0, l.length); return { dado, dadoSobrecarga }; });
  }, [lancar]);
  const defender = useCallback((t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[], forca: number) => fazer(async () => {
    const rolam = respostas.filter((x) => x.resposta.defesa), mao = respostas.length === 1 ? respostas[0].resposta.porTokenId ?? respostas[0].alvo.alvo.tokenId : undefined;
    const magistas = await Promise.all(rolam.map(async ({ alvo, resposta }) => { const o = await lerOpcoes(alvo); return (resposta.porTokenId ? o?.aliados.find((q) => q.tokenId === resposta.porTokenId) : o?.alvo)?.magista; }));
    const dados = await rolarDefesas(magistas, forca, "public", { mao });
    return mandar(respostas.map((x) => ({ ...x, dado: null, ...(x.resposta.defesa ? dados[rolam.indexOf(x)] : {}) })));
  }), [fazer, lerOpcoes, rolarDefesas, mandar]);

  const corrigir = useCallback((t: Troca, a: AlvoDaTroca, x: Correcao) => fazer(async () => {
    const r = await corrigirDefesaAction({ campaignId, workflowId: a.workflowId, ...x, objeto: x.cobertura ? noMeio(t, a).objeto : null });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber, noMeio]);

  const desviar = useCallback((t: Troca, desvios: Desvio[] | null) => fazer(async () => {
    const r = desvios ? await desviarAction({ campaignId, grupoId: t.grupoId, desvios }) : await voltarDesvioAction({ campaignId, grupoId: t.grupoId });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);

  const mudarCd = useCallback((a: AlvoDaTroca, cd: number) => fazer(async () => {
    const r = await mudarCdDoAtaqueAction({ campaignId, workflowId: a.workflowId, cd });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber]);

  /** A rolagem que só o narrador viu cai para todos quando ele libera. */
  const guardadas = useRef(new Map<string, () => void>());
  const liberar = useCallback((t: Troca, respostas: { alvo: AlvoDaTroca; resposta: Resposta }[]) => fazer(async () => {
    guardadas.current.get(t.grupoId)?.();
    guardadas.current.delete(t.grupoId);
    return mandar(respostas.map((x) => ({ ...x, dado: x.alvo.proposta?.dado ?? null })));
  }), [fazer, mandar]);

  const dano = useCallback((t: Troca, golpes: { alvo: AlvoDaTroca; regiao: BodyRegion | null }[], forca: number) => fazer(async () => {
    const somam = extrasDosGolpes(t.alvos, golpes.map((g) => g.alvo)), pedidos = golpes.map((g, k) => ({ ...g, extras: somam[k], dados: damageDice(g.alvo.danoFormula, g.regiao !== null && (g.alvo.margem ?? 0) >= 7) }));
    const todos = pedidos.flatMap((g) => [...(g.dados ? Array.from({ length: g.dados.quantidade }, () => ({ lados: g.dados!.lados })) : []), ...dadosDosExtras(g.extras).map((lados) => ({ lados }))]);
    const ids = golpes.map((g) => g.alvo.workflowId), pousar = voar(ids, 2 * NO_AR_MS);
    ref.current.canal.lancou(ids);
    let erro: string | null = "Falha de rede.";
    try {
      const faces = todos.length ? await lancar(todos, COR.dano, forca, "public", { mao: t.atacante.tokenId }) : [];
      let i = 0;
      erro = null;
      for (const g of pedidos) {
        const n = g.dados?.quantidade ?? 0, mais = dadosDosExtras(g.extras).length;
        const r = await resolverDanoAction({ campaignId, logId: g.alvo.logId, regiao: g.regiao, ...(n ? { dados: faces.slice(i, i + n) } : {}), ...(mais ? { extras: faces.slice(i + n, i + n + mais) } : {}) });
        i += n + mais;
        if (r.ok) receber([r.dados ?? null]); else erro = erroDe(r);
      }
      return erro;
    } catch (e) {
      erro = "Falha de rede.";
      throw e;
    } finally {
      if (erro) pousar();
    }
  }), [campaignId, fazer, lancar, receber, voar]);

  const cancelar = useCallback((t: Troca) => fazer(async () => {
    const r = await cancelarAtaqueAction({ campaignId, grupoId: t.grupoId });
    if (!r.ok) return erroDe(r);
    guardadas.current.delete(t.grupoId);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);

  const encerrar = useCallback(async (grupoId: string, reabrir = false) => {
    let foi = false;
    await fazer(async () => {
      const r = await encerrarAtaqueAction({ campaignId, grupoId, reabrir });
      if (!r.ok) return erroDe(r);
      receber(r.dados ?? []);
      foi = true;
      return null;
    });
    return foi;
  }, [campaignId, fazer, receber]);

  const voltar = useCallback((t: Troca) => fazer(async () => {
    const r = await voltarAntesDoDanoAction({ campaignId, grupoId: t.grupoId });
    if (!r.ok) return erroDe(r);
    for (const a of t.alvos) if (a.empurrao) ref.current.desempurrar(a.alvo.tokenId, a.empurrao);
    receber(r.dados ?? []);
    await reloadLogs();
    return null;
  }), [campaignId, fazer, receber, reloadLogs]);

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
    const r = await testar({ quem: [{ tokenId, cor: COR.defesa }], forca, mao: tokenId }, ([par]) => sobressaltoAction({ campaignId, workflowId: a.workflowId, tokenId, ...par }));
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, testar, receber]);
  const defletir = useCallback((t: Troca, tokenId: string, forca: number) => fazer(async () => {
    const r = await testar({ quem: [{ tokenId, cor: COR.defesa }], forca, mao: tokenId }, ([par]) => defletirAction({ campaignId, grupoId: t.grupoId, tokenId, ...par }));
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, testar, receber]);
  const reagir = useCallback((t: Troca, tokenId: string, magia: string, forca: number, mais: MaisDaReacao = {}) => fazer(async () => {
    const pedir = (pares: ParDoTeste[]) => reagirNoAtaqueAction({ campaignId, grupoId: t.grupoId, tokenId, magia, ...(mais.para ? { para: mais.para } : {}), pares });
    const r = await (magia === LAPLACE ? pedir([]) : testar(testeDaReacao(magia, tokenId, t.atacante.tokenId, forca, mais.semOperador), pedir));
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, testar, receber]);
  const desfazerReacao = useCallback((t: Troca, id: string) => fazer(async () => {
    const r = await desfazerReacaoNoAtaqueAction({ campaignId, grupoId: t.grupoId, id });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const segundo = useCallback((t: Troca, tokenId: string, x: { lado: "ataque" | "defesa"; golpe?: string; mao: string }, forca: number) => fazer(async () => {
    const r = await testar({ quem: [{ tokenId: x.mao, cor: x.lado === "ataque" ? COR.ataque : COR.defesa }], forca, mao: x.mao }, ([par]) => segundoDesfechoAction({ campaignId, grupoId: t.grupoId, tokenId, lado: x.lado, ...(x.golpe ? { golpe: x.golpe } : {}), ...par }));
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, testar, receber]);
  const escolherDesfecho = useCallback((t: Troca, id: string, vale: 0 | 1) => fazer(async () => {
    const r = await escolherDesfechoAction({ campaignId, grupoId: t.grupoId, id, vale });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const redirecionar = useCallback((t: Troca, id: string, alvo: string) => fazer(async () => {
    const r = await redirecionarAction({ campaignId, grupoId: t.grupoId, id, alvoTokenId: alvo });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const acoesDaMaquina = useCallback(async (t: Troca, id: string) => {
    const r = await acoesDaUsurpacaoAction({ campaignId, grupoId: t.grupoId, id }).catch(() => null);
    if (!r?.ok) ref.current.onErro(r?.erro ?? "Falha de rede.");
    return r?.ok ? r.dados ?? [] : null;
  }, [campaignId]);
  const substituir = useCallback((t: Troca, id: string, x: { chave: string; alvo?: string; destino?: PontoAxial; origem?: PontoAxial }) => fazer(async () => {
    const r = await substituirAction({ campaignId, grupoId: t.grupoId, id, ...x });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const desfazerSubstituir = useCallback((t: Troca) => fazer(async () => {
    const r = await desfazerSubstituirAction({ campaignId, grupoId: t.grupoId, id: t.substituida!.id });
    if (!r.ok) return erroDe(r);
    receber(r.dados ?? []);
    return null;
  }), [campaignId, fazer, receber]);
  const substituidas = useMemo(() => trocas.filter((t) => (t.substituida || t.desfez) && t.rodada === trilha.rodada), [trocas, trilha.rodada]);
  const noLugarDe = useCallback((t: Troca) => { const s = t.substituida ?? t.desfez; return s?.tipo === "arma" ? trocas.filter((x) => x.atacante.tokenId === t.atacante.tokenId && x.em > t.em && x.grupoId !== t.grupoId && x.fase !== "cancelada" && x.rodada === t.rodada).at(-1) ?? null : null; }, [trocas]);
  const segurarDano = useCallback((a: AlvoDaTroca, tokenId: string, magia: string) => fazer(async () => {
    const r = await segurarDanoAction({ campaignId, workflowId: a.workflowId, tokenId, magia });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber]);
  const sair = useCallback((a: AlvoDaTroca, destino: PontoAxial | null, livre: boolean) => fazer(async () => {
    const r = await sairAction({ campaignId, workflowId: a.workflowId, destino, livre });
    if (!r.ok) return erroDe(r);
    receber([r.dados ?? null]);
    return null;
  }), [campaignId, fazer, receber]);

  // ── Saiu o resultado, os dados do ataque saem da frente dele ──────────────────────
  const pendentes = useRef(new Set<string>());
  useEffect(() => {
    for (const t of trocas) {
      if (t.sobrecarga?.estado === "pendente" && t.fase === "defesa") pendentes.current.add(t.grupoId);
      else if (pendentes.current.delete(t.grupoId)) decidirDado(null);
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

  // A arma envenenada feriu: o alvo resiste à toxina.
  const toxinas = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador) return;
    for (const t of trocas) for (const a of t.alvos) {
      if (!a.toxina || !a.aplicado || a.aplicado.desfeito || toxinas.current.has(a.workflowId)) continue;
      toxinas.current.add(a.workflowId);
      if (Date.now() - t.mudou < 60_000) void toxinaAction({ campaignId, workflowId: a.workflowId }).then((r) => { if (r.ok) receber([r.dados ?? null]); }, () => { toxinas.current.delete(a.workflowId); });
    }
  }, [narrador, trocas, campaignId, receber]);

  // O Empurrão do sucesso crítico: só esta tela sabe onde estão as paredes.
  const empurrados = useRef(new Set<string>());
  useEffect(() => {
    if (!narrador) return;
    for (const t of trocas) for (const a of t.alvos) {
      if (!a.propriedades.includes("empurrao") || a.empurrao || !a.aplicado || a.aplicado.desfeito || empurrados.current.has(a.workflowId)) continue;
      empurrados.current.add(a.workflowId);
      const x = Date.now() - t.mudou < 60_000 ? ref.current.empurrao(t, a) : null;
      if (x) void empurraoAction({ campaignId, workflowId: a.workflowId, empurrao: x.caminho }).then((r) => {
        if (!r.ok) { ref.current.onErro(erroDe(r)); return; }
        // Com outra tela do narrador aberta, só uma empurra.
        if (r.dados) { x.ir(); receber([r.dados]); }
      }, () => { empurrados.current.delete(a.workflowId); });
    }
  }, [narrador, trocas, campaignId, receber]);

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

  // Com a Liberação automática, a defesa dos PN sai daqui, da tela de quem atacou: a mesa não espera a do narrador.
  const respondidas = useRef(new Set<string>());
  useEffect(() => {
    const aberta = (a: AlvoDaTroca) => trocasRef.current.some((t) => t.alvos.some((x) => x.chave === a.chave && x.fase === "defesa"));
    const comSobressalto = (a: AlvoDaTroca) => trocasRef.current.some((t) => t.alvos.some((x) => x.chave === a.chave && x.sobressalto?.aberto));
    for (const t of trocas) {
      const parou = daqui.current.get(t.grupoId);
      if (parou === undefined || t.fase !== "defesa") continue;
      const faltam = t.alvos.filter((a) => a.fase === "defesa" && a.sozinha && !a.sobressalto?.aberto && !respondidas.current.has(a.chave));
      if (!faltam.length) continue;
      for (const a of faltam) respondidas.current.add(a.chave);
      void (async () => {
        const [daMagia] = await Promise.all([magistasDosPnAction({ campaignId, workflowIds: faltam.map((a) => a.workflowId) }).catch((): string[] => []), pausa(parou + LER_O_ATAQUE_MS - Date.now())]);
        const vivos = faltam.filter(aberta), rolam = vivos.filter((a) => a.sozinha === "rola");
        if (!vivos.length) return;
        const dados = await rolarDefesas(rolam.map((a) => daMagia.includes(a.workflowId)), 0.35);
        for (let i = 1; vivos.some(aberta); i++) {
          // Alguém reagiu enquanto o dado caía: a defesa espera, com o mesmo dado.
          for (let k = 0; k < 120 && vivos.some(comSobressalto); k++) await pausa(500);
          const r = await defesaDosPnAction({ campaignId, defesas: vivos.map((a) => { const m = noMeio(t, a), k = rolam.indexOf(a); return { workflowId: a.workflowId, ...(k < 0 ? { dado: null } : dados[k]), cobertura: m.grau, objeto: m.grau ? m.objeto : null }; }) }).catch(() => null);
          if (r?.ok) { receber(r.dados ?? []); return; }
          void reloadLogs();
          // Não chegou ao banco: a tela do narrador assume.
          if (i === 3) { setDesistiu((d) => new Set([...d, ...vivos.map((a) => a.logId)])); return; }
          await pausa(1500 * i);
        }
      })().catch(() => undefined);
    }
  }, [trocas, campaignId, rolarDefesas, noMeio, receber, reloadLogs]);

  // Os PN rolam a própria defesa: uma rolagem só, que o narrador vê antes.
  const automaticas = useRef(new Set<string>());
  /** Falhou: tenta de novo com o mesmo dado; na terceira vez, quem escolhe é o narrador. */
  const tentativas = useRef(new Map<string, { vezes: number; par: Par | null }>());
  const [novaTentativa, setNovaTentativa] = useState(0);
  const { defesaAutomatica, liberacaoAutomatica } = trilha;
  const vistas = useRef(new Map<string, number>());
  useEffect(() => {
    const deQuemAtacou = (a: AlvoDaTroca) => {
      if (!a.sozinha) return false;
      const desde = vistas.current.get(a.chave);
      if (desde !== undefined) return Date.now() - desde < QUEM_ATACOU_MS;
      vistas.current.set(a.chave, Date.now());
      setTimeout(() => setNovaTentativa((n) => n + 1), QUEM_ATACOU_MS + 50);
      return true;
    };
    if (!narrador || !defesaAutomatica) return;
    for (const t of trocas) {
      if (t.fase !== "defesa" || Math.abs((t.rodada ?? trilha.rodada) - trilha.rodada) > 1) continue;
      const faltam = t.alvos.filter((a) => a.fase === "defesa" && a.alvo.pn && !a.proposta && !automaticas.current.has(a.logId) && !deQuemAtacou(a));
      if (!faltam.length) continue;
      for (const a of faltam) automaticas.current.add(a.logId);
      const falhou = (a: AlvoDaTroca, erro: string | null) => {
        const x = tentativas.current.get(a.logId) ?? { vezes: 0, par: null };
        x.vezes += 1; tentativas.current.set(a.logId, x);
        if (x.vezes >= 3) { setDesistiu((d) => new Set(d).add(a.logId)); if (erro) ref.current.onErro(erro); return; }
        window.setTimeout(() => { automaticas.current.delete(a.logId); setNovaTentativa((n) => n + 1); }, 1500 * x.vezes);
      };
      void (async () => {
        const quem = (a: AlvoDaTroca) => ref.current.trilha.participantes.find((x) => x.id === a.alvo.tokenId);
        const lista = await Promise.all(faltam.map(async (a) => {
          const o = await lerOpcoes(a), q = quem(a);
          if (!o?.alvo) falhou(a, null);
          return { a, magista: o?.alvo?.magista, sem: o?.alvo?.opcoes.length === 0, defesa: o?.alvo ? defesaAutomaticaDe(q?.defesaPreferida ?? "esquivar", o.alvo.opcoes) : null, reacao: q ? reacoesRestantes(q) >= (a.duas ? 2 : 1) : true };
        }));
        const rolam = lista.filter((x) => x.defesa), direto = ref.current.trilha.liberacaoAutomatica;
        if (rolam.length) {
          const parDe = (a: AlvoDaTroca) => tentativas.current.get(a.logId)?.par ?? null, novos = rolam.filter((x) => !parDe(x.a));
          const caidos = await rolarDefesas(novos.map((x) => x.magista), 0.35, direto ? "public" : "gm", direto ? undefined : { guardar: (soltar) => guardadas.current.set(t.grupoId, soltar) });
          for (const [i, x] of novos.entries()) tentativas.current.set(x.a.logId, { vezes: tentativas.current.get(x.a.logId)?.vezes ?? 0, par: caidos[i] });
          const faces = rolam.map((x) => parDe(x.a)!);
          for (const [i, x] of rolam.entries()) {
            if (direto) { const e = await mandar([{ alvo: x.a, resposta: { defesa: x.defesa!.tipo, reacao: x.reacao, ajuste: 0 }, ...faces[i] }]); if (e) falhou(x.a, e); continue; }
            const r = await proporDefesaAction({ campaignId, workflowId: x.a.workflowId, defesa: x.defesa!.tipo, reacao: x.reacao, ...faces[i] }).catch((e: unknown) => ({ ok: false as const, erro: e instanceof Error ? e.message : "Falha ao registrar a defesa." }));
            // Sem dados: outra aba do narrador já registrou. Se ela não chegar, tenta de novo.
            if (r.ok && r.dados) receber([r.dados]); else { if (r.ok) void reloadLogs(); falhou(x.a, r.ok ? null : erroDe(r)); }
          }
        }
        if (direto) { const e = await mandar(lista.filter((x) => x.sem).map((x) => ({ alvo: x.a, resposta: { defesa: null, reacao: false, ajuste: 0 }, dado: null }))); if (e) ref.current.onErro(e); }
      })().catch(() => { for (const a of faltam) falhou(a, null); });
    }
  }, [narrador, defesaAutomatica, liberacaoAutomatica, trocas, trilha.rodada, lerOpcoes, rolarDefesas, mandar, campaignId, receber, reloadLogs, novaTentativa]);

  const mesa = useMemo<MesaDaTela>(() => ({ registro, receber, reler: reloadLogs, fazer, lancar, surtos, testar, escolha: escolhaDoDado }), [registro, receber, reloadLogs, fazer, lancar, surtos, testar, escolhaDoDado]);
  return { troca, comoEsta, fechadas, desfazivel, limpar, meu, opcoes: (a) => lidas[a.logId] ?? null, ocupada, atacar, sobrecarga, sobrecargaDaDefesa, defender, liberar, corrigir, mudarCd, dano, cancelar, encerrar, voltar, desviar, prumo, sobressalto, defletir, reagir, desfazerReacao, segundo, escolherDesfecho, redirecionar, acoesDaMaquina, substituir, desfazerSubstituir, substituidas, noLugarDe, segurarDano, sair, ferir, noMeio, segurar, mesa, desistiu: (a) => desistiu.has(a.logId) };
}
