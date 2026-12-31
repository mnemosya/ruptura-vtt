/**
 * Modelo de apresentação de token — o que o mapa/HUD/menus precisam
 * pra desenhar e interagir, derivado INTEIRAMENTE do token PERSISTIDO
 * (`vtt_tokens`, `TokenVtt` em `lib/vtt/sceneStorage.ts`).
 *
 * `CENA_DEMO.tokens` deixou de ser fonte de qualquer coisa depois do
 * seed inicial — este tipo existe pra `MapaHex`/`Trilha`/`Hud` pararem
 * de depender da forma rica de `TokenCena` (que carregava vitais
 * completos, ações, PA, reflexos… dados de FICHA que `vtt_tokens`
 * deliberadamente não replica, ver migration 0073). `id` AQUI é sempre
 * o id PERSISTIDO (`vtt_tokens.id`) — não existe mais conceito de "id
 * demo" em lugar nenhum do fluxo mecânico.
 *
 * Declarado com campos próprios (não `import type { TokenVtt }` de
 * `lib/vtt/sceneStorage.ts`) de propósito: aquele módulo importa
 * `"server-only"`, e mesmo um `import type` cruzando essa fronteira é
 * risco desnecessário de bundling — mais simples manter os dois tipos
 * estruturalmente compatíveis (e checados por `tokenApresentacaoDe`)
 * do que arriscar.
 */

import type { Hex, TamanhoCriatura } from "@/lib/vtt/hex";
import type { CondicaoSlug } from "../dados/cenaDemo";
import type { EstiloToken } from "@/lib/vtt/estiloToken";
import type { MarcaVisibilidade } from "@/lib/vtt/visibilidade";

export type LadoToken = "pj" | "pn" | "neutro";
export type VertenteToken =
  | "biotica" | "cognitiva" | "material" | "energetica" | "cinetica" | "sinaptica" | "nenhuma";

export interface TokenApresentacao {
  /** `vtt_tokens.id` — identidade canônica. Nunca casado por sigla/nome. */
  id: string;
  /** Moldura escolhida na ficha; null = anel padrão do mapa. */
  estilo?: EstiloToken | null;
  nome: string;
  sigla: string;
  lado: LadoToken;
  vertente: VertenteToken;
  tamanho: TamanhoCriatura;
  /** Posição da ÂNCORA — pertence à pegada, nunca o centro geométrico. */
  pos: Hex;
  /**
   * Deslocamento sub-célula dentro da âncora, em unidades axiais
   * fracionárias — só DESENHO (migration 0094). Quem ocupa célula é
   * `pos`; isto é onde dentro dela o token aparece, e é o que faz o
   * arrasto com a grade escondida parar onde foi solto.
   */
  offset: Hex;
  orientacao: number;
  /** Para onde ele OLHA (`direcao.ts`) — livre, não muda as células ocupadas. */
  direcao: number;
  pegadaPersonalizada: Hex[] | null;
  retrato: string | null;
  /** Id do arquivo PRÓPRIO do token — `null` quando o retrato é herdado, externo, ou não existe. */
  retratoImageId: string | null;
  /**
   * De onde vem a cara que está sendo desenhada. A interface precisa
   * disto para não oferecer "Remover" sobre uma imagem que não é deste
   * token — foi exatamente o que confundiu na mesa: remover o próprio
   * fazia o avatar da ficha aparecer, e parecia "voltar" para uma
   * imagem antiga.
   */
  origemRetrato: "arquivo" | "endereco" | "herdado" | "nenhum";
  /** `null` = sem PV definido (a UI deve tratar como "sem barra de vida", não como 0). */
  pv: number | null;
  pvMax: number | null;
  /** PE e Mana PRÓPRIOS (migration 0133); nulos quando o token tem ficha. */
  pe: number | null;
  peMax: number | null;
  mana: number | null;
  manaMax: number | null;
  condicoes: CondicaoSlug[];
  /** Visibilidade marcada pelo narrador; ausente ou `null` = o banco não trouxe o campo. */
  visibilidade?: MarcaVisibilidade[] | null;
  visivel: boolean;
  bloqueado: boolean;
  characterId: string | null;
  pvPublico: boolean | null;
  /** A barra de um PN que o narrador mostra, de 0 a 1 e sem número. */
  pvParte?: number | null;
  /** Presa do Assassino: metade dos PV máximos ou menos. */
  pvMetade?: boolean | null;
  pePublico: boolean | null;
  manaPublica: boolean | null;
  podeControlar: boolean;
  revision: number;
}

const VERTENTES_VALIDAS: readonly VertenteToken[] = [
  "biotica", "cognitiva", "material", "energetica", "cinetica", "sinaptica", "nenhuma",
];

/**
 * Nomes antigos de Vertente que ainda podem estar gravados em
 * `vtt_tokens.vertente`. "Somática" não existe mais (é Biótica), e
 * Cognitiva/Energética concordam com "a Vertente". A migration
 * `20261002120000_vtt_token_vertentes_v12.sql` regrava o banco; isto
 * cobre o intervalo até ela ser aplicada, para nenhum token perder a cor.
 */
