"use server";

/**
 * As ações menores com teste — a escrita no servidor.
 *
 * Do navegador só vêm escolhas e faces de dado: custo, bônus e condições são
 * relidos aqui. O que muda na ficha dos outros acontece na mesa do narrador.
 */

import type { ComEscolha } from "../combate/dadoDeSobrecarga";
import { aVista, ehFora } from "../combate/fora";
import "server-only";
import { valeEm } from "../combate/efeitos";
import { FIXACAO } from "../combate/arsenalNoMapa";
import { naoSeDesarma } from "../combate/familias";
import { ENLACE, HESITACAO, LAPLACE, PACOTE, USURPACAO } from "../combate/magias";
import { auraPerdida, revelar, velar } from "../combate/mente";
import { type Chave, chavesDaResposta, chavesDoTeste, daMagia, parcelasDasChaves } from "../combate/noAtaque";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { consumeItemCharge, normalizeCharacter, type Character } from "@/lib/character";
import { paDoSaque } from "../combate/arsenalNoMapa";
import { CD_DE_REPARAR, PA_DE_REPARAR, USOS_DO_KIT, ehKitDeReparo, type OQueRepara } from "../combate/reparo";
import { consertar, faltaConsertar } from "./reparoServidor";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { devolverSobrecarga, lerCobranca } from "@/lib/character/sobrecargaCobranca";
import { ehMagista } from "../combate/arsenal";
import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { marcaNova, semAgir, semLutar, semMarcas, type Marca, type MudancaDeEstado } from "../combate/estado";
import { SEM_REACAO, aplicarComando, cicloUsado, type EstadoTrilha } from "../combate/modelo";
import {
  ESCAPA_LIVRE, NA_CENA, PASSO_DA_PROVA, PROVAS, RESPOSTAS, ajustesDaProva, ajustesDaResposta, cdValida, comODado, conseguiu, contraVarios, dadosDaProva, ehManobra, ehMovimento, faseDaProva, fimDe, lerProvas, margemContra, margemDe, paDeEscapar, pedeCd, quemEscolheODado, semODado, semResposta,
  PA_DE_ARROMBAR, type AcaoDaProva, type Muda, type PontoDaProva, type Prova, type ProvaLida, type RespostaDaProva, type Rival,
} from "../combate/prova";
import { cdDoAtaqueValida, somar, type Lutador, type Parcela, type ReacaoNaAcao } from "../combate/troca";
import type { PontoAxial } from "../dominio/escalaMapa";
import { ATRIBUTOS, MODIFICADOR_MAX, nomePericia, travarPasso } from "../painel/acoes/ataqueComum";
import { mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { distanciaTokens } from "../painel/acoes/distanciaTokens";
import { espelharNasFichas, gravarNaCena, gravarOuCalcular, guardarFora, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { condicao, mudarFichaDoToken, mudarPv, voltar, type Volta } from "./corpoServidor";
import { cobrarPacote, devolverPacote, esperar, gravarReacao, mandaNaReacao, naAcaoDe, pelaMesa, reagirNaAcao, travados, voltarReacao, voltarReacoes, type PedidoDeReacao } from "./reacaoServidor";
import { itemDisplayName, semArmaBase } from "@/lib/character/itemDisplayName";
import { cobrarODado, comFichas, estadoDe, lutadorDe, manda, modelo, quemPede, reacoesDe, trilhaDaCena, type Quem } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

type Resposta = ResultadoPainel<TableLogEntry>;
type Visibilidade = TableLogEntry["visibility"];
const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });
const FORA = "Esta ação não está mais disponível.";
const face = (d: unknown, lados: number): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= lados;
const faceOuNada = (d: number | null | undefined) => d === null || d === undefined || face(d, 10);
/** Só magistas rolam o Dado de Sobrecarga. */
const segundoDado = (ficha: Character | null, dado: number | null | undefined): Pick<Prova, "sobrecarga"> => (dado && ficha && ehMagista(ficha) ? { sobrecarga: { dado, estado: "pendente" } } : {});
const ponto = (p: unknown): p is PontoAxial => !!p && Number.isFinite((p as PontoAxial).q) && Number.isFinite((p as PontoAxial).r);
const modificador = (n: number) => Math.max(-MODIFICADOR_MAX, Math.min(MODIFICADOR_MAX, Math.trunc(n) || 0));

async function fichaDe(campaignId: string, characterId: string | null): Promise<Character | null> {
  const r = characterId ? await getCharacterForCampaign(campaignId, characterId) : null;
  return r ? normalizeCharacter(r.payload) : null;
}
function parcelasDe(ficha: Character | null, atributo: string, pericia: string): Parcela[] {
  if (!ficha) return [];
  return [
    { nome: ATRIBUTOS[atributo], valor: Math.trunc(ficha.atributos[atributo as keyof Character["atributos"]] ?? 0) }, { nome: nomePericia(pericia), valor: Math.trunc(ficha.pericias[pericia] ?? 0) },
  ].filter((x) => x.valor !== 0);
}

// ── Registro ────────────────────────────────────────────────────────

async function lerUltima(campaignId: string, id: string): Promise<{ p: ProvaLida; visibility: Visibilidade; /** O último passo que os jogadores veem, quando o mais novo ainda é só do narrador. */ aberta: Prova | null } | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("payload->>workflowId", id).eq("type", PASSO_DA_PROVA).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const logs = (data ?? []) as TableLogEntry[], primeira = logs.find((l) => (l.payload as { prova?: Prova }).prova?.passo === 0);
  if (!primeira) return null;
  const [p] = lerProvas(logs, (primeira.payload as unknown as { prova: Prova }).prova.sceneId);
  // Um passo guardado do narrador não muda quem pode ver os seguintes.
  if (!p) return null;
  const com = await comFichas(p.sceneId, [p.para, ...p.rivais.map((r) => r.quem)]);
  const vistas = logs.filter((l) => l.visibility !== "gm"), escondida = primeira.visibility !== "gm" && logs.find((l) => l.id === p.logId)?.visibility === "gm";
  const lida = escondida ? lerProvas(vistas, p.sceneId)[0] : null, aberta = lida ? limpa(lida) : null;
  return { aberta, p: { ...p, para: p.para && com(p.para), rivais: p.rivais.map((r) => ({ ...r, quem: com(r.quem) })) }, visibility: primeira.visibility };
}
const limpa = ({ logId: _l, em: _e, mudou: _m, ...p }: ProvaLida): Prova => p;
const escrever = (campaignId: string, q: Quem, visibility: Visibilidade, p: Prova): Promise<TableLogEntry> =>
  addLog({ campaignId, characterId: p.de.characterId && manda(q, p.de.characterId) ? p.de.characterId : undefined, type: PASSO_DA_PROVA, visibility, payload: { workflowId: p.id, prova: p } });

