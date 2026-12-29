/**
 * Tipos da ficha mínima de personagem.
 *
 * Os tipos de "regras" abaixo (AttributeDefinition, SkillDefinition,
 * DerivedDefinition, CharacterRulesPayload) descrevem apenas o
 * subconjunto do payload de `character_rule` (regras_personagem) que a
 * ficha mínima realmente lê — não é uma tipagem exaustiva do schema.
 */

// ---------------------------------------------------------------------
// Personagem (estado local, ainda não persistido)
// ---------------------------------------------------------------------

export interface CharacterAttributes {
  corpo: number;
  mente: number;
  animo: number;
}

/** slug da perícia -> valor investido. */
export type CharacterSkills = Record<string, number>;

/**
 * Recursos atuais (não confundir com os _max, que são derivados
 * calculados pelas regras). Todos opcionais — uma ficha recém-criada
 * pode não ter acesso aos derivados ainda (regras não carregadas).
 */
export interface CharacterResources {
  pv?: number;
  pe?: number;
  mana?: number;
  integridade?: number;
  /**
   * PV temporário (checkpoint v0.36, PRD 10.2) — camada consumida
   * antes do PV normal, some no descanso longo. Representado como um
   * único número (total acumulado), não como lista de fontes — nada
   * no código atual ainda cria PV temporário por fonte separada
   * (isso é escopo de combate/magia/item, fora deste checkpoint); a
   * estrutura mais simples compatível com "zerar no descanso longo" é
   * só o total. Se um checkpoint futuro precisar rastrear fontes
   * individuais (para a regra "fontes iguais não empilham, diferentes
   * somam"), este campo pode evoluir para array sem quebrar leitura
   * antiga (normalizeCharacter trata ausência como 0).
   */
  pv_temporario?: number;
  /** Mana temporária (checkpoint v0.36, PRD 10.3) — mesmo formato/justificativa de `pv_temporario`. */
  mana_temporaria?: number;
}

/**
 * Metadados mínimos de versionamento do payload salvo. schema_version
 * existe para permitir migrações leves no futuro (ver
 * normalizeCharacter) sem quebrar personagens já salvos com um
 * payload mais antigo/incompleto. Nunca é usado no cálculo de
 * derivados — é só rastreabilidade.
 */
export interface CharacterMetadata {
  schema_version: number;
  criado_em?: string;
  atualizado_em?: string;
  /**
   * Classificação de personagem (Fase 4, aditivo §9.1) — só usada para
   * separar os filtros "Sem jogador" (futuro personagem de jogador,
   * ainda sem controlador) de "PNs" (Personagem do Narrador, por
   * desenho) na página Personagens do narrador. Não é autorização:
   * controle de acesso continua vindo inteiramente de
   * `character_controllers` + participação ativa (Fase 1), nunca deste
   * campo. Ausente/"jogador" = personagem de jogador comum.
   */
  tipo_personagem?: "jogador" | "pn";
  /** Outros metadados livres (ex.: notas, origem) — não interpretados pela ficha mínima. */
  [key: string]: unknown;
}

/**
 * Estado operacional de turno/sessão — não é progressão nem ficha
 * permanente. Controla quanto de PA/Reações já foi gasto/usado na
 * rodada atual. Editável em Modo Jogo e Modo Evolução (não é travado
 * pelo seletor de modo, ao contrário de atributos/perícias).
 */
export interface CharacterGameState {
  pa_gastos?: number;
  reacoes_usadas?: number;
  /** Defesas realizadas sem Reação na rodada atual (checkpoint v0.43). */
  defesas_sem_reacao?: number;
  /** Outros campos operacionais futuros — não interpretados pela ficha mínima. */
  [key: string]: unknown;
}

export type TechnicalItemSourceType = "rune" | "property" | "manual";

/**
 * Propriedade textual/rastreável de uma instância de item. Ela descreve
 * capacidade ou observação técnica; não é um ActiveEffect e não altera
 * rolagens, dano, defesa ou recursos por conta própria.
 */
export interface TechnicalItemPropertyInstance {
  id: string;
  sourceType: TechnicalItemSourceType;
  sourceContentId: string;
  /** Identificador da instalação concreta quando a fonte também é uma instância (ex.: runa instalada). */
  sourceInstanceId?: string;
  sourceLabel?: string;
  key: string;
  label: string;
  value?: string | number | boolean | null;
  description?: string;
  mechanicalEffectAutomated?: boolean;
  createdAt?: string;
  updatedAt?: string;
  /** Campos futuros/desconhecidos sobrevivem ao normalize/save. */
  [key: string]: unknown;
}

/**
 * Estado mutável e puramente informativo de uma instância de item.
 * `active` pode ser alternado manualmente; qualquer custo exibido é
 * apenas metadado e nunca é consumido por este modelo.
 */
export interface TechnicalItemState {
  id: string;
  sourceType: TechnicalItemSourceType;
  sourceContentId: string;
  sourceInstanceId?: string;
  sourceLabel?: string;
  key: string;
  label: string;
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
  activationHint?: string;
  actionPointCost?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Campos futuros/desconhecidos sobrevivem ao normalize/save. */
  [key: string]: unknown;
}

/**
 * Condição ativa (ou já removida, se `ativa: false`) registrada no
 * personagem — checkpoint v0.32. Ainda sem automação de modificadores:
 * é só registro manual, visível na ficha e logado na mesa. `conditionId`
 * aponta para o slug de `content_documents` (content_type="condition",
 * ver db_condicoes_normalizado) quando a condição foi escolhida da
 * Biblioteca; fica `null`/ausente para condições totalmente manuais
 * (nome livre, sem vínculo com a Biblioteca).
 */
export interface ActiveCondition {
  /** uuid gerado no cliente (crypto.randomUUID()) — não é id de content_documents. */
  id: string;
  /** slug de content_documents (content_type="condition"), se veio da Biblioteca. */
  conditionId?: string | null;
  nome: string;
  descricao?: string;
  origem?: string;
  /** Texto livre — "3 rodadas", "até recuperar 1 PV", "cena inteira", etc. Não é contador automático. */
  duracao?: string;
  /** ISO timestamp de quando foi aplicada. */
  aplicadaEm: string;
  /** ISO timestamp de quando foi removida — null enquanto ativa. */
  removidaEm?: string | null;
  ativa: boolean;
  /** Ferimento de um Dano Massivo (cap. 14): fica até a pessoa receber tratamento. */
  ferimento?: { parte: "braco" | "perna" | "cabeca"; lado: "esquerdo" | "direito" | null; tipo: "ferido" | "decepado" | "cegueira" | "surdez" };
  /** Nível atual das condições cumulativas v1.2. Ausente equivale a 1 para compatibilidade. */
  nivel?: number;
  /** Limite canônico copiado na aplicação para permitir renderização sem buscar o catálogo. */
  nivelMaximo?: number;
  /** Rodada em que a condição foi aplicada/agravada, quando o fluxo conhece esse valor. */
  aplicadaNaRodada?: number;
  /** Sangrando: rodada em que Interagir conteve o ferimento e impediu o agravamento. */
  contidaNaRodada?: number;
  observacoes?: string;
  /**
   * Como a remoção aconteceu (checkpoint v0.34) — ausente/undefined
   * para remoção manual (botão "Remover", v0.32). `"cura_pv"` marca
   * remoção automática por ter recuperado 1+ PV (PRD 9.3), permitindo
   * ao "Desfazer" reativar só as condições removidas pela cura mais
   * recente, sem tocar em remoções manuais anteriores. `"acao_combate"`
   * (checkpoint v0.42) marca remoção por efeito simples automatizado do
   * Console de Ação (ex.: Levantar removendo Caído). `"item_use"`
   * (checkpoint pós-v0.61) marca remoção por item de farmácia com
   * `remover_condicao` estruturado no payload (ver itemUse.ts).
   */
  removidaOrigem?: "cura_pv" | "acao_combate" | "end_round_condition_check" | "item_use";
  /**
   * Autoria estruturada (checkpoint talentos, Fase 6) — além do `origem`
   * livre em texto, campos programáticos para talentos que precisam
   * identificar "efeitos aplicados por VOCÊ" entre vários ativos no
   * mesmo alvo (ex.: Praga › Sangria Lenta estende a duração só dos
   * efeitos negativos QUE VOCÊ aplicou; Contágio propaga o efeito que
   * você acabou de aplicar). Todos opcionais — ausência não quebra nada
   * já existente, condições antigas/manuais simplesmente não têm autoria
   * estruturada (só o `origem` textual).
   */
  sourceCharacterId?: string | null;
  /** slug do nível de talento que aplicou (ex.: "praga_marca_da_dor"). */
  sourceTalentId?: string | null;
  sourceType?: "talent" | "item" | "spell" | "condition" | "manual";
  /** Alvo ORIGINAL antes de qualquer propagação/redirecionamento (ex.: Contágio propagando a partir do alvo original) — igual a `null` quando não houve propagação. */
  originalTargetId?: string | null;
  /** Agrupa condições nascidas do MESMO evento de aplicação (ex.: Contágio aplica a mesma condição em vários alvos de uma vez — todos compartilham este id). */
  applicationEventId?: string | null;
}

