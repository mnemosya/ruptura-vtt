import "server-only";

/**
 * PN/PJs do Organizador (PRD, Parte 4): o que vem da ficha.
 *
 * - Toda ficha selada da campanha tem uma página (5.2). As que faltam
 *   nascem aqui, quando o Organizador lista as páginas: o narrador não
 *   dá passo nenhum, e é o único que vê o menu.
 * - O corpo inicial é copiado da Forja uma vez (5.4); depois é do narrador.
 * - O cabeçalho é lido da ficha a cada vez (5.3), nunca guardado.
 */

import { getScopedTableClient } from "../auth/scopedClient";
import { getCurrentUser } from "../auth/session";
import { listCharacterControllers, listCharactersForNarratorCampaign } from "../character/storage";
import type { CharacterRecord } from "../character/types";
import { listCampaignRoster } from "../table/storage";
import { enderecosFixos } from "../vtt/imageService";
import { REGIOES_V12 } from "../rulesetV12/contracts";
import trajetorias from "../../../content/v12/db_trajetoria_v1_2.json";
import { seguirSem } from "../logger";

export interface Ficha {
  id: string;
  nome: string;
  codinome: string | null;
  retrato: string | null;
  pj: boolean;
  /** Nome de quem joga (PJ). */
  jogador: string | null;
  classe: string | null;
  vertente: string | null;
  rank: string | null;
  regiao: string | null;
  antecedente: string | null;
}

export const CLASSES: Record<string, string> = {
  ancora: "Âncora", cacador: "Caçador", combatente: "Combatente", face: "Face",
  infiltrador: "Infiltrador", tecnico: "Técnico", vanguarda: "Vanguarda",
};
const VERTENTES: Record<string, string> = {
  cinetica: "Cinética", energetica: "Energética", material: "Material",
  biotica: "Biótica", sinaptica: "Sináptica", cognitiva: "Cognitiva",
};

type Opcao = { slug: string; nome: string };
const CATALOGO = trajetorias as unknown as { backgrounds: Opcao[]; qualities: Opcao[]; complications: Opcao[] };
const nomeDe = (lista: Opcao[], slug: string) => lista.find((o) => o.slug === slug)?.nome ?? slug;

type Payload = {
  metadados?: { tipo_personagem?: string };
  criacao_pendente?: unknown;
  trajetoria?: {
    regiao_id?: string; codinome?: string; conceito?: string; aparencia?: string; relato_refratario?: string;
    antecedente?: { antecedente_id?: string; titulo?: string };
    qualidades?: { quality_id: string; detalhes?: Record<string, string> }[];
    complicacoes?: { complication_id: string; detalhes?: Record<string, string> }[];
  };
  progressao?: { classe_id?: string; ranking?: string };
  magia?: { vertente_primaria?: string };
};

const selada = (c: CharacterRecord) => c.status !== "removed" && !(c.payload as Payload)?.criacao_pendente;
const ehPj = (c: CharacterRecord) => (c.payload as Payload)?.metadados?.tipo_personagem !== "pn";

/** Corpo inicial (5.4): só os campos preenchidos na Forja viram blocos. */
function corpoInicial(c: CharacterRecord): { blocos: { type: "doc"; content: unknown[] }; texto: string } {
  const t = (c.payload as Payload)?.trajetoria ?? {};
  const content: unknown[] = [];
  const linhas: string[] = [];
  const titulo = (x: string) => { content.push({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: x }] }); linhas.push(x); };
  const texto = (rotulo: string, valor?: string) => {
    const v = valor?.trim();
    if (!v) return;
    titulo(rotulo);
    for (const p of v.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)) {
      content.push({ type: "paragraph", content: [{ type: "text", text: p }] });
      linhas.push(p);
    }
  };
  const lista = (rotulo: string, itens: string[]) => {
    if (!itens.length) return;
    titulo(rotulo);
    content.push({ type: "bulletList", content: itens.map((i) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: i }] }] })) });
    linhas.push(...itens);
  };
  const comDetalhe = (nome: string, d?: Record<string, string>) => {
    const extra = Object.values(d ?? {}).map((s) => String(s).trim()).filter(Boolean).join(", ");
    return extra ? `${nome} — ${extra}` : nome;
  };
  texto("Conceito", t.conceito);
  texto("Aparência", t.aparencia);
  texto("Relato", t.relato_refratario);
  lista("Qualidades", (t.qualidades ?? []).map((q) => comDetalhe(nomeDe(CATALOGO.qualities, q.quality_id), q.detalhes)));
  lista("Complicações", (t.complicacoes ?? []).map((q) => comDetalhe(nomeDe(CATALOGO.complications, q.complication_id), q.detalhes)));
  return { blocos: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }, texto: linhas.join("\n") };
}