const idsDe = (p: Prova): string[] => [p.de.tokenId, ...(p.para ? [p.para.tokenId] : []), ...p.rivais.map((r) => r.quem.tokenId)];
const mudarEstado = (e: EstadoTrilha, id: string, mudar: MudancaDeEstado) => aplicarComando(e, { t: "mudarEstado", id, mudar });
const porMarca = (e: EstadoTrilha, id: string, m: Marca) => mudarEstado(e, id, { marcas: [...estadoDe(e, id).marcas.filter((x) => x.id !== m.id), m] });

// ── 1. Tentar ───────────────────────────────────────────────────────

export interface PedidoDeProva {
  campaignId: string;
  sceneId: string;
  deTokenId: string;
  acao: AcaoDaProva;
  paraTokenId?: string | null;
  /** Esconder-se: quem poderia notar. */
  rivais?: string[];
  atributoId?: string | null;
  periciaId?: string | null;
  ajuste?: number;
  /** Pelas costas, ou sem o alvo perceber. */
  pontoCego?: boolean;
  /** Assistente, Compilação, Enlace… */
  chaves?: string[];
  /** Investigar ou Arrombar num Ponto de Interesse. */
  ponto?: PontoDaProva | null;
  /** Reparar: o que o Kit de Reparo conserta em quem recebe. */
  reparo?: { oQue: OQueRepara } | null;
  dado: number;
  /** O segundo d10, de quem é magista. */
  dadoSobrecarga?: number | null;
  caminho?: { origem: PontoAxial; destino: PontoAxial; metade: PontoAxial; metros: number; ate: number } | null;
}