const VERTENTES_LEGADAS: Readonly<Record<string, VertenteToken>> = {
  somatico: "biotica",
  somatica: "biotica",
  cognitivo: "cognitiva",
  energetico: "energetica",
};
const CONDICOES_VALIDAS: readonly CondicaoSlug[] = [
  "atordoado", "caido", "cego", "surdo", "lento", "sangrando", "queimando",
  "envenenado", "saturado", "insaturado", "imobilizado", "agarrado",
  "ofuscado", "contundido", "sufocando", "inconsciente", "morrendo", "delirando",
];

function vertenteValida(v: string): VertenteToken {
  if ((VERTENTES_VALIDAS as readonly string[]).includes(v)) return v as VertenteToken;
  return VERTENTES_LEGADAS[v] ?? "nenhuma";
}

/** Filtra condições pra só as que a UI sabe desenhar — o banco já valida o slug na escrita (migration 0073), isto é só a ponte de tipo. */
function condicoesValidas(cs: readonly string[]): CondicaoSlug[] {
  return cs.filter((c): c is CondicaoSlug => (CONDICOES_VALIDAS as readonly string[]).includes(c));
}

/** Fonte única de tradução token-persistido → apresentação — todo lugar que hoje lê `estadoCena.tokens` direto passa por aqui, uma vez. */
export function tokenApresentacaoDe(t: {
  id: string;
  nome: string;
  sigla: string;
  lado: string;
  vertente: string;
  tamanho: string;
  q: number;
  r: number;
  offsetQ?: number;
  offsetR?: number;
  orientacao: number;
  /** Para onde ele OLHA (`direcao.ts`) — livre, não muda as células ocupadas. */
  direcao: number;
  pegadaPersonalizada: Hex[] | null;
  retratoUrl: string | null;
  retratoImageId: string | null;
  retratoEfetivoId: string | null;
  estiloToken?: EstiloToken | null;
  pvAtual: number | null;
  pvMax: number | null;
  peAtual: number | null;
  peMax: number | null;
  manaAtual: number | null;
  manaMax: number | null;
  condicoes: string[];
  visibilidade?: MarcaVisibilidade[] | null;
  visivel: boolean;
  bloqueado: boolean;
  characterId: string | null;
  pvPublico: boolean | null;
  /** A barra de um PN que o narrador mostra, de 0 a 1 e sem número. */
  pvParte?: number | null;
  /** Presa do Assassino: metade dos PV máximos ou menos. */
  pvMetade?: boolean | null;
  pePublico: boolean | null;
  manaPublica: boolean | null;
  podeControlar: boolean;
  revision: number;
},
  /**
   * URLs já assinadas por id de arquivo. Opcional: quem não tem imagem
   * de arquivo em cena (ou ainda não recebeu as assinaturas) passa
   * nada, e o retrato cai no endereço externo ou na sigla.
   */
  urlsAssinadas?: Record<string, string>,
): TokenApresentacao {
  return {
    id: t.id,
    nome: t.nome,
    sigla: t.sigla,
    lado: (t.lado as LadoToken) ?? "neutro",
    vertente: vertenteValida(t.vertente),
    tamanho: t.tamanho as TamanhoCriatura,
    pos: { q: t.q, r: t.r },
    /** Onde DENTRO da célula âncora desenhar — ver `TokenVtt.offsetQ`. */
    offset: { q: t.offsetQ ?? 0, r: t.offsetR ?? 0 },
    orientacao: t.orientacao,
    direcao: t.direcao ?? t.orientacao,
    pegadaPersonalizada: t.pegadaPersonalizada,
    // A precedência é do BANCO, não daqui: a 0101 garante que só uma
    // das duas origens está preenchida por vez. Resolver na ordem é
    // só refletir isso — `??` e não um fallback que "conserta".
    retrato: t.retratoEfetivoId
      ? (urlsAssinadas?.[t.retratoEfetivoId] ?? null)
      : t.retratoUrl,
    retratoImageId: t.retratoImageId,
    estilo: t.estiloToken ?? null,
    origemRetrato:
      t.retratoImageId !== null ? "arquivo"
      : t.retratoUrl !== null ? "endereco"
      : t.retratoEfetivoId !== null ? "herdado"
      : "nenhum",
    pv: t.pvAtual,
    pvMax: t.pvMax,
    pe: t.peAtual,
    peMax: t.peMax,
    mana: t.manaAtual,
    manaMax: t.manaMax,
    condicoes: condicoesValidas(t.condicoes),
    visibilidade: t.visibilidade ?? null,
    visivel: t.visivel,
    bloqueado: t.bloqueado,
    characterId: t.characterId,
    pvPublico: t.pvPublico,
    pvParte: t.pvParte ?? null,
    pvMetade: t.pvMetade ?? null,
    pePublico: t.pePublico,
    manaPublica: t.manaPublica,
    podeControlar: t.podeControlar,
    revision: t.revision,
  };
}
