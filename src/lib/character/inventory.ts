import { aplicarComandoRpi, nivelDoModeloRpi } from "./identity";
import { ehMochilaMk } from "./backpacks";
import { resumoDeCarga } from "./carga";
import { equipmentPositions, occupiedEquipmentPositions } from "./equipmentPositions";
import { nasDuasMaos, pecasDaArma } from "./kits";
import { periciaAtual } from "./periciasRenomeadas";
/**
 * Inventário, carteira e loja do Mercado Noturno — checkpoint v0.49
 * (PRD 13), modelo de slots de runa no v0.56. Catálogo inteiro de
 * itens vem de `content_documents` (content_type="item", `listItems()`,
 * já existente — 273 itens publicados do Mercado Noturno v1.2,
 * incluindo módulos de escalpo representados como itens de leitura).
 * A ficha NUNCA depende de lista hardcoded — cada item no
 * inventário é uma INSTÂNCIA ligada ao slug do modelo publicado, com
 * estado próprio (quantidade, loadout, runas instaladas).
 *
 * Escopo deliberadamente pequeno (mesmo critério de v0.47/v0.48):
 * comprar item da loja (desconta carteira, cria instância) e gerenciar
 * loadout simples (equipado/empunhado/acesso rápido/mochila). NÃO
 * implementado (PRD 13.4–13.9, nenhum checkpoint anterior cobriu):
 * MIT/PD por região, munição/Rajada, propriedades em crítico, kravita,
 * ações de item (granadas/farmácia/vertinas aplicando efeito
 * automático), desconto/fiado do Mercador, envio para inventário do
 * bando. Tudo isso fica como pendência documentada.
 *
 * Runas instaladas (v0.56, achado Caso B do checkpoint anterior):
 * auditoria de `db_runas_normalizado_v1_2.json` e
 * `db_equipamentos_normalizado_v1_2.json` encontrou regra canônica
 * SUFICIENTE (Caso A) — `rune.slots_possiveis` (categoria: "arma"/
 * "armadura"/"escudo"), `rune.restricao_subtipo` (opcional, casa com
 * `item.subtipo` só em armas) e `item.estatisticas.slots_runa_max`
 * (limite real por item, presente em TODAS as armas/armaduras/escudos
 * do DB). `getRuneCompatibility`/`installRuneOnItem` implementam essa
 * validação completa — nunca inventam limite quando o dado existe.
 *
 * Equipamento defensivo/MIT/PD (v0.58): Caso B — `estatisticas.mit_base`
 * (armaduras) e `estatisticas.pd_max` (escudos) existem em 100% dos
 * respectivos itens do DB, mas o projeto ainda não tem um modelo de
 * "slot equipado" nem região corporal (PRD 13.7 trata sobreposição por
 * região, fora de escopo aqui). `equipDefensiveItem`/`getEquippedDefenseProfile`
 * implementam o modelo MÍNIMO seguro: só uma armadura e um escudo ativos
 * por vez, MIT/PD nunca somados entre itens. Aplicação de dano
 * (resolução de MIT/PD contra dano recebido) é escopo de checkpoint
 * seguinte — aqui só o estado (equipado, MIT/PD atual) é gerenciado.
 */

import { normalizeMarketTechnicalFields } from "./marketTechnicalFields";
import type {
  Character,
  TechnicalItemPropertyInstance,
  TechnicalItemSourceType,
  TechnicalItemState,
} from "./types";
import type { ActiveEffect } from "./activeEffects";
import type { TechnicalContentItem } from "../content";
import {
  deriveModoMunicao,
  hasExistingAljava,
  createAljavaInstance,
  parseKitQuantidade,
  getAljavaInstances,
  addFletchasToAljava,
  ALJAVA_ITEM_SLUG,
  clearBowSelectionsForAljava,
} from "./ammunition";

// ---------------------------------------------------------------------
// Conteúdo bruto (subconjunto lido de content_documents.payload)
// ---------------------------------------------------------------------

