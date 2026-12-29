"use server";

/**
 * Combate — a escrita no servidor.
 *
 * O cliente manda o COMANDO ("andei 6 m"), nunca o estado pronto: com
 * vários turnos abertos ao mesmo tempo, duas pessoas gravam no mesmo
 * segundo, e reaplicar um comando sobre a trilha mais nova sempre dá
 * certo. Um estado pronto apagaria a jogada do outro.
 *
 * PA e Reações moram na trilha E na ficha. Aqui a trilha é gravada
 * primeiro e a ficha acompanha; o caminho contrário (ataque pelo
 * Console, chat) é `sincronizarCombateAction`.
 */

import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { fetchControlledCharacterIdsStrict } from "@/lib/campaign/session";
import { renovarRecursosDaRodadaVtt } from "@/lib/table/renovarRodadaVtt";
import { carregarTrilha, expirarMarcasDaCena, iniciarTrilha, type TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import {
  DEFESAS_PREFERIDAS, type ChavesDoCombate, alvoDoComando, aplicarComando, comecarCombate, ehDeEfeito, ehDoNarrador, participanteNovo, receberDaFicha,
  type ComandoCombate, type QuemEntra,
  doRedline,
} from "../combate/modelo";
import type { EstadoTrilha, Lado } from "../combate/modelo";
import { efeitoDeJson, marcadorDeJson } from "../combate/efeitos";
import { magiaDoCombate } from "../combate/magias";
import { ESTADO_LIMPO, espelhar, espelhoDaFicha, espelhoDoToken, estadoDeJson, maquinaDeJson, marcaDeJson, pedidoDeJson } from "../combate/estado";
import { participanteDeJson, trilhaDeJson, trilhaParaJson } from "../combate/serializacao";
import { trazerDaFicha } from "./corpoServidor";
import { levarPrazos } from "./criticoServidor";
import { cenaEhDaCampanha, espelharNasFichas, gravar, papel, recursosDaFicha, registrar, regras, tokensDaCena, type LinhaToken } from "./combateServidor";

type Resultado = { ok: true; dados: TrilhaPersistida | null } | { ok: false; erro: string };
const falha = (erro: string): Resultado => ({ ok: false, erro });

async function quemEntra(tokens: readonly LinhaToken[]): Promise<QuemEntra[]> {
  const ids = [...new Set(tokens.map((t) => t.character_id).filter((id): id is string => !!id))];
  const fichas = new Map<string, unknown>();
  if (ids.length > 0) {
    const client = await getScopedTableClient();
    const { data } = await client.from("characters").select("id, payload").in("id", ids);
    for (const f of (data as { id: string; payload: unknown }[] | null) ?? []) fichas.set(f.id, f.payload);
  }
  const r = ids.length > 0 ? await regras() : null;
  return tokens.map((t) => {
    const base: QuemEntra = {
      id: t.id, nome: t.nome, lado: t.lado,
      incapaz: t.condicoes?.includes("inconsciente") ? { motivo: "Inconsciente" } : null, estado: espelhar(ESTADO_LIMPO, espelhoDoToken(t.condicoes), t.lado === "pj", 1, false).estado,
    };
    const payload = t.character_id ? fichas.get(t.character_id) : undefined;
    if (!payload) return base;
    try {
      const x = recursosDaFicha(payload, r), f = x.trilha, estado = espelhar(ESTADO_LIMPO, espelhoDaFicha(x.character, x.derived.pe_max), t.lado === "pj", 1, false).estado;
      return { ...base, estado, incapaz: estado.queda || estado.cond.inconsciente ? { motivo: "Inconsciente" } : base.incapaz, paTotal: f.paTotal, paGasto: f.paGasto, reacoesTotal: f.reacoesTotal, desloc: f.desloc };
    } catch { return base; }
  });
}

/** Quanto este efeito tira do começo da rodada. */
const paQueFalta = (magia: string): number => (magia === "cognitiva_ruido_mental" ? 1 : magiaDoCombate(magia)?.perdePa ?? 0);
/** Zera a ficha de todos para a rodada e traz de volta o que ela disser (crédito do Caçador, condições que tiram PA). */
async function virarRodadaNasFichas(campaignId: string, sceneId: string, estado: EstadoTrilha): Promise<TrilhaPersistida | null> {
  const tokens = await tokensDaCena(sceneId, estado.participantes.map((p) => p.id));
  const characterIds = tokens.map((t) => t.character_id).filter((id): id is string => !!id);
  if (characterIds.length === 0) return null;
  await renovarRecursosDaRodadaVtt({ campaignId, characterIds, rodada: estado.rodada });
  const fichas = new Map((await quemEntra(tokens)).map((q) => [q.id, q]));
  // Ruído Mental ou granada em quem já tinha agido: a rodada começa com PA a menos.
  const atrasados = (e: EstadoTrilha) => e.efeitos.filter((x) => x.em && paQueFalta(x.magia) > 0).reduce((s, x) => {
    const p = s.participantes.find((y) => y.id === x.em), y = aplicarComando(s, { t: "tirarEfeito", efeitoId: x.id });
    return p ? aplicarComando(y, { t: "pa", id: p.id, gasto: Math.min(p.paTotal, p.paGasto + paQueFalta(x.magia)) }) : y;
  }, e);
  const r = await gravar(sceneId, (e) => atrasados(tokens.filter((t) => t.character_id).reduce((s, t) => {
    const q = fichas.get(t.id);
    if (!q || q.paTotal === undefined) return s;
    return receberDaFicha(s, t.id, { paTotal: q.paTotal + doRedline(s, t.id), paGasto: q.paGasto ?? 0, reacoesTotal: q.reacoesTotal ?? 0, reacoesGastas: 0, desloc: q.desloc ?? 10 }, false);
  }, e)));
  if (r.ok && r.antes.efeitos.length !== r.depois.efeitos.length) await espelharNasFichas(campaignId, r.antes, r.depois).catch(() => undefined);
  return r.ok ? r.trilha : null;
}

export async function comecarCombateAction(params: {
  campaignId: string; sceneId: string; tokenIds: string[]; surpreende: Lado | null; chaves: ChavesDoCombate;
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador começa o combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const tokens = await tokensDaCena(params.sceneId, params.tokenIds);
    if (tokens.length === 0) return falha("Escolha pelo menos um participante.");
    // A ordem é a que o narrador vê na janela; ela não muda durante o combate.
    const ordem = new Map(params.tokenIds.map((id, i) => [id, i]));
    tokens.sort((a, b) => ordem.get(a.id)! - ordem.get(b.id)!);
    const estado = comecarCombate((await quemEntra(tokens)).map((q) => ({ ...q, paGasto: 0 })), params.surpreende, {
      defesaAutomatica: params.chaves?.defesaAutomatica !== false, liberacaoAutomatica: params.chaves?.liberacaoAutomatica !== false,
    });
    const r = await iniciarTrilha({ sceneId: params.sceneId, estado: trilhaParaJson(estado) });
    if (!r.ok) return falha(r.erro ?? "Falha ao começar o combate.");
    await registrar(params.campaignId, null, estado);
    const renovada = await virarRodadaNasFichas(params.campaignId, params.sceneId, estado).catch(() => null);
    return { ok: true, dados: renovada ?? r.trilha ?? null };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao começar o combate.");
  }
}

function comandoValido(c: unknown): ComandoCombate | null {
  if (!c || typeof c !== "object") return null;
  const b = c as Record<string, unknown>;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const id = typeof b.id === "string";
  switch (b.t) {
    case "pa": return id && num(b.gasto) ? { t: "pa", id: b.id as string, gasto: b.gasto as number } : null;
    case "reacoes": return id && num(b.gastas) ? { t: "reacoes", id: b.id as string, gastas: b.gastas as number } : null;
    case "acao": return id && num(b.pa) && (b.pa as number) >= 0 ? { t: "acao", id: b.id as string, pa: Math.trunc(b.pa as number) } : null;
    case "mover": {
      const formas = ["andar", "correr", "manobrar", "saltar", "esconder", "magia"] as const;
      return id && num(b.metros) ? { t: "mover", id: b.id as string, metros: b.metros as number, forma: formas.find((f) => f === b.forma), ...(typeof b.impulso === "string" ? { impulso: b.impulso } : {}) } : null;
    }
    case "postura": return id && (b.qual === null || b.qual === "defensiva" || b.qual === "ofensiva") ? { t: "postura", id: b.id as string, qual: b.qual } : null;
    case "preparar": return id && num(b.pa) ? { t: "preparar", id: b.id as string, pa: Math.trunc(b.pa as number) } : null;
    case "marca": { const [marca] = marcaDeJson(b.marca); return id && marca ? { t: "marca", id: b.id as string, marca } : null; }
    case "tirarMarca": return id && typeof b.marcaId === "string" ? { t: "tirarMarca", id: b.id as string, marcaId: b.marcaId } : null;
    case "mudarEstado": {
      const m = b.mudar && typeof b.mudar === "object" ? b.mudar as Record<string, unknown> : null;
      if (!id || !m) return null;
      const x = estadoDeJson(m);
      return { t: "mudarEstado", id: b.id as string, mudar: { ...("oculto" in m ? { oculto: x.oculto } : {}), ...("agarra" in m ? { agarra: x.agarra } : {}), ...("secundario" in m ? { secundario: x.secundario } : {}), ...("caidas" in m ? { caidas: x.caidas } : {}) } };
    }
    case "pedir": { const [pedido] = pedidoDeJson(b.pedido); return id && typeof b.alvo === "string" && num(b.pa) && pedido?.faz === "reduzir" ? { t: "pedir", id: b.id as string, alvo: b.alvo, pa: Math.max(0, Math.trunc(b.pa as number)), pedido } : null; }
    case "conter": return id && typeof b.alvo === "string" && num(b.pa) ? { t: "conter", id: b.id as string, alvo: b.alvo, pa: Math.max(0, Math.trunc(b.pa as number)) } : null;
    case "chamar": return id && Array.isArray(b.pecas) ? { t: "chamar", id: b.id as string, pecas: b.pecas.filter((x): x is string => typeof x === "string").slice(0, 3) } : null;
    case "acender": { const a = b.arma as { id?: unknown; nome?: unknown } | null; return id && typeof a?.id === "string" && typeof a.nome === "string" ? { t: "acender", id: b.id as string, arma: { id: a.id, nome: a.nome.slice(0, 80) } } : null; }
    case "impulso": return id && typeof b.contra === "string" ? { t: "impulso", id: b.id as string, contra: b.contra } : null;
    case "abrirFim": case "fecharFim": return { t: b.t };
    case "gatilho": case "encerrar": case "atrair": return id ? { t: b.t, id: b.id as string } : null;
    case "chave": return (b.qual === "defesa" || b.qual === "liberacao") && typeof b.ligada === "boolean" ? { t: "chave", qual: b.qual, ligada: b.ligada } : null;
    case "preferida": {
      const defesa = DEFESAS_PREFERIDAS.find((d) => d === b.defesa);
      return id && defesa ? { t: "preferida", id: b.id as string, defesa } : null;
    }
    case "maquina": return id && (b.maquina === null || maquinaDeJson(b.maquina)) ? { t: "maquina", id: b.id as string, maquina: maquinaDeJson(b.maquina) } : null;
    case "lentos": case "rapidos": case "rodada": case "tregua": case "retomar": return { t: b.t };
    // Só para desfazer: devolve o efeito que a pessoa acabou de tirar.
    case "porEfeito": { const efeito = efeitoDeJson(b.efeito); return efeito ? { t: "porEfeito", efeito } : null; }
    case "tirarEfeito": return typeof b.efeitoId === "string" ? { t: "tirarEfeito", efeitoId: b.efeitoId } : null;
    case "mudarEfeito": {
      const m = b.mudar && typeof b.mudar === "object" ? b.mudar as Record<string, unknown> : null, conta = (v: unknown) => num(v) && (v as number) >= 0 && (v as number) <= 999;
      // Da tela só vêm a Durabilidade e o "já usei nesta rodada"; o resto é do servidor.
      return typeof b.efeitoId === "string" && m && (conta(m.pd) || conta(m.usadoEm) || m.usadoEm === null || typeof m.feito === "boolean" || Array.isArray(m.gente))
        // Junto do "feito", o Enlace manda onde o marcador está.
        ? { t: "mudarEfeito", efeitoId: b.efeitoId, mudar: { ...(Array.isArray(m.gente) ? { gente: m.gente.filter((x): x is string => typeof x === "string").slice(0, 40) } : {}), ...(conta(m.pd) ? { pd: Math.trunc(m.pd as number) } : {}), ...(conta(m.usadoEm) || m.usadoEm === null ? { usadoEm: m.usadoEm as number | null } : {}), ...(typeof m.feito === "boolean" ? { feito: m.feito } : {}), ...("marca" in m ? { marca: marcadorDeJson(m.marca) } : {}) } } : null;
    }
    case "restaurar": {
      const participante = participanteDeJson(b.participante);
      return participante && num(b.rodada) ? { t: "restaurar", rodada: b.rodada as number, participante } : null;
    }
    default: return null;
  }
}

export async function aplicarNoCombateAction(params: {
  campaignId: string; sceneId: string; comando: ComandoCombate;
}): Promise<Resultado> {
  const quem = await papel(params.campaignId);
  if (!quem) return falha("Você não tem acesso a esta campanha.");
  const comando = comandoValido(params.comando);
  if (!comando) return falha("Ação inválida.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    if (quem !== "narrator") {
      if (ehDoNarrador(comando)) return falha("Só o narrador passa a rodada.");
      const meus = await fetchControlledCharacterIdsStrict(params.campaignId);
      let ids = [alvoDoComando(comando)].filter((x): x is string => !!x);
      if (ehDeEfeito(comando)) {
        const e = comando.t === "porEfeito" ? comando.efeito : trilhaDeJson((await carregarTrilha(params.sceneId))?.estado)?.efeitos.find((x) => x.id === comando.efeitoId);
        ids = e ? [e.de, ...(e.em ? [e.em] : [])] : [];
      }
      const tokens = ids.length ? await tokensDaCena(params.sceneId, ids) : [];
      if (!tokens.some((t) => t.character_id && meus.includes(t.character_id))) return falha("Você só pode agir pelos personagens que controla.");
    }
    const r = await gravar(params.sceneId, (e) => aplicarComando(e, comando));
    if (!r.ok) return falha(r.erro);
    if (r.depois === r.antes) return { ok: true, dados: r.trilha };
    await registrar(params.campaignId, r.antes, r.depois);
    if (comando.t === "rodada") {
      await expirarMarcasDaCena({ sceneId: params.sceneId, rodadaAtual: r.depois.rodada, combateEncerrado: false }).catch(() => 0);
      const renovada = await virarRodadaNasFichas(params.campaignId, params.sceneId, r.depois).catch(() => null);
      return { ok: true, dados: await levarPrazos(params.campaignId, params.sceneId, r.antes, r.depois) ?? renovada ?? r.trilha };
    }
    await espelharNasFichas(params.campaignId, r.antes, r.depois).catch(() => undefined);
    return { ok: true, dados: await levarPrazos(params.campaignId, params.sceneId, r.antes, r.depois) ?? r.trilha };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao atualizar o combate.");
  }
}

