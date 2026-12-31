/**
 * O balão de cada condição: o que ela faz no nível atual e como sai.
 * Fonte: capítulo 15. CONDIÇÕES (1.5). Vale para o token de qualquer
 * pessoa, então o texto não fala com "você".
 */

import type { CondicaoSlug } from "../dados/cenaDemo";
import { CD_DO_VENENO, dadoDoFim } from "./estado";

export interface TextoDaCondicao { faz: string; sai?: string }

/** O nível máximo das condições que têm nível. */
export const NIVEIS_DA_CONDICAO: Partial<Record<CondicaoSlug, number>> = { contundido: 2, envenenado: 3, lento: 2, ofuscado: 2, queimando: 3, sangrando: 3 };

const SEM_AGIR = "Não age nem usa Reações.";
const PELO_ESCAPAR = "Sai com Escapar (2 PA).";
const PELA_AREA = "Sai ao deixar a área.";

const TEXTOS: Record<CondicaoSlug, (nivel: number) => TextoDaCondicao> = {
  agarrado: () => ({ faz: "Não sai do lugar. –1 nos ataques e nas defesas.", sai: PELO_ESCAPAR }),
  atordoado: () => ({ faz: SEM_AGIR }),
  caido: () => ({ faz: "Metade do deslocamento e –1 nos ataques. Quem ataca este alvo tem +1.", sai: "Sai com Levantar (1 PA)." }),
  cego: () => ({ faz: "Falha nos testes que dependem da visão. –2 nos ataques e nas defesas. Quem ataca este alvo tem +2." }),
  contundido: (n) => ({ faz: `–${n} em Luta, Mobilidade e Reflexos.${n > 1 ? " Se receber de novo, fratura um dos membros atingidos." : ""}`, sai: "Recuperar PV tira 1 nível." }),
  delirando: () => ({ faz: `${SEM_AGIR} No próprio turno, afasta-se do que toma por ameaça. Magias e efeitos o tratam como Inconsciente.`, sai: "Sai ao recuperar 1 PE." }),
  envenenado: (n) => ({ faz: `1 PA a menos. No fim da rodada, testa Corpo + Vigor contra CD ${CD_DO_VENENO}. Se falhar, sofre 1d${dadoDoFim("envenenado", n)} de dano tóxico, que ignora MIT.`, sai: "Sai com o Antídoto certo." }),
  imobilizado: () => ({ faz: "Não sai do lugar, não ataca e não se defende. Só conjura se a canalização da Vertente permitir.", sai: PELO_ESCAPAR }),
  inconsciente: () => ({ faz: `${SEM_AGIR} Está no chão: quem ataca este alvo tem +1.` }),
  insaturado: () => ({ faz: "Magias custam 1 Mana a mais. Depois de 1 rodada na área, testa Corpo + Vigor contra CD 9. Se falhar, fica com Lento 1.", sai: PELA_AREA }),
  lento: (n) => ({ faz: n > 1 ? "Não sai do lugar. –2 em Mobilidade e Reflexos. Ainda pode atacar e se defender." : "Metade do deslocamento. –1 em Mobilidade e Reflexos." }),
  morrendo: () => ({ faz: `${SEM_AGIR} Está consciente e, no próprio turno, pode se arrastar até 3 m ou se fingir de morto. Magias e efeitos o tratam como Inconsciente.`, sai: "Sai ao recuperar 1 PV." }),
  ofuscado: (n) => ({ faz: `–${n} no que depende da visão, incluindo ataques e defesas.${n > 1 ? " Se receber de novo, fica Cego até o fim do próximo turno." : ""}` }),
  queimando: (n) => ({ faz: `No fim da rodada, sofre 1d${dadoDoFim("queimando", n)} de dano ígneo. A MIT da Região atingida reduz.`, sai: "Interagir (1 PA) tira 1 nível, também por quem está ao lado. Mergulhar na água apaga tudo." }),
  sangrando: (n) => ({ faz: `No fim da rodada, sofre 1d${dadoDoFim("sangrando", n)} de dano físico, que ignora MIT.${n < 3 ? " A partir da rodada seguinte, também piora 1 nível." : ""}`, sai: `${n < 3 ? "Interagir (1 PA) impede a piora na rodada, também por quem está ao lado. " : ""}Recuperar PV tira 1 nível. Selante Hemostático encerra.` }),
  saturado: () => ({ faz: "Magias custam 1 Mana a menos, até o mínimo de 1. Ficar na área pode deixar Envenenado.", sai: PELA_AREA }),
  sufocando: () => ({ faz: "1 PA a menos e –1 nos testes de Corpo. No fim da rodada, testa Corpo + Vigor contra CD 8, que sobe 1 a cada teste. Se falhar, fica Inconsciente. Se já estava, morre.", sai: "Sai ao voltar a respirar." }),
  surdo: () => ({ faz: "Não ouve. Falha nos testes que dependem da audição." }),
};

/** `null` = condição que este código não conhece. */
export const textoDaCondicao = (slug: string, nivel: number): TextoDaCondicao | null => TEXTOS[slug as CondicaoSlug]?.(Math.max(1, nivel)) ?? null;