export async function tentarAction(pedido: PedidoDeProva): Promise<Resposta> {
  const { campaignId, sceneId, acao } = pedido;
  try {
    const def = PROVAS[acao];
    if (!def) return nao("Ação inválida.");
    if (!face(pedido.dado, 10) || !faceOuNada(pedido.dadoSobrecarga)) return nao("Role 1d10 na mesa.");
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const tokens = await tokensDaCena(sceneId), trilha = await trilhaOuLivre(sceneId, [pedido.deTokenId, ...(pedido.paraTokenId ? [pedido.paraTokenId] : [])], Promise.resolve(tokens));
    const eu = tokens.find((t) => t.id === pedido.deTokenId);
    if (!eu || !manda(v.quem, eu.character_id)) return nao("Você não controla este personagem.");
    // Sem combate, ninguém anda por metros do turno.
    if (ehFora(trilha) && ehMovimento(acao)) return nao("O combate acabou.");
    // Quem segura é quem responde ao Escapar.
    const quemSegura = acao === "escapar" ? trilha.participantes.find((p) => p.estado.agarra === eu.id)?.id : null;
    const alvoId = acao === "escapar" ? quemSegura : pedido.paraTokenId, alvo = alvoId ? tokens.find((t) => t.id === alvoId) : null;
    if (alvoId && !alvo) return nao("Alvo indisponível.");
    const precisa = acao === "mirar" || acao === "fintar" || ehManobra(acao);
    if (precisa && (!alvo || alvo.id === eu.id)) return nao("Escolha o alvo.");
    if (alvo && (acao === "fintar" || ehManobra(acao))) {
      const d = await distanciaTokens(sceneId, eu.id, alvo.id);
      if (d !== null && d > 1) return nao(`${alvo.nome} não está ao seu lado.`);
    }
    if (acao === "estrangular" && estadoDe(trilha, eu.id).agarra !== alvo!.id) return nao(`Você não está agarrando ${alvo!.nome}.`);

    const pp = pedido.ponto, doPonto: PontoDaProva | null = acao === "pericia" && pp && /^[0-9a-f-]{36}$/i.test(String(pp.id)) && typeof pp.nome === "string" && pp.nome.trim() && (pp.faz === "investigar" || pp.faz === "arrombar")
      ? { id: pp.id, nome: pp.nome.trim().slice(0, 80), faz: pp.faz } : null;
    const atributo = pedido.atributoId && ATRIBUTOS[pedido.atributoId] ? pedido.atributoId : def.atributo, pericia = pedido.periciaId || def.pericia;
    if (!/^[a-z_]{2,40}$/.test(pericia)) return nao("Perícia inválida.");
    const ficha = await fichaDe(campaignId, eu.character_id), meu = estadoDe(trilha, eu.id), rodada = trilha.rodada;
    // Reparar: o kit de quem age, ao lado de quem recebe, e algo a consertar.
    let kit: NonNullable<Prova["reparo"]> | null = null, paDoKit = 0;
    if (acao === "reparar") {
      const oQue: OQueRepara = pedido.reparo?.oQue === "pd" ? "pd" : "mit";
      if (!alvo) return nao("Escolha de quem é o equipamento.");
      const d = alvo.id === eu.id ? 0 : await distanciaTokens(sceneId, eu.id, alvo.id);
      if (d !== null && d > 1) return nao(`${alvo.nome} não está ao seu lado.`);
      const inst = ficha?.inventario?.find((i) => ehKitDeReparo(i.itemSlug) && i.quantidade > 0 && i.estado !== "abrigo");
      if (!inst) return nao("Você não tem um Kit de Reparo.");
      if (!(await faltaConsertar(campaignId, alvo.character_id, oQue))) return nao(oQue === "pd" ? "O escudo está inteiro." : "A armadura está inteira.");
      kit = { kit: { id: inst.id, nome: itemDisplayName(inst, await modelo(inst.itemSlug) ?? undefined), antes: inst }, oQue };
      paDoKit = PA_DE_REPARAR + paDoSaque(inst.estado, meu.naMao.includes(inst.id), PA_DE_REPARAR);
    }
    const conta = ajustesDaProva(meu, alvo ? estadoDe(trilha, alvo.id) : null, { acao, pericia, atributo, quemId: eu.id, alvoId: alvo?.id ?? null, rodada, pontoCego: pedido.pontoCego === true });
    const ajuste = modificador(pedido.ajuste ?? 0), ligadas = parcelasDasChaves(chavesDoTeste(trilha.efeitos, eu.id, { pericia, rodada, nomeDe: () => "" }), pedido.chaves), enlace = ligadas.some((x) => x.nome === "Enlace") ? valeEm(trilha.efeitos, eu.id, ENLACE) : null;
    const parcelas = [...parcelasDe(ficha, atributo, pericia), ...conta.ajustes, ...daMagia(trilha.efeitos, eu.id, pericia), ...ligadas, ...(ajuste ? [{ nome: "Ajuste", valor: ajuste }] : [])];

    const c = pedido.caminho, caminho = ehMovimento(acao) && c && ponto(c.origem) && ponto(c.destino) && ponto(c.metade)
      ? { origem: c.origem, destino: c.destino, metade: c.metade, metros: Math.max(0, Math.min(200, Math.round(c.metros) || 0)), ate: Math.max(0, Math.min(Math.round(c.metros) || 0, Math.round(c.ate) || 0)) } : null;
    if ((acao === "manobrar" || acao === "saltar") && !caminho) return nao("Escolha aonde ir.");

    // Contra quem não pode reagir não há resposta a esperar.
    const rivalDe = (t: (typeof tokens)[number]): Rival => {
      const e = estadoDe(trilha, t.id), preso = acao === "estrangular" ? null : def.reacao ? semLutar(e) : semAgir(e);
      return { quem: lutadorDe(t), resposta: null, dado: null, parcelas: [], total: null, respondeu: preso !== null, reacao: false };
    };
    const contra = contraVarios(acao) ? tokens.filter((t) => (pedido.rivais ?? []).includes(t.id) && t.id !== eu.id && t.lado !== eu.lado) : def.contra.length && alvo ? [alvo] : [];

    const g = await gravarOuCalcular(sceneId, trilha, (inicio) => {
      const e = !contraVarios(acao) && def.contra.length && alvo && alvo.lado !== eu.lado ? revelar(inicio, eu.id, [alvo.id]) : inicio, x = caminho && caminho.metros > 0 && ehMovimento(acao)
        ? aplicarComando(e, { t: "mover", id: eu.id, metros: caminho.metros, forma: acao as "manobrar" | "saltar" | "esconder" })
        : acao === "fingir" ? e : aplicarComando(e, { t: "acao", id: eu.id, pa: acao === "escapar" ? paDeEscapar(meu) : doPonto?.faz === "arrombar" ? PA_DE_ARROMBAR : kit ? paDoKit : def.pa });
      const y = enlace ? aplicarComando(x, { t: "mudarEfeito", efeitoId: enlace.id, mudar: { usadoEm: x.rodada } }) : x;
      const gastas = [...conta.marcas, ...(acao === "escapar" ? meu.marcas.filter((m) => m.id === ESCAPA_LIVRE) : [])];
      return gastas.length ? mudarEstado(y, eu.id, { marcas: semMarcas(estadoDe(y, eu.id), gastas) }) : y;
    });
    if (!g.ok) return g;
    await espelharNasFichas(campaignId, g.antes, g.depois, kit ? { tokenId: eu.id, mudar: (c) => consumeItemCharge(c, kit.kit.id, { cargasMax: USOS_DO_KIT })?.character ?? c } : undefined);
    const antes = g.antes.participantes.find((p) => p.id === eu.id), depois = g.depois.participantes.find((p) => p.id === eu.id), ciclo = cicloUsado(g.antes, g.depois, eu.id);
    const prova: Prova = {
      id: crypto.randomUUID(), passo: 0, sceneId, rodada: g.depois.rodada, acao, de: lutadorDe(eu), para: alvo ? lutadorDe(alvo) : null, nome: acao === "pericia" ? nomePericia(pericia) : def.nome,
      dado: pedido.dado, ...segundoDado(ficha, pedido.dadoSobrecarga), parcelas, total: pedido.dado + somar(parcelas), cd: kit ? CD_DE_REPARAR : acao === "escapar" && !contra.length && valeEm(trilha.efeitos, eu.id, FIXACAO) ? 10 : null, rivais: contra.map(rivalDe), item: null, caminho, muda: NA_CENA,
      custo: { pa: (depois?.paGasto ?? 0) - (antes?.paGasto ?? 0), abriu: !!antes && !antes.aberto && !!depois?.aberto, mov: antes?.mov ?? null, ...(auraPerdida(g.antes, g.depois, eu.id) ? { aura: auraPerdida(g.antes, g.depois, eu.id) } : {}) },
      liberada: false, dados: [], fim: null, cancelada: false, desfeita: false, ...(ciclo ? { ciclo } : {}), ...(doPonto ? { ponto: doPonto } : {}), ...(kit ? { reparo: kit } : {}),
    };
    try {
      return { ok: true, dados: await escrever(campaignId, v.quem, "public", prova) };
    } catch (e) {
      await devolver(campaignId, prova).catch(seguirSem("provaActions.devolver"));
      throw e;
    }
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao agir."));
  }
}

