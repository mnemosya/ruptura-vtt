import "server-only";

/**
 * Hesitação, Pacote, Usurpação e Laplace: a Reação que entra numa ação ainda aberta, na faixa
 * dela. O teste cai junto com a Reação, à vista de todos, e o que ele muda na
 * conta é de quem guarda a ação (`trocaActions` e `provaActions`).
 *
 * A Reação é uma conjuração como as outras, já resolvida, com `naAcao`
 * dizendo de que ação ela faz parte: é dela que saem o cartão e a cena.
 */

import { type Escolha, type ParDoTeste, aEscolher } from "../combate/dadoDeSobrecarga";
import { devolverDados, recibosValidos } from "./dadoServidor";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { normalizeCharacter, type Character } from "@/lib/character";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import type { TableLogEntry } from "@/lib/table";
import { addLog } from "@/lib/table/storage";
import { lerConjuracoes, type Conjuracao, type NaAcao } from "../combate/conjuracao";
import { efeitoNovo, laplaceDe, valeEm } from "../combate/efeitos";
import { ATRIBUTO_DO_TESTE, BLACKOUT, HESITACAO, LAPLACE, METROS_DE_LAPLACE, PACOTE, PERICIA_DO_TESTE, USURPACAO, cdDaVertente, magiaDoCombate } from "../combate/magias";
import { aplicarComando, saldoDePa } from "../combate/modelo";
import { daMagia } from "../combate/noAtaque";
import { somar, type Lutador, type Parcela, type ReacaoNaAcao } from "../combate/troca";
import { ATRIBUTOS, nomePericia, travarPasso } from "../painel/acoes/ataqueComum";
import { distanciaAoPonto, distanciaTokens } from "../painel/acoes/distanciaTokens";
import { espelharNasFichas, gravar, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { porMana, reagirCom } from "./magiaServidor";
import { comFichas, estadoDe, lutadorDe, manda, mudarFicha, reacoesDe, trilhaDaCena, type Quem } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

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
  pares: ParDoTeste[];
  /** Antecipação de Laplace: quem age antes. */ para?: string;
}
export interface AcaoAberta { sceneId: string; rodada: number; visibility: TableLogEntry["visibility"]; quem: Lutador; naAcao: NaAcao; feitas: readonly ReacaoNaAcao[] }

