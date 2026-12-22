/**
 * Conteúdo da rota real da ficha (/ficha?campaignId&characterId) —
 * extraído de `page.tsx` para ser reutilizado por DOIS pontos de
 * entrada:
 *
 *   1. `app/ficha/page.tsx` — navegação direta/link compartilhado,
 *      página cheia, como sempre foi.
 *   2. `app/mesas/@modal/(...)ficha/page.tsx` — rota INTERCEPTADA: ao
 *      clicar num personagem a partir de Personagens (`/mesas/
 *      personagens` ou `/mesas/[campaignId]/personagens`), o Next
 *      renderiza este MESMO conteúdo num slot `@modal` sobre a página
 *      de Personagens, que continua montada por baixo — a navegação
 *      por link direto (e o botão "voltar" do navegador) seguem
 *      funcionando normalmente porque a URL muda de verdade para
 *      /ficha?..., só que sem descartar a página de origem.
 *
 * Nenhuma lógica de carregamento é duplicada entre os dois pontos de
 * entrada — os dois chamam esta mesma função.
 */

import { getCurrentUser, readAuthTokens } from "@/lib/auth/session";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { listCharactersForNarratorCampaign, listControlledCharacters } from "@/lib/character/storage";
import type { CharacterRecord } from "@/lib/character";
import { CharacterSheetView } from "@/features/ficha/CharacterSheetView";
import { FichaHeader } from "./FichaHeader";
import { MesaDaFicha } from "./MesaDaFicha";
import { ProvedorDaTroca, type PersonagemDaTroca } from "./console/TrocarPersonagem";
import { CLASSES } from "@/lib/campaign/fichasDoOrganizador";
import { assinarDownloadUrls } from "@/lib/vtt/imageService";

export interface FichaPageContentParams {
  campaignId?: string;
  characterId?: string;
  tab?: string;
}

async function paraTroca(personagens: CharacterRecord[]): Promise<PersonagemDaTroca[]> {
  const vivos = personagens.filter((c) => !c.archived_at && c.status !== "removed");
  const ids = vivos.map((c) => c.avatar_image_id).filter((id): id is string => !!id);
  const usuario = ids.length ? await getCurrentUser() : null;
  const urls = usuario ? await assinarDownloadUrls(ids, usuario.id).catch(() => null) : null;
  return vivos.map((c) => {
    const p = c.payload as { progressao?: { classe_id?: string; ranking?: string }; metadados?: { tipo_personagem?: string } } | null;
    const { classe_id: classe, ranking } = p?.progressao ?? {};
    return {
      id: c.id,
      nome: c.name,
      detalhe: [classe && (CLASSES[classe] ?? classe), ranking && `Rank ${ranking}`].filter(Boolean).join(" · "),
      avatarUrl: (c.avatar_image_id && urls?.get(c.avatar_image_id)) || null,
      pj: p?.metadados?.tipo_personagem !== "pn",
    };
  });
}

export async function FichaPageContent({ searchParams, comCabecalho = false }: {
  searchParams: Promise<FichaPageContentParams>;
  /** Barra com campanha e troca de personagem: só na janela sobre Personagens. */
  comCabecalho?: boolean;
}) {
  const params = await searchParams;
  const campaignId = params.campaignId ?? null;
  const characterId = params.characterId ?? null;

  let header: React.ReactNode = null;
  let mesa: string | null = null;
  let troca: PersonagemDaTroca[] = [];
  if (campaignId) {
    const access = await resolveCampaignAccess(campaignId);
    if (access.kind === "ok") {
      mesa = campaignId;
    }
    if (access.kind === "ok") {
      let personagens: CharacterRecord[] = [];
      try {
        personagens =
          access.role === "narrator"
            ? (await listCharactersForNarratorCampaign(campaignId)).filter((c) => !c.archived_at)
            : await listControlledCharacters(campaignId);
      } catch {
        personagens = [];
      }
      if (!comCabecalho) troca = await paraTroca(personagens);
      else header = (
        <FichaHeader
          campaignId={campaignId}
          campaignName={access.campaign.name}
          role={access.role}
          currentCharacterId={characterId}
          personagens={personagens}
        />
      );
    }
  }

  const tokens = await readAuthTokens();

  // A classe sai já no HTML do servidor: a ficha compacta (celular)
  // reserva a faixa do cabeçalho desde o primeiro quadro, em vez de
  // descer quando o portal do cabeçalho monta (`console.css`).
  return (
    <div className={header ? "ficha-com-cabecalho" : undefined}>
      {header}
      <MesaDaFicha campaignId={mesa} realtimeAccessToken={tokens?.access_token ?? null}>
        {/* `key`: outro personagem é outra ficha — desmonta a atual, que grava o que faltava. */}
        <ProvedorDaTroca personagens={troca}>
          <CharacterSheetView key={characterId} campaignId={campaignId} characterId={characterId} mode="product" initialTab={params.tab ?? null} />
        </ProvedorDaTroca>
      </MesaDaFicha>
    </div>
  );
}
