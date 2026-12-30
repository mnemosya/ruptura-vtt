import type { FormaDeMover } from "../combate/modelo";
import type { AcaoDaProva } from "../combate/prova";

export interface TargetVtt { tokenId: string; autorId: string; expiresAt: string }
export interface AlvoAcaoToken {
  tokenId: string; characterId: string | null; nome: string;
  /** Marquei no mapa (⌘/Ctrl + clique). Sem isso, é só um token que vejo na cena. */
  marcado: boolean;
  /** Lado do token no mapa — só apresentação (cor do cartão do alvo). */
  lado?: string;
  /** Rosto do cartão do alvo: o retrato do token, ou a sigla sem ele. */
  retrato?: string | null;
  sigla?: string;
  /** Metros de cada token que eu controlo até este alvo, pelo id do token. */
  distancias?: Record<string, number>;
}
export type CategoriaAcaoToken = "atacar" | "conjurar" | "item";
/**
 * O que se escolheu na ficha e a mesa faz: a ficha fecha e o mapa abre a tela
 * do combate já nessa escolha. As chaves são as do arsenal: `arma:<id>`,
 * `arma:desarmado`, `magia:<slug>` e `item:<id>`.
 */
export type PedidoDaFicha =
  | { faz: "opcao"; chave: string; /** O custo escolhido na ficha: diz o nível da magia. */ mana?: number }
  | { faz: "prova"; acao: Exclude<AcaoDaProva, "pericia" | "manobrar" | "saltar" | "esconder">; /** A escolhida na ficha. */ pericia?: string }
  | { faz: "mover"; forma: Exclude<FormaDeMover, "magia"> }
  | { faz: "parte"; parte: "preparar" | "sacar" | "recarregar" | "pericia"; /** A escolhida na ficha. */ pericia?: string; /** Os guardados em Preparar turno. */ pa?: number }
  | { faz: "recarregar"; armaId: string }
  | { faz: "postura"; qual: "defensiva" | "ofensiva" }
  | { faz: "levantar" }
  | { faz: "interagir" };
/** Sem combate ninguém tem turno: mover é arrastar o token, e não há PA para guardar nem gastar. */
export const valeSemTurno = (x: PedidoDaFicha): boolean =>
  !(x.faz === "mover" || x.faz === "interagir" || x.faz === "recarregar" || (x.faz === "parte" && (x.parte === "preparar" || x.parte === "sacar")));
export interface PedidoAcaoToken {
  tokenId: string;
  categoria: CategoriaAcaoToken;
  /** Opção já escolhida (a arma do botão Atacar da ficha): o painel abre direto na revisão. */
  opcaoId?: string;
  /** Sem combate, usar não gasta PA. */
  semPa?: boolean;
  /** A escolha já foi feita no mapa: a ficha só executa, sem janela. `aoTerminar` recebe o erro, ou nada. */
  direto?: { alvoId: string | null; aoTerminar: (erro: string | null) => void };
}
export interface ContextoAcaoToken {
  campaignId: string; sceneId: string; actorCharacterId: string; actorTokenId: string;
  alvoTokenId: string | null; alvoCharacterId: string | null; alvoNome: string | null;
  distanciaMetros?: number | null;
  logVisibility: "public" | "gm";
  semPa?: boolean;
}
/** Quem a ficha lista como inimigo: os do outro lado que se vê na cena e, de qualquer lado, os marcados. */
export function inimigosDaFicha(tokens: readonly AlvoAcaoToken[], characterId: string | null): AlvoAcaoToken[] {
  const meuLado = tokens.find((t) => characterId && t.characterId === characterId)?.lado === "pn" ? "pn" : "pj", vistos = new Set<string>();
  return tokens.filter((t) => {
    const id = t.characterId ?? t.tokenId;
    if ((characterId && t.characterId === characterId) || vistos.has(id) || !(t.marcado || (t.lado !== meuLado && t.lado !== "neutro"))) return false;
    vistos.add(id);
    return true;
  });
}
export function lerTargets(bruto: unknown): TargetVtt[] {
  if (!Array.isArray(bruto)) return [];
  return bruto.filter((v): v is TargetVtt => !!v && typeof v.tokenId === "string"
    && typeof v.autorId === "string" && typeof v.expiresAt === "string"
    && Number.isFinite(Date.parse(v.expiresAt)));
}
export function targetsVisiveis(targets: TargetVtt[], ids: ReadonlySet<string>, agora=Date.now()): TargetVtt[] {
  return targets.filter(t => ids.has(t.tokenId) && Date.parse(t.expiresAt)>agora);
}
