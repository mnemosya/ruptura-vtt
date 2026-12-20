/**
 * Mesa persistida do Ruptura. A autorização da campanha é resolvida no
 * servidor; cena e tokens são projetados pelas leituras restritas do
 * VTT.
 *
 * A cena de entrada começa a ser lida AQUI e vai para o cliente como
 * promessa: a página não espera por ela, e ela não espera o JavaScript
 * da mesa baixar. Quem decide se vale é o cliente (`VttClient`).
 *
 * Esta página já buscou regras do Console, fluxo de combate, condições
 * e talentos — quatro consultas por carga da mesa, todas só pro HUD de
 * token selecionado. O HUD saiu (virou o cartão de hover, que lê o que
 * precisa por token e sob demanda), e elas saíram com ele.
 */

import { cookies } from "next/headers";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { lerCenaAction, lerCenaAtiva } from "@/features/vtt/acoes/sceneActions";
import { cenaDoCookie, COOKIE_CENA_VISTA } from "@/features/vtt/cenas/modelo";
import { VttClient } from "@/features/vtt/VttClient";
// No SEGMENTO, não só no cliente: assim a folha da mesa também vale
// para o `error.tsx` ao lado, que precisa dela justamente quando o
// `VttClient` não chegou a montar.
import "@/features/vtt/vtt.css";

export const dynamic = "force-dynamic";
// O Compêndio retoma a coleta por página e precisa completar revisões e mídia
// dentro do limite da função que hospeda suas Server Actions.
export const maxDuration = 300;

interface PageProps {
  params: Promise<{ campaignId: string }>;
}

export default async function VttPage({ params }: PageProps) {
  const { campaignId } = await params;
  const acesso = await resolveCampaignAccess(campaignId);
  if (acesso.kind !== "ok") return null; // o layout da campanha já resolve login/não encontrada/sem acesso

  const { id, name, regiao, cover_path } = acesso.campaign;
  const lembrada = acesso.role === "narrator"
    ? cenaDoCookie((await cookies()).get(COOKIE_CENA_VISTA)?.value, campaignId) : null;
  const cenaInicial = (lembrada ? lerCenaAction({ campaignId, sceneId: lembrada }) : lerCenaAtiva(campaignId))
    .catch(() => ({ ok: false }));
  return (
    <VttClient campaignId={campaignId} papel={acesso.role} campanha={{ id, name, regiao, cover_path }}
      cenaInicial={cenaInicial} />
  );
}
