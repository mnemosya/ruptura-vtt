"use server";

/** O Dado de Sobrecarga em qualquer teste da mesa: quem rola os dois, e pagar ou desfazer a troca. */

import { normalizeCharacter } from "@/lib/character";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import { ehMagista } from "../combate/arsenal";
import { travarPasso } from "../painel/acoes/ataqueComum";
import { mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { tokensDaCena } from "./combateServidor";
import { chaveDoRecibo, devolverDados } from "./dadoServidor";
import { cobrarODado, manda, quemPede } from "./trocaServidor";

/** Quem, nesta cena, rola os dois dados. */
export async function magistasDaCenaAction(p: { campaignId: string; sceneId: string }): Promise<ResultadoPainel<string[]>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const ler = async () => (await Promise.all((await tokensDaCena(p.sceneId)).map(async (t) => {
      const r = t.character_id ? await getCharacterForCampaign(p.campaignId, t.character_id) : null;
      return r && ehMagista(normalizeCharacter(r.payload)) ? [t.id] : [];
    }))).flat();
    if (v.quem.narrador) return { ok: true, dados: await ler() };
    // A mesa lê a ficha de todos; daqui só sai quem este jogador já vê.
    const [todos, vistos] = await Promise.all([comoMesa(p.campaignId, p.sceneId, ler), tokensDaCena(p.sceneId)]);
    return { ok: true, dados: (todos ?? await ler()).filter((id) => vistos.some((t) => t.id === id)) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler quem é magista.") };
  }
}

/** Quem testa troca o Dado Normal pelo de Sobrecarga. Devolve o recibo que a ação guarda. */
export async function pagarDadoAction(p: { campaignId: string; sceneId: string; tokenId: string; d4?: number[] }): Promise<ResultadoPainel<string> & { precisaD4?: number }> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const t = (await tokensDaCena(p.sceneId)).find((x) => x.id === p.tokenId);
    if (!t?.character_id || !manda(v.quem, t.character_id)) return { ok: false, erro: "Só quem controla o personagem (ou o narrador) escolhe o dado." };
    const r = await getCharacterForCampaign(p.campaignId, t.character_id);
    if (!r || !ehMagista(normalizeCharacter(r.payload))) return { ok: false, erro: `${t.nome} não rola o Dado de Sobrecarga.` };
    const pago = await cobrarODado(p.campaignId, t.character_id, p.d4);
    if (!pago.ok) return pago;
    const id = crypto.randomUUID();
    if (!(await travarPasso(p.campaignId, chaveDoRecibo(id), "defesa", null, { sceneId: p.sceneId, tokenId: t.id, cobranca: pago.cobranca }))) return { ok: false, erro: "Falha ao usar o Dado de Sobrecarga." };
    await pago.gravar();
    return { ok: true, dados: id };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao usar o Dado de Sobrecarga.") };
  }
}

/** A ação não aconteceu: o ponto volta. */
export async function voltarDadosAction(p: { campaignId: string; recibos: string[] }): Promise<ResultadoPainel<null>> {
  try {
    await devolverDados(p.campaignId, p.recibos);
    return { ok: true, dados: null };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao devolver a Sobrecarga.") };
  }
}
