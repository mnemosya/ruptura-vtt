"use client";

/**
 * Trilho vertical de abas — colado à borda direita da área principal.
 * Só ícones; o nome completo aparece como hint ao lado esquerdo do
 * ícone, no hover ou no foco por teclado, com um pequeno atraso (evita
 * flicker ao passar o mouse de raspão).
 *
 * Um divisor separa Personagem, Classe e Ações das demais abas.
 * O modo Painel saiu — o Console é sempre "Foco" (uma aba por vez,
 * com Personagem como aba própria), então não há mais grupo de modos.
 *
 * Todas as abas, Personagem inclusive, usam a mesma peça
 * (`.rc-tabrail-btn`) — um tema só de selecionada.
 */

import { ABAS, ICONES_CLASSE, PersonagemIcon, type ConsoleTabDef, type AbaId } from "../tabs";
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
  classe,
}: {
  selecionada: boolean;
  label: string;
  onClick: () => void;
  id: AbaId;
  className?: string;
  Icon: ConsoleTabDef["Icon"];
  /** Ponto laranja: algo espera o jogador nesta aba (ex.: Ruptura pronta). */
  alerta?: boolean;
  /** Só na aba Classe: o tamanho do emblema muda de um para outro. */
  classe?: string;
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
      data-classe={classe}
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
  const acoes = ABAS.find(({ id }) => id === "acoes");
  const classe = ABAS.find(({ id }) => id === "classe");
  const nomeClasse = classeId ? NOMES_CLASSE[classeId] : undefined;
  const tituloClasse = nomeClasse ? `Classe: ${nomeClasse}` : "Classe";
  const IconeClasse = classeId ? ICONES_CLASSE[classeId] ?? classe?.Icon : classe?.Icon;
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
        {temClasse && classe && IconeClasse && <TabBotao
          selecionada={aba === classe.id}
          label={alertas?.[classe.id] ? `${tituloClasse} · pendente` : tituloClasse}
          alerta={!!alertas?.[classe.id]}
          onClick={() => onChangeAba(classe.id)}
          id={classe.id}
          classe={classeId}
          Icon={IconeClasse}
        />}
        {acoes && <TabBotao
          selecionada={aba === acoes.id}
          label={alertas?.[acoes.id] ? `${acoes.label} · pendente` : acoes.label}
          alerta={!!alertas?.[acoes.id]}
          onClick={() => onChangeAba(acoes.id)}
          id={acoes.id}
          Icon={acoes.Icon}
        />}
      </div>
      <div className="rc-tabrail-divider" aria-hidden="true" />

      <div className="rc-tabrail-group">
        {ABAS.filter(({ id }) => id !== "acoes" && id !== "classe").map(({ id, label, Icon }) => (
              <TabBotao
              key={id}
              selecionada={aba === id}
              label={alertas?.[id] ? `${label} · pendente` : label}
              alerta={!!alertas?.[id]}
              onClick={() => onChangeAba(id)}
              id={id}
              Icon={Icon}
              />
        ))}
      </div>

    </nav>
  );
}
