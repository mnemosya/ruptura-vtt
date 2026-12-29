"use client";

/**
 * `/ficha` aberta direto: a ficha é a página inteira, com o mesmo tema
 * e as mesmas folhas da mesa, para a aba ser a mesma ficha de lá.
 */

import type { ReactNode } from "react";
import { ConsoleCloseProvider } from "@/features/ficha/console/ConsoleCloseContext";
import { useTemaVtt } from "@/features/vtt/tema/useTemaVtt";
import "@/features/vtt/vtt.css";
import "@/features/vtt/painel/painel.css";
import "@/features/vtt/tema/tema-forja.css";
import "@/features/vtt/combate/combate.css";

export function FichaEmPagina({ children }: { children: ReactNode }) {
  useTemaVtt();
  return <ConsoleCloseProvider pagina>{children}</ConsoleCloseProvider>;
}