/** PA, deslocamento e Reações voltam. */
async function devolver(campaignId: string, p: Prova): Promise<void> {
  const g = await gravarNaCena(p.sceneId, idsDe(p), (e) => p.rivais.reduce((x, r) => {
    const quem = r.reacao ? x.participantes.find((q) => q.id === r.quem.tokenId) : null;
    return quem ? aplicarComando(x, { t: "reacoes", id: quem.id, gastas: Math.max(0, quem.reacoesGastas - 1) }) : x;
  }, aplicarComando(velar(p.ciclo ? aplicarComando(e, { t: "porEfeito", efeito: p.ciclo }) : e, p.de.tokenId, p.custo.aura), { t: "devolverAcao", id: p.de.tokenId, pa: p.custo.pa, fecha: p.custo.abriu, ...(p.caminho ? { mov: p.custo.mov } : {}) })));
  if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois);
  // O ponto de Sobrecarga e o que ele custou voltam.
  for (const [id, x] of [[p.de.tokenId, p.sobrecarga], ...p.rivais.map((r) => [r.quem.tokenId, r.sobrecarga] as const)] as const) {
    const paga = lerCobranca(x?.cobranca);
    if (paga) await mudarFichaDoToken(campaignId, id, (c) => devolverSobrecarga(c, paga) ?? c);
  }
  // O uso do Kit de Reparo volta: o item fica como estava antes.
  const kit = p.reparo?.kit.antes as NonNullable<Character["inventario"]>[number] | undefined;
  if (kit) await mudarFichaDoToken(campaignId, p.de.tokenId, (c) => ({ ...c, inventario: (c.inventario ?? []).some((i) => i.id === kit.id) ? (c.inventario ?? []).map((i) => (i.id === kit.id ? kit : i)) : [...(c.inventario ?? []), kit] }));
}

// ── 2. Responder ────────────────────────────────────────────────────

export interface OpcaoDaProva { resposta: RespostaDaProva; parcelas: Parcela[]; bonus: number; /** O que só quem responde sabe se vale. */ chaves: Chave[] }
export interface QuemResponde { tokenId: string; /** Rola também o Dado de Sobrecarga. */ magista: boolean; opcoes: OpcaoDaProva[]; armas: { id: string; nome: string }[] }

/** O que cada um que esta pessoa controla pode responder. */
export async function opcoesDaProvaAction(p: { campaignId: string; id: string }): Promise<ResultadoPainel<QuemResponde[]>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u) return nao(FORA);
    const trilha = await trilhaOuLivre(u.p.sceneId, idsDe(u.p));
    const dados = await Promise.all(u.p.rivais.filter((r) => manda(v.quem, r.quem.characterId)).map(async (r): Promise<QuemResponde> => {
      const ficha = await fichaDe(p.campaignId, r.quem.characterId);
      return { tokenId: r.quem.tokenId, magista: !!ficha && ehMagista(ficha), armas: u.p.acao === "desarmar" ? await armasNaMao(ficha, estadoDe(trilha, r.quem.tokenId).caidas) : [], opcoes: PROVAS[u.p.acao].contra.map((resposta) => {
        const parcelas = contaDaResposta(ficha, trilha, u.p, r.quem, resposta).parcelas;
        return { resposta, parcelas, bonus: somar(parcelas), chaves: chavesDaResposta(trilha?.efeitos ?? [], r.quem.tokenId, RESPOSTAS[resposta].pericia) };
      }) };
    }));
    return { ok: true, dados };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao ler as respostas."));
  }
}
function contaDaResposta(ficha: Character | null, trilha: EstadoTrilha | null, p: Prova, quem: Lutador, resposta: RespostaDaProva): { parcelas: Parcela[]; marcas: Marca[] } {
  const r = RESPOSTAS[resposta], x = ajustesDaResposta(estadoDe(trilha, quem.tokenId), { acao: p.acao, resposta, contra: p.de.tokenId, rodada: trilha?.rodada ?? 0 });
  return { parcelas: [...parcelasDe(ficha, r.atributo, r.pericia), ...x.ajustes, ...daMagia(trilha?.efeitos ?? [], quem.tokenId, r.pericia)], marcas: x.marcas };
}
async function armasNaMao(ficha: Character | null, caidas: readonly string[]): Promise<{ id: string; nome: string }[]> {
  const l = await Promise.all((ficha?.inventario ?? []).filter((i) => i.estado === "empunhado" && !naoSeDesarma(i.itemSlug) && !caidas.includes(i.id)).map(async (i) => { const m = await modelo(i.itemSlug); return m?.categoria === "arma" ? [{ id: i.id, nome: semArmaBase(itemDisplayName(i, m)) }] : []; }));
  return l.flat();
}

