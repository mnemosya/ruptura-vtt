/**
 * Vertentes e magias — checkpoint v0.50/v0.50.1/v0.50.2 (PRD 11.4),
 * consumo de Mana temporária no v0.53 (achado da auditoria v0.50 sobre
 * `custo_mana`). Catálogo inteiro (233 magias, 6 vertentes,
 * especializações) vem de `content_documents` (content_type="spell",
 * `listSpells()`, já existente) — nunca lista manual. Cada magia é
 * aprendida INDIVIDUALMENTE (`Character.magias_aprendidas`, mesmo
 * padrão de talentos, v0.48); a vertente "conhecida" é só uma
 * DERIVAÇÃO de já ter aprendido pelo menos 1 magia dela
 * (`getKnownVertentes`) — sem passo manual separado de "conhecer
 * vertente" (removido no v0.50.2 a pedido do usuário, redundante com
 * aprender magia individual).
 *
 * Escopo deliberadamente pequeno (mesmo critério de v0.47/v0.48/v0.49):
 * "Conjurar" desconta PA e Mana de custos fixos do catálogo atual;
 * custos variáveis, Reações e tempos em minutos/horas ficam para
 * resolução manual, sem gasto automático. Drena `mana_temporaria` ANTES da mana normal (PRD
 * 10.3), registra o resumo no log. Magias com efeito `dano` ganham
 * atalho de rolagem (reaproveita `rollDamageFormula` de `attack.ts`,
 * mesmo parser "NdM"). Magias com `resolucao:"resistencia"` mostram a
 * CD e o aviso de teste do alvo como TEXTO — nenhuma resolução
 * automática de resistência do alvo é implementada aqui (exigiria o
 * mesmo motor de ataque contestado do v0.47, mas para alvo de magia;
 * documentado como pendência, não inventado).
 *
 * NÃO implementado (PRD 11.4, fora de escopo): efeitos de controle/
 * movimento/suporte automatizados por tipo, sustentação de duração,
 * modal completo de detalhe (a UI usa expandir/recolher, mais simples
 * que um modal de verdade), especialização alterando a magia em si.
 */

import { rollDamageFormula } from "./attack";
import { getOverloadMaxPerDay } from "./overload";
import { somarPaGastos } from "./paGastos";
import { resolverPericia, rollPericia } from "../dice";
import type { Character, OverloadRulesPayload } from "./types";
import { periciaAtual } from "./periciasRenomeadas";

// ---------------------------------------------------------------------
// Conteúdo bruto (subconjunto lido de content_documents.payload)
// ---------------------------------------------------------------------

export interface SpellStatistics {
  nivel: number;
  tipo_magia: string;
  custo_pa: number;
  usa_reacao: boolean;
  /** `null` no DB atual para várias magias — PRD autoriza placeholder; nunca inventamos um valor. */
  custo_mana: number | null;
  /** Fonte nova do Notion: exige escolha de custo ou tempo fora do fluxo de PA. */
  conjuracaoManual?: boolean;
  custoManaTexto?: string | null;
  conjuracaoTexto?: string | null;
  /** `estatisticas.escolhas_conjuracao` — manifestação/forma/efeito escolhidos ao conjurar. Vazio = nenhuma. */
  escolhasConjuracao?: EscolhaDeConjuracao[];
  /** `estatisticas.escolha_mana` cru (intervalo, investimento livre, tabela) — lido por `getSpellCostChoice`. */
  escolhaMana?: Record<string, unknown> | null;
  /** `estatisticas.pre_requisito` (ex.: "Medicina 5") — só exibido; `null` quando ausente. */
  preRequisito?: string | null;
  resolucao: string;
  /** `estatisticas.pericia_teste` (ex.: "pontaria" em magias de ataque) — perícia do teste de acerto. `null` quando ausente. */
  periciaTeste: string | null;
  /** `estatisticas.atributo_ataque` (ex.: "vertente" em magias de ataque) — o que determina a quantidade de dados do teste de ataque mágico. `null` quando ausente. */
  atributoAtaque: string | null;
  /** `estatisticas.alcance.texto` (ex.: "10 metros (linha —)") — texto do alcance, só exibição/lembrete. `null` quando ausente. */
  alcanceTexto: string | null;
  /** `estatisticas.area.tipo` (ex.: "linha") — tipo da área quando a magia declara uma. `null` = alvo único / sem área estruturada. */
  areaTipo: string | null;
  /** `estatisticas.area.texto` — texto da área, só exibição/lembrete. `null` quando ausente. */
  areaTexto: string | null;
  /** Texto de duração publicado; ausente em catálogos antigos. */
  duracaoTexto?: string | null;
}

export interface SpellEffect {
  tipo: string;
  [key: string]: unknown;
}

export interface SpellContent {
  disponivelCatalogo?: boolean;
  id: string;
  slug: string;
  nome: string;
  vertente: string;
  vertente_label?: string;
  descricao_curta?: string;
  descricao_longa?: string;
  tags: string[];
  estatisticas: SpellStatistics;
  payload_automacao?: unknown;
  status: string;
}

