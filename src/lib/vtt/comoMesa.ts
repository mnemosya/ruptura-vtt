import "server-only";

/**
 * A mesa conclui uma jogada já conferida, sem depender da tela do narrador.
 *
 * Dentro de `comoMesa`, o servidor lê e grava como o dono daquela campanha. As
 * escritas passam por `vtt_como_mesa`, que tem lista fechada de funções e só o
 * servidor executa. Quem chama confere antes o que está sendo aplicado: nada
 * vindo do navegador entra aqui sem conferência.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { comCliente } from "../auth/scopedClient";
import { logWarn } from "../logger";
import { getAdminSupabaseClient } from "../supabase/adminClient";

function clienteDaMesa(admin: SupabaseClient, campaignId: string): SupabaseClient {
  return {
    from: admin.from.bind(admin),
    rpc: (funcao: string, args: Record<string, unknown> = {}) => admin.rpc("vtt_como_mesa", { p_campaign_id: campaignId, p_funcao: funcao, p_args: args }),
  } as unknown as SupabaseClient;
}

/** Este ambiente tem como agir como a mesa. */
export const temMesa = (): boolean => getAdminSupabaseClient() !== null;

/** `null`: este ambiente não consegue agir como a mesa, e nada foi feito. */
export async function comoMesa<T>(campaignId: string, sceneId: string, fazer: () => Promise<T>): Promise<T | null> {
  const admin = getAdminSupabaseClient();
  if (!admin) return null;
  const mesa = clienteDaMesa(admin, campaignId);
  const [{ data: cena }, { error }] = await Promise.all([
    admin.from("vtt_scenes").select("id").eq("id", sceneId).eq("campaign_id", campaignId).maybeSingle(),
    mesa.rpc("read_vtt_scene_tokens", { p_scene_id: sceneId }),
  ]);
  if (!cena) return null;
  if (error) {
    logWarn("vtt.comoMesa", `A mesa não pôde agir: ${error.message}`);
    return null;
  }
  return comCliente(mesa, fazer);
}
