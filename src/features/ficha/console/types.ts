"use client";

/**
 * Contrato entre o Console e a ficha.
 *
 * O Console NÃO implementa regra de domínio: ele recebe o estado já
 * calculado e as ações que `CharacterSheetClient` já expõe (rolagem,
 * recursos com efeitos colaterais, sobrecarga, colapso, inventário,
 * condições). Assim nenhuma regra é duplicada e o Console pode ser
 * removido sem levar lógica junto.
 */

import type { TipoDeColapso } from "@/lib/character/collapse";
import type { WalletId } from "@/lib/character/inventory";
import type { ComponentProps } from "react";
import type { SpellsTab } from "@/features/ficha/character-sheet/components/SpellsTab";
import type { TechnicalContentItem } from "@/lib/content";
import type { FonteRecarga } from "@/lib/character/reloadSources";
import type { Bancada } from "@/lib/character/supportLoadout";
import type { CompanionModelSummary } from "@/lib/character/companionModels";
import type {
  ActiveCondition,
  Character,
  CharacterAttributes,
  CharacterRulesPayload,
  DerivedStats,
  InventoryItemInstance,
  ItemContent,
} from "@/lib/character";
import type { RupturaRollResult } from "@/lib/dice/types";
import type { EscolhaRuptura } from "@/lib/character/rupturaV12";
import type { TableLogVisibility } from "@/lib/table";
import type { BodySlotId } from "./slots";
import type { ItemLoadoutState } from "@/lib/character/inventory";
import type { ResumoDeCarga } from "@/lib/character/carga";

export type RecursoEditavel = "pv" | "pe" | "mana";

/**
 * Modo da ficha. `jogo` é a sessão (nada permanente muda por acidente);
 * `evolucao` destrava as alterações permanentes — atributos, perícias,
 * talentos, vertentes — que já passam por `logPermanentAdjustment` e
 * pelo `table_logs`. É o MESMO `SheetMode` de `ModeToggle.tsx`; o
 * Console só ganhou uma porta pra ele.
 */
export type ConsoleModo = "jogo" | "evolucao";

export interface ConsoleApi {
  /**
   * Quem abriu só VISUALIZA este personagem (migration 0151): a ficha
   * se lê inteira, mas nenhum controle de edição, rolagem ou ação
   * responde — e nada é gravado (`CharacterSheetClient` corta a
   * gravação na origem).
   */
  somenteLeitura?: boolean;
  escalpos: {
    catalogo: TechnicalContentItem[];
    erro: string | null;
    /** `instanceId`: item do inventário que está sendo instalado — sai de lá. */
    instalar: (contentId: string, regiaoArs?: import("@/lib/character/escalpos").ArsRegiao, instanceId?: string) => void;
    remover: (instanceId: string) => void;
    instalarModulo?: (itemInstanceId: string, escalpoId: string) => void;
    removerModulo?: (escalpoId: string, moduloId: string) => void;
    definirDesgaste: (instanceId: string, desgaste: 0 | 1 | 2) => void;
    ativarArs: () => void;
    desativarArs: () => void;
    comEfeitoAutomatico: Set<string>;
  };
  /** Catálogo e ações de magia compartilhados com a ficha. */
  magias: ComponentProps<typeof SpellsTab>;
  /** Estado atual do personagem (fonte única — vem do client). */
  character: Character;
  /** Visibilidade marcada no token deste personagem no mapa; a rolagem sugere a partir dela. */
  visibilidadeDoToken?: readonly import("@/lib/vtt/visibilidade").MarcaVisibilidade[];
  /** Derivados já calculados por `computeDerivedStats`. */
  derivados: DerivedStats;
  regras: CharacterRulesPayload | null;
  companheirosPublicados?: import("@/lib/character/huntingCompanion").CatalogoCompanheiros;
  acoesPublicadas?: readonly import("@/lib/character/actionConsole").CombatActionContent[];
  /** Catálogo publicado, indexado por slug — para ler dados do modelo do item. */
  catalogo: Map<string, ItemContent>;
  /** Mercadorias publicadas com registro próprio fora do inventário. */
  mercadoriasEspeciais: {
    runas: TechnicalContentItem[];
    escalpos: TechnicalContentItem[];
    modelos: CompanionModelSummary[];
  };