/** `dado` null: não se defende. `guardar`: só o narrador vê até liberar. */
export async function responderProvaAction(p: { campaignId: string; id: string; respostas: { tokenId: string; resposta: RespostaDaProva; dado: number | null; dadoSobrecarga?: number | null; reacao: boolean; ajuste: number; chaves?: string[] }[]; guardar?: boolean }): Promise<Resposta> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(campaignId, p.id);
    if (!u || faseDaProva(u.p) !== "resposta") return nao(FORA);
    const def = PROVAS[u.p.acao], trilha = await trilhaOuLivre(u.p.sceneId, idsDe(u.p)), marcas = new Map<string, Marca[]>();
    const feitas = await Promise.all(u.p.rivais.map(async (r): Promise<Rival> => {
      const x = p.respostas.find((q) => q.tokenId === r.quem.tokenId);
      if (!x || r.respondeu) return r;
      if (!manda(v.quem, r.quem.characterId)) throw new Error("Você não controla este personagem.");
      if (!def.contra.includes(x.resposta) || (x.dado !== null && !face(x.dado, 10)) || !faceOuNada(x.dadoSobrecarga)) throw new Error("Resposta inválida.");
      if (x.dado === null) return { ...r, respondeu: true };
      const ficha = await fichaDe(campaignId, r.quem.characterId), conta = contaDaResposta(ficha, trilha, u.p, r.quem, x.resposta), ajuste = modificador(x.ajuste);
      const reacao = !!def.reacao && x.reacao && reacoesDe(trilha, r.quem.tokenId) > 0;
      marcas.set(r.quem.tokenId, conta.marcas);
      const ligadas = parcelasDasChaves(chavesDaResposta(trilha?.efeitos ?? [], r.quem.tokenId, RESPOSTAS[x.resposta].pericia), x.chaves);
      const parcelas = [...conta.parcelas, ...ligadas, ...(def.reacao && !reacao ? [{ nome: "Sem Reação", valor: SEM_REACAO }] : []), ...(ajuste ? [{ nome: "Ajuste", valor: ajuste }] : [])];
      return { ...r, resposta: x.resposta, dado: x.dado, ...segundoDado(ficha, x.dadoSobrecarga), parcelas, total: x.dado + somar(parcelas), respondeu: true, reacao };
    }));
    const novas = feitas.filter((r, i) => r !== u.p.rivais[i]);
    if (!novas.length) return nao(FORA);
    if (!(await travarPasso(campaignId, `${p.id}:resposta:${novas[0].quem.tokenId}`, "defesa", u.p.logId, {}))) return nao("Esta resposta já foi dada.");
    if (novas.some((r) => r.reacao || marcas.get(r.quem.tokenId)?.length)) {
      const g = await gravarNaCena(u.p.sceneId, idsDe(u.p), (e) => novas.reduce((x, r) => {
        const y = r.reacao ? aplicarComando(x, { t: "reagir", id: r.quem.tokenId }) : x, m = marcas.get(r.quem.tokenId) ?? [];
        return m.length ? mudarEstado(y, r.quem.tokenId, { marcas: semMarcas(estadoDe(y, r.quem.tokenId), m) }) : y;
      }, e));
      if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois);
    }
    return { ok: true, dados: await escrever(campaignId, v.quem, p.guardar && v.quem.narrador ? "gm" : u.visibility, { ...limpa(u.p), passo: u.p.passo + 1, rivais: feitas }) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao responder."));
  }
}

// ── 3. Liberar ──────────────────────────────────────────────────────

/** Narrador: a dificuldade, o que o teste muda e o resultado para a mesa. */
export async function liberarProvaAction(p: { campaignId: string; id: string; cd?: number | null; muda?: Muda; itemId?: string | null }): Promise<Resposta> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só o narrador libera.");
    const u = await lerUltima(campaignId, p.id);
    if (!u) return nao(FORA);
    const fase = faseDaProva(u.p);
    if (fase !== "liberar" && fase !== "cd") return nao(FORA);
    const cd = pedeCd(u.p) || semResposta(u.p) ? p.cd ?? u.p.cd : u.p.cd;
    if (pedeCd(u.p) && !cdValida(cd)) return nao("Escolha a CD.");
    if (semResposta(u.p) && cd !== null && !cdDoAtaqueValida(cd)) return nao("CD fora da faixa.");
    const armas = u.p.acao === "desarmar" ? await armasNaMao(await fichaDe(campaignId, u.p.para!.characterId), estadoDe(await trilhaOuLivre(u.p.sceneId, idsDe(u.p)), u.p.para!.tokenId).caidas) : [];
    const muda: Muda = p.muda && ["cena", "mais", "menos"].includes(p.muda.tipo) ? { tipo: p.muda.tipo, quem: typeof p.muda.quem === "string" ? p.muda.quem : null } : NA_CENA;
    const nova: Prova = { ...limpa(u.p), passo: u.p.passo + 1, liberada: true, cd, muda, item: armas.find((a) => a.id === p.itemId) ?? armas[0] ?? null };
    if (faseDaProva(nova) === "aplicar") return await aplicar(campaignId, v.quem, u.visibility, nova);
    return { ok: true, dados: await escrever(campaignId, v.quem, u.visibility, nova) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao liberar."));
  }
}

/** Com o resultado à vista e antes de valer: ficar com o Dado Normal ou trocar pelo de Sobrecarga. */
export async function escolherDadoDaProvaAction(p: { campaignId: string; id: string; tokenId: string; usar: boolean; d4?: number[] }): Promise<Resposta & { precisaD4?: number }> {
  const { campaignId, id, tokenId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const antes = await lerUltima(campaignId, id), daVez = antes && faseDaProva(antes.p) === "sobrecarga" ? quemEscolheODado(antes.p) : null;
    if (daVez?.tokenId !== tokenId) return nao("O Dado de Sobrecarga já foi decidido.");
    if (!daVez.characterId || !manda(v.quem, daVez.characterId)) return nao("Só quem rolou decide sobre o Dado de Sobrecarga.");
    const cobrado = p.usar ? await cobrarODado(campaignId, daVez.characterId, p.d4) : null;
    if (cobrado && !cobrado.ok) return cobrado;
    if (!(await travarPasso(campaignId, `${id}:dado:${tokenId}`, "defesa", antes!.p.logId, { usar: p.usar }))) return nao("O Dado de Sobrecarga já foi decidido.");
    await cobrado?.gravar();
    // Uma Reação pode ter entrado na conta enquanto isso.
    const u = (await lerUltima(campaignId, id)) ?? antes!, agora = limpa(u.p), nova: Prova = { ...(cobrado ? comODado(agora, tokenId, cobrado.cobranca) : semODado(agora, tokenId)), passo: agora.passo + 1 };
    if (v.quem.narrador && faseDaProva(nova) === "aplicar") return await aplicar(campaignId, v.quem, u.visibility, nova);
    return { ok: true, dados: await escrever(campaignId, v.quem, u.visibility, nova) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao decidir o Dado de Sobrecarga."));
  }
}

/** Estrangular: o dano de quem aperta. Reparar: o que o kit recupera. */
export async function danoDaProvaAction(p: { campaignId: string; id: string; dados: number[] }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u || faseDaProva(u.p) !== "dano" || !manda(v.quem, u.p.de.characterId) || p.dados.length < dadosDaProva(u.p).n || !p.dados.every((d) => face(d, dadosDaProva(u.p).lados))) return nao(FORA);
    if (!(await travarPasso(p.campaignId, p.id, "dano_rolado", u.p.logId, {}))) return nao("O dano já foi rolado.");
    const nova: Prova = { ...limpa(u.p), passo: u.p.passo + 1, dados: p.dados.slice(0, dadosDaProva(u.p).n) };
    if (v.quem.narrador && faseDaProva(nova) === "aplicar") return await aplicar(p.campaignId, v.quem, u.visibility, nova);
    return { ok: true, dados: await escrever(p.campaignId, v.quem, u.visibility, nova) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao rolar o dano."));
  }
}

