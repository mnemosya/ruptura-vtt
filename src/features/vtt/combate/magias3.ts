/**
 * As magias de nível 3 ou mais que têm cena no mapa. Puro. Custos, alcances e
 * efeitos são os dos capítulos Cognitiva e Sináptica.
 */

import type { Duracao, MagiaDoCombate } from "./magias";

const MINUTO: Duracao = { rodadas: 6 }, TRES: Duracao = { rodadas: 3 }, UMA: Duracao = { rodadas: 1 };
const fica = (texto: string): Duracao => ({ texto });
type Linha = Omit<MagiaDoCombate, "slug" | "vertente">;

const cognitiva: Record<string, Linha> = {
  grito_psiquico: {
    nome: "Grito Psíquico", pa: 2, mana: 5, alcance: 12, uso: "mapa", onde: "gente", minimo: 1, ate: 3, varios: true, teste: "Vontade", golpe: { dado: "1d6", tipo: "psíquico", sucesso: "metade" },
    semReacao: "turno", encerra: true, efeito: "Um grito toma a mente de quem você escolheu",
  },
  assombrar: { nome: "Assombrar", pa: 2, mana: 4, alcance: 12, uso: "alvo", teste: "Vontade", golpe: { dado: "1d4", tipo: "psíquico", sucesso: "metade" }, resumo: "1d4 + {n} psíquico, e uma sombra o persegue", sofre: "fica assombrado", dura: TRES },
  gaiola_de_pesadelos: { nome: "Gaiola de Pesadelos", pa: 3, mana: 5, alcance: 12, uso: "alvo", teste: "Vontade", repete: true, traz: "atordoado", resumo: "Atordoado por 1 rodada", sofre: "fica Atordoado", dura: UMA },
  manada: {
    nome: "Manada", pa: 3, mana: 4, alcance: 15, uso: "mapa", onde: "gente", minimo: 1, ate: 3, varios: true, fonte: true, teste: "Vontade", repete: true, dura: TRES, efeito: "O impulso toma quem você escolheu",
    escolhas: [{ nome: "Medo", texto: "Chegar mais perto da fonte custa +1 PA e causa 1d4 + {n} psíquico" }, { nome: "Atração", texto: "O primeiro PA é para chegar perto da fonte. Sair do lado dela custa +1 PA e causa 1d4 + {n} psíquico" }],
    sofre: ["teme", "é atraído por"],
  },
  veu: { nome: "Véu", pa: 2, mana: 4, alcance: 10, uso: "mapa", onde: "gente", minimo: 1, ate: 3, efeito: "+2 contra magia cognitiva e coerção, e Resistente a dano psíquico", dura: fica("10 minutos") },
  nublar: { nome: "Nublar", pa: 3, mana: 7, alcance: 0, uso: "mapa", onde: "gente", minimo: 1, ate: 12, raio: 3, segue: true, unica: true, observa: true, teste: "Lógica", rotulo: "Nublar", efeito: "Quem está protegido some da atenção dos outros", sofre: "ignora quem está protegido", dura: fica("30 minutos") },
  comando: { nome: "Comando", pa: 3, mana: 7, alcance: 12, uso: "mapa", onde: "gente", minimo: 1, ate: 3, varios: true, teste: "Vontade", diga: "Diga a ordem de cada um: um verbo e um complemento.", efeito: "A ordem entra na mente de quem você escolheu", sofre: "cumpre a ordem com até 3 PA", dura: { rodadas: 0, ateAgir: true } },
  marionete: { nome: "Marionete", pa: 3, mana: 15, alcance: 20, uso: "alvo", teste: "Vontade", repete: true, resumo: "Você decide o turno do alvo", sofre: "passa a agir por você", dura: MINUTO },
};

const sinaptica: Record<string, Linha> = {
  blackout: { nome: "Blackout", pa: 2, mana: 6, alcance: 20, uso: "mapa", onde: "area", raio: 15, atravessa: true, rotulo: "Blackout", efeito: "Nenhum sinal entra, sai ou circula na área", dura: MINUTO },
  redline: { nome: "Redline", pa: 2, mana: 6, alcance: 10, uso: "apoio", diga: "Só em uma máquina com PA próprios.", resumo: "+1 PA por rodada, e 1d6 nos PD ao terminar", efeito: "+1 PA por rodada", dura: TRES },
  usurpacao: { nome: "Usurpação", pa: 0, mana: 6, alcance: 15, uso: "reacao", sempreTesta: true, escolhas: [{ nome: "Redirecionar", texto: "A ação vai para outro alvo" }, { nome: "Substituir", texto: "A máquina faz outra ação de custo igual ou menor" }], resumo: "A máquina obedece a você nesta ação", efeito: "A ação muda de alvo", falha: "A máquina aguentou" },
  laplace: { nome: "Laplace", pa: 2, mana: 9, alcance: 0, uso: "mapa", onde: "nada", emSi: true, unica: true, efeito: "+1 em ataque e defesa, e uma Reação antecipada por rodada", dura: TRES },
};

export const NIVEL_3 = { cognitiva, sinaptica };
