/**
 * Ruptura pela regra da RUPTURA 1.2 (cap. 18 "Sobrecarga e Ruptura").
 *
 * Alcançar o limite de Sobrecarga provoca uma Ruptura e cobra a Integridade
 * na hora (`receberSobrecarga`). O resto se consolida no fim da cena (o
 * jogador resolve quando quiser), se ainda houver Integridade:
 *   1. Mana máxima + 1d4 (`mana_bonus_ruptura`).
 *   2. Limite de Sobrecarga + 1, até 5 — vale no fim do próximo
 *      descanso longo (`sobrecarga_limite_bonus_pendente`).
 *   3. 1 Marca e 4. 1 Traço, escolhidos de listas do livro.
 * Integridade a 0 libera a Última Vontade, sem nenhum desses ganhos.
 *
 * Puro: recebe e devolve `Character`, sem I/O.
 */

import { getOverloadMaxPerDay } from "./overload";
import { getIntegrityBand, getRuptureManaBonus } from "./rupture";
import { marcaPorId } from "../rulesetV12/ruptura";
import type { Character, OverloadRulesPayload, RuptureResolvedEntry } from "./types";

export const LIMITE_SOBRECARGA_MAXIMO = 5;

/** Rupturas já resolvidas (a Ruptura especial de Ascensão fica fora: não conta para Integridade). */
export function rupturasSofridas(character: Pick<Character, "historico_ruptura">): number {
  return character.historico_ruptura?.length ?? 0;
}

/** Limite de Sobrecarga em vigor: o da regra (3) + 1 por Ruptura já valendo, até 5. */
export function limiteSobrecarga(
  character: Pick<Character, "sobrecarga_limite_bonus">,
  rules?: OverloadRulesPayload | null,
): number {
  const base = getOverloadMaxPerDay(rules);
  return Math.min(LIMITE_SOBRECARGA_MAXIMO, Math.max(base, base + (character.sobrecarga_limite_bonus ?? 0)));
}

export interface PreviaRuptura {
  numero: number;
  perda: number;
  integridadeAntes: number;
  integridadeDepois: number;
  faixaAntes: string;
  faixaDepois: string;
  /** A Integridade já foi descontada quando o limite foi alcançado. */
  cobrada: boolean;
  limiteAntes: number;
  limiteDepois: number;
  /** A perda leva a Integridade a 0: Última Vontade. */
  ultimaVontade: boolean;
}

/** O que a próxima Ruptura faria agora — usada pela aba antes de resolver. */
export function previaRuptura(character: Character, rules?: OverloadRulesPayload | null): PreviaRuptura {
  const numero = rupturasSofridas(character) + 1;
  const atual = character.recursos_atuais?.integridade ?? 0;
  const cobrada = character.ruptura_pendente ? character.ruptura_integridade : null;
  const integridadeAntes = cobrada?.antes ?? atual;
  const integridadeDepois = cobrada ? atual : Math.max(0, atual - numero);
  const limiteAntes = limiteSobrecarga(character, rules);
  const jaGanho = limiteAntes + (character.sobrecarga_limite_bonus_pendente ?? 0);
  return {
    numero,
    perda: numero,
    integridadeAntes,
    integridadeDepois,
    faixaAntes: getIntegrityBand(integridadeAntes).texto,
    faixaDepois: getIntegrityBand(integridadeDepois).texto,
    cobrada: !!cobrada,
    limiteAntes: Math.min(LIMITE_SOBRECARGA_MAXIMO, jaGanho),
    limiteDepois: Math.min(LIMITE_SOBRECARGA_MAXIMO, jaGanho + 1),
    ultimaVontade: integridadeDepois === 0,
  };
}

export interface EscolhaRuptura {
  marcaId: string;
  marcaMagia?: string;
  traco: { tipo: number; numero: number };
  /** 1d4 de Mana máxima já rolado nos dados da mesa. */
  manaRolado?: number;
}