/** Cobra a Reação e resolve o teste. Quem chama põe o resultado na ação e grava com `gravarReacao`. */
export async function reagirNaAcao(q: Quem, pedido: PedidoDeReacao, x: AcaoAberta): Promise<{ ok: true; c: Conjuracao; pegou: boolean } | { ok: false; erro: string; escolha?: Escolha }> {
  const { campaignId, magia, pares } = pedido, dados = pares.map((y) => y.dado), pagos = recibosValidos(pares.map((y) => y.pago)), m = magiaDoCombate(magia);
  if (magia === LAPLACE) {
    const r = await reagirComLaplace(campaignId, q, { sceneId: x.sceneId, rodada: x.rodada, tokenId: pedido.tokenId, para: pedido.para ?? pedido.tokenId, modo: "antecipa", age: x.quem.tokenId, naAcao: x.naAcao, vez: x.feitas.filter((f) => f.magia === LAPLACE).length });
    return r.ok ? { ...r, pegou: true } : r;
  }
  if (!m || (magia !== HESITACAO && magia !== PACOTE && magia !== USURPACAO)) return nao("Magia inválida.");
  const maquina = magia === HESITACAO ? null : estadoDe(await trilhaDaCena(x.sceneId), x.quem.tokenId).maquina ?? null, contraCd = maquina?.cd ?? null;
  if (magia === USURPACAO && !maquina) return nao("Usurpação só alcança uma máquina.");
  if (x.feitas.some((r) => r.magia === magia && r.pegou)) return nao(`Esta ação já recebeu ${m.nome}.`);
  if (dados.length !== (magia === HESITACAO || contraCd !== null ? 1 : 2) || !dados.every(face)) return nao("Role 1d10 na mesa.");
  if (pedido.tokenId === x.quem.tokenId) return nao("Escolha a ação de outra pessoa.");
  const chave = `${x.naAcao.id}:${magia}:${x.feitas.filter((r) => r.magia === magia).length}`;
  const alvo = x.quem.characterId ? x.quem : (await comFichas(x.sceneId, [x.quem]))(x.quem), dele = await fichaDe(campaignId, alvo.characterId), pacote = magia !== HESITACAO;
  const efeitos = (await trilhaDaCena(x.sceneId))?.efeitos ?? [];
  const conta = (ficha: Character | null, tokenId: string, atributo: string, pericia: string, dado: number) => {
    const parcelas = [...parcelasDe(ficha, atributo, pericia), ...daMagia(efeitos, tokenId, pericia)];
    return { dado, parcelas, total: dado + somar(parcelas) };
  };
  const operador = pacote && contraCd === null ? conta(dele, alvo.tokenId, "mente", "tecnomagia", dados[1]) : null;
  /** Quem reagiu decide primeiro; quem opera o sistema responde ao que ficou. */
  const escolher = (ficha: Character, eu: { tokenId: string; nome: string }, vertente: number): Escolha | null => {
    const testa = pacote ? conta(ficha, eu.tokenId, "mente", "tecnomagia", dados[0]) : conta(dele, alvo.tokenId, ATRIBUTO_DO_TESTE.Vontade, PERICIA_DO_TESTE.Vontade, dados[0]), cd = operador?.total ?? contraCd ?? cdDaVertente(vertente);
    return aEscolher(pares[0], { quem: pacote ? eu : alvo, soma: somar(testa.parcelas), muda: (t) => t >= cd })
      ?? (operador ? aEscolher(pares[1], { vez: 1, quem: alvo, soma: somar(operador.parcelas), muda: (t) => testa.total >= t }) : null);
  };
  const r = await reagirCom(campaignId, q, x.sceneId, pedido.tokenId, x.quem.tokenId, magia, { escolher, pegar: () => travarPasso(campaignId, chave, "reacao", null, {}), erro: `Esta ação já recebeu ${m.nome}.` });
  if (!r.ok) return r;
  const minha = pacote ? conta(r.ficha, pedido.tokenId, "mente", "tecnomagia", dados[0]) : conta(dele, alvo.tokenId, ATRIBUTO_DO_TESTE.Vontade, PERICIA_DO_TESTE.Vontade, dados[0]);
  const contra = operador && { ...operador, ...(pares[1].pago ? { sobrecarga: true as const } : {}) }, cd = contra?.total ?? contraCd ?? cdDaVertente(r.vertente), passou = minha.total >= cd;
  const c: Conjuracao = {
    id: crypto.randomUUID(), passo: 0, sceneId: x.sceneId, rodada: x.rodada, tipo: "conjurar", de: r.por, para: alvo, magia, escolha: 0, nivel: 1, vertente: r.vertente, cd, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null,
    protegido: false, metros: null, destino: null, origem: null, teste: pacote ? "Tecnomagia" : "Vontade", testada: pacote ? "Tecnomagia" : "Vontade", resposta: { ...minha, passou, reacao: false, ...(pares[0].pago ? { sobrecarga: true as const } : {}) }, ...(pagos.length ? { pagos } : {}), ...(contra ? { contra } : {}),
    freio: 0, liberada: true, dados: [], custo: r.custo, dispositivos: [], fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, naAcao: x.naAcao,
  };
  return { ok: true, c, pegou: pacote ? passou : !passou };
}

