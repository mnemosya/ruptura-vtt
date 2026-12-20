import type { Leituras, NomeLeitura } from "./registro";

type Extra<N extends NomeLeitura> = Parameters<Leituras[N]> extends [string, ...infer R] ? R : [];

/**
 * Lê pela rota, em paralelo com as outras leituras e fora da fila das
 * Server Actions. Rejeita em falha de rede, como a action faria.
 */
export async function lerDaMesa<N extends NomeLeitura>(
  campaignId: string, leitura: N, ...extra: Extra<N>
): Promise<Awaited<ReturnType<Leituras[N]>>> {
  const r = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/leituras`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ leitura, extra: extra[0] }),
  });
  if (!r.ok) throw new Error(`Falha ao ler ${leitura} (${r.status}).`);
  return r.json();
}
