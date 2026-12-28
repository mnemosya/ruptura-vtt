import "server-only";

/**
 * Hesitação e Pacote: a Reação que entra numa ação ainda aberta, na faixa
 * dela. O teste cai junto com a Reação, à vista de todos, e o que ele muda na
 * conta é de quem guarda a ação (`trocaActions` e `provaActions`).
 *
 * A Reação é uma conjuração como as outras, já resolvida, com `naAcao`
 * dizendo de que ação ela faz parte: é dela que saem o cartão e a cena.
 */

import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { normalizeCharacter, type Character } from "@/lib/character";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { lerConjuracoes, type Conjuracao, type NaAcao } from "../combate/conjuracao";
import { valeEm } from "../combate/efeitos";
import { ATRIBUTO_DO_TESTE, HESITACAO, PACOTE, PERICIA_DO_TESTE, cdDaVertente, magiaDoCombate } from "../combate/magias";
import { aplicarComando, saldoDePa } from "../combate/modelo";
import { daMagia } from "../combate/noAtaque";
import { somar, type Lutador, type Parcela, type ReacaoNaAcao } from "../combate/troca";
import { ATRIBUTOS, nomePericia, travarPasso } from "../painel/acoes/ataqueComum";
import { espelharNasFichas, gravar } from "./combateServidor";
import { porMana, reagirCom } from "./magiaServidor";
import { comFichas, manda, mudarFicha, trilhaDaCena, type Quem } from "./trocaServidor";

const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });
const face = (d: unknown): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= 10;

async function fichaDe(campaignId: string, characterId: string | null): Promise<Character | null> {
  const r = characterId ? await getCharacterForCampaign(campaignId, characterId) : null;
  return r ? normalizeCharacter(r.payload) : null;
}
const parcelasDe = (ficha: Character | null, atributo: string, pericia: string): Parcela[] => (!ficha ? [] : [
  { nome: ATRIBUTOS[atributo], valor: Math.trunc(ficha.atributos[atributo as keyof Character["atributos"]] ?? 0) }, { nome: nomePericia(pericia), valor: Math.trunc(ficha.pericias[pericia] ?? 0) },
].filter((x) => x.valor !== 0));

export interface PedidoDeReacao {
  campaignId: string;
  /** Quem reage. */
  tokenId: string;
  magia: string;
  /** Hesitação: o dado de Vontade do alvo. Pacote: o de quem reage e o de quem opera. */
  dados: number[];
}
export interface AcaoAberta { sceneId: string; rodada: number; visibility: TableLogEntry["visibility"]; quem: Lutador; naAcao: NaAcao; feitas: readonly ReacaoNaAcao[] }

