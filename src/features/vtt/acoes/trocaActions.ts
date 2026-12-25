"use server";

/**
 * A troca de ataque e defesa do combate — a escrita no servidor.
 *
 *   atacar → (decidir o Dado de Sobrecarga) → defender → região e dano
 *
 * O ataque de cada alvo é um `workflowId` no registro da mesa, e cada passo
 * grava o anterior por inteiro com o que mudou; ler de volta é
 * `combate/troca.ts`. Dois cliques no mesmo passo param na trava de
 * `campaign_workflow_steps`. Região e dano seguem pelo caminho que já
 * existia (`resolverDanoAction` → `avancarDanoAction`).
 *
 * Do navegador só vêm escolhas e faces de dado: atributos, distância,
 * munição e penalidades são relidos aqui.
 */

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { fetchControlledCharacterIdsStrict } from "@/lib/campaign/session";
import {
  consumeAttackAmmo, devolverMunicaoDoAtaque, getEquippedDefenseProfile, normalizeCharacter, normalizeItemContent, resolveAttackDetails,
  type Character, type CombatActionContent, type ItemContent,
} from "@/lib/character";
import { ataqueCorpoACorpo } from "@/lib/character/attackWeapon";
import { efeitoDaRajada, municaoPorDisparo, perfilDaRajada } from "@/lib/character/rajada";
import { limiteSobrecarga } from "@/lib/character/rupturaV12";
import { cobrarSobrecarga, d4DoProximoPonto, devolverSobrecarga, lerCobranca, type CobrancaDeSobrecarga } from "@/lib/character/sobrecargaCobranca";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "@/lib/character/storage";
import { weaponRangeAt } from "@/lib/character/weaponRange";
import { getCombatAction, getItem } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { carregarTrilha } from "@/lib/vtt/sceneStorage";
import { ehMagista } from "../combate/arsenal";
import { aplicarComando, reacoesRestantes, type EstadoTrilha } from "../combate/modelo";
import { trilhaDeJson } from "../combate/serializacao";
import {
  NOME_DA_DEFESA, PA_DO_ATAQUE, ajustesDaDefesa, ajustesDoAtaque, defesasPossiveis, desfecho, somar,
  type Lutador, type OpcaoDeDefesa, type Parcela, type TipoDeDefesa,
} from "../combate/troca";
import { ATRIBUTOS, MODIFICADOR_MAX, dadoNormalValido, nomePericia, num, travarPasso, txt, type P } from "../painel/acoes/ataqueComum";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { distanciaTokens } from "../painel/acoes/distanciaTokens";
import { espelharNasFichas, gravar, regras, tokensDaCena, type LinhaToken } from "./combateServidor";

const PASSOS = ["attack_declared", "attack_defended", "attack_resolved", "attack_damage_applied", "attack_cancelled"];
const SEM_MUNICAO: Record<string, string> = {
  sem_municao: "Munição insuficiente. Recarregue antes de atacar.",
  aljava_nao_selecionada: "Selecione qual Aljava este arco usa antes de atacar.",
  flecha_nao_selecionada: "Selecione o tipo de flecha na aljava antes de atacar.",
  flecha_sem_estoque: "Flecha selecionada sem estoque na aljava. Escolha outra ou recarregue.",
};

interface Custo {
  pa: number;
  /** O ataque abriu o turno: cancelar fecha de novo. */
  abriu: boolean;
  municao: { instanceId: string; flechaSlug: string | null; quantidade: number } | null;
  sobrecarga: CobrancaDeSobrecarga | null;
}

// ── Peças ───────────────────────────────────────────────────────────

