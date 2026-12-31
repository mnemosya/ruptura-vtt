"use client";

/**
 * Catálogos da ficha (itens, magias, runas…) POR CAMPANHA, guardados
 * enquanto a aba viver. Guarda a PROMESSA, não o resultado: duas
 * aberturas simultâneas compartilham a mesma ida.
 *
 * Antes o guardado valia a aba inteira: item que o narrador publicava no
 * meio da sessão só aparecia para os outros depois de recarregar. Agora
 * quem usa os catálogos os OUVE (`ouvirCatalogos`): o pulso da mesa diz
 * quando o conteúdo da campanha mudou e os catálogos são relidos por
 * trás. A rota leva ETag, então reler sem mudança não baixa nada.
 */

import type { carregarCatalogosConsoleAction } from "../painel/acoes/consolePainel";
import type { DadosConsole } from "@/lib/console/dadosConsole";
import { acompanharPulso, baterPulsoAgora } from "./pulso";

/** O conteúdo OFICIAL não entra no carimbo do pulso; isto o confere de tempos em tempos. */
const VALIDADE_MS = 5 * 60_000;

interface Guardado { promessa: Promise<DadosConsole | null>; etag: string | null; lidoEm: number }
interface Escuta { ouvintes: Set<(c: DadosConsole) => void>; sairDoPulso: () => void; carimbo: string | null; relendo: boolean }

const guardados = new Map<string, Guardado>();
const escutas = new Map<string, Escuta>();

async function pedir(campaignId: string): Promise<{ dados: DadosConsole | null; etag: string | null }> {
  try {
    const r = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/catalogos`);
    const corpo = (await r.json()) as Awaited<ReturnType<typeof carregarCatalogosConsoleAction>>;
    return { dados: corpo.ok && corpo.dados ? corpo.dados : null, etag: r.headers.get("etag") };
  } catch {
    return { dados: null, etag: null };
  }
}

export function buscarCatalogos(campaignId: string): Promise<DadosConsole | null> {
  const emCache = guardados.get(campaignId);
  if (emCache) return emCache.promessa;
  const guardado: Guardado = { promessa: Promise.resolve(null), etag: null, lidoEm: Date.now() };
  guardado.promessa = pedir(campaignId).then(({ dados, etag }) => {
    guardado.etag = etag;
    guardado.lidoEm = Date.now();
    // Falha não fica guardada: a mesa de combate e o Bando leem daqui e
    // ficariam sem catálogos até recarregar a página.
    if (!dados && guardados.get(campaignId) === guardado) guardados.delete(campaignId);
    return dados;
  });
  guardados.set(campaignId, guardado);
  return guardado.promessa;
}

/** A próxima leitura vem do servidor. */
export function esquecerCatalogos(campaignId: string): void {
  guardados.delete(campaignId);
}

async function reler(campaignId: string): Promise<void> {
  const escuta = escutas.get(campaignId);
  if (!escuta || escuta.relendo) return;
  escuta.relendo = true;
  try {
    const { dados, etag } = await pedir(campaignId);
    if (!dados || dados.erroFatal) return;
    const antes = guardados.get(campaignId);
    const mudou = !antes || !etag || antes.etag !== etag;
    guardados.set(campaignId, { promessa: Promise.resolve(dados), etag, lidoEm: Date.now() });
    if (mudou) for (const ouvinte of [...(escutas.get(campaignId)?.ouvintes ?? [])]) ouvinte(dados);
  } finally {
    escuta.relendo = false;
  }
}

/** Avisa quando os catálogos da campanha mudarem; devolve como parar. */
export function ouvirCatalogos(campaignId: string, ouvinte: (c: DadosConsole) => void): () => void {
  let escuta = escutas.get(campaignId);
  if (!escuta) {
    const nova: Escuta = { ouvintes: new Set(), sairDoPulso: () => {}, carimbo: null, relendo: false };
    nova.sairDoPulso = acompanharPulso(campaignId, (pulso) => {
      const mudou = nova.carimbo !== null && nova.carimbo !== pulso.conteudo;
      nova.carimbo = pulso.conteudo;
      const guardado = guardados.get(campaignId);
      if (mudou || (guardado && Date.now() - guardado.lidoEm > VALIDADE_MS)) void reler(campaignId);
    });
    escutas.set(campaignId, nova);
    escuta = nova;
  }
  escuta.ouvintes.add(ouvinte);
  const minha = escuta;
  return () => {
    minha.ouvintes.delete(ouvinte);
    if (minha.ouvintes.size > 0) return;
    minha.sairDoPulso();
    escutas.delete(campaignId);
  };
}

/** Quem acabou de publicar conteúdo na campanha: confere já, sem esperar o pulso. */
export function conteudoDaCampanhaMudou(campaignId: string): void {
  baterPulsoAgora(campaignId);
  void reler(campaignId);
}