/** Cobra a Reação e resolve o teste. Quem chama põe o resultado na ação e grava com `gravarReacao`. */
export async function reagirNaAcao(q: Quem, pedido: PedidoDeReacao, x: AcaoAberta): Promise<{ ok: true; c: Conjuracao; pegou: boolean } | { ok: false; erro: string }> {
  const { campaignId, magia, dados } = pedido, m = magiaDoCombate(magia);
  if (!m || (magia !== HESITACAO && magia !== PACOTE)) return nao("Magia inválida.");
  if (x.feitas.some((r) => r.magia === magia && r.pegou)) return nao(`Esta ação já recebeu ${m.nome}.`);
  if (dados.length !== (magia === PACOTE ? 2 : 1) || !dados.every(face)) return nao("Role 1d10 na mesa.");
  if (pedido.tokenId === x.quem.tokenId) return nao("Escolha a ação de outra pessoa.");
  const chave = `${x.naAcao.id}:${magia}:${x.feitas.filter((r) => r.magia === magia).length}`;
  const r = await reagirCom(campaignId, q, x.sceneId, pedido.tokenId, x.quem.tokenId, magia, { pegar: () => travarPasso(campaignId, chave, "reacao", null, {}), erro: `Esta ação já recebeu ${m.nome}.` });
  if (!r.ok) return r;
  const alvo = x.quem.characterId ? x.quem : (await comFichas(x.sceneId, [x.quem]))(x.quem), dele = await fichaDe(campaignId, alvo.characterId);
  const efeitos = (await trilhaDaCena(x.sceneId))?.efeitos ?? [];
  const conta = (ficha: Character | null, tokenId: string, atributo: string, pericia: string, dado: number) => {
    const parcelas = [...parcelasDe(ficha, atributo, pericia), ...daMagia(efeitos, tokenId, pericia)];
    return { dado, parcelas, total: dado + somar(parcelas) };
  };
  const pacote = magia === PACOTE, minha = pacote ? conta(r.ficha, pedido.tokenId, "mente", "tecnomagia", dados[0]) : conta(dele, alvo.tokenId, ATRIBUTO_DO_TESTE.Vontade, PERICIA_DO_TESTE.Vontade, dados[0]);
  const contra = pacote ? conta(dele, alvo.tokenId, "mente", "tecnomagia", dados[1]) : null, cd = contra?.total ?? cdDaVertente(r.vertente), passou = minha.total >= cd;
  const c: Conjuracao = {
    id: crypto.randomUUID(), passo: 0, sceneId: x.sceneId, rodada: x.rodada, tipo: "conjurar", de: r.por, para: alvo, magia, escolha: 0, nivel: 1, vertente: r.vertente, cd, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null,
    protegido: false, metros: null, destino: null, origem: null, teste: pacote ? "Tecnomagia" : "Vontade", testada: pacote ? "Tecnomagia" : "Vontade", resposta: { ...minha, passou, reacao: false }, ...(contra ? { contra } : {}),
    freio: 0, liberada: true, dados: [], custo: r.custo, dispositivos: [], fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, naAcao: x.naAcao,
  };
  return { ok: true, c, pegou: pacote ? passou : !passou };
}

export function gravarReacao(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao): Promise<TableLogEntry> {
  const m = magiaDoCombate(c.magia)!, pacote = c.magia === PACOTE;
  return addLog({ campaignId, characterId: manda(q, c.de.characterId) ? c.de.characterId ?? undefined : undefined, type: "spell_cast", visibility, payload: {
    source: "vtt_conjuracao", sceneId: c.sceneId, castId: c.id, spellSlug: m.slug, spellNome: m.nome, characterNome: c.de.nome, conjuradorNome: c.de.nome, vertente: m.vertente, nivel: 1, alvoNome: c.para?.nome ?? null, paGasto: 0,
    manaGasta: c.custo.mana + c.custo.temporaria, alcance: `${m.alcance} m`, resistencia: pacote ? null : `Vontade contra CD ${c.cd}`, conjuracaoTexto: null, workflowId: c.id, conjuracao: c,
  } });
}
/** Quem reage não lê a ficha do alvo nem mexe no PA dele: a mesa faz. */
export async function pelaMesa<T>(campaignId: string, q: Quem, sceneId: string, fazer: () => Promise<T>): Promise<T | { ok: false; erro: string }> {
  return (q.narrador ? await fazer() : await comoMesa(campaignId, sceneId, fazer)) ?? nao("A mesa não pôde resolver esta Reação.");
}
/** Alguém está no meio de um passo destes: já pegou a trava e ainda não gravou. */
export async function travados(campaignId: string, chaves: readonly string[], passo: string): Promise<boolean> {
  if (!chaves.length) return false;
  const client = await getScopedTableClient(), { data } = await client.from("campaign_workflow_steps").select("workflow_id").eq("campaign_id", campaignId).in("workflow_id", [...chaves]).like("step", passo).limit(1);
  return !!data?.length;
}
export const esperar = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** O que a ação guarda da Reação. */
export const naAcaoDe = (c: Conjuracao, pegou: boolean, pa: number | null): ReacaoNaAcao => ({ id: c.id, magia: c.magia, por: { ...c.de, characterId: null }, pegou, ...(pa ? { pa } : {}), ...(pa === null ? { faltou: true as const } : {}) });
/** Na ficha de quem pode desfazer: o narrador e quem controla quem reagiu. */
export const mandaNaReacao = async (q: Quem, sceneId: string, r: ReacaoNaAcao): Promise<boolean> => q.narrador || manda(q, (await comFichas(sceneId, [{ ...r.por, characterId: null }]))({ ...r.por, characterId: null }).characterId);
/** A ação voltou: quem reagiu recebe de volta o que gastou. */
export async function voltarReacoes(campaignId: string, q: Quem, sceneId: string, feitas: readonly ReacaoNaAcao[]): Promise<void> {
  const l = feitas.filter((r) => !r.desfeita);
  if (l.length) await pelaMesa(campaignId, q, sceneId, async () => { for (const r of l) await voltarReacao(campaignId, q, r.id); return { ok: true as const }; }).catch(() => undefined);
}