interface Quem { narrador: boolean; meus: ReadonlySet<string> }
async function quemPede(campaignId: string): Promise<{ ok: true; quem: Quem } | { ok: false; erro: string }> {
  const v = await exigirAcessoPainel(campaignId);
  if (!v.ok) return v;
  const narrador = v.acesso.role === "narrator";
  return { ok: true, quem: { narrador, meus: new Set(narrador ? [] : await fetchControlledCharacterIdsStrict(campaignId)) } };
}
const manda = (q: Quem, characterId: string | null | undefined) => q.narrador || (!!characterId && q.meus.has(characterId));

/** O passo mais novo de cada ataque pedido. */
async function lerPassos(campaignId: string, campo: "workflowId" | "grupoId", id: string): Promise<TableLogEntry[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq(`payload->>${campo}`, id)
    .in("type", PASSOS).is("deleted_at", null).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const vistos = new Set<string>();
  return ((data ?? []) as TableLogEntry[]).filter((l) => {
    const w = txt(l.payload, "workflowId");
    if (!w || l.payload.troca !== true || vistos.has(w)) return false;
    vistos.add(w);
    return true;
  }).sort((a, b) => (num(a.payload, "grupoIndice") ?? 0) - (num(b.payload, "grupoIndice") ?? 0));
}

/** O registro é de quem atacou; quem só responde não pode assinar por ele. */
function escrever(campaignId: string, q: Quem, base: Pick<TableLogEntry, "visibility">, type: string, payload: P): Promise<TableLogEntry> {
  const dono = txt(payload, "atacanteCharacterId");
  return addLog({ campaignId, characterId: manda(q, dono) ? dono ?? undefined : undefined, type, visibility: base.visibility, payload });
}

const lutadorDe = (t: LinhaToken, characterId = t.character_id): Lutador => ({ tokenId: t.id, characterId, nome: t.nome, pn: t.lado !== "pj" });
const ajusteValido = (n: number) => Number.isFinite(n) && Math.abs(Math.trunc(n)) <= MODIFICADOR_MAX;
const modelo = async (slug: string): Promise<ItemContent | null> => {
  const d = await getItem(slug);
  return d ? normalizeItemContent(d.payload as P) : null;
};
const trilhaDaCena = async (sceneId: string): Promise<EstadoTrilha | null> => trilhaDeJson((await carregarTrilha(sceneId))?.estado);

/** Muda a ficha sobre a versão de agora. */
async function mudarFicha(campaignId: string, characterId: string, mudar: (c: Character) => Character): Promise<void> {
  const r = await getCharacterForCampaign(campaignId, characterId);
  if (r) await updateCharacterSheetPayload(characterId, mudar(normalizeCharacter(r.payload)));
}

/** Com que este token pode se defender. Sem ficha, só Esquivar, sem somar nada. */
async function defesasDoToken(campaignId: string, characterId: string | null, incapaz: boolean, corpoACorpo: boolean): Promise<OpcaoDeDefesa[]> {
  const registro = characterId ? await getCharacterForCampaign(campaignId, characterId) : null;
  if (!registro) return defesasPossiveis({ corpo: 0, reflexos: 0, luta: 0, pdDoEscudo: 0, armaDeAparar: false, incapaz }, corpoACorpo);
  const c = normalizeCharacter(registro.payload);
  const usados = (c.inventario ?? []).filter((i) => i.equipadoDefensivo || i.estado === "empunhado");
  const itens = (await Promise.all([...new Set(usados.map((i) => i.itemSlug))].map(modelo))).filter((i): i is ItemContent => !!i);
  const naMao = new Set(usados.filter((i) => i.estado === "empunhado").map((i) => i.itemSlug));
  return defesasPossiveis({
    corpo: Math.trunc(c.atributos.corpo ?? 0), reflexos: Math.trunc(c.pericias.reflexos ?? 0), luta: Math.trunc(c.pericias.luta ?? 0),
    pdDoEscudo: getEquippedDefenseProfile(c, itens).escudo?.pdAtual ?? 0,
    armaDeAparar: itens.some((i) => naMao.has(i.slug) && i.propertySlugs.includes("aparar")), incapaz,
  }, corpoACorpo);
}
const estaIncapaz = (t: LinhaToken | undefined, trilha: EstadoTrilha | null) =>
  !!t?.condicoes?.includes("inconsciente") || !!trilha?.participantes.find((p) => p.id === t?.id)?.incapaz;