export function gravarReacao(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao): Promise<TableLogEntry> {
  const m = magiaDoCombate(c.magia)!, pacote = c.magia !== HESITACAO;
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
/** Laplace já vale em quem reage: a Reação sai sem Mana. `age`: de quem é a ação ou o teste que ela viu antes. */
export async function reagirComLaplace(campaignId: string, q: Quem, x: { sceneId: string; rodada: number; tokenId: string; para: string; modo: "antecipa" | "segundo"; age: string; naAcao: NaAcao; vez: number; trilho?: [string, string] }): Promise<{ ok: true; c: Conjuracao } | { ok: false; erro: string }> {
  const [tokens, trilha] = await Promise.all([tokensDaCena(x.sceneId), trilhaDaCena(x.sceneId)]), eu = tokens.find((t) => t.id === x.tokenId), para = tokens.find((t) => t.id === x.para);
  if (!trilha || !eu || !manda(q, eu.character_id)) return nao("Você não controla este personagem.");
  const vale = laplaceDe(trilha.efeitos, eu.id), ajuda = x.modo === "antecipa" && para?.id !== eu.id;
  if (!vale) return nao(`Laplace não vale mais em ${eu.nome}.`);
  if (!para || (para.lado === "pj") !== (eu.lado === "pj")) return nao("Escolha você ou um aliado.");
  if (reacoesDe(trilha, eu.id) < 1) return nao(`${eu.nome} não tem Reação.`);
  if (ajuda && reacoesDe(trilha, para.id) < 1) return nao(`${para.nome} não tem Reação.`);
  for (const id of new Set([para.id, x.age])) if (id !== eu.id) { const d = await distanciaTokens(x.sceneId, eu.id, id); if (d !== null && d > METROS_DE_LAPLACE) return nao(`Fora do alcance (${METROS_DE_LAPLACE} m).`); }
  if (!(await travarPasso(campaignId, `${x.naAcao.id}:${LAPLACE}:${x.vez}`, "reacao", null, {}))) return nao("Outra pessoa já reagiu com Laplace.");
  const id = crypto.randomUUID(), g = await gravar(x.sceneId, (e) => {
    const y = aplicarComando([eu.id, ...(ajuda ? [para.id] : [])].reduce((s, t) => aplicarComando(s, { t: "reagir", id: t }), e), { t: "mudarEfeito", efeitoId: vale.id, mudar: { usadoEm: e.rodada } });
    // A ação é já: se ninguém a fizer, ela se perde com a rodada.
    return x.modo === "antecipa" ? aplicarComando(y, { t: "porEfeito", efeito: efeitoNovo({ id: `${id}:antecipa`, magia: LAPLACE, de: eu.id, em: para.id, vertente: vale.vertente, livre: 1, ate: { rodada: e.rodada, janela: "lentos" } }) }) : y;
  });
  if (!g.ok) return g;
  await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("reacaoServidor.espelharNasFichas"));
  return { ok: true, c: {
    id, passo: 0, sceneId: x.sceneId, rodada: g.antes.rodada, tipo: "conjurar", de: lutadorDe(eu), para: lutadorDe(para), magia: LAPLACE, escolha: 0, nivel: 1, vertente: vale.vertente, cd: 0, esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null,
    protegido: false, metros: null, destino: null, origem: null, teste: null, testada: null, resposta: null, freio: 0, liberada: true, dados: [], custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: true }, dispositivos: [],
    fim: { dano: null, feito: [], metros: null }, cancelada: false, desfeita: false, sobressalto: null, naAcao: { ...x.naAcao, laplace: { modo: x.modo, usadoEm: vale.usadoEm, ...(x.trilho ? { trilho: x.trilho } : {}) } },
  } };
}
/** O que a ação guarda da Reação. */
export const naAcaoDe = (c: Conjuracao, pegou: boolean, pa: number | null): ReacaoNaAcao => ({ id: c.id, magia: c.magia, por: { ...c.de, characterId: null }, pegou, ...(pa ? { pa } : {}), ...(pa === null ? { faltou: true as const } : {}),
  ...(c.naAcao?.laplace && c.para ? { laplace: { modo: c.naAcao.laplace.modo, para: { ...c.para, characterId: null } } } : {}) });
/** Na ficha de quem pode desfazer: o narrador e quem controla quem reagiu. */
export const mandaNaReacao = async (q: Quem, sceneId: string, r: ReacaoNaAcao): Promise<boolean> => q.narrador || manda(q, (await comFichas(sceneId, [{ ...r.por, characterId: null }]))({ ...r.por, characterId: null }).characterId);
/** A ação voltou: quem reagiu recebe de volta o que gastou. */
export async function voltarReacoes(campaignId: string, q: Quem, sceneId: string, feitas: readonly ReacaoNaAcao[]): Promise<void> {
  const l = feitas.filter((r) => !r.desfeita);
  if (l.length) await pelaMesa(campaignId, q, sceneId, async () => { for (const r of l) await voltarReacao(campaignId, q, r.id); return { ok: true as const }; }).catch(seguirSem("reacaoServidor.pelaMesa"));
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
  await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("reacaoServidor.espelharNasFichas"));
  return { ok: true, pago };
}
export async function devolverPacote(campaignId: string, sceneId: string, tokenId: string, pa: number): Promise<void> {
  if (!pa) return;
  const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "devolverAcao", id: tokenId, pa, fecha: false }));
  if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("reacaoServidor.espelharNasFichas"));
}