  /**
   * Estado da gravação automática, para o Console poder DIZER quando
   * falhou.
   *
   * Não é enfeite: desde que a ficha passou a gravar sozinha, não há
   * mais um "Salvar personagem" para a pessoa apertar de novo quando dá
   * errado. Antes esse retorno vivia numa faixa na página de baixo —
   * que o Console cobria, e que foi removida junto com ela. Sem trazer
   * o estado para cá, uma gravação que falha some sem deixar rastro, e
   * a pessoa continua jogando achando que a ficha está salva.
   */
  gravacao: { estado: "idle" | "saving" | "saved" | "error"; erro: string | null };

  /** Rola um atributo usando o pool canônico (maior ou menor) e registra no log. */
  rolarAtributo: (id: keyof CharacterAttributes) => RupturaRollResult;
  /** Rola uma perícia usando o motor real e registra no log. */
  rolarPericia: (periciaId: string) => RupturaRollResult;
  /**
   * Rola uma perícia de defesa (Esquivar/Bloquear/Aparar/Resistir) já
   * gastando a Reação pela regra data-driven de `combat_flow`
   * (`spendReactionForDefense`, `lib/character/reactions.ts`) — mesma
   * regra do controle manual de Reação do harness de dev. Sem Reação
   * disponível, a defesa ainda acontece, mas com a penalidade
   * cumulativa (`-1`, `-2`...) já aplicada como modificador da rolagem.
   */
  rolarDefesa: (periciaId: string) => ConsoleDefenseRollResult;

  /**
   * Mesa a que esta ficha está ligada. `null` na ficha solta (harness,
   * personagem ainda não salvo): sem mesa não há o que publicar, e o
   * painel de rolagem esconde a escolha de quem enxerga.
   */
  mesa: { campaignId: string; characterId: string } | null;
  /** Personagem salvo e SEM mesa: o avatar fica na conta do dono (`lib/character/avatarPessoal`). */
  personagemSoltoId?: string | null;

  /** Atributo primário de uma perícia (com o fallback de sempre: Corpo). */
  atributoDaPericia: (periciaId: string) => keyof CharacterAttributes;
  /**
   * Declara a defesa e GASTA a Reação, sem rolar — a rolagem vem depois,
   * quando a pessoa apertar o botão no painel. Devolve a penalidade
   * cumulativa (se houver) pra entrar como modificador daquela rolagem.
   */
  prepararDefesa: () => { usouReacao: boolean; penalidade: number; defesasSemReacao: number };
  /**
   * A rolagem do painel: atributo, perícia, modificador e CD como
   * configurados, com as faces vindas dos dados 3D em `dados` (ausente
   * = sorteia internamente). Registra no log e publica na mesa com a
   * visibilidade escolhida.
   */
  rolarTeste: (p: {
    atributoId: keyof CharacterAttributes;
    periciaId: string | null;
    modificador: number;
    cd: number | null;
    dados?: number[];
    /** A face do Dado de Sobrecarga, que o magista rola junto (cap. 13). */
    dadoSobrecarga?: number | null;
    visibilidade: TableLogVisibility;
    /**
     * O que a pessoa QUIS rolar, quando isso não é a própria perícia:
     * "Aparar" usa Luta, "Esquivar" usa Reflexos. Sem isto o feed
     * mostra a perícia e a intenção se perde.
     */
    intencao?: { tipo: string; nome: string } | null;
    /** `false` = não grava a rolagem na mesa (o ataque contestado grava os dados no próprio cartão). */
    publicar?: boolean;
  }) => RupturaRollResult;

  /** Grava PV/PE/Mana — passa por `updateRecursoAtual` (cura automática + colapso). */
  /** `temporario`: quanto sobra do PV ou da Mana temporária, quando o gasto passou por ele. */
  editarRecurso: (id: RecursoEditavel, valor: number, opcoes?: { confirmarRetorno?: boolean; temporario?: number }) => void;
  /** Idem, para a trilha de Integridade (mesmo `updateRecursoAtual`, chave "integridade"). */
  editarIntegridade: (valor: number) => void;
  /** Escolhe uma distorção de identidade do capítulo 19; vazio deixa a vaga por registrar. */
  editarDistorcaoIdentidade: (indice: number, id: string) => void;
  /** Grava moldura, cor, brilho e olhos do token (payload `token_moldura`). */
  definirEstiloToken: (estilo: { moldura: string; cor: string; brilho: boolean; olhos?: [number, number] }) => void;

