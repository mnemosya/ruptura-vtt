/**
 * As 47 magias de nível 1 que o combate sabe conduzir; as de nível 2 estão em `magias2`. Puro: o que cada
 * uma pede, o que a mesa lê e quanto dura. Custos, alcances e efeitos são
 * os dos capítulos das Vertentes; Âncora, Fôlego e Mergulho são da Trama.
 *
 * Nos textos, `{n}` é o nível da Vertente e `{cd}` a CD de quem conjura.
 */

import { NO_ARSENAL, SORVER, VERTENTE_DO_ARSENAL } from "./arsenalNoMapa";
import { NIVEL_2 } from "./magias2";
import { NIVEL_3 } from "./magias3";

/** Como o alvo se opõe. Em Resistir, o narrador indica Vigor ou Mobilidade. */
export type TesteDoAlvo = "Resistir" | "Lógica" | "Vontade" | "Esquivar" | "Vigor" | "Reflexos";
export interface Escolha {
  nome: string;
  texto?: string;
  /** Quando a magia vai para uma superfície ou objeto, e não para uma pessoa. */
  noObjeto?: string;
  /** Num objeto que não é arma, quando o texto da superfície não serve. */
  noItem?: string;
}
/** Uma linha da tabela de níveis. `alcance` e `mana` valem no lugar dos da magia. */
export interface NivelDaMagia {
  mana: number;
  alcance: number;
  carga?: string;
  metros?: number;
  raio?: number;
  parede?: readonly [number, number];
  domo?: number;
  pd?: number;
}
export type Duracao = { rodadas: number; /** Até o fim da rodada em que o alvo agir. */ ateAgir?: true } | { texto: string };
/** Onde se clica: numa área, num ponto, em ninguém… */
export type OndeNoMapa = "area" | "ponto" | "aura" | "dispositivo" | "sonda" | "porta" | "dois" | "gente" | "nada";

