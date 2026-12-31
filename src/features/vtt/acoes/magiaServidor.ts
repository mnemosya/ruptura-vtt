import "server-only";

/** Mana, PA e Reação de quem conjura: o que as conjurações e as Reações mágicas dividem. */

import { type Escolha, pedirEscolha } from "../combate/dadoDeSobrecarga";
import { getVertenteLevel, isSpellLearned, normalizeCharacter, type Character } from "@/lib/character";
import { getCharacterForCampaign } from "@/lib/character/storage";
import type { CustoDaMagia } from "../combate/conjuracao";
import { magiaDoCombate } from "../combate/magias";
import { auraPerdida } from "../combate/mente";
import { aplicarComando, cicloUsado, type ComandoCombate, type EstadoTrilha } from "../combate/modelo";
import type { Lutador } from "../combate/troca";
import { distanciaTokens } from "../painel/acoes/distanciaTokens";
import { espelharNasFichas, gravarNaCena, recursosDaFicha, regras, tokensDaCena } from "./combateServidor";
import { lutadorDe, manda, mudarFicha, reacoesDe, trilhaDaCena, type Quem } from "./trocaServidor";

const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });

export function tirarMana(c: Character, mana: number, manaMax: number): { ficha: Character; mana: number; temporaria: number } | null {
  const r = c.recursos_atuais, tem = r?.mana ?? manaMax, extra = r?.mana_temporaria ?? 0;
  if (mana > tem + extra) return null;
  const temporaria = Math.min(extra, mana), normal = mana - temporaria;
  return { mana: normal, temporaria, ficha: { ...c, recursos_atuais: { ...r, mana: tem - normal, mana_temporaria: extra - temporaria } as Character["recursos_atuais"] } };
}
export const porMana = (c: Character, mana: number, temporaria: number): Character =>
  ({ ...c, recursos_atuais: { ...c.recursos_atuais, mana: (c.recursos_atuais?.mana ?? 0) + mana, mana_temporaria: (c.recursos_atuais?.mana_temporaria ?? 0) + temporaria } as Character["recursos_atuais"] });

/** Cobra de quem conjura: PA ou Reação na trilha, Mana na ficha. Sem combate, só a Mana. `junto` entra na mesma gravação da trilha, e `naFicha` na da ficha. */
export async function cobrar(campaignId: string, sceneId: string, de: Lutador, preco: { pa: number; mana: number; reacao: boolean }, junto?: (e: EstadoTrilha) => EstadoTrilha, naFicha?: (c: Character) => Character) {
  const [registro, r] = await Promise.all([getCharacterForCampaign(campaignId, de.characterId!), regras()]);
  if (!registro) return nao("Você não controla este personagem.");
  const max = recursosDaFicha(registro.payload, r).derived.mana_max;
  const gasto = tirarMana(normalizeCharacter(registro.payload), preco.mana, max);
  if (!gasto) return nao("Mana insuficiente.");
  const comando: ComandoCombate = preco.reacao ? { t: "reagir", id: de.tokenId } : { t: "acao", id: de.tokenId, pa: preco.pa };
  const g = await gravarNaCena(sceneId, [de.tokenId], (e) => { const x = aplicarComando(e, comando); return junto ? junto(x) : x; });
  if (!g.ok) return g;
  const antes = g.antes.participantes.find((p) => p.id === de.tokenId), depois = g.depois.participantes.find((p) => p.id === de.tokenId);
  const mudar = (c: Character) => { const x = tirarMana(c, preco.mana, max)?.ficha ?? c; return naFicha ? naFicha(x) : x; }, muda = !!preco.mana || !!naFicha;
  if (antes) await espelharNasFichas(campaignId, g.antes, g.depois, muda ? { tokenId: de.tokenId, mudar } : undefined);
  else if (muda) await mudarFicha(campaignId, de.characterId!, mudar);
  const ciclo = preco.reacao ? null : cicloUsado(g.antes, g.depois, de.tokenId), aura = auraPerdida(g.antes, g.depois, de.tokenId);
  return {
    ok: true as const, trilha: g.depois,
    custo: { ...(ciclo ? { ciclo } : {}), ...(aura ? { aura } : {}), pa: preco.reacao ? 0 : (depois?.paGasto ?? 0) - (antes?.paGasto ?? 0), abriu: !preco.reacao && !!antes && !antes.aberto && !!depois?.aberto, mana: gasto.mana, temporaria: gasto.temporaria, reacao: preco.reacao },
  };
}

/** Confere e cobra uma magia de Reação na vez de outra pessoa. */
export async function reagirCom(campaignId: string, q: Quem, sceneId: string, tokenId: string, perto: string, slug: string, /** Roda depois de conferir tudo e antes de cobrar: `false` = outra pessoa chegou primeiro. */ trava?: { /** O Dado de Sobrecarga muda o teste: quem testa escolhe antes. */ escolher?: (ficha: Character, eu: { tokenId: string; nome: string }, vertente: number) => Escolha | null; pegar: () => Promise<boolean>; erro: string }): Promise<{ ok: true; ficha: Character; nome: string; vertente: number; por: Lutador; custo: CustoDaMagia } | { ok: false; erro: string; escolha?: Escolha }> {
  const m = magiaDoCombate(slug)!, [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaDaCena(sceneId)]), t = tokens.find((x) => x.id === tokenId);
  if (!t?.character_id || !manda(q, t.character_id)) return nao("Você não controla este personagem.");
  const registro = await getCharacterForCampaign(campaignId, t.character_id), ficha = registro ? normalizeCharacter(registro.payload) : null;
  if (!ficha || !isSpellLearned(ficha, slug)) return nao(`${t.nome} não conhece ${m.nome}.`);
  if (reacoesDe(trilha, t.id) < 1) return nao(`${t.nome} não tem Reação.`);
  if (t.id !== perto) { const d = await distanciaTokens(sceneId, t.id, perto); if (d !== null && d > m.alcance) return nao(`Fora do alcance (${m.alcance} m).`); }
  if (trava) {
    if (!tirarMana(ficha, m.mana, recursosDaFicha(registro!.payload, await regras()).derived.mana_max)) return nao("Mana insuficiente.");
    const e = trava.escolher?.(ficha, { tokenId: t.id, nome: t.nome }, getVertenteLevel(ficha, m.vertente) ?? 1);
    if (e) return pedirEscolha(e);
    if (!(await trava.pegar())) return nao(trava.erro);
  }
  const pago = await cobrar(campaignId, sceneId, lutadorDe(t), { pa: 0, mana: m.mana, reacao: true });
  return pago.ok ? { ok: true, ficha, nome: t.nome, vertente: getVertenteLevel(ficha, m.vertente) ?? 1, por: lutadorDe(t), custo: pago.custo } : pago;
}
