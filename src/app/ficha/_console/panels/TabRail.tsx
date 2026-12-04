"use client";

/**
 * Trilho vertical de abas — colado à borda direita da área principal.
 * Só ícones; o nome completo aparece como hint ao lado esquerdo do
 * ícone, no hover ou no foco por teclado, com um pequeno atraso (evita
 * flicker ao passar o mouse de raspão).
 *
 * Divisores separam Personagem e Classe das demais abas.
 * O modo Painel saiu — o Console é sempre "Foco" (uma aba por vez,
 * com Personagem como aba própria), então não há mais grupo de modos.
 *
 * Todas as abas, Personagem inclusive, usam a mesma peça
 * (`.rc-tabrail-btn`) — um tema só de selecionada.
 */

import { ABAS, ICONES_CLASSE, PersonagemIcon, type ConsoleTabDef, type AbaId } from "../tabs";
import { Fragment } from "react";
import { useFichaCompacta } from "../useFichaCompacta";

const NOMES_CLASSE: Readonly<Record<string, string | undefined>> = {
  ancora: "Âncora",
  cacador: "Caçador",
  combatente: "Combatente",
  face: "Face",
  infiltrador: "Infiltrador",
  tecnico: "Técnico",
  vanguarda: "Vanguarda",
};

function TabBotao({
  selecionada,
  label,
  onClick,
  id,
  className = "",
  Icon,
  alerta = false,
}: {
  selecionada: boolean;
  label: string;
  onClick: () => void;
  id: AbaId;
  className?: string;
  Icon: ConsoleTabDef["Icon"];
  /** Ponto laranja: algo espera o jogador nesta aba (ex.: Ruptura pronta). */
  alerta?: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selecionada}
      aria-label={label}
      className={`rc-tabrail-btn ${className}`.trim()}
      onClick={onClick}
      data-aba={id}
      data-testid={`console-tab-${id}`}
    >
      <Icon size={18} aria-hidden="true" />
      {alerta && <span className="rc-tabrail-alerta" aria-hidden="true" />}
      <span className="rc-tabrail-hint" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

export function TabRail({
  aba,
  onChangeAba,
  temClasse = false,
  classeId,
  alertas,
}: {
  aba: AbaId;
  onChangeAba: (id: AbaId) => void;
  temClasse?: boolean;
  /** Slug da classe usada no símbolo e na dica da aba Classe. */
  classeId?: string;
  alertas?: Partial<Record<AbaId, boolean>>;
}) {
  // Na ficha compacta (celular) o trilho vira a barra de abas embaixo.
  const compacta = useFichaCompacta();
  return (
    <nav className="rc-tabrail" role="tablist" aria-label="Seções do console" aria-orientation={compacta ? "horizontal" : "vertical"}>
      <div className="rc-tabrail-group">
        <TabBotao
          selecionada={aba === "personagem"}
          label="Personagem"
          onClick={() => onChangeAba("personagem")}
          id="personagem"
          Icon={PersonagemIcon}
        />
      </div>
      <div className="rc-tabrail-divider" aria-hidden="true" />

      <div className="rc-tabrail-group">
        {ABAS.filter(({ id }) => id !== "classe" || temClasse).map(({ id, label, Icon: IconAba }) => {
          const slug = id === "classe" ? classeId : undefined;
          const nome = slug ? NOMES_CLASSE[slug] : undefined;
          const titulo = nome ? `${label}: ${nome}` : label;
          const Icon = slug ? ICONES_CLASSE[slug] ?? IconAba : IconAba;
          return (
            <Fragment key={id}>
              {id === "classe" && <div className="rc-tabrail-divider" aria-hidden="true" />}
              <TabBotao
              selecionada={aba === id}
              label={alertas?.[id] ? `${titulo} · pendente` : titulo}
              alerta={!!alertas?.[id]}
              onClick={() => onChangeAba(id)}
              id={id}
              Icon={Icon}
              />
            </Fragment>
          );
        })}
      </div>

    </nav>
  );
}