/**
 * Cria a página de cada ficha selada que ainda não tem uma (nem na
 * lixeira) e mantém o título igual ao nome da ficha (5.3).
 */
export async function garantirPaginasDePersonagens(campaignId: string, userId: string) {
  const client = await getScopedTableClient();
  const [fichas, entradas] = await Promise.all([
    listCharactersForNarratorCampaign(campaignId),
    client.from("campaign_narrative_entries").select("id,character_id,titulo").eq("campaign_id", campaignId).not("character_id", "is", null),
  ]);
  if (entradas.error) throw entradas.error;
  const porFicha = new Map((entradas.data ?? []).map((e) => [e.character_id as string, e as { id: string; titulo: string | null }]));
  const novas = fichas.filter((c) => selada(c) && !porFicha.has(c.id)).map((c) => {
    const { blocos, texto } = corpoInicial(c);
    return {
      campaign_id: campaignId, tipo: "npc", titulo: c.name, character_id: c.id, blocos, corpo: texto,
      // PJ nasce Pública para a mesa toda; PN, Privada (5.6).
      publica: ehPj(c), criado_por: userId,
    };
  });
  if (novas.length) {
    const r = await client.from("campaign_narrative_entries").insert(novas);
    // Outra aba pode ter criado ao mesmo tempo: a ficha única no banco segura, e cada uma tenta sozinha.
    if (r.error) for (const n of novas) await client.from("campaign_narrative_entries").insert(n);
  }
  for (const c of fichas) {
    const e = porFicha.get(c.id);
    if (e && e.titulo !== c.name) await client.from("campaign_narrative_entries").update({ titulo: c.name }).eq("id", e.id);
  }
}

/** Cabeçalho de cada ficha da campanha, com o retrato já assinado. */
export async function lerFichasDaCampanha(campaignId: string): Promise<Record<string, Ficha>> {
  const [fichas, controles, elenco, usuario] = await Promise.all([
    listCharactersForNarratorCampaign(campaignId),
    listCharacterControllers(campaignId).catch(seguirSem("fichasDoOrganizador.listCharacterControllers", [])),
    listCampaignRoster(campaignId).catch(seguirSem("fichasDoOrganizador.listCampaignRoster", [])),
    getCurrentUser(),
  ]);
  const nomes = new Map(elenco.map((p) => [p.userId, p]));
  const ids = fichas.map((c) => c.avatar_image_id ?? null).filter((x): x is string => !!x);
  const urls = ids.length && usuario ? await enderecosFixos(ids, usuario.id).catch(seguirSem("fichasDoOrganizador.enderecosFixos", new Map<string, string>())) : new Map<string, string>();
  const out: Record<string, Ficha> = {};
  for (const c of fichas) {
    if (c.status === "removed") continue;
    const p = (c.payload ?? {}) as Payload;
    const t = p.trajetoria ?? {};
    const jogadorId = controles.find((x) => x.character_id === c.id && nomes.get(x.user_id)?.role === "player")?.user_id;
    const ant = t.antecedente?.antecedente_id;
    out[c.id] = {
      id: c.id,
      nome: c.name,
      codinome: t.codinome?.trim() || null,
      retrato: (c.avatar_image_id && urls.get(c.avatar_image_id)) || null,
      pj: ehPj(c),
      jogador: jogadorId ? nomes.get(jogadorId)?.displayName ?? null : null,
      classe: p.progressao?.classe_id ? CLASSES[p.progressao.classe_id] ?? p.progressao.classe_id : null,
      vertente: p.magia?.vertente_primaria ? VERTENTES[p.magia.vertente_primaria] ?? p.magia.vertente_primaria : null,
      rank: p.progressao?.ranking ?? null,
      regiao: t.regiao_id ? (REGIOES_V12 as Record<string, { nome: string }>)[t.regiao_id]?.nome ?? null : null,
      antecedente: ant ? (ant === "personalizado" ? t.antecedente?.titulo?.trim() || "Personalizado" : nomeDe(CATALOGO.backgrounds, ant)) : null,
    };
  }
  return out;
}
