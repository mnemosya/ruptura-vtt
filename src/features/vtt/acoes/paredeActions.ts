"use server";

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import type { PontoAxial } from "../dominio/escalaMapa";
import {
  aberturaDeLinha, type AberturaParede, arredondarPontos, ESTADOS_PORTA, type EstadoPorta, LARGURA_MIN_ABERTURA,
  type ParedeCena, paredeDeLinha, pontosParedeValidos, type TipoAbertura, type TipoTraco,
} from "../dominio/paredes";

type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: string };
const COLUNAS = "id, scene_id, tipo, pontos, bloqueia_movimento, revision";
const MUDOU = "A parede mudou em outra sessão; selecione-a de novo.";
const COLUNAS_ABERTURA = "id, wall_id, scene_id, tipo, segmento, t, largura_m, estado, revision";
const MUDOU_ABERTURA = "A abertura mudou em outra sessão; selecione-a de novo.";

function converter(row: Record<string, unknown>): ParedeCena | null {
  return paredeDeLinha(row);
}

async function acesso(campaignId: string, narrador: boolean) {
  const a = await resolveCampaignAccess(campaignId);
  if (a.kind !== "ok") return null;
  return narrador && a.role !== "narrator" ? null : a;
}

/** Todo participante que vê a cena lê as paredes e aberturas: o aviso de movimento precisa delas. */
export async function lerParedesAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<{ paredes: ParedeCena[]; aberturas: AberturaParede[]; visaoLigada: boolean; paredesVisiveis: boolean }>> {
  if (!await acesso(params.campaignId, false)) return { ok: false, erro: "Sem acesso à campanha." };
  const client = await getScopedTableClient();
  const [w, a, c] = await Promise.all([
    client.from("vtt_walls").select(COLUNAS)
      .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).order("created_at"),
    client.from("vtt_wall_openings").select(COLUNAS_ABERTURA)
      .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).order("created_at"),
    client.from("vtt_scenes").select("visao_ligada, paredes_visiveis")
      .eq("campaign_id", params.campaignId).eq("id", params.sceneId).maybeSingle(),
  ]);
  if (w.error) return { ok: false, erro: w.error.message };
  if (a.error) return { ok: false, erro: a.error.message };
  if (c.error) return { ok: false, erro: c.error.message };
  return {
    ok: true,
    dados: {
      paredes: (w.data ?? []).map((r) => converter(r)).filter((p): p is ParedeCena => p !== null),
      aberturas: (a.data ?? []).map((r) => aberturaDeLinha(r)).filter((p): p is AberturaParede => p !== null),
      visaoLigada: c.data?.visao_ligada === true,
      paredesVisiveis: c.data?.paredes_visiveis !== false,
    },
  };
}

export async function criarParedeAction(params: {
  campaignId: string; sceneId: string; tipo: TipoTraco; pontos: PontoAxial[]; bloqueiaMovimento: boolean;
}): Promise<Resultado<ParedeCena>> {
  const a = await acesso(params.campaignId, true);
  if (!a) return { ok: false, erro: "Só o narrador traça paredes." };
  if (!pontosParedeValidos(params.pontos) || typeof params.bloqueiaMovimento !== "boolean"
    || (params.tipo !== "parede" && params.tipo !== "grade")) return { ok: false, erro: "Parede inválida." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_walls").insert({
    scene_id: params.sceneId, campaign_id: params.campaignId, criador_id: a.user.id, tipo: params.tipo,
    pontos: arredondarPontos(params.pontos), bloqueia_movimento: params.bloqueiaMovimento,
  }).select(COLUNAS).single();
  const parede = data ? converter(data) : null;
  if (error || !parede) return { ok: false, erro: error?.message ?? "Não foi possível criar a parede." };
  return { ok: true, dados: parede };
}

