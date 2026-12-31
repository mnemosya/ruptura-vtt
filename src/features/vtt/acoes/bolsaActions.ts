"use server";

/** Sacar ou trocar e Recarregar no combate: o PA sai na trilha e a ficha muda junto. */

import "server-only";
import { normalizeCharacter, normalizeItemContent, type ItemContent } from "@/lib/character";
import { semArmaBase } from "@/lib/character/itemDisplayName";
import { getItemUsePaCost } from "@/lib/character/itemUse";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { listItems } from "@/lib/content/queries";
import type { TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import { municaoCarregada, paDeSacar, perfisDeMunicao, recarregar, sacarNaFicha } from "../combate/bolsa";
import { revestimentoAoRecarregar } from "../combate/efeitos";
import { ehFora } from "../combate/fora";
import { type EstadoTrilha, aplicarComando } from "../combate/modelo";
import { type ReciboDeRecarga, desfazerRecarga, itensMexidos, reciboDeJson, refazerRecarga } from "../combate/recarga";
import { mensagemDeErro } from "../painel/acoes/comum";
import { cenaEhDaCampanha, espelharNasFichas, gravar, gravarOuCalcular, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { estadoDe, manda, modelo, quemPede } from "./trocaServidor";

type Resultado = { ok: true; dados: TrilhaPersistida | null } | { ok: false; erro: string };
const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });

async function abrir(campaignId: string, sceneId: string, tokenId: string) {
  const v = await quemPede(campaignId);
  if (!v.ok) return v;
  if (!(await cenaEhDaCampanha(campaignId, sceneId))) return nao("Cena indisponível.");
  const [t] = await tokensDaCena(sceneId, [tokenId]);
  if (!t || !manda(v.quem, t.character_id)) return nao("Você não controla este personagem.");
  const r = t.character_id ? await getCharacterForCampaign(campaignId, t.character_id) : null;
  return r ? { ok: true as const, ficha: normalizeCharacter(r.payload) } : nao("Personagem indisponível.");
}

/** `usar`: o uso vem em seguida e cobra o próprio PA; aqui sai só o que falta para sacar. */
export async function sacarAction(p: { campaignId: string; sceneId: string; tokenId: string; itemId: string; usar?: boolean }): Promise<Resultado> {
  try {
    const a = await abrir(p.campaignId, p.sceneId, p.tokenId);
    if (!a.ok) return a;
    const inst = a.ficha.inventario?.find((i) => i.id === p.itemId);
    if (!inst || (inst.estado !== "acesso_rapido" && inst.estado !== "mochila")) return nao("Este item não está mais com você.");
    const lidos = await Promise.all([...new Set((a.ficha.inventario ?? []).map((i) => i.itemSlug))].map(modelo));
    const itens = new Map(lidos.filter((i): i is ItemContent => !!i).map((i) => [i.slug, i])), m = itens.get(inst.itemSlug);
    if (!m) return nao("Este item não está no catálogo.");
    const mao = m.categoria === "arma" || m.categoria === "escudo", junto = p.usar === true && !mao && getItemUsePaCost(m) === 1, pa = paDeSacar(inst.estado) - (junto ? 1 : 0);
    if (mao && sacarNaFicha(a.ficha, inst.id, itens) === a.ficha) return nao("Este item não cabe na mão.");
    const g = await gravar(p.sceneId, (e) => {
      const x = pa ? aplicarComando(e, { t: "acao", id: p.tokenId, pa }) : e, meu = estadoDe(x, p.tokenId);
      return mao ? x : aplicarComando(x, { t: "mudarEstado", id: p.tokenId, mudar: { naMao: [...new Set([...meu.naMao, inst.id])] } });
    });
    if (!g.ok) return g;
    await espelharNasFichas(p.campaignId, g.antes, g.depois, mao ? { tokenId: p.tokenId, mudar: (c) => sacarNaFicha(c, inst.id, itens) } : undefined);
    return { ok: true, dados: g.trilha };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao sacar."));
  }
}

