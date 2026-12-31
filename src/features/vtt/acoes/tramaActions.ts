"use server";

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { entregarHandout } from "@/lib/campaign/narrativeActions";
import { normalizeCharacter } from "@/lib/character";
import { rollDie } from "@/lib/dice/rollExpression";
import {
  ACOES_TRAMA, CLASSES_TRAMA, interfacesDaFicha, MERGULHO_TRAMA, NOME_PERICIA_TRAMA, ramDoMergulho, resolverTesteTrama,
  type AcaoTramaId, type ClasseTramaV12, type InterfaceTramaV12, type PericiaTrama, type TesteTramaV12,
} from "@/lib/rulesetV12/trama";
import { readSelectedTokenHud } from "@/lib/vtt/hudStorage";
import { linhaParaTokenVtt } from "@/lib/vtt/sceneStorage";
import type { EstadoPorta } from "../dominio/paredes";
import { pegadaEfetiva } from "../dominio/pegada";
import { usaGradeNasCamadas } from "../dominio/semGrade";
import { lerMalha, type MalhaTrama } from "../dominio/trama";
import { metrosAteOPonto } from "../dominio/tramaNoMapa";
import {
  acomodar, impedimento, lerEstado, resolver, sessaoNova, verTrama,
  type AcaoPedida, type EstadoTrama, type OrdemTrama, type PedidoTrama, type SessaoTrama, type Trama, type TramaVista,
} from "../dominio/tramaSessao";
import { registrarRolagemPericiaAction } from "../painel/acoes/rolagemPainel";
import { mutateSelectedTokenHudAction, readSelectedTokenHudAction } from "./hudActions";
import { type Escolha, aEscolher, pedirEscolha } from "../combate/dadoDeSobrecarga";
import { devolverDados, recibosValidos } from "./dadoServidor";
import { semComunicacao } from "./reacaoServidor";
import { classificarMargem } from "@/lib/dice";
import { seguirSem } from "@/lib/logger";

type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };
export interface TramaDoNarrador extends Trama { revision: number; temDesfazer: boolean }
export interface TramaDoJogador extends TramaVista { id: string; revision: number; desfaz: boolean }
/** Uma ação à espera do narrador. `autor` só vai para ele. */
export interface PedidoNaMesa extends PedidoTrama { trama: string; autor?: string }
export type TramasDaCena =
  | { narrador: true; tramas: TramaDoNarrador[]; pedidos: PedidoNaMesa[] }
  | { narrador: false; tramas: TramaDoJogador[]; pedidos: PedidoNaMesa[] };
/** O que a mesa do narrador ainda precisa aplicar no mapa. `porta` é o estado em que a porta deve ficar. */
export interface OrdemNoMapa { ordem: Exclude<OrdemTrama, { k: "ver" | "girar" | "unidade" }>; porta?: EstadoPorta }
interface ForaDaTrama { token: string; pa: number; mana: number; dano: number; ordem?: OrdemNoMapa["ordem"] | null; porta?: EstadoPorta; pagos?: string[] }
interface Passo { nome: string; classe: ClasseTramaV12; malha: unknown; estado: unknown; fora?: ForaDaTrama }

/** Isolar: quem está isolado só pode sair da Trama ou voltar atrás. A Sessão aberta fica onde está. */
const semSinal = async (sceneId: string, token: string, nome: string, acao: AcaoPedida): Promise<string | null> =>
  acao !== "desplugar" && acao !== "desfazer" && (await semComunicacao(sceneId, token)) ? `${nome} está sem comunicação.` : null;

const PERICIAS = Object.keys(NOME_PERICIA_TRAMA) as PericiaTrama[];
const TENTATIVAS = 4;

/** O banco ainda não tem a Trama (migration não aplicada). */
const semTabela = (e: { code?: string }) => e.code === "PGRST202" || e.code === "PGRST205" || e.code === "42883" || e.code === "42P01";
const mensagem = (e: { code?: string; message: string }) => (semTabela(e) ? "O banco ainda não guarda Tramas." : e.message);
/** Pela mensagem, e não pelo código: o banco nunca devolve 40001 (o servidor repetiria a gravação sem parar). */
const mudouEmOutraTela = (e: { code?: string; message: string }) => e.message.includes("mudou em outra tela");
type Cliente = Awaited<ReturnType<typeof getScopedTableClient>>;