export function resolverRupturaV12(
  character: Character,
  escolha: EscolhaRuptura,
  ctx: { nowIso: string; scene?: number; rules?: OverloadRulesPayload | null },
): { character: Character; previa: PreviaRuptura; manaBonus: number } | { erro: string } {
  if (character.ruptura_pendente !== true) return { erro: "Não há Ruptura para resolver." };
  const previa = previaRuptura(character, ctx.rules);
  if (previa.ultimaVontade) {
    // Sem consolidação: nada de Mana, limite, Marca ou Traço.
    return {
      previa,
      manaBonus: 0,
      character: {
        ...character,
        recursos_atuais: { ...character.recursos_atuais, integridade: 0 },
        ruptura_pendente: false,
        ruptura_nivel_pendente: 0,
        ruptura_integridade: null,
        ultima_vontade_pendente: true,
      },
    };
  }
  if (!escolha.marcaId) return { erro: "Escolha uma Marca." };
  const marca = marcaPorId(escolha.marcaId);
  if (!marca) return { erro: "Marca desconhecida." };
  const escolhasAnteriores = (character.historico_ruptura ?? []).filter((entrada) => entrada.marcaId === escolha.marcaId);
  if (escolhasAnteriores.length && !marca.repetivel) return { erro: "Essa Marca só pode ser escolhida uma vez." };
  if (marca.pedeMagia && !escolha.marcaMagia) return { erro: "Escolha uma magia para esta Marca." };
  if (marca.pedeMagia && escolhasAnteriores.some((entrada) => entrada.marcaMagia === escolha.marcaMagia)) {
    return { erro: "Escolha uma magia diferente para Manejo Intuitivo." };
  }
  if (!(escolha.traco.tipo >= 1 && escolha.traco.tipo <= 4 && escolha.traco.numero >= 1 && escolha.traco.numero <= 8)) {
    return { erro: "Escolha um Traço." };
  }
  const manaBonus = escolha.manaRolado ? escolha.manaRolado : getRuptureManaBonus();
  // O ponto que rompeu deixa de ser desfazível: a Ruptura se consolidou.
  const limite = limiteSobrecarga(character, ctx.rules);
  const manaAntes = character.mana_bonus_ruptura ?? 0;
  const ganhaLimite = previa.limiteDepois > previa.limiteAntes;
  const entrada: RuptureResolvedEntry = {
    id: crypto.randomUUID(),
    scene: ctx.scene ?? character.current_scene ?? 1,
    ruptureLevel: previa.numero,
    integridadeAntes: previa.integridadeAntes,
    integridadeDepois: previa.integridadeDepois,
    manaMaxBonusAntes: manaAntes,
    manaMaxBonusDepois: manaAntes + manaBonus,
    manaBonusAplicado: manaBonus,
    pendingChoiceId: "",
    ultimaVontadePendente: previa.ultimaVontade,
    resolvidoEm: ctx.nowIso,
    marcaId: escolha.marcaId,
    ...(escolha.marcaMagia ? { marcaMagia: escolha.marcaMagia } : {}),
    traco: { tipo: escolha.traco.tipo, numero: escolha.traco.numero },
  };
  return {
    previa,
    manaBonus,
    character: {
      ...character,
      recursos_atuais: { ...character.recursos_atuais, integridade: previa.integridadeDepois },
      mana_bonus_ruptura: manaAntes + manaBonus,
      sobrecarga_limite_bonus_pendente: (character.sobrecarga_limite_bonus_pendente ?? 0) + (ganhaLimite ? 1 : 0),
      ruptura_pendente: false,
      ruptura_nivel_pendente: 0,
      ruptura_integridade: null,
      perdas_sobrecarga: (character.perdas_sobrecarga ?? []).filter((p) => p.ponto !== limite),
      historico_ruptura: [...(character.historico_ruptura ?? []), entrada],
    },
  };
}

/** Descanso longo: o limite ganho nas Rupturas passa a valer. */
export function aplicarLimitePendente(character: Character): Character {
  const pendente = character.sobrecarga_limite_bonus_pendente ?? 0;
  if (pendente <= 0) return character;
  return {
    ...character,
    sobrecarga_limite_bonus: (character.sobrecarga_limite_bonus ?? 0) + pendente,
    sobrecarga_limite_bonus_pendente: 0,
  };
}

/**
 * Desfaz o último ponto do dia. Devolve a Integridade que ele cobrou; se era
 * o ponto que alcançou o limite, a Ruptura que ele provocou some junto.
 */
export function removerUltimoSurto(character: Character, limite: number): Character {
  const antes = character.sobrecarga_usada_dia ?? 0;
  if (antes <= 0) return character;
  const desfazRuptura = character.ruptura_pendente === true && character.ruptura_desde_descanso !== false && antes === limite;
  const cobrado = character.perdas_sobrecarga?.find((p) => p.ponto === antes);
  return {
    ...character,
    sobrecarga_usada_dia: antes - 1,
    ...(character.ultimo_surto?.valvula && character.ultimo_surto.indice === antes ? { valvula_de_escape_usada: false } : {}),
    ...(cobrado ? {
      recursos_atuais: { ...character.recursos_atuais, integridade: (character.recursos_atuais?.integridade ?? 0) + cobrado.perda },
      perdas_sobrecarga: character.perdas_sobrecarga!.filter((p) => p !== cobrado),
      ...(cobrado.ultimaVontade ? { ultima_vontade_pendente: false } : {}),
    } : {}),
    ...(desfazRuptura ? { ruptura_pendente: false, ruptura_nivel_pendente: 0, ruptura_integridade: null, ruptura_desde_descanso: false } : {}),
  };
}
