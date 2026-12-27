"use client";

/**
 * Despacho de UMA entrada do feed para o card certo.
 *
 * É um `switch` sobre a união discriminada de `contratos.ts` — e o
 * TypeScript garante exaustividade: um `kind` novo sem card quebra o
 * build em vez de cair silenciosamente num render genérico. Não existe
 * `GenericLogCard`, de propósito.
 */

import { Lock, ShieldAlert } from "lucide-react";
import { ChatMessageEntry } from "./ChatMessageEntry";
import { RollCard } from "./RollCard";
import { ClassAbilityCard } from "./ClassAbilityCard";
import { ContentReferenceCard, ContentUseCard } from "./ContentReferenceCard";
import { AttackWorkflowCard } from "./AttackWorkflowCard";
import { SpellCastWorkflowCard } from "./SpellCastWorkflowCard";
import { CombatDivider, EffectApplicationCard, PendingCheckCard, TurnResolutionCard } from "./CombatCards";
import { CollapseCard, OverloadCard, RestCard, RuptureCard } from "./EstadoCards";
import { MarcadorCard } from "./MarcadorCard";
import { ehContinuacao, rotuloVisibilidade, type CartaoFeed } from "./contratos";

function horaCurta(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/** Selo de visibilidade reutilizado por todos os cards mecânicos. */
function Visibilidade({ cartao, papel }: { cartao: CartaoFeed; papel: "narrator" | "player" }) {
  const rotulo = rotuloVisibilidade(cartao.visibilidade, papel);
  if (!rotulo) return null;
  return (
    <span className="pn-msg-selo" data-acento={cartao.visibilidade === "gm" ? "am" : "neutro"} data-testid="painel-feed-selo-visibilidade">
      {cartao.visibilidade === "gm" ? <ShieldAlert size={9} aria-hidden="true" /> : <Lock size={9} aria-hidden="true" />}
      {rotulo}
    </span>
  );
}

export interface AcoesFeed {
  /** Aplicação de dano de um ataque — server-side e idempotente. */
  onAplicarDano: (cartaoId: string) => void;
  aplicandoId: string | null;
  /** Ataques cujo dano está entrando sozinho agora. */
  avancandoIds?: ReadonlySet<string>;
  errosPorCartao: Record<string, string>;
  podeAplicarDano: boolean;
  onAbrirBandeja?: () => void;
  /** Ataque contestado — defesa (quem controla o alvo ou o narrador) e região (quem atacou). */
  onDefender?: (cartaoId: string, escolha: import("./AttackWorkflowCard").EscolhaDefesa, cartao: import("./contratos").CartaoAtaque, forca?: number) => void;
  onEscolherRegiao?: (cartao: import("./contratos").CartaoAtaque, regiao: string, forca: number) => void;
  /** Narrador: prévia do "Aplicar dano". */
  onPreverDano?: (cartaoId: string) => Promise<import("./AttackWorkflowCard").PreviaDanoCartao | null>;
  /** Personagens que esta conta controla — decide quem vê cada passo. */
  meusPersonagens?: readonly string[];
  ehNarrador?: boolean;
  /** Narrador: devolver o dano aplicado, ou aplicá-lo de novo. */
  onDesfazerDano?: (cartao: import("./contratos").CartaoAtaque) => void;
  /** Decisão de classe dentro do ataque (a vez de quem reage, ou Marcar Ponto Fraco). */
  montarDecisao?: (cartao: import("./contratos").CartaoAtaque) => React.ReactNode;
  montarHabilidades?: (cartao: CartaoFeed) => React.ReactNode;
  /** Troca pelo Dado de Sobrecarga num card de rolagem. */
  onUsarSobrecarga?: (cartaoId: string) => void;
  onDesfazerSobrecarga?: (cartaoId: string) => void;
}

export function EntradaFeed({
  cartao,
  anterior,
  papel,
  meuId,
  expandidos,
  onAlternar,
  acoes,
  pendente,
}: {
  cartao: CartaoFeed;
  anterior: CartaoFeed | undefined;
  papel: "narrator" | "player";
  /** Conta que está vendo o feed — a mensagem dela vira balão à direita. */
  meuId?: string | null;
  expandidos: ReadonlySet<string>;
  onAlternar: (id: string) => void;
  acoes: AcoesFeed;
  pendente?: boolean;
}) {
  const hora = horaCurta(cartao.criadoEm);
  const expandido = expandidos.has(cartao.id);
  const alternar = () => onAlternar(cartao.id);
  const vis = <Visibilidade cartao={cartao} papel={papel} />;

  switch (cartao.kind) {
    case "mensagem":
      return (
        <ChatMessageEntry
          cartao={cartao}
          papel={papel}
          hora={hora}
          continuacao={ehContinuacao(cartao, anterior)}
          propria={!!meuId && cartao.autoria.userId === meuId}
          pendente={pendente}
        />
      );
    case "rolagem":
      // Sem `expandido`/`alternar`: nenhum dos dois desenhos de
      // rolagem tem gaveta — dados e modificadores ficam à mostra.
      return (
        <RollCard cartao={cartao} hora={hora} visibilidade={vis} habilidade={acoes.montarHabilidades?.(cartao)}
          sobrecarga={acoes.onUsarSobrecarga && acoes.onDesfazerSobrecarga ? {
            pode: !!cartao.autoria.characterId && (!!acoes.ehNarrador || !!acoes.meusPersonagens?.includes(cartao.autoria.characterId)),
            ocupado: false,
            erro: acoes.errosPorCartao[cartao.id] ?? null,
            onUsar: () => acoes.onUsarSobrecarga!(cartao.id),
            onDesfazer: () => acoes.onDesfazerSobrecarga!(cartao.id),
          } : undefined} />
      );
    case "referencia":
      return <ContentReferenceCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "uso":
      return <ContentUseCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "habilidade":
      return <ClassAbilityCard cartao={cartao} hora={hora} visibilidade={vis} />;
    case "ataque":
      return (
        <AttackWorkflowCard
          cartao={cartao}
          hora={hora}
          expandido={expandido}
          onAlternar={alternar}
          visibilidade={vis}
          podeAplicar={acoes.podeAplicarDano}
          aplicando={acoes.aplicandoId === cartao.id || !!acoes.avancandoIds?.has(cartao.id)}
          erro={acoes.errosPorCartao[cartao.id] ?? null}
          onAplicarDano={() => acoes.onAplicarDano(cartao.id)}
          onDesfazerDano={acoes.onDesfazerDano ? () => acoes.onDesfazerDano!(cartao) : undefined}
          decisao={acoes.montarDecisao?.(cartao)}
          habilidade={acoes.montarHabilidades?.(cartao)}
          podeDefender={!cartao.naMesa && (!!acoes.ehNarrador || (!!cartao.alvoCharacterId && !!acoes.meusPersonagens?.includes(cartao.alvoCharacterId)))}
          podeInformarDefesa={!cartao.naMesa && !!acoes.ehNarrador}
          ehNarrador={!!acoes.ehNarrador}
          podeEscolherRegiao={!cartao.naMesa && (!!acoes.ehNarrador || (!!cartao.atacanteCharacterId && !!acoes.meusPersonagens?.includes(cartao.atacanteCharacterId)))}
          onDefender={(escolha, forca) => acoes.onDefender?.(cartao.id, escolha, cartao, forca)}
          onEscolherRegiao={(regiao, forca) => acoes.onEscolherRegiao?.(cartao, regiao, forca)}
          onPreverDano={acoes.onPreverDano ? () => acoes.onPreverDano!(cartao.id) : undefined}
        />
      );
    case "magia":
      return <SpellCastWorkflowCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "efeito":
      return <EffectApplicationCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "colapso":
      return <CollapseCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "sobrecarga":
      return <OverloadCard cartao={cartao} hora={hora} visibilidade={vis} />;
    case "descanso":
      return <RestCard cartao={cartao} hora={hora} visibilidade={vis} />;
    case "ruptura":
      return <RuptureCard cartao={cartao} hora={hora} visibilidade={vis} />;
    case "resolucao":
      return <TurnResolutionCard cartao={cartao} hora={hora} expandido={expandido} onAlternar={alternar} visibilidade={vis} />;
    case "divisor":
      return <CombatDivider cartao={cartao} />;
    case "pendencia":
      return <PendingCheckCard cartao={cartao} hora={hora} visibilidade={vis} onRolar={acoes.onAbrirBandeja} />;
    case "marcador":
      return <MarcadorCard cartao={cartao} hora={hora} visibilidade={vis} />;
  }
}