// ── 1. Atacar ───────────────────────────────────────────────────────

export interface PedidoDeAtaque {
  campaignId: string;
  sceneId: string;
  atacanteTokenId: string;
  /** O primeiro é o alvo principal; mais de um só com Rajada. */
  alvos: { tokenId: string; disparos: number }[];
  /** `null` = desarmado. */
  armaInstanceId: string | null;
  /** Trocados no ajuste; sem eles, os da arma. */
  atributoId?: string | null;
  periciaId?: string | null;
  ajuste: number;
  dado: number;
  dadoSobrecarga: number | null;
}

export async function atacarAction(pedido: PedidoDeAtaque): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, sceneId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!dadoNormalValido([pedido.dado]) || (pedido.dadoSobrecarga !== null && !dadoNormalValido([pedido.dadoSobrecarga]))) return { ok: false, erro: "O ataque rola 1d10." };
    if (!ajusteValido(pedido.ajuste)) return { ok: false, erro: "Modificador fora da faixa." };
    const alvos = pedido.alvos.map((a) => ({ ...a, disparos: Math.trunc(a.disparos) }));
    if (!alvos.length || alvos.length > 12 || alvos.some((a) => !(a.disparos >= 1)) || new Set(alvos.map((a) => a.tokenId)).size !== alvos.length) return { ok: false, erro: "Marque um alvo para atacar." };

    const client = await getScopedTableClient();
    const contextos = await Promise.all(alvos.map((a) => client.rpc("read_vtt_action_context", { p_actor_id: pedido.atacanteTokenId, p_target_id: a.tokenId })));
    type Ctx = { sceneId: string; campaignId: string; actorCharacterId: string; alvoTokenId: string | null; alvoCharacterId: string | null; logVisibility: "public" | "gm" };
    const ctx: Ctx[] = [];
    for (const r of contextos) {
      const c = r.data as Ctx | null;
      if (r.error || !c?.alvoTokenId) return { ok: false, erro: r.error?.message ?? "Alvo indisponível." };
      if (c.campaignId !== campaignId || c.sceneId !== sceneId) return { ok: false, erro: "O token não é desta cena." };
      ctx.push(c);
    }
    const [registro, tokens, distancias, acao] = await Promise.all([
      getCharacterForCampaign(campaignId, ctx[0].actorCharacterId), tokensDaCena(sceneId),
      Promise.all(alvos.map((a) => distanciaTokens(sceneId, pedido.atacanteTokenId, a.tokenId))), getCombatAction("atacar"),
    ]);
    const eu = tokens.find((t) => t.id === pedido.atacanteTokenId);
    if (!registro || !eu) return { ok: false, erro: "Você não controla este personagem." };
    const ficha = normalizeCharacter(registro.payload);

    const arma = pedido.armaInstanceId ? ficha.inventario?.find((i) => i.id === pedido.armaInstanceId) : null;
    if (pedido.armaInstanceId && !arma) return { ok: false, erro: "Arma não encontrada no inventário." };
    const item = arma ? await modelo(arma.itemSlug) : null;
    if (arma && !item) return { ok: false, erro: "Esta arma não está no catálogo." };
    const modo = arma?.modoAtaqueEscolhido;
    const alcances = distancias.map((d) => (d === null ? null : item ? weaponRangeAt(item, d, modo) : { allowed: d <= 1, penalty: 0, maximum: 1 }));
    const longe = alcances.find((a) => a && !a.allowed);
    if (longe) return { ok: false, erro: `Alvo fora do alcance (${longe.maximum} m).` };
    const corpoACorpo = !item || ataqueCorpoACorpo(item, modo);

    const disparos = alvos.reduce((s, a) => s + a.disparos, 0);
    const perfil = perfilDaRajada(item, modo);
    if (disparos > (perfil?.max ?? 1)) return { ok: false, erro: "Esta arma não faz essa quantidade de disparos." };
    // O teste é um só: vale a distância do alvo mais longe.
    const maisLonge = distancias.some((d) => d === null) ? null : Math.max(...(distancias as number[]));
    const municao = item?.usesAmmunition ? disparos * municaoPorDisparo(item) : 0;
    const gasto = municao ? consumeAttackAmmo(ficha, [item!], { weaponInstanceId: arma!.id, quantidade: municao }) : null;
    if (gasto?.motivoFalha) return { ok: false, erro: SEM_MUNICAO[gasto.motivoFalha] ?? SEM_MUNICAO.sem_municao };

    const golpe = (n: number, d: number | null) => resolveAttackDetails(ficha, (acao?.payload ?? {}) as CombatActionContent, item, modo,
      { disparos: n, bonusPorDisparo: efeitoDaRajada(perfil, n > 1 ? n : disparos, d).bonusPorDisparo });
    const base = golpe(1, null);
    const atributo = (pedido.atributoId && ATRIBUTOS[pedido.atributoId] ? pedido.atributoId : base.attribute ?? "corpo") as keyof Character["atributos"];
    const pericia = pedido.periciaId === undefined ? base.skill : pedido.periciaId;
    if (pericia && !/^[a-z_]{2,40}$/.test(pericia)) return { ok: false, erro: "Perícia inválida." };

    const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "acao", id: eu.id, pa: PA_DO_ATAQUE }));
    if (!g.ok) return g;
    const antes = g.antes.participantes.find((p) => p.id === eu.id), depois = g.depois.participantes.find((p) => p.id === eu.id);
    const custo: Custo = {
      pa: (depois?.paGasto ?? 0) - (antes?.paGasto ?? 0), abriu: !!antes && !antes.aberto && g.depois !== g.antes,
      municao: gasto?.consumedFromInstanceId ? { instanceId: gasto.consumedFromInstanceId, flechaSlug: gasto.consumedFlechaSlug, quantidade: municao } : null,
      sobrecarga: null,
    };
    const gastar = (c: Character) => (municao ? consumeAttackAmmo(c, [item!], { weaponInstanceId: arma!.id, quantidade: municao }).character : c);
    if (antes) await espelharNasFichas(campaignId, g.antes, g.depois, municao ? { tokenId: eu.id, mudar: gastar } : undefined);
    else if (municao) await mudarFicha(campaignId, ctx[0].actorCharacterId, gastar);

    const parcelasAtaque: Parcela[] = [
      { nome: ATRIBUTOS[atributo], valor: Math.trunc(ficha.atributos[atributo] ?? 0) },
      ...(pericia ? [{ nome: nomePericia(pericia), valor: Math.trunc(ficha.pericias[pericia] ?? 0) }] : []),
    ].filter((x) => x.valor !== 0);
    const ajustesAtaque = ajustesDoAtaque({
      corpoACorpo, correu: antes?.correu === true, distancia: Math.min(0, ...alcances.map((a) => a?.penalty ?? 0)),
      rajada: efeitoDaRajada(perfil, disparos, maisLonge).penalidade, ajuste: Math.trunc(pedido.ajuste),
    });
    const sobrecarga = pedido.dadoSobrecarga !== null && ehMagista(ficha) ? pedido.dadoSobrecarga : null;
    const grupoId = crypto.randomUUID(), atacante = lutadorDe(eu, ctx[0].actorCharacterId);
    const visibility = ctx.some((c) => c.logVisibility === "gm") ? "gm" as const : "public" as const;
    try {
      const logs = await Promise.all(alvos.map((a, i) => {
        const t = tokens.find((x) => x.id === a.tokenId)!, alvo = lutadorDe(t, ctx[i].alvoCharacterId), dano = golpe(a.disparos, distancias[i]);
        return escrever(campaignId, v.quem, { visibility }, "attack_declared", {
          troca: true, source: "vtt_ataque_contestado", sceneId, rodada: g.depois.rodada,
          workflowId: crypto.randomUUID(), grupoId, grupoIndice: i, grupoTamanho: alvos.length,
          atacante, atacanteCharacterId: atacante.characterId, atacanteNome: registro.name, actorTokenId: atacante.tokenId, atacanteEhPn: atacante.pn,
          alvoOriginal: alvo, alvoTokenId: alvo.tokenId, alvoCharacterId: alvo.characterId, alvoNome: alvo.nome,
          armaNome: arma?.itemNome ?? "Desarmado", armaInstanceId: arma?.id ?? null, corpoACorpo, disparos: a.disparos,
          danoFormula: dano.danoBase, tipoDano: dano.tipoDano, subtipoDano: dano.subtipoDano ?? item?.subtiposDanoPossiveis?.[0] ?? null,
          dadosAtaque: [pedido.dado], dadoNormal: pedido.dado, parcelasAtaque, ajustesAtaque, modificadorAtaque: somar(ajustesAtaque),
          periciaAtaque: pericia ? nomePericia(pericia) : null, totalAtaque: pedido.dado + somar(parcelasAtaque) + somar(ajustesAtaque),
          dadoSobrecarga: sobrecarga, sobrecarga: sobrecarga === null ? null : "pendente",
          // O teste e o PA são um só: aparecem no primeiro cartão da Rajada dividida.
          ...(i === 0 ? { paGasto: custo.pa } : {}), ...(municao ? { municaoGasta: a.disparos * municaoPorDisparo(item) } : {}), municaoDoGrupo: municao, custo,
        });
      }));
      return { ok: true, dados: logs };
    } catch (e) {
      await devolver(campaignId, sceneId, eu.id, ctx[0].actorCharacterId, custo).catch(() => undefined);
      throw e;
    }
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao atacar.") };
  }
}

