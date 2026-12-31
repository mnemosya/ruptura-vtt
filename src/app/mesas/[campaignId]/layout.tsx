/**
 * Layout da campanha (Fase 3 do plano de contas/campanhas/convites/
 * personagens — aditivo §5). Ponto único de:
 *   - exigir sessão (redirect /login);
 *   - resolver campanha + papel (narrador/jogador) via
 *     `resolveCampaignAccess` (src/lib/campaign/access.ts);
 *   - carregar o estado de SESSÃO da campanha (log e roster) e montar o
 *     provider que o mantém vivo entre rotas;
 *   - renderizar a casca de navegação (CampaignShell/CampaignNav) com
 *     a estrutura certa para o papel.
 *
 * Envolve TODAS as rotas aninhadas (Mesa, Personagens, Bando, Mercado,
 * Biblioteca, Livro, criação de personagem, Jogadores e convites,
 * Configurações) — cada uma dessas ainda faz sua própria checagem de
 * papel quando for exclusiva do narrador (defesa em profundidade: o
 * menu escondido não é a autorização real, aditivo §5.3).
 *
 * Por que log e roster são buscados AQUI e não na página da Mesa: os
 * painéis que os mostram vivem na casca e sobrevivem à navegação, então
 * precisam de dado inicial em qualquer rota — entrar direto em
 * Personagens não pode mostrar log vazio. `campaign` não custa consulta
 * extra: `resolveCampaignAccess` já a traz inteira (com `turn_track`) e
 * é memoizada por request. A lista de PERSONAGENS continua fora daqui,
 * na Mesa: ela só serve a "Resolver Ataque" e vem com payload pesado
 * que as outras rotas não devem pagar.
 */
import { redirect } from "next/navigation";
import Link from "next/link";
import { resolveCampaignAccess } from "@/lib/campaign/access";
import { resolveCampaignSessionViewer } from "@/lib/campaign/session";
import { readAuthTokens } from "@/lib/auth/session";
import { listCampaignRoster, listLogsForViewer, type CampaignRosterEntry } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { CampaignRealtimeProvider } from "@/features/campanhas/sessao/CampaignRealtimeProvider";
import { CampaignShell } from "@/features/campanhas/sessao/CampaignShell";
import { CortinaDaCampanha, SemCortina } from "@/features/campanhas/global/EntradaNaMesa";

// Margem vertical no <main> atravessava o `.rm-root` (sem padding nem borda)
// e deixava 80px do fundo do body no topo, mais 80px de rolagem à toa: por
// isso o respiro de cima é padding. O link ganha área de toque de 40px; a
// margem negativa devolve o espaço para o texto não sair do lugar.
const LINK_VOLTAR = { color: "var(--cy)", fontSize: 13, display: "inline-block", padding: "12px 8px", margin: "-12px -8px" } as const;

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ campaignId: string }>;
}

