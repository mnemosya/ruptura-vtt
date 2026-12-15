import type { ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import { FilledIcon, type FilledIconName } from "@/components/icons/FilledIcon";

type IconeConsole = ComponentType<LucideProps>;

function iconeMercado(icon: FilledIconName) {
  return function IconeMercado(props: LucideProps) {
    return <FilledIcon icon={icon} {...props} />;
  };
}

function iconeMesa(arquivo: string) {
  const mascara = `url(/vtt/trilha-compacta/${arquivo}.svg) center / contain no-repeat`;
  return function IconeMesa({ size = 24, color = "currentColor", style, ...props }: LucideProps) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
        style={{ mask: mascara, WebkitMask: mascara, ...style }} {...props}>
        <rect width="24" height="24" fill={color} />
      </svg>
    );
  };
}

export type AbaId = "personagem" | "equipamentos" | "mochila" | "magias" | "escalpos" | "caracteristicas" | "classe" | "acoes" | "ruptura";

export interface ConsoleTabDef {
  id: AbaId;
  label: string;
  Icon: IconeConsole;
}

export const PersonagemIcon = iconeMesa("aba-personagens");
const EscudoIcon = iconeMercado("shield");

export function MagiasIcon({ size = 24, color = "currentColor", ...props }: LucideProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill={color} aria-hidden="true" focusable="false" {...props}>
      <path d="m54.688 95.312 6.25-4.6875 6.25 4.6875v-12.5h-12.5z" />
      <path d="m17.188 81.25v1.5625c0 2.0703 0.82422 4.0586 2.2891 5.5234 1.4648 1.4648 3.4531 2.2891 5.5234 2.2891h27.344v-7.8125h-24.219c-0.86328 0-1.5625-0.69922-1.5625-1.5625s0.69922-1.5625 1.5625-1.5625h45.312c0.86328 0 1.5625 0.69922 1.5625 1.5625s-0.69922 1.5625-1.5625 1.5625h-3.9062v7.8125h13.281v-17.188h-57.812c-2.0703 0-4.0586 0.82422-5.5234 2.2891-1.4648 1.4648-2.2891 3.4531-2.2891 5.5234z" />
      <path d="m17.188 74.781c1.9219-2.3359 4.7891-3.6875 7.8125-3.6875v-66.406c-4.3125 0-7.8125 3.5-7.8125 7.8125z" />
      <path d="m37.5 60.156h37.5v-46.875h-37.5zm15.844-27.125 2.9062-7.25 2.9062 7.25h7.25l-5.0781 4.9375 2.0312 8.125-7.1094-4.0625-7.1094 4.0625 2.0312-8.125-5.0781-4.9375z" />
      <path d="m81.25 4.6875h-53.125v66.406h54.688v-64.844c-0.003906-0.86328-0.69922-1.5586-1.5625-1.5625zm-3.125 57.031c-0.003906 0.86328-0.69922 1.5586-1.5625 1.5625h-40.625c-0.86328-0.003906-1.5586-0.69922-1.5625-1.5625v-50c0.003906-0.86328 0.69922-1.5586 1.5625-1.5625h40.625c0.86328 0.003906 1.5586 0.69922 1.5625 1.5625z" />
    </svg>
  );
}

export function EscalposIcon({ size = 24, color = "currentColor", ...props }: LucideProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true" focusable="false" {...props}>
      <path fillRule="evenodd" d="M8.1 1H17.4Q18.1 1 18.7 1.5L22 4.3 Q23 5.1 22 6.1L16.5 10.8 Q15.8 11.5 14.7 11.5H9.8 Q8.6 11.5 7.7 10.7L6.6 9.8 Q5.8 9.2 4.6 9.2H2.2 Q.4 9.2 1.5 7.5L6.3 1.9 Q7.1 1 8.1 1Z M17.4 6.9 A1.25 1.25 0 1 0 17.4 4.4 A1.25 1.25 0 1 0 17.4 6.9Z" />
      <path d="M21.6 8.6L22.6 9.7 Q23.5 10.6 22.5 11.5L16.7 17.1 Q16 17.8 14.8 17.8H9.4 Q8.2 17.8 7.3 16.9L5.9 15.5 Q5.3 14.9 4.3 14.9H2.5 A1.9 1.9 0 0 1 2.5 11.1H4.7 Q5.9 11.1 7 12L8.2 13 Q9 13.7 10 13.7H15.1 Q16.1 13.7 16.8 13Z" />
      <path d="M21.6 15.2L22.6 16.3 Q23.5 17.2 22.5 18.1L17.8 22.4 Q17.1 23 16 23H7.8 Q6.7 23 5.8 22.3L1.9 19.2 Q.1 17.7 2 16.5 Q2.5 16.2 3.2 16.2H4.5 Q5.6 16.2 6.3 17L8.1 18.6 Q8.9 19.3 10 19.3H15.2 Q16.4 19.3 17.3 18.5Z" />
    </svg>
  );
}

export function AcoesIcon({ size = 24, color = "currentColor", ...props }: LucideProps) {
  return (
    <svg width={size} height={size} viewBox="0 -0.6 21.2 21.2" fill={color} aria-hidden="true" focusable="false" {...props}>
      <path d="M3 4.5C3 4.09 3.47 3.86 3.79 4.12L10.79 9.62C11.07 9.84 11.07 10.16 10.79 10.38L3.79 15.88C3.47 16.14 3 15.91 3 15.5V12.61L6.93 10L3 7.39V4.5Z" />
      <path d="M10.2 4.5C10.2 4.09 10.67 3.86 10.99 4.12L17.99 9.62C18.27 9.84 18.27 10.16 17.99 10.38L10.99 15.88C10.67 16.14 10.2 15.91 10.2 15.5V12.61L14.13 10L10.2 7.39V4.5Z" />
    </svg>
  );
}

export const MochilaIcon = iconeMercado("backpack");

export const ABAS: ConsoleTabDef[] = [
  { id: "equipamentos", label: "Equipamentos", Icon: iconeMercado("armor") },
  { id: "mochila", label: "Inventário", Icon: MochilaIcon },
  { id: "escalpos", label: "Escalpos", Icon: EscalposIcon },
  { id: "magias", label: "Magias", Icon: MagiasIcon },
  { id: "acoes", label: "Ações", Icon: AcoesIcon },
  { id: "ruptura", label: "Rupturas", Icon: iconeMercado("rupturas-2-cartas") },
  { id: "caracteristicas", label: "Identidade", Icon: iconeMercado("noun_id_7920951") },
  { id: "classe", label: "Classe", Icon: EscudoIcon },
];

/** Emblemas compartilhados pela barra, pelo painel e pelo Códex. */
export const ICONES_CLASSE: Record<string, IconeConsole> = {
  ancora: iconeMercado("noun_Anchor_8188130"),
  cacador: iconeMercado("bow"),
  combatente: iconeMesa("rodadas"),
  face: iconeMesa("aba-chat"),
  infiltrador: iconeMesa("camada-narrador-oculta"),
  tecnico: iconeMercado("noun_Tool_8303078"),
  vanguarda: EscudoIcon,
};
