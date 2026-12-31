"use server";

/**
 * Colapso, condições, Ferimentos e o fim da rodada no combate.
 *
 * Do navegador vêm a escolha e as faces dos dados. Cada pessoa mexe só em
 * quem controla; o que alguém faz por outro vira um pedido, que a mesa do
 * narrador leva à ficha.
 */

import "server-only";
import { consumeItemCharge, normalizeCharacter, normalizeItemContent, type Character } from "@/lib/character";
import { comMarcador, stabilizeCollapse } from "@/lib/character/collapse";
import { limiteSobrecarga } from "@/lib/character/rupturaV12";
import { cobrarSobrecarga, d4DoProximoPonto } from "@/lib/character/sobrecargaCobranca";
import { getItemUsePaCost } from "@/lib/character/itemUse";
import { ehMagista } from "../combate/arsenal";
import { paDoSaque } from "../combate/arsenalNoMapa";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { getItem } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import type { TrilhaPersistida } from "@/lib/vtt/sceneStorage";
import {
  CD_DO_VENENO, EFEITOS_DO_FIM, dadoDoFim, emColapso, nomeDoFerimento, pendenteNoFim, quedasDe, testaNoFim, testarQueda, ultimoTeste,
  type EfeitoDoFim, type Ferimento, type Queda, type ResultadoDoFim,
  ajustesDoTeste,
} from "../combate/estado";
import { aplicarComando, type EstadoTrilha } from "../combate/modelo";
import { mensagemDeErro } from "../painel/acoes/comum";
import { cenaEhDaCampanha, espelharNasFichas, gravar, regras, tokensDaCena } from "./combateServidor";
import { comCondicao, condicao, mudarFichaDoToken, mudarPv, semCondicao, trazerDaFicha } from "./corpoServidor";
import { lutadorDe, manda, quemPede, trilhaDaCena, type Quem } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

type Resultado = { ok: true; dados: TrilhaPersistida | null } | { ok: false; erro: string };
const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });
const face = (d: unknown, lados: number): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= lados;
const de = (e: EstadoTrilha | null, id: string) => e?.participantes.find((p) => p.id === id);

async function entrar(campaignId: string, sceneId: string, tokenId?: string): Promise<{ ok: true; quem: Quem } | { ok: false; erro: string }> {
  const v = await quemPede(campaignId);
  if (!v.ok) return v;
  if (!(await cenaEhDaCampanha(campaignId, sceneId))) return nao("Cena indisponível.");
  if (tokenId && !v.quem.narrador) {
    const [t] = await tokensDaCena(sceneId, [tokenId]);
    if (!t || !manda(v.quem, t.character_id)) return nao("Você só pode agir pelos personagens que controla.");
  }
  return v;
}
async function tentar(erro: string, f: () => Promise<Resultado>): Promise<Resultado> {
  try { return await f(); } catch (e) { return nao(mensagemDeErro(e, erro)); }
}

/** O marcador na ficha, do jeito que ficou na trilha. */
const recursoDe = (dim: Queda["dim"]) => (dim === "mente" ? "pe" as const : "pv" as const);
const naFicha = (q: Queda) => (c: Character): Character => comMarcador(c, recursoDe(q.dim), { segmentos: q.seg, estabilizado: q.estavel, desfecho: q.fim }, new Date().toISOString());
/** `antes`: o que a mesma gravação faz na ficha primeiro. */
const porQueda = async (campaignId: string, sceneId: string, tokenId: string, q: Queda, antes: (c: Character) => Character = (c) => c): Promise<Resultado> => {
  await mudarFichaDoToken(campaignId, tokenId, (c) => naFicha(q)(antes(c)));
  const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "queda", id: tokenId, queda: q }));
  return g.ok ? { ok: true, dados: g.trilha } : g;
};