/** Narrador: já pode valer e ninguém da mesa dele aplicou ainda. */
export async function aplicarProvaAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!v.quem.narrador || !u || faseDaProva(u.p) !== "aplicar") return nao(FORA);
    return await aplicar(p.campaignId, v.quem, u.visibility, { ...limpa(u.p), passo: u.p.passo + 1 });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao aplicar."));
  }
}

// ── 4. O que acontece ───────────────────────────────────────────────

interface Guardado { voltas: Volta[]; estados: { id: string; mudar: MudancaDeEstado }[] }
/** Reaberta depois de um Pacote, a ação tem outra trava. */
/** O jogador só grava travas de "defesa" e "dano_rolado" (RLS); o que é de cada uma vai na chave. */
const travaDeAplicar = (p: Prova): string => `${p.id}:aplicar${p.vez ? `:${p.vez}` : ""}`;
/** Dura até ser solto. */
const ATE_SOLTAR = 9999;

async function aplicar(campaignId: string, q: Quem, visibility: Visibilidade, p: Prova): Promise<Resposta> {
  if (!(await travarPasso(campaignId, travaDeAplicar(p), "defesa", null, {}))) return nao("Esta ação já foi resolvida.");
  const ok = conseguiu(p), m = margemDe(p) ?? 0, fim = fimDe(p), voltas: (Volta | null)[] = [], vistas: { id: string; slug: string; por: boolean }[] = [], { de, para } = p, contra = para?.tokenId ?? null;
  const cond = async (l: Lutador, slug: string, por: boolean) => { voltas.push(await condicao(campaignId, l.tokenId, slug, por)); vistas.push({ id: l.tokenId, slug, por }); };

  if (ok && para) {
    if (p.acao === "agarrar") await cond(para, m >= 7 ? "imobilizado" : "agarrado", true);
    if (p.acao === "derrubar" || (p.acao === "empurrar" && m >= 7)) await cond(para, "caido", true);
    if (p.acao === "estrangular") {
      if (fim.dano) { const r = await mudarPv(campaignId, para, -fim.dano); voltas.push(r.volta); fim.dano = r.final; }
      await cond(para, "inconsciente", true);
    }
  }
  if (p.acao === "reparar" && para && p.reparo && fim.reparo) {
    const conta = { feito: 0 };
    voltas.push(await consertar(campaignId, para, fim.reparo, p.reparo.oQue, conta));
    fim.reparo = conta.feito;
  }
  if (ok && p.acao === "escapar") { await cond(de, "agarrado", false); await cond(de, "imobilizado", false); }
  // Soltou-se da parede: a flecha não o prende mais.
  const cravada = ok && p.acao === "escapar" ? valeEm((await trilhaOuLivre(p.sceneId, [])).efeitos, de.tokenId, FIXACAO) : null;
  if (cravada) voltas.push({ tokenId: de.tokenId, efeitos: { cena: p.sceneId, lista: [cravada] } });
  if (!ok && p.acao === "saltar") await cond(de, "caido", true);

  // Resistir com folga: +1 no próximo teste de Corpo, até o fim do próximo turno.
  const firme = p.rivais.find((r) => (r.resposta === "vigor" || r.resposta === "mobilidade") && PROVAS[p.acao].reacao && r.total !== null && margemContra(p, r) <= -7);
  const g = await gravarNaCena(p.sceneId, idsDe(p), (inicio) => {
    const e = firme ? porMarca(inicio, firme.quem.tokenId, marcaNova({ id: "firmeza", nome: "Firmeza", valor: 1, onde: "tudo", atributo: "corpo", ate: inicio.rodada + 1, noTurno: true })) : inicio;
    const meu = estadoDe(e, de.tokenId), r = e.rodada;
    if (p.acao === "esconder") return fim.oculto.length ? mudarEstado(e, de.tokenId, { oculto: [...new Set([...meu.oculto, ...fim.oculto])] }) : e;
    if (!ok) return p.acao === "estrangular" && para ? porMarca(e, para.tokenId, marcaNova({ id: ESCAPA_LIVRE, nome: "Escapar", valor: 0, onde: "escapar", ate: r })) : e;
    if (p.acao === "mirar") {
      const id = `mira:${contra}`, tinha = meu.marcas.find((x) => x.id === id && x.ate >= r)?.valor ?? 0;
      fim.bonus = m >= 7 ? 2 : Math.min(2, tinha + 1);
      return porMarca(e, de.tokenId, marcaNova({ id, nome: "Mira", valor: fim.bonus, onde: "longe", contra, ate: r }));
    }
    if (p.acao === "fintar") return porMarca(e, de.tokenId, marcaNova({ id: `finta:${contra}`, nome: "Finta", valor: 1, dano: 1, onde: "perto", contra, duas: m >= 7, ate: r, noTurno: true }));
    if (p.acao === "agarrar") {
      const x = mudarEstado(e, de.tokenId, { agarra: contra });
      return m >= 3 && m < 7 ? x : porMarca(x, contra!, marcaNova({ id: "agarrao", nome: "Agarrão", valor: m >= 7 ? -2 : 1, onde: "escapar", ate: ATE_SOLTAR, fica: true }));
    }
    if (p.acao === "desarmar") return p.item ? mudarEstado(e, contra!, { caidas: [...new Set([...estadoDe(e, contra!).caidas, p.item.id])] }) : e;
    if (p.acao === "escapar") {
      const s = cravada ? aplicarComando(e, { t: "tirarEfeito", efeitoId: cravada.id }) : e, x = mudarEstado(s, de.tokenId, { marcas: meu.marcas.filter((y) => y.onde !== "escapar") });
      return contra ? mudarEstado(x, contra, { agarra: null }) : x;
    }
    const mais = p.muda.tipo === "mais", quem = p.muda.quem;
    if (p.muda.tipo === "cena") return e;
    if (p.acao === "manobrar" && quem) {
      return mais ? porMarca(e, de.tokenId, marcaNova({ id: `abertura:${quem}`, nome: "Abertura", valor: 1, onde: "ataque", contra: quem, ate: r }))
        : porMarca(e, quem, marcaNova({ id: "desequilibrio", nome: "Desequilíbrio", valor: -1, onde: "tudo", ate: r }));
    }
    if (p.acao === "pericia") return porMarca(e, quem ?? de.tokenId, marcaNova({ id: mais ? "pericia:mais" : "pericia:menos", nome: p.nome, valor: mais ? 1 : -1, onde: "tudo", ate: r + 1 }));
    return e;
  });
  // Em combate a trilha já espelha a ficha; sem ele, quem agiu precisa saber que o alvo caiu ou está preso.
  if (g.ok && ehFora(g.depois) && vistas.length) await guardarFora(p.sceneId, [], [], aVista(vistas));
  const estados: Guardado["estados"] = g.ok ? g.antes.participantes.flatMap((x) => {
    const y = g.depois.participantes.find((z) => z.id === x.id);
    return y && y.estado !== x.estado ? [{ id: x.id, mudar: { marcas: x.estado.marcas, oculto: x.estado.oculto, agarra: x.estado.agarra, caidas: x.estado.caidas } }] : [];
  }) : [];
  const log = await escrever(campaignId, q, visibility, { ...p, fim });
  await addLog({ campaignId, type: "prova_snapshot", visibility: "gm", payload: { workflowId: p.id, voltas: voltas.filter((x): x is Volta => !!x), estados } }).catch(seguirSem("provaActions.addLog", null));
  return { ok: true, dados: log };
}