/** Narrador: põe quem chegou depois e tira quem saiu. Quem fica não muda de lugar. */
export async function elencoDoCombateAction(params: {
  campaignId: string; sceneId: string; entram?: string[]; saem?: string[];
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador muda quem está no combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const novos = params.entram?.length ? await quemEntra(await tokensDaCena(params.sceneId, params.entram)) : [];
    const saem = new Set(params.saem ?? []);
    const r = await gravar(params.sceneId, (e) => {
      const ficam = e.participantes.filter((p) => !saem.has(p.id));
      const entram = novos.filter((q) => !e.participantes.some((p) => p.id === q.id)).map(participanteNovo);
      if (entram.length === 0 && ficam.length === e.participantes.length) return e;
      const participantes = [...ficam, ...entram];
      // Combate sem ninguém não existe: o narrador encerra.
      if (participantes.length === 0) return e;
      return { ...e, participantes, agindoId: participantes.some((p) => p.id === e.agindoId) ? e.agindoId : null };
    });
    return r.ok ? { ok: true, dados: r.trilha } : falha(r.erro);
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao mudar o combate.");
  }
}

/** Desfazer do narrador depois de passar a janela, a rodada ou encerrar: volta ao estado guardado. */
export async function restaurarCombateAction(params: {
  campaignId: string; sceneId: string; estado: unknown;
}): Promise<Resultado> {
  if ((await papel(params.campaignId)) !== "narrator") return falha("Só o narrador volta a rodada.");
  const alvo = trilhaDeJson(params.estado);
  if (!alvo) return falha("Não dá para voltar este combate.");
  try {
    if (!(await cenaEhDaCampanha(params.campaignId, params.sceneId))) return falha("Cena indisponível.");
    const atual = await carregarTrilha(params.sceneId);
    if (!atual) {
      const vivos = new Set((await tokensDaCena(params.sceneId)).map((t) => t.id));
      const participantes = alvo.participantes.filter((p) => vivos.has(p.id));
      if (participantes.length === 0) return falha("Ninguém daquele combate está mais na cena.");
      const estado = { ...alvo, participantes, agindoId: vivos.has(alvo.agindoId ?? "") ? alvo.agindoId : null };
      const r = await iniciarTrilha({ sceneId: params.sceneId, estado: trilhaParaJson(estado) });
      if (!r.ok) return falha(r.erro ?? "Falha ao retomar o combate.");
      await registrar(params.campaignId, null, estado);
      return { ok: true, dados: r.trilha ?? null };
    }
    const r = await gravar(params.sceneId, () => alvo);
    if (!r.ok) return falha(r.erro);
    await espelharNasFichas(params.campaignId, r.antes, r.depois).catch(() => undefined);
    return { ok: true, dados: await levarPrazos(params.campaignId, params.sceneId, r.antes, r.depois) ?? r.trilha };
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao voltar a rodada.");
  }
}

/** A ficha mudou fora da barra (ataque, Console, chat): traz PA e Reações para a trilha. */
export async function sincronizarCombateAction(params: {
  campaignId: string; sceneId: string; tokenId: string;
}): Promise<Resultado> {
  if (!(await papel(params.campaignId))) return falha("Você não tem acesso a esta campanha.");
  try {
    const g = await trazerDaFicha(params.campaignId, params.sceneId, params.tokenId);
    return g.ok ? { ok: true, dados: g.trilha } : falha(g.erro);
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Falha ao ler a ficha.");
  }
}
