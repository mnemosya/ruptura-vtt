/**
 * Fichas de EXEMPLO dos protótipos. Nomes e números fictícios; os
 * Atributos (Corpo, Mente, Ânimo) e as Perícias são os do sistema
 * (`content/db_regras_personagem_normalizado_v1_4.json`), com valores
 * de 0 a 5. A Ilya repete o exemplo do cap. 13 (Corpo 2, Mobilidade 3).
 */

export type AtributoId = "corpo" | "mente" | "animo";

export interface Atributo { id: AtributoId; nome: string; valor: number }
export interface Pericia { id: string; nome: string; valor: number; atributo?: AtributoId }

export interface Personagem {
  id: string;
  nome: string;
  /** Usado pela bancada para testar quebra de layout. */
  nomeLongo: string;
  sigla: string;
  /** Magista rola o Dado Normal e o Dado de Sobrecarga, sempre. */
  magista: boolean;
  atributos: Atributo[];
  pericias: Pericia[];
}

const atributos = (corpo: number, mente: number, animo: number): Atributo[] => [
  { id: "corpo", nome: "Corpo", valor: corpo },
  { id: "mente", nome: "Mente", valor: mente },
  { id: "animo", nome: "Ânimo", valor: animo },
];

/** As 22 perícias do sistema (`schema_regras_personagem`), em ordem alfabética. */
const TODAS_PERICIAS: [string, string][] = [
  ["arcanismo", "Arcanismo"], ["artes", "Artes"], ["balistica", "Balística"], ["biologia", "Biologia"],
  ["carisma", "Carisma"], ["engenharia", "Engenharia"], ["furtividade", "Furtividade"], ["influencia", "Influência"],
  ["intimidacao", "Intimidação"], ["logica", "Lógica"], ["luta", "Luta"], ["medicina", "Medicina"],
  ["mobilidade", "Mobilidade"], ["percepcao", "Percepção"], ["precisao", "Precisão"], ["psicologia", "Psicologia"],
  ["reflexos", "Reflexos"], ["robotica", "Robótica"], ["sociedade", "Sociedade"], ["tecnomagia", "Tecnomagia"],
  ["vigor", "Vigor"], ["vontade", "Vontade"],
];

/** Toda ficha tem as 22 perícias; as que o personagem não treinou valem +0. */
const completas = (treinadas: Pericia[]): Pericia[] =>
  TODAS_PERICIAS.map(([id, nome]) => treinadas.find((p) => p.id === id) ?? { id, nome, valor: 0 });

export const PERSONAGENS: Personagem[] = [
  {
    id: "ilya",
    nome: "Ilya",
    nomeLongo: "Ilyana Varonskaya-Delacroix",
    sigla: "ILY",
    magista: true,
    atributos: atributos(2, 3, 1),
    pericias: completas([
      { id: "mobilidade", nome: "Mobilidade", valor: 3, atributo: "corpo" },
      { id: "furtividade", nome: "Furtividade", valor: 2, atributo: "corpo" },
      { id: "reflexos", nome: "Reflexos", valor: 2, atributo: "corpo" },
      { id: "arcanismo", nome: "Arcanismo", valor: 3, atributo: "mente" },
      { id: "tecnomagia", nome: "Tecnomagia", valor: 2, atributo: "mente" },
      { id: "percepcao", nome: "Percepção", valor: 1, atributo: "mente" },
      { id: "psicologia", nome: "Psicologia", valor: 1, atributo: "mente" },
      { id: "vontade", nome: "Vontade", valor: 2, atributo: "animo" },
      { id: "influencia", nome: "Influência", valor: 1, atributo: "mente" },
    ]),
  },
  {
    id: "doran",
    nome: "Doran",
    nomeLongo: "Doran Kellerman-Aszódy",
    sigla: "DOR",
    magista: false,
    atributos: atributos(3, 1, 2),
    pericias: completas([
      { id: "luta", nome: "Luta", valor: 3, atributo: "corpo" },
      { id: "balistica", nome: "Balística", valor: 2, atributo: "corpo" },
      { id: "vigor", nome: "Vigor", valor: 2, atributo: "corpo" },
      { id: "mobilidade", nome: "Mobilidade", valor: 1, atributo: "corpo" },
      { id: "intimidacao", nome: "Intimidação", valor: 2, atributo: "animo" },
      { id: "engenharia", nome: "Engenharia", valor: 1, atributo: "mente" },
      { id: "percepcao", nome: "Percepção", valor: 1, atributo: "mente" },
    ]),
  },
];