function doBanco(o: Record<string, unknown>): TramaDoNarrador | null {
  const malha = lerMalha(o.malha);
  if (!malha || typeof o.classe !== "string" || !Object.hasOwn(CLASSES_TRAMA, o.classe)) return null;
  return {
    id: String(o.id), revision: Number(o.revision) || 0, nome: String(o.nome ?? ""), classe: o.classe as ClasseTramaV12, auto: o.auto === true,
    malha, estado: lerEstado(o.estado), temDesfazer: !!o.passo,
  };
}

async function lerDaCena(client: Cliente, sceneId: string): Promise<{ data: TramasDaCena | null; erro: string | null }> {
  const { data, error } = await client.rpc("vtt_ler_tramas", { p_scene_id: sceneId });
  if (error) return semTabela(error) ? { data: { narrador: false, tramas: [], pedidos: [] }, erro: null } : { data: null, erro: error.message };
  const o = data as { narrador?: boolean; tramas?: Record<string, unknown>[]; pedidos?: PedidoNaMesa[] };
  const pedidos = o.pedidos ?? [];
  if (o.narrador) return { data: { narrador: true, tramas: (o.tramas ?? []).map(doBanco).filter((t): t is TramaDoNarrador => !!t), pedidos }, erro: null };
  return { data: { narrador: false, tramas: (o.tramas ?? []) as unknown as TramaDoJogador[], pedidos }, erro: null };
}

/** Cada um recebe o que pode saber: a malha inteira só vai para o narrador. */
export async function lerTramasAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<TramasDaCena>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const r = await lerDaCena(await getScopedTableClient(), params.sceneId);
  return r.data ? { ok: true, dados: r.data } : { ok: false, erro: r.erro! };
}

// ── narrador ────────────────────────────────────────────────────────
async function comoNarrador(campaignId: string): Promise<Cliente | null> {
  const a = await resolveCampaignAccess(campaignId);
  return a.kind === "ok" && a.role === "narrator" ? getScopedTableClient() : null;
}
const SO_NARRADOR = { ok: false as const, erro: "Só o narrador monta a Trama." };
const foto = (t: Trama, fora?: ForaDaTrama): Passo => ({ nome: t.nome, classe: t.classe, malha: t.malha, estado: t.estado, ...(fora ? { fora } : {}) });

async function escrever(client: Cliente, sceneId: string, t: Trama, revision: number, extra: { passo?: Passo; pedido?: string; desfaz?: number } = {}) {
  return client.rpc("vtt_gravar_trama", {
    p_id: t.id, p_scene_id: sceneId, p_revision: revision,
    p_dados: { nome: t.nome, classe: t.classe, auto: t.auto, malha: t.malha, estado: t.estado, visao: verTrama(t) },
    p_passo: extra.passo ?? null, p_pedido_id: extra.pedido ?? null, p_desfaz: extra.desfaz ?? null,
  });
}
const depois = (t: Trama, data: unknown): TramaDoNarrador => {
  const o = data as { revision?: number; passo?: unknown };
  return { ...t, revision: Number(o.revision) || 0, temDesfazer: !!o.passo };
};

export interface MudancaTrama { nome?: string; classe?: ClasseTramaV12; auto?: boolean; malha?: MalhaTrama; estado?: EstadoTrama }

