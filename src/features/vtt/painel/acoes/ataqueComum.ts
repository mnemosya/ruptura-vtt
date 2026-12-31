import "server-only";

/** Peças do ataque que os dois fluxos usam: o do chat e o do combate na mesa. */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { getCurrentUser } from "@/lib/auth/session";
import { listControlledCharacters } from "@/lib/character/storage";
import type { normalizeCharacter } from "@/lib/character";
import { FACES_DO_TESTE, type resolverPericia } from "@/lib/dice";
import type { TableLogEntry } from "@/lib/table";

const TABELA_PASSOS = "campaign_workflow_steps";
export const MODIFICADOR_MAX = 20;
export const ATRIBUTOS: Record<string, string> = { corpo: "Corpo", mente: "Mente", animo: "Ânimo" };

/** As defesas da regra "Ações defensivas" — perícia e atributo de cada uma. */
export const DEFESAS = {
  esquivar: { nome: "Esquivar", pericia: "reflexos", atributo: "corpo", bloqueia: false },
  bloquear: { nome: "Bloquear", pericia: "reflexos", atributo: "corpo", bloqueia: true },
  aparar: { nome: "Aparar", pericia: "luta", atributo: "corpo", bloqueia: false },
  resistir_vigor: { nome: "Resistir (Vigor)", pericia: "vigor", atributo: "corpo", bloqueia: false },
  resistir_mobilidade: { nome: "Resistir (Mobilidade)", pericia: "mobilidade", atributo: "corpo", bloqueia: false },
} as const;
export type TipoDefesaMesa = keyof typeof DEFESAS;

export type P = Record<string, unknown>;
export const txt = (p: P, k: string) => (typeof p[k] === "string" && p[k] ? (p[k] as string) : null);
export const num = (p: P, k: string) => (typeof p[k] === "number" && Number.isFinite(p[k]) ? (p[k] as number) : null);
/** O teste rola UM d10 (o Dado Normal, cap. 13). */
export const dadoNormalValido = (dados: number[]) => dados.length === 1 && dados[0] >= 1 && dados[0] <= FACES_DO_TESTE;

export async function lerEntrada(campaignId: string, logId: string): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("id", logId).eq("campaign_id", campaignId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as TableLogEntry | null) ?? null;
}

/** A defesa que vale agora para este ataque; `entrada` mesma, se não houver outra. */
export async function ultimaDefesa(campaignId: string, entrada: TableLogEntry): Promise<TableLogEntry> {
  const workflowId = txt(entrada.payload, "workflowId");
  if (!workflowId) return entrada;
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("type", "attack_defended").eq("payload->>workflowId", workflowId)
    .is("deleted_at", null).order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return ((data ?? []) as TableLogEntry[])[0] ?? entrada;
}

/** O narrador encerrou este ataque e não reabriu. */
export async function ataqueEncerrado(campaignId: string, workflowId: string | null): Promise<boolean> {
  if (!workflowId) return false;
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_closed").eq("payload->>workflowId", workflowId)
    .is("deleted_at", null).order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return (data as { payload: P }[] | null)?.[0]?.payload.encerrado === true;
}

/** Trava do passo. `false` = já resolvido por outra chamada. */
export async function travarPasso(campaignId: string, workflowId: string, passo: string, logId: string | null, resultado: P): Promise<boolean> {
  const client = await getScopedTableClient();
  const usuario = await getCurrentUser();
  const { error } = await client.from(TABELA_PASSOS).insert({
    campaign_id: campaignId, workflow_id: workflowId, step: passo, log_id: logId, resultado, applied_by: usuario?.id ?? null,
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(error.message);
}

/** Balística e Precisão ficam só para o que o chat já registrou. */
const PERICIA_COM_ACENTO: Record<string, string> = { balistica: "Balística", precisao: "Precisão", percepcao: "Percepção", logica: "Lógica", robotica: "Robótica", influencia: "Influência", intimidacao: "Intimidação" };
export const nomePericia = (id: string) => PERICIA_COM_ACENTO[id] ?? id.charAt(0).toUpperCase() + id.slice(1);

/** O que soma ao dado, para o cartão mostrar a conta inteira. */
export function parcelasDoTeste(r: ReturnType<typeof resolverPericia>, periciaId: string | null, ficha: ReturnType<typeof normalizeCharacter> | null) {
  if (!ficha) return [];
  return [
    { nome: r.atributoNome, valor: r.atributoValor },
    ...(periciaId ? [{ nome: nomePericia(periciaId), valor: r.periciaValor ?? 0 }] : []),
  ].filter((x) => x.valor !== 0);
}

/** Quem pode agir por um personagem: o narrador, ou quem o controla. */
export async function podeAgirPor(campaignId: string, ehNarrador: boolean, characterId: string | null): Promise<boolean> {
  if (ehNarrador) return true;
  if (!characterId) return false;
  const meus = await listControlledCharacters(campaignId, { somenteEditar: true });
  return meus.some((c) => c.id === characterId);
}