/** `recibo`: sem combate, é a tela que o guarda para o Desfazer. */
export async function recarregarAction(p: { campaignId: string; sceneId: string; tokenId: string; armaId: string }): Promise<Resultado & { recibo?: ReciboDeRecarga | null }> {
  try {
    const a = await abrir(p.campaignId, p.sceneId, p.tokenId);
    if (!a.ok) return a;
    const inst = a.ficha.inventario?.find((i) => i.id === p.armaId), [m, municoes] = await Promise.all([inst ? modelo(inst.itemSlug) : null, listItems({ categoria: "municao" })]);
    if (!inst || !m) return nao("Arma não encontrada no inventário.");
    const perfis = perfisDeMunicao(municoes.map((d) => normalizeItemContent(d.payload as Record<string, unknown>))), r = recarregar(a.ficha, inst.id, m, perfis);
    if (!r) return nao("Não há munição para esta arma.");
    const carregada = { id: municaoCarregada(inst.id), nome: `Munição de ${semArmaBase(inst.itemNome)}` }, itens = itensMexidos(a.ficha, r.ficha), quem = (e: EstadoTrilha) => e.participantes.find((x) => x.id === p.tokenId);
    const g = await gravarOuCalcular(p.sceneId, await trilhaOuLivre(p.sceneId, [p.tokenId]), (e) => {
      const { mudar, tirar } = revestimentoAoRecarregar(e.efeitos, p.tokenId, { ...r, carregada });
      let x = aplicarComando(e, { t: "acao", id: p.tokenId, pa: r.pa });
      const recarga: ReciboDeRecarga = {
        arma: inst.id, itens, pa: (quem(x)?.paGasto ?? 0) - (quem(e)?.paGasto ?? 0), abriu: !quem(e)?.aberto && !!quem(x)?.aberto,
        mudou: mudar && { id: mudar.id, arma: mudar.arma }, tirou: tirar,
      };
      x = aplicarComando(x, { t: "mudarEstado", id: p.tokenId, mudar: { recarga } });
      if (tirar) x = aplicarComando(x, { t: "tirarEfeito", efeitoId: tirar.id });
      return mudar ? aplicarComando(x, { t: "mudarEfeito", efeitoId: mudar.id, mudar: { arma: carregada } }) : x;
    });
    if (!g.ok) return g;
    await espelharNasFichas(p.campaignId, g.antes, g.depois, { tokenId: p.tokenId, mudar: (c) => refazerRecarga(c, itens) ?? recarregar(c, inst.id, m, perfis)?.ficha ?? c });
    return { ok: true, dados: g.trilha, ...(ehFora(g.depois) ? { recibo: estadoDe(g.depois, p.tokenId).recarga } : {}) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao recarregar."));
  }
}

/** Devolve a munição, os PA e o Revestimento da última recarga, enquanto a pessoa não fez outra coisa. */
export async function desfazerRecargaAction(p: { campaignId: string; sceneId: string; tokenId: string; recibo?: ReciboDeRecarga | null }): Promise<Resultado> {
  try {
    const a = await abrir(p.campaignId, p.sceneId, p.tokenId);
    if (!a.ok) return a;
    let itens: ReciboDeRecarga["itens"] = [];
    const g = await gravarOuCalcular(p.sceneId, await trilhaOuLivre(p.sceneId, [p.tokenId]), (e) => {
      const recibo = ehFora(e) ? reciboDeJson(p.recibo) : estadoDe(e, p.tokenId).recarga;
      if (!recibo || !desfazerRecarga(a.ficha, recibo.itens)) return e;
      const { pa, abriu, mudou, tirou } = recibo;
      itens = recibo.itens;
      let x = aplicarComando(e, { t: "devolverAcao", id: p.tokenId, pa, fecha: abriu });
      x = aplicarComando(x, { t: "mudarEstado", id: p.tokenId, mudar: { recarga: null } });
      if (mudou) x = aplicarComando(x, { t: "mudarEfeito", efeitoId: mudou.id, mudar: { arma: mudou.arma } });
      return tirou ? aplicarComando(x, { t: "porEfeito", efeito: tirou }) : x;
    });
    if (!g.ok) return g;
    if (!itens.length) return nao("Esta recarga não dá mais para desfazer.");
    await espelharNasFichas(p.campaignId, g.antes, g.depois, { tokenId: p.tokenId, mudar: (c) => desfazerRecarga(c, itens) ?? c });
    return { ok: true, dados: g.trilha };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao desfazer a recarga."));
  }
}