/**
 * Pendência de teste de resistência de fim de rodada/exposição
 * (checkpoint v0.44) — criada por `resolveEndRoundConditionsForCharacter`
 * (endRoundConditions.ts) quando o payload de uma condição ativa exige
 * `teste_fim_de_rodada`, `teste_fim_de_rodada_para_remover_condicao` ou
 * `teste_apos_exposicao`. Nunca rolada automaticamente — fica pendente
 * até o jogador/narrador marcar "Sucesso" ou "Falha" manualmente (ver
 * `resolveConditionResistanceCheck`).
 */
export interface ConditionResistanceCheck {
  id: string;
  /** slug canônico da condição de origem (ex.: "envenenado"). */
  conditionId: string;
  conditionName: string;
  effectType: "teste_fim_de_rodada" | "teste_fim_de_rodada_progressivo" | "teste_fim_de_rodada_para_remover_condicao" | "teste_apos_exposicao";
  round: number;
  scene: number;
  createdAt: string;
  status: "pending" | "success" | "failure";
  resolvedAt?: string;
  resistance: { pericia: string; cd: number };
  /** payload bruto `falha` da condição — interpretado só na resolução manual. */
  onFailure?: unknown;
  /** payload bruto `sucesso`, se a condição declarar algo (nenhuma condição atual usa isso). */
  onSuccess?: unknown;
  /** só presente em `teste_fim_de_rodada_para_remover_condicao` — slug da condição a remover em sucesso. */
  targetConditionId?: string;
  source: "end_round_condition";
}

/**
 * Registro de cadência de um efeito de fim de rodada/exposição já
 * processado (checkpoint v0.44) — chave única em
 * `Character.condition_effect_history`, usado só para idempotência
 * (não aplicar o mesmo dano/pendência duas vezes na mesma rodada) e
 * para a regra "uma vez por cena" de `teste_apos_exposicao`
 * (Saturado/Insaturado). Nunca apagado — histórico simples.
 */
export interface ConditionEffectHistoryEntry {
  conditionId: string;
  effectType: string;
  scene?: number;
  round?: number;
  createdAt: string;
  resolvedAt?: string;
}

/**
 * Um modificador estruturado de um efeito temporário (checkpoint
 * pós-v0.71). Modelo canônico mínimo — nunca inventado a partir de
 * texto: só é preenchido quando o payload da fonte declara o alvo/
 * operação/valor de forma estruturada. `target: "roll"` com
 * `appliesTo` (tags de rolagem, ex.: "resistir", "reflexos") é o ÚNICO
 * caso aplicado automaticamente hoje — vira `ActiveEffect` e soma nas
 * rolagens do RollsTab. Os demais (`damage`/`defense`/`resource`/`dc`)
 * são exibidos e viram lembrete, sem aplicação automática (nenhum ponto
 * de integração canônico existe para eles ainda — `computeDerivedStats`
 * não lê efeitos temporários; dano/defesa são resolvidos manualmente em
 * /dev/table). `manual` é sempre só lembrete.
 */
export interface TemporaryEffectModifier {
  target: "roll" | "skill" | "attribute" | "damage" | "defense" | "resource" | "dc" | "manual";
  /** Chave específica do alvo quando aplicável (ex.: recurso "pa", atributo "corpo"). */
  targetKey?: string;
  operation: "add" | "subtract" | "set" | "advantage" | "reroll" | "manual";
  value?: number;
  dice?: string;
  label?: string;
  /** Tags de rolagem afetadas (perícia/atributo/ação) — só usadas quando target é "roll"/"skill"/"attribute". */
  appliesTo?: string[];
  reminder?: string;
}

/**
 * Efeito temporário/buff canônico no personagem (checkpoint pós-v0.71,
 * PRD 9.4 "efeitos de item/talento ativos"). Resolve a pendência
 * documentada de "buff temporário com duração rastreada". Campo novo
 * e OPCIONAL (`Character.efeitos_temporarios`) — personagem antigo sem
 * ele carrega como lista vazia (normalizeCharacter), sem migration
 * (o personagem já é payload JSON). Preserva a FONTE do efeito e nunca
 * apaga o histórico: expirar/remover marca `active: false` (mesmo
 * padrão de `ActiveCondition`). Só é criado automaticamente quando o
 * payload estruturado permite (`canApplyTemporaryEffect`); efeito
 * textual vira lembrete, nunca automação falsa.
 */
export interface TemporaryEffect {
  /** uuid gerado no cliente. */
  id: string;
  sourceType: "talent" | "item" | "spell" | "surge" | "manual";
  /** slug/id da fonte na Biblioteca, quando houver. */
  sourceId?: string;
  sourceName: string;
  name: string;
  description?: string;
  /** "rounds" decrementa a cada fim de rodada; "scene" expira no fim de cena; "rest" expira no descanso longo; "manual" só sai por remoção manual. */
  durationType: "rounds" | "scene" | "rest" | "manual";
  /** Rodadas restantes — só presente quando durationType="rounds". Expira ao chegar a 0. */
  remainingRounds?: number;
  createdRound?: number;
  createdScene?: number;
  /** Como lidar com um efeito duplicado da mesma fonte — "replace"/"ignore" evitam duplicata; "stack" soma pilhas; "manual" registra lembrete quando a regra de stack não é estruturada. */
  stackingMode?: "replace" | "stack" | "ignore" | "manual";
  stacks?: number;
  maxStacks?: number;
  modifiers?: TemporaryEffectModifier[];
  reminders?: string[];
  active: boolean;
  createdAt: string;
  /** ISO de quando expirou/foi removido — null enquanto ativo. */
  endedAt?: string | null;
  /** Como saiu — "manual" (botão Remover), "rounds" (chegou a 0), "scene"/"rest" (fim de cena/descanso). */
  endedReason?: "manual" | "rounds" | "scene" | "rest";
}

