"use client";

/**
 * Pulso da mesa no navegador: uma conferência leve a cada
 * `INTERVALO_MS` (e ao voltar para a aba) que avisa quem guarda dado
 * buscado uma vez — retratos do chat, catálogos da ficha — que ele
 * mudou. Só roda enquanto houver alguém ouvindo e a aba estiver à vista.
 */

import type { PulsoDaMesa } from "../painel/acoes/pulsoMesa";
import { lerDaMesa } from "./lerDaMesa";

const INTERVALO_MS = 30_000;

type Ouvinte = (pulso: PulsoDaMesa) => void;
interface Mesa { ouvintes: Set<Ouvinte>; retratos: Map<object, readonly string[]>; timer: ReturnType<typeof setInterval> | null; emVoo: boolean }

const mesas = new Map<string, Mesa>();

async function bater(campaignId: string): Promise<void> {
  const mesa = mesas.get(campaignId);
  if (!mesa || mesa.emVoo || mesa.ouvintes.size === 0 || document.visibilityState !== "visible") return;
  mesa.emVoo = true;
  try {
    const ids = Array.from(new Set([...mesa.retratos.values()].flat()));
    const r = await lerDaMesa(campaignId, "pulso", ids);
    if (r.ok && r.dados) for (const ouvinte of [...mesa.ouvintes]) ouvinte(r.dados);
  } catch {
    // Sem rede: a próxima batida tenta de novo.
  } finally {
    mesa.emVoo = false;
  }
}

function aoVoltar(): void {
  if (document.visibilityState === "visible") for (const id of mesas.keys()) void bater(id);
}

/** Passa a receber o pulso da campanha; devolve como parar. */
export function acompanharPulso(campaignId: string, ouvinte: Ouvinte): () => void {
  let mesa = mesas.get(campaignId);
  if (!mesa) {
    if (mesas.size === 0) document.addEventListener("visibilitychange", aoVoltar);
    mesa = { ouvintes: new Set(), retratos: new Map(), timer: null, emVoo: false };
    mesas.set(campaignId, mesa);
  }
  mesa.ouvintes.add(ouvinte);
  mesa.timer ??= setInterval(() => { void bater(campaignId); }, INTERVALO_MS);
  const minha = mesa;
  return () => {
    minha.ouvintes.delete(ouvinte);
    if (minha.ouvintes.size > 0) return;
    if (minha.timer) clearInterval(minha.timer);
    mesas.delete(campaignId);
    if (mesas.size === 0) document.removeEventListener("visibilitychange", aoVoltar);
  };
}

/** Diz de quais personagens `dono` quer saber o retrato; lista vazia retira o pedido. */
export function pedirRetratosNoPulso(campaignId: string, dono: object, ids: readonly string[]): void {
  const mesa = mesas.get(campaignId);
  if (!mesa) return;
  if (ids.length) mesa.retratos.set(dono, ids);
  else mesa.retratos.delete(dono);
}

/** Confere agora, sem esperar o intervalo (quem acabou de publicar algo). */
export function baterPulsoAgora(campaignId: string): void {
  void bater(campaignId);
}
