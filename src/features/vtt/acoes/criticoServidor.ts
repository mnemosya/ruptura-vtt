import "server-only";

/**
 * O sucesso crítico no servidor: as condições com o seu prazo, os testes de
 * Vigor do Atordoamento e do Desarme, e a volta de tudo no Desfazer.
 */

import { normalizeCharacter } from "@/lib/character";
import { getConditionLevelCap } from "@/lib/character/conditionState";
import { getCharacterForCampaign } from "@/lib/character/storage";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import { TAMANHOS } from "@/lib/vtt/hex";
import { linhaParaTokenVtt, type TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import { RT } from "../combate/animacao/motor";
import { deMetros, emMetros } from "../combate/area";
import type { Conjuracao } from "../combate/conjuracao";
import { nivelNaFicha } from "../combate/criticoNaFicha";
import { CD_DO_CRITICO, COM_PRAZO, criticoDeJson, ondeCai, type Critico, type PropriedadeDeCritico } from "../combate/criticos";
import { naoSeDesarma } from "../combate/familias";
import { ATORDOAR, DESARMAR } from "../combate/magias";
import { aplicarComando, type EstadoTrilha } from "../combate/modelo";
import { mudancasDePrazo, type ItemSolto } from "../combate/prazos";
import type { Lutador } from "../combate/troca";
import { estadoDe, lutadorDe, modelo } from "./trocaServidor";
import { itemDisplayName, semArmaBase } from "@/lib/character/itemDisplayName";
import { gravar, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { comCondicao, condicao, mudarFichaDoToken, semCondicao, trazerDaFicha } from "./corpoServidor";

type P = Record<string, unknown>;
const texto = (p: P, k: string): string | null => (typeof p[k] === "string" && p[k] ? p[k] as string : null);
const lutador = (v: unknown): Lutador | null => (v && typeof (v as Lutador).tokenId === "string" ? v as Lutador : null);
/** Sem ficha não há o que listar: cai a arma que o token usa. */
export const ARMA_DO_TOKEN = "arma-do-token";

/** O que está na mão agora, armas e objetos. */
async function naMao(campaignId: string, alvo: Lutador, trilha: EstadoTrilha): Promise<{ id: string; nome: string }[]> {
  const caidas = estadoDe(trilha, alvo.tokenId).caidas;
  const registro = alvo.characterId ? await getCharacterForCampaign(campaignId, alvo.characterId) : null;
  if (!registro) return caidas.includes(ARMA_DO_TOKEN) ? [] : [{ id: ARMA_DO_TOKEN, nome: "Arma" }];
  return Promise.all((normalizeCharacter(registro.payload).inventario ?? []).filter((i) => i.estado === "empunhado" && !naoSeDesarma(i.itemSlug) && !caidas.includes(i.id)).map(async (i) => ({ id: i.id, nome: semArmaBase(itemDisplayName(i, (await modelo(i.itemSlug)) ?? undefined)) })));
}

/** Os testes de Vigor que este golpe pede, ainda sem gravar. `caiu`: quem perdeu os PV neste golpe não testa. */
export async function testesDoCritico(campaignId: string, p: P, propriedades: readonly PropriedadeDeCritico[], caiu: boolean): Promise<Conjuracao[]> {
  const faz = propriedades.filter((x) => x === "atordoamento" || x === "desarme"), sceneId = texto(p, "sceneId"), quem = lutador(p.alvoOriginal);
  if (!faz.length || !sceneId || !quem || caiu) return [];
  const daCena = tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(sceneId, [quem.tokenId], daCena)]);
  const alvo = tokens.find((t) => t.id === quem.tokenId), atacante = tokens.find((t) => t.id === texto(p, "actorTokenId"));
  if (!alvo || !atacante) return [];
  const de = lutadorDe(atacante), para = lutadorDe(alvo), itens = faz.includes("desarme") ? await naMao(campaignId, para, trilha) : [];
  return faz.filter((x) => x !== "desarme" || itens.length > 0).map((x): Conjuracao => ({
    id: crypto.randomUUID(), passo: 0, sceneId, rodada: trilha.rodada, tipo: "atingir", de, para, magia: x === "desarme" ? DESARMAR : ATORDOAR, escolha: 0, nivel: 1, vertente: 0, cd: CD_DO_CRITICO, esferas: null, arma: null, emObjeto: false,
    lugar: null, alvo: null, porta: null, protegido: false, metros: null, destino: null, origem: null, teste: "Vigor", testada: "Vigor", resposta: null, freio: 0, liberada: false, dados: [],
    custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null,
    golpe: { workflowId: texto(p, "workflowId") ?? "", grupoId: texto(p, "grupoId") ?? "" }, ...(x === "desarme" ? { itens, item: itens.length === 1 ? itens[0].id : null } : {}),
  }));
}
export const resumoDosTestes = (testes: readonly Conjuracao[]): Critico["testes"] => testes.map((c) => ({ id: c.id, faz: c.magia === DESARMAR ? "desarme" as const : "atordoamento" as const }));