export interface Character {
  /** Slugs de produtos desejados no mercado. */
  wishlist?: string[];
  /** Os seis atalhos da barra de combate, na ordem escolhida ("arma:…", "magia:…", "item:…"). Ausente = ordem automática. */
  atalhos_combate?: string[];
  nome: string;
  atributos: CharacterAttributes;
  pericias: CharacterSkills;
  /** Recursos atuais, se já existirem — opcional na ficha mínima. */
  recursos_atuais?: CharacterResources;
  /** Metadados simples e livres, incluindo schema_version. */
  metadados?: CharacterMetadata;
  /** PA gastos / reações usadas no turno atual, se já existirem. */
  estado_jogo?: CharacterGameState;
  /**
   * Condições ativas e histórico de remoções (checkpoint v0.32).
   * Inclui entradas com `ativa: false` para manter histórico simples —
   * nunca apagadas do array, só marcadas como removidas.
   */
  condicoes_ativas?: ActiveCondition[];
  /** Desfecho terminal explícito produzido por uma regra fora do Colapso, como Sufocando. */
  estado_terminal?: { tipo: "morte"; causa: string; em: string };
  /**
   * Surtos de Sobrecarga usados no dia (checkpoint v0.36, PRD 10.5) —
   * campo mínimo só para o descanso longo poder resetar algo real.
   * NÃO é o sistema de Sobrecarga completo (sem cargas visuais, sem
   * seletor de tipo de surto, sem dano psíquico, sem teste de Vontade
   * no terceiro surto) — isso é trabalho futuro. Ausente/undefined =
   * 0 (nenhum surto usado ainda).
   */
  sobrecarga_usada_dia?: number;
  /** Integridade cobrada por cada ponto acima do limite, desde o último descanso longo. */
  perdas_sobrecarga?: PerdaSobrecarga[];
  /** Integridade que a Ruptura pendente já cobrou, na hora em que o limite foi alcançado. */
  ruptura_integridade?: { antes: number; depois: number } | null;
  /** Já houve Ruptura desde o último descanso longo (alcançar o limite de novo não cria outra). */
  ruptura_desde_descanso?: boolean;
  /**
   * Ruptura pendente (checkpoint v0.37, PRD 10.6) — marcada quando o
   * personagem atinge o 3º surto de Sobrecarga no dia. Resolvida
   * separadamente no fim da cena (Marca/Traço — fora de escopo ainda).
   * Descanso NUNCA limpa isso — só a resolução de Ruptura (futura).
   */
  ruptura_pendente?: boolean;
  /** Placeholder documentado — sem modelo real de "nível de Ruptura" ainda; sempre 1 quando ruptura_pendente vira true. */
  ruptura_nivel_pendente?: number;
  /** RUPTURA 1.2: +1 no limite de Sobrecarga por Ruptura (máx. 5), já em vigor. */
  sobrecarga_limite_bonus?: number;
  /** Bônus de limite ganho numa Ruptura, que só entra no fim do próximo descanso longo. */
  sobrecarga_limite_bonus_pendente?: number;
  /** Último surto de Sobrecarga usado — só para exibição/histórico simples, não é log persistente. */
  ultimo_surto?: {
    tipo: string;
    indice: number;
    danoPsiquico: number;
    /** A Válvula de Escape tirou 1 deste dano. */
    valvula?: true;
    criadoEm: string;
  };
  /** Válvula de Escape: já usada nesta cena. Volta no fim da cena ou em qualquer descanso. */
  valvula_de_escape_usada?: boolean;
  /**
   * Colapso (checkpoint v0.38, PRD 10.7; teste/avanço/desfecho
   * automáticos de fim de rodada no v0.51) — dispara quando PV ou PE
   * chega a 0. Ausente = personagem nunca colapsou.
   */
  colapso?: {
    ativo: boolean;
    tipo: "pv" | "pe" | null;
    /** 0..3 — no 3º, teste imediato: 8+ mantém, senão morte (PV) ou coma (PE). */
    segmentos: number;
    /** Estabilizar interrompe o avanço de segmento, mas NÃO cura nem remove Inconsciente. */
    estabilizado: boolean;
    iniciadoEm?: string;
    /** null enquanto ativo. */
    encerradoEm?: string | null;
    /** true após sobreviver a um colapso (cura) — campo de cicatriz pendente de preenchimento manual (fora de escopo ainda). */
    cicatrizPendente?: boolean;
    /**
     * Desfecho terminal do 3º segmento (checkpoint v0.51) — `"morte"`
     * (colapso de PV/físico) ou `"coma"` (colapso de PE/mental).
     * Ausente/null enquanto o personagem não atingiu o desfecho. A
     * resolução narrativa final (remover da mesa, ficha de coma) fica a
     * cargo do narrador — este campo só REGISTRA o desfecho mecânico.
     */
    desfecho?: "morte" | "coma" | null;
    ultimoEvento?: string;
  };
  /**
   * Histórico de evolução (checkpoint v0.40, PRD 4.3) — append-only,
   * nunca reescrito/apagado. Cobre ganho/gasto de PM e ajustes
   * permanentes de atributo/perícia feitos em Modo Evolução.
   */
  historico_evolucao?: EvolutionHistoryEntry[];
  /**
   * Pendências de teste de resistência de fim de rodada/exposição
   * (checkpoint v0.44) ainda não resolvidas — resolvidas são removidas
   * deste array (o histórico de resolução vive em `table_logs`, não
   * aqui). Ausente/undefined = nenhuma pendência.
   */
  pending_condition_checks?: ConditionResistanceCheck[];
  /**
   * Histórico de efeitos de fim de rodada/exposição já processados
   * (checkpoint v0.44), por chave única (ver `getEndRoundEffectKey`) —
   * garante idempotência (não aplicar o mesmo dano duas vezes na mesma
   * rodada) e a cadência "uma vez por cena" de `teste_apos_exposicao`.
   * Nunca apagado.
   */
  condition_effect_history?: Record<string, ConditionEffectHistoryEntry>;
  /**
   * Rodada local do personagem (checkpoint v0.44) — incrementada pelo
   * botão "Encerrar Rodada" da própria ficha. Não é a rodada da mesa
   * (`campaigns.current_round`, v0.39): a arquitetura atual não liga os
   * dois automaticamente (ver pendência do relatório). Serve só para
   * dar um número de rodada estável aos efeitos de condição e à
   * idempotência. Ausente/undefined = 1 (primeira rodada).
   */
  current_round?: number;
  /**
   * Cena local do personagem (checkpoint v0.44) — usada só para a
   * cadência "uma vez por cena" de `teste_apos_exposicao`. Não avança
   * automaticamente neste checkpoint (sem gatilho de "encerrar cena"
   * ligado à ficha ainda) — fica sempre 1, documentado como pendência.
   * Ausente/undefined = 1.
   */
  current_scene?: number;
  /**
   * Bônus acumulado de Mana máxima por Ruptura resolvida (checkpoint
   * v0.45, PRD 10.6: "Aumenta Mana em 1d4"). Somado ao `mana_max`
   * derivado (ver `computeDerivedStats`) — nunca um número solto
   * substituindo o cálculo, e nunca altera o atributo Ânimo. Ausente =
   * 0 (nenhuma Ruptura resolvida ainda).
   */
  mana_bonus_ruptura?: number;
  /**
   * Pendências de Marca/Traço narrativos criados ao resolver uma
   * Ruptura (checkpoint v0.45, PRD 10.6) — texto livre, nunca
   * obrigatório nem validado contra uma lista oficial (que ainda não
   * existe como conteúdo da Biblioteca). Resolvidas ficam no array com
   * `status: "resolved"` (histórico simples, nunca apagadas).
   */
  pending_rupture_choices?: PendingRuptureChoice[];
  /** Até três distorções de identidade do capítulo 19, separadas de Marcas/Traços de Ruptura. */
  distorcoes_identidade?: string[];
  /** Moldura, cor e brilho do token no mapa (janela "Retrato e token"). Herdado pelos tokens do personagem. */
  token_moldura?: { moldura: string; cor: string; brilho: boolean; olhos?: [number, number] };
  /**
   * Marca que a Integridade chegou a 0 por causa de uma Ruptura
   * (checkpoint v0.45, PRD 10.6: "Se a perda final veio de Ruptura,
   * libera Última Vontade"). Nunca apaga o personagem, nunca bloqueia a
   * UI, nunca aplica narrativa automática — só um sinalizador para a
   * ficha/mesa mostrarem o aviso. Uma vez true, só volta a false por
   * ação manual futura (fora de escopo deste checkpoint).
   */
  ultima_vontade_pendente?: boolean;
  /**
   * Histórico append-only de Rupturas resolvidas (checkpoint v0.45) —
   * nunca reescrito/apagado, só para auditoria/exibição simples.
   */
  historico_ruptura?: RuptureResolvedEntry[];
  /**
   * Ruptura especial concedida por Mago de Batalha › Ascensão ao adquirir
   * o nível pela primeira vez (checkpoint talentos). Esta Ruptura NÃO
   * reduz Integridade e NÃO entra em cálculos futuros de Integridade — é
   * puramente narrativa/marcadora. Presença = já aplicada (idempotente:
   * nunca reaplicar ao carregar/remover/readquirir estado legado).
   */
  ruptura_especial_ascensao?: {
    id: string;
    nivelId: string;
    aplicadaEm: string;
    nota: string;
  };
  /**
   * Artífice › Bricolagem (checkpoint talentos) — vulnerabilidade
   * identificada em um mecanismo/estrutura/sistema, com bônus consumível
   * de +1 no PRÓXIMO teste relacionado. `consumida: true` preserva
   * histórico mínimo (nunca reaplica); uma nova vulnerabilidade
   * substitui a anterior (sempre a última registrada conta).
   */
  bricolagem_vulnerabilidade?: {
    id: string;
    nivelId: string;
    tipo: "mecanismo" | "estrutura" | "sistema_simples";
    alvoDescricao: string;
    falhaPrincipal: string;
    periciaBeneficiada: "engenharia" | "robotica";
    criadaEm: string;
    consumida: boolean;
    consumidaEm?: string;
  };
  /**
   * Artífice › Gambiarra Expressa (checkpoint talentos) — atividade
   * narrativa 1/sessão (5 minutos, sem teste estendido). Estado ativo
   * até o narrador confirmar encerramento; `talentos_estado.usos` guarda
   * a cadência "sessao" (reset manual, sem gatilho canônico de sessão).
   */
  gambiarra_expressa_ativa?: {
    id: string;
    nivelId: string;
    alvo: "estrutura" | "equipamento" | "automato";
    materialBase: string;
    criacaoOuModificacao: "criacao" | "modificacao";
    efeitoObtido: string;
    duracao: string;
    observacoes?: string;
    criadaEm: string;
  };
  /**
   * Atirador de Elite › 1 Tiro, 1 Acerto — estado canônico de Mirar
   * (checkpoint talentos). Criado quando o jogador CONFIRMA o resultado
   * do teste de Mirar (sucesso/crítico); expira no fim da rodada
   * (`criadaNaRodada` comparado à rodada atual — sem relógio de rodada
   * canônico, `expirada` também pode ser marcada manualmente).
   * `consumido: true` preserva o registro para a rolagem que o usou
   * (mesmo critério de `bricolagem_vulnerabilidade` — nunca remove
   * retroativamente o efeito da rolagem que acabou de consumi-lo).
   */
  mirar_ativo?: {
    id: string;
    nivelId: string;
    resultado: "sucesso" | "critico";
    bonus: number;
    criadaNaRodada: number | null;
    criadaEm: string;
    consumido: boolean;
  };
  /**
   * Rúnico › Entalhe Rápido — tentativa pendente de confirmação por
   * instância de item (checkpoint talentos, Fase 1 — revisão). Antes
   * vivia só em estado local do componente (`useState`), então um reload
   * no meio do fluxo (1 PA já gasto, teste ainda não confirmado) perdia o
   * registro sem devolver o PA nem permitir confirmar depois — persistido
   * aqui para sobreviver a salvar/recarregar como qualquer outro estado
   * de talento em andamento (mesmo critério de `mirar_ativo`).
   */
  entalhe_rapido_tentativas?: Record<string, { mode: "instalar" | "remover"; alvo: string; cd: number }>;
  /**
   * Totem › Benção (N1) — token concedido por um aliado com o talento
   * (checkpoint talentos, Fase 1). "O primeiro teste realizado" DESDE a
   * concessão consome o token (promove falha_limitada→sucesso_limitado
   * se for o caso) — vive no personagem que RECEBE, não em quem concede,
   * já que é o próximo teste do recebedor que importa.
   */
  bencao_token_ativo?: { origem: string; concedidoEm: string };
  /**
   * Berserker › Último Fôlego (N3, checkpoint talentos, Fase 3) — marca que a
   * prevenção de queda a 0 PV está ativa nesta cena. Consumido em "Encerrar
   * Cena" (`resolveCampaignEndSceneForCharacters`, `endScene.ts`): se o
   * personagem ainda estiver de pé (PV > 0) quando a cena terminar, o PV é
   * forçado a 0 mesmo que tenha se curado — a cura NÃO impede essa queda
   * final (regra explícita do payload).
   */
  ultimo_folego_ativo?: { ativadoEm: string; cena: number };
  /**
   * Estrategista › Falcão (N1, checkpoint talentos, Fase 5) — token de +2 real
   * concedido a um aliado (vive no RECEBEDOR, mesmo padrão de `bencao_token_ativo`),
   * consumido na próxima rolagem que ele confirmar.
   */
  falcao_token_ativo?: { origem: string; alvoDescricao: string; valor: number; concedidoEm: string };
  /**
   * Estrategista › Briefing de Campo (N2, checkpoint talentos, Fase 5) — perícia
   * designada para ESTE personagem (vive no RECEBEDOR); consumida no primeiro
   * rerroll usado nessa perícia.
   */
  briefing_campo_ativo?: { periciaId: string; origem: string; bonus: number; concedidoEm: string };
  /**
   * Manipulador › Entrelinhas (N2, checkpoint talentos, Fase 6) — vulnerabilidade
   * descoberta contra UMA criatura (vive no CASTER, nunca em outro personagem — o
   * benefício é sempre próprio); +valor no PRÓXIMO teste de Influência do caster
   * contra essa criatura, consumido por confirmação em RollsTab. Também é o
   * requisito de Puxar os Fios (mesma criatura).
   */
  entrelinhas_ativo?: { alvoNome: string; descoberta: string; valor: number; concedidoEm: string };
  /**
   * Malabarista › Espetáculo Mortal (N3, checkpoint talentos, Fase 10) — sequência
   * armada (3 armas leves de Arremesso já consumidas do inventário); promove
   * falha_limitada→sucesso_limitado no PRÓXIMO teste de Pontaria, consumido por
   * confirmação em RollsTab.
   */
  espetaculo_mortal_ativo?: { opcao: "convergencia" | "dispersao"; concedidoEm: string };
  /**
   * Mercador › Caderneta de Dívida (N2, checkpoint talentos, Fase 12) — registro
   * real de compras fiadas (1x/sessão, item até raridade Rara, saldo pode ficar
   * negativo/insuficiente). Cada entrada é uma dívida persistida com fornecedor,
   * item, preço total, valor efetivamente pago no ato e saldo devido; `quitada`
   * marca quando o jogador/narrador registra o pagamento do restante.
   */
  dividas_mercador?: {
    id: string;
    fornecedor: string;
    itemSlug: string;
    itemNome: string;
    precoTotal: number;
    valorPago: number;
    saldoDevido: number;
    sessao: string;
    criadaEm: string;
    quitada: boolean;
    quitadaEm?: string;
  }[];
  /**
   * Mercador › Rede de Favores (N3, checkpoint talentos, Fase 12) — PN aliado
   * temporário recrutado (1x/sessão); o uso NÃO é reembolsado ao encerrar (regra
   * explícita do payload). `ativo=false` marca que o vínculo foi encerrado
   * manualmente pelo jogador/narrador.
   */
  rede_de_favores_ativa?: {
    id: string;
    nomePn: string;
    papel: string;
    tipoPagamento: "favor" | "promessa" | "pagamento_simbolico";
    duracao: string;
    notas: string;
    sessao: string;
    criadaEm: string;
    ativo: boolean;
    encerradaEm?: string;
  };
  /**
   * Rato de Rua › Zé da Esquina (N1, checkpoint talentos, Fase 13) — histórico de
   * contatos invocados (1x/missão, cadência sem reset automático — mesmo caso de
   * "sessao"/"combate", reset manual do narrador). Resolução é pontual (não tem
   * "ativo" — o contato resolve a complicação menor no ato e a cena segue).
   */
  ze_da_esquina_registros?: {
    id: string;
    contato: string;
    tipo: "informacao" | "abrigo" | "recurso_imediato";
    complicacaoResolvida: string;
    notas: string;
    criadoEm: string;
  }[];
  /**
   * Rato de Rua › Gato de Telhado (N2, checkpoint talentos, Fase 13) — local seguro
   * ativo (1x/dia, reset automático em Novo Dia/descanso longo). `ativo=false` marca
   * que o grupo deixou o local (encerrado manualmente).
   */
  gato_de_telhado_ativo?: {
    id: string;
    local: string;
    personagensProtegidos: string[];
    criadoEm: string;
    ativo: boolean;
    encerradoEm?: string;
  };
  /**
   * Rato de Rua › Saída dos Fundos (N3, checkpoint talentos, Fase 13) — escape
   * narrativo real (1x/dia, reset automático em Novo Dia/descanso longo). Protege
   * contra captura/morte/rendição NA CENA do escape; `ativo=false` marca que a
   * proteção foi encerrada manualmente (a cena de risco passou).
   */
  saida_dos_fundos_ativa?: {
    id: string;
    situacaoDeRisco: string;
    rotaOuMetodo: string;
    consequenciaMenor: string;
    criadoEm: string;
    ativo: boolean;
    encerradoEm?: string;
  };
  /**
   * Droneiro › drone registrado (checkpoint "Catálogo oficial de drones e
   * robôs consumido pela ficha") — `modeloSlug` referencia o modelo
   * publicado na Biblioteca (`content_type: "companion_model"`, categoria
   * "drone"); `modelo`/`acoes` continuam sendo um SNAPSHOT materializado no
   * momento do registro (texto editável, preenchido a partir do catálogo
   * quando `modeloSlug` é informado, mas não sincronizado automaticamente
   * se o modelo publicado mudar depois). Drone NÃO tem PA próprio — a fonte
   * (docs/fontes/DRONES E ROBÔS....md) não define esse stat: quem paga as
   * ações do drone é sempre o operador, usando o PA do PRÓPRIO personagem
   * (`estado_jogo.pa_gastos`). O bônus de +1 PA de Sinal Limpo (Droneiro N1)
   * vive no personagem operador — ver `Character.sinal_limpo_bonus_ativo`,
   * nunca nesta instância.
   */
  drones?: {
    id: string;
    nome: string;
    modeloSlug?: string;
    modelo: string;
    controlador: string;
    estado: "ativo" | "inativo";
    acoes: string;
    ativadoNestaCena: boolean;
    gatilho: { descricao: string; acaoAssociada: string; ocorrido: boolean } | null;
    pareamento: { grupoId: string; modo: "pareada" | "independente" } | null;
  }[];
  /**
   * Mecatrônico › robô registrado (checkpoint "Catálogo oficial de drones e
   * robôs consumido pela ficha") — `modeloSlug` referencia o modelo
   * publicado na Biblioteca (categoria "robo"); `modelo`/`acaoAutonoma`
   * continuam um SNAPSHOT materializado no registro, mesmo critério do
   * drone acima. Robôs SÃO autônomos e têm PA próprio real
   * (`paAtual`/`paMaximo`, definidos pela fonte — 3 na maioria, 5 no
   * Ceifador) — isso não muda. Robôs agem por iniciativa própria quando
   * `estado="programado"` (autonomia real, diferente do drone que sempre
   * depende de comando direto). `primeiroTesteBonusDisponivel` é o +1 de
   * Chave de Arranque no PRIMEIRO teste da cena (consumido manualmente —
   * não há pipeline de rolagem para robôs autônomos neste app).
   * `marchaDuplaAtivaNestaRodada` expira em Encerrar Rodada; `overclockAtiva`
   * expira em Encerrar Cena.
   */
  robos?: {
    id: string;
    nome: string;
    modeloSlug?: string;
    modelo: string;
    programador: string;
    estado: "programado" | "nao_programado";
    paAtual: number;
    paMaximo: number;
    acaoAutonoma: string;
    ordens: string;
    primeiroTesteBonusDisponivel: boolean;
    marchaDuplaAtivaNestaRodada: boolean;
    overclockAtiva: boolean;
  }[];
  /**
   * Droneiro › Sinal Limpo (N1, checkpoint "Catálogo oficial de drones e
   * robôs consumido pela ficha") — token de uso único no OPERADOR (mesmo
   * padrão de `bencao_token_ativo`/`falcao_token_ativo`), nunca no drone.
   * Concede +1 PA ao personagem, utilizável SÓ para controlar o drone
   * `droneId` nesta rodada — não acumula, não vira PA do drone, não paga
   * ações comuns do personagem nem de outro drone. Expira (`null`) ao fim
   * da rodada (`expireSinalLimpoBonus`). O gasto em si é assistido/manual
   * nesta fase: não existe executor de ações de controle de drone que
   * bloqueie mecanicamente o uso indevido — a restrição é só exibida na UI.
   * Utilizável 1x/cena (controlado por `talentos_estado.usos`, chave própria
   * do talento, inalterado por este campo).
   */
  sinal_limpo_bonus_ativo?: { droneId: string } | null;
  /**
   * Tecelão › modelo mínimo de Trama (checkpoint talentos, Fase 16) — sem
   * automação do minijogo completo de hacking ("18. TECENDO A MALHA": grid de
   * espaços/níveis, protocolos, comandos, CD por classificação); só o estado
   * real necessário para as 3 habilidades do talento. Bloqueios/Nós/presenças
   * hostis são texto livre (nomes descritivos, sem ficha própria estruturada
   * no conteúdo canônico). `limiteDeteccao` é capturado da classificação
   * canônica quando reconhecida (Civil=8, Corporativa=6, Imperial=4);
   * `null` para trama customizada/não classificada — nesse caso
   * `detecaoAcionada` só muda por confirmação manual do narrador, nunca por
   * comparação automática contra um limite inventado.
   */
  trama_ativa?: {
    id: string;
    nome: string;
    classificacao: string;
    limiteDeteccao: number | null;
    niveisRevelados: number;
    posicaoAtual: string;
    bloqueios: string[];
    nos: string[];
    presencasHostis: string[];
    ramAtual: number;
    ramMaximo: number;
    paGastosNaTrama: number;
    deteccaoAtual: number;
    detecaoAcionada: boolean;
    rastro: number;
    protocolosUsados: string[];
    iniciadaEm: string;
    ativa: boolean;
    encerradaEm?: string;
  };
  /**
   * Sorrateiro › estado real de Furtividade (checkpoint talentos, Fase 3)
   * — entrada/saída manual (narrativa, sem teste estruturado próprio para
   * "entrar"; testes de Furtividade em si usam a perícia normalmente,
   * ver `getMarginPromotions` para Passo Fantasma). Camuflagem Óptica
   * (N2) usa `plausibleCoverConfirmed` para permitir manter o estado após
   * um movimento exposto; Ataque Fatal (N3) consome/encerra ao declarar
   * o ataque de saída.
   */
  furtividade_ativa?: {
    active: boolean;
    source: string;
    enteredAt: string;
    plausibleCoverConfirmed: boolean;
    detected: boolean;
    exitReason: string | null;
  };
  /**
   * Talentos adquiridos (checkpoint v0.48, PRD 12) — um item por NÍVEL
   * adquirido (não uma pilha de "nível máximo"). Data-driven a partir
   * de `content_documents` (content_type="talent") — nunca lista
   * talentos manualmente. Ausente = nenhum talento adquirido ainda.
   */
  talentos_adquiridos?: {
    id: string;
    talentoId: string;
    nivelId: string;
    nivel: number;
    adquiridoEm: string;
  }[];
  /**
   * Estado operacional de talentos (checkpoint pós-v0.63, "segunda
   * camada") — contadores de uso por cadência e toggles ligados.
   * Chave = `${nivelId}:${efeitoIndex}`. `usos[key].cadencia` é copiada
   * do payload no momento do uso para o reset não depender do catálogo.
   * NUNCA guarda regra — só contadores/flags de instância.
   */
  talentos_estado?: {
    usos?: Record<string, { usados: number; cadencia: string | null; atualizadoEm: string }>;
    toggles?: Record<string, boolean>;
    /**
     * Reservas de recurso próprio de talento (checkpoint canônico —
     * engine de operação). Chave = `${nivelId}:${efeitoIndex}` do efeito
     * que define o recurso (ex.: dados de gatilho do Pistoleiro). Só
     * contadores de instância — nunca regra. `disponivel` é derivado do
     * `max` do payload quando ausente.
     */
    recursos?: Record<string, { disponivel: number; max: number; cadenciaRecuperacao: string | null; atualizadoEm: string }>;
    /**
     * Oportunidades contextuais pendentes que precisam SOBREVIVER a
     * reload (checkpoint canônico — engine de operação). Oportunidades
     * efêmeras derivadas do estado atual NÃO entram aqui (são
     * recalculadas). Só o que o narrador precisa resolver depois. Nunca
     * guarda regra — só o ponteiro para o talento + rótulo + contexto.
     */
    oportunidades?: {
      id: string;
      talentoNome: string;
      nivelId: string;
      efeitoIndex: number;
      rotulo: string;
      contexto?: string;
      criadaEm: string;
    }[];
  };
  /**
   * Carteira (checkpoint v0.49, PRD 13.1) — três saldos separados,
   * nunca uma soma única. Ausente = 0 em todos.
   */
  carteira?: {
    aretz_informal: number;
    cdi: number;
    cdi_craqueada: number;
  };
  /**
   * Inventário (checkpoint v0.49, PRD 13) — instâncias ligadas a
   * modelos publicados da Biblioteca (content_type="item"), nunca uma
   * lista hardcoded. Ausente = nenhum item ainda.
   */
  inventario?: {
    id: string;
    itemSlug: string;
    itemNome: string;
    categoria: string;
    /** subtipo do modelo no momento da compra (ex.: "corpo_a_corpo") — checkpoint v0.56, usado só para checar compatibilidade de runa. */
    subtipo?: string;
    quantidade: number;
    /** Handout de item que virou este item (id da página). Ver `lib/campaign/handoutItem.ts`. */
    origemHandout?: string;
    /** Mesmo vocabulário de `ItemLoadoutState` (inventory.ts), repetido
        aqui porque `Character` não importa daquele módulo. "abrigo" =
        guardado fora do corpo (não pesa) — ver carga.ts. */
    estado: "equipado" | "empunhado" | "acesso_rapido" | "mochila" | "abrigo";
    /** Encaixe escolhido no Equipamento (mão/posição) — ver `setItemEmEncaixe`. */
    municaoCarregadaSlug?: string;
    /** Fonte de recarga padrão da arma (tipo + lugar) — ver `reloadSources.ts`. */
    fonteRecargaPadrao?: { local: "suporte" | "acesso_rapido" | "mochila"; contentSlug: string };
    encaixeEscolhido?: import("./inventory").EncaixeEscolhido;
    adquiridoEm: string;
    precoPago?: number;
    /** Preço por unidade editado na ficha — ver `precoDaInstancia`. */
    precoProprio?: number;
    /**
     * Runas instaladas nesta instância de item (checkpoint v0.56) —
     * referência ao MODELO publicado (content_type="rune") por slug,
     * nunca uma cópia do payload. Ausente = nenhuma runa instalada
     * ainda. Sem efeito mecânico (isso é escopo futuro).
     */
    runasInstaladas?: {
      id: string;
      runeContentId: string;
      installedAt: string;
      notas?: string;
      /** Rúnico › Gatilho Rúnico — ativa/inativa sem PA. Ausente = ativa. */
      ativa?: boolean;
    }[];
    /**
     * Propriedades/estados técnicos pertencem à INSTÂNCIA. Ausência em
     * payload legado normaliza para arrays vazios; não geram ActiveEffect.
     */
    propriedadesTecnicas?: TechnicalItemPropertyInstance[];
    estadosTecnicos?: TechnicalItemState[];
    /**
     * Equipamento defensivo (checkpoint v0.58) — `true` quando esta
     * instância é a fonte ATIVA de MIT/PD do personagem. Só uma
     * instância por `equipamentoSlot` fica ativa por vez.
     */
    equipadoDefensivo?: boolean;
    equipamentoSlot?: "armadura" | "escudo";
    mitAtual?: number;
    /** MIT de cada região quando a armadura cobre mais de uma. */
    mitPorRegiao?: Record<string, number>;
    pdAtual?: number;
    /** Munição atual no carregador/câmara (checkpoint v0.59) — armas de fogo e bestas. */
    municaoAtual?: number;
    /**
     * Presente só em instâncias de Aljava (checkpoint v0.60) — stacks
     * de flechas agrupadas por tipo. Um personagem pode ter várias
     * Aljavas; cada instância carrega seu próprio `aljava`.
     */
    aljava?: {
      tipo?: "aljava" | "cartucheira";
      autoalimentadora?: boolean;
      capacidade: number;
      stacks: { contentSlug: string; nome: string; quantidade: number; pesoCapacidade?: number }[];
    };
    /** Em instâncias de ARCO (checkpoint v0.60): id da Aljava usada para atacar. */
    selectedAljavaInstanceId?: string;
    /** Em instâncias de ARCO (checkpoint v0.60): slug do tipo de flecha ativo. */
    selectedFlechaSlug?: string;
    /** Cargas restantes deste item físico (checkpoint pós-v0.58, uso de farmácia/granadas com `cargas_max`). Ausente = assume `item.cargasMax` na primeira leitura. */
    cargasAtual?: number;
    /**
     * Toque de Midas (Artífice N2) — efeito temporário nesta instância
     * real do inventário (ver `InventoryItemInstance.toqueDeMidas` em
     * inventory.ts para os helpers). Vive na instância, então acompanha
     * o item ao equipar/transferir/recarregar a página. `active: false`
     * preserva o histórico (nunca apaga) — todo cálculo real usa
     * `isItemTemporaryEffectActive` (active E dentro do prazo), nunca só
     * a presença do campo.
     */
    toqueDeMidas?: {
      id: string;
      sourceTalentId: string;
      sourceCharacterId: string | null;
      appliedAt: string;
      expiresAt: string;
      active: boolean;
      itemCategory: "arma" | "armadura" | "escudo" | "ferramenta_dispositivo";
      modifiers: { ataque?: number; dano?: number; mit?: number; testeRelacionado?: number };
      /** Só escudo: PD temporário total concedido (3) e já consumido — nunca soma ao PD-base. */
      temporaryPdGranted?: number;
      temporaryPdConsumed?: number;
      /** Só ferramenta/dispositivo: perícia/contexto escolhido para o +1. */
      relatedSkill?: string;
    };
    /**
     * Rúnico › Sobregravação (N3) — autorização de acesso aos espaços
     * extras desta instância (ver `InventoryItemInstance.sobregravacao`
     * em inventory.ts para os helpers). Vive na instância, então
     * acompanha transferência.
     */
    sobregravacao?: {
      ownerCharacterId: string;
      instructedAllyIds: string[];
      multiplicador: number;
      accessGrantedCharacterIds?: string[];
      appliedAt: string;
    };
  }[];
  /**
   * Magias aprendidas individualmente (checkpoint v0.50.1/v0.50.2) —
   * cada magia precisa ser aprendida separadamente para poder ser
   * conjurada (mesmo padrão de `talentos_adquiridos`, v0.48). A
   * vertente "conhecida" é DERIVADA daqui (`getKnownVertentes`, ver
   * `spells.ts`) — não existe campo/passo separado de "conhecer
   * vertente". Ausente = nenhuma magia aprendida ainda.
   */
  magias_aprendidas?: {
    id: string;
    spellSlug: string;
    aprendidaEm: string;
    /** Veio da magia adicional do Ranking (ver `escolhasMagia.ts`). */
    escolha?: "ranking";
  }[];
  /**
   * Nível investido por vertente (checkpoint pós-v0.69) — chave é o
   * slug da vertente (ex.: "cinetica", "sinaptica"), valor é o nível
   * (0 = nenhum investimento ainda). Usado para calcular a CD de
   * resistência das magias da vertente (regra do VTT: CD = 6 + nível —
   * NUNCA 5 + nível) e para sinalizar magias além do nível investido.
   * Ausente/sem entrada para uma vertente = nível DESCONHECIDO (não
   * 0!) — preserva compatibilidade com personagens antigos que já
   * aprenderam magias antes deste campo existir (`getKnownVertentes`
   * continua sendo a fonte de "vertente conhecida"; este campo é só o
   * nível numérico, opcional e aditivo).
   */
  niveis_vertente?: Record<string, number>;
  /**
   * Escalpos instalados (checkpoint v0.54, PRD §0/2.1/4/8/11 —
   * instância passiva, sem efeito mecânico ainda) — referencia o
   * MODELO publicado na Biblioteca (`content_type="escalpo"`,
   * `listEscalpos()`) por slug, nunca uma cópia do payload. Ausente =
   * nenhum escalpo instalado ainda. Runas em item ficaram fora deste
   * checkpoint (Caso B — ver relatório): `InventoryItemInstance` ainda
   * não tem um conceito de "slot" validável para runa, e forçar isso
   * agora arriscaria inventar uma regra de compatibilidade.
   */
  escalpos_instalados?: {
    id: string;
    /** slug do content_documents (content_type="escalpo"). */
    contentId: string;
    nomeCustomizado?: string;
    notas?: string;
    regiaoArs?: "bracos" | "cabeca" | "pernas" | "tronco";
    arsAtiva?: boolean;
    arsMitAtual?: number;
    desgaste?: 0 | 1 | 2;
    instaladoEm: string;
    /** Item que saiu do inventário na instalação — volta para a mochila se ela for removida. */
    itemOrigem?: import("./inventory").InventoryItemInstance;
    modulos?: import("./inventory").InventoryItemInstance[];
  }[];
  /**
   * Efeitos temporários/buffs ativos e histórico (checkpoint pós-v0.71)
   * — modelo canônico com duração rastreada (ver `TemporaryEffect` e
   * `temporaryEffects.ts`). Inclui entradas com `active: false` para
   * manter histórico (mesmo padrão de `condicoes_ativas`). Ausente =
   * lista vazia (personagem antigo compatível, sem migration).
   */
  efeitos_temporarios?: TemporaryEffect[];
}