/** Devolve PA, munição e Sobrecarga de um ataque que não aconteceu. */
async function devolver(campaignId: string, sceneId: string, tokenId: string, characterId: string | null, custo: Custo): Promise<void> {
  const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "devolverAcao", id: tokenId, pa: custo.pa, fecha: custo.abriu }));
  const mudar = (c: Character) => {
    const m = custo.municao ? devolverMunicaoDoAtaque(c, custo.municao) : c;
    return custo.sobrecarga ? devolverSobrecarga(m, custo.sobrecarga) ?? m : m;
  };
  const muda = !!custo.municao || !!custo.sobrecarga;
  if (g.ok && g.depois.participantes.some((p) => p.id === tokenId)) await espelharNasFichas(campaignId, g.antes, g.depois, muda ? { tokenId, mudar } : undefined);
  else if (muda && characterId) await mudarFicha(campaignId, characterId, mudar);
}

// ── 2. Dado de Sobrecarga ───────────────────────────────────────────

/** Ficar com o Dado Normal ou trocar pelo de Sobrecarga. A defesa só abre depois disto. */
export async function decidirSobrecargaAction(pedido: { campaignId: string; grupoId: string; usar: boolean; d4?: number[] }): Promise<ResultadoPainel<TableLogEntry[]> & { precisaD4?: number }> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId);
    const p = passos[0]?.payload as P | undefined;
    if (!p || passos.some((l) => l.type !== "attack_declared")) return { ok: false, erro: "Este ataque não está mais disponível." };
    const characterId = txt(p, "atacanteCharacterId"), novo = num(p, "dadoSobrecarga"), normal = num(p, "dadoNormal");
    if (!characterId || !manda(v.quem, characterId)) return { ok: false, erro: "Só quem atacou decide sobre o Dado de Sobrecarga." };
    if (p.sobrecarga !== "pendente" || novo === null || normal === null) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };

    let custo = p.custo as Custo, ficha: Character | null = null;
    if (pedido.usar) {
      const [registro, r] = await Promise.all([getCharacterForCampaign(campaignId, characterId), regras()]);
      if (!registro) return { ok: false, erro: "Personagem indisponível." };
      const c = normalizeCharacter(registro.payload), limite = limiteSobrecarga(c, r?.sobrecarga), precisaD4 = d4DoProximoPonto(c, limite);
      if (precisaD4 && !pedido.d4) return { ok: false, erro: "Role os dados de Integridade.", precisaD4 };
      const cobrado = cobrarSobrecarga(c, limite, pedido.d4);
      ficha = cobrado.character;
      custo = { ...custo, sobrecarga: cobrado.cobranca };
    }
    if (!(await travarPasso(campaignId, pedido.grupoId, "defesa", passos[0].id, { usar: pedido.usar }))) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };
    if (ficha) await updateCharacterSheetPayload(characterId, ficha);
    const dados = await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, "attack_declared", {
      ...l.payload, custo, sobrecarga: pedido.usar ? "usada" : "normal",
      ...(pedido.usar ? { dadosAtaque: [novo], totalAtaque: num(l.payload, "totalAtaque")! - normal + novo } : {}),
    })));
    return { ok: true, dados };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao decidir o Dado de Sobrecarga.") };
  }
}