/** O Pacote pede 1 PA a mais de quem agiu. `null`: não dá para pagar. */
export async function cobrarPacote(campaignId: string, sceneId: string, tokenId: string): Promise<{ ok: true; pago: number | null } | { ok: false; erro: string }> {
  let pago: number | null = 0;
  const g = await gravar(sceneId, (e) => {
    const p = e.participantes.find((x) => x.id === tokenId);
    // Na trégua nada custa PA.
    if (!p || e.modo === "tregua") { pago = 0; return e; }
    if (saldoDePa(e, p) < 1) { pago = null; return e; }
    pago = 1;
    return aplicarComando(e, { t: "acao", id: tokenId, pa: 1, inteiro: true });
  });
  if (!g.ok) return g;
  await espelharNasFichas(campaignId, g.antes, g.depois).catch(() => undefined);
  return { ok: true, pago };
}
export async function devolverPacote(campaignId: string, sceneId: string, tokenId: string, pa: number): Promise<void> {
  if (!pa) return;
  const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "devolverAcao", id: tokenId, pa, fecha: false }));
  if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(() => undefined);
}

/** A Reação e a Mana de quem reagiu voltam, e a magia fica desfeita no registro. */
export async function voltarReacao(campaignId: string, q: Quem, id: string): Promise<TableLogEntry | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("payload->>workflowId", id).in("type", ["spell_cast", "magia_passo"]).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const logs = (data ?? []) as TableLogEntry[], cena = (logs[0]?.payload as { conjuracao?: Conjuracao } | undefined)?.conjuracao?.sceneId, lida = cena ? lerConjuracoes(logs, cena)[0] : null;
  if (!lida?.naAcao || lida.desfeita || !(await travarPasso(campaignId, id, "desfazer_magia", lida.logId, {}))) return null;
  const { logId: _l, em: _e, mudou: _m, ...c } = lida, { custo } = c, de = c.de.characterId ? c.de : (await comFichas(c.sceneId, [c.de]))(c.de);
  const g = await gravar(c.sceneId, (e) => {
    const eu = e.participantes.find((p) => p.id === de.tokenId);
    return eu ? aplicarComando(e, { t: "reacoes", id: eu.id, gastas: Math.max(0, eu.reacoesGastas - 1) }) : e;
  });
  const mudar = (f: Character) => porMana(f, custo.mana, custo.temporaria), mana = custo.mana + custo.temporaria > 0;
  if (g.ok && g.depois.participantes.some((p) => p.id === de.tokenId)) await espelharNasFichas(campaignId, g.antes, g.depois, mana ? { tokenId: de.tokenId, mudar } : undefined).catch(() => undefined);
  else if (mana && de.characterId) await mudarFicha(campaignId, de.characterId, mudar);
  const visibility = logs.find((l) => l.type === "spell_cast")?.visibility ?? "public";
  return addLog({ campaignId, characterId: manda(q, de.characterId) ? de.characterId ?? undefined : undefined, type: "magia_passo", visibility, payload: { workflowId: id, conjuracao: { ...c, passo: c.passo + 1, desfeita: true } } });
}
/** Isolar: não envia nem recebe sinais de fora. */
export const semComunicacao = async (sceneId: string, tokenId: string): Promise<boolean> => !!valeEm((await trilhaDaCena(sceneId))?.efeitos ?? [], tokenId, "sinaptica_isolar");