/**
 * Pendência de Marca/Traço narrativo de uma Ruptura resolvida
 * (checkpoint v0.45, PRD 10.6) — ver `src/lib/character/rupture.ts`.
 */
export interface PendingRuptureChoice {
  id: string;
  ruptureLevel: number;
  scene: number;
  createdAt: string;
  status: "pending" | "resolved";
  marca?: string;
  traco?: string;
  resolvedAt?: string;
}

/** Uma entrada do histórico de Ruptura resolvida (checkpoint v0.45). */
export interface RuptureResolvedEntry {
  id: string;
  scene: number;
  ruptureLevel: number;
  integridadeAntes: number;
  integridadeDepois: number;
  manaMaxBonusAntes: number;
  manaMaxBonusDepois: number;
  manaBonusAplicado: number;
  pendingChoiceId: string;
  ultimaVontadePendente: boolean;
  resolvidoEm: string;
  /** RUPTURA 1.2 (cap. 18): Marca escolhida (`MARCAS_RUPTURA`). */
  marcaId?: string;
  /** Magia presa à Marca, quando ela pede uma (Manejo Intuitivo). */
  marcaMagia?: string;
  /** Traço pelo par do sorteio: tipo 1–4 (1d4), número 1–8 (1d8). */
  traco?: { tipo: number; numero: number };
}