export async function atualizarParedeAction(params: {
  campaignId: string; sceneId: string; id: string; revision: number;
  pontos?: PontoAxial[]; bloqueiaMovimento?: boolean;
}): Promise<Resultado<ParedeCena>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador edita paredes." };
  const patch: Record<string, unknown> = {};
  if (params.pontos !== undefined) {
    if (!pontosParedeValidos(params.pontos)) return { ok: false, erro: "Pontos inválidos." };
    patch.pontos = arredondarPontos(params.pontos);
  }
  if (params.bloqueiaMovimento !== undefined) {
    if (typeof params.bloqueiaMovimento !== "boolean") return { ok: false, erro: "Valor inválido." };
    patch.bloqueia_movimento = params.bloqueiaMovimento;
  }
  if (!Object.keys(patch).length) return { ok: false, erro: "Nenhuma alteração enviada." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_walls").update(patch)
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id)
    .eq("revision", params.revision).select(COLUNAS).maybeSingle();
  const parede = data ? converter(data) : null;
  if (error || !parede) return { ok: false, erro: error?.message ?? MUDOU };
  return { ok: true, dados: parede };
}

export async function removerParedeAction(params: { campaignId: string; sceneId: string; id: string; revision: number }): Promise<Resultado<{ id: string }>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador remove paredes." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_walls").delete()
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id)
    .eq("revision", params.revision).select("id").maybeSingle();
  if (error || !data) return { ok: false, erro: error?.message ?? MUDOU };
  return { ok: true, dados: { id: data.id as string } };
}

// ── Aberturas ────────────────────────────────────────────────────────

const larguraValida = (l: unknown): l is number => typeof l === "number" && Number.isFinite(l) && l >= LARGURA_MIN_ABERTURA && l <= 50;
const tValido = (t: unknown): t is number => typeof t === "number" && Number.isFinite(t) && t >= 0 && t <= 1;
const arred = (n: number) => Math.round(n * 10000) / 10000;

export async function criarAberturaAction(params: {
  campaignId: string; sceneId: string; paredeId: string; tipo: TipoAbertura;
  segmento: number; t: number; larguraM: number; estado: EstadoPorta | null;
}): Promise<Resultado<AberturaParede>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador coloca aberturas." };
  const tipoOk = params.tipo === "porta" || params.tipo === "janela";
  const estadoOk = params.tipo === "porta" ? ESTADOS_PORTA.includes(params.estado as EstadoPorta) : params.estado === null;
  if (!tipoOk || !estadoOk || !Number.isInteger(params.segmento) || params.segmento < 0
    || !tValido(params.t) || !larguraValida(params.larguraM)) return { ok: false, erro: "Abertura inválida." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_wall_openings").insert({
    wall_id: params.paredeId, scene_id: params.sceneId, campaign_id: params.campaignId, tipo: params.tipo,
    segmento: params.segmento, t: arred(params.t), largura_m: arred(params.larguraM), estado: params.estado,
  }).select(COLUNAS_ABERTURA).single();
  const ab = data ? aberturaDeLinha(data) : null;
  if (error || !ab) return { ok: false, erro: error?.message ?? "Não foi possível colocar a abertura." };
  return { ok: true, dados: ab };
}

export async function atualizarAberturaAction(params: {
  campaignId: string; sceneId: string; id: string; revision: number;
  t?: number; larguraM?: number; estado?: EstadoPorta;
}): Promise<Resultado<AberturaParede>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador edita aberturas." };
  const patch: Record<string, unknown> = {};
  if (params.t !== undefined) { if (!tValido(params.t)) return { ok: false, erro: "Posição inválida." }; patch.t = arred(params.t); }
  if (params.larguraM !== undefined) { if (!larguraValida(params.larguraM)) return { ok: false, erro: "Largura inválida." }; patch.largura_m = arred(params.larguraM); }
  if (params.estado !== undefined) { if (!ESTADOS_PORTA.includes(params.estado)) return { ok: false, erro: "Estado inválido." }; patch.estado = params.estado; }
  if (!Object.keys(patch).length) return { ok: false, erro: "Nenhuma alteração enviada." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_wall_openings").update(patch)
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id)
    .eq("revision", params.revision).select(COLUNAS_ABERTURA).maybeSingle();
  const ab = data ? aberturaDeLinha(data) : null;
  if (error || !ab) return { ok: false, erro: error?.message ?? MUDOU_ABERTURA };
  return { ok: true, dados: ab };
}

export async function removerAberturaAction(params: { campaignId: string; sceneId: string; id: string; revision: number }): Promise<Resultado<{ id: string }>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador tira aberturas." };
  const client = await getScopedTableClient();
  const { data, error } = await client.from("vtt_wall_openings").delete()
    .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId).eq("id", params.id)
    .eq("revision", params.revision).select("id").maybeSingle();
  if (error || !data) return { ok: false, erro: error?.message ?? MUDOU_ABERTURA };
  return { ok: true, dados: { id: data.id as string } };
}