// ── 3. Defender ─────────────────────────────────────────────────────

export interface DefesaDisponivel { tokenId: string; nome: string; opcoes: OpcaoDeDefesa[] }
/** O que quem pergunta pode responder a este ataque: pelo alvo e por quem está ao lado dele com escudo. */
export async function opcoesDeDefesaAction(params: { campaignId: string; workflowId: string }): Promise<ResultadoPainel<{ alvo: DefesaDisponivel | null; aliados: DefesaDisponivel[] }>> {
  const { campaignId } = params;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const p = (await lerPassos(campaignId, "workflowId", params.workflowId))[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    const sceneId = txt(p, "sceneId")!, alvo = p.alvoOriginal as Lutador, corpoACorpo = p.corpoACorpo === true, atacante = txt(p, "actorTokenId");
    const [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaDaCena(sceneId)]);
    const doAlvo = manda(v.quem, alvo.characterId)
      ? { tokenId: alvo.tokenId, nome: alvo.nome, opcoes: await defesasDoToken(campaignId, alvo.characterId, estaIncapaz(tokens.find((t) => t.id === alvo.tokenId), trilha), corpoACorpo) } : null;
    // Só um PJ entra na frente de outro, com Reação própria, e uma única vez.
    const perto = alvo.pn || p.bloqueioFalhou ? [] : tokens.filter((t) => t.lado === "pj" && t.id !== alvo.tokenId && t.id !== atacante && manda(v.quem, t.character_id) && !!t.character_id
      && !estaIncapaz(t, trilha) && reacoesDe(trilha, t.id) > 0);
    const aliados = (await Promise.all(perto.map(async (t): Promise<DefesaDisponivel | null> => {
      const d = await distanciaTokens(sceneId, t.id, alvo.tokenId);
      if (d === null || d > 1) return null;
      const opcoes = (await defesasDoToken(campaignId, t.character_id, false, corpoACorpo)).filter((o) => o.tipo === "bloquear");
      return opcoes.length ? { tokenId: t.id, nome: t.nome, opcoes } : null;
    }))).filter((x): x is DefesaDisponivel => !!x);
    return { ok: true, dados: { alvo: doAlvo, aliados } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler as defesas.") };
  }
}
/** Quem não está na trilha não conta Reações. */
function reacoesDe(trilha: EstadoTrilha | null, tokenId: string): number {
  const p = trilha?.participantes.find((x) => x.id === tokenId);
  return p ? reacoesRestantes(p) : 1;
}