export interface SpecializationContent {
  vertente: string;
  nome: string;
  slug: string;
  descricao?: string;
  criterio_aplicacao?: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** Preserva o payload inteiro do registro — não achata nem descarta campos. */
export function normalizeSpellContent(raw: Record<string, unknown>): SpellContent {
  const estatisticasRaw = asRecord(raw.estatisticas) ?? {};
  return {
    id: String(raw.id ?? raw.slug ?? ""),
    disponivelCatalogo: raw.disponivel_catalogo !== false,
    slug: String(raw.slug ?? raw.id ?? ""),
    nome: String(raw.nome ?? raw.slug ?? "Magia"),
    vertente: String(raw.vertente ?? ""),
    vertente_label: typeof raw.vertente_label === "string" ? raw.vertente_label : undefined,
    descricao_curta: typeof raw.descricao_curta === "string" ? raw.descricao_curta : undefined,
    descricao_longa: typeof raw.descricao_longa === "string" ? raw.descricao_longa : undefined,
    tags: asStringArray(raw.tags),
    estatisticas: {
      nivel: typeof estatisticasRaw.nivel === "number" ? estatisticasRaw.nivel : 1,
      tipo_magia: typeof estatisticasRaw.tipo_magia === "string" ? estatisticasRaw.tipo_magia : "",
      custo_pa: typeof estatisticasRaw.custo_pa === "number" ? estatisticasRaw.custo_pa : 0,
      usa_reacao: estatisticasRaw.usa_reacao === true,
      duracaoTexto: (() => {
        const duracao = asRecord(estatisticasRaw.duracao);
        return typeof duracao?.texto === "string" ? duracao.texto : null;
      })(),
      custo_mana: typeof estatisticasRaw.custo_mana === "number" ? estatisticasRaw.custo_mana : null,
      conjuracaoManual: estatisticasRaw.conjuracao_manual === true,
      custoManaTexto: typeof asRecord(estatisticasRaw.custo_mana_regra)?.texto === "string" ? String(asRecord(estatisticasRaw.custo_mana_regra)?.texto) : null,
      conjuracaoTexto: typeof asRecord(estatisticasRaw.conjuracao)?.texto === "string" ? String(asRecord(estatisticasRaw.conjuracao)?.texto) : null,
      escolhaMana: asRecord(estatisticasRaw.escolha_mana),
      escolhasConjuracao: normalizarEscolhasConjuracao(estatisticasRaw.escolhas_conjuracao),
      preRequisito: typeof estatisticasRaw.pre_requisito === "string" && estatisticasRaw.pre_requisito.trim() ? estatisticasRaw.pre_requisito.trim() : null,
      resolucao: typeof estatisticasRaw.resolucao === "string" ? estatisticasRaw.resolucao : "",
      periciaTeste: typeof estatisticasRaw.pericia_teste === "string" ? periciaAtual(estatisticasRaw.pericia_teste) : null,
      atributoAtaque: typeof estatisticasRaw.atributo_ataque === "string" ? estatisticasRaw.atributo_ataque : null,
      alcanceTexto: (() => {
        const alcance = asRecord(estatisticasRaw.alcance);
        return typeof alcance?.texto === "string" ? alcance.texto : null;
      })(),
      areaTipo: (() => {
        const area = asRecord(estatisticasRaw.area);
        return typeof area?.tipo === "string" ? area.tipo : null;
      })(),
      areaTexto: (() => {
        const area = asRecord(estatisticasRaw.area);
        return typeof area?.texto === "string" ? area.texto : null;
      })(),
    },
    payload_automacao: raw.payload_automacao,
    status: String(raw.status ?? "published"),
  };
}

export function normalizeSpecializationContent(raw: Record<string, unknown>): SpecializationContent {
  return {
    vertente: String(raw.vertente ?? ""),
    nome: String(raw.nome ?? ""),
    slug: String(raw.slug ?? ""),
    descricao: typeof raw.descricao === "string" ? raw.descricao : undefined,
    criterio_aplicacao: typeof raw.criterio_aplicacao === "string" ? raw.criterio_aplicacao : undefined,
  };
}

function getSpellEffects(spell: SpellContent): SpellEffect[] {
  const payload = asRecord(spell.payload_automacao);
  const efeitos = payload?.efeitos;
  return Array.isArray(efeitos) ? (efeitos as SpellEffect[]) : [];
}

export interface SpellDamageEffect {
  /** Fórmula "NdM" quando o payload declara `dado` — ausente em dano fixo. */
  dado?: string;
  /** Dano FIXO quando o payload declara `valor` numérico (ex.: Arranque: 1) — ausente quando há dado. */
  valor?: number;
  tipo_dano: string;
  subtipo_dano?: string;
  /** O que acontece em sucesso do alvo (ex.: "metade") — texto do payload, resolução manual. */
  sucesso?: string;
}

/** Efeito de dano da magia, se houver — cobre `dado` (fórmula) E `valor` (fixo); nunca inventa fórmula. */
export function getSpellDamageEffect(spell: SpellContent): SpellDamageEffect | null {
  const efeito = getSpellEffects(spell).find((e) => e.tipo === "dano");
  if (!efeito || typeof efeito.tipo_dano !== "string") return null;
  const dado = typeof efeito.dado === "string" ? efeito.dado : undefined;
  const valor = typeof efeito.valor === "number" ? efeito.valor : undefined;
  if (!dado && valor == null) return null;
  return {
    dado,
    valor,
    tipo_dano: efeito.tipo_dano,
    subtipo_dano: typeof efeito.subtipo_dano === "string" ? efeito.subtipo_dano : undefined,
    sucesso: typeof efeito.sucesso === "string" ? efeito.sucesso : undefined,
  };
}

/** Efeito `cura` estruturado — dado ou valor fixo, em PV (padrão) ou PE. */
export interface SpellHealEffect {
  dado?: string;
  valor?: number;
  recurso: "pv" | "pe";
}

export function getSpellHealEffect(spell: SpellContent): SpellHealEffect | null {
  const efeito = getSpellEffects(spell).find((e) => e.tipo === "cura");
  if (!efeito) return null;
  const dado = typeof efeito.dado === "string" ? efeito.dado : undefined;
  const valor = typeof efeito.valor === "number" ? efeito.valor : undefined;
  if (!dado && valor == null) return null;
  return { dado, valor, recurso: efeito.recurso === "pe" ? "pe" : "pv" };
}

export interface SpellResistanceEffect {
  /**
   * Fórmula BRUTA do conteúdo (`resistencia.cd_formula`) — hoje sempre
   * `"5 + nivel_vertente"` no payload publicado (achado desatualizado
   * da digitalização original). NUNCA exibida ao usuário nem usada
   * para calcular a CD — a regra do VTT é `6 + nível` (ver
   * `getVertenteCd`/`resolveSpellResistance`); este campo existe só
   * para diagnóstico interno (ex.: detectar que a fórmula referencia
   * `nivel_vertente`) e é preservado como veio do conteúdo, igual a
   * qualquer outro campo bruto deste módulo.
   */
  cdFormula: string;
  acoes: string[];
  /** `condicional: true` no payload — a resistência só se aplica em certas circunstâncias (texto da magia). */
  condicional: boolean;
}

/** Efeito de resistência da magia, se houver — só texto/CD, nunca resolve o alvo automaticamente. */
export function getSpellResistanceEffect(spell: SpellContent): SpellResistanceEffect | null {
  const efeito = getSpellEffects(spell).find((e) => e.tipo === "efeito_com_resistencia");
  if (!efeito) return null;
  const resistencia = asRecord(efeito.resistencia);
  const cdFormula = typeof resistencia?.cd_formula === "string" ? resistencia.cd_formula : "?";
  const acoes = asStringArray(resistencia?.acoes);
  return { cdFormula, acoes, condicional: efeito.condicional === true };
}

// ---------------------------------------------------------------------
// Nível de vertente e CD de resistência (checkpoint pós-v0.69).
//
// Regra da 1.5 (cap. 06, Magia e Vertentes):
//   CD da vertente = 6 + 2 × nível da vertente.
// Nível 1 → CD 8, 2 → 10, 3 → 12, 4 → 14, 5 → 16. O payload publicado
// (`resistencia.cd_formula`) ainda traz "5 + nivel_vertente", e a 1.2
// dizia 6 + nível: o número mostrado sai sempre desta conta.
// ---------------------------------------------------------------------

/** Base da CD de vertente: 6 + 2 × nível. */
export const VERTENTE_CD_BASE = 6;

/** CD de resistência de uma vertente no nível dado: 6 + 2 × nível. */
export function getVertenteCd(nivelVertente: number): number {
  const nivel = Number.isFinite(nivelVertente) ? Math.max(0, Math.trunc(nivelVertente)) : 0;
  return VERTENTE_CD_BASE + 2 * nivel;
}

/**
 * Nível investido pelo personagem numa vertente — `null` quando não há
 * entrada em `niveis_vertente` (nível DESCONHECIDO, não zero;
 * compatibilidade com personagens antigos que nunca tiveram este
 * campo). `0` é um valor válido e diferente de "desconhecido".
 */
/**
 * Alias TEMPORÁRIO da migração v1.2 (plano, Fase 6): o catálogo antigo de
 * magias usa `somatica`; a v1.2 chama a Vertente de Biótica (`biotica`).
 * Sai quando o catálogo v1.2 substituir o antigo (Fase 7/10).
 */
export const VERTENTE_ALIASES: Readonly<Record<string, string>> = { somatica: "biotica" };

/** ID canônico v1.2 de uma Vertente (`somatica` → `biotica`). */
export function canonicalVertenteId(vertente: string): string {
  return VERTENTE_ALIASES[vertente] ?? vertente;
}

export function getVertenteLevel(character: Pick<Character, "niveis_vertente">, vertente: string): number | null {
  // Procura pelo ID canônico e, para fichas antigas, pelo ID legado.
  const canonica = canonicalVertenteId(vertente);
  const legada = Object.keys(VERTENTE_ALIASES).find((k) => VERTENTE_ALIASES[k] === canonica);
  const nivel = character.niveis_vertente?.[canonica] ?? (legada ? character.niveis_vertente?.[legada] : undefined);
  return typeof nivel === "number" && Number.isFinite(nivel) ? Math.trunc(nivel) : null;
}

export interface SpellVertenteLevelCheck {
  vertenteLevel: number | null;
  /** `true` só quando o nível da vertente é CONHECIDO e é menor que `spell.estatisticas.nivel` — nunca sinaliza quando o nível está indefinido (compatibilidade com personagens antigos). */
  aboveLevel: boolean;
}

/**
 * Compara o nível da magia com o nível investido pelo personagem na
 * vertente dela — usado para SINALIZAR (nunca bloquear; ver
 * CharacterSheetClient) aprendizado/conjuração acima do nível
 * investido. Sem nível definido para a vertente, `aboveLevel` é sempre
 * `false` — não há validação rígida de pré-requisito aqui, só um aviso
 * quando o dado existe e é claramente insuficiente.
 */
export function checkSpellVertenteLevel(spell: SpellContent, character: Pick<Character, "niveis_vertente">): SpellVertenteLevelCheck {
  const vertenteLevel = getVertenteLevel(character, spell.vertente);
  const aboveLevel = vertenteLevel != null && spell.estatisticas.nivel > vertenteLevel;
  return { vertenteLevel, aboveLevel };
}

export interface ResolvedSpellResistance {
  acoes: string[];
  condicional: boolean;
  /** CD numérica final (`6 + nível`) — `null` quando o nível da vertente não está definido no personagem (nunca inventa um nível). */
  cd: number | null;
  /** `true` quando a fórmula do conteúdo referencia `nivel_vertente` (cobre 100% do catálogo atual com resistência). */
  usesVertenteLevel: boolean;
}

/**
 * Resolve a CD de resistência de uma magia para EXIBIÇÃO/uso — nunca
 * devolve a fórmula bruta do conteúdo (`cdFormula`, que ainda diz
 * "5 +"). Quando a fórmula referencia `nivel_vertente` e o nível é
 * conhecido, calcula `6 + nível`; senão devolve `cd: null` (o
 * chamador mostra "nível da vertente não definido", nunca um número
 * inventado).
 */
export function resolveSpellResistance(spell: SpellContent, vertenteLevel: number | null): ResolvedSpellResistance | null {
  const efeito = getSpellResistanceEffect(spell);
  if (!efeito) return null;
  const usesVertenteLevel = efeito.cdFormula.includes("nivel_vertente");
  const cd = usesVertenteLevel && vertenteLevel != null ? getVertenteCd(vertenteLevel) : null;
  return { acoes: efeito.acoes, condicional: efeito.condicional, cd, usesVertenteLevel };
}

/** Rola o dado de dano da magia (reaproveita o parser "NdM" de `attack.ts`); dano fixo (`valor`) devolve o próprio valor. */
export function rollSpellDamage(spell: SpellContent, rng?: () => number): number | null {
  const efeito = getSpellDamageEffect(spell);
  if (!efeito) return null;
  if (efeito.dado) return rollDamageFormula(efeito.dado, rng);
  return efeito.valor ?? null;
}

// ---------------------------------------------------------------------
// Escolhas de conjuração (manifestação, forma, efeito).
//
// Estruturadas no conteúdo em `estatisticas.escolhas_conjuracao`
// (fonte: content/v12/escolhas_conjuracao_v1_2.json). Uma magia pode ter
// mais de uma (Ninho: tamanho + forma). Cada opção pode trazer efeitos
// roláveis — dano (somando o nível na vertente quando o texto diz
// "+ Energética") e rolagens avulsas ("1d6 pessoas", "3d6 MIT").
// ---------------------------------------------------------------------

export type EfeitoDeOpcao =
  | { tipo: "dano"; dado: string; tipo_dano: string; soma_vertente?: boolean }
  | { tipo: "rolagem"; dado: string; rotulo: string };

export interface OpcaoDeConjuracao {
  id: string;
  nome: string;
  resumo?: string;
  efeitos: EfeitoDeOpcao[];
}

export interface EscolhaDeConjuracao {
  id: string;
  rotulo: string;
  /** "o"/"a" para "escolha a manifestação"; vazio quando o rótulo já é uma frase ("o que emprestar"). */
  artigo: string;
  opcoes: OpcaoDeConjuracao[];
}

function normalizarEscolhasConjuracao(raw: unknown): EscolhaDeConjuracao[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((e) => {
    const er = asRecord(e);
    if (!er || typeof er.id !== "string" || !Array.isArray(er.opcoes)) return [];
    const opcoes = er.opcoes.flatMap((o) => {
      const or = asRecord(o);
      if (!or || typeof or.id !== "string" || typeof or.nome !== "string") return [];
      const efeitos = (Array.isArray(or.efeitos) ? or.efeitos : []).flatMap((x): EfeitoDeOpcao[] => {
        const xr = asRecord(x);
        if (xr?.tipo === "dano" && typeof xr.dado === "string" && typeof xr.tipo_dano === "string") return [{ tipo: "dano", dado: xr.dado, tipo_dano: xr.tipo_dano, soma_vertente: xr.soma_vertente === true }];
        if (xr?.tipo === "rolagem" && typeof xr.dado === "string" && typeof xr.rotulo === "string") return [{ tipo: "rolagem", dado: xr.dado, rotulo: xr.rotulo }];
        return [];
      });
      return [{ id: or.id, nome: or.nome, resumo: typeof or.resumo === "string" ? or.resumo : undefined, efeitos }];
    });
    return opcoes.length ? [{ id: er.id, rotulo: typeof er.rotulo === "string" ? er.rotulo : er.id, artigo: typeof er.artigo === "string" ? er.artigo : "", opcoes }] : [];
  });
}

/**
 * Aplica as opções escolhidas: devolve a magia com o dano da opção no
 * lugar do efeito de dano (o fluxo normal de conjuração rola e registra),
 * as rolagens avulsas e o texto "manifestação: Gélida" para o log.
 * Escolhas ausentes/ inválidas são ignoradas.
 */
export function aplicarEscolhasDeConjuracao(
  spell: SpellContent,
  escolhidas: Record<string, string> | undefined,
  vertenteLevel: number | null,
): { spell: SpellContent; rotulos: string[]; rolagens: { rotulo: string; formula: string }[] } {
  const rotulos: string[] = [];
  const rolagens: { rotulo: string; formula: string }[] = [];
  const danos: Record<string, unknown>[] = [];
  for (const e of spell.estatisticas.escolhasConjuracao ?? []) {
    const opcao = e.opcoes.find((o) => o.id === escolhidas?.[e.id]);
    if (!opcao) continue;
    rotulos.push(`${e.rotulo}: ${opcao.nome}`);
    for (const ef of opcao.efeitos) {
      if (ef.tipo === "rolagem") rolagens.push({ rotulo: ef.rotulo, formula: ef.dado });
      else danos.push({ tipo: "dano", dado: ef.soma_vertente && vertenteLevel ? `${ef.dado}+${vertenteLevel}` : ef.dado, tipo_dano: ef.tipo_dano });
    }
  }
  if (!danos.length) return { spell, rotulos, rolagens };
  const automacao = asRecord(spell.payload_automacao) ?? {};
  const efeitos = (Array.isArray(automacao.efeitos) ? automacao.efeitos : []).filter((x) => asRecord(x)?.tipo !== "dano");
  return { spell: { ...spell, payload_automacao: { ...automacao, efeitos: [...danos, ...efeitos] } }, rotulos, rolagens };
}

// ---------------------------------------------------------------------
// Custo escolhido ao conjurar.
//
// Algumas magias escalam por nível ("escolha qualquer nível entre 1 e
// seu nível atual … para cada nível acima do 1º, aumente o custo em N
// Mana") e trazem a tabela do nível na descrição. O importador v1.2 só
// estruturou uma delas (`escolha_mana.opcoes`); nas outras o custo veio
// como "fixo" com o valor do nível 1. A fonte de verdade é a TABELA da
// descrição: a coluna "Mana" quando existe, senão base + N por nível
// pela frase da regra. Outras escolhem um valor (`escolha_mana`
// intervalo) ou investem livremente.
// ---------------------------------------------------------------------

export interface TabelaDeNiveis {
  /** Cabeçalhos, sem a coluna "Nível" e sem a coluna "Mana". */
  colunas: string[];
  linhas: { nivel: number; celulas: string[]; mana: number | null }[];
}

export type EscolhaDeCusto =
  | { tipo: "nivel"; tabela: TabelaDeNiveis }
  | { tipo: "valor"; min: number; max: number | null };

const semMarcacao = (s: string) => s.replace(/\*\*|`/g, "").trim();
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Acha a tabela de níveis (1ª coluna "Nível", linhas 1, 2, 3…) no texto e
 * devolve o texto antes e depois dela. `null` quando não há.
 */
export function separarTabelaDeNiveis(texto: string): { antes: string; tabela: TabelaDeNiveis; depois: string } | null {
  const linhas = texto.split("\n");
  const inicio = linhas.findIndex((l, i) => /^\s*\|/.test(l) && semAcento(semMarcacao(l.split("|")[1] ?? "")) === "nivel" && /^\s*\|\s*:?-{2,}/.test(linhas[i + 1] ?? ""));
  if (inicio < 0) return null;
  let fim = inicio + 2;
  while (fim < linhas.length && /^\s*\|/.test(linhas[fim])) fim++;
  const celulas = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map(semMarcacao);
  const cab = celulas(linhas[inicio]);
  const iMana = cab.findIndex((c) => semAcento(c) === "mana");
  const corpo = linhas.slice(inicio + 2, fim).map(celulas).filter((c) => /^\d+$/.test(c[0]));
  if (!corpo.length) return null;
  const tirar = (c: string[]) => c.filter((_, i) => i !== 0 && i !== iMana);
  return {
    antes: linhas.slice(0, inicio).join("\n").trim(),
    depois: linhas.slice(fim).join("\n").trim(),
    tabela: {
      colunas: tirar(cab),
      linhas: corpo.map((c) => ({ nivel: Number(c[0]), celulas: tirar(c), mana: iMana >= 0 && /^\d+$/.test(c[iMana] ?? "") ? Number(c[iMana]) : null })),
    },
  };
}

/** Escolha de custo da magia, ou `null` quando o custo é fixo de verdade. */
export function getSpellCostChoice(spell: SpellContent): EscolhaDeCusto | null {
  const texto = spell.descricao_longa ?? "";
  const separada = separarTabelaDeNiveis(texto);
  const escalaPorNivel = /escolha qualquer n[ií]vel entre 1 e seu n[ií]vel/i.test(texto);
  if (separada && escalaPorNivel) {
    const passo = Number(/para cada n[ií]vel acima do 1[ºo°]?,? aumente o custo em (\d+) mana/i.exec(texto)?.[1] ?? NaN);
    const base = spell.estatisticas.custo_mana;
    const linhas = separada.tabela.linhas.map((l) => ({
      ...l,
      mana: l.mana ?? (base != null && Number.isFinite(passo) ? base + passo * (l.nivel - 1) : null),
    }));
    if (linhas.every((l) => l.mana != null)) return { tipo: "nivel", tabela: { ...separada.tabela, linhas } };
  }
  const escolha = spell.estatisticas.escolhaMana;
  if (escolha?.tipo === "valor_no_intervalo" && typeof escolha.min === "number" && typeof escolha.max === "number") {
    return { tipo: "valor", min: escolha.min, max: escolha.max };
  }
  if (escolha?.tipo === "investimento_livre") return { tipo: "valor", min: 1, max: null };
  return null;
}

/** Rola a cura da magia (dado ou valor fixo). `null` sem efeito de cura. */
export function rollSpellHeal(spell: SpellContent, rng?: () => number): number | null {
  const efeito = getSpellHealEffect(spell);
  if (!efeito) return null;
  if (efeito.dado) return rollDamageFormula(efeito.dado, rng);
  return efeito.valor ?? null;
}

// ---------------------------------------------------------------------
// Ataque mágico (checkpoint pós-v0.70).
//
// Uma magia é "ataque mágico ESTRUTURADO" quando o conteúdo declara
// `estatisticas.resolucao === "ataque"` OU `tipo_magia === "ataque"`
// (detecção por payload, nunca por nome). O teste de acerto usa a
// perícia de `pericia_teste` e a quantidade de dados vem de
// `atributo_ataque`: no catálogo atual, `atributo_ataque: "vertente"`
// significa que o nível investido na vertente ocupa o lugar do
// Atributo no teste base do Ruptura (`rollPericia`, cap. 13):
// 1d10 + nível de vertente + perícia + modificadores.
//
// Nunca inventa perícia/atributo/dado/CD: se o payload não declarar
// `pericia_teste` ou `atributo_ataque`, a magia NÃO é rolada
// automaticamente (`getSpellAttackProfile` devolve `rollable: false`,
// e quem chama registra lembrete manual). Alvo, área, distância, MIT e
// resistência ficam fora daqui — teatro da mente, resolvido pelo
// narrador em /dev/table.
// ---------------------------------------------------------------------

export interface SpellDamageComponent {
  /** Fórmula "NdM" quando estruturada — ausente em dano fixo. */
  dado?: string;
  /** Dano fixo quando o payload declara `valor`. */
  valor?: number;
  tipoDano: string;
  subtipoDano: string | null;
}

/** Todos os efeitos de dano da magia (uma magia de ataque pode ter mais de um, ex.: Descarga Elétrica 1d8 + 1d6). */
export function getSpellDamageComponents(spell: SpellContent): SpellDamageComponent[] {
  const componentes: SpellDamageComponent[] = [];
  for (const efeito of getSpellEffects(spell)) {
    if (efeito.tipo !== "dano" || typeof efeito.tipo_dano !== "string") continue;
    const dado = typeof efeito.dado === "string" ? efeito.dado : undefined;
    const valor = typeof efeito.valor === "number" ? efeito.valor : undefined;
    if (!dado && valor == null) continue;
    componentes.push({
      dado,
      valor,
      tipoDano: efeito.tipo_dano,
      subtipoDano: typeof efeito.subtipo_dano === "string" ? efeito.subtipo_dano : null,
    });
  }
  return componentes;
}

export interface SpellAttackProfile {
  /** true quando a magia é ataque mágico ESTRUTURADO (resolucao/tipo_magia = "ataque"). */
  isAttack: boolean;
  /** Perícia do teste de acerto (`pericia_teste`) — null quando ausente. */
  attackSkill: string | null;
  /** O que determina a quantidade de dados (`atributo_ataque`, ex.: "vertente") — null quando ausente. */
  attackAttribute: string | null;
  /** true só quando dá para rolar o acerto sem inventar nada: é ataque estruturado E tem perícia E `atributo_ataque` reconhecido ("vertente"). */
  rollable: boolean;
  /** Motivo textual quando NÃO é rolável (ataque sem perícia/atributo estruturado) — null quando rolável ou quando nem é ataque. */
  notRollableReason: string | null;
}

/** `true` quando a magia é ataque mágico estruturado (por payload, nunca por nome). */
export function isSpellAttack(spell: SpellContent): boolean {
  return spell.estatisticas.resolucao === "ataque" || spell.estatisticas.tipo_magia === "ataque";
}

/**
 * Perfil de ataque mágico da magia — detecta se é ataque estruturado e
 * se dá para rolar o acerto automaticamente sem inventar nada.
 * `atributo_ataque` reconhecido hoje: "vertente" (quantidade de dados =
 * nível de vertente). Qualquer outro valor não vira rolagem automática
 * (fica `rollable: false` com motivo).
 */
export function getSpellAttackProfile(spell: SpellContent): SpellAttackProfile {
  const isAttack = isSpellAttack(spell);
  const attackSkill = spell.estatisticas.periciaTeste;
  const attackAttribute = spell.estatisticas.atributoAtaque;
  if (!isAttack) {
    return { isAttack: false, attackSkill, attackAttribute, rollable: false, notRollableReason: null };
  }
  if (!attackSkill || !attackAttribute) {
    return {
      isAttack: true,
      attackSkill,
      attackAttribute,
      rollable: false,
      notRollableReason: "Ataque mágico sem perícia/atributo de acerto estruturado no conteúdo — role o teste manualmente pela aba Rolagens.",
    };
  }
  if (attackAttribute !== "vertente") {
    return {
      isAttack: true,
      attackSkill,
      attackAttribute,
      rollable: false,
      notRollableReason: `Ataque mágico com atributo de acerto "${attackAttribute}" ainda não modelado — role o teste manualmente pela aba Rolagens.`,
    };
  }
  return { isAttack: true, attackSkill, attackAttribute, rollable: true, notRollableReason: null };
}

export interface SpellAttackRoll {
  attackSkill: string;
  attackAttribute: string;
  /** Nível de vertente — entra no lugar do Atributo (1d10 + vertente + perícia). */
  diceCount: number;
  dice: number[];
  highestDie: number;
  /** Valor da perícia do conjurador (0 se não tiver). */
  skillValue: number;
  modifiersTotal: number;
  total: number;
}

/**
 * Rola o teste de acerto do ataque mágico com o helper canônico
 * (`rollPericia`) — 1d10 + nível de vertente + perícia + modificador.
 * `vertenteLevel` entra no lugar do Atributo. Devolve `null` quando a
 * magia não é ataque rolável (ver `getSpellAttackProfile`) ou quando o
 * nível de vertente é desconhecido (`null`) — nunca inventa dado/perícia.
 */
export function rollSpellAttack(params: {
  spell: SpellContent;
  character: Pick<Character, "pericias">;
  vertenteLevel: number | null;
  modifier?: number;
  /** Face do d10 que caiu na mesa; sem ela, o sorteio de sempre. */
  dado?: number;
}): SpellAttackRoll | null {
  const { spell, character, vertenteLevel, modifier = 0, dado } = params;
  const profile = getSpellAttackProfile(spell);
  if (!profile.rollable || profile.attackSkill == null) return null;
  if (vertenteLevel == null) return null;

  const diceCount = Math.max(0, Math.trunc(vertenteLevel));
  const skillValue = character.pericias?.[profile.attackSkill] ?? 0;
  const teste = {
    atributoId: profile.attackAttribute ?? "vertente",
    atributoNome: "Vertente",
    atributoValor: diceCount,
    periciaId: profile.attackSkill,
    periciaNome: profile.attackSkill,
    periciaValor: skillValue,
    modificador: modifier,
  };
  const resultado = dado === undefined ? rollPericia(teste) : resolverPericia(teste, [dado]);

  return {
    attackSkill: profile.attackSkill,
    attackAttribute: profile.attackAttribute ?? "vertente",
    diceCount,
    dice: resultado.dados,
    highestDie: resultado.dadoEscolhido,
    skillValue,
    modifiersTotal: modifier,
    total: resultado.total,
  };
}

/**
 * O que a conjuração rola, na ordem em que as faces voltam da mesa: o
 * dano, as rolagens avulsas da opção escolhida e o teste de acerto.
 */
export function formulasDaConjuracao(spell: SpellContent, rolagens: readonly { formula: string }[], vertenteLevel: number | null): { formula: string; tipo: "dano" | "avulsa" | "ataque" | "sobrecarga" }[] {
  const dano = getSpellDamageEffect(spell)?.dado;
  return [
    ...(dano ? [{ formula: dano, tipo: "dano" as const }] : []),
    ...rolagens.map((r) => ({ formula: r.formula, tipo: "avulsa" as const })),
    ...(vertenteLevel != null && getSpellAttackProfile(spell).rollable ? [{ formula: "1d10", tipo: "ataque" as const }, { formula: "1d10", tipo: "sobrecarga" as const }] : []),
  ];
}

/** O teste de acerto como rolagem do chat: o cartão mostra os dois dados e deixa trocar pelo de Sobrecarga. */
export function rolagemDoAcerto(acerto: SpellAttackRoll, dadoSobrecarga: number | null, quem: { id: string | null; nome: string }, magia: string): Record<string, unknown> {
  return {
    characterId: quem.id, characterNome: quem.nome, atributo: "Vertente", atributoValor: acerto.diceCount,
    pericia: acerto.attackSkill.charAt(0).toUpperCase() + acerto.attackSkill.slice(1), periciaValor: acerto.skillValue, modificador: acerto.modifiersTotal,
    regra: "1d10", faces: 10, dados: acerto.dice, dadoEscolhido: acerto.highestDie, dadoSobrecarga, total: acerto.total,
    cd: null, intencaoTipo: "ATAQUE", intencaoNome: magia, origem: "Conjuração", source: "ataque_magico",
  };
}

/**
 * Efeitos da magia que NÃO são automatizados — descritos textualmente a
 * partir do payload (aplicar/remover condição no alvo, cura em alvo,
 * recurso temporário, teste colateral, modificador sem duração
 * rastreada). Alvo é sempre teatro da mente: nada disso é aplicado
 * automaticamente (checkpoint pós-v0.64).
 */
export function describeSpellManualEffects(spell: SpellContent): string[] {
  const linhas: string[] = [];
  for (const efeito of getSpellEffects(spell)) {
    switch (efeito.tipo) {
      case "dano":
      case "efeito_com_resistencia":
        break; // tratados pelo fluxo de dano/resistência.
      case "narrativo":
        break; // o próprio texto da magia já é a regra; o importador só grava um aviso genérico aqui.
      case "aplicar_condicao":
        linhas.push(
          `Aplica a condição "${typeof efeito.condicao === "string" ? efeito.condicao : "?"}" no alvo${typeof efeito.duracao === "string" ? ` (${efeito.duracao.replace(/_/g, " ")})` : ""} — aplicação manual pelo narrador.`,
        );
        break;
      case "remover_condicao":
        linhas.push(`Remove a condição "${typeof efeito.condicao === "string" ? efeito.condicao : "?"}" do alvo — aplicação manual.`);
        break;
      case "cura":
        linhas.push(
          `Cura ${typeof efeito.dado === "string" ? efeito.dado : typeof efeito.valor === "number" ? efeito.valor : "?"} de ${efeito.recurso === "pe" ? "PE" : "PV"} no alvo — aplicação manual (alvo escolhido narrativamente).`,
        );
        break;
      case "recurso_temporario":
        linhas.push(
          `Concede ${typeof efeito.valor === "number" ? efeito.valor : "?"} de ${efeito.recurso === "pe" ? "PE" : efeito.recurso === "mana" ? "Mana" : "PV"} temporário — aplicação manual (duração não rastreada).`,
        );
        break;
      case "teste_colateral": {
        const pericia = typeof efeito.pericia === "string" ? efeito.pericia : "?";
        const cd = typeof efeito.cd === "number" ? `CD ${efeito.cd}` : "CD não estruturada";
        const momento = typeof efeito.momento === "string" ? efeito.momento.replace(/_/g, " ") : null;
        const falha = asRecord(efeito.falha);
        const falhaTexto = typeof falha?.aplicar_condicao === "string" ? `; em falha aplica "${falha.aplicar_condicao}"` : "";
        linhas.push(`Teste colateral do conjurador: ${pericia} (${cd})${momento ? ` — ${momento}` : ""}${falhaTexto} — rolar manualmente.`);
        break;
      }
      case "modificador": {
        const valor = typeof efeito.valor === "number" ? efeito.valor : null;
        const tags = asStringArray(efeito.alvo_tags);
        if (valor != null && tags.length > 0) {
          linhas.push(`Modificador ${valor >= 0 ? "+" : ""}${valor} em ${tags.join("/")} — aplicar manualmente (duração/sustentação não rastreada).`);
        } else {
          linhas.push(`Modificador declarado no payload sem estrutura completa — resolução manual.`);
        }
        break;
      }
      default:
        linhas.push(`Efeito "${efeito.tipo.replace(/_/g, " ")}" — resolução manual.`);
    }
  }
  return linhas;
}

export interface SpellCastDamage {
  formula: string;
  result: number;
  tipoDano: string;
  subtipoDano: string | null;
  /** "metade" etc. — em sucesso do alvo, ajustado manualmente. */
  sucesso: string | null;
  /** true quando o "dano" era `valor` fixo (não houve rolagem). */
  fixo: boolean;
}

export interface SpellCastResolution {
  /** `estatisticas.resolucao` — "automatica" | "resistencia" | "ataque". */
  resolucao: string;
  resistance: ResolvedSpellResistance | null;
  damage: SpellCastDamage | null;
  /** Perfil de ataque mágico (checkpoint pós-v0.70) — `isAttack: false` quando a magia não é ataque estruturado. */
  attackProfile: SpellAttackProfile;
  manualEffects: string[];
  reminders: string[];
}

/**
 * Cartão de resolução da conjuração (checkpoint pós-v0.64, CD de
 * vertente no pós-v0.69) — rola o dano (quando estruturado), calcula a
 * CD de resistência (`6 + nível da vertente`, `resolveSpellResistance`)
 * e lista os efeitos manuais. NUNCA aplica nada em alvo (teatro da
 * mente); o narrador usa as ferramentas existentes de /dev/table.
 *
 * `vertenteLevel` vem de `getVertenteLevel(character, spell.vertente)`
 * — `null` quando o personagem não tem esse nível definido ainda; a CD
 * fica `null` nesse caso (nunca inventa um nível/CD).
 *
 * Sobrecarga: auditoria do catálogo (132 magias) não encontrou NENHUM
 * campo estruturado de sobrecarga em payload de magia — não há o que
 * automatizar aqui; registrado como pendência de conteúdo (o fluxo de
 * Surto usa `sobrecarga_usada_dia`, ver overload.ts).
 */
export function prepareSpellCastResolution(spell: SpellContent, rng?: () => number, vertenteLevel: number | null = null): SpellCastResolution {
  const resistance = resolveSpellResistance(spell, vertenteLevel);
  const damageEffect = getSpellDamageEffect(spell);
  const reminders: string[] = [];

  let damage: SpellCastDamage | null = null;
  if (damageEffect) {
    const result = rollSpellDamage(spell, rng);
    if (result != null) {
      damage = {
        formula: damageEffect.dado ?? String(damageEffect.valor),
        result,
        tipoDano: damageEffect.tipo_dano,
        subtipoDano: damageEffect.subtipo_dano ?? null,
        sucesso: damageEffect.sucesso ?? null,
        fixo: !damageEffect.dado,
      };
      reminders.push("Dano rolado/preparado, nunca aplicado automaticamente — escolha alvos manualmente e resolva pelo painel do narrador.");
      if (damage.sucesso) reminders.push(`Em sucesso do alvo: ${damage.sucesso.replace(/_/g, " ")} — ajuste manual.`);
    }
  }

  if (resistance) {
    if (resistance.cd != null) {
      reminders.push(`Resistência do alvo: ${resistance.acoes.join("/") || "?"} (CD ${resistance.cd})${resistance.condicional ? " — condicional, ver texto da magia" : ""}.`);
    } else if (resistance.usesVertenteLevel) {
      reminders.push(
        `Resistência do alvo: ${resistance.acoes.join("/") || "?"} — CD depende do nível da vertente (6 + nível), que ainda não está definido na ficha (aba Magias). Defina o nível para calcular a CD.`,
      );
    } else {
      reminders.push(`Resistência do alvo: ${resistance.acoes.join("/") || "?"}${resistance.condicional ? " — condicional, ver texto da magia" : ""} — CD não estruturada.`);
    }
  }
  const attackProfile = getSpellAttackProfile(spell);
  if (attackProfile.isAttack) {
    if (attackProfile.rollable) {
      reminders.push("Ataque mágico — o teste de acerto é rolado na conjuração; o narrador resolve dano/MIT/região em /dev/table (Resolver ataque mágico).");
    } else if (attackProfile.notRollableReason) {
      reminders.push(attackProfile.notRollableReason);
    }
    if (spell.estatisticas.areaTexto || spell.estatisticas.areaTipo) {
      reminders.push(
        `Área declarada (${spell.estatisticas.areaTexto ?? spell.estatisticas.areaTipo}) — sem automação de área/múltiplos alvos; região corporal não se aplica. Resolva alvos manualmente.`,
      );
    }
    if (spell.estatisticas.alcanceTexto) {
      reminders.push(`Alcance: ${spell.estatisticas.alcanceTexto} — não validado automaticamente.`);
    }
  }

  return {
    resolucao: spell.estatisticas.resolucao,
    resistance,
    damage,
    attackProfile,
    manualEffects: describeSpellManualEffects(spell),
    reminders,
  };
}

// ---------------------------------------------------------------------
// Magias aprendidas — checkpoint v0.50.1/v0.50.2. Não existe passo
// separado de "conhecer a vertente": conhecer a vertente é só uma
// CONSEQUÊNCIA de já ter aprendido pelo menos 1 magia dela
// (`getKnownVertentes`). Aprender é por magia individual, mesmo padrão
// de `acquireTalentLevel`/`removeTalentLevel` (v0.48) — idempotente,
// um item por magia aprendida.
// ---------------------------------------------------------------------

export interface LearnedSpell {
  id: string;
  spellSlug: string;
  aprendidaEm: string;
  /** Aprendida pela magia adicional do Ranking, e não pelo nível da Vertente (ver `escolhasMagia.ts`). */
  escolha?: "ranking";
}

/** Magias que vêm sozinhas com a Vertente: não ocupam vaga nem precisam ser escolhidas. */
export const MAGIAS_AUTOMATICAS = [{ slug: "sinaptica_mergulho", vertente: "sinaptica", nivel: 1 }] as const;

type FichaComMagias = Pick<Character, "magias_aprendidas"> & Partial<Pick<Character, "niveis_vertente">>;

/** As magias gravadas na ficha mais as automáticas das Vertentes que ela tem. Nada é gravado. */
export function getLearnedSpells(character: FichaComMagias): LearnedSpell[] {
  const gravadas = character.magias_aprendidas ?? [];
  const automaticas = MAGIAS_AUTOMATICAS.filter((m) => !gravadas.some((g) => g.spellSlug === m.slug)
    && (getVertenteLevel({ niveis_vertente: character.niveis_vertente }, m.vertente) ?? 0) >= m.nivel);
  return automaticas.length ? [...gravadas, ...automaticas.map((m) => ({ id: `automatica:${m.slug}`, spellSlug: m.slug, aprendidaEm: "" }))] : gravadas;
}

export function learnSpell(character: Character, spellSlug: string, nowIso: string, escolha?: LearnedSpell["escolha"]): Character {
  const atuais = character.magias_aprendidas ?? [];
  if (atuais.some((m) => m.spellSlug === spellSlug)) return character;
  const nova: LearnedSpell = { id: crypto.randomUUID(), spellSlug, aprendidaEm: nowIso, ...(escolha ? { escolha } : {}) };
  return { ...character, magias_aprendidas: [...atuais, nova] };
}

export function forgetSpell(character: Character, learnedId: string): Character {
  const atuais = character.magias_aprendidas ?? [];
  const next = atuais.filter((m) => m.id !== learnedId);
  if (next.length === atuais.length) return character;
  return { ...character, magias_aprendidas: next };
}

export function isSpellLearned(character: FichaComMagias, spellSlug: string): boolean {
  return getLearnedSpells(character).some((m) => m.spellSlug === spellSlug);
}

/**
 * Vertentes "conhecidas" — derivadas, nunca um campo próprio: uma
 * vertente é conhecida assim que o personagem aprende a PRIMEIRA magia
 * dela. Sem passo manual de "marcar vertente conhecida" (removido no
 * checkpoint v0.50.2 a pedido do usuário — redundante com aprender
 * magia individual).
 */
export function getKnownVertentes(
  character: Pick<Character, "magias_aprendidas">,
  spells: SpellContent[],
): string[] {
  const aprendidas = new Set((character.magias_aprendidas ?? []).map((m) => m.spellSlug));
  const vertentes = new Set<string>();
  for (const spell of spells) {
    if (aprendidas.has(spell.slug)) vertentes.add(spell.vertente);
  }
  return [...vertentes];
}

// ---------------------------------------------------------------------
// Conjurar — desconta PA/Mana, nunca inventa custo_mana ausente.
// ---------------------------------------------------------------------

export interface CastSpellResult {
  character: Character;
  ok: boolean;
  reason?: string;
  paBefore: number;
  paAfter: number;
  manaBefore?: number;
  manaAfter?: number;
  /** Mana temporária consumida ANTES da mana normal (PRD 10.3) — 0 quando não havia/não foi usada. */
  manaTemporariaBefore?: number;
  manaTemporariaAfter?: number;
  manaCostUnknown: boolean;
}

/**
 * Desconta PA (sempre) e Mana (só se `custo_mana` for um número real no
 * conteúdo — placeholder `null` não bloqueia a conjuração, só marca
 * `manaCostUnknown: true` para a UI avisar). Sem PA suficiente, devolve
 * `ok:false` sem mutar nada (mesmo padrão de `canPayActionCost`/
 * `purchaseItem`).
 *
 * Nível de vertente (checkpoint pós-v0.70) — PRIMEIRA checagem, antes
 * de qualquer outra: magia com `estatisticas.nivel` acima do nível
 * investido na vertente do personagem (`checkSpellVertenteLevel`) é
 * BLOQUEADA aqui, não só sinalizada — devolve `ok:false` sem gastar PA,
 * Mana, nem mutar o personagem. Sem nível definido para a vertente
 * (`vertenteLevel === null`, personagem legado ou vertente ainda não
 * configurada), a conjuração NÃO é bloqueada por este motivo — decisão
 * deliberada de compatibilidade (documentada em `checkSpellVertenteLevel`
 * e no relatório do checkpoint): travar todo personagem sem
 * `niveis_vertente` quebraria fichas antigas sem nenhum aviso prévio.
 *
 * Mana temporária (checkpoint v0.53, PRD 10.3: "Mana temporária é uma
 * camada consumida antes da mana normal") é drenada PRIMEIRO — só o
 * restante do custo (se houver) desconta a Mana normal. Insuficiência é
 * checada contra a SOMA (mana + mana_temporaria); nunca deixa nenhuma
 * das duas negativa.
 */
export function castSpell(params: {
  character: Character;
  spell: SpellContent;
  paMax: number;
  manaMax: number;
  /** Custo escolhido ao conjurar (nível da tabela, valor no intervalo) — ver `getSpellCostChoice`. Substitui `custo_mana`. */
  custoManaEscolhido?: number | null;
}): CastSpellResult {
  const { character, spell, paMax, manaMax, custoManaEscolhido } = params;
  const paGastosAntes = character.estado_jogo?.pa_gastos ?? 0;
  const paBefore = Math.max(0, paMax - paGastosAntes);

  const nivelCheck = checkSpellVertenteLevel(spell, character);
  if (nivelCheck.aboveLevel) {
    return {
      character,
      ok: false,
      reason: `Nível de vertente insuficiente para conjurar ${spell.nome} — exige nível ${spell.estatisticas.nivel} de ${spell.vertente}, personagem tem nível ${nivelCheck.vertenteLevel}.`,
      paBefore,
      paAfter: paBefore,
      manaCostUnknown: spell.estatisticas.custo_mana == null,
    };
  }

  const custoPa = spell.estatisticas.custo_pa;

  const avisoPa = custoPa > paBefore ? `PA insuficiente (atual: ${paBefore}, necessário: ${custoPa}).` : undefined;

  const escolhido = typeof custoManaEscolhido === "number" && custoManaEscolhido >= 0 ? custoManaEscolhido : null;
  const manaCostUnknown = escolhido == null && spell.estatisticas.custo_mana == null;
  const manaAntes = character.recursos_atuais?.mana ?? manaMax;
  const manaTemporariaAntes = character.recursos_atuais?.mana_temporaria ?? 0;
  const custoMana = escolhido ?? spell.estatisticas.custo_mana ?? 0;

  if (!manaCostUnknown && custoMana > manaAntes + manaTemporariaAntes) {
    return {
      character,
      ok: false,
      reason: `Mana insuficiente (atual: ${manaAntes}${manaTemporariaAntes > 0 ? ` + ${manaTemporariaAntes} temporária` : ""}, necessário: ${custoMana}).`,
      paBefore,
      paAfter: paBefore,
      manaBefore: manaAntes,
      manaAfter: manaAntes,
      manaTemporariaBefore: manaTemporariaAntes,
      manaTemporariaAfter: manaTemporariaAntes,
      manaCostUnknown,
    };
  }

  const consumidoDaTemporaria = manaCostUnknown ? 0 : Math.min(manaTemporariaAntes, custoMana);
  const manaTemporariaDepois = manaTemporariaAntes - consumidoDaTemporaria;
  const manaDepois = manaCostUnknown ? manaAntes : manaAntes - (custoMana - consumidoDaTemporaria);
  const nextCharacter: Character = {
    ...character,
    estado_jogo: { ...character.estado_jogo, pa_gastos: somarPaGastos(paGastosAntes, custoPa, paMax) },
    recursos_atuais: manaCostUnknown
      ? character.recursos_atuais
      : { ...character.recursos_atuais, mana: manaDepois, mana_temporaria: manaTemporariaDepois },
  };

  return {
    character: nextCharacter,
    ok: true,
    paBefore,
    paAfter: paBefore - custoPa,
    reason: avisoPa,
    manaBefore: manaAntes,
    manaAfter: manaDepois,
    manaTemporariaBefore: manaTemporariaAntes,
    manaTemporariaAfter: manaTemporariaDepois,
    manaCostUnknown,
  };
}