/** Cria ou muda uma Trama. Só o que veio em `muda` troca; `passo` deixa o Desfazer voltar. */
export async function gravarTramaAction(params: {
  campaignId: string; sceneId: string; id: string; muda: MudancaTrama; nova?: boolean; passo?: boolean;
}): Promise<Resultado<TramaDoNarrador>> {
  const client = await comoNarrador(params.campaignId);
  if (!client) return SO_NARRADOR;
  const { muda } = params, malha = muda.malha ? lerMalha(muda.malha) : null;
  if (muda.malha && !malha) return { ok: false, erro: "Malha inválida." };
  if (muda.classe && !Object.hasOwn(CLASSES_TRAMA, muda.classe)) return { ok: false, erro: "Classe desconhecida." };
  for (let i = 0; i < TENTATIVAS; i++) {
    let antes: TramaDoNarrador | null = null;
    if (!params.nova) {
      const r = await lerDaCena(client, params.sceneId);
      if (!r.data) return { ok: false, erro: r.erro! };
      antes = r.data.narrador ? r.data.tramas.find((t) => t.id === params.id) ?? null : null;
      if (!antes) return { ok: false, erro: "Esta Trama não existe mais." };
    } else if (!malha || !muda.classe) return { ok: false, erro: "Trama incompleta." };
    const t: Trama = {
      id: params.id, nome: (muda.nome ?? antes?.nome ?? "").trim().slice(0, 80) || "Trama", classe: muda.classe ?? antes!.classe,
      auto: muda.auto ?? antes?.auto ?? false, malha: malha ?? antes!.malha, estado: structuredClone(muda.estado ? lerEstado(muda.estado) : antes?.estado ?? lerEstado(null)),
    };
    acomodar(t);
    const { data, error } = await escrever(client, params.sceneId, t, antes?.revision ?? 0, params.passo && antes ? { passo: foto(antes) } : {});
    if (!error) return { ok: true, dados: depois(t, data) };
    if (!mudouEmOutraTela(error)) return { ok: false, erro: mensagem(error) };
  }
  return { ok: false, erro: "A Trama mudou em outra tela." };
}

export async function removerTramaAction(params: { campaignId: string; id: string }): Promise<Resultado<null>> {
  const client = await comoNarrador(params.campaignId);
  if (!client) return SO_NARRADOR;
  const { error } = await client.rpc("vtt_remover_trama", { p_id: params.id });
  return error ? { ok: false, erro: mensagem(error) } : { ok: true, dados: null };
}

/** PA, Mana e PV na ficha. Com `volta`, devolve o que foi gasto. */
async function naFicha(campaignId: string, f: ForaDaTrama, volta = false): Promise<string[]> {
  const avisos: string[] = [], sinal = volta ? -1 : 1;
  if (volta) await devolverDados(campaignId, f.pagos).catch(() => { avisos.push("A Sobrecarga não voltou na ficha."); });
  const muda = (mutation: Parameters<typeof mutateSelectedTokenHudAction>[0]["mutation"]) =>
    mutateSelectedTokenHudAction({ campaignId, tokenId: f.token, mutation }).catch(() => ({ ok: false as const }));
  if (f.pa && !(await muda({ type: "pa", delta: f.pa * sinal })).ok) avisos.push(volta ? "Os PA não voltaram na ficha." : `Os ${f.pa} PA não foram gastos na ficha.`);
  if (f.mana || f.dano) {
    const hud = await readSelectedTokenHudAction({ campaignId, tokenId: f.token }).catch(seguirSem("tramaActions.readSelectedTokenHudAction", null));
    const r = hud?.ok ? hud.data?.resources : null;
    if (f.mana && !(r?.mana && (await muda({ type: "resource", resource: "mana", value: Math.max(0, r.mana.atual - f.mana * sinal) })).ok)) avisos.push("A Mana não mudou na ficha.");
    if (f.dano && !(r?.pv && (await muda({ type: "resource", resource: "pv", value: Math.max(0, r.pv.atual - f.dano * sinal) })).ok)) avisos.push("Os PV não mudaram na ficha.");
  }
  return avisos;
}

/** A Sessão nasce da ficha gravada, não do que a tela mandou. */
async function sessaoDaFicha(campaignId: string, tokenId: string, via: InterfaceTramaV12["id"], mana: number): Promise<{ sessao: SessaoTrama; personagem: string | null } | null> {
  const op = await lerOperador(campaignId, tokenId);
  const i = op?.interfaces.find((x) => x.id === via);
  if (!op || !i) return null;
  return {
    personagem: op.personagem,
    sessao: sessaoNova({
      personagem: op.personagem, nome: op.nome, sigla: op.sigla, mente: op.mente, pericias: op.pericias, comandos: i.comandos, via, pos: "0,0",
      ram: via === "mergulho" ? ramDoMergulho(mana) : i.ram,
    }),
  };
}