export interface ItemContent {
  disponivelCatalogo?: boolean;
  /** Pais declarados pelo catálogo para apresentação dos complementos. */
  marketEscalpoSlugs?: string[];
  id: string;
  slug: string;
  nome: string;
  categoria: string;
  categoria_label?: string;
  /** subtipo do modelo (ex.: "corpo_a_corpo" em armas) — usado só para checar `restricao_subtipo` de runa. */
  subtipo?: string;
  /**
   * `estatisticas.classe_porte` — vocabulário canônico M46 ("leve" |
   * "media" | "pesada"), presente em 55 dos 120 itens publicados.
   * `null` nos outros (consumíveis, munição, kits, veículos). É o
   * insumo da conversão porte → espaços, que vive em `carga.ts` — este
   * campo só LÊ o dado, não decide quanto ele custa.
   */
  classePorte: string | null;
  /** Porte pela seção do livro em que a arma está ("ARMAS LEVES"). Só para mostrar: `classePorte` falta em quase todas. */
  porteNoLivro?: "leve" | "média" | "pesada";
  /** Seção própria no livro, à parte do tipo: "ARMAS DE CRISTALÍDEO". O `subtipo` segue o tipo de que a arma é (branca, disparo, fogo). */
  linha?: string;
  /** `estatisticas.unidades_separadas` — o kit entra no inventário como peças avulsas (um par de lâminas, uma por mão), não como pilha. */
  unidadesSeparadas?: boolean;
  /**
   * `estatisticas.espacos_texto` — o custo em espaços de mochila como o
   * conteúdo publicado escreve ("3", "1 (kit)", "Carga", "Não aplicável").
   * Lido cru; quem converte em número é `espacosDoItem` (`carga.ts`).
   */
  espacosTexto: string | null;
  raridade?: string;
  preco: number;
  descricao_curta?: string;
  descricao_longa?: string;
  tags: string[];
  /** Slugs canônicos de `estatisticas.propriedades` do modelo. */
  propertySlugs: string[];
  /** `estatisticas.rajada_x` — disparos da propriedade Rajada deste modelo. */
  rajadaX: number | null;
  /** Campo de modelo presente em armaduras/escudos; não representa o estado atual da instância. */
  ocultavel?: "sim" | "parcial" | "nao";
  /** Verdadeiro somente quando `estatisticas.municao_max` existe como número no modelo. */
  usesAmmunition: boolean;
  /** `estatisticas.municao_max` — capacidade do carregador/câmara. `null` = sem munição ou dado ausente. */
  municaoMax: number | null;
  /** `estatisticas.municao_compativel` — slug da família de munição aceita (ex.: "mun_pistola", "flecha_simples", "virotes"). `null` = ausente. */
  municaoCompativelSlug: string | null;
  /** `estatisticas.slots_runa_max` do payload real — `null` quando o item não aceita runa ou o dado está ausente (nunca inventado). */
  slotsRunaMax: number | null;
  /** `estatisticas.mit_base` (armaduras) — MIT máximo do modelo. `null` = item não é armadura ou o dado está ausente. */
  mitMax: number | null;
  /** `estatisticas.pd_max` (escudos) — PD máximo do modelo. `null` = item não é escudo ou o dado está ausente. */
  pdMax: number | null;
  /** `estatisticas.tipo_protecao` ("fisica"/"energetica"/"hibrida") — usado só para checar se o MIT/PD se aplica ao tipo de dano recebido. */
  tipoProtecao: string | null;
  /**
   * `estatisticas.regioes` das armaduras — regiões do corpo cobertas
   * ("cabeca" | "tronco" | "bracos" | "pernas"). Dado CANÔNICO já
   * presente em 100% das armaduras do DB; exposto aqui para o paper
   * doll do Console poder decidir compatibilidade de slot sem inventar
   * regra. Vazio para itens que não são armadura.
   *
   * NÃO é o modelo de sobreposição por região do PRD 13.7 (que trata
   * de duas armaduras cobrindo a mesma região) — isso continua fora de
   * escopo. Aqui é só leitura de compatibilidade.
   */
  regioes: string[];
  /** `estatisticas.compatibilidade.familia` — família da munição (ex.: "flecha_simples", "mun_pistola"). `null` para não-munições. */
  ammoFamilia: string | null;
  /** `estatisticas.compatibilidade.itens` — slugs de armas compatíveis com esta munição. Vazio para não-munições. */
  ammoArmasCompativeis: string[];
  /** `estatisticas.kit` parsado como inteiro — quantidade de balas/flechas por kit comprado. `null` se ausente ou não é munição. */
  ammoKitQuantidade: number | null;
  maos?: 1 | 2 | null;
  classeArmadura?: string | null;
  posicaoMobilidade?: "estrutura_dorsal" | "locomocao" | null;
  capacidadeMochila?: number | null;
  compatibilidadeArmadura?: string[];
  suporteMunicao?: { tipo: "aljava" | "cartucheira"; capacidade: number; autoalimentadora: boolean } | null;
  modosAtaque?: { id: string; dado_dano: string; tipo_dano: string; subtipo_dano: string; soma_atributo: string; pericia_teste: string }[];
  /** `estatisticas.inclui_na_compra` — descritivo (ex.: "10 flechas simples") do que vem incluído na compra da arma. `null` se ausente. */
  inclui_na_compra?: string | null;
  /** `estatisticas.dado_dano` (ex.: "1d6") — dano-base da arma, textual. `null` se ausente/não estruturado. */
  danoBase: string | null;
  /** `estatisticas.tipo_dano` (ex.: "fisico"). `null` se ausente. */
  tipoDano: string | null;
  /** `estatisticas.subtipo_dano` (ex.: "perfurante"). `null` se ausente. */
  subtipoDano: string | null;
  /**
   * `estatisticas.subtipos_dano_possiveis` — armas que o portador
   * ESCOLHE como golpeia (adaga, espada, alabarda: "cortante" ou
   * "perfurante"). Vazio quando o item não dá escolha. Complementa
   * `subtipoDano`, que é o subtipo FIXO: um item tem um ou outro,
   * nunca os dois.
   */
  subtiposDanoPossiveis: string[];
  /** `estatisticas.pericia_teste` (ex.: "luta", "pontaria") — perícia declarada pelo conteúdo para o teste de ataque. `null` se ausente. */
  periciaAtaque: string | null;
  /** `estatisticas.soma_atributo` (ex.: "corpo") — atributo somado ao teste de ataque, se o conteúdo declarar. `null` se ausente/não aplicável. */
  atributoAtaque: string | null;
  /** `estatisticas.custo_pa` quando NÚMERO — custo estruturado de PA para usar o item (farmácia/granadas). `null` quando ausente OU não numérico (ver `custoPaUsoTexto`). */
  custoPaUso: number | null;
  /** `estatisticas.custo_pa` quando é TEXTO (ex.: "aplicado_no_inicio_do_descanso") — custo não estruturado, nunca convertido em número. `null` quando ausente ou já numérico. */
  custoPaUsoTexto: string | null;
  /** `estatisticas.area_m` (granadas/explosivos) — raio/área em metros, só para exibição/lembrete. `null` se ausente. */
  areaMetros: number | null;
  /** `estatisticas.alcance_arremesso_m` (granadas) — alcance de arremesso em metros, só para exibição. `null` se ausente. */
  alcanceArremessoMetros: number | null;
  /**
   * `estatisticas.alcance` das armas — objeto, não número:
   * `{tipo:"adjacente", estendido_m?}` para corpo a corpo, ou
   * `{tipo:"distancia", eficaz_m, max_m, penalidade_alem_eficaz}` para
   * as de distância. `null` quando o item não declara alcance.
   */
  alcance: {
    tipo: string;
    estendidoM: number | null;
    eficazM: number | null;
    maxM: number | null;
    penalidadeAlemEficaz: number | null;
  } | null;
  /** `estatisticas.cargas_max` (consumíveis de farmácia/granadas com carga própria) — `null` = item usa `quantidade` da instância como consumo direto. */
  cargasMax: number | null;
  /**
   * Quantos usos o item tem antes de acabar — lido do texto do efeito do
   * Notion ("Uso único." = 1, "3 usos." = 3). Explosivo e vertina sem esse
   * texto contam como uso único. `null` = o item NÃO é gasto ao usar
   * (dispositivo, ferramenta…).
   */
  usos: number | null;
  /** `estatisticas.pericia_teste` no contexto de USO do item (ex.: "biologia" em farmácia) — mesmo campo bruto de `periciaAtaque`, mas nomeado para o contexto de uso, nunca inferido. `null` se ausente. */
  periciaUso: string | null;
  /** `estatisticas.alvo` (ex.: "adjacente_ou_proprio") — texto do escopo de alvo declarado pelo conteúdo; nunca usado para alvo estruturado. `null` se ausente. */
  alvoUso: string | null;
  /** Payload bruto de automação (`payload_automacao`) — preservado sem achatar; `getItemUseEffects` (itemUse.ts) lê `efeitos` daqui, mesmo padrão de `getConditionEndRoundEffects`/`getSpellEffects`. */
  payloadAutomacao: unknown;
  status: string;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** Preserva o payload inteiro do registro — não achata nem descarta campos (estatísticas completas ficam disponíveis para checkpoints futuros). */
function usosDoItem(raw: Record<string, unknown>, estatisticas: Record<string, unknown> | null | undefined): number | null {
  const campos = estatisticas?.campos_tabela as Record<string, unknown> | undefined;
  const texto = [campos?.Efeito, raw.descricao_curta].filter((t): t is string => typeof t === "string").join(" ");
  if (/uso\s+único/i.test(texto)) return 1;
  const n = /(\d+)\s+usos?\b/i.exec(texto);
  if (n) return Number(n[1]);
  return raw.categoria === "explosivo" || raw.categoria === "vertina" ? 1 : null;
}

/** Os explosivos trazem o PA só na tabela do livro, como texto ("2"). */
function paDaTabela(estatisticas: Record<string, unknown> | null | undefined): number | null {
  const pa = asRecord(estatisticas?.campos_tabela)?.PA;
  return typeof pa === "string" && /^\d+$/.test(pa.trim()) ? Number(pa) : null;
}

/** Na farmácia o custo está só na descrição: "**Uso:** **`2 PA`**". */
function paDaDescricao(raw: Record<string, unknown>): number | null {
  const n = typeof raw.descricao_longa === "string" ? /\b(?:Uso|PA para uso):\**\s*[*`]*(\d)\b(?:\s*PA\b)?/i.exec(raw.descricao_longa) : null;
  return n ? Number(n[1]) : null;
}

/** Nas granadas o alcance do arremesso está só na descrição: "**Alcance:** 10 metros". */
function arremessoDaDescricao(raw: Record<string, unknown>): number | null {
  if (raw.categoria !== "explosivo") return null;
  const n = /\bAlcance:\**\s*(\d+)\s*(?:m\b|metros)/i.exec([raw.descricao_longa, raw.descricao_curta].filter((t) => typeof t === "string").join("\n"));
  return n ? Number(n[1]) : null;
}

function porteNoLivro(raw: Record<string, unknown>): ItemContent["porteNoLivro"] {
  const secao = asStringArray(asRecord(raw.dados_notion)?.secao).join(" ");
  return /ARMAS LEVES/i.test(secao) ? "leve" : /ARMAS M[ÉE]DIAS/i.test(secao) ? "média" : /ARMAS PESADAS/i.test(secao) ? "pesada" : undefined;
}

export function normalizeItemContent(raw: Record<string, unknown>): ItemContent {
  raw = normalizeMarketTechnicalFields(raw).raw;
  const estatisticas = asRecord(raw.estatisticas);
  return {
    marketEscalpoSlugs: asRecord(raw.vinculos_sugeridos)?.content_type === "escalpo"
      ? asStringArray(asRecord(raw.vinculos_sugeridos)?.slugs) : undefined,
    id: String(raw.id ?? raw.slug ?? ""),
    disponivelCatalogo: raw.disponivel_catalogo !== false,
    slug: String(raw.slug ?? raw.id ?? ""),
    nome: String(raw.nome ?? raw.slug ?? "Item"),
    categoria: String(raw.categoria ?? ""),
    categoria_label: typeof raw.categoria_label === "string" ? raw.categoria_label : undefined,
    subtipo: typeof raw.subtipo === "string" ? raw.subtipo : undefined,
    // O conteúdo grava "muito_raro"; a interface nunca mostra o "_" do identificador.
    raridade: typeof raw.raridade === "string" ? raw.raridade.replace(/_/g, " ") : undefined,
    preco: typeof raw.preco === "number" && Number.isFinite(raw.preco) ? raw.preco : 0,
    descricao_curta: typeof raw.descricao_curta === "string" ? raw.descricao_curta : undefined,
    descricao_longa: typeof raw.descricao_longa === "string" ? raw.descricao_longa : undefined,
    tags: asStringArray(raw.tags),
    propertySlugs: asStringArray(estatisticas?.propriedades),
    rajadaX: typeof estatisticas?.rajada_x === "number" && Number.isInteger(estatisticas.rajada_x) && estatisticas.rajada_x > 0 ? estatisticas.rajada_x : null,
    ocultavel:
      raw.ocultavel === "sim" || raw.ocultavel === "parcial" || raw.ocultavel === "nao"
        ? raw.ocultavel
        : undefined,
    usesAmmunition: typeof estatisticas?.municao_max === "number",
    // Arco de Rajada comporta uma flecha pronta por disparo ("1 flecha por disparo" chega como 1).
    municaoMax: typeof estatisticas?.municao_max !== "number" ? null
      : estatisticas.municao_compativel === "flecha_simples" && typeof estatisticas.rajada_x === "number" ? Math.max(estatisticas.municao_max, estatisticas.rajada_x)
      : estatisticas.municao_max,
    municaoCompativelSlug: typeof estatisticas?.municao_compativel === "string" ? estatisticas.municao_compativel : null,
    slotsRunaMax: typeof estatisticas?.slots_runa_max === "number" ? estatisticas.slots_runa_max : null,
    mitMax: typeof estatisticas?.mit_base === "number" ? estatisticas.mit_base : null,
    pdMax: typeof estatisticas?.pd_max === "number" ? estatisticas.pd_max : null,
    tipoProtecao: typeof estatisticas?.tipo_protecao === "string" ? estatisticas.tipo_protecao : null,
    regioes: asStringArray(estatisticas?.regioes),
    ammoFamilia: (() => {
      const compat = asRecord(estatisticas?.compatibilidade);
      return typeof compat?.familia === "string" ? compat.familia : null;
    })(),
    ammoArmasCompativeis: (() => {
      const compat = asRecord(estatisticas?.compatibilidade);
      return asStringArray(compat?.itens);
    })(),
    ammoKitQuantidade: parseKitQuantidade(estatisticas?.kit),
    unidadesSeparadas: estatisticas?.unidades_separadas === true || undefined,
    posicaoMobilidade: estatisticas?.posicao_mobilidade === "estrutura_dorsal" || estatisticas?.posicao_mobilidade === "locomocao" ? estatisticas.posicao_mobilidade : null,
    capacidadeMochila: typeof estatisticas?.capacidade_mochila === "number" ? estatisticas.capacidade_mochila : null,
    classeArmadura: typeof estatisticas?.classe_armadura === "string" ? estatisticas.classe_armadura : null,
    compatibilidadeArmadura: asStringArray(estatisticas?.compatibilidade_armadura),
    maos: estatisticas?.maos === 1 || estatisticas?.maos === 2 ? estatisticas.maos : null,
    suporteMunicao: asRecord(estatisticas?.suporte_municao) as ItemContent["suporteMunicao"] ?? null,
    modosAtaque: Array.isArray(estatisticas?.modos_ataque) ? (estatisticas.modos_ataque as NonNullable<ItemContent["modosAtaque"]>).map((m) => ({ ...m, pericia_teste: periciaAtual(m.pericia_teste) })) : [],
    inclui_na_compra: typeof estatisticas?.inclui_na_compra === "string" ? estatisticas.inclui_na_compra : undefined,
    danoBase: typeof estatisticas?.dado_dano === "string" ? estatisticas.dado_dano : null,
    tipoDano: typeof estatisticas?.tipo_dano === "string" ? estatisticas.tipo_dano : null,
    subtipoDano: typeof estatisticas?.subtipo_dano === "string" ? estatisticas.subtipo_dano : null,
    subtiposDanoPossiveis: asStringArray(estatisticas?.subtipos_dano_possiveis),
    periciaAtaque: typeof estatisticas?.pericia_teste === "string" ? periciaAtual(estatisticas.pericia_teste) : null,
    atributoAtaque: typeof estatisticas?.soma_atributo === "string" ? estatisticas.soma_atributo : null,
    custoPaUso: typeof estatisticas?.custo_pa === "number" ? estatisticas.custo_pa : paDaTabela(estatisticas) ?? paDaDescricao(raw),
    custoPaUsoTexto: typeof estatisticas?.custo_pa === "string" ? estatisticas.custo_pa : null,
    areaMetros: typeof estatisticas?.area_m === "number" ? estatisticas.area_m : null,
    alcanceArremessoMetros: typeof estatisticas?.alcance_arremesso_m === "number" ? estatisticas.alcance_arremesso_m : arremessoDaDescricao(raw),
    alcance: (() => {
      const bruto = estatisticas?.alcance as Record<string, unknown> | undefined;
      if (!bruto || typeof bruto !== "object" || typeof bruto.tipo !== "string") return null;
      const num = (v: unknown) => (typeof v === "number" ? v : null);
      return {
        tipo: bruto.tipo,
        estendidoM: num(bruto.estendido_m),
        eficazM: num(bruto.eficaz_m),
        maxM: num(bruto.max_m),
        penalidadeAlemEficaz: num(bruto.penalidade_alem_eficaz),
      };
    })(),
    usos: usosDoItem(raw, estatisticas),
    // "3 usos" sem cargas_max estruturado vira carga: o Medkit tem 3 usos por unidade.
    cargasMax: typeof estatisticas?.cargas_max === "number" ? estatisticas.cargas_max
      : (usosDoItem(raw, estatisticas) ?? 0) > 1 ? usosDoItem(raw, estatisticas) : null,
    periciaUso: typeof estatisticas?.pericia_teste === "string" ? periciaAtual(estatisticas.pericia_teste) : null,
    alvoUso: typeof estatisticas?.alvo === "string" ? estatisticas.alvo : null,
    porteNoLivro: porteNoLivro(raw),
    linha: asStringArray(asRecord(raw.dados_notion)?.secao).find((s) => /^ARMAS DE CRISTAL/i.test(s)),
    classePorte: typeof estatisticas?.classe_porte === "string" ? estatisticas.classe_porte : null,
    espacosTexto: typeof estatisticas?.espacos_texto === "string" ? estatisticas.espacos_texto
      : typeof estatisticas?.espacos_texto === "number" ? String(estatisticas.espacos_texto) : null,
    payloadAutomacao: raw.payload_automacao,
    status: String(raw.status ?? "published"),
  };
}

// ---------------------------------------------------------------------
// Carteira (PRD 13.1) — três "carteiras" simples, nunca uma soma única.
// ---------------------------------------------------------------------

export type WalletId = "aretz_informal" | "cdi" | "cdi_craqueada";

export interface Wallet {
  aretz_informal: number;
  cdi: number;
  cdi_craqueada: number;
}

export const WALLET_LABELS: Record<WalletId, string> = {
  aretz_informal: "Aretz informal",
  cdi: "CDI",
  cdi_craqueada: "CDI Craqueada",
};

// ---------------------------------------------------------------------
// Instância de item no inventário — loadout simples (PRD 13.3).
// ---------------------------------------------------------------------

/**
 * Onde a instância está. Os quatro primeiros são formas de CARREGAR,
 * mas só "mochila" ocupa espaço (ver `ESTADOS_QUE_OCUPAM` em carga.ts);
 * "abrigo" é o que ficou guardado fora do corpo.
 *
 * "abrigo" entrou junto com a aba Inventário do Console, que tem
 * Mochila / Equipado / Abrigo / Todos como filtros. Sem ele o terceiro
 * filtro não teria o que filtrar. Instâncias antigas nunca têm esse
 * valor, então nada precisa de migração: o default continua "mochila".
 *
 * NÃO foi adicionado ao vocabulário de efeitos
 * (`effectDraftTypes.ts`): lá o enum descreve o que um EFEITO pode
 * exigir do loadout, e "guardado em casa" não é estado que efeito
 * consulte.
 */
export type ItemLoadoutState = "equipado" | "empunhado" | "acesso_rapido" | "mochila" | "abrigo";

export const ITEM_LOADOUT_STATES: readonly ItemLoadoutState[] = ["equipado", "empunhado", "acesso_rapido", "mochila", "abrigo"];

export interface InstalledRune {
  id: string;
  /** slug do content_documents (content_type="rune"). */
  runeContentId: string;
  installedAt: string;
  notas?: string;
  /**
   * Rúnico › Gatilho Rúnico (checkpoint talentos) — ativa/inativa sem
   * PA para personagem com o talento. Ausente = ativa (compat. com
   * instalações antigas). Runa inativa NÃO gera `ActiveEffect` (ver
   * `deriveInstalledRuneEffects`) mesmo que o modificador seja
   * estruturado — desligar de verdade some o efeito.
   */
  ativa?: boolean;
}

export type EncaixeEscolhido = "arma_primaria" | "arma_secundaria" | "acesso_rapido_1" | "acesso_rapido_2" | "traje" | "suporte_municao" | "acessorio_1" | "acessorio_2" | "estrutura_dorsal" | "locomocao" | "mochila_equipada";

export interface InventoryItemInstance {
  id: string;
  itemSlug: string;
  itemNome: string;
  categoria: string;
  /** subtipo do modelo no momento da compra — ausente em instâncias antigas (checkpoint anterior ao v0.56). */
  subtipo?: string;
  quantidade: number;
  /**
   * Handout de item (pele "item") que o jogador guardou na mochila: o id
   * da página do handout. Liga o item ao documento ("Examinar") e impede
   * guardar o mesmo handout duas vezes. Ver `lib/campaign/handoutItem.ts`.
   */
  origemHandout?: string;
  municaoCarregadaSlug?: string;
  /** Fonte de recarga marcada como padrão nesta arma (tipo + lugar) — ver `reloadSources.ts`. */
  fonteRecargaPadrao?: { local: "suporte" | "acesso_rapido" | "mochila"; contentSlug: string };
  estado: ItemLoadoutState;
  /**
   * Encaixe escolhido no Equipamento para armas empunhadas e acessos
   * rápidos. Sem isto a mão saía da ORDEM DE AQUISIÇÃO: equipar uma
   * adaga na secundária a punha na primária quando a primária estava
   * vazia. Ausente (itens antigos) = ocupa o primeiro encaixe livre,
   * como antes. Some quando o item muda de estado.
   */
  encaixeEscolhido?: EncaixeEscolhido;
  /** Uma peça do kit em cada mão — ver `kits.ts`. Some quando o item sai da mão. */
  segundaMao?: boolean;
  adquiridoEm: string;
  precoPago?: number;
  /** Preço por unidade editado na ficha; vale no lugar do preço do modelo. Ausente = o do modelo. */
  precoProprio?: number;
  /** Runas instaladas nesta instância (checkpoint v0.56) — ausente = nenhuma ainda. */
  runasInstaladas?: InstalledRune[];
  /** Camada textual/rastreável da instância; nunca gera ActiveEffect por si só. */
  propriedadesTecnicas?: TechnicalItemPropertyInstance[];
  /** Estado manual da instância; qualquer custo guardado é apenas informativo. */
  estadosTecnicos?: TechnicalItemState[];
  /**
   * Equipamento defensivo (checkpoint v0.58, PRD 13.5/13.6) — `true`
   * quando esta instância é a fonte ATIVA de MIT (armadura) ou PD
   * (escudo) do personagem. Só uma instância por `equipamentoSlot` fica
   * `true` por vez (a fonte não define regra de sobreposição sem
   * região corporal — ver `equipDefensiveItem`). Ainda NÃO aplica dano
   * automaticamente (isso é Fase 3 do checkpoint).
   */
  equipadoDefensivo?: boolean;
  /** Slot ocupado quando `equipadoDefensivo` — espelha `categoria` no momento de equipar. */
  equipamentoSlot?: "armadura" | "escudo";
  /** MIT atual da armadura — ausente até equipar pela primeira vez; então editável manualmente. */
  mitAtual?: number;
  /**
   * Armadura que cobre mais de uma região: cada região tem a própria MIT
   * ("cabeca" | "tronco" | "bracos" | "pernas"). Região ausente cai em
   * `mitAtual` (instâncias antigas) e depois no máximo do modelo.
   */
  mitPorRegiao?: Record<string, number>;
  /** PD atual do escudo — ausente até equipar/comprar; então editável manualmente. */
  pdAtual?: number;
  /**
   * Munição atual no carregador/câmara (checkpoint v0.59) — para armas
   * com `municao_max` no modelo (subtipo "fogo" e bestas). Ausente =
   * instância antiga ou arma sem munição. Para arcos, a munição fica
   * na aljava (`aljava`), não aqui.
   */
  municaoAtual?: number;
  /**
   * Conteúdo de flechas — presente SÓ em instâncias de Aljava
   * (itemSlug === "aljava", checkpoint v0.60). Um personagem pode ter
   * várias Aljavas; cada uma é uma instância própria com seu próprio
   * `aljava`. Ausente em tudo que não é uma Aljava.
   */
  aljava?: import("./ammunition").Aljava;
  /**
   * Em instâncias de ARCO (checkpoint v0.60): id da instância de
   * Aljava que este arco usa para atacar. Ausente = nenhuma
   * selecionada explicitamente (auto-seleciona se só existir 1 Aljava).
   */
  selectedAljavaInstanceId?: string;
  /**
   * Em instâncias de ARCO (checkpoint v0.60): slug do tipo de flecha
   * (dentro da Aljava selecionada) usado no próximo ataque. Ausente =
   * auto-seleciona se a Aljava selecionada só tiver 1 tipo.
   */
  selectedFlechaSlug?: string;
  /**
   * Cargas restantes NESTE item físico (checkpoint pós-v0.58, uso de
   * itens de farmácia/granadas com `estatisticas.cargas_max`, ex.:
   * medkit com 3 cargas). Ausente = ainda não usado (assume
   * `item.cargasMax` na primeira leitura, ver `getItemChargesAtual`).
   * Ao chegar a 0, o consumo seguinte reduz `quantidade` em 1 e reseta
   * para `item.cargasMax` (ou remove a instância se `quantidade` também
   * chegar a 0) — ver `consumeItemCharge`. Itens sem `cargas_max`
   * estruturado nunca ganham este campo; usam `quantidade` diretamente.
   */
  cargasAtual?: number;
  /**
   * Toque de Midas (Artífice N2) — efeito temporário nesta instância
   * REAL do inventário. Vive na instância → acompanha equipar/
   * desequipar/transferir para o bando/reload. Não altera o modelo-base
   * da Biblioteca. `active: false` preserva histórico (nunca apaga) —
   * todo cálculo usa `isItemTemporaryEffectActive` (active E dentro do
   * prazo), nunca só a presença do campo, então um efeito vencido deixa
   * de valer no cálculo mesmo antes de qualquer limpeza persistida.
   * `temporaryPdGranted`/`temporaryPdConsumed` (só escudo) são um pool
   * SEPARADO do PD-base da instância (`pdAtual`) — `applyShieldDamage`
   * consome o temporário primeiro.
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
    temporaryPdGranted?: number;
    temporaryPdConsumed?: number;
    relatedSkill?: string;
  };
  /**
   * Rúnico › Sobregravação (N3) — autorização de acesso aos ESPAÇOS
   * EXTRAS desta instância (equipamento_proprio do dono). Vive na
   * instância (acompanha transferência): o dono e a lista de aliados
   * instruídos sempre acessam os slots dobrados; qualquer outro
   * personagem precisa confirmar Tecnomagia/Arcanismo CD 8
   * (`getSlotsRunaMaxEfetivo`) antes de instalar/usar os slots extras —
   * não bloqueia o item nem as runas já instaladas, só o BENEFÍCIO do
   * espaço adicional para quem não está autorizado.
   */
  sobregravacao?: {
    ownerCharacterId: string;
    instructedAllyIds: string[];
    /** Lido do payload (`multiplicador_espacos_extra`) no momento da aplicação — nunca hardcoded. */
    multiplicador: number;
    /** Terceiros que já passaram no teste de Tecnomagia/Arcanismo CD 8 (`outros_usuarios_requerem_teste`) — acesso concedido permanece salvo, não precisa retestar. */
    accessGrantedCharacterIds?: string[];
    appliedAt: string;
  };
}

export type ItemPropertyClassification =
  | "renderable_text"
  | "action_requirement"
  | "passive_modifier"
  | "critical_suggestion"
  | "requires_system"
  | "ambiguous";

export type ResolvedItemPropertySourceType = "item_base" | "rune" | "manual" | "technical";

export interface NormalizedItemProperty {
  id: string;
  slug: string;
  label: string;
  description?: string;
  classification: ItemPropertyClassification;
  classificationLabel: string;
  payloadAutomacao?: unknown;
  triggers: string[];
  critical: boolean;
  status: string;
}

export interface ResolvedItemPropertySource {
  type: ResolvedItemPropertySourceType;
  id: string;
  label: string;
}

export interface ResolvedItemProperty extends NormalizedItemProperty {
  key: string;
  value?: string | number | boolean | null;
  sources: ResolvedItemPropertySource[];
  missingCatalog?: boolean;
}

const TECHNICAL_ITEM_SOURCE_TYPES: readonly TechnicalItemSourceType[] = ["rune", "property", "manual"];

function normalizeTechnicalProperty(value: unknown): TechnicalItemPropertyInstance | null {
  const raw = asRecord(value);
  if (!raw) return null;
  if (
    typeof raw.id !== "string" ||
    !TECHNICAL_ITEM_SOURCE_TYPES.includes(raw.sourceType as TechnicalItemSourceType) ||
    typeof raw.sourceContentId !== "string" ||
    typeof raw.key !== "string" ||
    typeof raw.label !== "string"
  ) {
    return null;
  }
  return {
    ...raw,
    id: raw.id,
    sourceType: raw.sourceType as TechnicalItemSourceType,
    sourceContentId: raw.sourceContentId,
    sourceInstanceId: typeof raw.sourceInstanceId === "string" ? raw.sourceInstanceId : undefined,
    sourceLabel: typeof raw.sourceLabel === "string" ? raw.sourceLabel : undefined,
    key: raw.key,
    label: raw.label,
    value:
      raw.value === null || ["string", "number", "boolean"].includes(typeof raw.value)
        ? (raw.value as string | number | boolean | null)
        : undefined,
    description: typeof raw.description === "string" ? raw.description : undefined,
    mechanicalEffectAutomated: raw.mechanicalEffectAutomated === true,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  };
}

function normalizeTechnicalState(value: unknown): TechnicalItemState | null {
  const raw = asRecord(value);
  if (!raw) return null;
  if (
    typeof raw.id !== "string" ||
    !TECHNICAL_ITEM_SOURCE_TYPES.includes(raw.sourceType as TechnicalItemSourceType) ||
    typeof raw.sourceContentId !== "string" ||
    typeof raw.key !== "string" ||
    typeof raw.label !== "string" ||
    typeof raw.active !== "boolean"
  ) {
    return null;
  }
  return {
    ...raw,
    id: raw.id,
    sourceType: raw.sourceType as TechnicalItemSourceType,
    sourceContentId: raw.sourceContentId,
    sourceInstanceId: typeof raw.sourceInstanceId === "string" ? raw.sourceInstanceId : undefined,
    sourceLabel: typeof raw.sourceLabel === "string" ? raw.sourceLabel : undefined,
    key: raw.key,
    label: raw.label,
    active: raw.active,
    activeLabel: typeof raw.activeLabel === "string" ? raw.activeLabel : undefined,
    inactiveLabel: typeof raw.inactiveLabel === "string" ? raw.inactiveLabel : undefined,
    activationHint: typeof raw.activationHint === "string" ? raw.activationHint : undefined,
    actionPointCost:
      typeof raw.actionPointCost === "number" && Number.isFinite(raw.actionPointCost)
        ? raw.actionPointCost
        : undefined,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  };
}

/**
 * Normaliza apenas a camada técnica de uma instância. Payload legado,
 * ausente ou malformado vira arrays vazios/filtrados; campos desconhecidos
 * dentro de entradas válidas são preservados pelo spread.
 */
export function normalizeItemTechnicalState(rawItem: unknown): {
  propriedadesTecnicas: TechnicalItemPropertyInstance[];
  estadosTecnicos: TechnicalItemState[];
} {
  const raw = asRecord(rawItem);
  const propriedadesTecnicas = Array.isArray(raw?.propriedadesTecnicas)
    ? raw.propriedadesTecnicas.map(normalizeTechnicalProperty).filter((item): item is TechnicalItemPropertyInstance => item !== null)
    : [];
  const estadosTecnicos = Array.isArray(raw?.estadosTecnicos)
    ? raw.estadosTecnicos.map(normalizeTechnicalState).filter((item): item is TechnicalItemState => item !== null)
    : [];
  return { propriedadesTecnicas, estadosTecnicos };
}

/**
 * Combina propriedades persistidas e derivadas sem repetir a mesma
 * chave da mesma fonte de conteúdo. A primeira ocorrência é preservada.
 */
export function deriveItemTechnicalProperties(
  instance: Pick<InventoryItemInstance, "propriedadesTecnicas">,
  derived: TechnicalItemPropertyInstance[] = [],
): TechnicalItemPropertyInstance[] {
  const all = [...normalizeItemTechnicalState(instance).propriedadesTecnicas, ...derived];
  const seen = new Set<string>();
  return all.filter((property) => {
    const identity = `${property.sourceType}:${property.sourceContentId}:${property.key}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

/**
 * Traduz somente o efeito textual canônico e inequivocamente
 * renderizável `torna_ocultavel` de runas INSTALADAS. É uma projeção
 * passiva: não cria estado ligado/desligado, não consome PA e não entra
 * em ActiveEffects. Remover a instalação remove a propriedade na próxima
 * derivação, sem precisar mutar/corrigir o payload salvo.
 */
export function deriveRuneItemProperties(
  instance: Pick<InventoryItemInstance, "runasInstaladas">,
  runes: TechnicalContentItem[],
): TechnicalItemPropertyInstance[] {
  const bySlug = new Map(runes.map((rune) => [rune.slug, rune]));
  const properties: TechnicalItemPropertyInstance[] = [];

  for (const installation of instance.runasInstaladas ?? []) {
    const rune = bySlug.get(installation.runeContentId);
    if (!rune || rune.status !== "published") continue;
    const payload = asRecord(rune.payloadAutomacao);
    const effects = Array.isArray(payload?.efeitos) ? payload.efeitos : [];

    effects.forEach((effectValue, index) => {
      const effect = asRecord(effectValue);
      if (!effect || effect.tipo !== "modificador" || effect.efeito !== "torna_ocultavel") return;
      properties.push({
        id: `rune-property:${installation.id}:${index}:ocultavel`,
        sourceType: "rune",
        sourceContentId: rune.slug,
        sourceInstanceId: installation.id,
        sourceLabel: `Runa: ${rune.nome}`,
        key: "ocultavel",
        label: "Ocultável",
        value: true,
        description: "O item pode ser recolhido ou ocultado conforme a descrição da runa.",
        mechanicalEffectAutomated: false,
        createdAt: installation.installedAt,
      });
    });
  }

  return deriveItemTechnicalProperties({ propriedadesTecnicas: [] }, properties);
}

function propertyEffects(property: TechnicalContentItem): {
  effects: Record<string, unknown>[];
  malformed: boolean;
} {
  const payload = asRecord(property.payloadAutomacao);
  if (property.payloadAutomacao == null) return { effects: [], malformed: false };
  if (!payload || !Array.isArray(payload.efeitos)) return { effects: [], malformed: true };
  const effects = payload.efeitos
    .map(asRecord)
    .filter((effect): effect is Record<string, unknown> => effect !== null);
  return { effects, malformed: effects.length !== payload.efeitos.length };
}

const PROPERTY_CLASSIFICATION_LABELS: Record<ItemPropertyClassification, string> = {
  renderable_text: "texto",
  action_requirement: "pré-requisito",
  passive_modifier: "passivo",
  critical_suggestion: "crítico",
  requires_system: "sistema futuro",
  ambiguous: "ambígua",
};

/**
 * Normaliza uma propriedade publicada sem catálogo paralelo por slug:
 * a classificação nasce do próprio payload/gatilhos.
 */
export function normalizeItemProperty(property: TechnicalContentItem): NormalizedItemProperty {
  const triggers = asStringArray(property.raw.gatilhos);
  const margemMinima = property.raw.margem_minima;
  const parsed = propertyEffects(property);
  let classification: ItemPropertyClassification;

  if (!property.slug || parsed.malformed) {
    classification = "ambiguous";
  } else if (margemMinima === "sucesso_critico" || triggers.includes("sucesso_critico")) {
    classification = "critical_suggestion";
  } else if (parsed.effects.some((effect) => effect.tipo === "habilitar_acao_defensiva")) {
    classification = "action_requirement";
  } else if (
    parsed.effects.length > 0 &&
    parsed.effects.every((effect) => {
      const tags = asStringArray(effect.alvo_tags);
      const value = effect.valor ?? effect.bonus;
      return (
        effect.tipo === "modificador" &&
        typeof value === "number" &&
        tags.length > 0 &&
        effect.quando == null &&
        effect.gatilho == null &&
        effect.restrito_a == null
      );
    })
  ) {
    classification = "passive_modifier";
  } else if (parsed.effects.length === 0) {
    classification = "renderable_text";
  } else {
    classification = "requires_system";
  }

  return {
    id: property.id,
    slug: property.slug,
    label: property.nome,
    description: property.descricaoCurta,
    classification,
    classificationLabel: PROPERTY_CLASSIFICATION_LABELS[classification],
    payloadAutomacao: property.payloadAutomacao,
    triggers,
    critical: classification === "critical_suggestion",
    status: property.status,
  };
}

/** Resolve os slugs do modelo contra o catálogo publicado, preservando referências órfãs como diagnóstico. */
export function getItemModelProperties(
  item: ItemContent,
  properties: TechnicalContentItem[],
): ResolvedItemProperty[] {
  const bySlug = new Map(properties.map((property) => [property.slug, property]));
  const resolved: ResolvedItemProperty[] = item.propertySlugs.map((slug) => {
    const content = bySlug.get(slug);
    const source: ResolvedItemPropertySource = {
      type: "item_base",
      id: item.slug,
      label: `Item base: ${item.nome}`,
    };
    if (!content) {
      return {
        id: `missing-property:${item.slug}:${slug}`,
        slug,
        key: slug,
        label: slug,
        description: "Propriedade referenciada pelo item, mas ausente do catálogo carregado.",
        classification: "ambiguous",
        classificationLabel: PROPERTY_CLASSIFICATION_LABELS.ambiguous,
        triggers: [],
        critical: false,
        status: "missing",
        sources: [source],
        missingCatalog: true,
      };
    }
    const normalized = normalizeItemProperty(content);
    return { ...normalized, key: normalized.slug, sources: [source] };
  });

  if (item.ocultavel) {
    const valueLabel = item.ocultavel === "sim" ? "Sim" : item.ocultavel === "parcial" ? "Parcial" : "Não";
    resolved.push({
      id: `item-property:${item.slug}:ocultavel`,
      slug: "ocultavel",
      key: "ocultavel",
      label: "Ocultável",
      value: valueLabel,
      description: `Ocultabilidade declarada no modelo do item: ${valueLabel.toLowerCase()}.`,
      classification: "renderable_text",
      classificationLabel: PROPERTY_CLASSIFICATION_LABELS.renderable_text,
      triggers: [],
      critical: false,
      status: item.status,
      sources: [{ type: "item_base", id: item.slug, label: `Item base: ${item.nome}` }],
    });
  }

  return resolved;
}

function technicalPropertySource(property: TechnicalItemPropertyInstance): ResolvedItemPropertySource {
  const type: ResolvedItemPropertySourceType =
    property.sourceType === "rune" ? "rune" : property.sourceType === "manual" ? "manual" : "technical";
  return {
    type,
    id: property.sourceInstanceId ?? property.sourceContentId,
    label: property.sourceLabel ?? property.sourceContentId,
  };
}

/**
 * Visão única das propriedades do item: camadas da instância/runa têm
 * precedência sobre o modelo; fontes duplicadas são agregadas por chave.
 */
export function deriveItemProperties(params: {
  instance: InventoryItemInstance;
  item?: ItemContent;
  properties: TechnicalContentItem[];
  runes?: TechnicalContentItem[];
}): ResolvedItemProperty[] {
  const technical = deriveItemTechnicalProperties(
    params.instance,
    deriveRuneItemProperties(params.instance, params.runes ?? []),
  ).map((property): ResolvedItemProperty => ({
    id: property.id,
    slug: property.key,
    key: property.key,
    label: property.label,
    value: property.value,
    description: property.description,
    classification: "renderable_text",
    classificationLabel: PROPERTY_CLASSIFICATION_LABELS.renderable_text,
    triggers: [],
    critical: false,
    status: "instance",
    sources: [technicalPropertySource(property)],
  }));
  const fromModel = params.item ? getItemModelProperties(params.item, params.properties) : [];
  const merged = new Map<string, ResolvedItemProperty>();

  for (const property of [...technical, ...fromModel]) {
    const existing = merged.get(property.key);
    if (!existing) {
      merged.set(property.key, property);
      continue;
    }
    const sourceKeys = new Set(existing.sources.map((source) => `${source.type}:${source.id}`));
    const newSources = property.sources.filter((source) => !sourceKeys.has(`${source.type}:${source.id}`));
    merged.set(property.key, { ...existing, sources: [...existing.sources, ...newSources] });
  }

  return [...merged.values()];
}

/** Alterna somente um estado técnico já existente; nunca consome PA ou gera log/efeito. */
export function setItemTechnicalState(
  character: Character,
  instanceId: string,
  stateId: string,
  active: boolean,
  updatedAt?: string,
): Character {
  const inventario = character.inventario ?? [];
  let changed = false;
  const next = inventario.map((item) => {
    if (item.id !== instanceId) return item;
    const technical = normalizeItemTechnicalState(item);
    const estadosTecnicos = technical.estadosTecnicos.map((state) => {
      if (state.id !== stateId || state.active === active) return state;
      changed = true;
      return { ...state, active, updatedAt: updatedAt ?? state.updatedAt };
    });
    return changed ? { ...item, estadosTecnicos } : item;
  });
  return changed ? { ...character, inventario: next } : character;
}

/** Remove propriedades derivadas de uma fonte sem tocar no restante do item. */
export function removeItemTechnicalPropertyBySource(
  character: Character,
  instanceId: string,
  sourceType: TechnicalItemSourceType,
  sourceContentId: string,
): Character {
  const inventario = character.inventario ?? [];
  let changed = false;
  const next = inventario.map((item) => {
    if (item.id !== instanceId) return item;
    const technical = normalizeItemTechnicalState(item);
    const propriedadesTecnicas = technical.propriedadesTecnicas.filter(
      (property) => property.sourceType !== sourceType || property.sourceContentId !== sourceContentId,
    );
    if (propriedadesTecnicas.length === technical.propriedadesTecnicas.length) return item;
    changed = true;
    return { ...item, propriedadesTecnicas };
  });
  return changed ? { ...character, inventario: next } : character;
}

export function setItemLoadoutState(character: Character, instanceId: string, estado: ItemLoadoutState, catalogo?: Map<string, ItemContent>): Character {
  const instance = character.inventario?.find(i => i.id === instanceId);
  if (!instance) return character;
  const model = catalogo?.get(instance.itemSlug);
  if (ehMochilaMk(model) && instance.estado === "equipado" && estado !== "equipado" && catalogo && resumoDeCarga(character, catalogo).ocupados > 0) return character;
  if (model && ((model.categoria === "armadura" && estado === "equipado") || (model.categoria === "escudo" && ["equipado","empunhado"].includes(estado)))) return equipDefensiveItem(character,instanceId,model,catalogo);
  if (model && (estado === "empunhado" || estado === "equipado" || estado === "acesso_rapido")) {
    const chosen: EncaixeEscolhido = estado === "acesso_rapido"
      ? (instance.encaixeEscolhido === "acesso_rapido_1" || instance.encaixeEscolhido === "acesso_rapido_2" ? instance.encaixeEscolhido : (character.inventario ?? []).some(i => i.id !== instanceId && i.estado === "acesso_rapido" && i.encaixeEscolhido === "acesso_rapido_1") ? "acesso_rapido_2" : "acesso_rapido_1")
      : model.categoria === "arma" || model.categoria === "escudo" ? (instance.encaixeEscolhido === "arma_secundaria" ? "arma_secundaria" : "arma_primaria")
      : model.suporteMunicao ? "suporte_municao" : model.categoria === "traje" ? "traje"
      : model.categoria === "acessorio" ? (instance.encaixeEscolhido === "acessorio_1" || instance.encaixeEscolhido === "acessorio_2" ? instance.encaixeEscolhido : (character.inventario ?? []).some(i => i.id !== instanceId && i.estado === "equipado" && i.encaixeEscolhido === "acessorio_1") ? "acessorio_2" : "acessorio_1")
      : (equipmentPositions(model)[0] as EncaixeEscolhido);
    if (chosen) return setItemEmEncaixe(character, instanceId, chosen, catalogo);
    if (model.categoria === "armadura") return equipDefensiveItem(character, instanceId, model, catalogo);
  }
  const next = { ...character, inventario: (character.inventario ?? []).map(i => i.id === instanceId ? { ...semSegundaMao(i), estado, encaixeEscolhido: undefined, ...(estado === "mochila" || estado === "abrigo" ? { equipadoDefensivo: false } : {}) } : i) };
  // Falta de espaço na mochila não barra nada: o excesso fica contabilizado (régua do inventário).
  return next;
}

function semSegundaMao(i: InventoryItemInstance): InventoryItemInstance {
  if (!("segundaMao" in i)) return i;
  const { segundaMao: _, ...resto } = i;
  return resto;
}

const outraMao = (e: EncaixeEscolhido): EncaixeEscolhido => (e === "arma_primaria" ? "arma_secundaria" : "arma_primaria");

/** Esvazia um encaixe. O kit que está nas duas mãos continua na outra; o resto volta para a mochila. */
export function tirarDoEncaixe(character: Character, instanceId: string, encaixe: string, catalogo?: Map<string, ItemContent>): Character {
  const alvo = character.inventario?.find(i => i.id === instanceId);
  if (!alvo || !nasDuasMaos(alvo) || (encaixe !== "arma_primaria" && encaixe !== "arma_secundaria")) return setItemLoadoutState(character, instanceId, "mochila", catalogo);
  return { ...character, inventario: character.inventario!.map(i => i.id === instanceId ? { ...semSegundaMao(i), encaixeEscolhido: outraMao(encaixe) } : i) };
}

export function setItemEmEncaixe(character: Character, instanceId: string, encaixe: EncaixeEscolhido, catalogo?: Map<string, ItemContent>): Character {
  const target = character.inventario?.find(i => i.id === instanceId);
  if (!target) return character;
  const model = catalogo?.get(target.itemSlug);
  const hands = encaixe === "arma_primaria" || encaixe === "arma_secundaria";
  if (encaixe === "mochila_equipada" && (!ehMochilaMk(model) || target.quantidade !== 1)) return character;
  if (hands && model && model.categoria !== "arma" && model.categoria !== "escudo") return character;
  if (hands && model?.categoria === "arma" && model.maos == null) return character;
  if (encaixe.startsWith("acesso_rapido") && model) {
    const spaces = /^\d+/.exec(model.espacosTexto ?? "1");
    if (!spaces || Number(spaces[0]) > 1) return character;
    // Uma pilha maior que o encaixe se divide: vai o que cabe (1 unidade,
    // ou 1 kit de munição) e o resto fica na mochila como outra instância.
    const cabe = model.ammoKitQuantidade ?? 1;
    if (target.quantidade > cabe) {
      const resto = { ...target, id: crypto.randomUUID(), quantidade: target.quantidade - cabe, estado: "mochila" as ItemLoadoutState, encaixeEscolhido: undefined, equipadoDefensivo: false };
      const dividido = { ...character, inventario: (character.inventario ?? []).flatMap(i => i.id === instanceId ? [{ ...i, quantidade: cabe }, resto] : [i]) };
      return setItemEmEncaixe(dividido, instanceId, encaixe, catalogo);
    }
  }
  const estado: ItemLoadoutState = hands ? "empunhado" : encaixe.startsWith("acesso_rapido") ? "acesso_rapido" : "equipado";
  if (model?.categoria === "traje" && catalogo && (character.inventario ?? []).some(i => i.estado === "equipado" && catalogo.get(i.itemSlug)?.categoria === "armadura" && !model.compatibilidadeArmadura?.includes(catalogo.get(i.itemSlug)?.classeArmadura ?? ""))) return character;
  // O kit que já está em uma mão põe outra peça na mão que faltava.
  const dividir = hands && model?.categoria === "arma" && model.maos !== 2 && target.estado === "empunhado" && pecasDaArma(target) >= 2
    && (nasDuasMaos(target) || (target.encaixeEscolhido ?? "arma_primaria") !== encaixe);
  const positions = estado === "acesso_rapido" ? [encaixe] : model ? equipmentPositions(model, encaixe) : [encaixe];
  const next = { ...character, inventario: (character.inventario ?? []).map(i => {
    if (i.id === instanceId) return dividir ? { ...i, encaixeEscolhido: i.encaixeEscolhido ?? "arma_primaria", segundaMao: true } : { ...semSegundaMao(i), estado, encaixeEscolhido: encaixe };
    const occupied = catalogo ? occupiedEquipmentPositions(i, catalogo.get(i.itemSlug)) : i.estado === estado ? [i.encaixeEscolhido] : [];
    // Só uma das mãos do kit foi ocupada: ele fica na outra.
    if (nasDuasMaos(i) && positions.includes("arma_primaria") !== positions.includes("arma_secundaria")) return { ...semSegundaMao(i), encaixeEscolhido: outraMao(positions.includes("arma_primaria") ? "arma_primaria" : "arma_secundaria") };
    if (occupied.some(p => positions.includes(p as EncaixeEscolhido))) return { ...semSegundaMao(i), estado: "mochila" as ItemLoadoutState, encaixeEscolhido: undefined, equipadoDefensivo: false };
    return i;
  }) };
  // Falta de espaço na mochila não barra a troca: guardar o item anterior
  // pode passar do limite, e o inventário só contabiliza o excesso.
  return juntarPilhasNaMochila(next, character);
}

/**
 * Item que volta para a mochila (desalojado de um encaixe) se junta a uma
 * pilha igual que já esteja lá, em vez de virar uma linha a mais. Só
 * junta instâncias simples: sem cargas parciais nem conteúdo de suporte.
 */
export function juntarPilhasNaMochila(next: Character, antes: Character): Character {
  const estavaNaMochila = new Set((antes.inventario ?? []).filter(i => i.estado === "mochila").map(i => i.id));
  const simples = (i: InventoryItemInstance) => i.estado === "mochila" && !i.aljava && i.cargasAtual == null;
  let lista = next.inventario ?? [];
  for (const voltou of lista.filter(i => simples(i) && !estavaNaMochila.has(i.id))) {
    const pilha = lista.find(i => i.id !== voltou.id && simples(i) && i.itemSlug === voltou.itemSlug && i.precoProprio === voltou.precoProprio);
    if (!pilha) continue;
    lista = lista.filter(i => i.id !== voltou.id).map(i => i.id === pilha.id ? { ...i, quantidade: i.quantidade + voltou.quantidade } : i);
  }
  return lista === next.inventario ? next : { ...next, inventario: lista };
}

export function removeItemFromInventory(character: Character, instanceId: string): Character {
  const atual = character.inventario ?? [];
  const removida = atual.find((item) => item.id === instanceId);
  const next = atual.filter((item) => item.id !== instanceId);
  if (next.length === atual.length) return character;
  const nextChar = { ...character, inventario: next };
  // Se a instância removida era uma Aljava, limpar a referência em
  // qualquer arco que a tivesse selecionada (evita apontar para uma
  // Aljava inexistente).
  if (removida?.aljava) {
    return clearBowSelectionsForAljava(nextChar, instanceId);
  }
  return nextChar;
}

/** Ajusta a quantidade de uma instância — nunca abaixo de 1 (para chegar a 0, use `removeItemFromInventory`). */
export function adjustItemQuantity(character: Character, instanceId: string, delta: number): Character {
  const atual = character.inventario ?? [];
  const next = atual.map((item) =>
    item.id === instanceId ? { ...item, quantidade: Math.max(1, item.quantidade + delta) } : item,
  );
  return { ...character, inventario: next };
}

/** Preço por unidade: o editado na ficha ou, sem ele, o do modelo. `null` = sem preço. */
export function precoDaInstancia(instance: Pick<InventoryItemInstance, "precoProprio">, item: Pick<ItemContent, "preco"> | undefined): number | null {
  return instance.precoProprio ?? item?.preco ?? null;
}

/** Grava o preço por unidade de UMA instância; `null` volta ao preço do modelo. */
export function setItemPreco(character: Character, instanceId: string, preco: number | null): Character {
  if (preco != null && !Number.isFinite(preco)) return character;
  const next = (character.inventario ?? []).map((item) => {
    if (item.id !== instanceId) return item;
    const { precoProprio: _anterior, ...resto } = item;
    return preco == null ? resto : { ...resto, precoProprio: Math.max(0, Math.round(preco)) };
  });
  return { ...character, inventario: next };
}

/** Cargas restantes de UMA instância — `cargasAtual` explícito ou, na primeira leitura, `item.cargasMax`. `null` quando o item não tem carga estruturada (consumo é por `quantidade` direta). */
export function getItemChargesAtual(instance: Pick<InventoryItemInstance, "cargasAtual">, item: Pick<ItemContent, "cargasMax">): number | null {
  if (item.cargasMax == null) return null;
  return instance.cargasAtual ?? item.cargasMax;
}

export interface ConsumeItemChargeResult {
  character: Character;
  quantityBefore: number;
  quantityAfter: number;
  chargesBefore: number | null;
  chargesAfter: number | null;
  /** true quando a instância foi removida do inventário (última carga do último item da stack). */
  removed: boolean;
}

/**
 * Consome 1 uso de UM item consumível (checkpoint pós-v0.58, farmácia/
 * granadas) — nunca cria quantidade/carga negativa. Duas fontes de
 * consumo, nunca combinadas:
 *   - item com `cargas_max` estruturado (ex.: medkit, 3 cargas): reduz
 *     `cargasAtual` em 1; ao chegar a 0, reduz `quantidade` em 1 e
 *     reseta `cargasAtual` para `cargasMax` (próxima unidade cheia) —
 *     ou remove a instância se `quantidade` também chegar a 0.
 *   - item sem `cargas_max` (consumo direto por `quantidade`): reduz
 *     `quantidade` em 1; remove a instância ao chegar a 0 (mesmo padrão
 *     de remoção já usado pelo inventário — `removeItemFromInventory`).
 * Retorna `null` quando não há nada para consumir (instância inexistente
 * ou já esgotada) — o chamador NUNCA deve chegar aqui sem checar
 * disponibilidade antes (ver `getItemChargesAtual`/checagem de
 * `quantidade` no handler de uso).
 */
export function consumeItemCharge(character: Character, instanceId: string, item: Pick<ItemContent, "cargasMax"> & { usos?: number | null }): ConsumeItemChargeResult | null {
  const atual = character.inventario ?? [];
  const instance = atual.find((i) => i.id === instanceId);
  if (!instance) return null;

  const quantityBefore = instance.quantidade;
  // Item sem usos (dispositivo, ferramenta) não é gasto.
  if (item.usos === null) {
    const cargas = instance.cargasAtual ?? null;
    return { character, quantityBefore, quantityAfter: quantityBefore, chargesBefore: cargas, chargesAfter: cargas, removed: false };
  }
  if (item.cargasMax == null) {
    if (quantityBefore <= 0) return null;
    const quantityAfter = quantityBefore - 1;
    if (quantityAfter <= 0) {
      return { character: removeItemFromInventory(character, instanceId), quantityBefore, quantityAfter: 0, chargesBefore: null, chargesAfter: null, removed: true };
    }
    const next = atual.map((i) => (i.id === instanceId ? { ...i, quantidade: quantityAfter } : i));
    return { character: { ...character, inventario: next }, quantityBefore, quantityAfter, chargesBefore: null, chargesAfter: null, removed: false };
  }

  const chargesBefore = instance.cargasAtual ?? item.cargasMax;
  if (chargesBefore <= 0) return null;
  const chargesAfterRaw = chargesBefore - 1;
  if (chargesAfterRaw > 0) {
    const next = atual.map((i) => (i.id === instanceId ? { ...i, cargasAtual: chargesAfterRaw } : i));
    return { character: { ...character, inventario: next }, quantityBefore, quantityAfter: quantityBefore, chargesBefore, chargesAfter: chargesAfterRaw, removed: false };
  }
  // Última carga desta unidade — consome 1 unidade de `quantidade` e reseta a carga para a próxima.
  const quantityAfter = quantityBefore - 1;
  if (quantityAfter <= 0) {
    return { character: removeItemFromInventory(character, instanceId), quantityBefore, quantityAfter: 0, chargesBefore, chargesAfter: 0, removed: true };
  }
  const next = atual.map((i) => (i.id === instanceId ? { ...i, quantidade: quantityAfter, cargasAtual: item.cargasMax! } : i));
  return { character: { ...character, inventario: next }, quantityBefore, quantityAfter, chargesBefore, chargesAfter: item.cargasMax!, removed: false };
}

// ---------------------------------------------------------------------
// Loja do Mercado Noturno (PRD 13.2) — compra simples, sem desconto/fiado.
// ---------------------------------------------------------------------

export interface PurchaseItemResult {
  character: Character;
  ok: boolean;
  reason?: string;
  totalCost?: number;
  walletBefore?: number;
  walletAfter?: number;
  instance?: InventoryItemInstance;
  /** Mercador › Caderneta de Dívida (checkpoint talentos, Fase 12) — quanto foi pago de fato e quanto ficou devendo, só presente quando `permitirSaldoInsuficiente` foi usado. */
  valorPago?: number;
  saldoDevido?: number;
}

/**
 * Compra `quantidade` unidades de `item` pagando de `walletId`. Preço
 * unitário editável (`precoUnitario`, PRD 13.2 "preço do livro como
 * padrão editável") — default é `item.preco`. Sem fundos suficientes,
 * devolve `ok:false` sem mutar o personagem.
 */
export function purchaseItem(params: {
  character: Character;
  item: ItemContent;
  quantidade: number;
  walletId: WalletId;
  precoUnitario?: number;
  nowIso: string;
  /**
   * Catálogo completo (opcional) — de onde sai o pacote de munição simples
   * que acompanha arcos e bestas. Sem ele, a arma vem sem o pacote.
   */
  catalog?: ItemContent[];
  /** Mercador › Caderneta de Dívida (checkpoint talentos, Fase 12) — permite concluir a compra mesmo com saldo insuficiente; a carteira cai a 0 e o restante vira `saldoDevido` no resultado (o CHAMADOR persiste a dívida — esta função só resolve a compra em si). */
  permitirSaldoInsuficiente?: boolean;
}): PurchaseItemResult {
  const { character, item, walletId, nowIso } = params;

  const quantidadeKits = Math.max(1, Math.trunc(params.quantidade));
  const precoUnitario = params.precoUnitario ?? item.preco;
  // Para munições: desempacotar kit → quantidade em inventário = kits × kitQuantidade.
  // Exemplo: comprar 1 "mun_pistola" (kit: "12 balas") → quantidade: 12 no inventário.
  // Para outros itens: quantidade = kits comprados (sem desempacotar).
  const quantidade =
    (item.categoria === "municao" || item.categoria === "arma") && item.ammoKitQuantidade != null
      ? quantidadeKits * item.ammoKitQuantidade
      : quantidadeKits;
  const totalCost = precoUnitario * quantidadeKits;

  const carteira: Wallet = character.carteira ?? { aretz_informal: 0, cdi: 0, cdi_craqueada: 0 };
  const saldoAtual = carteira[walletId];

  if (item.disponivelCatalogo === false) {
    return { character, ok: false, reason: "Item retirado do catálogo de compras.",
      totalCost, walletBefore: saldoAtual, walletAfter: saldoAtual };
  }
  if (totalCost > saldoAtual && !params.permitirSaldoInsuficiente) {
    return {
      character,
      ok: false,
      reason: `Saldo insuficiente em ${WALLET_LABELS[walletId]} (necessário ${totalCost}, disponível ${saldoAtual}).`,
      totalCost,
      walletBefore: saldoAtual,
      walletAfter: saldoAtual,
    };
  }

  const walletAfter = params.permitirSaldoInsuficiente ? Math.max(0, saldoAtual - totalCost) : saldoAtual - totalCost;
  const valorPago = params.permitirSaldoInsuficiente ? Math.min(saldoAtual, totalCost) : totalCost;
  const saldoDevido = params.permitirSaldoInsuficiente ? Math.max(0, totalCost - saldoAtual) : 0;

  const nivelRpi = nivelDoModeloRpi(item.slug);
  if (nivelRpi) {
    let proximo: Character = { ...character, carteira: { ...carteira, [walletId]: walletAfter } };
    for (let i = 0; i < quantidadeKits; i++) {
      proximo = aplicarComandoRpi(proximo, { tipo: "registrar", id: crypto.randomUUID(), nivel: nivelRpi }, nowIso);
    }
    return { character: proximo, ok: true, totalCost, walletBefore: saldoAtual, walletAfter, valorPago, saldoDevido };
  }

  // Aljava: item solo, não empilhável por quantidade (cada unidade
  // comprada é uma Aljava PRÓPRIA e independente — nunca uma instância
  // com quantidade > 1). Um personagem pode ter várias.
  if (item.slug === ALJAVA_ITEM_SLUG || item.suporteMunicao) {
    const novasInstancias: InventoryItemInstance[] = Array.from({ length: quantidadeKits }, () => ({
      ...createAljavaInstance(nowIso),
      itemSlug: item.slug, itemNome: item.nome, categoria: item.categoria,
      aljava: item.suporteMunicao ? { capacidade: item.suporteMunicao.capacidade, tipo: item.suporteMunicao.tipo, autoalimentadora: item.suporteMunicao.autoalimentadora, stacks: [] } : createAljavaInstance(nowIso).aljava,
      precoPago: precoUnitario,
    }));
    const nextChar: Character = {
      ...character,
      carteira: { ...carteira, [walletId]: walletAfter },
      inventario: [...(character.inventario ?? []), ...novasInstancias],
    };
    return {
      character: nextChar,
      ok: true,
      totalCost,
      walletBefore: saldoAtual,
      walletAfter,
      instance: novasInstancias[novasInstancias.length - 1],
      valorPago,
      saldoDevido,
    };
  }

  if (ehMochilaMk(item) || item.unidadesSeparadas) {
    const novas = Array.from({length: quantidade}, () => ({id: crypto.randomUUID(), itemSlug: item.slug, itemNome: item.nome, categoria: item.categoria, ...(item.unidadesSeparadas ? {subtipo: item.subtipo, propriedadesTecnicas: [], estadosTecnicos: []} : {}), quantidade: 1, estado: "mochila" as const, adquiridoEm: nowIso, precoPago: totalCost / quantidade}));
    return {character: {...character, carteira: {...carteira, [walletId]: walletAfter}, inventario: [...(character.inventario ?? []), ...novas]}, ok: true, instance: novas[novas.length - 1], totalCost, walletBefore: saldoAtual, walletAfter, valorPago, saldoDevido};
  }

  // Munição: derivar modo antes de criar instância.
  const modoMunicao = deriveModoMunicao(item.subtipo, item.municaoMax, item.municaoCompativelSlug);
  const vemComPacote = modoMunicao === "aljava" || modoMunicao === "virote";
  const isMunicao = item.categoria === "municao";

  // Munição: unificar com stack existente do mesmo tipo em vez de criar
  // instância duplicada (mesmo itemSlug, categoria "municao" → sempre
  // empilha; munição não tem estado individual como armas/armaduras).
  const existingStack = isMunicao
    ? (character.inventario ?? []).find((i) => i.itemSlug === item.slug && i.categoria === "municao")
    : undefined;

  const instance: InventoryItemInstance = existingStack
    ? { ...existingStack, quantidade: existingStack.quantidade + quantidade, precoPago: (existingStack.precoPago ?? 0) + totalCost }
    : {
        id: crypto.randomUUID(),
        itemSlug: item.slug,
        itemNome: item.nome,
        categoria: item.categoria,
        subtipo: item.subtipo,
        quantidade,
        estado: "mochila",
        adquiridoEm: nowIso,
        precoPago: totalCost,
        propriedadesTecnicas: [],
        estadosTecnicos: [],
        // MIT/PD atual iniciam no máximo canônico do modelo (checkpoint v0.58)
        // — nunca inventado quando o campo está ausente (fica undefined).
        mitAtual: item.mitMax ?? undefined,
        pdAtual: item.pdMax ?? undefined,
        // Arma de fogo e de energia vem cheia. Arco e besta vêm descarregados,
        // com um pacote de munição simples na mochila (abaixo).
        municaoAtual: modoMunicao === "carregador" ? item.municaoMax ?? undefined : modoMunicao === "virote" ? 0 : undefined,
      };

  // Cada arma tem a sua munição: comprar duas cria duas, não uma pilha.
  const armas = modoMunicao && quantidade > 1
    ? Array.from({ length: quantidade }, (_, i) => ({ ...instance, id: i ? crypto.randomUUID() : instance.id, quantidade: 1, precoPago: precoUnitario }))
    : [instance];
  let inventario = existingStack
    ? (character.inventario ?? []).map((i) => (i.id === existingStack.id ? instance : i))
    : [...(character.inventario ?? []), ...armas];

  // Aljava e Cartucheira são compradas à parte; o pacote vai para a mochila.
  const pacote = vemComPacote
    ? params.catalog?.find((m) => m.categoria === "municao" && m.disponivelCatalogo !== false && m.ammoFamilia === item.municaoCompativelSlug)
    : undefined;
  const unidades = (parseKitQuantidade(item.inclui_na_compra) ?? pacote?.ammoKitQuantidade ?? 0) * quantidade;
  if (pacote && unidades > 0) {
    const pilha = inventario.find((i) => i.itemSlug === pacote.slug && i.categoria === "municao" && i.estado === "mochila");
    inventario = pilha
      ? inventario.map((i) => (i.id === pilha.id ? { ...i, quantidade: i.quantidade + unidades } : i))
      : [...inventario, { id: crypto.randomUUID(), itemSlug: pacote.slug, itemNome: pacote.nome, categoria: "municao", subtipo: pacote.subtipo, quantidade: unidades,
          estado: "mochila", adquiridoEm: nowIso, precoPago: 0, propriedadesTecnicas: [], estadosTecnicos: [] }];
  }

  const nextCharacterBase: Character = { ...character, carteira: { ...carteira, [walletId]: walletAfter }, inventario };
  return { character: nextCharacterBase, ok: true, totalCost, walletBefore: saldoAtual, walletAfter, instance: armas[0], valorPago, saldoDevido };
}

// ---------------------------------------------------------------------
// Runas instaladas em item (checkpoint v0.56) — modelo de slots.
// ---------------------------------------------------------------------

export type RuneCompatibility = "compatible" | "incompatible" | "unknown";

/**
 * Compatibilidade de uma runa com um item, a partir do payload
 * canônico: `rune.slots_possiveis` (categoria do item) e
 * `rune.restricao_subtipo` (opcional, só existe em runas de arma).
 * `"unknown"` quando o dado necessário para decidir está ausente —
 * NUNCA vira bloqueio automático (ver `installRuneOnItem`).
 */
export function getRuneCompatibility(
  item: { categoria: string; subtipo?: string; ammoKitQuantidade?: number | null; propertySlugs?: string[] },
  rune: TechnicalContentItem,
): RuneCompatibility {
  const slotsPossiveis = asStringArray(rune.raw.slots_possiveis);
  if (slotsPossiveis.length === 0) return "unknown"; // payload sem slots_possiveis — não inventa regra.
  if (!slotsPossiveis.includes(item.categoria)) return "incompatible";

  const restricaoSubtipo = typeof rune.raw.restricao_subtipo === "string" ? rune.raw.restricao_subtipo : null;
  if (!restricaoSubtipo) return "compatible";
  if (!item.subtipo) return "unknown"; // restrição existe, mas a instância não tem subtipo registrado (item antigo).
  const aliases: Record<string,string> = { "ARMAS BRANCAS":"corpo_a_corpo", "ARMAS DE DISPARO":"arremesso_disparo", "ARMAS DE FOGO":"fogo", "ARMAS DE ENERGIA":"energia" };
  if (restricaoSubtipo === "arremesso_disparo" && item.ammoKitQuantidade && item.propertySlugs?.includes("arremesso")) return "compatible";
  const subtype = aliases[item.subtipo] ?? item.subtipo;
  return restricaoSubtipo === subtype ? "compatible" : "incompatible";
}

/** Runas atualmente instaladas numa instância — nunca undefined. */
export function countInstalledRunes(instance: Pick<InventoryItemInstance, "runasInstaladas">): number {
  return instance.runasInstaladas?.length ?? 0;
}

export interface InstallRuneResult {
  character: Character;
  ok: boolean;
  reason?: string;
  compatibility: RuneCompatibility;
  installation?: InstalledRune;
}

/**
 * Instala uma runa (referência ao modelo por slug) numa instância de
 * item — sem nenhum efeito mecânico. Bloqueia só quando a
 * incompatibilidade é INEQUÍVOCA (`getRuneCompatibility` ===
 * "incompatible") ou quando `itemContent.slotsRunaMax` (canônico) já
 * foi atingido; `"unknown"` (dado ausente) NUNCA bloqueia — a UI só
 * avisa. `itemContent` é opcional: sem o modelo completo do item (ex.:
 * catálogo indisponível), o limite de slots simplesmente não é
 * verificado (permissivo, nunca inventa um número).
 */
export function installRuneOnItem(params: {
  character: Character;
  instanceId: string;
  itemContent?: ItemContent;
  rune: TechnicalContentItem;
  notas?: string;
  nowIso: string;
  /** Rúnico › Sobregravação (checkpoint talentos) — quem está instalando AGORA, para checar `hasSobregravacaoAccess` via `getSlotsRunaMaxEfetivo`. Ausente = só limite base. */
  currentCharacterId?: string | null;
}): InstallRuneResult {
  const { character, instanceId, itemContent, rune, nowIso } = params;
  const inventario = character.inventario ?? [];
  const instance = inventario.find((i) => i.id === instanceId);
  if (!instance) {
    return { character, ok: false, reason: "Item não encontrado no inventário.", compatibility: "unknown" };
  }

  if (rune.status === "archived" || rune.status === "draft" || rune.raw.disponivel_catalogo === false) return {character,ok:false,reason:"Runa retirada do catálogo de instalação.",compatibility:"incompatible"};
  const compatibility = getRuneCompatibility(itemContent ?? { categoria: instance.categoria, subtipo: instance.subtipo }, rune);
  if (compatibility === "incompatible") {
    return { character, ok: false, reason: "Runa incompatível com este item.", compatibility };
  }

  const slotsRunaMax = getSlotsRunaMaxEfetivo(instance, itemContent, params.currentCharacterId ?? null);
  if (slotsRunaMax != null && countInstalledRunes(instance) >= slotsRunaMax) {
    return {
      character,
      ok: false,
      reason: `Limite de slots de runa atingido (máx. ${slotsRunaMax}).`,
      compatibility,
    };
  }

  const installation: InstalledRune = {
    id: crypto.randomUUID(),
    runeContentId: rune.slug,
    installedAt: nowIso,
    notas: params.notas?.trim() || undefined,
  };

  const nextInventario = inventario.map((i) =>
    i.id === instanceId ? { ...i, runasInstaladas: [...(i.runasInstaladas ?? []), installation] } : i,
  );

  return {
    character: { ...character, inventario: nextInventario },
    ok: true,
    compatibility,
    installation,
  };
}

/**
 * Rúnico › Sobregravação (N3) — aplica a autorização à instância (dono do
 * talento + aliados previamente instruídos), lendo o multiplicador do
 * payload (nunca hardcoded). Sobrescreve uma aplicação anterior (reaplicar
 * não empilha). Idempotente na lista de aliados: chamar de novo só troca
 * quem está instruído, nunca duplica.
 */
export function applySobregravacao(params: {
  character: Character;
  instanceId: string;
  ownerCharacterId: string;
  multiplicador: number;
  instructedAllyIds?: string[];
  nowIso: string;
}): Character {
  const { character, instanceId, ownerCharacterId, multiplicador, nowIso } = params;
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) =>
    i.id === instanceId
      ? {
          ...i,
          sobregravacao: {
            ownerCharacterId,
            instructedAllyIds: params.instructedAllyIds ?? [],
            multiplicador,
            accessGrantedCharacterIds: [],
            appliedAt: nowIso,
          },
        }
      : i,
  );
  return { ...character, inventario: next };
}

/** Rúnico › Sobregravação — dono atualiza a lista de aliados instruídos (substitui a lista inteira). */
export function setSobregravacaoInstructedAllies(character: Character, instanceId: string, allyIds: string[]): Character {
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) =>
    i.id === instanceId && i.sobregravacao ? { ...i, sobregravacao: { ...i.sobregravacao, instructedAllyIds: allyIds } } : i,
  );
  return { ...character, inventario: next };
}

