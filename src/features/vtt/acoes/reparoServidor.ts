import "server-only";

/** MIT e PD que voltam: a magia Consertar e o Reparar do Kit de Reparo gravam do mesmo jeito. */

import { getEquippedDefenseProfile, getItemMitAtual, normalizeCharacter, regioesComMitPropria, setItemMitAtual, setItemPdAtual, type Character, type ItemContent } from "@/lib/character";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "@/lib/character/storage";
import type { OQueRepara } from "../combate/reparo";
import type { Lutador } from "../combate/troca";
import type { Volta } from "./corpoServidor";
import { modelo } from "./trocaServidor";

type Parte = { id: string; regiao: string | undefined; antes: number; max: number; mais: number };

async function ler(campaignId: string, characterId: string | null) {
  const registro = characterId ? await getCharacterForCampaign(campaignId, characterId) : null;
  if (!registro) return null;
  const c = normalizeCharacter(registro.payload);
  const itens = (await Promise.all([...new Set((c.inventario ?? []).filter((i) => i.equipadoDefensivo).map((i) => i.itemSlug))].map(modelo))).filter((i): i is ItemContent => !!i);
  const perfil = getEquippedDefenseProfile(c, itens);
  const partes: Parte[] = perfil.armaduras.flatMap((a) => {
    const regioes = regioesComMitPropria(a.item);
    return (regioes.length ? regioes : [undefined]).map((regiao) => ({ id: a.instance.id, regiao, antes: getItemMitAtual(a.instance, a.item, undefined, regiao), max: a.mitMax, mais: 0 }));
  });
  return { registro, c, escudo: perfil.escudo, partes };
}

/** Quanto falta para o escudo ou a armadura voltarem ao máximo. */
export async function faltaConsertar(campaignId: string, characterId: string | null, oQue: OQueRepara): Promise<number> {
  const x = await ler(campaignId, characterId);
  if (!x) return 0;
  return oQue === "pd" ? (x.escudo ? Math.max(0, x.escudo.pdMax - x.escudo.pdAtual) : 0) : x.partes.reduce((n, q) => n + Math.max(0, q.max - q.antes), 0);
}

/** PD no escudo; MIT dividida entre as Regiões danificadas, sem passar do máximo. `conta.feito` sai com o que voltou de fato. */
export async function consertar(campaignId: string, l: Lutador, quanto: number, oQue: OQueRepara, conta?: { feito: number }): Promise<Volta | null> {
  const x = await ler(campaignId, l.characterId);
  if (!x) return null;
  let c: Character = x.c, feito = 0;
  const volta: NonNullable<Volta["item"]> = [];
  if (oQue === "pd") {
    const e = x.escudo;
    if (!e) return null;
    const novo = Math.min(e.pdMax, e.pdAtual + quanto);
    volta.push({ id: e.instance.id, tipo: "pd", valor: e.pdAtual });
    feito = Math.max(0, novo - e.pdAtual);
    c = setItemPdAtual(c, e.instance.id, novo);
  } else {
    for (let i = 0; i < quanto; i++) {
      const pior = x.partes.filter((q) => q.antes + q.mais < q.max).sort((a, b) => (b.max - b.antes - b.mais) - (a.max - a.antes - a.mais))[0];
      if (!pior) break;
      pior.mais++; feito++;
    }
    for (const q of x.partes.filter((y) => y.mais > 0)) { volta.push({ id: q.id, tipo: "mit", regiao: q.regiao, valor: q.antes }); c = setItemMitAtual(c, q.id, q.antes + q.mais, null, q.regiao); }
  }
  if (conta) conta.feito = feito;
  if (volta.length) await updateCharacterSheetPayload(x.registro.id, c);
  return volta.length ? { tokenId: l.tokenId, item: volta } : null;
}