/** O teste de Colapso: no fim da rodada, ou na hora em que o marcador enche. `sobrecarga`: `dado` é o Dado de Sobrecarga, e trocar custa 1 ponto. */
export async function testarColapsoAction(p: { campaignId: string; sceneId: string; tokenId: string; dim: Queda["dim"]; dado: number; sobrecarga?: { d4: number[] } | null }): Promise<Resultado> {
  return tentar("Falha ao testar o Colapso.", async () => {
    const v = await entrar(p.campaignId, p.sceneId, p.tokenId);
    if (!v.ok) return v;
    if (!face(p.dado, 10)) return nao("Rolagem inválida.");
    const trilha = await trilhaDaCena(p.sceneId), q = de(trilha, p.tokenId), antes = q && quedasDe(q.estado).find((x) => x.dim === p.dim);
    if (!trilha || !q || !emColapso(antes) || !(ultimoTeste(antes) || (trilha.fim && testaNoFim(antes, trilha.rodada)))) return nao("Este teste já foi feito.");
    const [token] = await tokensDaCena(p.sceneId, [p.tokenId]);
    let cobrar: ((c: Character) => Character) | undefined;
    if (p.sobrecarga) {
      const registro = token?.character_id ? await getCharacterForCampaign(p.campaignId, token.character_id) : null, ficha = registro && normalizeCharacter(registro.payload);
      if (!ficha || !ehMagista(ficha)) return nao("Só magistas usam o Dado de Sobrecarga.");
      const regra = (await regras())?.sobrecarga, d4 = Array.isArray(p.sobrecarga.d4) ? p.sobrecarga.d4 : [];
      if (d4.length < d4DoProximoPonto(ficha, limiteSobrecarga(ficha, regra)) || !d4.every((d) => face(d, 4))) return nao("Role os dados de Integridade.");
      cobrar = (c) => cobrarSobrecarga(c, limiteSobrecarga(c, regra), d4).character;
    }
    const nova = testarQueda(antes, p.dado, trilha.rodada), r = await porQueda(p.campaignId, p.sceneId, p.tokenId, nova, cobrar), t = nova.teste!;
    if (!r.ok) return r;
    await addLog({
      campaignId: p.campaignId, characterId: token?.character_id ?? undefined, type: nova.fim ? "collapse_outcome" : t.passou ? "collapse_held" : "collapse_advanced", visibility: "public",
      payload: { characterNome: q.nome, tipo: nova.dim === "corpo" ? "pv" : "pe", segmentos: nova.seg, dados: [t.dado], total: t.total, desfecho: nova.fim,
        motivo: (p.sobrecarga ? "Dado de Sobrecarga. " : "") + (t.ultimo ? `Último teste: ${t.dado}` : `${nova.dim === "corpo" ? "Corpo" : "Mente"}: ${t.dado} ${nova.bonus < 0 ? "–" : "+"} ${Math.abs(nova.bonus)} = ${t.total}`) },
    }).catch(seguirSem("corpoActions.addLog", null));
    return r;
  });
}

/** Ajuste à mão: segmentos, marcador de um PN, estabilizar. Mexer no marcador tira o desfecho. */
export async function mudarColapsoAction(p: { campaignId: string; sceneId: string; tokenId: string; /** Sem ela, o Colapso principal. */ dim?: Queda["dim"]; mudar: { seg?: number; estavel?: boolean; marcador?: boolean } }): Promise<Resultado> {
  return tentar("Falha ao mudar o Colapso.", async () => {
    const v = await entrar(p.campaignId, p.sceneId, p.tokenId);
    if (!v.ok) return v;
    const quem = de(await trilhaDaCena(p.sceneId), p.tokenId), q = quem && quedasDe(quem.estado).find((x) => !p.dim || x.dim === p.dim);
    if (!q) return nao("Ninguém está em Colapso aqui.");
    if (p.mudar.marcador !== undefined && !v.quem.narrador) return nao("Só o narrador usa o marcador num PN.");
    const seg = face(p.mudar.seg, 3) || p.mudar.seg === 0 ? p.mudar.seg! : q.seg;
    return porQueda(p.campaignId, p.sceneId, p.tokenId, { ...q, seg, estavel: p.mudar.estavel ?? q.estavel, marcador: p.mudar.marcador ?? q.marcador, fim: null, resistiu: seg === q.seg && q.resistiu });
  });
}