// ── 5. Voltar atrás ─────────────────────────────────────────────────

/** Antes de valer: quem agiu desiste ou o narrador recusa, e o custo volta. */
export async function cancelarProvaAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u || !manda(v.quem, u.p.de.characterId)) return nao(FORA);
    const fase = faseDaProva(u.p);
    if (fase === "fim" || fase === "cancelada" || (!v.quem.narrador && u.p.rivais.some((r) => r.dado !== null))) return nao("Esta ação já foi resolvida.");
    if (!(await travarPasso(p.campaignId, travaDeAplicar(u.p), "defesa", u.p.logId, { cancelada: true }))) return nao("Esta ação já foi resolvida.");
    await devolver(p.campaignId, u.p);
    await voltarReacoes(p.campaignId, v.quem, u.p.sceneId, u.p.reacoes ?? []);
    return { ok: true, dados: await escrever(p.campaignId, v.quem, u.visibility, { ...limpa(u.p), passo: u.p.passo + 1, cancelada: true }) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao cancelar."));
  }
}

/** Narrador: depois de valer, desfaz o que mudou e devolve o custo. */
export async function desfazerProvaAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só o narrador desfaz.");
    const u = await lerUltima(campaignId, p.id);
    if (!u?.p.fim || u.p.desfeita) return nao(FORA);
    if (!(await travarPasso(campaignId, p.id, "desfazer_prova", u.p.logId, {}))) return nao("Esta ação já foi desfeita.");
    const client = await getScopedTableClient();
    const { data } = await client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "prova_snapshot").eq("payload->>workflowId", p.id).limit(1);
    const x = (data as { payload: Partial<Guardado> }[] | null)?.[0]?.payload;
    for (const volta of x?.voltas ?? []) await voltar(campaignId, u.p.para?.tokenId === volta.tokenId ? u.p.para : u.p.de, volta);
    if (x?.estados?.length) await gravarNaCena(u.p.sceneId, idsDe(u.p), (e) => x.estados!.reduce((y, s) => mudarEstado(y, s.id, s.mudar), e));
    await devolver(campaignId, u.p);
    await voltarReacoes(campaignId, v.quem, u.p.sceneId, u.p.reacoes ?? []);
    return { ok: true, dados: await escrever(campaignId, v.quem, u.visibility, { ...limpa(u.p), passo: u.p.passo + 1, desfeita: true }) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao desfazer."));
  }
}

// ── Hesitação e Pacote ──────────────────────────────────────────────

const comOTotal = (p: Prova, parcelas: Parcela[]): Prova => ({ ...p, parcelas, total: p.dado + somar(parcelas) });
/** Grava para todos. O que o PN respondeu e o narrador ainda não liberou continua só com ele. */
async function regravar(campaignId: string, q: Quem, u: NonNullable<Awaited<ReturnType<typeof lerUltima>>>, mudar: (p: Prova) => Prova): Promise<TableLogEntry[]> {
  const n = u.p.passo + 1;
  if (!u.aberta) return [await escrever(campaignId, q, u.visibility, { ...mudar(limpa(u.p)), passo: n })];
  const para = await escrever(campaignId, q, u.visibility, { ...mudar(u.aberta), passo: n });
  return [para, await escrever(campaignId, q, "gm", { ...mudar(limpa(u.p)), passo: n + 1 })];
}

