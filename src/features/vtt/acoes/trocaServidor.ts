import "server-only";

/** O que o ataque e a conjuração dividem no servidor: quem pede, fichas, Reações e defesas. */

import { fetchControlledCharacterIdsStrict } from "@/lib/campaign/session";
import { getEquippedDefenseProfile, normalizeCharacter, normalizeItemContent, type Character, type ItemContent } from "@/lib/character";
import { CONTAM_COMO_INCONSCIENTE } from "@/lib/character/collapse";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "@/lib/character/storage";
import { getItem } from "@/lib/content";
import { armaduraDe, armaduraNoRegistro, type ArmaduraNoRegistro } from "@/lib/vtt/armadura";
import { carregarTrilha } from "@/lib/vtt/sceneStorage";
import { ESTADO_LIMPO, ajustesDeQuemDefende, semLutar, type EstadoDoCorpo } from "../combate/estado";
import type { Efeito } from "../combate/efeitos";
import { reacoesRestantes, type EstadoTrilha } from "../combate/modelo";
import { ehMagista } from "../combate/arsenal";
import { armaDoArsenal } from "../combate/noAtaque";
import { trilhaDeJson } from "../combate/serializacao";
import { DISPARO_VELADO } from "../combate/familias";
import { defesasPossiveis, resistir, type ArmaUsada, type Lutador, type OpcaoDeDefesa } from "../combate/troca";
import type { P } from "../painel/acoes/ataqueComum";
import { exigirAcessoPainel } from "../painel/acoes/comum";
import { regras, tokensDaCena, type LinhaToken } from "./combateServidor";
import { limiteSobrecarga } from "@/lib/character/rupturaV12";
import { cobrarSobrecarga, d4DoProximoPonto, type CobrancaDeSobrecarga } from "@/lib/character/sobrecargaCobranca";
import { seguirSem } from "@/lib/logger";

export interface Quem { narrador: boolean; meus: ReadonlySet<string> }
export async function quemPede(campaignId: string): Promise<{ ok: true; quem: Quem } | { ok: false; erro: string }> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return v;
  const narrador = v.acesso.role === "narrator";
  return { ok: true, quem: { narrador, meus: new Set(narrador ? [] : await fetchControlledCharacterIdsStrict(campaignId)) } };
}
export const manda = (q: Quem, characterId: string | null | undefined) => q.narrador || (!!characterId && q.meus.has(characterId));

export const lutadorDe = (t: LinhaToken, characterId = t.character_id): Lutador => ({ tokenId: t.id, characterId, nome: t.nome, pn: t.lado !== "pj" });
/** O jogador não vê de quem é a ficha do adversário, e o registro dele sai sem ela. Quem pode ver completa ao ler. */
export async function comFichas(sceneId: string, lutadores: readonly (Lutador | null)[]): Promise<(l: Lutador) => Lutador> {
  if (!lutadores.some((l) => l && !l.characterId)) return (l) => l;
  const donos = new Map((await tokensDaCena(sceneId)).map((t) => [t.id, t.character_id]));
  return (l) => (l.characterId ? l : { ...l, characterId: donos.get(l.tokenId) ?? null });
}
export const modelo = async (slug: string): Promise<ItemContent | null> => {
  const d = await getItem(slug);
  return d ? normalizeItemContent(d.payload as P) : null;
};
/** O que o registro guarda da arma. Sem modo escolhido, vale o primeiro dela. */
export const armaUsada = (i: ItemContent, modo?: string | null): ArmaUsada =>
  ({ slug: i.slug, subtipo: i.subtipo ?? null, modo: (i.modosAtaque?.find((m) => m.id === modo) ?? i.modosAtaque?.[0])?.id ?? null, propriedades: i.propertySlugs });
export const trilhaDaCena = async (sceneId: string): Promise<EstadoTrilha | null> => trilhaDeJson((await carregarTrilha(sceneId))?.estado);