  /** Delta em PA gastos / Reações usadas (`adjustEstadoJogo`). `ajustarPa` devolve o quanto o contador mudou de fato: o gasto além do PA da rodada não acumula. */
  ajustarPa: (delta: number) => number;
  ajustarReacoes: (delta: number) => void;

  /** Aplica um surto de Sobrecarga pelo fluxo existente (inclui Ruptura no 3º). */
  usarSobrecarga: (tipo: string, pontos?: number) => void;
  /** Fórmula do dano psíquico do surto (ex.: "1d4"), da regra canônica. */
  dadoDoSurto: string;
  /** Desfaz o último surto do dia (só o contador; não mexe em Ruptura pendente). */
  removerSobrecarga: () => void;
  /** Soma 1 de Sobrecarga sem surto (só o contador; no limite, a Ruptura fica pendente). */
  adicionarSobrecarga: () => void;
  /** Descanso curto (Mana += metade) ou longo (PV/PE/Mana, temporários) — regras do cap. 16, em `rest.ts`. */
  descansar: (tipo: "curto" | "longo") => void;
  /** Rótulos de surto publicados nas regras. */
  tiposDeSurto: readonly string[];
  /** `false` quando novos surtos estão bloqueados até o próximo descanso longo. */
  podeUsarSobrecarga: boolean;
  /** Limite de Sobrecarga em vigor (3, +1 por Ruptura depois do descanso longo, até 5). */
  limiteSobrecarga: number;
  /** Resolve a Ruptura pendente (RUPTURA 1.2): preço + Marca + Traço de uma vez. Devolve o erro, ou `null`. */
  ruptura?: { resolver: (escolha: EscolhaRuptura) => string | null };

  /** Sem `tipo`, o Colapso principal: os dois podem valer ao mesmo tempo. */
  avancarColapso: (tipo?: TipoDeColapso) => void;
  /** `d4`: o dado é o de Sobrecarga, e a troca custa 1 ponto (com os d4 de Integridade além do limite). */
  aplicarTesteDeColapso: (tipo: TipoDeColapso, dado: number, d4?: number[]) => void;
  estabilizarColapso: (tipo?: TipoDeColapso) => void;
  /** Desfaz o Estabilizar (o dano da mesma dimensão também retoma sozinho). */
  retomarColapso: (tipo?: TipoDeColapso) => void;

  /** Move um item entre mochila/equipado/empunhado/acesso rápido. */
  equiparNoSlot: (instanceId: string, slot: BodySlotId) => void;
  reordenarInventario?: (id: string, targetId: string, side: "antes" | "depois") => void;
  /** Com `slot`, esvazia só aquele encaixe: o kit que está nas duas mãos fica na outra. */
  desequipar: (instanceId: string, slot?: BodySlotId) => void;
  /** MIT (armadura) e PD (escudo) atuais da instância. */
  /** Com `regiao`, a MIT só daquela região (armadura que cobre mais de uma). */
  definirMit: (instanceId: string, valor: number, regiao?: string) => void;
  /** Munição carregada na arma (0..municao_max) — edição direta, como os recursos. */
  definirMunicao: (instanceId: string, valor: number) => void;
  definirPd: (instanceId: string, valor: number) => void;
  /** Recarga real (carregador ou aljava compartilhada). */
  recarregar: (instanceId: string) => void;
  /**
   * Fontes de recarga da arma (cada pilha compatível, com custo em PA)
   * e a que está marcada como padrão. `null` = a arma não recarrega por
   * fontes (célula de energia, aljava) — use `recarregar`.
   */
  fontesRecarga: (instanceId: string) => { fontes: FonteRecarga[]; padraoId: string | null; cheia: boolean } | null;
  /** Recarrega de UMA fonte. Devolve o resumo para o aviso e um `desfazer`. */
  recarregarDe: (instanceId: string, fonteId: string) => { ok: boolean; mensagem: string; desfazer?: () => void };
  /** Bancada do espaço de munição (cartucheira/aljava): o que está dentro, o que há fora e a capacidade. */
  bancadaSuporte: (suporteId: string) => Bancada | null;
  /** Leva o suporte à composição pedida (slug → quantidade dentro). `false` se não couber. */
  abastecerSuporte: (suporteId: string, alvo: Record<string, number>) => boolean;
  /** Marca (ou desmarca, com `null`) a fonte padrão da arma. */
  definirFontePadrao: (instanceId: string, fonte: { local: FonteRecarga["local"]; contentSlug: string } | null) => void;