/**
 * Rúnico › Sobregravação — concede acesso permanente a um terceiro após um
 * teste de Tecnomagia/Arcanismo CD 8 bem-sucedido (`outros_usuarios_requerem_teste`
 * do payload). Não reduz nem remove acesso — só adiciona.
 */
export function grantSobregravacaoAccess(character: Character, instanceId: string, granteeCharacterId: string): Character {
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => {
    if (i.id !== instanceId || !i.sobregravacao) return i;
    const already = i.sobregravacao.accessGrantedCharacterIds ?? [];
    if (already.includes(granteeCharacterId)) return i;
    return { ...i, sobregravacao: { ...i.sobregravacao, accessGrantedCharacterIds: [...already, granteeCharacterId] } };
  });
  return { ...character, inventario: next };
}

/**
 * Rúnico › Sobregravação — o personagem `currentCharacterId` (quem está com
 * o item nas mãos AGORA, independente de quem é o dono do talento) acessa o
 * benefício do espaço extra? Verdadeiro para o dono, para aliados
 * instruídos, e para quem já passou no teste CD 8. `currentCharacterId`
 * nulo (personagem sem id de sessão, ex. dev sheet sem characterId) nunca
 * tem acesso a espaço extra de terceiro — só ao base.
 */
export function hasSobregravacaoAccess(
  instance: Pick<InventoryItemInstance, "sobregravacao">,
  currentCharacterId: string | null,
): boolean {
  const sobregravacao = instance.sobregravacao;
  if (!sobregravacao) return false;
  if (!currentCharacterId) return false;
  if (sobregravacao.ownerCharacterId === currentCharacterId) return true;
  if (sobregravacao.instructedAllyIds.includes(currentCharacterId)) return true;
  if ((sobregravacao.accessGrantedCharacterIds ?? []).includes(currentCharacterId)) return true;
  return false;
}