export interface AcaoResolvida { trama: TramaDoNarrador; mapa: OrdemNoMapa | null; avisos: string[] }

/**
 * Liberar: a ação acontece. `defesa` é o resultado que a Sentinela ou o
 * Admin tirou, quando o teste é contestado; `porta`, como está a porta que
 * a ordem vai mexer, para o Desfazer trazê-la de volta.
 */
export async function liberarPedidoAction(params: {
  campaignId: string; sceneId: string; pedidoId: string; rodada: number | null; defesa?: number; porta?: EstadoPorta;
}): Promise<Resultado<AcaoResolvida>> {
  const client = await comoNarrador(params.campaignId);
  if (!client) return SO_NARRADOR;
  for (let i = 0; i < TENTATIVAS; i++) {
    const r = await lerDaCena(client, params.sceneId);
    if (!r.data?.narrador) return { ok: false, erro: r.erro ?? "Sem acesso à cena." };
    const p = r.data.pedidos.find((x) => x.id === params.pedidoId), antes = p && r.data.tramas.find((t) => t.id === p.trama);
    if (!p || !antes) return { ok: false, erro: "Esta ação já foi resolvida." };
    const erro = impedimento(antes, p.token, p.acao, { alvo: p.alvo, rota: p.rota, ordem: p.ordem, rodada: params.rodada });
    if (erro) return { ok: false, erro };
    const isolado = await semSinal(params.sceneId, p.token, p.nome, p.acao);
    if (isolado) return { ok: false, erro: isolado };
    const pedido: PedidoTrama = { ...p, nova: undefined };
    let personagem = antes.estado.sessoes[p.token]?.personagem ?? null;
    if (p.acao === "conectar" || p.acao === "mergulho" || p.acao === "credencial") {
      const via = p.nova?.via, s = via ? await sessaoDaFicha(params.campaignId, p.token, via, p.mana ?? 0) : null;
      if (!s) return { ok: false, erro: "A ficha não tem mais essa interface." };
      pedido.nova = s.sessao; personagem = s.personagem;
    }
    if (p.teste && p.teste.cd === null) {
      if (typeof params.defesa !== "number" || !Number.isInteger(params.defesa)) return { ok: false, erro: "Falta o resultado de quem defende." };
      pedido.teste = resolverTesteTrama({ ...p.teste, cd: params.defesa });
    }
    const t: Trama = { id: antes.id, nome: antes.nome, classe: antes.classe, auto: antes.auto, malha: structuredClone(antes.malha), estado: structuredClone(antes.estado) };
    const c = resolver(t, pedido, params.rodada, rollDie);
    const fora: ForaDaTrama = { token: p.token, pa: c.pa, mana: c.mana, dano: c.dano, ordem: c.ordem, ...(params.porta ? { porta: params.porta } : {}), ...(p.pagos?.length ? { pagos: p.pagos } : {}) };
    const { data, error } = await escrever(client, params.sceneId, t, antes.revision, { passo: foto(antes, fora), pedido: p.id });
    if (error) { if (mudouEmOutraTela(error)) continue; return { ok: false, erro: mensagem(error) }; }
    const avisos = await naFicha(params.campaignId, fora);
    if (c.documento && personagem) {
      const e = await entregarHandout(params.campaignId, c.documento, { modo: "entregue", personagens: [personagem], grupo: false });
      if (!e.ok && !e.error.includes("já")) avisos.push("O documento não foi entregue.");
    }
    return { ok: true, dados: { trama: depois(t, data), mapa: c.ordem ? { ordem: c.ordem, ...(c.ordem.k === "porta" ? { porta: c.ordem.abrir ? "aberta" as const : "fechada" as const } : {}) } : null, avisos } };
  }
  return { ok: false, erro: "A Trama mudou em outra tela." };
}