export type EvolutionHistoryEntryTipo = "ganho" | "gasto" | "ajuste";

export interface EvolutionHistoryEntry {
  id: string;
  tipo: EvolutionHistoryEntryTipo;
  /** PM ganhos/gastos — 0 para entradas "ajuste" (atributo/perícia, sem custo de PM fechado ainda). */
  quantidade: number;
  descricao: string;
  /** Ex.: "atributo:corpo", "pericia:luta" — só presente em "ajuste". */
  campoAfetado?: string;
  antes?: number;
  depois?: number;
  criadoEm: string;
  criadoPor: "character_sheet";
}

// ---------------------------------------------------------------------
// Persistência (tabela `characters`, migration 0002_characters.sql)
// ---------------------------------------------------------------------

/** Linha completa da tabela `characters`. payload é o Character inteiro. */
export interface CharacterRecord {
  id: string;
  name: string;
  owner_label: string | null;
  status: string;
  payload: Character;
  created_at: string;
  updated_at: string;
  /** Mesa a que o personagem pertence (migration 0011). Null = legado/sem mesa. */
  campaign_id: string | null;
  /**
   * Conta que criou o registro (migration 0011). Fase 1 (revisão 4):
   * só é considerado para autorização quando `campaign_id` é null
   * (personagem solto) — nunca contorna o controle em personagem de
   * campanha, mesmo com valor residual (ver `character_controllers`
   * para quem controla o quê dentro de uma campanha).
   */
  owner_id: string | null;
  /** Momento em que foi arquivado (migration 0012). Null = ativo/vivo. */
  archived_at: string | null;
  /**
   * Avatar da ficha (0105). Opcional no tipo porque nem toda leitura
   * pede a coluna — quem faz `select()` inteiro recebe, e é dela que o
   * token herda a cara quando não tem retrato próprio.
   */
  avatar_image_id?: string | null;
  /** Avatar do personagem sem campanha, no bucket da conta (`lib/character/avatarPessoal`). */
  avatar_path?: string | null;
  /**
   * Campanha para a qual o dono pediu entrada, enquanto o narrador não
   * aceita nem recusa. Só existe em personagem solto (`campaign_id` nulo).
   */
  pending_campaign_id?: string | null;
  pending_requested_at?: string | null;
}