/**
 * Rúnico › Sobregravação — limite de slots de runa REAL para quem está
 * segurando o item agora (`currentCharacterId`). Sem `sobregravacao` na
 * instância, é sempre o base do item. Com `sobregravacao`, só multiplica
 * para quem tem acesso (`hasSobregravacaoAccess`); quem não tem vê o
 * limite base normalmente (a inscrição existe, mas não beneficia).
 */
export function getSlotsRunaMaxEfetivo(
  instance: Pick<InventoryItemInstance, "sobregravacao" | "propriedadesTecnicas">,
  itemContent: Pick<ItemContent, "slotsRunaMax"> | undefined,
  currentCharacterId: string | null,
): number | null {
  const base = itemContent?.slotsRunaMax ?? null;
  if (base == null) return null;
  const extra = (instance.propriedadesTecnicas??[]).filter(p=>p.workshopAuthor && p.key==="sobregravacao").length;
  if (!instance.sobregravacao || !hasSobregravacaoAccess(instance, currentCharacterId)) return base+extra;
  return Math.floor(base * instance.sobregravacao.multiplicador)+extra;
}

/** Remove só a instalação da runa (nunca o modelo da Biblioteca, nunca o item). */
export function removeRuneFromItem(character: Character, instanceId: string, runeInstallationId: string): Character {
  const inventario = character.inventario ?? [];
  let changed = false;
  const nextInventario = inventario.map((i) => {
    if (i.id !== instanceId) return i;
    const runas = i.runasInstaladas ?? [];
    const next = runas.filter((r) => r.id !== runeInstallationId);
    if (next.length !== runas.length) changed = true;
    return { ...i, runasInstaladas: next };
  });
  if (!changed) return character;
  return { ...character, inventario: nextInventario };
}

