/**
 * Harness da mesa de Ruptura — mesmo princípio de
 * `/dev/campaign-shell-drawer`: monta o componente REAL (`VttClient`,
 * não uma cópia) fora da rota de produção.
 *
 * Desde a fundação funcional das ferramentas (movimento, terreno,
 * marcação, medição), `VttClient` lê e escreve estado PERSISTIDO via
 * `resolveCampaignAccess` — precisa de uma sessão logada de verdade e
 * de um `campaignId` real onde o usuário tenha acesso. O harness deixou
 * de poder rodar sem nenhum dos dois (era o caso quando a mesa era só
 * `_dados/cenaDemo.ts` em memória); agora exige `?campaignId=<uuid>` na
 * URL, com a sessão do navegador já autenticada.
 *
 * `?papel=player` continua útil para diagnosticar outras diferenças de
 * apresentação, mas o HUD nunca escolhe personagem por papel: ele
 * representa exclusivamente o token selecionado. A autorização real
 * continua vindo do servidor.
 *
 * Guardada por `assertDevRouteAllowed`, como as demais rotas `/dev`.
 */

import { assertDevRouteAllowed } from "@/lib/dev/guard";
import { VttClient } from "@/features/vtt/VttClient";
import { CampaignRealtimeProvider } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { CampaignShell } from "@/features/campanhas/sessao/CampaignShell";
import type { Campaign } from "@/lib/table/types";
import "@/features/vtt/vtt.css";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ papel?: string; campaignId?: string }>;
}

export default async function DevVttPage({ searchParams }: PageProps) {
  assertDevRouteAllowed();
  const { papel, campaignId } = await searchParams;
  if (!campaignId) {
    return (
      <div style={{ padding: 32, fontFamily: "monospace", color: "#eafcff", background: "#0a0e14" }}>
        Passe <code>?campaignId=&lt;uuid&gt;</code> na URL — desde a fundação funcional das
        ferramentas, a mesa lê/escreve estado persistido e precisa de uma campanha real
        onde o usuário logado tenha acesso.
      </div>
    );
  }
  const role = papel === "player" ? "player" : "narrator";
  const campanha: Campaign = {
    id: campaignId, name: "Mesa de teste", owner_id: null, created_at: "", updated_at: "",
    current_round: 1, current_scene: 1, turn_track: {} as Campaign["turn_track"], turn_track_version: 1,
  };
  return (
    // A casca da campanha, como no layout da mesa: sem ela, a mesa não monta.
    <CampaignRealtimeProvider campaignId={campaignId} role={role} viewer={{ userId: "", controlledCharacterIds: [] }}
      initialCampaign={campanha} initialLogs={[]} initialRoster={[]} initialErrors={{}} realtimeAccessToken={null}>
      <CampaignShell campaignId={campaignId}>
        <VttClient campaignId={campaignId} papel={role} />
      </CampaignShell>
    </CampaignRealtimeProvider>
  );
}