  // ── Inventário (aba Inventário) ───────────────────────────────────
  /**
   * Move a instância entre os CINCO estados de loadout, incluindo
   * "abrigo". Difere de `equiparNoSlot`/`desequipar`, que existem para
   * o paper doll e decidem o estado a partir do slot do corpo; aqui
   * quem escolhe o estado é quem chama, porque a aba Inventário mexe
   * em estados que não têm slot (mochila, abrigo).
   */
  moverItemPara: (instanceId: string, estado: ItemLoadoutState) => void;
  /** Usa o item — consome carga/quantidade e aplica o que o conteúdo automatiza. */
  usarItem: (instanceId: string) => void;
  /** Ajusta a quantidade da pilha. Nunca abaixo de 1 — para zerar, `descartarItem`. */
  ajustarQuantidade: (instanceId: string, delta: number) => void;
  /** Preço por unidade desta instância; `null` volta ao preço do modelo. */
  definirPrecoDoItem?: (instanceId: string, preco: number | null) => void;
  /** Remove a instância inteira do inventário. */
  descartarItem: (instanceId: string) => void;
  /** Espaços ocupados e capacidade — a regra vive em `lib/character/carga.ts`. */
  carga: ResumoDeCarga;
  /**
   * Propriedades resolvidas de UMA instância (do modelo, das runas
   * instaladas e das técnicas) já no formato de termo com dica. Sai de
   * `deriveItemProperties`; o Console não interpreta propriedade.
   */
  propriedadesDoItem: (instanceId: string) => TermoDeRegra[];
  propriedadesCatalogo?: TermoDeRegra[];
  /**
   * Termos de regra citáveis dentro de um texto — ações de combate e
   * condições publicadas. É o que alimenta o tooltip de "Resistir" ou
   * "Atordoado" no meio da descrição de um item. Vem do conteúdo
   * real; o Console não mantém glossário próprio.
   */
  glossario: TermoDeRegra[];

  adicionarCondicao: (input: { conditionId: string | null; nome: string; descricao: string; origem: string; duracao: string }) => void;
  removerCondicao: (id: string) => void;
  /** Ajusta o nível de uma condição cumulativa ativa (1 até o máximo). */
  definirNivelCondicao: (id: string, nivel: number) => void;
  /** Condições publicadas na Biblioteca, para o seletor. */
  condicoesDisponiveis: { slug: string; nome: string; descricao_curta?: string; descricao_longa?: string; tags?: string[]; nivel_maximo?: number; acoes?: { acao: string; custo_pa?: number }[]; efeitos?: Record<string, unknown>[] }[];

