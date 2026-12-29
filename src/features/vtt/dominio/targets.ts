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