export interface MagiaDoCombate {
  slug: string;
  nome: string;
  vertente: string;
  pa: number;
  mana: number;
  /** Em metros; 1 = Toque, 0 = Pessoal. */
  alcance: number;
  /** `alvo` = pode ser contra a vontade; `apoio` = quem recebe aceita; `mapa` = em objeto, lugar ou em si. */
  uso: "alvo" | "apoio" | "mapa" | "movimento" | "reacao";
  onde?: OndeNoMapa;
  raio?: number;
  /** Lado do quadrado. */
  lado?: number;
  niveis?: readonly NivelDaMagia[];
  teste?: TesteDoAlvo;
  escolhas?: readonly Escolha[];
  /** O nome da escolha, quando não é "Efeito". */
  rotulo?: string;
  /** Debaixo do nome, na lista do cartão. */
  resumo?: string;
  /** O resultado, por escolha ou um só. */
  efeito?: string | readonly string[];
  /** "Vigia" + isto, quando o alvo falha. */
  sofre?: string | readonly string[];
  /** O que o narrador conta antes de liberar. */
  conte?: string | readonly string[];
  /** O que se diz em voz alta. */
  diga?: string;
  dura?: Duracao;
  /** O mesmo feitiço em algo que não é uma pessoa: botão, o que o narrador conta, resultado. */
  noObjeto?: { nome: string; conte?: string; efeito: string };
  /** A escolha também aparece quando a magia vai para o objeto. */
  escolhaNoObjeto?: true;
  /** O que testa quem pisa na área, por escolha. */
  pisar?: readonly (("Esquivar" | "Mobilidade" | "Resistir" | "Vigor" | "Reflexos") | null)[];
  /** O alvo pode repetir o teste; `"Vigor"` quando não é o mesmo da conjuração. */
  repete?: true | "Vigor";
  /** O sensor pode estar protegido. */
  sensor?: true;
  /** Fica em quem conjura. */
  emSi?: true;
  /** Só um aliado aceita sem testar. */
  dano?: string;
  /** De que é o `dano`; o `golpe` já traz o seu. */
  tipoDoDano?: TipoDeDano;
  cura?: string;
  /** Uma por conjurador: a nova encerra a anterior. */
  unica?: true;
  // ── Nível 2 ──
  /** Dano mais o nível na Vertente; `sucesso` é o que sobra para quem passa no teste. */
  golpe?: { dado: string; tipo: TipoDeDano; /** Um segundo tipo no mesmo golpe. */ mais?: { dado: string; tipo: TipoDeDano }; sucesso: "metade" | "nada" };
  /** O que o alvo ganha ao falhar; `critica`: só com margem de 7 ou mais. */
  condicao?: { slug: string; nivel?: number; critica?: true; /** Até o fim do próximo turno de quem sofreu. */ prazo?: true };
  /** Dano no começo de cada rodada. */
  porRodada?: { dado: string; tipo: TipoDeDano };
  /** Todos na área testam, um a um. */
  todos?: true;
  menosEu?: true;
  /** Contorna as quinas e passa por portas abertas. */
  espalha?: true;
  /** Paredes não seguram. */
  atravessa?: true;
  /** A área anda com quem conjurou. */
  segue?: true;
  /** Também pode ficar em volta de quem conjura. */
  emVolta?: true;
  /** Comprimento do cone, em metros. */
  cone?: number;
  /** Linha de 1 m de largura que sai de quem usa, com este comprimento em metros. */
  linha?: number;
  /** Por escolha: raio, comprimento da parede e PD do que fica no mapa. 0 = não é o caso. */
  raios?: readonly number[];
  muro?: readonly number[];
  pd?: readonly number[];
  empurra?: number;
  metros?: number;
  /** Condição de quem está dentro, por escolha: sai junto com a pessoa. */
  enquantoDentro?: readonly string[];
  /** O que a magia guarda em quem recebe: PV, PD, doses. */
  reserva?: { n: number; nome: string };
  quantidade?: { nome: string; de: "pv" | "mana"; max?: number };
  recupera?: { dado: string; o: string };
  soOutro?: true;
  /** Custa 1 Reação, mesmo escolhida pela lista. */
  reacao?: true;
  /** Vale sem teste, mesmo em quem é do outro lado. */
  semTeste?: true;
  /** Escolhe de quem o alvo deixa de saber. */
  presenca?: true;
  /** Escolhe em que o alvo só presta atenção: uma pessoa ou outra coisa. */
  foco?: true;
  /** Resolve como a ação Atacar. */
  ataque?: true;
  /** Um segundo ponto, que pode mudar depois. */
  destino?: true;
  naMateria?: string;
  ate?: number;
  // ── Nível 3 ou mais ──
  /** Com quantas pessoas a escolha já vale; sem isto, duas. */
  minimo?: number;
  /** Cada pessoa escolhida testa por si. */
  varios?: true;
  /** Escolhe a criatura que assusta ou atrai os alvos. */
  fonte?: true;
  /** Quem vê e não foi escolhido testa. */
  observa?: true;
  /** A condição dura o mesmo que a magia. */
  traz?: string;
  /** Quem falha fica sem Reações até começar outro turno. */
  semReacao?: "turno";
  /** Quem falha encerra uma magia cognitiva que sustente. */
  encerra?: true;
  protecao?: { nome: string; opcoes: readonly [string, string] };
  sempreTesta?: true;
  contraTecnomagia?: true;
  /** O resultado quando a Tecnomagia de quem conjura não basta. */
  falha?: string;
  // ── Arsenal ──
  /** Vem de uma arma ou de um explosivo: o que se lê no botão. */
  arsenal?: "Arremessar" | "Instalar" | "Atacar" | "Atirar" | "Detonar" | "Ancorar" | "Puxar" | "Sorver";
  /** CD fixa, no lugar da CD da Vertente. */
  cd?: number;
  /** Com margem de 7 ou mais, no lugar da condição e do PA. */
  grave?: { slug: string; prazo?: true };
  /** PA a menos no próximo turno de quem falha. */
  perdePa?: number;
  /** Cai no ponto só se o arremesso passar. */
  arremesso?: true;
  /** Um teste de Pontaria contra a defesa de cada um. */
  pontaria?: true;
  /** O cone nasce em quem usa, na direção do ponteiro. */
  deMim?: true;
  /** Também dá para Bloquear. */
  bloqueia?: true;
  /** Quem entra ou termina o turno na área sofre o golpe sem testar. */
  arde?: true;
  /** O teste de quem está na área só vem depois de andar isto dentro dela, em metros. */
  aoAndar?: number;
  /** O empurrão traz para perto. */
  puxa?: true;
}
export type TipoDeDano = "tóxico" | "contundente" | "cortante" | "psíquico" | "ígneo" | "gélido" | "elétrico" | "ácido";
/** O que passa pela proteção de quem recebe; os outros vão direto aos PV. */
export const NA_ARMADURA: Partial<Record<TipoDeDano, { tipoDano: string; subtipoDano: string }>> = {
  contundente: { tipoDano: "fisico", subtipoDano: "contundente" }, cortante: { tipoDano: "fisico", subtipoDano: "cortante" }, "ácido": { tipoDano: "fisico", subtipoDano: "acido" },
  "ígneo": { tipoDano: "energetico", subtipoDano: "igneo" }, "gélido": { tipoDano: "energetico", subtipoDano: "gelido" }, "elétrico": { tipoDano: "energetico", subtipoDano: "eletrico" },
};

const MINUTO: Duracao = { rodadas: 6 }, TRES: Duracao = { rodadas: 3 }, UMA: Duracao = { rodadas: 1 };
const fica = (texto: string): Duracao => ({ texto });
const n = (mana: number, alcance: number, mais: Omit<NivelDaMagia, "mana" | "alcance"> = {}): NivelDaMagia => ({ mana, alcance, ...mais });