/** Ativa/desativa uma runa instalada — sem PA, sem teste (Rúnico › Gatilho Rúnico). */
export function toggleInstalledRune(character: Character, instanceId: string, runeInstallationId: string): { character: Character; ativa: boolean } | null {
  const inventario = character.inventario ?? [];
  let novoEstado: boolean | null = null;
  const nextInventario = inventario.map((i) => {
    if (i.id !== instanceId) return i;
    const runas = (i.runasInstaladas ?? []).map((r) => {
      if (r.id !== runeInstallationId) return r;
      novoEstado = !(r.ativa ?? true);
      return { ...r, ativa: novoEstado };
    });
    return { ...i, runasInstaladas: runas };
  });
  if (novoEstado == null) return null;
  return { character: { ...character, inventario: nextInventario }, ativa: novoEstado };
}

// ---------------------------------------------------------------------
// Equipamento defensivo — MIT (armadura) / PD (escudo) — checkpoint v0.58
// (PRD 13.5/13.6). Auditoria: `db_equipamentos_normalizado_v1_2.json`
// tem `estatisticas.mit_base` em TODAS as 18 armaduras e
// `estatisticas.pd_max` em TODOS os 6 escudos — dado canônico
// suficiente para MIT/PD (Caso B: falta só a regra de slot/equipamento,
// que este módulo implementa). O PRD (13.5 "sobreposição aplica maior
// MIT plausível") pressupõe região corporal, que este checkpoint
// explicitamente NÃO modela ainda — por isso a regra aqui é a mais
// simples e segura: só UMA armadura e UM escudo ativos por vez (trocar
// substitui o anterior), nunca somar MIT/PD de múltiplos itens.
// ---------------------------------------------------------------------