/** Volta o último passo: a Trama, os PA, a Mana e os PV. `pedidoId` é o pedido do jogador que gerou isto. */
export async function desfazerTramaAction(params: { campaignId: string; sceneId: string; id: string; pedidoId?: string }): Promise<Resultado<AcaoResolvida>> {
  const client = await comoNarrador(params.campaignId);
  if (!client) return SO_NARRADOR;
  for (let i = 0; i < TENTATIVAS; i++) {
    const r = await lerDaCena(client, params.sceneId);
    const agora = r.data?.narrador ? r.data.tramas.find((t) => t.id === params.id) : null;
    if (!agora || !r.data) return { ok: false, erro: r.erro ?? "Esta Trama não existe mais." };
    const { data: linhas, error: e1 } = await client.from("vtt_trama_passos").select("seq,autor,dados").eq("trama_id", params.id).order("seq", { ascending: false }).limit(1);
    if (e1) return { ok: false, erro: mensagem(e1) };
    const ultimo = linhas?.[0] as { seq: number; autor: string; dados: Passo } | undefined, malha = ultimo && lerMalha(ultimo.dados.malha);
    if (!ultimo || !malha) return { ok: false, erro: "Nada para desfazer." };
    if (params.pedidoId) {
      const p = r.data.pedidos.find((x) => x.id === params.pedidoId);
      if (!p) return { ok: false, erro: "Esta ação já foi resolvida." };
      if (p.autor !== ultimo.autor) { await client.rpc("vtt_tirar_pedido_da_trama", { p_id: params.pedidoId }); return { ok: false, erro: "Nada para desfazer." }; }
    }
    const t: Trama = { id: agora.id, auto: agora.auto, nome: ultimo.dados.nome, classe: ultimo.dados.classe, malha, estado: lerEstado(ultimo.dados.estado) };
    const { data, error } = await escrever(client, params.sceneId, t, agora.revision, { desfaz: ultimo.seq, pedido: params.pedidoId });
    if (error) { if (mudouEmOutraTela(error)) continue; return { ok: false, erro: mensagem(error) }; }
    const f = ultimo.dados.fora, avisos = f ? await naFicha(params.campaignId, f, true) : [], o = f?.ordem;
    const mapa: OrdemNoMapa | null = !o ? null : o.k === "porta" ? { ordem: { ...o, abrir: !o.abrir }, porta: f.porta ?? (o.abrir ? "fechada" : "aberta") } : { ordem: { ...o, ligar: !o.ligar } };
    return { ok: true, dados: { trama: depois(t, data), mapa, avisos } };
  }
  return { ok: false, erro: "A Trama mudou em outra tela." };
}

// ── quem opera ──────────────────────────────────────────────────────
export interface OperadorDaTrama {
  personagem: string | null; nome: string; sigla: string; mente: number; pericias: Record<string, number>; interfaces: InterfaceTramaV12[]; mana: number;
}
async function lerOperador(campaignId: string, tokenId: string): Promise<OperadorDaTrama | null> {
  const raw = await readSelectedTokenHud(tokenId).catch(seguirSem("tramaActions.readSelectedTokenHud", null));
  if (!raw || String(raw.campaignId) !== campaignId || raw.canControl !== true || !raw.character) return null;
  const ficha = normalizeCharacter(raw.character);
  return {
    personagem: raw.characterId ?? null, nome: raw.name, sigla: (raw.initials || raw.name.slice(0, 2)).toUpperCase(),
    mente: Math.max(0, Math.trunc(ficha.atributos.mente ?? 0)),
    pericias: Object.fromEntries(PERICIAS.map((p) => [p, Math.max(0, Math.trunc(Number(ficha.pericias?.[p]) || 0))])),
    interfaces: interfacesDaFicha(ficha), mana: ficha.recursos_atuais?.mana ?? raw.resources?.mana?.atual ?? 0,
  };
}
/** Quais dos tokens que esta pessoa controla entram em uma Trama, e com o quê. */
export async function lerOperadoresDaTramaAction(params: { campaignId: string; tokens: string[] }): Promise<Resultado<Record<string, OperadorDaTrama>>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const lidos = await Promise.all(params.tokens.slice(0, 12).map(async (id) => [id, await lerOperador(params.campaignId, id)] as const));
  return { ok: true, dados: Object.fromEntries(lidos.filter((x): x is readonly [string, OperadorDaTrama] => !!x[1]?.interfaces.length)) };
}