/** A conjuração desta Reação, no passo mais novo dela. */
async function lerReacao(campaignId: string, id: string) {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("payload->>workflowId", id).in("type", ["spell_cast", "magia_passo"]).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const logs = (data ?? []) as TableLogEntry[], cena = (logs[0]?.payload as { conjuracao?: Conjuracao } | undefined)?.conjuracao?.sceneId;
  return { lida: cena ? lerConjuracoes(logs, cena)[0] : null, visibility: logs.find((l) => l.type === "spell_cast")?.visibility ?? "public" as const };
}
/** Usurpação: para quem a ação foi. É com isso que a cena do mapa começa. */
export async function anotarUsurpacao(campaignId: string, q: Quem, id: string, em: Lutador | null, trocou = false): Promise<TableLogEntry | null> {
  const { lida, visibility } = await lerReacao(campaignId, id);
  if (!lida) return null;
  const { logId: _l, em: _e, mudou: _m, ...c } = lida;
  return addLog({ campaignId, characterId: manda(q, c.de.characterId) ? c.de.characterId ?? undefined : undefined, type: "magia_passo", visibility, payload: { workflowId: id, conjuracao: { ...c, passo: c.passo + 1, quem: em?.tokenId ?? null, alvo: em?.nome ?? null, ...(trocou || c.trocou ? { trocou } : {}) } } });
}

/** A Reação e a Mana de quem reagiu voltam, e a magia fica desfeita no registro. */
export async function voltarReacao(campaignId: string, q: Quem, id: string): Promise<TableLogEntry | null> {
  const { lida, visibility } = await lerReacao(campaignId, id);
  if (!lida?.naAcao || lida.desfeita || !(await travarPasso(campaignId, id, "desfazer_magia", lida.logId, {}))) return null;
  const { logId: _l, em: _e, mudou: _m, ...c } = lida, { custo } = c, de = c.de.characterId ? c.de : (await comFichas(c.sceneId, [c.de]))(c.de);
  const { laplace } = c.naAcao!, ajudou = laplace?.modo === "antecipa" && c.para && c.para.tokenId !== de.tokenId ? c.para.tokenId : null;
  const g = await gravar(c.sceneId, (e) => {
    const x = [de.tokenId, ajudou].reduce((y, id) => { const p = y.participantes.find((q) => q.id === id); return p ? aplicarComando(y, { t: "reacoes", id: p.id, gastas: Math.max(0, p.reacoesGastas - 1) }) : y; }, e);
    const vale = laplace ? laplaceDe(x.efeitos, de.tokenId) : null, y = laplace ? aplicarComando(x, { t: "tirarEfeito", efeitoId: `${c.id}:antecipa` }) : x;
    return vale?.usadoEm === c.rodada ? aplicarComando(y, { t: "mudarEfeito", efeitoId: vale.id, mudar: { usadoEm: laplace!.usadoEm } }) : y;
  });
  await devolverDados(campaignId, c.pagos).catch(seguirSem("reacaoServidor.devolverDados"));
  const mudar = (f: Character) => porMana(f, custo.mana, custo.temporaria), mana = custo.mana + custo.temporaria > 0;
  if (g.ok && g.depois.participantes.some((p) => p.id === de.tokenId)) await espelharNasFichas(campaignId, g.antes, g.depois, mana ? { tokenId: de.tokenId, mudar } : undefined).catch(seguirSem("reacaoServidor.espelharNasFichas"));
  else if (mana && de.characterId) await mudarFicha(campaignId, de.characterId, mudar);
  return addLog({ campaignId, characterId: manda(q, de.characterId) ? de.characterId ?? undefined : undefined, type: "magia_passo", visibility, payload: { workflowId: id, conjuracao: { ...c, passo: c.passo + 1, desfeita: true } } });
}
/** Isolar: não envia nem recebe sinais de fora. */
export async function semComunicacao(sceneId: string, tokenId: string): Promise<boolean> {
  const efeitos = (await trilhaOuLivre(sceneId, [])).efeitos;
  if (valeEm(efeitos, tokenId, "sinaptica_isolar")) return true;
  // Blackout: nenhum sinal entra, sai ou circula na área.
  for (const { magia, lugar } of efeitos) if (magia === BLACKOUT && lugar) { const d = await distanciaAoPonto(sceneId, tokenId, lugar.c); if (d !== null && d <= lugar.tam) return true; }
  return false;
}
