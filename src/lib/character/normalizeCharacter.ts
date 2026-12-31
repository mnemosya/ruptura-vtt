import { characterDerivedFormulas, computeDerivedStats } from "./derived";
import { sincronizarCondicoesDoColapso } from "./collapse";
import { estiloTokenDe } from "../vtt/estiloToken";
import { normalizeItemTechnicalState } from "./inventory";
import { periciaAtual, trocaDaFicha, trocarNaProgressao, trocarNoBriefing, trocarPericias } from "./periciasRenomeadas";
import type {
  ActiveCondition,
  Character,
  CharacterAttributes,
  CharacterGameState,
  CharacterMetadata,
  CharacterResources,
  ConditionEffectHistoryEntry,
  ConditionResistanceCheck,
  DerivedStats,
  EvolutionHistoryEntry,
  PendingRuptureChoice,
  RuptureResolvedEntry,
} from "./types";

const DEFAULT_NOME = "Personagem sem nome";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Normaliza um payload de personagem vindo do banco (ou de qualquer
 * fonte externa), aceitando payload antigo/incompleto sem quebrar.
 *
 * Regras:
 *   - não inventa mecânicas: só preenche o que já existe no schema
 *     atual (nome, atributos, perícias, recursos_atuais, metadados);
 *   - não apaga campos desconhecidos do payload — eles são preservados
 *     via spread, para sobreviver a uma futura adição de inventário/
 *     magia/combate sem perder dados já gravados;
 *   - recursos_atuais AUSENTES (pv/pe/mana/integridade) são preenchidos
 *     com os _max correspondentes — nunca sobrescreve um valor que já
 *     existia. Se `derived` for passado (já calculado com as fórmulas
 *     reais de regras_personagem), usa esses valores; caso contrário
 *     (checkpoint v0.45.1 — bug de personagem legado/incompleto virando
 *     "Integridade 0"/"fim da ficha" por ausência de campo, não por
 *     estado real), calcula um fallback aqui mesmo via
 *     `computeDerivedStats(atributos, null, ...)` — que já cai nas
 *     fórmulas fixas de `derived.fallback.ts` (ex.: Integridade
 *     máxima = 10 + Ânimo×2, PRD 10.1) quando não há payload de regras.
 *     Nunca deixa pv/pe/mana/integridade undefined à toa;
 *   - garante estado_jogo (pa_gastos/reacoes_usadas) com padrão 0 quando
 *     ausente, preservando campos desconhecidos dentro do objeto e
 *     qualquer valor já existente (nunca reseta um contador salvo).
 */