// ── Modo de visão da cena ────────────────────────────────────────────

export async function definirVisaoAction(params: { campaignId: string; sceneId: string; ligada: boolean }): Promise<Resultado<{ ligada: boolean }>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador liga a visão." };
  if (typeof params.ligada !== "boolean") return { ok: false, erro: "Valor inválido." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_definir_visao", { p_scene_id: params.sceneId, p_ligada: params.ligada });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: { ligada: data === true } };
}

/** Paredes à vista ou invisíveis no jogo, por cena (só o narrador). */
export async function definirParedesVisiveisAction(params: { campaignId: string; sceneId: string; visiveis: boolean }): Promise<Resultado<{ visiveis: boolean }>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador muda as paredes." };
  if (typeof params.visiveis !== "boolean") return { ok: false, erro: "Valor inválido." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_definir_paredes_visiveis", { p_scene_id: params.sceneId, p_visiveis: params.visiveis });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: { visiveis: data !== false } };
}

// ── Área explorada ───────────────────────────────────────────────────

/** Células já vistas pelo grupo nesta cena, como [q, r]. Lidas em páginas: uma cena grande passa de mil. */
export async function lerExploradoAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<{ celulas: [number, number][] }>> {
  if (!await acesso(params.campaignId, false)) return { ok: false, erro: "Sem acesso à campanha." };
  const client = await getScopedTableClient();
  const celulas: [number, number][] = [];
  const PAGINA = 1000;
  for (let de = 0; de < 200_000; de += PAGINA) {
    const { data, error } = await client.from("vtt_scene_explored").select("q, r")
      .eq("campaign_id", params.campaignId).eq("scene_id", params.sceneId)
      .order("r").order("q").range(de, de + PAGINA - 1);
    if (error) return { ok: false, erro: error.message };
    for (const l of data ?? []) celulas.push([l.q as number, l.r as number]);
    if (!data || data.length < PAGINA) break;
  }
  return { ok: true, dados: { celulas } };
}

/** Soma ao explorado o que os personagens viram. O servidor só aceita com a visão ligada. */
export async function marcarExploradoAction(params: { campaignId: string; sceneId: string; celulas: [number, number][] }): Promise<Resultado<{ novas: number }>> {
  if (!await acesso(params.campaignId, false)) return { ok: false, erro: "Sem acesso à campanha." };
  const celulas = params.celulas.filter((c) => Array.isArray(c) && c.length === 2 && c.every(Number.isInteger)).slice(0, 5000);
  if (!celulas.length) return { ok: true, dados: { novas: 0 } };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_marcar_explorado", { p_scene_id: params.sceneId, p_celulas: celulas });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: { novas: Number(data ?? 0) } };
}

export async function esquecerExploradoAction(params: { campaignId: string; sceneId: string }): Promise<Resultado<{ apagadas: number }>> {
  if (!await acesso(params.campaignId, true)) return { ok: false, erro: "Só o narrador esquece o explorado." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_esquecer_explorado", { p_scene_id: params.sceneId });
  if (error) return { ok: false, erro: error.message };
  return { ok: true, dados: { apagadas: Number(data ?? 0) } };
}

// ── Porta no jogo ────────────────────────────────────────────────────

/** Narrador: qualquer estado. Jogador: abre e fecha porta destrancada ao alcance (o servidor confere). */
export async function usarPortaAction(params: { campaignId: string; id: string; estado: EstadoPorta }): Promise<Resultado<{ estado: EstadoPorta; revision: number }>> {
  if (!await acesso(params.campaignId, false)) return { ok: false, erro: "Sem acesso à campanha." };
  if (!ESTADOS_PORTA.includes(params.estado)) return { ok: false, erro: "Estado de porta inválido." };
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("vtt_usar_porta", { p_abertura_id: params.id, p_estado: params.estado });
  if (error) return { ok: false, erro: error.message };
  const d = data as { estado: EstadoPorta; revision: number };
  return { ok: true, dados: { estado: d.estado, revision: d.revision } };
}
