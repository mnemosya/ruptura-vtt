"use server";

/**
 * JANELA PARTICIPANTES — quem está na mesa e quem joga quem.
 *
 * O roster, a presença e o status do canal vêm do
 * `CampaignRealtimeProvider`. Daqui sai o que ele não tem:
 *
 *   · personagens da mesa com NOME, CLASSE, RETRATO e quem os controla.
 *     A leitura passa pelo cliente ADMIN porque o jogador não lê (RLS) a
 *     ficha de quem não controla — e a decisão de produto é que a mesa
 *     toda sabe quem joga quem. Sai SÓ isso: nada de atributos, recursos
 *     ou inventário. O retrato é assinado por `assinarDownloadUrls`, que
 *     só devolve endereço do que a pessoa já pode ver (migration 0114);
 *     sem endereço, o card cai na sigla.
 *   · sussurro (RPC `enviar_sussurro`, migration 20261213010000).
 *   · troca de jogador (narrador): concede ao novo, depois revoga do
 *     antigo — nunca um instante em que o personagem fique sem dono.
 */

import { getAdminSupabaseClient } from "../../../../../../lib/supabase/adminClient";
import { assinarDownloadUrls } from "../../../../../../lib/vtt/imageService";
import { getCurrentUser } from "../../../../../../lib/auth/session";
import { getScopedTableClient } from "../../../../../../lib/auth/scopedClient";
import { listCampaignRoster } from "../../../../../../lib/table/storage";
import { grantCharacterControl, revokeCharacterControl, type PermissaoPersonagem } from "../../../../../../lib/character/storage";
import type { TableLogEntry } from "../../../../../../lib/table/types";
import { exigirAcessoPainel, exigirNarradorPainel, mensagemDeErro, type ResultadoPainel } from "./comum";

export interface PersonagemDaMesa {
  id: string;
  nome: string;
  /** Nome da classe ("Vanguarda"); `null` em ficha sem classe escolhida. */
  classe: string | null;
  avatarUrl: string | null;
  /** Contas que controlam o personagem, com a permissão de cada uma. */
  controladores: { userId: string; permissao: PermissaoPersonagem }[];
}

const CLASSES: Record<string, string> = {
  ancora: "Âncora", cacador: "Caçador", combatente: "Combatente", face: "Face",
  infiltrador: "Infiltrador", tecnico: "Técnico", vanguarda: "Vanguarda",
};

const MAX_CARACTERES_SUSSURRO = 2000;

export async function lerPersonagensDaMesaAction(campaignId: string): Promise<ResultadoPainel<PersonagemDaMesa[]>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };

  try {
    const client = getAdminSupabaseClient();
    const usuario = await getCurrentUser();
    if (!client || !usuario) return { ok: false, erro: "Não foi possível ler os personagens da mesa." };

    const [personagens, controles] = await Promise.all([
      client
        .from("characters")
        .select("id, name, avatar_image_id, classe:payload->progressao->>classe_id, tipo:payload->metadados->>tipo_personagem")
        .eq("campaign_id", campaignId)
        .is("archived_at", null),
      client
        .from("character_controllers")
        .select("character_id, user_id, permissao")
        .eq("campaign_id", campaignId),
    ]);
    if (personagens.error) throw new Error(personagens.error.message);
    if (controles.error) throw new Error(controles.error.message);

    type Linha = { id: string; name: string; avatar_image_id: string | null; classe: string | null; tipo: string | null };
    // PN é do narrador e não tem jogador: fica fora da janela.
    const linhas = ((personagens.data ?? []) as Linha[]).filter((l) => l.tipo !== "pn");

    const assinados = await assinarDownloadUrls(
      linhas.map((l) => l.avatar_image_id).filter((id): id is string => !!id),
      usuario.id,
    ).catch(() => new Map<string, string>());

    const porPersonagem = new Map<string, PersonagemDaMesa["controladores"]>();
    for (const c of (controles.data ?? []) as { character_id: string; user_id: string; permissao: string | null }[]) {
      (porPersonagem.get(c.character_id) ?? porPersonagem.set(c.character_id, []).get(c.character_id)!).push({
        userId: c.user_id,
        permissao: c.permissao === "visualizar" ? "visualizar" : "editar",
      });
    }

    const dados = linhas
      .map((l) => ({
        id: l.id,
        nome: l.name,
        classe: (l.classe && CLASSES[l.classe]) || null,
        avatarUrl: (l.avatar_image_id && assinados.get(l.avatar_image_id)) || null,
        controladores: porPersonagem.get(l.id) ?? [],
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
    return { ok: true, dados };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler os personagens da mesa.") };
  }
}

export async function enviarSussurroAction(
  campaignId: string,
  destinatarioId: string,
  texto: string,
): Promise<ResultadoPainel<TableLogEntry>> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };

  const limpo = texto.trim();
  if (!limpo) return { ok: false, erro: "Sussurro vazio." };
  if (limpo.length > MAX_CARACTERES_SUSSURRO) {
    return { ok: false, erro: `Sussurro longo demais (máximo ${MAX_CARACTERES_SUSSURRO} caracteres).` };
  }

  try {
    const usuario = await getCurrentUser();
    if (!usuario) return { ok: false, erro: "Sessão expirada." };
    const roster = await listCampaignRoster(campaignId);
    const destino = roster.find((r) => r.userId === destinatarioId);
    if (!destino) return { ok: false, erro: "Essa pessoa não está nesta mesa." };
    const ehNarrador = v.acesso.role === "narrator";
    const autorNome = ehNarrador
      ? "Narrador"
      : roster.find((r) => r.userId === usuario.id)?.displayName ?? "Jogador";

    const client = await getScopedTableClient();
    const { data, error } = await client.rpc("enviar_sussurro", {
      p_campaign_id: campaignId,
      p_destinatario: destinatarioId,
      p_payload: {
        text: limpo,
        autorNome,
        autorTipo: ehNarrador ? "narrador" : "jogador",
        characterId: null,
        characterNome: null,
        destinatarioNome: destino.role === "narrator" ? "Narrador" : destino.displayName,
        source: "vtt_participantes_sussurro",
      },
    });
    if (error) return { ok: false, erro: error.message };
    return { ok: true, dados: data as TableLogEntry };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao enviar o sussurro.") };
  }
}

/** Passa o personagem de uma conta para outra, mantendo a permissão que a primeira tinha. */
export async function trocarJogadorAction(
  campaignId: string,
  characterId: string,
  deUserId: string,
  paraUserId: string,
  permissao: PermissaoPersonagem,
): Promise<ResultadoPainel> {
  const v = await exigirNarradorPainel(campaignId);
  if (!v.ok) return { ok: false, erro: v.erro };
  if (deUserId === paraUserId) return { ok: true };
  try {
    await grantCharacterControl(characterId, paraUserId, permissao);
    await revokeCharacterControl(characterId, deUserId);
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao trocar o jogador.") };
  }
}