/** Muda a ficha sobre a versão de agora. */
export async function mudarFicha(campaignId: string, characterId: string, mudar: (c: Character) => Character): Promise<void> {
  const r = await getCharacterForCampaign(campaignId, characterId);
  if (r) await updateCharacterSheetPayload(characterId, mudar(normalizeCharacter(r.payload)));
}

/** Trocar pelo Dado de Sobrecarga custa 1 ponto. `gravar` só depois da trava; sem os d4 que o limite pede, diz quantos faltam. */
export async function cobrarODado(campaignId: string, characterId: string, d4?: number[]): Promise<{ ok: true; cobranca: CobrancaDeSobrecarga; gravar: () => Promise<unknown> } | { ok: false; erro: string; precisaD4?: number }> {
  const [registro, r] = await Promise.all([getCharacterForCampaign(campaignId, characterId), regras()]);
  if (!registro) return { ok: false, erro: "Personagem indisponível." };
  const c = normalizeCharacter(registro.payload), limite = limiteSobrecarga(c, r?.sobrecarga), precisaD4 = d4DoProximoPonto(c, limite);
  if (precisaD4 && !d4) return { ok: false, erro: "Role os dados de Integridade.", precisaD4 };
  const { character, cobranca } = cobrarSobrecarga(c, limite, d4);
  return { ok: true, cobranca, gravar: () => updateCharacterSheetPayload(characterId, character) };
}

/** O que a faixa mostra em "Onde acertou": do PN, só onde há armadura. Quem grava a defesa lê a ficha do alvo. */
export async function armaduraDoAlvo(campaignId: string, characterId: string | null | undefined, pn: boolean): Promise<ArmaduraNoRegistro | null> {
  const registro = characterId ? await getCharacterForCampaign(campaignId, characterId).catch(seguirSem("trocaServidor.getCharacterForCampaign", null)) : null;
  if (!registro) return null;
  const c = normalizeCharacter(registro.payload), slugs = [...new Set((c.inventario ?? []).filter((i) => i.equipadoDefensivo).map((i) => i.itemSlug))];
  const itens = (await Promise.all(slugs.map(modelo))).filter((i): i is ItemContent => !!i);
  return armaduraNoRegistro(armaduraDe(c, itens), pn);
}

/** O que cada um carrega no combate. Quem não está na trilha não carrega nada. */
export const estadoDe = (trilha: EstadoTrilha | null, tokenId: string): EstadoDoCorpo => trilha?.participantes.find((x) => x.id === tokenId)?.estado ?? ESTADO_LIMPO;

/** Condições, Postura e o que foi guardado entram junto de Atributo e Perícia. */
const comEstado = (l: OpcaoDeDefesa[], x?: { estado: EstadoDoCorpo; contra: string; rodada: number; velado?: boolean; laplace?: boolean; resiste?: boolean }): OpcaoDeDefesa[] => (!x ? l : l.map((o) => {
  const mais = [...(x.velado ? [DISPARO_VELADO] : []), ...(x.laplace && !x.resiste ? [{ nome: "Laplace", valor: 1 }] : []), ...ajustesDeQuemDefende(x.estado, { pericia: o.nome ? (o.parcelas.some((q) => q.nome === "Mobilidade") ? "mobilidade" : "vigor") : o.tipo === "aparar" ? "luta" : "reflexos", contra: x.contra, rodada: x.rodada })];
  return { ...o, parcelas: [...o.parcelas, ...mais], bonus: o.bonus + mais.reduce((s, a) => s + a.valor, 0) };
}));

