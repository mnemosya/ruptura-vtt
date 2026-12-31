import "server-only";

/**
 * Carga dos catálogos do Console do Personagem — EM PARALELO.
 *
 * Extraído de `app/CharacterSheetView.tsx`, onde os onze catálogos
 * (condições, ações de combate, fluxo de combate, itens,
 * magias, propriedades, runas, escalpos, modelos de companheiro) eram
 * carregados um `await` DEPOIS DO OUTRO. Cada um é uma ida
 * independente ao Supabase; em série, o tempo de abertura do Console é
 * a SOMA de todas — e era exatamente por isso que abrir uma ficha
 * demorava.
 *
 * Aqui todas partem juntas (`Promise.allSettled`) e o tempo passa a ser
 * o da mais lenta. Nenhuma regra muda: cada catálogo continua falhando
 * ISOLADAMENTE, com a mesma mensagem de erro por catálogo que a ficha
 * já mostrava — `allSettled` (não `all`) é o que preserva isso.
 *
 * Este módulo é a fonte única dos dois pontos de entrada do Console:
 *   · `CharacterSheetView` (rota `/ficha`, Server Component);
 *   · `vtt/_painel/acoes/consolePainel.ts` (Server Action que abre o
 *     Console DENTRO do VTT, sem navegar).
 */

import {
  normalizeTechnicalContentItem,
  type TechnicalContentItem,
} from "../content";
import { resolveEffectiveList } from "../campaignContent/resolveEffectiveContent";
import { listarOficiaisGuardados, regrasDePersonagemGuardadas } from "./catalogosGuardados";
import {
  normalizeCombatActionContent,
  normalizeConditionContent,
  normalizeReactionRules,
  normalizeItemContent,
  normalizeSpellContent,
  normalizeCompanionModel,
  type CombatActionContent,
  type ConditionContent,
  type ReactionRules,
  type ItemContent,
  type SpellContent,
  type CompanionModelSummary,
} from "../character";
import type { CharacterRulesPayload } from "../character";

export interface OpcaoCondicaoConsole {
  slug: string;
  nome: string;
  descricao_curta?: string;
  tags?: string[];
  nivel_maximo?: number;
  descricao_longa?: string;
  /** Ações que a condição habilita (ex.: Escapar, 2 PA). */
  acoes?: { acao: string; custo_pa?: number }[];
  /** `payload_automacao.efeitos` da Biblioteca — o efeito de cada nível no detalhe. */
  efeitos?: Record<string, unknown>[];
}

export interface DadosConsole {
  regras: CharacterRulesPayload | null;
  usandoFallback: boolean;
  /** Erro FATAL — só quando `regras_personagem` não pôde ser lido. */
  erroFatal: string | null;

  condicoesDisponiveis: OpcaoCondicaoConsole[];
  condicoesParaAcoes: { slug: string; acoes_habilitadas?: { acao: string }[] }[];
  conditionContents: ConditionContent[];

  combatActions: CombatActionContent[];
  combatActionsError: string | null;
  reactionRules: ReactionRules;

  items: ItemContent[];
  itemsError: string | null;
  spells: SpellContent[];
  spellsError: string | null;
  properties: TechnicalContentItem[];
  propertiesError: string | null;
  runes: TechnicalContentItem[];
  runesError: string | null;
  escalpos: TechnicalContentItem[];
  escalposError: string | null;
  companionModels: CompanionModelSummary[];
  companionModelsError: string | null;
}

function msg(e: unknown, padrao: string): string {
  return e instanceof Error && e.message ? e.message : padrao;
}

/** `allSettled` numa promessa só, devolvendo dado OU mensagem de erro. */
async function tolerante<T>(p: Promise<T>, padrao: string): Promise<{ dado: T | null; erro: string | null }> {
  try {
    return { dado: await p, erro: null };
  } catch (e) {
    return { dado: null, erro: msg(e, padrao) };
  }
}