export function normalizeCharacter(character: unknown, derived?: DerivedStats): Character {
  const raw = isPlainObject(character) ? character : {};
  // Maquinista foi substituído por Roboticista no livro v1.2. Personagens
  // antigos conservam seu Ranking, mas passam a usar a subclasse vigente.
  const progressaoSalva = isPlainObject(raw.progressao) && raw.progressao.classe_id === "tecnico" && raw.progressao.subclasse_id === "maquinista"
    ? { ...raw.progressao, subclasse_id: "roboticista" }
    : raw.progressao;

  const nome = typeof raw.nome === "string" && raw.nome.trim() !== "" ? raw.nome : DEFAULT_NOME;

  const atributosRaw = isPlainObject(raw.atributos) ? raw.atributos : {};
  const atributos: CharacterAttributes = {
    corpo: typeof atributosRaw.corpo === "number" ? atributosRaw.corpo : 1,
    mente: typeof atributosRaw.mente === "number" ? atributosRaw.mente : 1,
    animo: typeof atributosRaw.animo === "number" ? atributosRaw.animo : 1,
  };

  // Balística e Precisão viraram Pontaria (o maior valor) e Finesse (o menor).
  const periciasSalvas = isPlainObject(raw.pericias) ? (raw.pericias as Record<string, number>) : {};
  const troca = trocaDaFicha(periciasSalvas);
  const pericias = trocarPericias(periciasSalvas, troca);
  const progressao = trocarNaProgressao(progressaoSalva, troca);
  const briefing = isPlainObject(raw.briefing_campo_ativo) && typeof raw.briefing_campo_ativo.periciaId === "string"
    ? { ...raw.briefing_campo_ativo, periciaId: periciaAtual(raw.briefing_campo_ativo.periciaId) }
    : null;

  const metadadosRaw = isPlainObject(raw.metadados) ? trocarNoBriefing(raw.metadados) : {};
  const metadados: CharacterMetadata = {
    ...metadadosRaw,
    schema_version: typeof metadadosRaw.schema_version === "number" ? metadadosRaw.schema_version : 1,
  };

  // mana_bonus_ruptura (checkpoint v0.45) precisa ser lido ANTES do
  // fallback de derivados abaixo, para o bônus de Mana por Ruptura
  // entrar no cálculo mesmo quando `derived` não foi passado por quem
  // chamou (ver bloco completo mais abaixo, que recalcula o mesmo
  // valor — leitura idempotente, sem custo real).
  const mana_bonus_ruptura_early =
    typeof raw.mana_bonus_ruptura === "number" && Number.isFinite(raw.mana_bonus_ruptura) && raw.mana_bonus_ruptura >= 0
      ? raw.mana_bonus_ruptura
      : 0;

  // Checkpoint v0.45.1: `derived` real (calculado com as fórmulas de
  // regras_personagem) é preferido quando o chamador o passa; sem ele,
  // NUNCA deixamos pv/pe/mana/integridade undefined — calculamos um
  // fallback aqui mesmo com `computeDerivedStats(atributos, null, ...)`,
  // que já resolve para as fórmulas fixas do PRD (`derived.fallback.ts`,
  // ex.: Integridade = 10 + Ânimo×2) quando não há payload de regras.
  // Isso corrige o bug em que um personagem legado/incompleto (sem
  // `recursos_atuais.integridade` no payload salvo) aparecia como
  // "Integridade 0"/"fim da ficha" só por ausência de campo — nunca por
  // um estado real de Integridade zerada.
  const effectiveDerived: DerivedStats =
    derived ?? computeDerivedStats(atributos, null, mana_bonus_ruptura_early, characterDerivedFormulas(raw));

  const recursosRaw = isPlainObject(raw.recursos_atuais) ? raw.recursos_atuais : {};
  const recursos_atuais: CharacterResources = { ...(recursosRaw as CharacterResources) };
  if (recursos_atuais.pv === undefined && typeof effectiveDerived.pv_max === "number") {
    recursos_atuais.pv = effectiveDerived.pv_max;
  }
  if (recursos_atuais.pe === undefined && typeof effectiveDerived.pe_max === "number") {
    recursos_atuais.pe = effectiveDerived.pe_max;
  }
  if (recursos_atuais.mana === undefined && typeof effectiveDerived.mana_max === "number") {
    recursos_atuais.mana = effectiveDerived.mana_max;
  }
  if (recursos_atuais.integridade === undefined && typeof effectiveDerived.integridade_max === "number") {
    recursos_atuais.integridade = effectiveDerived.integridade_max;
  }
  // pv_temporario/mana_temporaria (checkpoint v0.36, PRD 10.2/10.3):
  // ausência vira 0, nunca undefined — para o descanso longo sempre
  // ter um número para zerar/comparar, mesmo em payload antigo.
  if (recursos_atuais.pv_temporario === undefined) recursos_atuais.pv_temporario = 0;
  if (recursos_atuais.mana_temporaria === undefined) recursos_atuais.mana_temporaria = 0;

  const estadoJogoRaw = isPlainObject(raw.estado_jogo) ? raw.estado_jogo : {};
  const estado_jogo: CharacterGameState = {
    ...estadoJogoRaw,
    pa_gastos: typeof estadoJogoRaw.pa_gastos === "number" ? estadoJogoRaw.pa_gastos : 0,
    reacoes_usadas: typeof estadoJogoRaw.reacoes_usadas === "number" ? estadoJogoRaw.reacoes_usadas : 0,
    defesas_sem_reacao:
      typeof estadoJogoRaw.defesas_sem_reacao === "number" &&
      Number.isFinite(estadoJogoRaw.defesas_sem_reacao) &&
      estadoJogoRaw.defesas_sem_reacao >= 0
        ? Math.trunc(estadoJogoRaw.defesas_sem_reacao)
        : 0,
  };

  // condicoes_ativas (checkpoint v0.32): array livre, sem inventar
  // entradas — só garante que é sempre um array (payload antigo sem o
  // campo vira []), preservando qualquer entrada já existente como-é.
  const condicoes_ativas: ActiveCondition[] = Array.isArray(raw.condicoes_ativas)
    ? (raw.condicoes_ativas as ActiveCondition[])
    : [];

  // sobrecarga_usada_dia (checkpoint v0.36, PRD 10.5): mesmo critério —
  // ausência vira 0, nunca undefined.
  const sobrecarga_usada_dia =
    typeof raw.sobrecarga_usada_dia === "number" ? raw.sobrecarga_usada_dia : 0;

  // historico_evolucao (ajustes do "Ajustar"): ausência vira [], nunca
  // undefined. PM saiu na Fase 10 da migração v1.2 e não é mais criado.
  const historico_evolucao: EvolutionHistoryEntry[] = Array.isArray(raw.historico_evolucao)
    ? (raw.historico_evolucao as EvolutionHistoryEntry[])
    : [];

  // pending_condition_checks/condition_effect_history/current_round/
  // current_scene (checkpoint v0.44): mesmo critério dos demais campos
  // operacionais — payload antigo sem eles vira array/objeto vazio e
  // rodada/cena 1, nunca undefined (para o motor de fim de rodada
  // sempre ter algo consistente para ler/comparar).
  const pending_condition_checks: ConditionResistanceCheck[] = Array.isArray(raw.pending_condition_checks)
    ? (raw.pending_condition_checks as ConditionResistanceCheck[])
    : [];
  const condition_effect_history: Record<string, ConditionEffectHistoryEntry> = isPlainObject(
    raw.condition_effect_history,
  )
    ? (raw.condition_effect_history as Record<string, ConditionEffectHistoryEntry>)
    : {};
  const current_round =
    typeof raw.current_round === "number" && Number.isFinite(raw.current_round) && raw.current_round >= 1
      ? Math.trunc(raw.current_round)
      : 1;
  const current_scene =
    typeof raw.current_scene === "number" && Number.isFinite(raw.current_scene) && raw.current_scene >= 1
      ? Math.trunc(raw.current_scene)
      : 1;

  // pending_rupture_choices/ultima_vontade_pendente/historico_ruptura
  // (checkpoint v0.45): mesmo critério — ausência vira []/false, nunca
  // undefined. mana_bonus_ruptura já foi lido acima (mana_bonus_ruptura_early).
  const mana_bonus_ruptura = mana_bonus_ruptura_early;
  const pending_rupture_choices: PendingRuptureChoice[] = Array.isArray(raw.pending_rupture_choices)
    ? (raw.pending_rupture_choices as PendingRuptureChoice[])
    : [];
  const ultima_vontade_pendente = raw.ultima_vontade_pendente === true;
  const historico_ruptura: RuptureResolvedEntry[] = Array.isArray(raw.historico_ruptura)
    ? (raw.historico_ruptura as RuptureResolvedEntry[])
    : [];

  // talentos_adquiridos (checkpoint v0.48): mesmo critério — ausência vira [], nunca undefined.
  const talentos_adquiridos: Character["talentos_adquiridos"] = Array.isArray(raw.talentos_adquiridos)
    ? (raw.talentos_adquiridos as Character["talentos_adquiridos"])
    : [];

  // carteira/inventario (checkpoint v0.49): mesmo critério — ausência
  // vira 0/[] , nunca undefined; valores já salvos nunca são sobrescritos.
  const carteiraRaw = isPlainObject(raw.carteira) ? raw.carteira : {};
  const carteira: Character["carteira"] = {
    aretz_informal: typeof carteiraRaw.aretz_informal === "number" ? carteiraRaw.aretz_informal : 0,
    cdi: typeof carteiraRaw.cdi === "number" ? carteiraRaw.cdi : 0,
    cdi_craqueada: typeof carteiraRaw.cdi_craqueada === "number" ? carteiraRaw.cdi_craqueada : 0,
  };
  const inventario: Character["inventario"] = Array.isArray(raw.inventario)
    ? raw.inventario
        .filter(isPlainObject)
        .map((item) => {
          const normalized: Record<string, unknown> = { ...item, ...normalizeItemTechnicalState(item) };
          if (item.encaixeEscolhido === "luvas") {
            delete normalized.encaixeEscolhido;
            normalized.estado = "mochila";
          }
          if (item.itemSlug === "mobilidade_luvas_de_escalada") normalized.categoria = "ferramenta";
          return normalized;
        }) as Character["inventario"]
    : [];

  // magias_aprendidas (checkpoint v0.50.1): mesmo critério — ausência vira [], nunca undefined.
  const magias_aprendidas: Character["magias_aprendidas"] = Array.isArray(raw.magias_aprendidas)
    ? (raw.magias_aprendidas as Character["magias_aprendidas"])
    : [];

  // niveis_vertente (checkpoint pós-v0.69): critério DIFERENTE dos demais
  // campos acima — ausência de UMA vertente no objeto significa "nível
  // desconhecido" (não 0), então nunca preenchemos vertentes que faltam.
  // Só filtramos entradas malformadas (chave não numérica) de um payload
  // vindo de fora; um objeto ausente vira {} (nenhuma vertente com nível
  // definido ainda — personagem antigo, compatível por padrão).
  const niveisVertenteRaw = isPlainObject(raw.niveis_vertente) ? raw.niveis_vertente : {};
  const niveis_vertente: Record<string, number> = {};
  for (const [slug, valor] of Object.entries(niveisVertenteRaw)) {
    if (typeof valor === "number" && Number.isFinite(valor) && valor >= 0) {
      niveis_vertente[slug] = Math.trunc(valor);
    }
  }

  // escalpos_instalados (checkpoint v0.54): mesmo critério — ausência vira [], nunca undefined; instâncias existentes nunca sobrescritas.
  const escalpos_instalados: Character["escalpos_instalados"] = Array.isArray(raw.escalpos_instalados)
    ? (raw.escalpos_instalados as Character["escalpos_instalados"])
    : [];

  // efeitos_temporarios (checkpoint pós-v0.71): mesmo critério — ausência
  // vira [], nunca undefined; efeitos já salvos (ativos e histórico) nunca
  // sobrescritos. Campo aditivo/opcional, sem migration (payload JSON).
  const efeitos_temporarios: Character["efeitos_temporarios"] = Array.isArray(raw.efeitos_temporarios)
    ? (raw.efeitos_temporarios as Character["efeitos_temporarios"])
    : [];

  return sincronizarCondicoesDoColapso({
    ...raw,
    progressao,
    ...(briefing ? { briefing_campo_ativo: briefing } : {}),
    nome,
    atributos,
    pericias,
    recursos_atuais,
    metadados,
    estado_jogo,
    condicoes_ativas,
    sobrecarga_usada_dia,
    historico_evolucao,
    pending_condition_checks,
    condition_effect_history,
    current_round,
    current_scene,
    mana_bonus_ruptura,
    pending_rupture_choices,
    distorcoes_identidade: Array.isArray(raw.distorcoes_identidade)
      ? raw.distorcoes_identidade.slice(0, 3).filter((id): id is string => typeof id === "string")
      : [],
    ultima_vontade_pendente,
    ...(estiloTokenDe(raw.token_moldura) ? { token_moldura: estiloTokenDe(raw.token_moldura)! } : {}),
    historico_ruptura,
    talentos_adquiridos,
    carteira,
    inventario,
    wishlist: Array.isArray(raw.wishlist) ? [...new Set(raw.wishlist.filter((slug): slug is string => typeof slug === "string" && slug.trim().length > 0))] : [],
    ...(Array.isArray(raw.atalhos_combate) ? { atalhos_combate: raw.atalhos_combate.filter((x): x is string => typeof x === "string").slice(0, 6) } : {}),
    magias_aprendidas,
    escalpos_instalados,
    niveis_vertente,
    efeitos_temporarios,
  } as Character);
}