async function noAlcance(client: Cliente, sceneId: string, tokenId: string, ponto: { q: number; r: number }, alcanceM: number): Promise<boolean> {
  const [{ data }, { data: cena }] = await Promise.all([
    client.rpc("read_vtt_scene_tokens", { p_scene_id: sceneId }),
    client.from("vtt_scenes").select("camadas").eq("id", sceneId).maybeSingle(),
  ]);
  const t = (Array.isArray(data) ? data : []).map((x) => linhaParaTokenVtt(x as Record<string, unknown>)).find((x) => x.id === tokenId);
  if (!t) return false;
  const pegada = pegadaEfetiva({ categoria: t.tamanho, orientacao: t.orientacao, pegadaPersonalizada: t.pegadaPersonalizada });
  return metrosAteOPonto(t, pegada, ponto, usaGradeNasCamadas(cena?.camadas as Parameters<typeof usaGradeNasCamadas>[0])) <= alcanceM;
}

export interface AcaoDoOperador {
  acao: AcaoPedida; titulo: string; alvo?: string; rota?: string[]; ordem?: OrdemTrama; texto?: string;
  via?: InterfaceTramaV12["id"]; mana?: number;
  /** Face do d10 que caiu na mesa, a CD e a vantagem que a tela mostrou. `cd: null` = quem defende responde. */
  dado?: number; /** O de Sobrecarga que caiu junto, e o recibo de quem trocou. */ outro?: number | null; pago?: string | null; cd?: number | null; contra?: string; vantagem?: number;
}

/**
 * O operador pede uma ação. O teste é rolado e registrado agora; o efeito
 * e o custo só acontecem quando a mesa do narrador libera.
 */