export interface PedidoDeDefesa {
  campaignId: string;
  workflowId: string;
  /** `null` = não se defende. */
  defesa: TipoDeDefesa | null;
  /** Quem bloqueia no lugar do alvo. */
  porTokenId?: string | null;
  reacao: boolean;
  ajuste: number;
  dado: number | null;
}

export async function defenderAction(pedido: PedidoDeDefesa): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined;
    if (!p || passo.type === "attack_cancelled") return { ok: false, erro: "Este ataque não está mais disponível." };
    if (passo.type !== "attack_declared") return { ok: false, erro: "A defesa já foi registrada." };
    if (p.sobrecarga === "pendente") return { ok: false, erro: "Quem atacou ainda decide sobre o Dado de Sobrecarga." };
    if (!ajusteValido(pedido.ajuste)) return { ok: false, erro: "Modificador fora da faixa." };
    const sceneId = txt(p, "sceneId")!, alvo = p.alvoOriginal as Lutador, total = num(p, "totalAtaque")!;
    const [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaDaCena(sceneId)]);

    let por: Lutador | null = null;
    if (pedido.porTokenId) {
      const t = tokens.find((x) => x.id === pedido.porTokenId);
      if (!t || !manda(v.quem, t.character_id)) return { ok: false, erro: "Você não controla quem vai bloquear." };
      if (pedido.defesa !== "bloquear" || alvo.pn || t.id === alvo.tokenId) return { ok: false, erro: "Só Bloquear protege outra pessoa." };
      if (p.bloqueioFalhou) return { ok: false, erro: "Alguém já tentou bloquear este ataque." };
      const d = await distanciaTokens(sceneId, t.id, alvo.tokenId);
      if (d === null || d > 1) return { ok: false, erro: "Quem bloqueia precisa estar ao lado do alvo." };
      if (reacoesDe(trilha, t.id) < 1) return { ok: false, erro: `${t.nome} não tem Reação para bloquear.` };
      por = lutadorDe(t);
    } else if (!manda(v.quem, alvo.characterId)) return { ok: false, erro: "Só quem controla o alvo (ou o narrador) escolhe a defesa." };

    const quem = por ?? alvo;
    let parcelas: Parcela[] = [], ajustes: Parcela[] = [], dado: number | null = null, totalDefesa: number | null = null, reacao = false;
    if (pedido.defesa) {
      const opcoes = await defesasDoToken(campaignId, quem.characterId, estaIncapaz(tokens.find((t) => t.id === quem.tokenId), trilha), p.corpoACorpo === true);
      const op = opcoes.find((o) => o.tipo === pedido.defesa);
      if (!op) return { ok: false, erro: `${quem.nome} não pode usar ${NOME_DA_DEFESA[pedido.defesa]} agora.` };
      dado = (v.quem.narrador ? await dadoProposto(campaignId, workflowId) : null) ?? pedido.dado;
      if (dado === null || !dadoNormalValido([dado])) return { ok: false, erro: "A defesa rola 1d10." };
      reacao = por !== null || (pedido.reacao && reacoesDe(trilha, quem.tokenId) > 0);
      parcelas = op.parcelas;
      ajustes = ajustesDaDefesa({ reacao, ajuste: Math.trunc(pedido.ajuste) });
      totalDefesa = dado + somar(parcelas) + somar(ajustes);
    }
    const r = desfecho(total, pedido.defesa ? { tipo: pedido.defesa, total: totalDefesa! } : null);
    const falhou = !!por && r.acertou;
    // Quem protege tem a própria trava: se não conseguir, o alvo ainda se defende.
    if (por && !(await travarPasso(campaignId, `${workflowId}:aliado`, "defesa", passo.id, { por: por.tokenId }))) return { ok: false, erro: "Alguém já tentou bloquear este ataque." };
    if (!falhou && !(await travarPasso(campaignId, workflowId, "defesa", passo.id, { totalDefesa, margem: r.margem }))) return { ok: false, erro: "A defesa já foi registrada." };
    if (reacao) {
      const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "reagir", id: quem.tokenId }));
      if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(() => undefined);
    }
    if (falhou) return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_declared", { ...p, bloqueioFalhou: por }) };
    return {
      ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_defended", {
        ...p, defesaTipo: pedido.defesa, defesaNome: pedido.defesa ? NOME_DA_DEFESA[pedido.defesa] : "Sem defesa", defesaOrigem: "rolagem",
        dadosDefesa: dado === null ? [] : [dado], parcelasDefesa: parcelas, ajustesDefesa: ajustes, modificadorDefesa: somar(ajustes), totalDefesa,
        usouReacao: reacao, bloqueadoPor: por, bloqueou: r.bloqueou, acertou: r.acertou, margem: r.margem, faixaMargem: r.faixa, regioesPermitidas: r.regioes,
        // O golpe interceptado é de quem bloqueou: escudo, armadura e PV dele.
        ...(por ? { alvoTokenId: por.tokenId, alvoCharacterId: por.characterId, alvoNome: por.nome } : {}),
      }),
    };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao defender.") };
  }
}