export async function carregarDadosConsole(campaignId: string | null): Promise<DadosConsole> {
  // TUDO parte junto. `regras` é a única leitura cujo erro é fatal —
  // as outras nove degradam isoladamente, como sempre degradaram.
  const [
    regrasR,
    condicoesR,
    combatActionsR,
    combatFlowR,
    itemsR,
    spellsR,
    propertiesR,
    runesR,
    escalposR,
    companionR,
  ] = await Promise.all([
    tolerante(regrasDePersonagemGuardadas(), "Erro ao carregar regras_personagem."),
    tolerante(listarOficiaisGuardados("condition"), "Não foi possível carregar o catálogo de condições."),
    tolerante(listarOficiaisGuardados("combat_action"), "Não foi possível carregar o catálogo de ações."),
    tolerante(listarOficiaisGuardados("combat_flow").then((docs) => docs[0] ?? null), "Não foi possível carregar o fluxo de combate."),
    tolerante(resolveEffectiveList(campaignId, "item", listarOficiaisGuardados), "Não foi possível carregar o catálogo de itens."),
    tolerante(resolveEffectiveList(campaignId, "spell", listarOficiaisGuardados), "Não foi possível carregar o catálogo de magias."),
    tolerante(listarOficiaisGuardados("property"), "Não foi possível carregar o catálogo de propriedades."),
    tolerante(resolveEffectiveList(campaignId, "rune", listarOficiaisGuardados), "Não foi possível carregar o catálogo de runas."),
    tolerante(listarOficiaisGuardados("escalpo"), "Não foi possível carregar o catálogo de escalpos."),
    tolerante(resolveEffectiveList(campaignId, "companion_model", listarOficiaisGuardados), "Não foi possível carregar o catálogo de drones/robôs."),
  ]);

  const regras = (regrasR.dado?.payload as CharacterRulesPayload | undefined) ?? null;
  const docsCondicoes = condicoesR.dado ?? [];

  return {
    regras,
    usandoFallback: !regras || regras.derivados.length === 0,
    erroFatal: regrasR.erro,

    condicoesDisponiveis: docsCondicoes.map((doc) => {
      const payload = doc.payload as { descricao_curta?: string; descricao_longa?: string; tags?: string[]; nivel_maximo?: number; acoes_habilitadas?: { acao: string; custo_pa?: number }[]; payload_automacao?: { efeitos?: Record<string, unknown>[] } } | null;
      return {
        slug: doc.slug,
        nome: doc.nome ?? doc.slug,
        descricao_curta: payload?.descricao_curta,
        descricao_longa: payload?.descricao_longa,
        acoes: Array.isArray(payload?.acoes_habilitadas) ? payload.acoes_habilitadas : undefined,
        tags: Array.isArray(payload?.tags) ? payload.tags : undefined,
        nivel_maximo: typeof payload?.nivel_maximo === "number" ? payload.nivel_maximo : undefined,
        efeitos: Array.isArray(payload?.payload_automacao?.efeitos) ? payload.payload_automacao.efeitos : undefined,
      };
    }),
    condicoesParaAcoes: docsCondicoes.map((doc) => {
      const payload = doc.payload as { acoes_habilitadas?: { acao: string }[] } | null;
      return { slug: doc.slug, acoes_habilitadas: payload?.acoes_habilitadas };
    }),
    conditionContents: docsCondicoes.map((doc) => normalizeConditionContent(doc.payload as Record<string, unknown>)),

    combatActions: (combatActionsR.dado ?? []).map((doc) => normalizeCombatActionContent(doc.payload as Record<string, unknown>)),
    combatActionsError: combatActionsR.erro,
    // Fail-closed: sem `combat_flow`, defesa sem Reação fica indisponível.
    reactionRules: normalizeReactionRules(combatFlowR.dado?.payload ?? null),

    items: (itemsR.dado ?? []).map((doc) => normalizeItemContent(doc.payload as Record<string, unknown>)),
    itemsError: itemsR.erro,
    spells: (spellsR.dado ?? []).map((doc) => normalizeSpellContent(doc.payload as Record<string, unknown>)),
    spellsError: spellsR.erro,
    properties: (propertiesR.dado ?? []).map((doc) => normalizeTechnicalContentItem(doc.payload as Record<string, unknown>)),
    propertiesError: propertiesR.erro,
    runes: (runesR.dado ?? []).map((doc) => normalizeTechnicalContentItem(doc.payload as Record<string, unknown>)),
    runesError: runesR.erro,
    escalpos: (escalposR.dado ?? []).map((doc) => normalizeTechnicalContentItem(doc.payload as Record<string, unknown>)),
    escalposError: escalposR.erro,
    companionModels: (companionR.dado ?? []).map((doc) => normalizeCompanionModel(doc.payload as Record<string, unknown>)),
    companionModelsError: companionR.erro,
  };
}
