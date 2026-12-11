"use client";

/**
 * A barra de abas do painel — horizontal no topo nos dois estados.
 *
 * São os MESMOS elementos nos dois estados (só o flex e o `order`
 * mudam via CSS), então nem a aba ativa nem o foco se perdem ao
 * recolher/reabrir.
 *
 * Semântica de `tablist` do WAI-ARIA, de verdade:
 *   · `role="tablist"` no `<nav>`, `role="tab"` em cada botão,
 *     `aria-selected` e `aria-controls` apontando pro `role="tabpanel"`
 *     correspondente (renderizado por `PainelVtt`);
 *   · TABINDEX ROVING — só a aba selecionada é alcançável por Tab; as
 *     outras têm `tabIndex={-1}` e se alcançam pelas SETAS, que é o
 *     comportamento que um leitor de tela espera de um tablist (uma
 *     parada de Tab pro grupo inteiro, não cinco);
 *   · setas com wrap, Home/End nas pontas (`proximaAbaPorSeta`).
 *
 * O contador é o número REAL de cada aba (não lidos do Chat,
 * participantes online, itens do bando…) — `null` quando a aba não tem
 * o que contar, ou quando o número seria enganoso (presença
 * indisponível). Nunca um badge fixo.
 */

import { useRef } from "react";
import { Archive, ChevronLeft, ChevronRight, Tent, MessageSquare, UsersRound, Users, BookText, Images } from "lucide-react";
import { ABAS_ORDEM, ROTULO_ABA, proximaAbaPorSeta, type AbaId } from "./tipos";

const ICONE: Record<AbaId, typeof MessageSquare> = {
  chat: MessageSquare,
  personagens: Users,
  participantes: UsersRound,
  bando: Tent,
  compendio: BookText,
  imagens: Images,
  arquivo: Archive,
};
const ICONES_TRILHA = new Set<AbaId>(["chat", "personagens", "bando", "compendio", "imagens", "arquivo"]);

export function PainelAbas({
  abaAtiva,
  aberto,
  onSelecionar,
  onRecolher,
  onExpandir,
  idPainelDe,
  abas = ABAS_ORDEM,
  contagem,
}: {
  abaAtiva: AbaId;
  aberto: boolean;
  onSelecionar: (aba: AbaId) => void;
  onRecolher: () => void;
  /** Reabre o painel na aba em que ele parou — sem trocar de seção. */
  onExpandir: () => void;
  /** `id` do `tabpanel` de cada aba — o alvo do `aria-controls`. */
  idPainelDe: (aba: AbaId) => string;
  /** Abas desta conta (o jogador tem também o Arquivo). */
  abas?: readonly AbaId[];
  /** Selo por aba: itens novos do Arquivo. */
  contagem?: Partial<Record<AbaId, number>>;
}) {
  const refs = useRef(new Map<AbaId, HTMLButtonElement | null>());

  function aoTeclar(e: React.KeyboardEvent<HTMLElement>) {
    const proxima = proximaAbaPorSeta(abaAtiva, e.key, abas);
    if (!proxima) return;
    e.preventDefault();
    onSelecionar(proxima);
    // Move o foco junto — sem isto a seta trocaria a aba visível mas
    // deixaria o foco do teclado para trás.
    refs.current.get(proxima)?.focus();
  }

  return (
    <nav className="rv-painel-abas" role="tablist" aria-label="Seções do painel" aria-orientation="horizontal" onKeyDown={aoTeclar}>
      {/* O PAR DO "RECOLHER", no topo da faixa vertical. Reabrir só
          acontecia clicando numa ABA — o que funciona, mas obriga a
          ESCOLHER uma seção para executar uma ação que não é sobre
          seção nenhuma: quem quer o painel de volta como estava não
          quer decidir nada. Este botão devolve exatamente onde parou.
          Fica no topo porque é o primeiro lugar onde o olho encosta na
          faixa, e porque o "recolher" mora no fim da fileira aberta —
          o gesto de ida e o de volta em pontas opostas. */}
      {!aberto && (
        <button
          type="button"
          className="rv-aba rv-aba--expandir"
          onClick={onExpandir}
          aria-label={`Expandir painel em ${ROTULO_ABA[abaAtiva]}`}
          aria-expanded={false}
          data-testid="painel-expandir"
        >
          <ChevronLeft size={17} strokeWidth={3} aria-hidden="true" />
          <span className="rv-dica">Expandir painel</span>
        </button>
      )}
      {/* A MESMA DIVISÓRIA DO TRILHO DE FERRAMENTAS (`.rv-ferr-sep`): as
          duas faixas são a mesma coisa em lados opostos da tela, e
          separar grupos com dois traços diferentes seria inventar uma
          distinção que não existe. Ela separa o que ABRE o painel do
          que escolhe a SEÇÃO — dois tipos de decisão. Só no recolhido:
          deitada, a fileira não tem esse primeiro grupo. */}
      {!aberto && <span className="rv-aba-sep" aria-hidden="true" />}
      {abas.map((id) => {
        const Icone = ICONE[id];
        const ativa = aberto && abaAtiva === id;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current.set(id, el);
            }}
            type="button"
            role="tab"
            id={`rv-aba-${id}`}
            className="rv-aba"
            aria-selected={ativa}
            aria-controls={idPainelDe(id)}
            tabIndex={abaAtiva === id ? 0 : -1}
            aria-label={contagem?.[id] ? `${ROTULO_ABA[id]}, ${contagem[id]} novos` : ROTULO_ABA[id]}
            onClick={() => onSelecionar(id)}
            data-testid={`painel-aba-${id}`}
          >
            {ICONES_TRILHA.has(id)
              ? <span className="rv-aba-icone-design" aria-hidden="true" style={{ maskImage: `url(/vtt/trilha-compacta/aba-${id}.svg)`, WebkitMaskImage: `url(/vtt/trilha-compacta/aba-${id}.svg)` }} />
              : <Icone size={17} strokeWidth={1.6} aria-hidden="true" />}
            <span className="rv-aba-rotulo" aria-hidden="true">{ROTULO_ABA[id]}</span>
            {contagem?.[id] ? <span className="rv-aba-novos" aria-hidden="true" data-testid={`painel-aba-${id}-novos`}>{contagem[id]}</span> : null}
            <span className="rv-dica">{ROTULO_ABA[id]}</span>
          </button>
        );
      })}
      <span className="rv-aba-fim" />
      {aberto && (
        <button
          type="button"
          className="rv-aba rv-aba--recolher"
          onClick={onRecolher}
          aria-label="Recolher painel"
          data-testid="painel-recolher"
        >
          <ChevronRight size={17} strokeWidth={3} aria-hidden="true" />
          <span className="rv-dica">Recolher painel</span>
        </button>
      )}
    </nav>
  );
}
