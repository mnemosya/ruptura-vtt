/**
 * Rota REAL da ficha: /ficha?campaignId&characterId. É para onde o
 * fluxo de convite real (/join/[token]), o assistente de criação e a
 * página Personagens levam.
 *
 * Fase 1: caminho mínimo — resolve por campaignId+characterId,
 * autorizado inteiramente pela RLS de `characters` (ver
 * src/lib/character/storage.ts `getCharacterForCampaign`).
 *
 * A ficha ocupa a página inteira, sem barra no topo: a troca de
 * personagem vive na barra do Console (`TrocarPersonagem`).
 *
 * O conteúdo em si vive em `FichaPageContent.tsx` — reusado também
 * pela rota interceptada em `app/mesas/@modal/(...)ficha/page.tsx`
 * (modal do Console sobre a página de Personagens), para as duas
 * entradas nunca duplicarem a lógica de carregamento.
 */

import type { Metadata } from "next";
import { getCharacter } from "@/lib/character/storage";
import { FichaEmPagina } from "@/features/ficha/FichaEmPagina";
import { FichaPageContent, type FichaPageContentParams } from "@/features/ficha/FichaPageContent";
import { seguirSem } from "@/lib/logger";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<FichaPageContentParams>;
}

/** A guia leva o nome do personagem; sem acesso a ele, fica o título padrão. */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { characterId } = await searchParams;
  const personagem = characterId ? await getCharacter(characterId).catch(seguirSem("page.getCharacter", null)) : null;
  return personagem?.name ? { title: personagem.name } : {};
}

export default function FichaPage({ searchParams }: PageProps) {
  return (
    <FichaEmPagina>
      <FichaPageContent searchParams={searchParams} comTroca />
    </FichaEmPagina>
  );
}