// ---------------------------------------------------------------------
// Fórmulas de derivados, como vêm em regras_personagem.derivados[].formula
// ---------------------------------------------------------------------

export type FormulaNode =
  | { const: number }
  | { ref: "atributo" | "derivado"; id: string }
  | { op: "+" | "-" | "*" | "/"; args: FormulaNode[] };

/** ids dos 8 derivados básicos cobertos pela ficha mínima. */
export const DERIVED_IDS = [
  "pv_max",
  "pe_max",
  "mana_max",
  "integridade_max",
  "reacoes_por_rodada",
  "andar_m",
  "correr_m",
  "pa_max",
] as const;

export type DerivedId = (typeof DERIVED_IDS)[number];

export type DerivedStats = Record<DerivedId, number>;

// ---------------------------------------------------------------------
// Subconjunto do payload de regras_personagem usado pela ficha mínima
// ---------------------------------------------------------------------

export interface AttributeDefinition {
  id: string;
  nome: string;
  abreviacao?: string;
  valor_minimo: number;
  valor_maximo: number;
}

export interface SkillDefinition {
  id: string;
  nome: string;
  atributo_primario: string;
  valor_minimo: number;
  valor_maximo: number;
  /** Resumo de uma linha (tooltip da ficha). Opcional: regras antigas não trazem. */
  descricao_curta?: string;
  /** Atributos que também valem, e em que situação. */
  atributos_alternativos?: { atributo: string; contexto: string }[];
}