export default async function CampaignLayout({ children, params }: LayoutProps) {
  const { campaignId } = await params;
  const access = await resolveCampaignAccess(campaignId);

  if (access.kind === "no_session") {
    redirect("/login");
  }

  if (access.kind === "not_found") {
    return (
      // `.rm-root` de propósito, mesmo sem casca/provider: os tokens de
      // cor de `rm-*` (`--cy`, `--rm-text-strong` etc.) só existem dentro
      // deste escopo — sem ele, as classes abaixo cairiam pro valor
      // inicial do CSS, não pra cor nenhuma.
      <div className="rm-root">
        <SemCortina />
        <main className="rm-page" style={{ maxWidth: 560, margin: "0 auto", padding: "80px 20px", textAlign: "center" }}>
          <h1 className="rm-page-title" style={{ marginBottom: 12 }}>Campanha não encontrada</h1>
          <p className="rm-faint" style={{ marginBottom: 20 }}>Esta campanha não existe ou foi removida.</p>
          <Link href="/mesas" style={LINK_VOLTAR}>← Minhas Campanhas</Link>
        </main>
      </div>
    );
  }

  if (access.kind === "no_access") {
    return (
      <div className="rm-root">
        <SemCortina />
        <main className="rm-page" style={{ maxWidth: 560, margin: "0 auto", padding: "80px 20px", textAlign: "center" }} role="alert">
          <h1 className="rm-page-title" style={{ marginBottom: 12 }}>Sem acesso a esta campanha</h1>
          <p className="rm-faint" style={{ marginBottom: 20 }}>
            Sua conta não participa desta campanha. Peça um convite ao narrador ou volte para as suas campanhas.
          </p>
          <Link href="/mesas" style={LINK_VOLTAR}>← Minhas Campanhas</Link>
        </main>
      </div>
    );
  }

  // Estado de sessão. Nenhuma destas leituras pode derrubar a campanha
  // inteira: log e roster indisponíveis degradam para painel vazio, com
  // o botão de recarregar do próprio painel como saída.
  const viewer = await resolveCampaignSessionViewer(access.campaign.id, access.user.id);

  // SÓ o access token (nunca o refresh token) — autentica o WebSocket
  // de Realtime do provider (ver `setBrowserSupabaseRealtimeAuth`). Sem
  // isto, nenhuma policy de RLS `to authenticated` libera evento algum
  // pro canal do browser — bug real corrigido na mesma auditoria que
  // pediu isolamento de `sessionError` (ver CampaignRealtimeProvider).
  const authTokens = await readAuthTokens();

  // Achado real de auditoria: cair pra `[]` aqui SEM registrar o erro
  // fazia uma falha de leitura parecer "campanha sem nenhum evento/
  // participante" — a UI mostrava "Nenhum evento"/"Nenhum participante"
  // e nem oferecia o retry que o comentário acima promete (`sessionError`
  // começava sempre `null`, então o botão "Tentar de novo" nunca
  // aparecia pra cobrir exatamente este caso). `initialErrors` alimenta
  // o mapa de erro por recurso do provider desde o primeiro render —
  // "vazio de verdade" e "falhou ao carregar" deixam de ser
  // indistinguíveis.
  let logsIniciais: TableLogEntry[] = [];
  let rosterInicial: CampaignRosterEntry[] = [];
  const initialErrors: { logs?: string; roster?: string } = {};
  const [logsResult, rosterResult] = await Promise.allSettled([
    listLogsForViewer(access.campaign.id, {}),
    listCampaignRoster(access.campaign.id),
  ]);
  if (logsResult.status === "fulfilled") {
    logsIniciais = logsResult.value;
  } else {
    initialErrors.logs = logsResult.reason instanceof Error ? logsResult.reason.message : "Erro ao carregar o log da mesa.";
  }
  if (rosterResult.status === "fulfilled") {
    rosterInicial = rosterResult.value;
  } else {
    initialErrors.roster = rosterResult.reason instanceof Error ? rosterResult.reason.message : "Erro ao carregar os participantes.";
  }

  const { id, name, regiao, cover_path } = access.campaign;
  return (
    <CampaignRealtimeProvider
      campaignId={access.campaign.id}
      role={access.role}
      viewer={viewer}
      initialCampaign={access.campaign}
      initialLogs={logsIniciais}
      initialRoster={rosterInicial}
      initialErrors={initialErrors}
      realtimeAccessToken={authTokens?.access_token ?? null}
    >
      {/* A casca não desenha mais nada (ver `CampaignShell`): o log, os
          participantes, o nome da campanha e o aviso de sincronização
          agora moram DENTRO da mesa, que é a única tela. O que ela
          ainda faz é prover Console, dados e trilha — e o escopo de
          cor. */}
      <CampaignShell campaignId={access.campaign.id}>
        {children}
      </CampaignShell>
      <CortinaDaCampanha campanha={{ id, name, regiao, cover_path }} papel={access.role} />
    </CampaignRealtimeProvider>
  );
}