export type DefensiveEquipmentSlot = "armadura" | "escudo";

/** MIT máximo do modelo — `null` quando não é armadura ou o dado está ausente. */
export function getItemMit(item: Pick<ItemContent, "mitMax">): number | null {
  return item.mitMax;
}

/** PD máximo do modelo — `null` quando não é escudo ou o dado está ausente. */
export function getItemPdMax(item: Pick<ItemContent, "pdMax">): number | null {
  return item.pdMax;
}

/** PD-BASE atual da instância (sem Toque de Midas) — cai no máximo do modelo se a instância ainda não tiver valor próprio, e em 0 se nem o modelo souber. */
export function getItemPdBase(instance: Pick<InventoryItemInstance, "pdAtual">, item?: Pick<ItemContent, "pdMax">): number {
  return instance.pdAtual ?? item?.pdMax ?? 0;
}

/** MIT-BASE atual da instância (sem Toque de Midas) — mesmo critério de `getItemPdBase`. */
export function getItemMitBase(instance: Pick<InventoryItemInstance, "mitAtual" | "mitPorRegiao">, item?: Pick<ItemContent, "mitMax">, regiao?: string): number {
  const daRegiao = regiao ? instance.mitPorRegiao?.[regiao] : undefined;
  return daRegiao ?? instance.mitAtual ?? item?.mitMax ?? 0;
}

/** PD temporário RESTANTE de Toque de Midas (granted - consumed), 0 se inativo/expirado. Pool separado do PD-base. */
export function getItemPdTemporaryRemaining(instance: InventoryItemInstance, nowIso?: string): number {
  if (!isItemTemporaryEffectActive(instance, nowIso)) return 0;
  const granted = instance.toqueDeMidas?.temporaryPdGranted ?? 0;
  const consumed = instance.toqueDeMidas?.temporaryPdConsumed ?? 0;
  return Math.max(0, granted - consumed);
}