/** Põe, tira ou muda o nível de uma condição de quem a pessoa controla. */
export async function condicaoAction(p: { campaignId: string; sceneId: string; tokenId: string; slug: string; por: boolean; nivel?: number | null }): Promise<Resultado> {
  return tentar("Falha ao mudar a condição.", async () => {
    const v = await entrar(p.campaignId, p.sceneId, p.tokenId);
    if (!v.ok) return v;
    if (typeof p.slug !== "string" || !/^[a-z_]{2,40}$/.test(p.slug)) return nao("Condição inválida.");
    await condicao(p.campaignId, p.tokenId, p.slug, p.por === true, face(p.nivel, 3) ? p.nivel : null);
    // Solto, ninguém mais segura.
    if (p.slug === "agarrado" && p.por !== true) await gravar(p.sceneId, (e) => e.participantes.filter((x) => x.estado.agarra === p.tokenId).reduce((x, q) => aplicarComando(x, { t: "mudarEstado", id: q.id, mudar: { agarra: null } }), e));
    const r = await trazerDaFicha(p.campaignId, p.sceneId, p.tokenId);
    return r.ok ? { ok: true, dados: r.trilha } : r;
  });
}

/** A mesma mudança numa cena sem combate. */
export async function condicaoSemCombateAction(p: { campaignId: string; sceneId: string; tokenId: string; slug: string; por: boolean; nivel?: number | null }): Promise<{ ok: true } | { ok: false; erro: string }> {
  try {
    const v = await entrar(p.campaignId, p.sceneId, p.tokenId);
    if (!v.ok) return v;
    const [t] = await tokensDaCena(p.sceneId, [p.tokenId]);
    if (!t) return nao("Token indisponível.");
    if (typeof p.slug !== "string" || !/^[a-z_]{2,40}$/.test(p.slug)) return nao("Condição inválida.");
    await condicao(p.campaignId, p.tokenId, p.slug, p.por === true, t.character_id && face(p.nivel, 3) ? p.nivel : null);
    return { ok: true };
  } catch (e) { return nao(mensagemDeErro(e, "Falha ao mudar a condição.")); }
}

const PARTES = ["braco", "perna", "cabeca"] as const, TIPOS = ["ferido", "decepado", "cegueira", "surdez"] as const, LADOS = ["esquerdo", "direito"] as const;
const comFerimento = (c: Character, f: Omit<Ferimento, "id">, id: string): Character => ({ ...c, condicoes_ativas: [...(c.condicoes_ativas ?? []), { id, nome: nomeDoFerimento(f), aplicadaEm: new Date().toISOString(), removidaEm: null, ativa: true, ferimento: f }] });

/** Põe o Ferimento de um Dano Massivo na ficha, ou tira um que já está nela. */
export async function ferimentoAction(p: { campaignId: string; sceneId: string; tokenId: string; por?: Omit<Ferimento, "id">; tirar?: string }): Promise<Resultado> {
  return tentar("Falha ao mudar o Ferimento.", async () => {
    const v = await entrar(p.campaignId, p.sceneId, p.tokenId);
    if (!v.ok) return v;
    const f = p.por;
    if (f) {
      if (!v.quem.narrador) return nao("Só a mesa do narrador põe um Ferimento.");
      if (!PARTES.includes(f.parte) || !TIPOS.includes(f.tipo) || !(f.lado === null || LADOS.includes(f.lado))) return nao("Ferimento inválido.");
      await mudarFichaDoToken(p.campaignId, p.tokenId, (c) => comFerimento(c, { parte: f.parte, lado: f.lado, tipo: f.tipo }, crypto.randomUUID()));
    } else if (typeof p.tirar === "string") {
      await mudarFichaDoToken(p.campaignId, p.tokenId, (c) => ({ ...c, condicoes_ativas: (c.condicoes_ativas ?? []).filter((x) => !(x.ferimento && x.id === p.tirar)) }));
    }
    const r = await trazerDaFicha(p.campaignId, p.sceneId, p.tokenId);
    return r.ok ? { ok: true, dados: r.trilha } : r;
  });
}

