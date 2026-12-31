import "server-only";

/** A dose que estava numa arma pede o teste de quem ela feriu. */

import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import type { Conjuracao } from "../combate/conjuracao";
import { cdDaVertente } from "../combate/magias";
import { TOXINA } from "../combate/noAtaque";
import { tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { lutadorDe } from "./trocaServidor";

export async function abrirToxina(p: { campaignId: string; sceneId: string; deTokenId: string; paraTokenId: string; vertente: number }): Promise<{ ok: true; dados: TableLogEntry | null } | { ok: false; erro: string }> {
  const [tokens, trilha] = await Promise.all([tokensDaCena(p.sceneId), trilhaOuLivre(p.sceneId, [])]), de = tokens.find((t) => t.id === p.deTokenId), para = tokens.find((t) => t.id === p.paraTokenId);
  if (!para || !trilha) return { ok: true, dados: null };
  const c: Conjuracao = {
    id: crypto.randomUUID(), passo: 0, sceneId: p.sceneId, rodada: trilha.rodada, tipo: "atingir", de: de ? lutadorDe(de) : { tokenId: p.deTokenId, characterId: null, nome: "Peçonha", pn: true }, para: lutadorDe(para),
    magia: TOXINA, escolha: 0, nivel: 1, vertente: p.vertente, cd: cdDaVertente(p.vertente), esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null, origem: null,
    teste: "Resistir", testada: null, resposta: null, freio: 0, liberada: false, dados: [], custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null,
  };
  return { ok: true, dados: await addLog({ campaignId: p.campaignId, characterId: c.de.characterId ?? undefined, type: "magia_passo", visibility: "public", payload: { workflowId: c.id, conjuracao: c } }) };
}