/** PD-BASE + PD temporário restante — o total efetivamente disponível para absorver dano AGORA. */
export function getItemPdAtual(instance: InventoryItemInstance, item?: Pick<ItemContent, "pdMax">, nowIso?: string): number {
  return getItemPdBase(instance, item) + getItemPdTemporaryRemaining(instance, nowIso);
}

/** MIT-BASE + bônus de Toque de Midas ativo (mit) — o total efetivamente em vigor AGORA. */
export function getItemMitAtual(instance: InventoryItemInstance, item?: Pick<ItemContent, "mitMax">, nowIso?: string, regiao?: string): number {
  const bonus = isItemTemporaryEffectActive(instance, nowIso) ? instance.toqueDeMidas?.modifiers.mit ?? 0 : 0;
  return getItemMitBase(instance, item, regiao) + bonus;
}

/**
 * Equipa uma instância como armadura/escudo ATIVO (fonte de MIT/PD).
 * Categoria fora de "armadura"/"escudo" não faz nada (fallback
 * defensivo — nunca inventa um slot). Qualquer OUTRA instância já
 * equipada no MESMO slot é desequipada automaticamente (regra mínima
 * segura — PRD 13.5 exige região corporal para "sobrepor", que este
 * checkpoint não modela; nunca soma MIT/PD de dois itens). Inicializa
 * `mitAtual`/`pdAtual` no máximo do modelo só se a instância ainda não
 * tiver um valor próprio (preserva dano já registrado ao reequipar).
 *
 * ARMADURA TAMBÉM MUDA DE `estado`, e isso não é detalhe: a projeção
 * dos slots do corpo (`projectBodySlots`, no Console) filtra armadura
 * por `estado === "equipado"`, enquanto o escudo ela acha por
 * `equipadoDefensivo`. Como esta função só marcava a flag defensiva,
 * a armadura virava fonte de MIT mas NUNCA aparecia em Cabeça/Tronco/
 * Braços/Pernas — o slot continuava dizendo "Equipar" depois de
 * equipar. Vestir é as duas coisas ao mesmo tempo: a peça está no
 * corpo (estado) e é a que conta para a defesa (flag).
 */
export function equipDefensiveItem(
  character: Character,
  instanceId: string,
  item: ItemContent,
  /**
   * Catálogo para ler as REGIÕES das outras armaduras vestidas. Com ele,
   * a armadura nova só desloca as que cobrem alguma região em comum —
   * braços e tronco convivem. Sem ele (chamadas antigas), vale a regra
   * de antes: uma armadura por personagem.
   */
  catalogo?: Map<string, ItemContent> | ItemContent[],
): Character {
  const slot: DefensiveEquipmentSlot | null =
    item.categoria === "armadura" ? "armadura" : item.categoria === "escudo" ? "escudo" : null;
  if (!slot) return character;

  const prepared = slot === "escudo" ? setItemEmEncaixe(character, instanceId, "arma_secundaria", catalogo instanceof Map ? catalogo : catalogo ? new Map(catalogo.map(m => [m.slug, m])) : undefined) : character;
  const models = catalogo instanceof Map ? catalogo : new Map((catalogo ?? []).map(m => [m.slug,m]));
  if (slot === "armadura" && [...(character.inventario ?? [])].some(i => i.estado === "equipado" && models.get(i.itemSlug)?.categoria === "traje" && !models.get(i.itemSlug)?.compatibilidadeArmadura?.includes(item.classeArmadura ?? ""))) return character;
  const inventario = prepared.inventario ?? [];
  if (!inventario.some((i) => i.id === instanceId)) return character;
  const porSlug = catalogo == null ? null : catalogo instanceof Map ? catalogo : new Map(catalogo.map((m) => [m.slug, m]));
  /** A peça vestida `i` sai para dar lugar à nova? */
  const desloca = (i: InventoryItemInstance): boolean => {
    if (slot !== "armadura" || !porSlug) return true;
    const regioes = porSlug.get(i.itemSlug)?.regioes ?? [];
    // Sem região conhecida de um dos lados, não dá para provar que não
    // se sobrepõem — desloca, como antes.
    if (!regioes.length || !item.regioes.length) return true;
    return regioes.some((r) => item.regioes.includes(r));
  };

  const nextInventario = inventario.map((i) => {
    if (i.id === instanceId) {
      return {
        ...i,
        equipadoDefensivo: true,
        equipamentoSlot: slot,
        // Só a ARMADURA passa a "equipado": escudo é empunhado, e o
        // estado dele é resolvido pelo loadout (mão secundária).
        estado: slot === "armadura" ? ("equipado" as ItemLoadoutState) : i.estado,
        mitAtual: slot === "armadura" ? i.mitAtual ?? item.mitMax ?? undefined : i.mitAtual,
        pdAtual: slot === "escudo" ? i.pdAtual ?? item.pdMax ?? undefined : i.pdAtual,
      };
    }
    if (i.equipamentoSlot === slot && i.equipadoDefensivo && desloca(i)) {
      // A peça deslocada sai do corpo junto com a flag — senão ela
      // continuaria ocupando a região na projeção dos slots.
      return {
        ...i,
        equipadoDefensivo: false,
        estado: slot === "armadura" ? ("mochila" as ItemLoadoutState) : i.estado,
      };
    }
    return i;
  });

  return { ...character, inventario: nextInventario };
}

/**
 * Desequipa uma instância — nunca apaga `mitAtual`/`pdAtual` (histórico
 * de dano preservado até reequipar). A ARMADURA volta para a mochila
 * no mesmo gesto, pelo mesmo motivo de `equipDefensiveItem`: se só a
 * flag caísse, a peça sumiria da defesa mas continuaria desenhada no
 * slot do corpo.
 */
export function unequipDefensiveItem(character: Character, instanceId: string): Character {
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) =>
    i.id === instanceId
      ? {
          ...i,
          equipadoDefensivo: false,
          estado: i.equipamentoSlot === "armadura" ? ("mochila" as ItemLoadoutState) : i.estado,
        }
      : i,
  );
  return { ...character, inventario: next };
}

/**
 * Ajusta MIT atual manualmente — nunca negativo, nunca acima do máximo
 * conhecido (se houver). Com `regiao`, muda só a MIT daquela região
 * (armadura de várias regiões); sem ela, a MIT única da peça.
 */
export function setItemMitAtual(character: Character, instanceId: string, value: number, mitMax?: number | null, regiao?: string): Character {
  const clamped = Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0));
  const bonus=(character.inventario?.find(i=>i.id===instanceId)?.propriedadesTecnicas??[]).filter(p=>p.workshopAuthor && p.key==="blindagem").length*3;
  const bounded = mitMax != null ? Math.min(clamped, mitMax+bonus) : clamped;
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => (i.id !== instanceId ? i
    : regiao ? { ...i, mitPorRegiao: { ...i.mitPorRegiao, [regiao]: bounded } } : { ...i, mitAtual: bounded }));
  return { ...character, inventario: next };
}

/** Regiões que têm MIT própria: só armadura que cobre mais de uma. */
export function regioesComMitPropria(item: Pick<ItemContent, "categoria" | "regioes"> | undefined): string[] {
  return item?.categoria === "armadura" && item.regioes.length > 1 ? item.regioes : [];
}

/** Ajusta PD atual manualmente — mesmo critério de `setItemMitAtual`. */
export function setItemPdAtual(character: Character, instanceId: string, value: number, pdMax?: number | null): Character {
  const clamped = Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0));
  const bonus=(character.inventario?.find(i=>i.id===instanceId)?.propriedadesTecnicas??[]).filter(p=>p.workshopAuthor && p.key==="reforco").length*5;
  const bounded = pdMax != null ? Math.min(clamped, pdMax+bonus) : clamped;
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => (i.id === instanceId ? { ...i, pdAtual: bounded } : i));
  return { ...character, inventario: next };
}

/**
 * Ajusta carga atual de UMA instância manualmente (Etapa 9,
 * `modificar_instancia`) — mesmo critério de `setItemMitAtual`/
 * `setItemPdAtual` (absoluto, clamp em [0, cargasMax]). Complementa
 * `consumeItemCharge` (que só decrementa 1 e rola para a próxima
 * unidade da pilha): este setter cobre "recarregar"/"repor carga" sem
 * inventar um segundo sistema de cargas.
 */
export function setItemCargaAtual(character: Character, instanceId: string, value: number, cargasMax?: number | null): Character {
  const clamped = Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0));
  const bounded = cargasMax != null ? Math.min(clamped, cargasMax) : clamped;
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => (i.id === instanceId ? { ...i, cargasAtual: bounded } : i));
  return { ...character, inventario: next };
}

/**
 * Ajusta munição carregada (carregador/virote) de UMA instância
 * manualmente (Etapa 9, `modificar_instancia` operação "recarregar"/
 * "alterar_municao_carregada") — mesmo critério de clamp absoluto.
 * Nunca usado para o fluxo de Aljava (flechas vivem em
 * `instance.aljava`, ver `ammunition.ts::consumeFletchaFromAljava` —
 * fluxo distinto, nunca fundido com este).
 */
export function setItemMunicaoAtual(character: Character, instanceId: string, value: number, municaoMax?: number | null): Character {
  const clamped = Math.max(0, Math.trunc(Number.isFinite(value) ? value : 0));
  const bounded = municaoMax != null ? Math.min(clamped, municaoMax) : clamped;
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => (i.id === instanceId ? { ...i, municaoAtual: bounded } : i));
  return { ...character, inventario: next };
}

export function workshopDefenseBonus(instance: Pick<InventoryItemInstance,"propriedadesTecnicas">, kind: "mit"|"pd"):number {
  return (instance.propriedadesTecnicas??[]).filter(p=>p.workshopAuthor && p.key===(kind==="mit"?"blindagem":"reforco")).length*(kind==="mit"?3:5);
}

export interface ArmaduraVestida {
  instance: InventoryItemInstance; item: ItemContent; mitMax: number; mitAtual: number; tipoProtecao: string | null;
  /** Presente quando a MIT é desta região (armadura de várias regiões) — repassar a `setItemMitAtual`. */
  regiao?: string;
}

export interface EquippedDefenseProfile {
  /**
   * Armadura "única" das chamadas antigas (sem região): a que cobre o
   * tronco, ou a primeira vestida. Quem sabe a região usa
   * `armaduraDaRegiao`.
   */
  armadura?: ArmaduraVestida;
  /** Todas as armaduras vestidas — uma por região (ver `equipDefensiveItem`). */
  armaduras: ArmaduraVestida[];
  escudo?: { instance: InventoryItemInstance; item: ItemContent; pdMax: number; pdAtual: number; tipoProtecao: string | null };
}

/**
 * Perfil defensivo ATIVO do personagem — só instâncias com
 * `equipadoDefensivo:true` e modelo publicado com MIT/PD conhecido.
 * Usado pela Fase 2/3 (resolução de dano) e pela UI; nunca soma mais
 * de uma armadura/escudo (ver `equipDefensiveItem`).
 */
export function getEquippedDefenseProfile(character: Pick<Character, "inventario">, items: ItemContent[]): EquippedDefenseProfile {
  const bySlug = new Map(items.map((i) => [i.slug, i]));
  const profile: EquippedDefenseProfile = { armaduras: [] };

  for (const instance of character.inventario ?? []) {
    if (!instance.equipadoDefensivo) continue;
    const item = bySlug.get(instance.itemSlug);
    if (!item || item.status !== "published") continue;

    if (instance.equipamentoSlot === "armadura" && item.mitMax != null) {
      profile.armaduras.push({ instance, item, mitMax: item.mitMax+workshopDefenseBonus(instance,"mit"), mitAtual: getItemMitAtual(instance, item), tipoProtecao: item.tipoProtecao });
    }
    if (instance.equipamentoSlot === "escudo" && item.pdMax != null) {
      profile.escudo = { instance, item, pdMax: item.pdMax+workshopDefenseBonus(instance,"pd"), pdAtual: getItemPdAtual(instance, item), tipoProtecao: item.tipoProtecao };
    }
  }

  profile.armadura = profile.armaduras.find((a) => a.item.regioes.includes("tronco")) ?? profile.armaduras[0];
  return profile;
}

/**
 * A armadura vestida que cobre esta região ("cabeca" | "tronco" |
 * "bracos" | "pernas"), se houver — com a MIT DESTA região quando a
 * peça cobre mais de uma.
 */
export function armaduraDaRegiao(defense: EquippedDefenseProfile | undefined, regiao: string): ArmaduraVestida | undefined {
  const armadura = defense?.armaduras.find((a) => a.item.regioes.includes(regiao));
  if (!armadura || !regioesComMitPropria(armadura.item).includes(regiao)) return armadura;
  return { ...armadura, regiao, mitAtual: getItemMitAtual(armadura.instance, armadura.item, undefined, regiao) };
}

// ---------------------------------------------------------------------
// Efeitos temporários de item (Artífice › Toque de Midas, N2) — modelo
// canônico genérico por instância. Helpers nomeados equivalentes ao
// modelo de `TemporaryEffect` do personagem, mas escopados ao item.
// ---------------------------------------------------------------------

/** `true` só quando o efeito está `active` E ainda dentro do prazo — ignora o efeito IMEDIATAMENTE ao vencer, mesmo antes de qualquer limpeza persistida (`expireItemTemporaryEffects`). */
export function isItemTemporaryEffectActive(instance: Pick<InventoryItemInstance, "toqueDeMidas">, nowIso?: string): boolean {
  const m = instance.toqueDeMidas;
  if (!m || !m.active) return false;
  if (!nowIso) return true;
  return nowIso < m.expiresAt;
}

/** Todos os efeitos de item ATIVOS (por instância) do personagem agora. */
export function getActiveItemTemporaryEffects(
  character: Pick<Character, "inventario">,
  nowIso: string,
): { instanceId: string; effect: NonNullable<InventoryItemInstance["toqueDeMidas"]> }[] {
  const out: { instanceId: string; effect: NonNullable<InventoryItemInstance["toqueDeMidas"]> }[] = [];
  for (const instance of character.inventario ?? []) {
    if (isItemTemporaryEffectActive(instance, nowIso)) out.push({ instanceId: instance.id, effect: instance.toqueDeMidas! });
  }
  return out;
}