export interface DerivedDefinition {
  id: string;
  nome: string;
  abreviacao?: string;
  categoria: string;
  unidade?: string;
  formula: FormulaNode;
  formula_label?: string;
}

export interface CharacterRulesPayload {
  atributos: AttributeDefinition[];
  pericias: SkillDefinition[];
  derivados: DerivedDefinition[];
  /**
   * Orçamentos de criação de personagem (checkpoint v0.41) — vêm do
   * payload real de `regras_personagem.criacao_personagem`
   * (confirmado via inspeção do conteúdo publicado: pontos_adicionais
   * de atributo = 3, teto de criação = 3, pontos de perícia = 25,
   * aretz iniciais = 5000). Todos opcionais — o assistente cai em
   * fallback documentado se o campo específico não vier no payload
   * (nunca inventa um número diferente do que já existe no PRD).
   */
  criacao_personagem?: {
    atributos?: { valor_inicial?: number; pontos_adicionais?: number; maximo_na_criacao?: number };
    pericias?: { pontos_totais?: number; maximo_na_criacao?: number };
    pa_base?: number;
    inventario?: { aretz_iniciais?: number };
  };
  /**
   * Regra canônica de Colapso (checkpoint v0.51, achado A3 da auditoria
   * v0.50) — vem do payload real de `regras_personagem.colapso`
   * (`db_regras_personagem_normalizado_v1_4.json`). Subconjunto mínimo
   * lido por `resolveCollapseEndRound` (collapse.ts): qual atributo
   * testar e o limiar de falha por recurso (`gatilhos`), e o desfecho
   * do teste imediato do 3º segmento (`terceiro_segmento`). Ausente =
   * `resolveCollapseEndRound` não inventa teste nem desfecho (fallback
   * defensivo).
   */
  colapso?: CollapseRulesPayload;
  /**
   * Regra canônica de Sobrecarga (checkpoint pós-v0.65) — vem do payload
   * real de `regras_personagem.sobrecarga`. Subconjunto lido por
   * `useOverloadSurge`/`getOverloadWillTestRule` (overload.ts): máximo
   * de cargas por dia, dado do dano imediato do surto e o teste do 3º
   * surto. Ausente = fallbacks defensivos idênticos aos valores atuais
   * do PRD (3 cargas, 1d4, Vontade CD 7, Atordoado 1 rodada).
   */
  sobrecarga?: OverloadRulesPayload;
}

