/**
 * As magias de nível 2 que o combate sabe conduzir. Puro. Custos, alcances e
 * efeitos são os dos capítulos das Vertentes; Convocar é da Trama.
 *
 * O `golpe` soma o nível de quem conjura na Vertente.
 */

import type { Duracao, MagiaDoCombate } from "./magias";

const MINUTO: Duracao = { rodadas: 6 }, TRES: Duracao = { rodadas: 3 }, UMA: Duracao = { rodadas: 1 };
const fica = (texto: string): Duracao => ({ texto });
type Linha = Omit<MagiaDoCombate, "slug" | "vertente">;

const biotica: Record<string, Linha> = {
  biorreator: {
    nome: "Biorreator", pa: 3, mana: 4, alcance: 5, uso: "mapa", onde: "ponto", pd: [15, 15, 15], diga: "O núcleo fica à vista.", efeito: "O biorreator começa a trabalhar", dura: fica("1 hora"),
    escolhas: [{ nome: "Filtrar", texto: "Limpa até 15 metros cúbicos de água ou de ar" }, { nome: "Reciclar", texto: "Resíduos viram alimento para 1d6 pessoas por um dia" }, { nome: "Decompor", texto: "Até dois cadáveres de tamanho Médio, em 1d6 minutos" }],
  },
  corpo_estranho: { nome: "Corpo Estranho", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Resistir", diga: "Diga qual escalpo, visível ou que você conheça.", resumo: "1 de Desgaste em um escalpo", sofre: "tem um escalpo com 1 de Desgaste" },
  esporos: { nome: "Esporos", pa: 2, mana: 4, alcance: 8, uso: "mapa", onde: "area", raio: 4, espalha: true, todos: true, teste: "Resistir", golpe: { dado: "1d6", tipo: "tóxico", sucesso: "metade" }, condicao: { slug: "ofuscado", nivel: 1 }, pisar: ["Resistir"], resumo: "Quem entra na nuvem também resiste", efeito: "A nuvem fica por 1 rodada", dura: UMA },
  germinar: {
    nome: "Germinar", pa: 2, mana: 3, alcance: 10, uso: "mapa", onde: "area", raio: 4, espalha: true, raios: [4, 0, 1], muro: [0, 2, 0], pd: [0, 10, 0], diga: "Precisa de uma planta viva, sementes, esporos ou raízes no local.", dura: fica("1 hora"),
    escolhas: [{ nome: "Cobrir", texto: "Vira terreno difícil" }, { nome: "Bloquear", texto: "Fecha uma passagem de até 2 m, com 10 PD" }, { nome: "Escalar", texto: "Raízes e apoios para subir sem teste" }],
    efeito: ["A área vira terreno difícil", "A passagem está fechada", "Dá para subir sem teste"],
  },
  hiperforca: { nome: "Hiperforça", pa: 2, mana: 3, alcance: 5, uso: "apoio", reserva: { n: 5, nome: "PV temporários" }, resumo: "+1 em Luta e Vigor, +5 PV e +1d4 de dano", efeito: "+1 em Luta e Vigor, +5 PV temporários e +1d4 por turno", dura: MINUTO },
  mimetismo: { nome: "Mimetismo", pa: 2, mana: 3, alcance: 1, uso: "apoio", resumo: "Fica Oculto sem cobertura, se for devagar", efeito: "Pode ficar Oculto sem cobertura nem escuridão", dura: fica("10 minutos") },
  musculo_elastico: { nome: "Músculo Elástico", pa: 2, mana: 3, alcance: 1, uso: "apoio", resumo: "Passa onde a cabeça passar", efeito: "Passa onde a cabeça passar e escapa por 1 PA", dura: fica("10 minutos") },
  plasticidade: {
    nome: "Plasticidade", pa: 2, mana: 3, alcance: 1, uso: "apoio", resumo: "Uma adaptação do corpo", dura: fica("30 minutos"),
    escolhas: [{ nome: "Pulmão Anfíbio", texto: "Respira debaixo d’água" }, { nome: "Visão Infratérmica", texto: "Enxerga no escuro e na fumaça leve, a 20 m" }, { nome: "Pele Escamada", texto: "–2 no primeiro dano físico da rodada" }, { nome: "Sangue Depurador", texto: "Não fica Envenenado" }],
    efeito: ["Respira debaixo d’água", "Enxerga no escuro total a até 20 m", "O primeiro dano físico da rodada cai 2", "Não pode ficar Envenenado"],
  },
  nervo_morto: {
    nome: "Nervo Morto", pa: 2, mana: 4, alcance: 10, uso: "alvo", teste: "Resistir", repete: "Vigor", diga: "Diga qual braço ou qual perna.", resumo: "Adormece um braço ou uma perna", dura: TRES,
    escolhas: [{ nome: "Braço", texto: "Solta o que segura e não usa esse braço" }, { nome: "Perna", texto: "Fica Lento e não pode saltar" }],
    sofre: ["não sente o braço e solta o que segurava", "não sente a perna e fica Lento"],
  },
  parasita: { nome: "Parasita", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Resistir", repete: "Vigor", porRodada: { dado: "1d4", tipo: "tóxico" }, resumo: "1d4 + {n} por rodada, e você recupera metade", sofre: "tem um parasita sob a pele", dura: MINUTO },
  peconha: { nome: "Peçonha", pa: 2, mana: 4, alcance: 10, uso: "apoio", reserva: { n: 3, nome: "doses" }, resumo: "Uma glândula com 3 doses de toxina", efeito: "3 doses de toxina por 1 hora", dura: fica("1 hora") },
  transfusao: { nome: "Transfusão", pa: 2, mana: 3, alcance: 1, uso: "apoio", soOutro: true, quantidade: { nome: "PV que você perde", de: "pv" }, resumo: "Recupera o dobro do que você cede", efeito: "PV recuperados" },
};

const cinetica: Record<string, Linha> = {
  barreira_giratoria: { nome: "Barreira Giratória", pa: 2, mana: 4, alcance: 0, uso: "mapa", onde: "aura", raio: 2, segue: true, todos: true, menosEu: true, teste: "Resistir", golpe: { dado: "1d4", tipo: "contundente", sucesso: "nada" }, condicao: { slug: "caido" }, empurra: 3, pisar: ["Resistir"], resumo: "Aura de 2 m que empurra e derruba", efeito: "A barreira gira por 3 rodadas", dura: TRES },
  defletir_projetil: { nome: "Defletir Projétil", pa: 0, mana: 4, alcance: 5, uso: "reacao" },
  embalo: { nome: "Embalo", pa: 1, mana: 4, alcance: 0, uso: "movimento", resumo: "Avança 5 m em linha reta" },
  enterrada: { nome: "Enterrada", pa: 2, mana: 5, alcance: 12, uso: "alvo", teste: "Resistir", golpe: { dado: "2d6", tipo: "contundente", sucesso: "metade" }, condicao: { slug: "caido" }, metros: 5, diga: "Diga contra qual superfície.", resumo: "2d6 + {n}, até 5 m e Caído", sofre: "é lançado e fica Caído" },
  passos_sem_chao: { nome: "Passos sem Chão", pa: 1, mana: 4, alcance: 0, uso: "mapa", onde: "nada", emSi: true, efeito: "Anda por paredes, tetos e líquidos", dura: MINUTO },
  pelicula: { nome: "Película", pa: 2, mana: 4, alcance: 10, uso: "apoio", resumo: "–1d6 no primeiro impacto da rodada", efeito: "–1d6 no primeiro impacto de cada rodada", dura: TRES },
  ricochete: { nome: "Ricochete", pa: 1, mana: 4, alcance: 0, uso: "mapa", onde: "nada", emSi: true, efeito: "O próximo projétil pode rebater em uma superfície", dura: UMA },
  troca: { nome: "Troca", pa: 2, mana: 4, alcance: 20, uso: "mapa", onde: "dois", teste: "Resistir", efeito: "Os dois trocam de lugar" },
};

const cognitiva: Record<string, Linha> = {
  ataque_fantasma: { nome: "Ataque Fantasma", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Vontade", golpe: { dado: "1d6", tipo: "psíquico", sucesso: "metade" }, resumo: "1d6 + {n} psíquico, e perde 1 Reação", sofre: "perde 1 Reação" },
  ataraxia: { nome: "Ataraxia", pa: 2, mana: 3, alcance: 10, uso: "apoio", recupera: { dado: "1d8", o: "PE" }, diga: "Quem estiver sob medo, confusão, pânico ou efeito psíquico repete um teste agora.", resumo: "Recupera 1d8 PE" },
  eco_mnemonico: { nome: "Eco Mnemônico", pa: 2, mana: 3, alcance: 1, uso: "alvo", teste: "Vontade", diga: "Diga a pergunta, a pessoa, o objeto ou o acontecimento.", resumo: "Até 1 minuto das últimas 24 horas", conte: "Conte até 1 minuto de memória das últimas 24 horas", sofre: "deixa você reviver a memória", efeito: "Você revive a memória" },
  esvanecer_memoria: { nome: "Esvanecer Memória", pa: 2, mana: 4, alcance: 10, uso: "alvo", teste: "Lógica", diga: "Diga quais 5 minutos da última hora.", resumo: "Apaga até 5 minutos da última hora", sofre: "perde a sequência daqueles minutos" },
  hesitacao: { nome: "Hesitação", pa: 0, mana: 3, alcance: 12, uso: "alvo", reacao: true, teste: "Vontade", resumo: "–2 no teste da ação", sofre: "hesita, com –2 no teste" },
  muralha_mental: { nome: "Muralha Mental", pa: 2, mana: 3, alcance: 10, uso: "apoio", diga: "Quem recebe diz um pensamento, uma emoção e uma intenção de cobertura.", resumo: "Percebe magias da mente e repete um teste", efeito: "Percebe magias da mente e pode repetir um teste", dura: fica("10 minutos") },
  ponto_cego: { nome: "Omissão", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Lógica", repete: true, presenca: true, resumo: "Deixa de notar alguém", sofre: "não nota", dura: MINUTO },
  sugestao: { nome: "Sugestão", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Vontade", diga: "Diga a ideia, simples e plausível.", resumo: "Uma ideia que parece dele", sofre: "toma a ideia como sua", dura: fica("30 minutos") },
  sussurro: { nome: "Sussurro", pa: 2, mana: 3, alcance: 12, uso: "alvo", semTeste: true, teste: "Vontade", repete: true, resumo: "Conversa sem som", efeito: "Vocês conversam em silêncio", dura: fica("10 minutos") },
};

const energetica: Record<string, Linha> = {
  absorver_energia: { nome: "Absorver Energia", pa: 0, mana: 3, alcance: 0, uso: "reacao" },
  campo_de_saturacao: {
    nome: "Campo de Saturação", pa: 2, mana: 4, alcance: 20, uso: "mapa", onde: "area", raio: 8, rotulo: "Saturação", dura: MINUTO,
    escolhas: [{ nome: "Alta", texto: "Todos na área ficam Saturados. Conta como perigo arcano de intensidade III" }, { nome: "Baixa", texto: "Todos na área ficam Insaturados" }],
    efeito: ["Quem estiver na área fica Saturado", "Quem estiver na área fica Insaturado"], enquantoDentro: ["saturado", "insaturado"],
  },
  captura_sonora: {
    nome: "Captura Sonora", pa: 1, mana: 3, alcance: 1, uso: "mapa", onde: "nada", emSi: true, unica: true, rotulo: "Gravar", diga: "Diga qual objeto portátil.", efeito: "Grava até 10 minutos do som a até 5 m", dura: fica("24 horas"),
    escolhas: [{ nome: "Agora", texto: "Começa a gravar na hora" }, { nome: "Depois", texto: "Começa após o intervalo que você disser" }, { nome: "Ao ouvir", texto: "Começa com uma palavra, um impacto ou um alarme" }],
  },
  crioforma: {
    nome: "Crioforma", pa: 2, mana: 3, alcance: 10, uso: "mapa", onde: "area", lado: 2, muro: [2, 1, 0, 0, 0], pd: [5, 5, 5, 5, 5], rotulo: "Forma", diga: "Até 2 metros cúbicos de gelo, com 5 PD, presos a uma estrutura.", efeito: "O gelo toma forma", dura: MINUTO,
    escolhas: [{ nome: "Bloco" }, { nome: "Coluna" }, { nome: "Degraus" }, { nome: "Rampa" }, { nome: "Superfície" }],
  },
  desvio_espectral: {
    nome: "Desvio Espectral", pa: 2, mana: 4, alcance: 15, uso: "mapa", onde: "area", raio: 3, diga: "Diga a faixa de origem e a de destino.", efeito: "A faixa escolhida muda dentro da área", dura: fica("10 minutos"),
    escolhas: [{ nome: "Luz", texto: "Uma faixa luminosa passa para outra" }, { nome: "Som", texto: "Uma faixa sonora passa para outra" }, { nome: "Sinais", texto: "Um canal passa para outra frequência" }],
  },
  ecolocalizacao: { nome: "Ecolocalização", pa: 2, mana: 3, alcance: 25, uso: "mapa", onde: "area", raio: 6, atravessa: true, conte: "Conte desníveis, vãos e passagens da área", efeito: "Você percebe tudo o que tem forma na área", dura: MINUTO },
  leitura_arcana: { nome: "Leitura Arcana", pa: 2, mana: 3, alcance: 0, uso: "mapa", onde: "aura", raio: 15, atravessa: true, emSi: true, conte: "Conte magias, runas, fontes e vestígios de até 8 horas", efeito: "Você percebe o arcano a até 15 m", dura: fica("10 minutos") },
  pulso_eletromagnetico: { nome: "Pulso Eletromagnético", pa: 2, mana: 4, alcance: 10, uso: "mapa", onde: "area", raio: 3, diga: "Aparelhos soltos param por 5 minutos. Os que alguém carrega, por 3 rodadas.", efeito: "Os aparelhos da área param", dura: TRES },
  rajada_elemental: {
    nome: "Rajada Elemental", pa: 2, mana: 4, alcance: 20, uso: "alvo", ataque: true,
    escolhas: [{ nome: "Ígnea", texto: "2d8 + {n}. No crítico, Queimando 1" }, { nome: "Gélida", texto: "1d10 + {n}. Fica Agarrado por gelo com 5 PD" }, { nome: "Elétrica", texto: "1d10 + {n}, e +1d6 com metal ou água" }],
  },
  ressonancia: {
    nome: "Ressonância", pa: 2, mana: 3, alcance: 15, uso: "mapa", onde: "area", raio: 3, emVolta: true, pisar: [null, "Vigor"], condicao: { slug: "surdo" }, dura: MINUTO,
    escolhas: [{ nome: "Silêncio", texto: "Nenhum som se propaga dentro da área" }, { nome: "Estrondo", texto: "Quem entra ou começa o turno ali testa Vigor ou fica Surdo" }],
    efeito: ["Nenhum som na área", "Os sons da área ficam ensurdecedores"],
  },
  transfusao_de_mana: { nome: "Transfusão de Mana", pa: 1, mana: 1, alcance: 1, uso: "apoio", quantidade: { nome: "Mana que você passa", de: "mana", max: 5 }, resumo: "Passa até 5 de Mana", efeito: "de Mana temporária" },
  transposicao_sonora: { nome: "Transposição Sonora", pa: 2, mana: 3, alcance: 30, uso: "mapa", onde: "ponto", destino: true, diga: "Diga qual som.", efeito: "O som passa a vir de outro lugar", dura: MINUTO },
};

const material: Record<string, Linha> = {
  arsenal: {
    nome: "Arsenal", pa: 2, mana: 4, alcance: 1, uso: "mapa", onde: "nada", emSi: true, rotulo: "Forma", dura: fica("1 hora"), pd: [6, 5, 6, 8, 6, 5, 8, 0],
    escolhas: [
      { nome: "Lâmina", texto: "Corpo + 1d8. Sangramento, Aparar. 6 PD, 1 mão" }, { nome: "Lança", texto: "Corpo + 1d6. Perfuração, Alcance, Arremesso 10/20 m. 5 PD, 1 mão" }, { nome: "Bastão", texto: "Corpo + 1d6. Contusão, Aparar. 6 PD, 2 mãos" },
      { nome: "Martelo", texto: "Corpo + 1d10. Contusão, Atordoamento, Empurrão. 8 PD, 2 mãos" }, { nome: "Manoplas", texto: "Corpo + 1d6. Contusão, Aparar. 6 PD, 2 mãos" }, { nome: "Corrente", texto: "Corpo + 1d6. Desarme, Alcance. 5 PD, 1 mão" },
      { nome: "Escudo", texto: "Cobertura parcial. Porte leve. 8 PD, 1 mão" }, { nome: "Munição", texto: "6 unidades de um mesmo tipo" },
    ],
    efeito: ["Uma lâmina na mão", "Uma lança na mão", "Um bastão nas mãos", "Um martelo nas mãos", "Manoplas nas mãos", "Uma corrente na mão", "Um escudo com 8 PD", "6 unidades de munição"],
  },
  blindagem: { nome: "Blindagem", pa: 2, mana: 4, alcance: 1, uso: "apoio", reserva: { n: 8, nome: "PD" }, resumo: "8 PD por cima da armadura", efeito: "8 PD por cima da armadura, –1 em Mobilidade e Furtividade", dura: fica("1 hora") },
  enfraquecer: { nome: "Enfraquecer", pa: 2, mana: 3, alcance: 10, uso: "alvo", teste: "Esquivar", diga: "Diga qual objeto da pessoa.", resumo: "Um objeto fica Vulnerável", sofre: "está com um objeto Vulnerável", dura: TRES, noObjeto: { nome: "Objeto solto", efeito: "O objeto fica Vulnerável a dano físico e energético" } },
  escudo_instintivo: { nome: "Escudo Instintivo", pa: 0, mana: 3, alcance: 8, uso: "reacao" },
  estilhacar: { nome: "Estilhaçar", pa: 2, mana: 5, alcance: 20, uso: "mapa", onde: "area", cone: 6, todos: true, teste: "Esquivar", golpe: { dado: "2d6", tipo: "cortante", sucesso: "metade" }, condicao: { slug: "sangrando", nivel: 1, critica: true }, diga: "Diga qual objeto se estilhaça. Ele perde 5 PD.", efeito: "Os estilhaços voam em cone" },
  memoria_de_forma: { nome: "Memória de Forma", pa: 2, mana: 3, alcance: 1, uso: "mapa", onde: "nada", emSi: true, diga: "Diga qual objeto, ou qual trecho de até 2 m.", efeito: "A forma atual fica gravada", dura: TRES },
  plano_de_corte: { nome: "Plano de Corte", pa: 2, mana: 4, alcance: 10, uso: "mapa", onde: "area", lado: 3, naMateria: "3d6", diga: "3d6 + {n} de dano na matéria. Diga o traçado do corte.", efeito: "O corte segue o traçado" },
  reforcar: { nome: "Reforçar", pa: 2, mana: 3, alcance: 10, uso: "apoio", diga: "Diga qual objeto da pessoa.", resumo: "Um objeto fica Resistente", efeito: "O objeto fica Resistente a dano físico e energético", dura: MINUTO, noObjeto: { nome: "Objeto solto", efeito: "O objeto fica Resistente a dano físico e energético" } },
  cama_elastica: { nome: "Cama Elástica", pa: 2, mana: 4, alcance: 12, uso: "mapa", onde: "area", lado: 3, diga: "Chão, parede, teto ou rampa.", efeito: "A superfície lança, amortece e rebate", dura: MINUTO },
};

const sinaptica: Record<string, Linha> = {
  assistente: { nome: "Assistente", pa: 2, mana: 3, alcance: 15, uso: "apoio", diga: "Diga a fonte e a tarefa.", resumo: "+1 em uma tarefa por 10 minutos", efeito: "+1 nos testes da tarefa", dura: fica("10 minutos") },
  compilacao: { nome: "Compilação", pa: 2, mana: 3, alcance: 10, uso: "mapa", onde: "nada", emSi: true, diga: "Diga até três conjuntos de dados.", conte: "Conte o que combina e o que se contradiz nos dados", efeito: "+2 em Lógica para Correlacionar esses dados", dura: fica("10 minutos") },
  enlace: { nome: "Enlace", pa: 2, mana: 4, alcance: 20, uso: "mapa", onde: "gente", ate: 4, efeito: "Marcadores compartilhados por 3 rodadas", dura: TRES },
  extracao: { nome: "Extração", pa: 2, mana: 3, alcance: 10, uso: "alvo", resumo: "Copia o RPI e o ID apresentados à Malha", conte: "Entregue RPI, ID, nome, situação social e vínculos", efeito: "O RPI e o ID apresentados foram copiados" },
  interceptar: { nome: "Interceptar", pa: 0, mana: 3, alcance: 20, uso: "mapa", onde: "nada", reacao: true, sensor: true, protecao: { nome: "Sinal", opcoes: ["Aberto", "Protegido"] }, escolhas: [{ nome: "Espelhar", texto: "Você acompanha a comunicação sem interromper" }, { nome: "Redirecionar", texto: "A transmissão vai para outro dispositivo no alcance" }], efeito: ["Você acompanha a comunicação", "A transmissão muda de destino"], falha: "A interceptação foi percebida" },
  isolar: { nome: "Isolar", pa: 2, mana: 4, alcance: 15, uso: "alvo", contraTecnomagia: true, resumo: "Corta chamadas, alertas e comandos", sofre: "está sem comunicação", efeito: "Está sem comunicação", dura: TRES, noObjeto: { nome: "Aparelho", efeito: "O aparelho está sem comunicação" } },
  pacote: { nome: "Pacote", pa: 0, mana: 3, alcance: 20, uso: "mapa", onde: "nada", reacao: true, sempreTesta: true, diga: "Quando alguém agir por meio de um sistema, a ação custa 1 PA a mais.", efeito: "A ação custa 1 PA a mais", falha: "O sistema aguentou" },
  replay: { nome: "Replay", pa: 0, mana: 4, alcance: 20, uso: "mapa", onde: "nada", reacao: true, emSi: true, unica: true, diga: "Diga qual comando o sistema acabou de aceitar.", efeito: "O comando está guardado", dura: fica("10 minutos") },
  ultimo_ciclo: { nome: "Último Ciclo", pa: 0, mana: 3, alcance: 10, uso: "mapa", onde: "nada", reacao: true, diga: "Quando uma máquina aliada chega a 0 PD, ela faz uma última ação de até 2 PA.", efeito: "A máquina faz uma última ação e para" },
};

export const NIVEL_2 = { biotica, cinetica, cognitiva, energetica, material, sinaptica };