/** O dano já valeu e as condições já estão na ficha: grava quem as causou e o prazo, e abre os testes. */
export async function concluirCritico(campaignId: string, p: P, critico: Critico, testes: readonly Conjuracao[], visibility: TableLogEntry["visibility"]): Promise<void> {
  const cena = texto(p, "sceneId"), por = texto(p, "actorTokenId"), quem = lutador(p.alvoOriginal)?.tokenId;
  if (!cena || !por || !quem) return;
  if (critico.condicoes.length) {
    try {
      await trazerDaFicha(campaignId, cena, quem);
      await gravar(cena, (e) => critico.condicoes.reduce((x, c) => aplicarComando(x, { t: "ferir", id: quem, por, condicao: c.slug, nova: c.antes === 0, ...(COM_PRAZO.includes(c.slug) ? { volta: c.antes } : {}) }), e));
    } catch (e) { console.error("[critico] a condição ficou sem dono ou prazo:", e); }
  }
  for (const c of testes) await addLog({ campaignId, characterId: c.de.characterId ?? undefined, type: "magia_passo", visibility, payload: { workflowId: c.id, conjuracao: c } });
}

/** Põe a condição exatamente neste nível; 0 tira. */
export async function porNoNivel(campaignId: string, tokenId: string, slug: string, nivel: number): Promise<void> {
  const r = await mudarFichaDoToken(campaignId, tokenId, (c) => (nivelNaFicha(c, slug) === nivel ? c : nivel > 0 ? comCondicao(c, slug, getConditionLevelCap(slug) ? nivel : null) : semCondicao(c, slug)));
  if (!r) await condicao(campaignId, tokenId, slug, nivel > 0);
}

/**
 * Desfazer (ou refazer) as condições do golpe. Só mexe no que continua como o
 * golpe deixou: o que alguém mudou depois fica.
 */
export async function voltarCondicoes(campaignId: string, p: P, sentido: "desfazer" | "refazer" = "desfazer"): Promise<void> {
  const critico = criticoDeJson(p.critico), cena = texto(p, "sceneId"), quem = lutador(p.alvoOriginal)?.tokenId;
  const mudaram = critico?.condicoes.filter((c) => c.antes !== c.depois) ?? [];
  if (!critico || !cena || !quem || !critico.condicoes.length) return;
  for (const c of mudaram) {
    const [de, para] = sentido === "desfazer" ? [c.depois, c.antes] : [c.antes, c.depois];
    const r = await mudarFichaDoToken(campaignId, quem, (f) => (nivelNaFicha(f, c.slug) !== de ? f : para > 0 ? comCondicao(f, c.slug, getConditionLevelCap(c.slug) ? para : null) : semCondicao(f, c.slug)));
    if (!r) await condicao(campaignId, quem, c.slug, para > 0);
  }
  await trazerDaFicha(campaignId, cena, quem);
}

/** Onde o item para no chão, ao lado de quem o perdeu. */
export async function itemNoChao(c: Conjuracao, item: { id: string; nome: string }): Promise<ItemSolto | null> {
  const linhas = await tokensDaCena(c.sceneId, [c.de.tokenId, c.para!.tokenId]);
  const [de, para] = [c.de.tokenId, c.para!.tokenId].map((id) => { const l = linhas.find((t) => t.id === id); return l ? linhaParaTokenVtt(l as unknown as Record<string, unknown>) : null; });
  if (!para) return null;
  const centro = (t: NonNullable<typeof para>) => ({ q: t.q + (t.offsetQ ?? 0), r: t.r + (t.offsetR ?? 0) }), alvo = centro(para);
  return { id: item.id, nome: item.nome, de: alvo, para: deMetros(ondeCai(emMetros(de ? centro(de) : alvo), emMetros(alvo), RT * TAMANHOS[para.tamanho].escala)) };
}

/** O turno que acabou (ou voltou) mexeu em condições com prazo: a ficha ou o token acompanha. */
export async function levarPrazos(campaignId: string, sceneId: string, antes: EstadoTrilha, depois: EstadoTrilha): Promise<TrilhaPersistida | null> {
  let trilha: TrilhaPersistida | null = null;
  const l = mudancasDePrazo(antes.participantes, depois.participantes);
  for (const id of new Set(l.map((x) => x.id))) {
    try {
      for (const x of l) if (x.id === id) await porNoNivel(campaignId, id, x.slug, x.nivel);
      const r = await trazerDaFicha(campaignId, sceneId, id);
      if (r.ok) trilha = r.trilha;
    } catch (e) { console.error("[critico] o prazo não chegou à ficha:", e); }
  }
  // A Gaiola acabou, e o que ela trouxe sai junto.
  for (const e of antes.efeitos) {
    const { em, traz } = e;
    if (!em || !traz || depois.efeitos.some((x) => x.em === em && x.traz === traz)) continue;
    const tirar = async () => { await condicao(campaignId, em, traz, false); return trazerDaFicha(campaignId, sceneId, em); };
    const r = await comoMesa(campaignId, sceneId, tirar).then((x) => x ?? tirar()).catch((erro: unknown) => { console.error("[magia] a condição não saiu:", erro); return null; });
    if (r?.ok) trilha = r.trilha;
  }
  return trilha;
}