export interface RolagemDoFim { id: string; slug: string; dado: number | null; teste: number | null }
/** Narrador: tudo o que sangra, queima ou envenena no fim da rodada, de uma vez. */
export async function resolverFimAction(p: { campaignId: string; sceneId: string; rolagens: RolagemDoFim[] }): Promise<Resultado> {
  return tentar("Falha ao resolver o fim da rodada.", async () => {
    const v = await entrar(p.campaignId, p.sceneId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só o narrador resolve o fim da rodada.");
    const trilha = await trilhaDaCena(p.sceneId);
    if (!trilha?.fim) return nao("O fim da rodada não está aberto.");
    const faltam = pendenteNoFim(trilha.participantes, trilha.rodada, trilha.fim).efeitos, tokens = new Map((await tokensDaCena(p.sceneId)).map((t) => [t.id, t])), resultados: ResultadoDoFim[] = [];
    for (const x of Array.isArray(p.rolagens) ? p.rolagens : []) {
      const f = faltam.find((y) => y.id === x.id && y.slug === x.slug), t = tokens.get(x.id), q = de(trilha, x.id);
      if (!f || !t || !q || resultados.some((y) => y.id === x.id && y.slug === x.slug)) continue;
      const r = await umEfeito(p.campaignId, trilha, t, q, f.slug, f.nivel, x);
      if (r) resultados.push(r);
    }
    if (!resultados.length) return nao("Rolagem inválida.");
    const g = await gravar(p.sceneId, (e) => aplicarComando(e, { t: "resolverFim", resultados }));
    if (!g.ok) return g;
    let ultima = g.trilha;
    for (const id of new Set(resultados.map((r) => r.id))) { const r = await trazerDaFicha(p.campaignId, p.sceneId, id); if (r.ok) ultima = r.trilha; }
    return { ok: true, dados: ultima };
  });
}
type LinhaToken = Awaited<ReturnType<typeof tokensDaCena>>[number];
async function umEfeito(campaignId: string, trilha: EstadoTrilha, t: LinhaToken, q: EstadoTrilha["participantes"][number], slug: EfeitoDoFim, nivel: number, x: RolagemDoFim): Promise<ResultadoDoFim | null> {
  if (!EFEITOS_DO_FIM.includes(slug)) return null;
  let total: number | null = null;
  if (slug === "envenenado") {
    if (!face(x.teste, 10)) return null;
    const registro = t.character_id ? await getCharacterForCampaign(campaignId, t.character_id) : null, c = registro && normalizeCharacter(registro.payload);
    total = x.teste + Math.trunc((c?.atributos.corpo ?? 0) + (c?.pericias.vigor ?? 0)) + ajustesDoTeste(q.estado, { pericia: "vigor", rodada: trilha.rodada }).reduce((s, a) => s + a.valor, 0);
    if (total >= CD_DO_VENENO) return { id: x.id, slug, valor: null, nivel, total };
  }
  const { dado } = x;
  if (!face(dado, dadoDoFim(slug, nivel))) return null;
  // Só o fogo encontra a proteção.
  const { final } = await mudarPv(campaignId, lutadorDe(t), -dado, slug === "queimando" ? { rodada: trilha.rodada, tipoDano: "energetico", subtipoDano: "igneo" } : null);
  let fica = nivel;
  if (slug === "sangrando" && q.estado.contido !== trilha.rodada && (q.estado.condEm.sangrando ?? trilha.rodada) < trilha.rodada && nivel < 3) {
    fica = nivel + 1;
    await condicao(campaignId, x.id, "sangrando", true, fica);
  }
  return { id: x.id, slug, valor: final, nivel: fica, total };
}

/** Kit de Estabilização em quem caiu: gasta o item de quem usa e pede à mesa do narrador para parar o marcador. */
export async function estabilizarAction(p: { campaignId: string; sceneId: string; deTokenId: string; alvoTokenId: string; itemId: string; /** Qual dos dois Colapsos o item para. */ dim: Queda["dim"] }): Promise<Resultado> {
  return tentar("Falha ao usar o item.", async () => {
    const v = await entrar(p.campaignId, p.sceneId, p.deTokenId);
    if (!v.ok) return v;
    const [t] = await tokensDaCena(p.sceneId, [p.deTokenId]), registro = t?.character_id ? await getCharacterForCampaign(p.campaignId, t.character_id) : null;
    const c = registro && normalizeCharacter(registro.payload), inst = c?.inventario?.find((i) => i.id === p.itemId), doc = inst && await getItem(inst.itemSlug);
    if (!inst || !doc) return nao("Você não tem mais este item.");
    const item = normalizeItemContent(doc.payload as Record<string, unknown>), uso = getItemUsePaCost(item) ?? 1, sacado = de(await trilhaDaCena(p.sceneId), p.deTokenId)?.estado.naMao.includes(inst.id);
    const pa = uso + paDoSaque(inst.estado, !!sacado, uso);
    if (!consumeItemCharge(c!, inst.id, item)) return nao("Este item acabou.");
    const g = await gravar(p.sceneId, (e) => aplicarComando(e, { t: "pedir", id: p.deTokenId, alvo: p.alvoTokenId, pa, pedido: { id: crypto.randomUUID(), faz: "estabilizar", slug: p.dim === "mente" ? "mente" : "corpo" } }));
    if (!g.ok) return g;
    await espelharNasFichas(p.campaignId, g.antes, g.depois, { tokenId: p.deTokenId, mudar: (x) => consumeItemCharge(x, inst.id, item)?.character ?? x });
    return { ok: true, dados: g.trilha };
  });
}

/** A mesa do narrador leva um pedido à ficha de quem recebe. */
export async function atenderPedidoAction(p: { campaignId: string; sceneId: string; tokenId: string; pedidoId: string }): Promise<Resultado> {
  return tentar("Falha ao mudar a ficha.", async () => {
    const v = await entrar(p.campaignId, p.sceneId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só a mesa do narrador muda esta ficha.");
    const q = de(await trilhaDaCena(p.sceneId), p.tokenId), pedido = q?.estado.pedidos.find((x) => x.id === p.pedidoId);
    if (!q || !pedido) return { ok: true, dados: null };
    const g = await gravar(p.sceneId, (e) => aplicarComando(e, { t: "atendido", id: p.tokenId, pedidoId: p.pedidoId }));
    if (!g.ok || g.antes === g.depois) return g.ok ? { ok: true, dados: g.trilha } : g;
    if (pedido.faz === "estabilizar") {
      const queda = quedasDe(q.estado).find((x) => x.dim === pedido.slug && !x.fim);
      if (queda) await porQueda(p.campaignId, p.sceneId, p.tokenId, { ...queda, estavel: true });
      else await mudarFichaDoToken(p.campaignId, p.tokenId, (c) => stabilizeCollapse(c, new Date().toISOString(), pedido.slug === "mente" ? "pe" : "pv"));
    } else if (pedido.slug) {
      const slug = pedido.slug, nivel = (q.estado.cond[slug] ?? 1) - 1;
      const r = await mudarFichaDoToken(p.campaignId, p.tokenId, (c) => (nivel < 1 ? semCondicao(c, slug) : comCondicao(c, slug, nivel)));
      if (!r) await condicao(p.campaignId, p.tokenId, slug, false);
    }
    const r = await trazerDaFicha(p.campaignId, p.sceneId, p.tokenId);
    return r.ok ? { ok: true, dados: r.trilha } : r;
  });
}
