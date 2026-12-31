import "server-only";

/** O Dado de Sobrecarga dos testes que uma ação resolve de uma vez: quem trocou paga antes e a ação guarda só o recibo. */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { devolverSobrecarga, lerCobranca } from "@/lib/character/sobrecargaCobranca";
import { comoMesa } from "@/lib/vtt/comoMesa";
import { travarPasso } from "../painel/acoes/ataqueComum";
import { tokensDaCena } from "./combateServidor";
import { mudarFicha, quemPede } from "./trocaServidor";

export const chaveDoRecibo = (id: string) => `dado:${id}`;
const UUID = /^[0-9a-f-]{36}$/;
/** O que chega da tela e vai para o registro. */
export const recibosValidos = (ids: readonly unknown[] | null | undefined): string[] => (Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === "string" && UUID.test(x)))].slice(0, 8) : []);

/** O teste não valeu mais: cada recibo volta para a ficha de quem pagou, uma vez só. */
export async function devolverDados(campaignId: string, ids: readonly unknown[] | null | undefined): Promise<void> {
  const recibos = recibosValidos(ids);
  if (!recibos.length) return;
  const v = await quemPede(campaignId);
  if (!v.ok) return;
  for (const id of recibos) {
    const client = await getScopedTableClient(), { data } = await client.from("campaign_workflow_steps").select("resultado").eq("campaign_id", campaignId).eq("workflow_id", chaveDoRecibo(id)).eq("step", "defesa").maybeSingle();
    const x = (data as { resultado?: { sceneId?: string; tokenId?: string; cobranca?: unknown } } | null)?.resultado, cobranca = lerCobranca(x?.cobranca);
    if (!x?.sceneId || !x.tokenId || !cobranca || !(await travarPasso(campaignId, `${chaveDoRecibo(id)}:volta`, "defesa", null, {}))) continue;
    const { sceneId, tokenId } = x, fazer = async () => {
      const dono = (await tokensDaCena(sceneId)).find((t) => t.id === tokenId)?.character_id;
      if (dono) await mudarFicha(campaignId, dono, (f) => devolverSobrecarga(f, cobranca) ?? f);
    };
    await (v.quem.narrador ? fazer() : comoMesa(campaignId, sceneId, fazer));
  }
}