/** A defesa automática guarda o dado que caiu: recarregar a página não rola outro. */
async function dadoProposto(campaignId: string, workflowId: string): Promise<number | null> {
  const client = await getScopedTableClient();
  const { data } = await client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defense_proposed")
    .eq("payload->>workflowId", workflowId).limit(1);
  return num(((data as { payload: P }[] | null) ?? [])[0]?.payload ?? {}, "dado");
}

/** Narrador: registra a defesa que o PN rolou sozinho. Só ele vê, até liberar. */
export async function proporDefesaAction(pedido: { campaignId: string; workflowId: string; defesa: TipoDeDefesa; reacao: boolean; dado: number }): Promise<ResultadoPainel<TableLogEntry | null>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador defende pelos PN." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0];
    if (passo?.type !== "attack_declared" || !dadoNormalValido([pedido.dado]) || !(pedido.defesa in NOME_DA_DEFESA)) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!(await travarPasso(campaignId, workflowId, "proposta", passo.id, { dado: pedido.dado }))) return { ok: true, dados: null };
    return { ok: true, dados: await addLog({
      campaignId, type: "attack_defense_proposed", visibility: "gm",
      payload: { workflowId, defesa: pedido.defesa, reacao: pedido.reacao === true, dado: pedido.dado },
    }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao registrar a defesa.") };
  }
}

// ── Cancelar e recusar ──────────────────────────────────────────────

/** Antes da defesa, quem atacou volta atrás ou o narrador recusa: nada é gasto. */
export async function cancelarAtaqueAction(pedido: { campaignId: string; grupoId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId), p = passos[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!manda(v.quem, txt(p, "atacanteCharacterId"))) return { ok: false, erro: "Só quem atacou (ou o narrador) cancela." };
    if (passos.some((l) => l.type !== "attack_declared")) return { ok: false, erro: "A defesa já foi registrada." };
    for (const l of passos) {
      if (!(await travarPasso(campaignId, txt(l.payload, "workflowId")!, "defesa", l.id, { cancelado: true }))) return { ok: false, erro: "A defesa já foi registrada." };
    }
    const custo = p.custo as Custo;
    await devolver(campaignId, txt(p, "sceneId")!, txt(p, "actorTokenId")!, txt(p, "atacanteCharacterId"), { ...custo, sobrecarga: lerCobranca(custo.sobrecarga) });
    return { ok: true, dados: await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, "attack_cancelled", { ...l.payload, recusado: v.quem.narrador && !(p.atacante as Lutador).pn }))) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao cancelar o ataque.") };
  }
}