/** A Reação entra na conta da ação de outra pessoa, até ela valer. O teste cai junto, à vista de todos. */
export async function reagirNaProvaAction(pedido: PedidoDeReacao & { id: string }): Promise<ResultadoPainel<TableLogEntry[]> & ComEscolha> {
  const { campaignId, id, magia } = pedido;
  const aberta = (p: Prova) => !p.fim && !p.cancelada && !p.desfeita;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const u0 = await lerUltima(campaignId, id);
    if (!u0 || !aberta(u0.p)) return nao(FORA);
    if (magia === USURPACAO) return nao("Usurpação, na mesa, só muda um ataque.");
    if (magia === LAPLACE && u0.p.rivais.some((r) => r.respondeu)) return nao("Esta ação já foi respondida.");
    const { sceneId, de } = u0.p;
    if (magia === PACOTE && u0.p.acao !== "pericia" && !estadoDe(await trilhaDaCena(sceneId), de.tokenId).maquina) return nao("Pacote só alcança uma ação feita por um sistema.");
    return await pelaMesa<ResultadoPainel<TableLogEntry[]> & ComEscolha>(campaignId, v.quem, sceneId, async () => {
      const r = await reagirNaAcao(v.quem, pedido, { sceneId, rodada: u0.p.rodada, visibility: u0.visibility, quem: de, naAcao: { tipo: "prova", id }, feitas: u0.p.reacoes ?? [] });
      if (!r.ok) return r;
      const pago = magia === PACOTE && r.pegou ? await cobrarPacote(campaignId, sceneId, de.tokenId) : { ok: true as const, pago: 0 };
      let pa = pago.ok ? pago.pago : 0;
      // Já está valendo na tela do narrador: não dá mais para falhar.
      if (pa === null && !(await travarPasso(campaignId, travaDeAplicar(u0.p), "defesa", u0.p.logId, { pacote: true }))) pa = 0;
      const c = pa === null ? { ...r.c, naAcao: { ...r.c.naAcao!, faltou: true as const } } : r.c, nova = naAcaoDe(c, r.pegou, pa);
      const com = (p: Prova): Prova => ({
        ...(magia === HESITACAO && r.pegou ? comOTotal(p, [...p.parcelas, { nome: "Hesitação", valor: -2 }]) : p), reacoes: [...(p.reacoes ?? []), nova], custo: { ...p.custo, pa: p.custo.pa + (pa ?? 0) },
        ...(pa === null ? { engasgou: true as const, liberada: true, muda: NA_CENA, fim: { metros: 0, dano: null, rodadas: 0, oculto: [], bonus: 0 } } : {}),
      });
      let dados: TableLogEntry[] = [];
      // Alguém pode estar respondendo agora mesmo, ainda com a conta de antes.
      for (let i = 0; i < 10; i++) {
        const u = await lerUltima(campaignId, id);
        if (!u) break;
        const tem = !!u.p.reacoes?.some((x) => x.id === nova.id);
        if (!tem && !aberta(u.p)) break;
        if (!tem) dados = await regravar(campaignId, v.quem, u, com);
        else if (!(await travados(campaignId, u.p.fim || !u.p.rivais.some((x) => !x.respondeu) ? [] : [id], "r:%"))) break;
        if (i) await esperar(250);
      }
      const cartao = await gravarReacao(campaignId, v.quem, u0.visibility, c);
      if (dados.length) return { ok: true, dados: [cartao, ...dados] };
      await devolverPacote(campaignId, sceneId, de.tokenId, pa ?? 0);
      await voltarReacao(campaignId, v.quem, c.id);
      return nao(FORA);
    });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao reagir."));
  }
}

/** Antes de a ação valer: a Reação sai dela, e a conta volta. O que faltou pagar reabre a ação. */
export async function desfazerReacaoNaProvaAction(pedido: { campaignId: string; id: string; reacao: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, id } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(campaignId, id), r = u?.p.reacoes?.find((x) => x.id === pedido.reacao && !x.desfeita);
    if (!u || !r || u.p.cancelada || u.p.desfeita || (u.p.fim && !r.faltou)) return nao(FORA);
    const { sceneId } = u.p;
    if (!(await mandaNaReacao(v.quem, sceneId, r))) return nao("Só quem reagiu (ou o narrador) desfaz.");
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, v.quem, sceneId, async () => {
      const cartao = await voltarReacao(campaignId, v.quem, r.id);
      if (!cartao) return nao("Esta Reação já foi desfeita.");
      if (r.pa) await devolverPacote(campaignId, sceneId, u.p.de.tokenId, r.pa);
      const sem = (p: Prova): Prova => {
        const i = r.magia === HESITACAO && r.pegou ? p.parcelas.findIndex((x) => x.nome === "Hesitação") : -1, { engasgou: _g, ...resto } = p;
        const q: Prova = r.faltou ? { ...resto, liberada: false, fim: null, vez: (p.vez ?? 1) + 1 } : p;
        return { ...(i < 0 ? q : comOTotal(q, q.parcelas.filter((_, j) => j !== i))), custo: { ...p.custo, pa: Math.max(0, p.custo.pa - (r.pa ?? 0)) },
          reacoes: (p.reacoes ?? []).map((x): ReacaoNaAcao => (x.id === r.id ? { ...x, pegou: false, desfeita: true } : x)) };
      };
      return { ok: true, dados: [cartao, ...(await regravar(campaignId, v.quem, u, sem))] };
    });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao desfazer a Reação."));
  }
}

// ── 6. Soltar e acordar ─────────────────────────────────────────────

/** Largar quem está agarrado é um Gesto Rápido. A condição sai na mesa do narrador ou de quem controla o alvo. */
export async function soltarAgarradoAction(p: { campaignId: string; sceneId: string; tokenId: string }): Promise<ResultadoPainel<null>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const tokens = await tokensDaCena(p.sceneId), trilha = await trilhaOuLivre(p.sceneId, [p.tokenId], Promise.resolve(tokens)), t = tokens.find((x) => x.id === p.tokenId);
    if (!v.quem.narrador || !t || trilha.participantes.some((x) => x.estado.agarra === t.id)) return nao(FORA);
    await condicao(p.campaignId, t.id, "agarrado", false);
    await condicao(p.campaignId, t.id, "imobilizado", false);
    await gravarNaCena(p.sceneId, [t.id], (e) => mudarEstado(e, t.id, { marcas: estadoDe(e, t.id).marcas.filter((m) => m.onde !== "escapar") }));
    return { ok: true, dados: null };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao soltar."));
  }
}
/** Narrador: acabaram as rodadas de quem foi estrangulado. */
export async function acordarAction(p: { campaignId: string; tokenId: string }): Promise<ResultadoPainel<null>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao(FORA);
    await condicao(p.campaignId, p.tokenId, "inconsciente", false);
    return { ok: true, dados: null };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao acordar."));
  }
}