/** Modificadores em vigor AGORA para esta instância (objeto vazio se inativo/expirado). */
export function getItemTemporaryModifiers(instance: Pick<InventoryItemInstance, "toqueDeMidas">, nowIso?: string): { ataque?: number; dano?: number; mit?: number; testeRelacionado?: number } {
  return isItemTemporaryEffectActive(instance, nowIso) ? instance.toqueDeMidas!.modifiers : {};
}

/**
 * Inativa (nunca apaga) efeitos de item vencidos — `active: false`
 * preserva o registro para histórico/log, mas o campo já não conta em
 * NENHUM cálculo desde o instante em que passou de `expiresAt` (ver
 * `isItemTemporaryEffectActive`). Chamado ao carregar personagem/
 * inventário do bando (normalização) e disponível para qualquer fluxo
 * que precise emitir um log de expiração. Devolve o mesmo objeto quando
 * nada expira.
 */
export function expireItemTemporaryEffects(character: Character, nowIso: string): { character: Character; expiredInstanceIds: string[] } {
  const inventario = character.inventario ?? [];
  const expired: string[] = [];
  const next = inventario.map((i) => {
    if (i.toqueDeMidas?.active && nowIso >= i.toqueDeMidas.expiresAt) {
      expired.push(i.id);
      return { ...i, toqueDeMidas: { ...i.toqueDeMidas, active: false } };
    }
    return i;
  });
  if (expired.length === 0) return { character, expiredInstanceIds: [] };
  return { character: { ...character, inventario: next }, expiredInstanceIds: expired };
}

/**
 * Aplica Toque de Midas a uma instância — 1 hora de duração a partir de
 * `nowIso`. Categoria e modificadores vêm do CHAMADOR (derivados do
 * payload canônico, nunca hardcoded aqui). Não valida uso/dia — cadência
 * é responsabilidade do chamador (`getToqueDeMidasAvailability`).
 */
export function applyToqueDeMidas(
  character: Character,
  instanceId: string,
  params: {
    id: string;
    sourceTalentId: string;
    sourceCharacterId: string | null;
    itemCategory: NonNullable<InventoryItemInstance["toqueDeMidas"]>["itemCategory"];
    modifiers: NonNullable<InventoryItemInstance["toqueDeMidas"]>["modifiers"];
    temporaryPdGranted?: number;
    relatedSkill?: string;
    nowIso: string;
    expiresAt: string;
  },
): Character {
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) =>
    i.id === instanceId
      ? {
          ...i,
          toqueDeMidas: {
            id: params.id,
            sourceTalentId: params.sourceTalentId,
            sourceCharacterId: params.sourceCharacterId,
            appliedAt: params.nowIso,
            expiresAt: params.expiresAt,
            active: true,
            itemCategory: params.itemCategory,
            modifiers: params.modifiers,
            ...(params.temporaryPdGranted != null ? { temporaryPdGranted: params.temporaryPdGranted, temporaryPdConsumed: 0 } : {}),
            ...(params.relatedSkill ? { relatedSkill: params.relatedSkill } : {}),
          },
        }
      : i,
  );
  return { ...character, inventario: next };
}

/** Encerra manualmente o Toque de Midas de uma instância — mesma semântica de expirar (inativa, preserva PD-base/histórico, nunca restaura PD temporário já consumido). */
export function endToqueDeMidas(character: Character, instanceId: string): Character {
  const inventario = character.inventario ?? [];
  const next = inventario.map((i) => (i.id === instanceId && i.toqueDeMidas?.active ? { ...i, toqueDeMidas: { ...i.toqueDeMidas, active: false } } : i));
  return { ...character, inventario: next };
}

/**
 * Aplica dano a um escudo consumindo primeiro o PD TEMPORÁRIO restante
 * (Toque de Midas), só passando ao PD-base depois de esgotado. Nunca
 * deixa nenhum dos dois negativo. Devolve a repartição para log/preview.
 */
export function applyShieldDamage(
  character: Character,
  instanceId: string,
  amount: number,
  item: Pick<ItemContent, "pdMax">,
  nowIso?: string,
): { character: Character; fromTemp: number; fromBase: number } {
  const instance = (character.inventario ?? []).find((i) => i.id === instanceId);
  if (!instance || amount <= 0) return { character, fromTemp: 0, fromBase: 0 };

  const tempRestante = getItemPdTemporaryRemaining(instance, nowIso);
  const fromTemp = Math.min(tempRestante, amount);
  const restanteAposTemp = amount - fromTemp;
  const pdBase = getItemPdBase(instance, item);
  const fromBase = Math.min(pdBase, restanteAposTemp);

  let next = character;
  if (fromTemp > 0 && instance.toqueDeMidas) {
    const consumedAntes = instance.toqueDeMidas.temporaryPdConsumed ?? 0;
    const inventario = next.inventario ?? [];
    next = {
      ...next,
      inventario: inventario.map((i) => (i.id === instanceId && i.toqueDeMidas ? { ...i, toqueDeMidas: { ...i.toqueDeMidas, temporaryPdConsumed: consumedAntes + fromTemp } } : i)),
    };
  }
  if (fromBase > 0) {
    next = setItemPdAtual(next, instanceId, pdBase - fromBase, item.pdMax);
  }
  return { character: next, fromTemp, fromBase };
}

/**
 * ActiveEffects de bônus de ATAQUE de Toque de Midas — escopados por
 * `item:<instanceId>` (nunca pelo skill/atributo genérico), então só
 * somam quando a rolagem preparada foi para ESTA arma específica (ver
 * `PreparedRoll.extraTags`). Dano de arma não gera ActiveEffect aqui: o
 * VTT não rola/computa dano de arma como número real no lado do
 * personagem (é resolvido pelo narrador em /dev/table com `rawDamage`
 * manual) — o bônus de dano fica só no log/preview até essa integração
 * cross-record existir.
 */
export function deriveActiveEffectsFromItemTemporaryEffects(character: Pick<Character, "inventario">, nowIso?: string): ActiveEffect[] {
  const effects: ActiveEffect[] = [];
  for (const instance of character.inventario ?? []) {
    const mods = getItemTemporaryModifiers(instance, nowIso);
    if (mods.ataque != null) {
      effects.push({
        id: `item_temp:${instance.id}:ataque`,
        sourceType: "talent",
        sourceId: instance.toqueDeMidas!.sourceTalentId,
        sourceName: `Toque de Midas — ${instance.itemNome}`,
        affectedTags: [`item:${instance.id}`],
        modifier: mods.ataque,
        explanation: `Toque de Midas (${instance.itemNome}): +${mods.ataque} em ataque com esta arma.`,
        enabledByDefault: true,
        kind: "modifier",
        reversible: true,
      });
    }
    if (mods.testeRelacionado != null) {
      effects.push({
        id: `item_temp:${instance.id}:teste_relacionado`,
        sourceType: "talent",
        sourceId: instance.toqueDeMidas!.sourceTalentId,
        sourceName: `Toque de Midas — ${instance.itemNome}`,
        affectedTags: [`item:${instance.id}`],
        modifier: mods.testeRelacionado,
        explanation: `Toque de Midas (${instance.itemNome}): +${mods.testeRelacionado} no teste relacionado a esta ferramenta/dispositivo.`,
        enabledByDefault: true,
        kind: "modifier",
        reversible: true,
      });
    }
  }
  return effects;
}

// ---------------------------------------------------------------------
// Split/merge de instância — inventário do bando/mesa (checkpoint
// pós-v0.68, CP7). Puramente funcional: opera só em InventoryItemInstance,
// nunca sabe de Supabase/campanha. Reusado pelos dois sentidos de
// transferência (personagem→bando e bando→personagem) porque ambos os
// lados guardam o MESMO formato de instância (payload JSONB-first).
// ---------------------------------------------------------------------

/**
 * `true` quando a instância pode ser dividida por quantidade parcial
 * SEM perder estado de instância que pertence a UMA unidade física
 * específica (munição carregada, Aljava, runas, propriedades/estados
 * técnicos, equipamento defensivo ativo/MIT/PD). `cargasAtual` é
 * deliberadamente PERMITIDO aqui — ver `splitInventoryInstance` para a
 * regra de como a fração movida nunca herda uma carga inventada.
 */
export function canSplitInstanceQuantity(instance: InventoryItemInstance): boolean {
  if (instance.quantidade <= 1) return false;
  if (instance.aljava != null) return false;
  if (instance.municaoAtual != null) return false;
  if ((instance.runasInstaladas?.length ?? 0) > 0) return false;
  if ((instance.propriedadesTecnicas?.length ?? 0) > 0) return false;
  if ((instance.estadosTecnicos?.length ?? 0) > 0) return false;
  if (instance.equipadoDefensivo) return false;
  if (instance.mitAtual != null) return false;
  if (instance.mitPorRegiao != null) return false;
  if (instance.pdAtual != null) return false;
  if (instance.toqueDeMidas != null) return false; // efeito de Toque de Midas pertence a UMA unidade física — força transferência da instância inteira.
  if (instance.sobregravacao != null) return false; // Sobregravação (autoria/aliados/multiplicador) pertence a UMA unidade física — mesma regra do Toque de Midas, nunca perder a autorização num split parcial.
  return true;
}

export interface SplitInventoryInstanceResult {
  ok: boolean;
  reason?: string;
  /** Instância a inserir no destino — sempre presente quando `ok`. */
  movedInstance?: InventoryItemInstance;
  /**
   * Resto que fica na origem — `null` quando a instância INTEIRA foi
   * movida (o chamador deve remover a instância da origem, não só
   * atualizar quantidade). Presente (com `quantidade` reduzida) numa
   * divisão parcial.
   */
  sourceRemainder?: InventoryItemInstance | null;
}

/**
 * Divide/move uma instância — `quantityToMove` unidades saem da
 * origem, o resto (se houver) fica. Mover a quantidade INTEIRA sempre
 * é permitido (preserva cargas/munição/Aljava/propriedades tal como
 * estão — "para item único com cargas, mover a instância inteira").
 * Mover uma fração exige `canSplitInstanceQuantity` — quando permitido,
 * a fração movida NUNCA herda `cargasAtual` da origem (o modelo atual
 * só rastreia a carga da unidade "da frente" da pilha, ver
 * `consumeItemCharge`; as demais unidades já são tratadas como cheias
 * em todo o resto do código) — a fração sai com cargas cheias
 * (`cargasAtual` ausente = `item.cargasMax` na primeira leitura), e a
 * origem mantém sua `cargasAtual` atual intacta. Nunca inventa um valor
 * de carga menor que o máximo para a fração movida.
 */
export function splitInventoryInstance(
  instance: InventoryItemInstance,
  quantityToMove: number,
  nowIso: string,
): SplitInventoryInstanceResult {
  const qty = Math.trunc(quantityToMove);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, reason: "Quantidade a transferir precisa ser maior que zero." };
  }
  if (qty > instance.quantidade) {
    return { ok: false, reason: `Quantidade insuficiente (disponível: ${instance.quantidade}, pedida: ${qty}).` };
  }

  if (qty === instance.quantidade) {
    return { ok: true, movedInstance: { ...instance }, sourceRemainder: null };
  }

  if (!canSplitInstanceQuantity(instance)) {
    return {
      ok: false,
      reason: `${instance.itemNome}: transferência parcial não permitida para esta instância (cargas/munição/Aljava/propriedades pertencem a uma unidade específica) — transfira a quantidade inteira (${instance.quantidade}).`,
    };
  }

  const movedInstance: InventoryItemInstance = {
    id: crypto.randomUUID(),
    itemSlug: instance.itemSlug,
    itemNome: instance.itemNome,
    categoria: instance.categoria,
    subtipo: instance.subtipo,
    quantidade: qty,
    estado: instance.estado,
    adquiridoEm: nowIso,
    precoPago: instance.precoPago,
    ...(instance.precoProprio != null ? { precoProprio: instance.precoProprio } : {}),
  };
  const sourceRemainder: InventoryItemInstance = { ...instance, quantidade: instance.quantidade - qty };
  return { ok: true, movedInstance, sourceRemainder };
}

/**
 * Adiciona uma instância a um inventário de personagem — mescla com um
 * stack existente SÓ quando `categoria === "municao"` (mesmo critério
 * de `purchaseItem`: munição não tem estado individual, tudo o mais
 * sempre vira uma instância nova, nunca mesclada, para não perder
 * cargas/munição carregada/Aljava/propriedades diferentes).
 */
export function addInstanceToInventory(character: Character, instance: InventoryItemInstance): Character {
  const atual = character.inventario ?? [];
  if (instance.categoria === "municao") {
    const existingIndex = atual.findIndex((i) => i.itemSlug === instance.itemSlug && i.categoria === "municao");
    if (existingIndex >= 0) {
      const next = atual.map((i, idx) =>
        idx === existingIndex
          ? { ...i, quantidade: i.quantidade + instance.quantidade, precoPago: (i.precoPago ?? 0) + (instance.precoPago ?? 0) }
          : i,
      );
      return { ...character, inventario: next };
    }
  }
  return { ...character, inventario: [...atual, instance] };
}

export type RemoveQuantityFromInventoryResult =
  | { ok: true; character: Character; removedInstance: InventoryItemInstance }
  | { ok: false; reason: string };

/**
 * Remove `quantityToMove` unidades da instância `instanceId` do
 * inventário do personagem — usa `splitInventoryInstance` (mesma regra
 * de cargas) e, se a instância inteira sair, reusa
 * `removeItemFromInventory` (limpa seleção de Aljava em arcos).
 * `ok: false` quando a instância não existe ou a divisão não é permitida.
 */
export function removeQuantityFromInventory(
  character: Character,
  instanceId: string,
  quantityToMove: number,
  nowIso: string,
): RemoveQuantityFromInventoryResult {
  const atual = character.inventario ?? [];
  const instance = atual.find((i) => i.id === instanceId);
  if (!instance) return { ok: false, reason: "Item não encontrado no inventário." };

  const split = splitInventoryInstance(instance, quantityToMove, nowIso);
  if (!split.ok || !split.movedInstance) return { ok: false, reason: split.reason ?? "Transferência não permitida." };

  if (split.sourceRemainder == null) {
    return { ok: true, character: removeItemFromInventory(character, instanceId), removedInstance: split.movedInstance };
  }
  const next = atual.map((i) => (i.id === instanceId ? split.sourceRemainder! : i));
  return { ok: true, character: { ...character, inventario: next }, removedInstance: split.movedInstance };
}
