/** Do que se clica na ficha para o que a mesa faz: a mesma tela do combate, já na escolha. */

import type { PedidoDaFicha } from "@/features/vtt/dominio/targets";

const FORMAS = { andar: "andar", correr: "correr", manobrar: "manobrar", saltar_horizontal: "saltar", saltar_vertical: "saltar" } as const;
const PROVAS = ["agarrar", "estrangular", "derrubar", "empurrar", "desarmar", "fintar", "mirar", "escapar"] as const;

/**
 * A ação da aba Ações, como a mesa a conhece. `null`: só a ficha faz (as
 * defesas, que respondem a um ataque, e as cenas de investigação e Trama).
 * Atacar não passa por aqui: quem sabe a arma é a aba.
 */
export function pedidoDaAcao(slug: string, { opcao, pericia, pa }: { opcao: string | null; pericia: string | null; pa: number }): PedidoDaFicha | null {
  const prova = PROVAS.find((x) => x === slug);
  if (prova) return { faz: "prova", acao: prova, pericia: pericia ?? undefined };
  if (slug === "deslocar") return { faz: "mover", forma: FORMAS[opcao as keyof typeof FORMAS] ?? "andar" };
  if (slug === "esconder_se") return { faz: "mover", forma: "esconder" };
  if (slug === "postura_defensiva" || slug === "postura_ofensiva") return { faz: "postura", qual: slug === "postura_defensiva" ? "defensiva" : "ofensiva" };
  if (slug === "recarregar") return { faz: "parte", parte: "recarregar" };
  if (slug === "sacar_guardar_trocar") return { faz: "parte", parte: "sacar" };
  if (slug === "preparar_turno") return { faz: "parte", parte: "preparar", pa };
  if (slug === "usar_pericia") return { faz: "parte", parte: "pericia", pericia: pericia ?? undefined };
  if (slug === "levantar") return { faz: "levantar" };
  if (slug === "interagir") return { faz: "interagir" };
  return null;
}

/** A mesa, vista da ficha: se faz isto agora, e fazer. Fora dela, sempre `false`. */
export interface NaMesa { pode: (x: PedidoDaFicha) => boolean; fazer: (x: PedidoDaFicha) => boolean }
export const SEM_MESA: NaMesa = { pode: () => false, fazer: () => false };