  /** Modo atual da ficha — o Console só LÊ e alterna; a regra de quem pode editar continua no client. */
  modo: ConsoleModo;
  definirModo: (modo: ConsoleModo) => void;
  /**
   * Alteração PERMANENTE de atributo/perícia (só em Modo Evolução).
   * São os mesmos `updateAtributo`/`updatePericia` do client: clampam
   * pelo mín/máx das regras, recalculam derivados, sobem os recursos
   * atuais na medida aplicável e gravam no histórico de evolução.
   * Em Modo Jogo o próprio handler recusa — a UI só esconde o controle.
   */
  editarAtributo: (id: keyof CharacterAttributes, valor: number) => void;
  /**
   * Define o saldo de uma carteira (INV-03). Valor ABSOLUTO — a soma e
   * a subtração são resolvidas por quem chama, para que o resultado
   * dependa do que foi pedido e não do estado que o campo tinha quando
   * a tela renderizou.
   *
   * A escrita vai pelo mesmo caminho de qualquer outra alteração da
   * ficha (`update_character_sheet_payload`), que revalida controle e
   * participação ativa no servidor.
   */
  definirCarteira: (walletId: WalletId, valor: number) => void;
  /** PROVISÓRIO: compra do catálogo (`purchaseItem`), para testar Inventário e Equipamentos. */
  comprarItem: (itemSlug: string, quantidade: number, walletId: WalletId, precoUnitario: number, regiaoArs?: import("@/lib/character/escalpos").ArsRegiao) => void;
  alternarWishlist?: (slug: string) => void;
  editarPericia: (id: string, valor: number) => void;
  /**
   * Renomeia a personagem. Vale em qualquer modo — nome não é evolução,
   * é identificação, e corrigir um erro de digitação não devia exigir
   * destravar a ficha.
   */
  editarNome: (nome: string) => void;
  /** Manda a instância inteira para o inventário do bando (ausente fora de uma mesa). */
  mandarParaBando?: (instanceId: string) => Promise<void>;
  oficina?: { authorId:string; aplicar:(command:import("@/lib/character/workshop").WorkshopCommand)=>string | undefined };
  classe?: {
    carregandoAlvos?: boolean;
    erroAlvos?: string;
    atualizarAlvos?: () => void;
    alvos: { id: string; nome: string; aliado: boolean; pv?: number; pe?: number; pvMax?: number; peMax?: number; condicoes?: string[]; avatarUrl?: string | null }[];
    executar: (comando: import("@/lib/character/classManagement").ClassCommand) => void;
    curar?: (habilidade: import("@/lib/character/classAbilityLog").CuraHabilidadeId, alvoId: string) =>
      Promise<{ mensagem: string; erro?: boolean }>;
    manutencao?: (unidade: number, itemId: string) => Promise<{ mensagem: string; erro?: boolean }>;
    testeComBrecha?: (pedido: Omit<import("@/features/vtt/painel/acoes/rolagemPainel").RegistrarRolagemPericiaParams,
      "campaignId" | "characterId" | "usarBrecha">) => Promise<{ erro?: string }>;
  };
  editarIdentidade?: (dados: import("@/lib/character/identity").IdentityDossier, rpiId?: string | null) => void;
  alterarRpi?: (comando: import("@/lib/character/identity").ComandoRpi) => void;

  /** Pins (referência tipada, nunca cópia da entidade). */
  pins: ConsolePin[];
  removerPin: (id: string) => void;

  /** Erro não fatal para exibir sem derrubar a janela. */
  erro: string | null;
}

/** Resultado de `rolarDefesa` — a rolagem em si (`resultado`) mais o
    que aconteceu com a Reação, pra UI poder mostrar a penalidade. */
export interface ConsoleDefenseRollResult {
  resultado: RupturaRollResult;
  usouReacao: boolean;
  /** Sempre `<= 0` — modificador cumulativo já aplicado a `resultado.total`. */
  penalidade: number;
  /** Quantas defesas sem Reação já foram feitas nesta rodada, incluindo esta. */
  defesasSemReacao: number;
}

export type ConsolePinTipo = "magia" | "item" | "arma" | "consumivel" | "talento" | "habilidade" | "acao";

export interface ConsolePin {
  id: string;
  tipo: ConsolePinTipo;
  /** Referência ao objeto real (slug/instanceId) — nunca uma cópia dos dados. */
  ref: string;
  nome: string;
  info?: string;
}

/**
 * Um termo de regra com dica. Os três tipos vêm de conteúdo
 * publicado: `combat_action` (28), `condition` (17) e `property` (14).
 * Ação e condição são procuradas DENTRO de um texto (ver
 * `termosDeRegra.ts`); propriedade aparece solta, listada no item que
 * a tem. O `nome` é o que se lê; a `descricao` é o que o tooltip
 * mostra.
 */
export interface TermoDeRegra {
  tipo: "acao" | "condicao" | "propriedade";
  /** Rótulo do tooltip quando o `tipo` genérico não basta (ex.: "reação" para Esquivar). */
  rotulo?: string;
  slug: string;
  nome: string;
  descricao: string | null;
}

export interface SlotOcupado {
  instancia: InventoryItemInstance;
  modelo: ItemContent | undefined;
}

export type { ActiveCondition, InventoryItemInstance, ItemContent };