export interface PerdaSobrecarga {
  /** O ponto que cobrou (ex.: 4 com limite 3). */
  ponto: number;
  perda: number;
  /** Foi este ponto que levou a Integridade a 0. */
  ultimaVontade: boolean;
}

export interface OverloadRulesPayload {
  cargas_maximas_por_dia?: number;
  recupera_em?: string;
  surto?: {
    dano_imediato?: { dado?: string; tipo_dano?: string };
    /** Declarado `true` no conteúdo, mas o RECURSO-alvo do dano psíquico não é estruturado — aplicação continua manual (pendência de conteúdo). */
    aplicar_dano_na_hora?: boolean;
    [key: string]: unknown;
  };
  terceiro_surto?: {
    momento_teste?: string;
    teste?: { pericia?: string; cd?: number };
    falha?: { aplicar_condicao?: string; duracao?: string };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * `payload_automacao`-equivalente de Colapso — não vem de
 * `content_documents` (não é uma condição da Biblioteca), mas do
 * mesmo singleton `character_rule` acima. `falha_se_menor_que`: abaixo
 * disso no teste de fim de rodada avança 1 segmento; 7+ mantém (PRD
 * 10.7). `terceiro_segmento` é aberto (`[key: string]: unknown`)
 * porque o limiar do teste imediato vem codificado no NOME da chave
 * (ex.: `"resultado_8"` → 8, ver `parseTerceiroSegmentoThreshold` em
 * collapse.ts) — evita hardcoded "8" no código.
 */
export interface CollapseGatilhoTeste {
  atributo: string;
  falha_se_menor_que: number;
}

export interface CollapseGatilho {
  recurso: "pv" | "pe";
  /** "fisico" | "mental" — chave usada em `terceiro_segmento.falha` para achar o desfecho certo. */
  tipo: string;
  condicao?: string;
  teste_fim_rodada: CollapseGatilhoTeste;
}

export interface CollapseTerceiroSegmentoRules {
  teste_imediato?: boolean;
  /** ex.: `{ fisico: "morte", mental: "coma_profundo_fora_de_jogo" }`. */
  falha?: Record<string, string>;
  [key: string]: unknown;
}

export interface CollapseRulesPayload {
  segmentos?: number;
  gatilhos?: CollapseGatilho[];
  terceiro_segmento?: CollapseTerceiroSegmentoRules;
}