type Linha = Omit<MagiaDoCombate, "slug" | "vertente">;
const BIOTICA: Record<string, Linha> = {
  agucar_sentidos: { nome: "Aguçar Sentidos", pa: 2, mana: 2, alcance: 1, uso: "apoio", resumo: "+1 em Percepção por 1 minuto", efeito: "+1 em Percepção", dura: MINUTO },
  anamnese: {
    nome: "Anamnese", pa: 1, mana: 2, alcance: 1, uso: "apoio", resumo: "Mostra ferimentos, doenças e venenos",
    escolhas: [{ nome: "Remover Envenenado", texto: "Tira a condição na hora" }, { nome: "Repetir Resistir", texto: "+1 contra doença, infecção ou parasita" }, { nome: "Só examinar", texto: "Também serve para cadáver" }],
    conte: "Conte ferimentos, doenças e venenos", efeito: ["Não está mais Envenenado", "Repete Resistir com +1", "O corpo foi examinado"],
    noObjeto: { nome: "Amostra", conte: "Conte a espécie da amostra", efeito: "A espécie da amostra" },
  },
  carga_muscular: { nome: "Carga Muscular", pa: 2, mana: 2, alcance: 1, uso: "apoio", resumo: "Andou 2 m: +1 em Luta e +1d4 de dano", efeito: "Depois de andar 2 m, +1 em Luta e +1d4 de dano", dura: TRES },
  colonia_sentinela: { nome: "Colônia Sentinela", pa: 2, mana: 2, alcance: 1, uso: "mapa", onde: "area", raio: 3, espalha: true, diga: "Precisa de superfície úmida ou com matéria orgânica.", efeito: "Avisa quando alguém entra ou sai", dura: fica("1 hora") },
  enxerto: { nome: "Enxerto", pa: 2, mana: 2, alcance: 1, uso: "apoio", resumo: "Recupera 1d6 PV", cura: "1d6" },
  febre: { nome: "Febre", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Resistir", dano: "1d4", tipoDoDano: "tóxico", efeito: "Febre por 3 rodadas", sofre: "fica com Febre", dura: TRES },
  sobressalto: { nome: "Sobressalto", pa: 0, mana: 3, alcance: 10, uso: "reacao" },
};
const CINETICA: Record<string, Linha> = {
  arranque: { nome: "Arranque", pa: 1, mana: 2, alcance: 0, uso: "movimento", teste: "Esquivar", dura: TRES },
  contravetor: {
    nome: "Contravetor", pa: 0, mana: 2, alcance: 10, uso: "reacao", onde: "nada",
    escolhas: [{ nome: "Queda", texto: "Até 15 m a menos na conta do dano" }, { nome: "Deslocamento", texto: "Até 5 m a menos" }],
    efeito: ["A queda conta até 15 m a menos", "O deslocamento perde até 5 m"],
  },
  esferas_de_impacto: { nome: "Esferas de Impacto", pa: 2, mana: 3, alcance: 12, uso: "alvo", dano: "1d4", tipoDoDano: "contundente", dura: MINUTO },
  estase: {
    nome: "Estase", pa: 2, mana: 2, alcance: 10, uso: "alvo", teste: "Resistir", resumo: "Suspende no ar por 1 rodada", sofre: "fica Agarrado no ar", efeito: "Suspenso no ar por 1 rodada", dura: UMA,
    niveis: [n(2, 10, { carga: "250 kg" }), n(4, 15, { carga: "1 tonelada" }), n(6, 20, { carga: "2,5 toneladas" }), n(8, 30, { carga: "25 toneladas" }), n(10, 50, { carga: "250 toneladas" })],
    noObjeto: { nome: "Objeto solto", efeito: "O objeto para no ar por 1 rodada" },
  },
  mao_invisivel: { nome: "Mão Invisível", pa: 1, mana: 2, alcance: 8, uso: "mapa", onde: "porta", emSi: true, diga: "Diga à mesa qual objeto e o que fazer com ele.", efeito: "O objeto se move sozinho", dura: MINUTO },
  propulsao: { nome: "Propulsão", pa: 1, mana: 2, alcance: 0, uso: "movimento", dura: TRES },
  prumo: { nome: "Prumo", pa: 0, mana: 2, alcance: 10, uso: "reacao" },
  telecinese: {
    nome: "Telecinese", pa: 2, mana: 2, alcance: 10, uso: "alvo", teste: "Resistir", resumo: "Desloca em qualquer direção", sofre: "é deslocado", efeito: "É deslocado",
    niveis: [n(2, 10, { carga: "50 kg", metros: 5 }), n(4, 15, { carga: "250 kg", metros: 10 }), n(6, 20, { carga: "1 tonelada", metros: 15 }), n(8, 35, { carga: "5 toneladas", metros: 20 }), n(10, 40, { carga: "20 toneladas", metros: 25 })],
    noObjeto: { nome: "Objeto solto", efeito: "O objeto é deslocado" },
  },
};
const COGNITIVA: Record<string, Linha> = {
  ancorar: { nome: "Ancorar", pa: 2, mana: 2, alcance: 8, uso: "apoio", resumo: "Guarda uma certeza por 10 minutos", diga: "Diga à mesa a certeza que fica guardada.", efeito: "Pode repetir um teste contra medo, Sugestão ou Comando", dura: fica("10 minutos") },
  fantasma_sensorial: { nome: "Fantasma Sensorial", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Lógica", diga: "Diga o sentido e o estímulo.", sofre: "acredita no estímulo", dura: MINUTO, repete: true },
  impressao: {
    nome: "Impressão", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Lógica", escolhas: [{ nome: "Autorizado" }, { nome: "Inofensivo" }, { nome: "Familiar" }, { nome: "Do local" }],
    sofre: ["acha você autorizado", "acha você inofensivo", "acha você familiar", "acha que você é do local"], dura: fica("5 minutos"), repete: true,
  },
  leitura_superficial: {
    nome: "Leitura Superficial", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Vontade",
    escolhas: [{ nome: "Atenção", texto: "Em quem ou no que está concentrado" }, { nome: "Emoção", texto: "O que sente e a que isso está ligado" }, { nome: "Intenção", texto: "O que pretende fazer em seguida" }, { nome: "Repetição", texto: "A palavra, imagem ou lembrança que volta" }],
    conte: ["Conte no que o alvo presta atenção", "Conte o que o alvo sente", "Conte o que o alvo vai fazer", "Conte o que se repete na mente do alvo"],
    sofre: ["deixa escapar no que presta atenção", "deixa escapar o que sente", "deixa escapar o que vai fazer", "deixa escapar o que se repete"],
  },
  mascara_mental: { nome: "Máscara Mental", pa: 2, mana: 2, alcance: 0, uso: "mapa", onde: "nada", emSi: true, diga: "Diga à mesa a emoção, a intenção e o pensamento que vão aparecer.", efeito: "Quem ler a mente encontra só a máscara", dura: fica("10 minutos") },
  modular_emocao: {
    nome: "Modular Emoção", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Vontade", diga: "Diga qual emoção.",
    escolhas: [{ nome: "Amplificar", texto: "Agir contra a emoção custa +1 PA, uma vez por rodada" }, { nome: "Reduzir", texto: "A emoção deixa de mandar" }],
    sofre: ["é dominado pela emoção", "deixa de ser dominado pela emoção"], dura: MINUTO, repete: true,
  },
  ruido_mental: { nome: "Ruído Mental", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Lógica", sofre: "perde 1 PA" },
  tunel_atencional: { nome: "Túnel Atencional", pa: 2, mana: 2, alcance: 8, uso: "alvo", teste: "Vontade", foco: true, diga: "Diga qual é o foco.", sofre: "só presta atenção no foco", efeito: "+1 no que envolve o foco, –1 no resto", dura: MINUTO },
};
const ENERGETICA: Record<string, Linha> = {
  carga: { nome: "Carga", pa: 1, mana: 1, alcance: 1, uso: "mapa", onde: "nada", rotulo: "Item", escolhas: [{ nome: "Papel rúnico" }, { nome: "Lanterna" }, { nome: "Corda rúnica" }, { nome: "Outro item" }], efeito: "O item recupera 1 carga" },
  condensacao: {
    nome: "Condensação", pa: 2, mana: 2, alcance: 10, uso: "mapa", onde: "area", raio: 3,
    escolhas: [{ nome: "Coletar", texto: "Junta até 10 litros de água" }, { nome: "Secar", texto: "Tira a umidade de pessoas, roupas e objetos" }, { nome: "Revelar", texto: "Marcas de toque, pegadas, correntes de ar e rachaduras" }],
    conte: ["", "", "Conte o que as gotas mostram"], efeito: ["Até 10 litros de água", "Tudo seco na área", "As gotas mostram marcas na área"],
  },
  equalizacao: {
    nome: "Equalização", pa: 1, mana: 2, alcance: 5, uso: "alvo", teste: "Resistir", rotulo: "Remover", escolhas: [{ nome: "Saturado" }, { nome: "Insaturado" }], resumo: "Remove Saturado ou Insaturado",
    sofre: ["não está mais Saturado", "não está mais Insaturado"], efeito: ["Não está mais Saturado", "Não está mais Insaturado"],
  },
  evocacao: {
    nome: "Evocação", pa: 1, mana: 1, alcance: 15, uso: "mapa", onde: "ponto", dura: UMA,
    escolhas: [{ nome: "Fogo", texto: "Chama de vela: ilumina, aquece e pode incendiar" }, { nome: "Gelo", texto: "Até 1 litro, em uma forma simples" }, { nome: "Eletricidade", texto: "Faíscas para testar ou acionar algo simples" }, { nome: "Luz", texto: "De uma vela a uma lanterna, na cor que quiser" }, { nome: "Som", texto: "Um estalo, impacto, nota ou clique" }],
    efeito: ["Uma chama pequena", "Até 1 litro de gelo", "Uma corrente fraca", "Uma fonte de luz", "Um ruído simples"],
  },
  laco_magnetico: {
    nome: "Laço Magnético", pa: 2, mana: 2, alcance: 15, uso: "alvo", teste: "Resistir", resumo: "Só em quem porta metal",
    escolhas: [{ nome: "Soltar", texto: "Derruba a arma que empunha" }, { nome: "Atrair", texto: "Puxa 3 m" }, { nome: "Repelir", texto: "Empurra 3 m" }],
    sofre: ["solta a arma", "é puxado 3 m", "é empurrado 3 m"], noObjeto: { nome: "Objeto solto", efeito: "Um objeto de até 15 kg se move até 5 m" },
  },
  modulacao: {
    nome: "Modulação", pa: 1, mana: 1, alcance: 15, uso: "mapa", onde: "ponto", diga: "Diga qual fonte: calor, eletricidade, luz ou som.", escolhas: [{ nome: "Aumentar" }, { nome: "Reduzir" }],
    niveis: [n(1, 15, { raio: 1 }), n(3, 20, { raio: 2 }), n(5, 30, { raio: 5 }), n(7, 50, { raio: 10 }), n(9, 100, { raio: 20 })], efeito: ["A fonte fica mais forte", "A fonte fica mais fraca"],
  },
  revestimento: {
    nome: "Revestimento", pa: 1, mana: 2, alcance: 1, uso: "apoio", resumo: "Reveste um objeto ou munição por 1 rodada", dura: UMA, escolhaNoObjeto: true,
    escolhas: [
      { nome: "Ígneo", texto: "+1d4 + {n} ígneo no primeiro acerto da rodada", noObjeto: "Quem toca sofre 1d4 + {n} ígneo, uma vez por rodada" },
      { nome: "Gélido", texto: "3 PD de gelo. Causa –1d4 e perde Perfuração e Sangramento", noObjeto: "3 PD de gelo e terreno difícil", noItem: "3 PD de gelo" },
      { nome: "Elétrico", texto: "+1d4 + {n} elétrico no primeiro acerto da rodada", noObjeto: "Quem toca sofre 1d4 + {n} elétrico, uma vez por rodada" },
      { nome: "Luminoso", texto: "Emite luz. Uma vez por rodada, quem for atingido testa Vigor ou fica Ofuscado 1", noObjeto: "Emite luz como uma lanterna" },
      { nome: "Sonoro", texto: "Dobra ou corta pela metade a distância do som" },
    ],
    efeito: ["Arma com fogo", "Arma coberta de gelo", "Arma eletrificada", "Arma que emite luz", "Arma com o som alterado"],
    noObjeto: { nome: "Superfície", efeito: "Uma superfície de 1 m² fica revestida" },
  },
  termografia: { nome: "Termografia", pa: 2, mana: 2, alcance: 0, uso: "mapa", onde: "aura", raio: 4, emSi: true, efeito: "Percebe o calor a até 4 m", conte: "Conte o que está quente a até 4 m", dura: fica("5 minutos") },
};
const MATERIAL: Record<string, Linha> = {
  acoplar: {
    nome: "Acoplar", pa: 1, mana: 1, alcance: 1, uso: "mapa", onde: "nada", diga: "Diga quais são os dois objetos.",
    escolhas: [{ nome: "Fixa", texto: "As duas peças viram uma só" }, { nome: "Articulada", texto: "Dobradiça, eixo ou junta, com um movimento" }, { nome: "Deslizante", texto: "Uma peça corre em um trilho na outra" }, { nome: "Removível", texto: "Abre e fecha com Interagir, 1 PA" }],
    efeito: ["Os objetos ficam presos", "Os objetos ficam articulados", "Um objeto desliza no outro", "Os objetos encaixam e soltam"],
  },
  alterar_propriedades: {
    nome: "Alterar Propriedades", pa: 1, mana: 2, alcance: 1, uso: "mapa", onde: "area", lado: 2, efeito: "A superfície muda por 1 minuto", dura: MINUTO, pisar: ["Mobilidade"],
    escolhas: [
      { nome: "Escorregadia", texto: "Quem entra testa Mobilidade ou fica Caído" }, { nome: "Áspera", texto: "+2 para escalar, agarrar-se e se equilibrar" }, { nome: "Pegajosa", texto: "Cada metro custa 2" },
      { nome: "Condutiva", texto: "Calor e eletricidade atravessam toda a superfície" }, { nome: "Isolante", texto: "Calor e eletricidade não passam" }, { nome: "Opaca", texto: "Bloqueia a visão através dela" },
      { nome: "Translúcida", texto: "Só formas e movimentos através dela" }, { nome: "Espelhada", texto: "Reflete como um espelho" },
    ],
  },
  armadilha: {
    nome: "Armadilha", pa: 2, mana: 2, alcance: 1, uso: "mapa", onde: "area", lado: 2, efeito: "Armada até alguém ativar", dura: fica("5 minutos"), pisar: ["Esquivar", "Mobilidade"],
    escolhas: [{ nome: "Garra", texto: "Esquivar, ou fica Agarrado por uma estrutura de 4 PD" }, { nome: "Colapso", texto: "Mobilidade, ou fica Caído. A área vira terreno difícil" }],
  },
  barreira: {
    nome: "Barreira", pa: 2, mana: 2, alcance: 8, uso: "mapa", onde: "area", efeito: "Bloqueia passagem e linha de efeito", dura: MINUTO,
    niveis: [n(2, 8, { parede: [2, 2], domo: 1, pd: 5 }), n(4, 12, { parede: [4, 2], domo: 2, pd: 10 }), n(6, 20, { parede: [6, 3], domo: 3, pd: 15 }), n(8, 30, { parede: [10, 4], domo: 5, pd: 20 }), n(10, 50, { parede: [20, 6], domo: 10, pd: 30 })],
  },
  consertar: {
    nome: "Consertar", pa: 2, mana: 2, alcance: 1, uso: "apoio", resumo: "Recupera 1d8 PD ou 1d6 MIT", escolhas: [{ nome: "Escudo", texto: "Recupera 1d8 PD" }, { nome: "Armadura", texto: "Recupera 1d6 MIT, entre as Regiões danificadas" }],
    efeito: ["PD recuperados", "MIT recuperada"], noObjeto: { nome: "Objeto ou estrutura", efeito: "PD recuperados pelo objeto" },
  },
  imprimir: { nome: "Imprimir", pa: 2, mana: 2, alcance: 1, uso: "mapa", onde: "nada", diga: "Diga qual objeto simples, de até 50 cm, e a matéria usada.", efeito: "Uma cópia com 3 PD" },
  lastro: {
    nome: "Lastro", pa: 2, mana: 2, alcance: 10, uso: "alvo", teste: "Esquivar", resumo: "Muda o peso do que carrega", dura: TRES, escolhaNoObjeto: true,
    escolhas: [{ nome: "Leve", texto: "Pesa um décimo" }, { nome: "Pesado", texto: "Pesa dez vezes mais. Movê-lo custa 1 PA e Vigor contra CD {cd}" }],
    sofre: ["carrega um objeto leve", "deixa cair o objeto"], noObjeto: { nome: "Objeto solto", efeito: "O peso do objeto muda por 3 rodadas" },
  },
  miniatura: { nome: "Miniatura", pa: 2, mana: 2, alcance: 1, uso: "mapa", onde: "nada", emSi: true, unica: true, diga: "Diga qual objeto solto, de até 2 m.", efeito: "O objeto fica com 5 cm", dura: fica("Até você desfazer") },
  modelar: {
    nome: "Modelar", pa: 2, mana: 2, alcance: 1, uso: "mapa", onde: "nada", diga: "Diga a forma que o objeto vai ter.",
    escolhas: [{ nome: "Frágil", texto: "2 PD: papel, vidro, gesso" }, { nome: "Flexível", texto: "3 PD: tecido, couro, borracha" }, { nome: "Rígida", texto: "4 PD: madeira, osso, plástico espesso" }, { nome: "Densa", texto: "5 PD: pedra, concreto" }, { nome: "Metálica", texto: "6 PD: ferro, aço e ligas comuns" }],
    efeito: ["Um objeto com 2 PD", "Um objeto com 3 PD", "Um objeto com 4 PD", "Um objeto com 5 PD", "Um objeto com 6 PD"],
  },
};
const SINAPTICA: Record<string, Linha> = {
  falso_positivo: { nome: "Falso Positivo", pa: 2, mana: 2, alcance: 15, uso: "mapa", onde: "dispositivo", sensor: true, escolhas: [{ nome: "Movimento" }, { nome: "Presença" }, { nome: "Calor" }, { nome: "Som" }], diga: "Diga onde a leitura aparece e como se comporta.", efeito: "O sensor registra o sinal falso", dura: MINUTO },
  gatilho: { nome: "Gatilho", pa: 1, mana: 2, alcance: 10, uso: "mapa", onde: "dispositivo", diga: "Diga a função e a condição.", resumo: "Age sob uma condição", efeito: "Executa sozinho quando a condição acontecer", dura: fica("10 minutos") },
  indice: {
    nome: "Índice", pa: 1, mana: 1, alcance: 10, uso: "mapa", onde: "dispositivo", unica: true, dura: fica("1 hora"),
    escolhas: [{ nome: "Buscar", texto: "Diga uma referência: nome, imagem, data, local ou código" }, { nome: "Armazenar", texto: "Guarda por 1 hora um arquivo ou até 10 minutos de gravação" }],
    conte: ["Conte tudo que corresponde à referência", ""], efeito: ["As correspondências aparecem", "Uma cópia guardada por 1 hora"],
  },
  marca: { nome: "Marca", pa: 1, mana: 1, alcance: 10, uso: "mapa", onde: "ponto", unica: true, diga: "Marque um objeto, dispositivo ou ponto fixo.", efeito: "Sente a direção e a distância até 1 km", dura: fica("1 hora") },
  ruido: { nome: "Ruído", pa: 1, mana: 2, alcance: 10, uso: "mapa", onde: "area", raio: 5, efeito: "–2 para quem observa a área por sensores", dura: TRES },
  sintonizar: { nome: "Sintonizar", pa: 1, mana: 2, alcance: 10, uso: "mapa", onde: "dispositivo", emSi: true, unica: true, efeito: "+1 em Tecnomagia e Lógica sobre o alvo", dura: MINUTO },
  sonda: {
    nome: "Sonda", pa: 1, mana: 1, alcance: 10, uso: "mapa", onde: "sonda", raio: 15, atravessa: true, unica: true, dura: fica("Última Varredura"),
    escolhas: [{ nome: "Varredura", texto: "Dispositivos em 15 m: onde estão, o que são e o que fazem" }, { nome: "Leitura", texto: "Um dispositivo: função, última operação e estado" }],
    conte: ["Confira o que aparece no mapa", "Conte a função, a última operação e o estado"], efeito: ["Os dispositivos em 15 m aparecem", "A função, a última operação e o estado"],
  },
};

/** O que a dose na arma faz em quem ela fere. Não se conjura. */
const DA_PECONHA: Omit<MagiaDoCombate, "slug" | "vertente"> = { nome: "Peçonha", pa: 0, mana: 0, alcance: 1, uso: "alvo", teste: "Resistir", golpe: { dado: "1d4", tipo: "tóxico", sucesso: "metade" }, condicao: { slug: "envenenado" } };
/** Os testes que o sucesso crítico pede. Também não se conjuram. */
const DO_CRITICO: Record<string, Omit<MagiaDoCombate, "slug" | "vertente">> = {
  atordoamento: { nome: "Atordoamento", pa: 0, mana: 0, alcance: 1, uso: "alvo", teste: "Vigor", condicao: { slug: "atordoado" } },
  desarme: { nome: "Desarme", pa: 0, mana: 0, alcance: 1, uso: "alvo", teste: "Vigor" },
};

const VERTENTES = { biotica: BIOTICA, cinetica: CINETICA, cognitiva: COGNITIVA, energetica: ENERGETICA, material: MATERIAL, sinaptica: SINAPTICA, critico: DO_CRITICO };
export const MAGIAS: Readonly<Record<string, MagiaDoCombate>> = Object.fromEntries(
  Object.entries(VERTENTES).flatMap(([vertente, lista]) => Object.entries({ ...lista, ...NIVEL_2[vertente as keyof typeof NIVEL_2], ...(NIVEL_3 as Record<string, typeof COGNITIVA>)[vertente], ...(vertente === "biotica" ? { toxina: DA_PECONHA } : {}) }).map(([s, m]) => { const slug = `${vertente}_${s}`; return [slug, { ...m, slug, vertente }]; })),
);
/** Explosivos, cones e flechas: a mesma descrição, sem ser magia. */
const DO_ARSENAL: Readonly<Record<string, MagiaDoCombate>> = Object.fromEntries(Object.entries(NO_ARSENAL).map(([slug, m]) => [slug, { ...m, slug, vertente: VERTENTE_DO_ARSENAL }]));
export const magiaDoCombate = (slug: string | null | undefined): MagiaDoCombate | null => (slug ? MAGIAS[slug] ?? DO_ARSENAL[slug] ?? null : null);

export const ATORDOAR = "critico_atordoamento", DESARMAR = "critico_desarme";
export const ARRANQUE = "cinetica_arranque", PROPULSAO = "cinetica_propulsao", ESFERAS = "cinetica_esferas_de_impacto", BARREIRA = "material_barreira";
export const PRUMO = "cinetica_prumo", SOBRESSALTO = "biotica_sobressalto", CONTRAVETOR = "cinetica_contravetor";

/** CD da Vertente. */
export const cdDaVertente = (nivel: number) => 6 + 2 * Math.max(0, Math.trunc(nivel));
/** A CD contra esta magia ou explosivo. */
export const cdDe = (m: MagiaDoCombate | null, nivel: number): number => m?.cd ?? cdDaVertente(nivel);

/** O texto da escolha feita, com os números de quem conjura. */
export function textoDe(t: string | readonly string[] | undefined, escolha: number, quem: { nivel: number }): string {
  const bruto = typeof t === "string" ? t : t?.[escolha] ?? "";
  return bruto.replace("{n}", String(quem.nivel)).replace("{cd}", String(cdDaVertente(quem.nivel)));
}
/** Custo e alcance no nível empregado; as Esferas custam 1 Mana cada. */
export function noNivel(m: MagiaDoCombate, nivel: number, esferas = 3): NivelDaMagia {
  const linha = m.niveis?.[Math.max(1, Math.min(m.niveis.length, Math.trunc(nivel))) - 1];
  return linha ?? { mana: m.slug === ESFERAS ? Math.max(3, Math.min(6, Math.trunc(esferas))) : m.mana, alcance: m.alcance };
}
/** Até que nível dá para empregar com o nível atual na Vertente. */
export const niveisPossiveis = (m: MagiaDoCombate, naVertente: number): number[] =>
  Array.from({ length: m.niveis ? Math.max(1, Math.min(m.niveis.length, Math.trunc(naVertente))) : 0 }, (_, i) => i + 1);

/** Estas se resolvem dentro de um ataque, na faixa dele. */
export const DEFLETIR = "cinetica_defletir_projetil", ABSORVER = "energetica_absorver_energia", ESCUDO_INSTINTIVO = "material_escudo_instintivo", RAJADA = "energetica_rajada_elemental", EMBALO = "cinetica_embalo";
/** Entram na ação de outra pessoa, na faixa dela. */
export const HESITACAO = "cognitiva_hesitacao", PACOTE = "sinaptica_pacote", RUIDO = "sinaptica_ruido", ISOLAR = "sinaptica_isolar", ULTIMO_CICLO = "sinaptica_ultimo_ciclo";
export const GRITO = "cognitiva_grito_psiquico", ASSOMBRAR = "cognitiva_assombrar", GAIOLA = "cognitiva_gaiola_de_pesadelos", MANADA = "cognitiva_manada", VEU = "cognitiva_veu", NUBLAR = "cognitiva_nublar", COMANDO = "cognitiva_comando", MARIONETE = "cognitiva_marionete";
export const BLACKOUT = "sinaptica_blackout", REDLINE = "sinaptica_redline", USURPACAO = "sinaptica_usurpacao", LAPLACE = "sinaptica_laplace";
export const MURALHA_MENTAL = "cognitiva_muralha_mental";
export const NO_ATAQUE: readonly string[] = [PRUMO, SOBRESSALTO, DEFLETIR, ABSORVER, ESCUDO_INSTINTIVO, RAJADA, HESITACAO, PACOTE, USURPACAO];
/** Custa 1 Reação. */
export const pagaReacao = (m: MagiaDoCombate): boolean => m.uso === "reacao" || !!m.reacao;
/** O que muda no mapa enquanto a parede de gelo ou de raízes está de pé. */
export const TROCA = "cinetica_troca", ENLACE = "sinaptica_enlace", PULSO = "energetica_pulso_eletromagnetico", PARASITA = "biotica_parasita";
/** A Tecnomagia de quem conjura contra o sistema; quem diz se passou é o narrador. */
export const testaTecnomagia = (m: MagiaDoCombate, protegido: boolean, hostil: boolean): boolean => !!m.sempreTesta || (!!m.sensor && protegido) || (!!m.contraTecnomagia && (protegido || hostil));

/** Precisa do painel no lugar da faixa: vai para o mapa, para um objeto ou para quem conjura. */
export const pedePainel = (m: MagiaDoCombate): boolean => m.uso === "mapa" || m.slug === CONTRAVETOR || m.slug === ESFERAS || !!m.noObjeto;
/** Aparece no cartão de uma pessoa. */
/** Até onde Laplace alcança quem age, quem ajuda e quem refaz o teste. */
export const METROS_DE_LAPLACE = 20;
export const vaiEmPessoa = (m: MagiaDoCombate): boolean => m.uso === "alvo" || m.uso === "apoio";
/** Também ajuda quem é do mesmo lado, que aceita sem testar. */
export const serveAoAliado = (m: MagiaDoCombate): boolean => m.uso === "apoio" || (m.uso === "alvo" && !!m.efeito && !m.dano && !m.golpe);
/** Quem é do mesmo lado aceita sem testar. */
export const semTestar = (m: MagiaDoCombate, mesmoLado: boolean): boolean => !m.teste || !!m.semTeste || (mesmoLado && serveAoAliado(m));
/** Dados que saem junto com a conjuração. */
export const dadosDaConjuracao = (m: MagiaDoCombate, escolha: number, emObjeto: boolean): number[] =>
  (m.slug === "material_consertar" ? [emObjeto || escolha === 0 ? 8 : 6] : m.slug === SORVER ? Array.from({ length: escolha + 1 }, () => 4) : m.cura ? [6] : m.recupera ? dadosDoGolpe(m.recupera.dado) : []);
/** "2d6" → [6, 6]. */
export function dadosDoGolpe(dado: string): number[] {
  const [q, l] = dado.split("d").map(Number);
  return Array.from({ length: q }, () => l);
}
/** O que o alvo testa e com qual atributo soma. */
export const ATRIBUTO_DO_TESTE = { "Lógica": "mente", Vontade: "animo", Vigor: "corpo", Mobilidade: "corpo", Esquivar: "corpo", Reflexos: "corpo" } as const;
export type PericiaDoTeste = keyof typeof ATRIBUTO_DO_TESTE;
export const PERICIA_DO_TESTE: Record<PericiaDoTeste, string> = { "Lógica": "logica", Vontade: "vontade", Vigor: "vigor", Mobilidade: "mobilidade", Esquivar: "reflexos", Reflexos: "reflexos" };
