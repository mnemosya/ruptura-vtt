"use server";

import { getScopedTableClient } from "../auth/scopedClient";
import { resolveCampaignAccess } from "./access";
import { listItemsEffective } from "../campaignContent";
import { listEscalpos, normalizeTechnicalContentItem } from "../content";
import { normalizeCharacter, normalizeItemContent } from "../character";
import { catalogWithMarketEscalpos } from "../character/marketEscalpos";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "../character/storage";
import { guardarNaMochila, PELE_ITEM, tirarDaMochila } from "./handoutItem";
import type { DocHandout } from "./narrativeActions";

/**
 * Handout de item na mesa: o jogador guarda o objeto na mochila de um
 * personagem que tem o handout, e pode desfazer. A posse vem de
 * `handout_ler`, que só devolve os personagens do jogador que receberam.
 */

type Resultado<T> = { ok: true; data: T } | { ok: false; error: string };

export interface ItemDoHandoutNaMesa {
  /** Personagens meus que têm o handout (podem guardar se ninguém levou). */
  personagens: { id: string; nome: string }[];
  /** Quem está com o item, de qualquer jogador; `meu` = posso desfazer. */
  dono: { id: string; nome: string; meu: boolean } | null;
}

/** Só um personagem leva o item: a ficha de quem tem a instância (RPC, migration 20261212160000). */
async function donoDoItem(entryId: string): Promise<{ id: string; nome: string } | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("handout_item_dono", { p_entry: entryId });
  if (error) throw error;
  const l = ((data ?? []) as { character_id: string; nome: string | null }[])[0];
  return l ? { id: l.character_id, nome: l.nome ?? "" } : null;
}

async function lerPosse(campaignId: string, entryId: string) {
  const a = await resolveCampaignAccess(campaignId);
  if (a.kind !== "ok") throw new Error("Você não tem acesso a esta campanha.");
  const client = await getScopedTableClient();
  const { data, error } = await client.rpc("handout_ler", { p_entry: entryId });
  if (error) throw error;
  const l = ((data ?? []) as { titulo: string | null; handout: DocHandout | null; personagens: string[] }[])[0];
  if (!l?.handout || l.handout.pele !== PELE_ITEM) throw new Error("Esse handout não é um item.");
  return { titulo: l.titulo?.trim() ?? "", handout: l.handout, personagens: l.personagens ?? [] };
}

const erro = (e: unknown, padrao: string) => (e instanceof Error && e.message ? e.message : padrao);

/** Quem tem o item e onde ele está. */
export async function itemDoHandoutNaMesa(campaignId: string, entryId: string): Promise<Resultado<ItemDoHandoutNaMesa>> {
  try {
    const posse = await lerPosse(campaignId, entryId);
    const [fichas, dono] = await Promise.all([
      Promise.all(posse.personagens.map((id) => getCharacterForCampaign(campaignId, id))),
      donoDoItem(entryId),
    ]);
    return {
      ok: true,
      data: {
        personagens: fichas.filter((f) => !!f).map((f) => ({ id: f!.id, nome: f!.name ?? "" })),
        dono: dono ? { ...dono, meu: posse.personagens.includes(dono.id) } : null,
      },
    };
  } catch (e) {
    return { ok: false, error: erro(e, "Não foi possível ler o item.") };
  }
}

/** Guarda (ou, com `desfazer`, tira) o item na mochila do personagem. */
export async function guardarItemDoHandout(campaignId: string, entryId: string, characterId: string, desfazer = false): Promise<Resultado<null>> {
  try {
    const posse = await lerPosse(campaignId, entryId);
    if (!posse.personagens.includes(characterId)) throw new Error("Esse personagem não tem o item.");
    const record = await getCharacterForCampaign(campaignId, characterId);
    if (!record) throw new Error("Personagem não encontrado.");
    const personagem = normalizeCharacter(record.payload);
    let proximo;
    if (desfazer) {
      const r = tirarDaMochila(personagem, entryId);
      if (!r.ok) throw new Error(r.erro);
      proximo = r.character;
    } else {
      const dono = await donoDoItem(entryId);
      if (dono) throw new Error(`Já está na mochila de ${dono.nome}.`);
      const slug = typeof posse.handout.f?.item === "string" && posse.handout.f.item ? posse.handout.f.item : null;
      let catalogo = new Map();
      if (slug) {
        const [itens, escalpos] = await Promise.all([listItemsEffective(campaignId), listEscalpos()]);
        catalogo = catalogWithMarketEscalpos(itens.map((d) => normalizeItemContent(d.payload as Record<string, unknown>)), escalpos.map((d) => normalizeTechnicalContentItem(d.payload as Record<string, unknown>)));
      }
      const r = guardarNaMochila({ character: personagem, entryId, titulo: (typeof posse.handout.f?.nome === "string" && posse.handout.f.nome.trim()) || posse.titulo, itemSlug: slug, catalogo, nowIso: new Date().toISOString() });
      if (!r.ok) throw new Error(r.erro);
      proximo = r.character;
    }
    const carteiraRpi = personagem.metadados?.carteira_rpi ?? null;
    await updateCharacterSheetPayload(characterId, proximo, carteiraRpi !== null ? { carteiraRpi } : undefined);
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: erro(e, "Não foi possível guardar o item.") };
  }
}
