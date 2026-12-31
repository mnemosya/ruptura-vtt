"use client";

/** O que alguém carrega além das condições, como aparece no cartão e em cima do token. */

import { Crosshair, Dices, Flame, Ghost, HandGrab, ShieldHalf, Shuffle, Timer, type LucideIcon } from "lucide-react";
import type { EstadoDoCorpo, Marca } from "./estado";
import type { ComandoCombate } from "./modelo";

export type TipoDeEtiqueta = "preparado" | "defensiva" | "ofensiva" | "agarrando" | "oculto" | "mira" | "finta" | "marca";
export interface Etiqueta { id: string; tipo: TipoDeEtiqueta; nome: string; sobre: string | null; /** O que desfaz; `null` = só mostra. */ tira: ComandoCombate | null }

const ICONE: Record<TipoDeEtiqueta, LucideIcon> = { preparado: Timer, defensiva: ShieldHalf, ofensiva: Flame, agarrando: HandGrab, oculto: Ghost, mira: Crosshair, finta: Shuffle, marca: Dices };
export function IconeDaEtiqueta({ e, tam, traco = 2 }: { e: Pick<Etiqueta, "tipo">; tam: number; traco?: number }) {
  const Icone = ICONE[e.tipo];
  return <Icone size={tam} strokeWidth={traco} aria-hidden="true" />;
}

const daMarca = (m: Marca): TipoDeEtiqueta => (m.nome === "Mira" ? "mira" : m.nome === "Finta" ? "finta" : "marca");
const comSinal = (n: number) => (n < 0 ? `–${-n}` : `+${n}`);
/** `nomeDe`: como a mesa chama cada um; quem não está à vista fica sem nome. */
export function etiquetasDe(id: string, e: EstadoDoCorpo, rodada: number, nomeDe: (id: string) => string | null): Etiqueta[] {
  const alvo = e.agarra ? nomeDe(e.agarra) : null, deQuem = e.oculto.map(nomeDe).filter((n): n is string => !!n);
  return [
    ...(e.preparado !== null ? [{ id: "preparado", tipo: "preparado" as const, nome: "Turno preparado", sobre: `${e.preparado} PA guardados`, tira: { t: "preparar" as const, id, pa: 0 } }] : []),
    // Encerrar a Postura também custa 1 PA: isso é do cartão de ação.
    ...(e.postura ? [{ id: "postura", tipo: e.postura, nome: `Postura ${e.postura}`, sobre: e.postura === "defensiva" ? "+1 para defender, –1 para atacar" : "+1 para atacar, –1 para defender", tira: null }] : []),
    ...(e.agarra ? [{ id: "agarrando", tipo: "agarrando" as const, nome: alvo ? `Agarrando ${alvo}` : "Agarrando", sobre: null, tira: { t: "mudarEstado" as const, id, mudar: { agarra: null } } }] : []),
    ...(e.oculto.length ? [{ id: "oculto", tipo: "oculto" as const, nome: "Oculto", sobre: deQuem.length ? `De ${deQuem.join(", ")}` : null, tira: { t: "mudarEstado" as const, id, mudar: { oculto: [] } } }] : []),
    ...e.marcas.filter((m) => m.ate >= rodada).map((m): Etiqueta => {
      const contra = m.contra ? nomeDe(m.contra) : null;
      return { id: m.id, tipo: daMarca(m), nome: `${m.nome}${m.valor ? ` ${comSinal(m.valor)}` : ""}`, sobre: contra ? `Contra ${contra}` : null, tira: { t: "tirarMarca", id, marcaId: m.id } };
    }),
  ];
}