export async function pedirNaTramaAction(params: { campaignId: string; sceneId: string; tramaId: string; tokenId: string; pedido: AcaoDoOperador }): Promise<Resultado<PedidoNaMesa> & { escolha?: Escolha }> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const { pedido: a, tokenId } = params, client = await getScopedTableClient();
  const op = await lerOperador(params.campaignId, tokenId);
  if (!op) return { ok: false, erro: "Este token não é seu." };
  const isolado = await semSinal(params.sceneId, tokenId, op.nome, a.acao);
  if (isolado) return { ok: false, erro: isolado };
  const lido = await lerDaCena(client, params.sceneId);
  if (!lido.data) return { ok: false, erro: lido.erro! };
  const vista: TramaVista | undefined = lido.data.narrador ? lido.data.tramas.filter((t) => t.id === params.tramaId).map(verTrama)[0] : lido.data.tramas.find((t) => t.id === params.tramaId);
  if (!vista) return { ok: false, erro: "Esta Trama não existe mais." };
  if (a.acao !== "desplugar" && lido.data.pedidos.some((p) => p.trama === params.tramaId && p.token === tokenId)) return { ok: false, erro: "Já há uma ação esperando o narrador." };

  const dados: Omit<PedidoTrama, "id" | "token"> = { nome: op.nome, acao: a.acao, titulo: String(a.titulo).slice(0, 80), teste: null };
  if (a.alvo) dados.alvo = String(a.alvo).slice(0, 64);
  if (a.rota) dados.rota = a.rota.slice(0, 40).map((k) => String(k).slice(0, 16));
  if (a.ordem) dados.ordem = a.ordem;
  if (a.texto) dados.texto = String(a.texto).slice(0, 200);
  const entrada = a.acao === "conectar" || a.acao === "mergulho" || a.acao === "credencial";
  if (entrada) {
    const i = op.interfaces.find((x) => x.id === a.via), ponto = vista.pontos.find((p) => p.id === a.alvo);
    if (!i) return { ok: false, erro: "Este personagem não tem essa interface." };
    if (!ponto) return { ok: false, erro: "Ponto de Acesso não encontrado." };
    if (!await noAlcance(client, params.sceneId, tokenId, ponto.ponto, i.alcanceM)) return { ok: false, erro: "O Ponto de Acesso está fora do alcance." };
    const mana = i.id === MERGULHO_TRAMA.id ? Math.max(1, Math.trunc(a.mana ?? 1)) : 0;
    if (mana > op.mana) return { ok: false, erro: "Mana insuficiente." };
    if (mana) dados.mana = mana;
    // Só `via` é usada: a mesa do narrador monta a Sessão da ficha gravada.
    dados.nova = { via: i.id } as SessaoTrama;
  }
  const acao = a.acao === "ordem" || a.acao === "senha" || a.acao === "credencial" || a.acao === "desfazer" ? null : ACOES_TRAMA[a.acao as AcaoTramaId];
  if (acao?.pericia) {
    if (!Number.isInteger(a.dado) || a.dado! < 1 || a.dado! > 10) return { ok: false, erro: "Dado inválido." };
    const vantagem = Math.max(0, Math.min(4, Math.trunc(a.vantagem ?? 0))), cd = a.cd === null ? null : Math.trunc(a.cd ?? CLASSES_TRAMA[vista.classe].cd);
    let teste: TesteTramaV12 = resolverTesteTrama({ dado: a.dado!, mente: op.mente, pericia: acao.pericia, nivel: op.pericias[acao.pericia] ?? 0, vantagem, cd, contra: a.contra?.slice(0, 60) });
    // Contra quem defende, o alvo ainda não saiu: qualquer total maior conta.
    const e = aEscolher({ dado: a.dado!, outro: a.outro }, { quem: { tokenId, nome: op.nome }, soma: teste.total - teste.dado, ...(cd === null ? {} : { muda: (t: number) => classificarMargem(t - cd) }) });
    if (e) return pedirEscolha(e);
    if (recibosValidos([a.pago]).length) dados.pagos = recibosValidos([a.pago]);
    if (op.personagem) {
      const log = await registrarRolagemPericiaAction({
        campaignId: params.campaignId, characterId: op.personagem, atributoId: "mente", periciaId: acao.pericia, modificador: vantagem, cd,
        dados: [a.dado!], visibilidade: "public", intencao: { tipo: "Trama", nome: dados.titulo }, origem: { rotulo: "Trama", source: "vtt_trama" },
      });
      if (!log.ok || !log.dados) return { ok: false, erro: log.erro ?? "A rolagem não foi registrada." };
      const l = log.dados.payload as { atributoValor?: number; periciaValor?: number };
      if (typeof l.atributoValor === "number" && typeof l.periciaValor === "number")
        teste = resolverTesteTrama({ dado: a.dado!, mente: l.atributoValor, pericia: acao.pericia, nivel: l.periciaValor, vantagem, cd, contra: a.contra?.slice(0, 60) });
    }
    dados.teste = teste;
  }
  const { data, error } = await client.rpc("vtt_pedir_na_trama", { p_trama_id: params.tramaId, p_token_id: tokenId, p_dados: dados });
  if (error) return { ok: false, erro: mensagem(error) };
  return { ok: true, dados: { ...dados, id: String(data), token: tokenId, trama: params.tramaId } };
}

/** Cancelar (quem pediu) ou recusar (narrador). Nada foi gasto. */
export async function tirarPedidoAction(params: { campaignId: string; pedidoId: string; pagos?: string[] }): Promise<Resultado<null>> {
  if ((await resolveCampaignAccess(params.campaignId)).kind !== "ok") return { ok: false, erro: "Sem acesso à campanha." };
  const { error } = await (await getScopedTableClient()).rpc("vtt_tirar_pedido_da_trama", { p_id: params.pedidoId });
  if (!error) await devolverDados(params.campaignId, params.pagos).catch(seguirSem("tramaActions.devolverDados"));
  return error ? { ok: false, erro: mensagem(error) } : { ok: true, dados: null };
}
