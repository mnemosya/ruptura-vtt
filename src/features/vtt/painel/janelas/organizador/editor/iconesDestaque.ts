/**
 * Os ícones que um Destaque pode ter: poucos, um para cada uso nas páginas
 * da campanha. O editor desenha pelo CSS (`data-icone`, em editor.css); a
 * leitura no Arquivo usa `Icone`. Ícone novo entra nos dois.
 */
import { Fingerprint, Hourglass, Lightbulb, Lock, Scale, Skull, Target, TriangleAlert, type LucideIcon } from "lucide-react";

export const ICONES_DESTAQUE: { id: string; nome: string; Icone: LucideIcon; emoji: string }[] = [
  { id: "aviso", nome: "Aviso", Icone: TriangleAlert, emoji: "⚠️" },
  { id: "regra", nome: "Regra", Icone: Scale, emoji: "⚖️" },
  { id: "ideia", nome: "Ideia", Icone: Lightbulb, emoji: "💡" },
  { id: "objetivo", nome: "Objetivo", Icone: Target, emoji: "🎯" },
  { id: "pista", nome: "Pista", Icone: Fingerprint, emoji: "🔎" },
  { id: "segredo", nome: "Segredo", Icone: Lock, emoji: "🔒" },
  { id: "prazo", nome: "Prazo", Icone: Hourglass, emoji: "⏳" },
  { id: "perigo", nome: "Perigo", Icone: Skull, emoji: "💀" },
];
/** O ícone pedido, ou Aviso (páginas antigas não guardam nenhum). */
export const iconeDestaque = (id: unknown) => ICONES_DESTAQUE.find((i) => i.id === id) ?? ICONES_DESTAQUE[0];
