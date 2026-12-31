"use client";

import { Pause } from "lucide-react";
import { Aviso } from "@/components/ui/Aviso";

/**
 * "Pausar a mesa sem o narrador": o aviso que o jogador vê enquanto a
 * pausa vale. É um estado que continua, então leva título e não tem X;
 * sai sozinho quando o narrador volta.
 */
export function AvisoDePausa() {
  return (
    <Aviso tom="atencao" rotulo="Mesa pausada" icone={<Pause aria-hidden="true" />} testId="vtt-aviso-pausa">
      O narrador saiu. A mesa volta quando ele entrar.
    </Aviso>
  );
}