/** `feito`: o que o Arsenal pôs na mão dele. */
export interface QuemDefende { /** O virote não se vê chegar. */ velado?: boolean; estado: EstadoDoCorpo; contra: string; rodada: number; feito?: Efeito | null; /** Contra o que é de área e só se resiste. */ resiste?: boolean; /** Vê o golpe um instante antes. */ laplace?: boolean }
/** Com que este token pode se defender. Sem ficha, só Esquivar, sem somar nada. */
export async function defesasDoToken(campaignId: string, characterId: string | null, incapaz: boolean, corpoACorpo: boolean, corpo?: QuemDefende): Promise<OpcaoDeDefesa[]> {
  return (await comQueSeDefende(campaignId, characterId, incapaz, corpoACorpo, corpo)).opcoes;
}
/** `escudo`: a cobertura que o próprio escudo dá (cap. 14). */
export async function comQueSeDefende(campaignId: string, characterId: string | null, incapaz: boolean, corpoACorpo: boolean, corpo?: QuemDefende): Promise<{ opcoes: OpcaoDeDefesa[]; escudo: 0 | 1 | 2; /** Rola também o Dado de Sobrecarga. */ magista: boolean }> {
  const registro = characterId ? await getCharacterForCampaign(campaignId, characterId) : null, magista = !!registro && ehMagista(normalizeCharacter(registro.payload));
  if (corpo?.resiste) {
    const f = registro && normalizeCharacter(registro.payload), n = (v: unknown) => Math.trunc(Number(v ?? 0));
    return { magista, escudo: 0, opcoes: comEstado(resistir({ corpo: n(f?.atributos.corpo), vigor: n(f?.pericias.vigor), mobilidade: n(f?.pericias.mobilidade), incapaz }), corpo) };
  }
  if (!registro) return { opcoes: comEstado(defesasPossiveis({ corpo: 0, reflexos: 0, luta: 0, pdDoEscudo: 0, armaDeAparar: false, incapaz }, corpoACorpo), corpo), escudo: 0, magista };
  // O que está no chão não defende ninguém.
  const ficha = normalizeCharacter(registro.payload), caidas = corpo?.estado.caidas ?? [], c = caidas.length ? { ...ficha, inventario: (ficha.inventario ?? []).filter((i) => !caidas.includes(i.id)) } : ficha;
  const usados = (c.inventario ?? []).filter((i) => i.equipadoDefensivo || i.estado === "empunhado");
  const itens = (await Promise.all([...new Set(usados.map((i) => i.itemSlug))].map(modelo))).filter((i): i is ItemContent => !!i);
  const naMao = new Set(usados.filter((i) => i.estado === "empunhado").map((i) => i.itemSlug));
  const { escudo } = getEquippedDefenseProfile(c, itens), pd = escudo?.pdAtual ?? 0;
  const materia = corpo?.feito ?? null, escudoDeMateria = materia?.escolha === 6 && (materia.pd ?? 0) > 0;
  const deAparar = itens.find((i) => naMao.has(i.slug) && i.propertySlugs.includes("aparar"));
  return { magista, escudo: pd < 1 ? (escudoDeMateria ? 1 : 0) : /pesad/i.test(escudo!.item.subtipo ?? "") ? 2 : 1, opcoes: comEstado(defesasPossiveis({
    corpo: Math.trunc(c.atributos.corpo ?? 0), reflexos: Math.trunc(c.pericias.reflexos ?? 0), luta: Math.trunc(c.pericias.luta ?? 0),
    pdDoEscudo: pd,
    armaDeAparar: !!deAparar || !!armaDoArsenal(materia)?.aparar, aparaCom: deAparar ? armaUsada(deAparar) : null, incapaz,
  }, corpoACorpo), corpo) };
}
export const estaIncapaz = (t: LinhaToken | undefined, trilha: EstadoTrilha | null) =>
  !!t?.condicoes?.some((c) => CONTAM_COMO_INCONSCIENTE.includes(c)) || (!!trilha && !!t && semLutar(estadoDe(trilha, t.id)) !== null) || !!trilha?.participantes.find((p) => p.id === t?.id)?.incapaz;

/** Quem não está na trilha não conta Reações. */
export function reacoesDe(trilha: EstadoTrilha | null, tokenId: string): number {
  const p = trilha?.participantes.find((x) => x.id === tokenId);
  return p ? reacoesRestantes(p) : 1;
}
