"use server";

/**
 * A conjuração no combate — a escrita no servidor.
 *
 * Do navegador só vêm escolhas, lugares e faces de dado: custo, alcance, CD
 * e bônus são relidos aqui. Decidida, a magia vale sem esperar ninguém: o que
 * muda na ficha dos outros o servidor grava como a mesa (`concluir`).
 */

import { type ComEscolha, type ParDoTeste, aEscolher, pedirEscolha } from "../combate/dadoDeSobrecarga";
import { devolverDados, recibosValidos } from "./dadoServidor";
import { consertar } from "./reparoServidor";
import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import {
  applyGmHealing, characterDerivedFormulas, consumeAttackAmmo, consumeItemCharge, computeDerivedStats, getEquippedDefenseProfile, getItemMitAtual, getVertenteLevel, isSpellLearned, normalizeCharacter, regioesComMitPropria,
  setItemMitAtual, setItemPdAtual, type Character, type ItemContent,
} from "@/lib/character";
import { getCharacterForCampaign, updateCharacterSheetPayload } from "@/lib/character/storage";
import { semArmaBase } from "@/lib/character/itemDisplayName";
import { mudancasDaFicha } from "@/lib/character/desfazerDano";
import { addLog } from "@/lib/table/storage";
import { comoMesa } from "@/lib/vtt/comoMesa";
import { readSelectedTokenHud } from "@/lib/vtt/hudStorage";
import type { TableLogEntry } from "@/lib/table";
import {
  alcanceDoEmpurrao, alvoDoTeste, desfechoDoTeste, buscaNoMapa, chaveDaVez, dadosDepois, faseDe, funcionou, partesDoGolpe, sofreu, lerConjuracao, machuca, quemEscolhe, podeDesequilibrar, podeEncerrar, somaDosDados, type Conjuracao, type ConjuracaoLida, type Testada,
} from "../combate/conjuracao";
import { criticoDeJson } from "../combate/criticos";
import {
  ANCORAR, ARMA_DO_CONE, ARPAO, ARPAO_NO_PONTO, CARGA_REMOTA, COLHEITA, CONDUCAO, CONES, ESCONDIDA, EXPLODE, FIXACAO, METROS_DO_DETONADOR, METROS_DO_FILAMENTO, MINA, PA_DE_DETONAR, PEM, PUXAR, SORVER, VERTENTE_DO_ARSENAL, desvioDoArremesso, devolverItem, ehExplosivo, ehInstalado, flechaDe, paDeTirar, type Jogada,
} from "../combate/arsenalNoMapa";
import { ajustesDoGolpe, ajustesDoTeste } from "../combate/estado";
import { lancadaPor } from "../combate/arremessadas";
import { dispositivosDeJson, efeitoNovo, laplaceDe, lugarDeJson, prazoDe, valeEm, type Dispositivo, type Efeito, type Lugar, type RespostaAoSusto } from "../combate/efeitos";
import { municoesDe } from "../combate/bolsa";
import { PECONHA, PLASTICIDADE, cargaDe, daMagia, doLaplace } from "../combate/noAtaque";
import {
  ABSORVER, ATORDOAR, DEFLETIR, DESARMAR, HESITACAO, PACOTE, ESCUDO_INSTINTIVO, ARRANQUE, ATRIBUTO_DO_TESTE, BARREIRA, CONTRAVETOR, EMBALO, ESFERAS, ENLACE, NO_ATAQUE, ASSOMBRAR, COMANDO, REDLINE, USURPACAO, LAPLACE, VEU, PARASITA, PERICIA_DO_TESTE, PROPULSAO, PULSO, TROCA, SOBRESSALTO, ULTIMO_CICLO, NA_ARMADURA, cdDe, dadosDaConjuracao, dadosDoGolpe, magiaDoCombate, noNivel, pagaReacao, semTestar, testaTecnomagia,
  type PericiaDoTeste,
} from "../combate/magias";
import { aplicarComando, type ComandoCombate, type EstadoTrilha } from "../combate/modelo";
import { SEM_REACAO, naoAgiu } from "../combate/modelo";
import { conjuracaoDe, contraMagia, noMesmoVeu, oQueEncerra, psiquicoEm, revelar, velar, cobraDeQuemIgnorou, comResposta, respostasAoSusto, semResposta, somaCognitiva } from "../combate/mente";
import { impactoNaMagia, pontosDos, somaComImpacto, surtosDeJson, urgenciaMaxima, type SurtosAoConjurar } from "../combate/surtos";
import { somar, type Lutador, type Parcela } from "../combate/troca";
import { metrosEntre } from "../combate/area";
import type { PontoAxial } from "../dominio/escalaMapa";
import { ATRIBUTOS, MODIFICADOR_MAX, nomePericia, travarPasso, type P } from "../painel/acoes/ataqueComum";
import { mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { distanciaTokens } from "../painel/acoes/distanciaTokens";
import { espelharNasFichas, gravar, gravarNaCena, gravarOuCalcular, regras, tokensDaCena, trilhaOuLivre } from "./combateServidor";
import { itemNoChao } from "./criticoServidor";
import { devolverDaHabilidade } from "./habilidadeServidor";
import { condicao, curar, mudarFichaDoToken, mudarPv, trazerDaFicha, voltar, type Volta } from "./corpoServidor";
import { cobrar, porMana, reagirCom } from "./magiaServidor";
import { cobrarSurtos, pagarSurtos, prepararSurtos, semSurtos, type FacesDosSurtos } from "./surtoServidor";
import { devolverMunicaoDoAtaque } from "@/lib/character/ammunition";
import { comFichas, defesasDoToken, estadoDe, estaIncapaz, lutadorDe, manda, modelo, mudarFicha, quemPede, reacoesDe, trilhaDaCena, type Quem } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

type Resposta = ResultadoPainel<TableLogEntry>;
const nao = (erro: string): { ok: false; erro: string } => ({ ok: false, erro });
const FORA = "Esta magia não está mais disponível.";
const face = (d: unknown, lados: number): d is number => typeof d === "number" && Number.isInteger(d) && d >= 1 && d <= lados;

// ── Registro ────────────────────────────────────────────────────────

async function lerUltima(campaignId: string, id: string): Promise<{ c: ConjuracaoLida; visibility: TableLogEntry["visibility"] } | null> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("payload->>workflowId", id)
    .in("type", ["spell_cast", "magia_passo"]).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const linhas = ((data ?? []) as TableLogEntry[]).flatMap((l) => { const c = lerConjuracao(l); return c ? [{ c, l }] : []; });
  if (!linhas.length) return null;
  const nova = linhas.reduce((a, b) => (b.c.passo > a.c.passo ? b : a));
  // Um passo guardado do narrador não muda quem pode ver os seguintes.
  const com = await comFichas(nova.c.sceneId, [nova.c.para]);
  return { c: { ...nova.c, para: nova.c.para && com(nova.c.para) }, visibility: linhas.find((x) => x.l.type === "spell_cast" || x.c.passo === 0)?.l.visibility ?? "public" };
}
/** O mesmo, se o narrador não a encerrou. */
const lerAberta = async (campaignId: string, id: string) => { const u = await lerUltima(campaignId, id); return u && faseDe(u.c) === "encerrada" ? null : u; };
const limpa = ({ logId: _l, em: _e, mudou: _m, ...c }: ConjuracaoLida): Conjuracao => c;

function escrever(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao, cartao: P | null = null): Promise<TableLogEntry> {
  return addLog({ campaignId, characterId: manda(q, c.de.characterId) ? c.de.characterId ?? undefined : undefined, type: cartao ? "spell_cast" : "magia_passo", visibility, payload: { ...cartao, workflowId: c.id, conjuracao: c } });
}
const JA_VALEU = "Esta magia já foi aplicada.";
const MESA: Quem = { narrador: true, meus: new Set() };
/** Quanto o empurrão espera por quem pode usar o Contravetor. */
const ESPERA_MS = 8000;
/** Quem está do lado do alvo, perto, com Reação e Mana, e sabe o Contravetor. */
async function quemFreia(campaignId: string, c: Conjuracao): Promise<string[]> {
  const { para } = c;
  if (!para || c.freio || c.solta || c.segura || para.pn === c.de.pn || !funcionou(c) || (c.metros ?? alcanceDoEmpurrao(c)) <= 0 || alcanceDoEmpurrao(c) <= 0) return [];
  const [tokens, trilha] = await Promise.all([tokensDaCena(c.sceneId), trilhaDaCena(c.sceneId)]), freia = magiaDoCombate(CONTRAVETOR)!;
  if (!trilha) return [];
  const podem = await Promise.all(tokens.filter((t) => t.character_id && (t.lado !== "pj") === para.pn && trilha.participantes.some((x) => x.id === t.id) && reacoesDe(trilha, t.id) > 0 && !estaIncapaz(t, trilha)).map(async (t) => {
    const r = await getCharacterForCampaign(campaignId, t.character_id!), ficha = r ? normalizeCharacter(r.payload) : null;
    if (!ficha || !isSpellLearned(ficha, CONTRAVETOR) || (ficha.recursos_atuais?.mana ?? freia.mana) + (ficha.recursos_atuais?.mana_temporaria ?? 0) < freia.mana) return null;
    const d = t.id === para.tokenId ? 0 : await distanciaTokens(c.sceneId, t.id, para.tokenId);
    return d === null || d <= freia.alcance ? t.id : null;
  }));
  return podem.filter((x): x is string => !!x);
}
/**
 * A magia vale. O jogador não escreve na ficha do alvo, então o servidor grava
 * como a mesa. Sem isso neste ambiente, o passo fica decidido e a tela do
 * narrador conclui. `gravado`: o passo já está no registro.
 */
async function concluir(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao, gravado?: TableLogEntry): Promise<Resposta> {
  const fazer = async (): Promise<Resposta> => {
    const com = await comFichas(c.sceneId, [c.para, c.de]), cheia = { ...c, de: com(c.de), para: c.para && com(c.para) }, por = await quemFreia(campaignId, cheia);
    if (por.length) return { ok: true, dados: await escrever(campaignId, MESA, visibility, { ...cheia, segura: { ate: Date.now() + ESPERA_MS, por } }) };
    return aplicar(campaignId, MESA, visibility, cheia);
  };
  if (q.narrador) return fazer();
  const r = await comoMesa(campaignId, c.sceneId, fazer).catch((e: unknown) => { console.error("[magia] a mesa não concluiu:", mensagemDeErro(e, "erro")); return null; });
  if (r && (r.ok || r.erro === JA_VALEU)) return r;
  return { ok: true, dados: gravado ?? await escrever(campaignId, q, visibility, c) };
}
/** Grava o próximo passo; o que já pode valer vale na hora. */
async function seguir(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao): Promise<Resposta> {
  let nova: Conjuracao = { ...c, passo: c.passo + 1 };
  // Grito Psíquico: quem falhou perde uma magia que sustenta, e só escolhe se tiver mais de uma saída.
  if (magiaDoCombate(c.magia)?.encerra && c.para && c.resposta) {
    const itens = funcionou(c) ? oQueEncerra((await trilhaOuLivre(c.sceneId, [])).efeitos, c.para.tokenId) : [];
    nova = { ...nova, itens: itens.length ? itens : undefined, item: itens.length === 1 ? itens[0].id : itens.some((x) => x.id === c.item) ? c.item : undefined };
  }
  if (faseDe(nova) === "aplicar") return concluir(campaignId, q, visibility, nova);
  return { ok: true, dados: await escrever(campaignId, q, visibility, nova) };
}

// ── Custo ───────────────────────────────────────────────────────────

async function devolver(campaignId: string, c: Conjuracao): Promise<void> {
  const { custo, de } = c;
  const g = await gravarNaCena(c.sceneId, [de.tokenId, ...(c.para ? [c.para.tokenId] : [])], (e) => {
    const eu = e.participantes.find((p) => p.id === de.tokenId);
    let x = custo.reacao ? (eu ? aplicarComando(e, { t: "reacoes", id: de.tokenId, gastas: Math.max(0, eu.reacoesGastas - 1) }) : e)
      : aplicarComando(e, { t: "devolverAcao", id: de.tokenId, pa: custo.pa, fecha: custo.abriu });
    const alvo = c.resposta?.reacao && c.para ? x.participantes.find((p) => p.id === c.para!.tokenId) : null;
    if (alvo) x = aplicarComando(x, { t: "reacoes", id: alvo.id, gastas: Math.max(0, alvo.reacoesGastas - 1) });
    if (custo.carga) x = aplicarComando(x, { t: "porEfeito", efeito: custo.carga });
    if (custo.ciclo) x = aplicarComando(x, { t: "porEfeito", efeito: custo.ciclo });
    x = velar(x, de.tokenId, custo.aura);
    return x.efeitos.filter((q) => q.id === c.id || q.id.startsWith(`${c.id}:`)).reduce((y, q) => aplicarComando(y, { t: "tirarEfeito", efeitoId: q.id }), x);
  });
  const mana = custo.mana + custo.temporaria > 0 || !!custo.item || !!custo.municao, mudar = (f: Character) => {
    const x = porMana(f, custo.mana, custo.temporaria), y = custo.item ? devolverItem(x, custo.item) : x;
    return custo.municao ? devolverMunicaoDoAtaque(y, custo.municao) : y;
  };
  if (g.ok && g.depois.participantes.some((p) => p.id === de.tokenId)) await espelharNasFichas(campaignId, g.antes, g.depois, mana ? { tokenId: de.tokenId, mudar } : undefined);
  else if (mana && de.characterId) await mudarFicha(campaignId, de.characterId, mudar);
}
/** O Dado de Sobrecarga e os Surtos usados nesta conjuração voltam, do último para o primeiro. */
async function devolverSurtos(campaignId: string, c: Conjuracao): Promise<void> {
  await devolverDados(campaignId, c.pagos);
  const surtos = [...(c.surtos ?? []), ...(c.desequilibrio ? [c.desequilibrio.surto] : [])];
  if (!surtos.length) return;
  const de = c.de.characterId ? c.de : (await comFichas(c.sceneId, [c.de]))(c.de);
  if (de.characterId) await mudarFicha(campaignId, de.characterId, (f) => semSurtos(f, surtos));
}

// ── 1. Conjurar ─────────────────────────────────────────────────────

export interface PedidoDeConjuracao {
  campaignId: string;
  sceneId: string;
  deTokenId: string;
  magia: string;
  escolha: number;
  nivel: number;
  esferas?: number | null;
  arma?: string | null;
  paraTokenId?: string | null;
  emObjeto?: boolean;
  lugar?: Lugar | null;
  alvo?: string | null;
  porta?: { id: string; abrir: boolean } | null;
  protegido?: boolean;
  metros?: number | null;
  /** Outro avanço de um Arranque ou Propulsão que já está valendo. */
  efeitoId?: string | null;
  dados?: number[];
  quantidade?: number;
  quem?: string | null;
  emVolta?: boolean;
  /** Troca e Enlace: quem participa. */
  juntos?: string[];
  /** Quem está na área, quando todos nela testam. */
  atingidos?: string[];
  /** Tecnomagia de quem conjura, contra um sistema protegido. */
  teste?: number | null;
  /** O Dado de Sobrecarga que caiu junto, e o recibo de quem trocou. */ outro?: number | null; pago?: string | null;
  /** Gasta a energia absorvida: 1 PA a menos numa magia de Energética. */
  carga?: boolean;
  /** Os Surtos anunciados ao conjurar e os dados que eles rolaram. */
  surtos?: SurtosAoConjurar;
  facesDosSurtos?: FacesDosSurtos;
  /** Arremesso: a face do d6 e onde a granada cai com 0, 1, 2 e 3 m de desvio. O servidor escolhe pelo total dele. */
  direcao?: number | null;
  quedas?: { lugar: Lugar; atingidos: string[] }[];
  /** Ajuste no teste de quem usa uma arma ou um explosivo. */
  ajuste?: number;
}
/** O que esta pessoa vai usar do Arsenal: o que sai do inventário e o teste dela. */
async function doArsenal(ficha: Character, eu: { id: string; nome: string }, m: NonNullable<ReturnType<typeof magiaDoCombate>>, pedido: PedidoDeConjuracao, trilha: EstadoTrilha): Promise<{ ok: false; erro: string } | { ok: true; pa: number; nome: string | null; gastar?: (c: Character) => Character; custo: Pick<Conjuracao["custo"], "item" | "municao">; parcelas: Parcela[]; /** O efeito que se gasta. */ usa?: Efeito; cd?: number }> {
  const meu = estadoDe(trilha, eu.id), rodada = trilha.rodada, ajuste = Math.trunc(pedido.ajuste ?? 0);
  if (!Number.isFinite(ajuste) || Math.abs(ajuste) > MODIFICADOR_MAX) return nao("Modificador fora da faixa.");
  const dela = ajuste ? [{ nome: "Ajuste", valor: ajuste }] : [];
  if (ehExplosivo(m.slug)) {
    const i = ficha.inventario?.find((x) => x.id === pedido.arma && x.itemSlug === m.slug && x.quantidade > 0 && x.estado !== "abrigo"), modeloDele = await modelo(m.slug);
    if (!i || !modeloDele) return nao(`${eu.nome} não tem mais ${m.nome}.`);
    if (!consumeItemCharge(ficha, i.id, modeloDele)) return nao(`${eu.nome} não tem mais ${m.nome}.`);
    return {
      ok: true, pa: m.pa + paDeTirar(i.estado, meu.naMao.includes(i.id)), nome: semArmaBase(i.itemNome), gastar: (c) => consumeItemCharge(c, i.id, modeloDele)?.character ?? c, custo: { item: { id: i.id, antes: { ...i } } },
      parcelas: m.arremesso ? [...parcelasDe(ficha, "corpo", "pontaria"), ...ajustesDoTeste(meu, { pericia: "pontaria", rodada }), ...daMagia(trilha.efeitos, eu.id, "pontaria"), ...dela] : [],
    };
  }
  if (m.slug === ANCORAR || m.slug === PUXAR) return { ok: true, pa: 1, nome: null, custo: {}, parcelas: m.slug === PUXAR ? [...parcelasDe(ficha, "corpo", "vigor"), ...ajustesDoTeste(meu, { pericia: "vigor", rodada }), ...daMagia(trilha.efeitos, eu.id, "vigor"), ...dela] : [] };
  // Usa o que a arma guardou ou abriu: a Vitalidade da Voragem, o golpe da Fulminante.
  if (m.slug === SORVER || m.slug === CONDUCAO) {
    const e = trilha.efeitos.find((x) => x.id === pedido.quem && x.de === eu.id && x.magia === (m.slug === SORVER ? COLHEITA : CONDUCAO)), arma = e?.arma && ficha.inventario?.find((x) => x.id === e.arma!.id && x.estado === "empunhado" && !meu.caidas.includes(x.id));
    if (!e || !arma) return nao(m.slug === SORVER ? "A arma não guarda Vitalidade." : "A Condução Contínua pede um acerto com a lança neste turno.");
    if (m.slug === SORVER ? Math.trunc(pedido.escolha) !== (e.esferas ?? 0) - 1 || pedido.paraTokenId !== eu.id : pedido.paraTokenId !== e.em) return nao("Alvo indisponível.");
    return { ok: true, pa: m.pa, nome: semArmaBase(arma.itemNome), custo: {}, parcelas: [], usa: e, ...(m.slug === CONDUCAO ? { cd: e.nivel } : {}) };
  }
  const slugDaArma = ARMA_DO_CONE[m.slug], i = ficha.inventario?.find((x) => x.id === pedido.arma && x.estado === "empunhado" && !meu.caidas.includes(x.id)), item = i ? await modelo(i.itemSlug) : null;
  if (!i || !item || (slugDaArma && i.itemSlug !== slugDaArma)) return nao("Esta arma não está na mão.");
  const cargas = slugDaArma ? CONES[slugDaArma].cargas : 1, gasto = consumeAttackAmmo(ficha, [item], { weaponInstanceId: i.id, quantidade: cargas });
  if (gasto.motivoFalha || !gasto.consumedFromInstanceId) return nao("Munição insuficiente. Recarregue antes de atacar.");
  if (!slugDaArma && flechaDe(gasto.consumedFlechaSlug) !== "arpao") return nao("A flecha escolhida não é a Arpão.");
  const corpo = ajustesDoGolpe(meu, [], { pericia: "pontaria", perto: false, quemId: eu.id, rodada, atributo: "corpo" });
  return {
    ok: true, pa: m.pa, nome: semArmaBase(i.itemNome), gastar: (c) => consumeAttackAmmo(c, [item], { weaponInstanceId: i.id, quantidade: cargas }).character,
    custo: { municao: { instanceId: gasto.consumedFromInstanceId, flechaSlug: gasto.consumedFlechaSlug, quantidade: cargas } },
    parcelas: m.pontaria ? [...parcelasDe(ficha, "corpo", "pontaria"), ...corpo.ajustes, ...daMagia(trilha.efeitos, eu.id, "pontaria"), ...doLaplace(trilha.efeitos, eu.id), ...dela] : [],
  };
}
const USA_DIRETO = [...Object.keys(ARMA_DO_CONE), ARPAO_NO_PONTO, ANCORAR, PUXAR, SORVER, CONDUCAO];
/** Uma dose da glândula vai para uma arma, por 1 PA. */
export async function envenenarAction(p: { campaignId: string; sceneId: string; efeitoId: string; armaId: string }): Promise<ResultadoPainel<null>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const daCena = tokensDaCena(p.sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(p.sceneId, [], daCena)]), e = trilha.efeitos.find((x) => x.id === p.efeitoId && x.magia === PECONHA && !x.arma), t = tokens.find((x) => x.id === e?.em);
    if (!e || !t?.character_id || (e.pd ?? 0) < 1) return nao("Não há mais doses.");
    if (!manda(v.quem, t.character_id)) return nao("Você não controla este personagem.");
    const r = await getCharacterForCampaign(p.campaignId, t.character_id), arma = r && normalizeCharacter(r.payload).inventario?.find((i) => i.id === p.armaId);
    if (!arma) return nao("Arma não encontrada no inventário.");
    const g = await gravarNaCena(p.sceneId, [], (x) => {
      const pagou = aplicarComando(x, { t: "acao", id: t.id, pa: 1 }), dose = aplicarComando(pagou, { t: "mudarEfeito", efeitoId: e.id, mudar: { pd: (e.pd ?? 1) - 1 } });
      return aplicarComando(dose, { t: "porEfeito", efeito: efeitoNovo({ id: crypto.randomUUID(), magia: PECONHA, de: e.de, em: t.id, nivel: e.nivel, vertente: e.vertente, texto: e.texto, ate: e.ate, arma: { id: arma.id, nome: semArmaBase(arma.itemNome) } }) });
    });
    if (!g.ok) return g;
    await espelharNasFichas(p.campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));
    return { ok: true, dados: null };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao aplicar a toxina."));
  }
}

export async function conjurarAction(pedido: PedidoDeConjuracao): Promise<Resposta & ComEscolha> {
  const { campaignId, sceneId } = pedido, brasa = recibosValidos([pedido.pago]).length ? { sobrecarga: true as const } : {};
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const m = magiaDoCombate(pedido.magia);
    const arsenal = m?.vertente === VERTENTE_DO_ARSENAL;
    if (!m || NO_ATAQUE.includes(m.slug) || (arsenal && !ehExplosivo(m.slug) && !USA_DIRETO.includes(m.slug))) return nao("Magia inválida.");
    const daCenaToda = tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCenaToda, trilhaOuLivre(sceneId, [pedido.deTokenId], daCenaToda)]);
    const eu = tokens.find((t) => t.id === pedido.deTokenId), outro = pedido.paraTokenId ? tokens.find((t) => t.id === pedido.paraTokenId) : null;
    if (!eu?.character_id || !manda(v.quem, eu.character_id)) return nao("Você não controla este personagem.");
    if (pedido.paraTokenId && !outro) return nao("Alvo indisponível.");
    const registro = await getCharacterForCampaign(campaignId, eu.character_id);
    if (!registro || registro.campaign_id !== campaignId) return nao("Você não controla este personagem.");
    const ficha = normalizeCharacter(registro.payload);
    if (!arsenal && !isSpellLearned(ficha, m.slug)) return nao(`${eu.nome} não conhece ${m.nome}.`);
    const uso = arsenal ? await doArsenal(ficha, eu, m, pedido, trilha) : null;
    if (uso && !uso.ok) return uso;
    if (m.arremesso && (!face(pedido.teste, 10) || !face(pedido.direcao, 6))) return nao("Role 1d10 e 1d6 na mesa.");
    if ((m.pontaria || m.slug === PUXAR) && !face(pedido.teste, 10)) return nao("O ataque rola 1d10.");
    const jogada: Jogada | null = uso && (m.arremesso || m.pontaria || m.slug === PUXAR) ? { dado: pedido.teste!, parcelas: uso.parcelas, total: pedido.teste! + somar(uso.parcelas), ...brasa } : null;

    const vertente = arsenal ? 0 : Math.max(1, getVertenteLevel(ficha, m.vertente) ?? 1), nivel = m.niveis ? Math.trunc(pedido.nivel) : 1;
    if (m.niveis && !(nivel >= 1 && nivel <= Math.min(m.niveis.length, vertente))) return nao("Nível indisponível para esta Vertente.");
    const escolha = Math.trunc(pedido.escolha);
    if (escolha !== 0 && !(escolha > 0 && escolha < (m.escolhas?.length ?? 1))) return nao("Escolha inválida.");
    const esferas = m.slug === ESFERAS ? Math.max(3, Math.min(6, Math.trunc(pedido.esferas ?? 3))) : null;
    const linha = noNivel(m, nivel, esferas ?? 3), emObjeto = pedido.emObjeto === true && !!m.noObjeto;
    const mover = m.slug === ARRANQUE || m.slug === PROPULSAO || m.slug === EMBALO;
    const quantidade = m.quantidade ? Math.trunc(pedido.quantidade ?? 0) : 0;
    if (m.quantidade && (quantidade < 1 || quantidade > (m.quantidade.max ?? 999))) return nao(`Escolha ${m.quantidade.nome}.`);
    if (m.quantidade?.de === "pv" && quantidade > (ficha.recursos_atuais?.pv ?? 0)) return nao("Você não tem tantos PV.");
    if (m.soOutro && outro?.id === eu.id) return nao("Escolha outra pessoa.");
    const daCena = (ids: readonly string[] | undefined) => [...new Set(ids ?? [])].filter((id) => tokens.some((t) => t.id === id)).slice(0, 40), ladoDe = (id: string) => tokens.find((t) => t.id === id)?.lado === "pj";
    const juntos = m.onde === "dois" || m.onde === "gente" ? daCena(pedido.juntos) : [];
    if (m.onde === "dois" && juntos.length !== 2) return nao("Escolha dois alvos.");
    if (m.onde === "gente" && (juntos.length < (m.minimo ?? 2) || juntos.length > (m.ate ?? 4))) return nao("Escolha quem vai participar.");
    for (const id of juntos) { const d = id === eu.id ? 0 : await distanciaTokens(sceneId, eu.id, id); if (d !== null && d > (m.alcance || m.raio || 0)) return nao(`Alvo fora do alcance (${m.alcance || m.raio} m).`); }
    if (m.fonte && !tokens.some((t) => t.id === pedido.quem && !juntos.includes(t.id))) return nao("Escolha a fonte.");
    let atingidos = m.slug === TROCA ? juntos.filter((id) => ladoDe(id) !== (eu.lado === "pj")) : m.slug === PULSO ? daCena(pedido.atingidos) : m.slug === PEM ? daCena(pedido.atingidos) : m.varios ? juntos : m.observa ? daCena(pedido.atingidos).filter((id) => id !== eu.id && !juntos.includes(id)) : m.todos ? [...new Set(pedido.atingidos ?? [])].filter((id) => tokens.some((t) => t.id === id) && !(m.menosEu && id === eu.id)).slice(0, 40) : [];

    // O alvo e o lugar cabem no alcance?
    let lugar = lugarDeJson(pedido.lugar);
    if (pedido.lugar && !lugar) return nao("Lugar inválido.");
    if (arsenal && m.uso === "mapa" && !lugar) return nao("Escolha um ponto no mapa.");
    if (jogada && m.arremesso) {
      // A tela conhece as paredes e manda as quatro quedas possíveis; quem diz qual vale é o total daqui.
      const desvio = desvioDoArremesso(jogada.total), queda = pedido.quedas?.[desvio], caiu = lugarDeJson(queda?.lugar);
      if (!caiu || metrosEntre(caiu.c, lugar!.c) > desvio + 0.6) return nao("Lugar inválido.");
      Object.assign(jogada, { direcao: pedido.direcao!, desvio, mira: lugar!.c });
      lugar = caiu;
      atingidos = daCena(queda!.atingidos);
    }
    if (outro && !mover && outro.id !== eu.id) {
      const d = await distanciaTokens(sceneId, eu.id, outro.id);
      if (d !== null && d > linha.alcance) return nao(`Alvo fora do alcance (${linha.alcance} m).`);
    }
    if (m.uso !== "mapa" && !mover && m.slug !== ESFERAS && m.slug !== CONTRAVETOR && !outro && !emObjeto) return nao("Escolha o alvo.");
    const metros = mover ? Math.max(0, Math.min(200, Math.trunc(pedido.metros ?? 0))) : null;

    const surtos = surtosDeJson(pedido.efeitoId ? null : pedido.surtos), pontos = pontosDos(surtos), impacto = surtos.impacto ? impactoNaMagia(m, escolha, emObjeto, ficha) : null;
    if (surtos.urgencia > urgenciaMaxima(m, pedido.carga === true)) return nao("A Urgência não passa do custo da magia em PA.");
    if (surtos.impacto && !impacto) return nao("Esta magia não rola dano nem cura.");
    if (pontos.length) { const s = await prepararSurtos(campaignId, eu.character_id, pontos, pedido.facesDosSurtos); if (!s.ok) return s; }
    const daMagiaMesma = dadosDaConjuracao(m, escolha, emObjeto), lados = daMagiaMesma.length && impacto ? [...daMagiaMesma, ...Array.from({ length: impacto.dados }, () => impacto.lados)] : daMagiaMesma, dados = (pedido.dados ?? []).slice(0, lados.length);
    if (lados.some((l, i) => !face(dados[i], l))) return nao(`Role 1d${lados[0]} na mesa.`);
    const municao = pedido.arma?.includes(":") ? municoesDe(ficha).find((x) => x.id === pedido.arma) : undefined;
    if (pedido.arma?.includes(":") && !municao) return nao("Esta munição já acabou.");
    const arma = municao ? { id: municao.id, itemNome: municao.nome } : pedido.arma ? ficha.inventario?.find((i) => i.id === pedido.arma) ?? null : null;
    const doAlvo = pedido.arma && !arma && outro?.character_id && manda(v.quem, outro.character_id) ? normalizeCharacter((await getCharacterForCampaign(campaignId, outro.character_id))?.payload).inventario?.find((i) => i.id === pedido.arma) : null;

    const de = lutadorDe(eu), para = outro ? lutadorDe(outro) : null, aliado = !!para && (outro!.lado === "pj") === (eu.lado === "pj");
    const testa = testaTecnomagia(m, pedido.protegido === true, !!para && !aliado) ? "Tecnomagia" as const : m.sensor || m.contraTecnomagia ? null : para && !semTestar(m, aliado) ? m.teste! : null;
    if (testa === "Tecnomagia" && !face(pedido.teste, 10)) return nao("Role 1d10 de Tecnomagia na mesa.");
    const parcelas = testa === "Tecnomagia" ? parcelasDe(ficha, "mente", "tecnomagia") : [];
    // Sem operador, quem responde é a CD do sistema: ninguém precisa decidir.
    const cdDoSistema = testa === "Tecnomagia" && m.contraTecnomagia && para ? estadoDe(trilha, para.tokenId).maquina?.cd ?? null : null;

    let filamento: Efeito | null = null;
    const efeito = pedido.efeitoId ? trilha.efeitos.find((e) => e.id === pedido.efeitoId && e.de === eu.id && e.magia === m.slug) : null;
    if (pedido.efeitoId && !efeito) return nao(FORA);
    if ((m.slug === ANCORAR || m.slug === PUXAR) && !(filamento = trilha.efeitos.find((e) => e.id === pedido.quem && e.de === eu.id && (e.magia === ARPAO || e.magia === ARPAO_NO_PONTO)) ?? null)) return nao("O filamento já se soltou.");
    const absorvida = pedido.carga === true && m.vertente === "energetica" && m.pa > 0 ? cargaDe(trilha.efeitos, eu.id)?.efeito ?? null : null;
    if (pedido.carga && !absorvida) return nao("A energia absorvida já se dissipou.");
    const id = crypto.randomUUID(), escondida = ehInstalado(m.slug) && escolha === ESCONDIDA;
    // Fica com quem conjura: vale na hora, sem esperar ninguém.
    const junto = (antes: EstadoTrilha): EstadoTrilha => {
      // Agir contra quem não o notava tira a proteção do Nublar antes de a magia valer.
      const e = revelar(antes, eu.id, [...(para && !aliado ? [para.tokenId] : []), ...(m.observa ? [] : atingidos.filter((id) => ladoDe(id) !== (eu.lado === "pj")))]);
      if (efeito) return aplicarComando(e, { t: "mudarEfeito", efeitoId: efeito.id, mudar: { usadoEm: e.rodada } });
      if (absorvida ?? uso?.usa) return aplicarComando(e, { t: "tirarEfeito", efeitoId: (absorvida ?? uso!.usa!).id });
      if (!mover && esferas === null) return e;
      return aplicarComando(e, { t: "porEfeito", efeito: efeitoNovo({ id, magia: m.slug, de: eu.id, em: eu.id, nivel, vertente, ...prazoDe(m.slug, e), ...(m.slug === EMBALO ? { ate: { rodada: e.rodada, janela: e.janela } } : {}), esferas, usadoEm: mover ? e.rodada : null, ...(impacto && esferas !== null ? { impacto: impacto.dados } : {}), ...(surtos.discricao ? { discreta: true as const } : {}) }) });
    };
    if (face(pedido.teste, 10) && (jogada || testa === "Tecnomagia")) {
      const e = aEscolher({ dado: pedido.teste, outro: pedido.outro }, { quem: { tokenId: eu.id, nome: eu.nome }, soma: somar(jogada?.parcelas ?? parcelas), ...(jogada ? (m.arremesso ? { muda: desvioDoArremesso } : {}) : cdDoSistema === null ? {} : { muda: (t: number) => t >= cdDoSistema }) });
      if (e) return pedirEscolha(e);
    }
    const pago = await cobrar(campaignId, sceneId, de, { pa: efeito ? 1 : (uso?.pa ?? m.pa) - (absorvida ? 1 : 0) - surtos.urgencia, mana: efeito ? 0 : linha.mana + (m.quantidade?.de === "mana" ? quantidade : 0), reacao: pagaReacao(m) }, junto, uso?.gastar);
    if (!pago.ok) return pago;

    const base: Conjuracao = {
      id, passo: 0, sceneId, rodada: pago.trilha.rodada, tipo: efeito ? "avancar" : "conjurar", de, para, magia: m.slug, escolha, nivel, vertente, cd: cdDoSistema ?? uso?.cd ?? (jogada && !m.arremesso ? jogada.total : cdDe(m, vertente)), esferas,
      arma: arma || doAlvo ? { id: (arma ?? doAlvo)!.id, nome: semArmaBase((arma ?? doAlvo)!.itemNome) } : null, emObjeto, lugar, alvo: pedido.alvo?.slice(0, 80) ?? null,
      porta: pedido.porta && typeof pedido.porta.id === "string" ? { id: pedido.porta.id, abrir: pedido.porta.abrir === true } : null, protegido: pedido.protegido === true, metros, destino: null,
      origem: efeito?.id ?? null, teste: testa, testada: testa === null || testa === "Resistir" ? null : testa,
      resposta: testa === "Tecnomagia" ? { dado: pedido.teste!, parcelas, total: pedido.teste! + somar(parcelas), passou: cdDoSistema === null ? null : pedido.teste! + somar(parcelas) >= cdDoSistema, reacao: false, ...brasa } : null,
      freio: 0, liberada: false, dados, custo: { ...pago.custo, ...uso?.custo, ...(absorvida ?? uso?.usa ? { carga: absorvida ?? uso!.usa! } : {}) }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null, ...(atingidos.length ? { atingidos } : {}), ...(juntos.length ? { juntos } : {}), ...(m.emVolta && pedido.emVolta ? { emVolta: true as const } : {}), ...(m.presenca && pedido.quem && ladoDe(pedido.quem) === (eu.lado === "pj") ? { quem: pedido.quem, alvo: tokens.find((t) => t.id === pedido.quem)?.nome ?? null } : {}), ...(quantidade ? { quantidade } : {}),
      ...(impacto ? { impacto: impacto.dados } : {}), ...(surtos.discricao ? { discreta: true as const } : {}),
      ...(jogada ? { jogada } : {}), ...(m.pontaria ? { contraAtaque: true as const } : {}), ...(escondida ? { escondida: true as const } : {}), ...(filamento ? { origem: filamento.id } : {}),
      ...(m.slug === ANCORAR && lugar ? { destino: lugar.c, metros: Math.min(m.metros!, Math.max(0, Math.trunc(pedido.metros ?? 0))) } : {}),
    };
    if (recibosValidos([pedido.pago]).length) base.pagos = recibosValidos([pedido.pago]);
    // Sem teste do alvo, vale na hora. A Varredura espera o que só o mapa do narrador sabe.
    if ((m.foco || m.fonte) && pedido.quem && pedido.quem !== para?.tokenId) {
      const foco = tokens.find((t) => t.id === pedido.quem);
      // Quem está escondido pode ser o foco, mas o nome não vai para o chat.
      if (foco) { base.quem = foco.id; base.alvo = (await visibilidadeDe(eu.id, foco.id)) === "gm" ? null : foco.nome; }
    }
    if (para && m.vertente === "cognitiva" && !aliado) { const sentem = await quemSente(sceneId, trilha.efeitos, para.tokenId); if (sentem.length) base.sentem = sentem; }
    const c: Conjuracao = { ...base, liberada: (!testa || cdDoSistema !== null) && !buscaNoMapa({ magia: m.slug, escolha }) };
    const cartao: P = {
      source: "vtt_conjuracao", sceneId, castId: id, spellSlug: m.slug, spellNome: m.nome, characterNome: registro.name, conjuradorNome: registro.name, vertente: m.vertente, nivel,
      alvoNome: para?.nome ?? null, paGasto: c.custo.pa, manaGasta: c.custo.mana + c.custo.temporaria, alcance: linha.alcance === 0 ? "Pessoal" : linha.alcance === 1 ? "Toque" : `${linha.alcance} m`,
      resistencia: testa && testa !== "Tecnomagia" ? `${testa} contra CD ${c.cd}` : null, conjuracaoTexto: m.escolhas?.[escolha]?.nome ?? null,
    };
    // PN escondido não aparece no chat dos jogadores.
    // A mina escondida não vai para a mesa: nem a posição, nem que ela existe.
    const visibility = escondida ? "gm" as const : de.pn && (para || arsenal) ? await visibilidadeDe(eu.id, para?.tokenId ?? eu.id) : "public";
    if (pontos.length) {
      const s = await cobrarSurtos(campaignId, visibility, eu.character_id, pontos, pedido.facesDosSurtos).catch((e: unknown) => ({ ok: false as const, erro: mensagemDeErro(e, "Falha ao usar o Surto.") }));
      if (!s.ok) { await devolver(campaignId, c).catch(seguirSem("conjuracaoActions.devolver")); return s; }
      c.surtos = s.surtos;
    }
    try {
      const log = await escrever(campaignId, v.quem, visibility, c, efeito ? null : cartao);
      // Escrita por quem instalou, e não pela mesa: assim ela continua vendo o que pôs.
      if (escondida) return { ok: true, dados: await escrever(campaignId, v.quem, visibility, { ...c, passo: 1, fim: { dano: null, feito: [], metros: null } }) };
      if (faseDe(c) === "aplicar") return await concluir(campaignId, v.quem, visibility, { ...c, passo: 1 }, v.quem.narrador ? undefined : log);
      return { ok: true, dados: log };
    } catch (e) {
      await devolver(campaignId, c).catch(seguirSem("conjuracaoActions.devolver"));
      await devolverSurtos(campaignId, c).catch(seguirSem("conjuracaoActions.devolverSurtos"));
      throw e;
    }
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao conjurar."));
  }
}

async function visibilidadeDe(de: string, para: string): Promise<"public" | "gm"> {
  const client = await getScopedTableClient();
  const { data } = await client.rpc("read_vtt_action_context", { p_actor_id: de, p_target_id: para });
  return (data as { logVisibility?: string } | null)?.logVisibility === "gm" ? "gm" : "public";
}
function parcelasDe(ficha: Character | null, atributo: string, pericia: string): Parcela[] {
  if (!ficha) return [];
  return [
    { nome: ATRIBUTOS[atributo], valor: Math.trunc(ficha.atributos[atributo as keyof Character["atributos"]] ?? 0) }, { nome: nomePericia(pericia), valor: Math.trunc(ficha.pericias[pericia] ?? 0) },
  ].filter((x) => x.valor !== 0);
}

/** Esporos e Ressonância testam cada pessoa uma vez por conjuração; o resto, uma por rodada. */
const chaveDaPisada = (efeitoId: string, tokenId: string, magia: string, rodada: number) => `${efeitoId}:${tokenId}:${magia === "biotica_esporos" || magia === "energetica_ressonancia" ? 0 : rodada}`;

/** Pisou na área, ou o alvo testa de novo contra uma magia que ainda vale. */
export async function testarContraEfeitoAction(pedido: { campaignId: string; sceneId: string; efeitoId: string; tokenId: string; tipo: "pisar" | "repetir"; /** O narrador disse que entrou: vale mesmo se já testou. */ denovo?: boolean; /** Área em chamas: o dano já rolado. */ dados?: number[] }): Promise<Resposta> {
  const { campaignId, sceneId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const daCena = tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(sceneId, [], daCena)]);
    const e = trilha.efeitos.find((x) => x.id === pedido.efeitoId), m = magiaDoCombate(e?.magia), alvo = tokens.find((t) => t.id === pedido.tokenId), dono = tokens.find((t) => t.id === e?.de);
    if (!e || !m || !alvo) return nao(FORA);
    if (!manda(v.quem, pedido.tipo === "pisar" ? null : alvo.character_id)) return nao("Só quem controla o alvo (ou o narrador) testa.");
    const teste = pedido.tipo === "pisar" ? m.pisar?.[e.escolha] : m.repete === "Vigor" ? "Vigor" : m.teste;
    const arde = pedido.tipo === "pisar" && !!m.arde;
    if ((!teste && !arde) || e.feito) return nao(FORA);
    if (arde && (!v.quem.narrador || pedido.dados?.length !== dadosDoGolpe(m.golpe!.dado).length || !pedido.dados.every((d) => face(d, 6)))) return nao(FORA);
    const id = crypto.randomUUID();
    // A mesma pisada não abre dois testes.
    if (pedido.tipo === "pisar" && !(pedido.denovo && v.quem.narrador) && !(await travarPasso(campaignId, chaveDaPisada(e.id, alvo.id, e.magia, trilha.rodada || Math.floor(Date.now() / 6000)), "pisar", null, {}))) return nao(FORA);
    const c: Conjuracao = {
      id, passo: 0, sceneId, rodada: trilha.rodada, tipo: pedido.tipo, de: dono ? lutadorDe(dono) : { tokenId: e.de, characterId: null, nome: m.nome, pn: true }, para: lutadorDe(alvo),
      magia: e.magia, escolha: e.escolha, nivel: e.nivel, vertente: e.vertente, cd: cdDe(m, e.vertente), esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null, protegido: false,
      metros: null, destino: null, origem: e.id, teste: !teste ? null : teste === "Mobilidade" || teste === "Vigor" ? "Resistir" : teste, testada: !teste || teste === "Resistir" ? null : teste, resposta: null, freio: 0, liberada: arde, dados: arde ? pedido.dados! : [],
      custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null,
    };
    if (arde) return await concluir(campaignId, v.quem, "public", c);
    return { ok: true, dados: await escrever(campaignId, v.quem, "public", c) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao abrir o teste."));
  }
}

// ── 2. O teste do alvo ──────────────────────────────────────────────

export interface TesteDisponivel { testada: Testada; parcelas: Parcela[]; bonus: number }
async function testesDoAlvo(campaignId: string, c: Conjuracao): Promise<TesteDisponivel[]> {
  const para = c.para;
  if (!para || !c.teste || c.teste === "Tecnomagia") return [];
  const pronto = (testada: Testada, parcelas: Parcela[]): TesteDisponivel => ({ testada, parcelas, bonus: somar(parcelas) });
  if (c.teste === "Esquivar") {
    const [tokens, trilha] = await Promise.all([tokensDaCena(c.sceneId), trilhaOuLivre(c.sceneId, [para.tokenId])]);
    const defesas = await defesasDoToken(campaignId, para.characterId, estaIncapaz(tokens.find((t) => t.id === para.tokenId), trilha), false, c.contraAtaque ? { estado: estadoDe(trilha, para.tokenId), contra: c.de.tokenId, rodada: trilha?.rodada ?? 0, laplace: !!laplaceDe(trilha?.efeitos ?? [], para.tokenId) } : undefined);
    return defesas.flatMap((d) => (d.tipo === "esquivar" ? [pronto("Esquivar", d.parcelas)] : d.tipo === "bloquear" && (c.magia === ARRANQUE || magiaDoCombate(c.magia)?.bloqueia) ? [pronto("Bloquear", d.parcelas)] : []));
  }
  const registro = para.characterId ? await getCharacterForCampaign(campaignId, para.characterId) : null, ficha = registro ? normalizeCharacter(registro.payload) : null;
  const quais: PericiaDoTeste[] = c.teste === "Resistir" ? (c.testada ? [c.testada as PericiaDoTeste] : ["Vigor", "Mobilidade"]) : [c.teste];
  const efeitos = (await trilhaOuLivre(c.sceneId, [])).efeitos;
  return quais.map((t) => pronto(t, [...parcelasDe(ficha, ATRIBUTO_DO_TESTE[t], PERICIA_DO_TESTE[t]), ...daMagia(efeitos, para.tokenId, PERICIA_DO_TESTE[t]), ...contraMagia(efeitos, para.tokenId, c.magia, c.tipo === "repetir" ? c.origem : null)]));
}

export async function testesDaConjuracaoAction(p: { campaignId: string; id: string }): Promise<ResultadoPainel<TesteDisponivel[]>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u?.c.para || !manda(v.quem, u.c.para.characterId)) return nao(FORA);
    return { ok: true, dados: await testesDoAlvo(p.campaignId, u.c) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao ler o teste."));
  }
}

/** Narrador: em Resistir, é ele quem diz se é Vigor ou Mobilidade. */
export async function escolherTesteAction(p: { campaignId: string; id: string; testada: "Vigor" | "Mobilidade" }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerAberta(p.campaignId, p.id);
    if (!v.quem.narrador) return nao("Quem escolhe o teste é o narrador.");
    if (!u || u.c.teste !== "Resistir" || u.c.resposta || (p.testada !== "Vigor" && p.testada !== "Mobilidade")) return nao(FORA);
    return seguir(p.campaignId, v.quem, u.visibility, { ...limpa(u.c), testada: p.testada });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao escolher o teste."));
  }
}

/** `dado: null` = não se defende. */
export async function responderConjuracaoAction(p: { campaignId: string; id: string; testada: Testada; dado: number | null; reacao: boolean; ajuste: number } & Partial<Omit<ParDoTeste, "dado">>): Promise<Resposta & ComEscolha> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const u = await lerAberta(campaignId, p.id);
    if (!u?.c.para || u.c.resposta || u.c.cancelada || !u.c.testada) return nao(FORA);
    const c = limpa(u.c), para = u.c.para;
    if (!manda(v.quem, para.characterId)) return nao("Só quem controla o alvo (ou o narrador) testa.");
    if ((p.dado !== null && !face(p.dado, 10)) || !Number.isFinite(p.ajuste) || Math.abs(p.ajuste) > MODIFICADOR_MAX) return nao("O teste rola 1d10.");
    const op = (await testesDoAlvo(campaignId, c)).find((t) => t.testada === p.testada), defende = c.teste === "Esquivar";
    if (p.dado !== null && !op) return nao(`${para.nome} não pode fazer este teste agora.`);
    const trilha = await trilhaOuLivre(c.sceneId, [para.tokenId]), reacao = defende && p.dado !== null && p.reacao && reacoesDe(trilha, para.tokenId) > 0;
    const parcelas = p.dado === null ? [] : [...op!.parcelas, ...[{ nome: "Ajuste", valor: Math.trunc(p.ajuste) }, { nome: "Sem Reação", valor: defende && !reacao ? SEM_REACAO : 0 }].filter((x) => x.valor !== 0)];
    const cd = alvoDoTeste(c, p.testada), pagos = recibosValidos([p.pago]), e = p.dado === null ? null : aEscolher({ dado: p.dado, outro: p.outro }, { quem: para, soma: somar(parcelas), muda: (t) => desfechoDoTeste(c.magia, cd, t) });
    if (e) return pedirEscolha(e);
    if (!(await travarPasso(campaignId, c.id, "defesa", u.c.logId, { dado: p.dado }))) return nao("O teste já foi feito.");
    if (reacao) {
      const g = await gravarOuCalcular(c.sceneId, trilha, (e) => aplicarComando(e, { t: "reagir", id: para.tokenId }));
      if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));
    }
    const total = p.dado === null ? null : p.dado + somar(parcelas);
    const nova: Conjuracao = { ...c, testada: p.testada, resposta: { dado: p.dado, parcelas, total, passou: total !== null && total >= cd, reacao, ...(pagos.length ? { sobrecarga: true as const } : {}) }, ...(pagos.length ? { pagos: [...(c.pagos ?? []), ...pagos] } : {}), liberada: true };
    return await seguir(campaignId, v.quem, u.visibility, nova);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao testar."));
  }
}

/** Surto de Desequilíbrio: o alvo que passou rola de novo, e vale o novo resultado. */
export async function desequilibrarAction(p: { campaignId: string; id: string; faces: FacesDosSurtos } & ParDoTeste): Promise<Resposta & ComEscolha> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(campaignId, p.id);
    if (!u || !podeDesequilibrar(u.c)) return nao("Este teste não pode mais ser refeito.");
    const c = limpa(u.c), de = (await comFichas(c.sceneId, [c.de]))(c.de), r = c.resposta!;
    if (!de.characterId || !manda(v.quem, de.characterId)) return nao("Só quem conjurou usa o Surto de Desequilíbrio.");
    if (!face(p.dado, 10)) return nao("O teste rola 1d10.");
    const s = await prepararSurtos(campaignId, de.characterId, ["Surto de Desequilíbrio"], p.faces);
    if (!s.ok) return s;
    const e = aEscolher(p, { quem: c.para!, soma: somar(r.parcelas), muda: (t) => desfechoDoTeste(c.magia, c.cd, t) }), pagos = recibosValidos([p.pago]);
    if (e) return pedirEscolha(e);
    if (!(await travarPasso(campaignId, `${c.id}:desequilibrio`, "defesa", u.c.logId, { dado: p.dado }))) return nao("Este teste já foi refeito.");
    await pagarSurtos(campaignId, u.visibility, s.prontos);
    const total = p.dado + somar(r.parcelas);
    const nova: Conjuracao = { ...c, resposta: { ...r, dado: p.dado, total, passou: total >= c.cd, sobrecarga: pagos.length ? true : undefined }, ...(pagos.length ? { pagos: [...(c.pagos ?? []), ...pagos] } : {}), desequilibrio: { antes: r, surto: s.prontos.surtos[0] } };
    // Passou de novo e já tinha acabado: fica como estava.
    if (nova.resposta!.passou && c.fim) return { ok: true, dados: await escrever(campaignId, v.quem, u.visibility, { ...nova, passo: nova.passo + 1 }) };
    // Na mesma área, o dano rolado para os outros vale para este também.
    const rolado = c.grupo && machuca(nova) ? (await daMesmaArea(campaignId, c.grupo)).find((x) => x.c.id !== c.id && x.c.dados.length > 0 && machuca(x.c))?.c.dados : undefined;
    return await seguir(campaignId, v.quem, u.visibility, { ...nova, fim: null, ...(rolado ? { dados: rolado } : {}) });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao usar o Surto de Desequilíbrio."));
  }
}

// ── 3. Sensor, dado e destino ──────────────────────────────────────

/** Narrador: diz se o sensor protegido aceita (`passou`). Na Varredura da Sonda, a tela dele manda sozinha os `dispositivos` que o mapa conhece. */
export async function liberarConjuracaoAction(p: { campaignId: string; id: string; passou?: boolean; dispositivos?: Dispositivo[] }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só o narrador libera.");
    const u = await lerUltima(p.campaignId, p.id);
    if (!u || faseDe(u.c) !== "liberar") return nao(FORA);
    const c = limpa(u.c), r = c.resposta;
    const resposta = r && c.teste === "Tecnomagia" ? { ...r, passou: p.passou === true } : r;
    return await seguir(p.campaignId, v.quem, u.visibility, { ...c, resposta, liberada: true, dispositivos: dispositivosDeJson(p.dispositivos) });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao liberar."));
  }
}

/** As outras pessoas da mesma área, cada uma no seu passo mais novo. */
async function daMesmaArea(campaignId: string, grupo: string): Promise<{ c: ConjuracaoLida; visibility: TableLogEntry["visibility"] }[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select("workflowId:payload->>workflowId").eq("campaign_id", campaignId).eq("payload->conjuracao->>grupo", grupo).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const ids = [...new Set(((data ?? []) as { workflowId: string }[]).map((x) => x.workflowId))];
  return (await Promise.all(ids.map((id) => lerUltima(campaignId, id)))).filter((x): x is NonNullable<typeof x> => !!x);
}

/** Quem conjurou rola o dano, escolhe para onde o alvo vai ou, no Desarme, o que ele solta. Numa área, os mesmos dados valem para todos. */
export async function continuarConjuracaoAction(p: { campaignId: string; id: string; dados?: number[]; destino?: PontoAxial; metros?: number; item?: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u) return nao(FORA);
    const c = limpa(u.c), fase = faseDe(c);
    // O que o Grito encerra é escolha de quem o sofreu.
    if (!manda(v.quem, (fase === "item" ? quemEscolhe(c) : c.de).characterId)) return nao(FORA);
    const lados = dadosDepois(c), dados = p.dados ?? [];
    if (fase === "dano" && dados.length === lados.length && lados.every((l, i) => face(dados[i], l))) {
      const outras = c.grupo ? (await daMesmaArea(p.campaignId, c.grupo)).filter((x) => x.c.id !== c.id) : [];
      const falta = outras.find((x) => ["teste", "resposta", "liberar", "saida"].includes(faseDe(x.c)));
      if (falta) return nao(`${falta.c.para?.nome ?? "Alguém"} ainda não testou.`);
      if (!(await travarPasso(p.campaignId, c.grupo ?? c.id, "dano_rolado", u.c.logId, { dados }))) return nao("O dado já foi rolado.");
      for (const x of outras) if (faseDe(x.c) === "dano") await seguir(p.campaignId, v.quem, x.visibility, { ...limpa(x.c), dados });
      return await seguir(p.campaignId, v.quem, u.visibility, { ...c, dados });
    }
    if (fase === "destino" && p.destino && Number.isFinite(p.destino.q) && Number.isFinite(p.destino.r)) {
      return await seguir(p.campaignId, v.quem, u.visibility, { ...c, destino: { q: p.destino.q, r: p.destino.r }, metros: Math.max(0, Math.min(alcanceDoEmpurrao(c), Math.round(p.metros ?? 0))) });
    }
    if (fase === "item" && c.itens?.some((x) => x.id === p.item)) {
      if (!(await travarPasso(p.campaignId, `${c.id}:item`, "defesa", u.c.logId, { item: p.item }))) return nao("O item já foi escolhido.");
      return await seguir(p.campaignId, v.quem, u.visibility, { ...c, item: p.item });
    }
    return nao(FORA);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao continuar a magia."));
  }
}

/** Narrador: a magia já pode valer e o servidor não a concluiu. */
export async function aplicarConjuracaoAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!v.quem.narrador || !u || faseDe(u.c) !== "aplicar") return nao(FORA);
    return await concluir(p.campaignId, v.quem, u.visibility, { ...limpa(u.c), passo: u.c.passo + 1 });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao aplicar a magia."));
  }
}

// ── 4. O que a magia faz ────────────────────────────────────────────

/** Quanto se espera antes de achar que uma tentativa caiu no meio. */
const CAIU_MS = 5000;
/** Só uma vez por magia; se a tentativa anterior caiu antes do fim, a próxima pode passar. */
async function pegarVez(campaignId: string, c: Conjuracao): Promise<boolean> {
  const chave = chaveDaVez(c);
  if (await travarPasso(campaignId, chave, "aplicar_magia", null, {})) return true;
  const client = await getScopedTableClient();
  const [u, { data }] = await Promise.all([lerUltima(campaignId, c.id), client.from("campaign_workflow_steps").select("step, applied_at").eq("campaign_id", campaignId).eq("workflow_id", chave).like("step", "aplicar_magia%")]);
  const feitas = (data ?? []) as { applied_at: string }[];
  if (!u || u.c.fim || u.c.cancelada || feitas.some((x) => Date.now() - Date.parse(x.applied_at) < CAIU_MS)) return false;
  return travarPasso(campaignId, chave, `aplicar_magia:${feitas.length + 1}`, null, {});
}

/** PE, Mana temporária ou PV temporários de quem recebe. */
async function recarregar(campaignId: string, tokenId: string, c: Conjuracao, soma: number): Promise<Volta | null> {
  const regra = await regras(), r = await mudarFichaDoToken(campaignId, tokenId, (f) => {
    const tem = f.recursos_atuais ?? {}, por = (x: Partial<NonNullable<Character["recursos_atuais"]>>) => ({ ...f, recursos_atuais: { ...tem, ...x } as Character["recursos_atuais"] });
    if (c.magia === "energetica_transfusao_de_mana") return por({ mana_temporaria: Math.max(tem.mana_temporaria ?? 0, Math.min(5, (tem.mana_temporaria ?? 0) + (c.quantidade ?? 0))) });
    if (c.magia === "biotica_hiperforca") return por({ pv_temporario: Math.max(5, tem.pv_temporario ?? 0) });
    return applyGmHealing(f, "pe", soma, computeDerivedStats(f.atributos, regra, f.mana_bonus_ruptura ?? 0, characterDerivedFormulas(f)).pe_max, new Date().toISOString()).character;
  });
  return r && r.antes !== r.depois ? { tokenId, mudancas: mudancasDaFicha(r.antes, r.depois) } : null;
}

/** Quem divide o Véu com esta pessoa e está a até 10 m dela. */
async function quemSente(sceneId: string, efeitos: readonly Efeito[], tokenId: string): Promise<string[]> {
  const perto = await Promise.all(noMesmoVeu(efeitos, tokenId).map(async (id) => { const d = await distanciaTokens(sceneId, tokenId, id); return d === null || d <= 10 ? id : null; }));
  return perto.filter((x): x is string => !!x);
}
/** Cada pessoa da área ganha o próprio teste; o dano, quando há, sai de uma rolagem só. */
async function atingir(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], mae: Conjuracao): Promise<void> {
  const m = magiaDoCombate(mae.magia)!, tokens = await tokensDaCena(mae.sceneId), efeitos = m.vertente === "cognitiva" ? (await trilhaOuLivre(mae.sceneId, [])).efeitos : [];
  await Promise.all(mae.atingidos!.map(async (tokenId) => {
    const t = tokens.find((x) => x.id === tokenId);
    if (!t || !(await travarPasso(campaignId, chaveDaPisada(mae.id, tokenId, mae.magia, mae.rodada), "pisar", null, {}))) return;
    const sentem = (t.lado !== "pj") !== mae.de.pn ? await quemSente(mae.sceneId, efeitos, t.id) : [];
    await escrever(campaignId, q, visibility, {
      ...mae, ...(sentem.length ? { sentem } : {}), id: crypto.randomUUID(), passo: 0, tipo: "atingir", grupo: mae.id, origem: mae.id, atingidos: undefined, juntos: undefined, surtos: undefined, jogada: undefined, para: lutadorDe(t), lugar: null, teste: m.teste!, testada: m.teste === "Resistir" ? null : m.teste as Testada,
      resposta: null, liberada: false, dados: [], custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, fim: null,
    });
  }));
}

async function aplicar(campaignId: string, q: Quem, visibility: TableLogEntry["visibility"], c: Conjuracao): Promise<Resposta> {
  if (!(await pegarVez(campaignId, c))) return nao(JA_VALEU);
  const m = magiaDoCombate(c.magia)!, voltas: (Volta | null)[] = [], comandos: ComandoCombate[] = [], { para } = c;
  const pegou = funcionou(c), soma = somaDosDados(c), nivelDe = (slug: string) => (slug === "sangrando" || slug === "queimando" ? 1 : null);
  let dano: number | null = null, metros: number | null = null;
  const cond = async (slug: string, por: boolean, nivelDela: number | null = null) => {
    // Sangue Depurador.
    if (para && por && slug === "envenenado" && valeEm((await trilhaOuLivre(c.sceneId, [])).efeitos, para.tokenId, PLASTICIDADE)?.escolha === 3) return;
    if (para) voltas.push(await condicao(campaignId, para.tokenId, slug, por, nivelDela));
  };
  /** O golpe da magia e a condição de quem falhou. */
  /** Até o fim do próximo turno de quem sofreu. Quem já estava assim continua como estava. */
  const comPrazo = async (slug: string) => {
    if (!para) return;
    const nova = await condicao(campaignId, para.tokenId, slug, true);
    if (nova) voltas.push({ tokenId: para.tokenId, tirar: slug });
    await trazerDaFicha(campaignId, c.sceneId, para.tokenId);
    comandos.push({ t: "ferir", id: para.tokenId, por: c.de.tokenId, condicao: slug, nova: !!nova, volta: nova ? 0 : 1 });
  };
  const golpear = async () => {
    for (const x of para ? partesDoGolpe(c) : []) {
      const na = c.magia === REDLINE ? null : NA_ARMADURA[x.tipo], valor = x.tipo === "psíquico" ? psiquicoEm((await trilhaOuLivre(c.sceneId, [])).efeitos, para!.tokenId, x.valor) : x.valor, r = await mudarPv(campaignId, para!, -valor, na ? { rodada: c.rodada, ...na, cena: c.sceneId } : null);
      dano = (dano ?? 0) + r.final; voltas.push(r.volta);
    }
    if (para && dano) comandos.push({ t: "doeu", id: para.tokenId });
    const causou = sofreu(c).condicao;
    if (!para || !causou) return;
    if (causou.prazo) { await comPrazo(causou.slug); return; }
    if (causou.slug === "sangrando") comandos.push({ t: "ferir", id: para.tokenId, por: c.de.tokenId, condicao: "sangrando" });
    await cond(causou.slug, true, nivelDe(causou.slug));
  };

  const semReacoes = (desde: number) => {
    if (!para) return;
    comandos.push({ t: "semReacao", id: para.tokenId, por: c.id, desde });
    voltas.push({ tokenId: para.tokenId, semReacao: { cena: c.sceneId, por: c.id } });
  };
  /** Assombrar e Manada, depois de postas. Só o Assombrar tira as Reações, até a rodada seguinte. */
  const cobrarDepois = async () => {
    if (!machuca(c)) return;
    await golpear();
    if (c.magia === REDLINE) return;
    if (c.magia === ASSOMBRAR) semReacoes(c.rodada + 1);
    if (c.origem && c.depois?.soma) comandos.push({ t: "mudarEfeito", efeitoId: c.origem, mudar: { teste: { rodada: c.rodada, dado: 0, sobrecarga: false } } });
  };
  let trouxe = false;

  if (c.magia === ATORDOAR || c.magia === DESARMAR) {
    if (pegou && para && c.magia === ATORDOAR) {
      await comPrazo("atordoado");
    } else if (pegou && para) {
      const item = c.itens?.find((x) => x.id === c.item), solto = item && await itemNoChao(c, item);
      if (solto) { c = { ...c, solto }; comandos.push({ t: "soltar", id: para.tokenId, item: solto }); voltas.push({ tokenId: para.tokenId, solto: { cena: c.sceneId, id: solto.id } }); }
    }
  }
  else if (c.tipo === "repetir") {
    const preso = c.origem ? (await trilhaOuLivre(c.sceneId, [])).efeitos.find((x) => x.id === c.origem) : undefined;
    if (pegou && preso?.traz && para && (await condicao(campaignId, para.tokenId, preso.traz, false))) voltas.push({ tokenId: para.tokenId, por: { slug: preso.traz, name: preso.traz } });
    if (c.origem) comandos.push(pegou ? { t: "tirarEfeito", efeitoId: c.origem } : { t: "mudarEfeito", efeitoId: c.origem, mudar: { ferido: undefined } });
    if (c.depois) await cobrarDepois();
  }
  else if (c.tipo === "sofrer") await cobrarDepois();
  else if (EXPLOSOES.includes(c.magia) && c.tipo === "conjurar") { if (c.origem) comandos.push({ t: "tirarEfeito", efeitoId: c.origem }); }
  else if (c.tipo === "atingir" || (c.tipo === "pisar" && (m.golpe || m.condicao))) {
    await golpear();
    if (pegou && alcanceDoEmpurrao(c) > 0) metros = c.metros ?? alcanceDoEmpurrao(c);
    if (pegou && m.semReacao) semReacoes(0);
    if (pegou && m.encerra && c.item) {
      const saem = (await trilhaOuLivre(c.sceneId, [])).efeitos.filter((x) => conjuracaoDe(x.id) === c.item);
      for (const x of saem) comandos.push({ t: "tirarEfeito", efeitoId: x.id });
      if (saem.length) voltas.push({ tokenId: para!.tokenId, efeitos: { cena: c.sceneId, lista: saem } });
    }
  } else if (c.tipo === "pisar") {
    if (c.magia === "material_armadilha") comandos.push({ t: "mudarEfeito", efeitoId: c.origem!, mudar: { feito: true, ate: null, texto: "Permanece", ...(c.escolha === 0 ? { pd: 4 } : {}) } });
    if (pegou) await cond(c.magia === "material_armadilha" && c.escolha === 0 ? "agarrado" : "caido", true);
  } else if (pegou || c.magia === ARRANQUE || (m.golpe && para)) {
    if (m.golpe && para) {
      await golpear();
      if (pegou && c.magia === "cognitiva_ataque_fantasma") comandos.push({ t: "reagir", id: para.tokenId });
    } else if (c.magia === ARRANQUE && para && pegou) {
      const golpe = Math.floor((c.metros ?? 0) / 10), r = await mudarPv(campaignId, para, -golpe, { rodada: c.rodada, cena: c.sceneId });
      dano = r.final; voltas.push(r.volta, (await mudarPv(campaignId, c.de, -Math.floor(golpe / 2), { rodada: c.rodada })).volta);
    } else if (c.magia === "biotica_febre" && para) { dano = soma + c.vertente; voltas.push((await mudarPv(campaignId, para, -dano)).volta); }
    else if (m.cura && para) voltas.push((await curar(campaignId, c.sceneId, para, soma)).volta);
    else if (c.magia === "material_consertar" && para) voltas.push(await consertar(campaignId, para, soma, c.escolha === 0 ? "pd" : "mit"));
    else if (c.magia === "biotica_anamnese" && c.escolha === 0) await cond("envenenado", false);
    else if (c.magia === "energetica_equalizacao") await cond(c.escolha === 0 ? "saturado" : "insaturado", false);
    else if (c.magia === "cinetica_estase" && para) await cond("agarrado", true);
    else if (m.traz && para) { trouxe = !!(await condicao(campaignId, para.tokenId, m.traz, true)); if (trouxe) voltas.push({ tokenId: para.tokenId, tirar: m.traz }); }
    else if (c.magia === "biotica_nervo_morto" && c.escolha === 1) await cond("lento", true);
    else if (c.magia === "biotica_plasticidade" && c.escolha === 3) await cond("envenenado", false);
    else if (c.magia === "biotica_transfusao" && para) {
      voltas.push((await mudarPv(campaignId, c.de, -(c.quantidade ?? 0))).volta, (await curar(campaignId, c.sceneId, para, 2 * (c.quantidade ?? 0))).volta);
    } else if (para && (m.recupera || c.magia === "energetica_transfusao_de_mana" || c.magia === "biotica_hiperforca")) voltas.push(await recarregar(campaignId, para.tokenId, c, soma));
    if (pegou && para && alcanceDoEmpurrao(c) > 0) metros = c.metros ?? alcanceDoEmpurrao(c);
  }

  const pdDaBarreira = c.magia === BARREIRA ? noNivel(m, c.nivel).pd ?? 5 : (m.pd?.[c.escolha] || (c.magia === "biotica_hiperforca" ? 0 : m.reserva?.n)) || null;
  // A Leitura da Sonda não apaga a Varredura; o Buscar do Índice acaba na hora.
  const soAgora = (c.magia === "sinaptica_sonda" && c.escolha === 1) || (c.magia === "sinaptica_indice" && c.escolha === 0);
  // Em Manada e Comando, a magia fica em cada um que falhou, e não em quem conjurou.
  const deixa = (c.tipo === "conjurar" ? !m.varios : c.tipo === "atingir" && (!!m.varios || !!m.observa)) && pegou && !soAgora && !!m.dura && c.magia !== ARRANQUE && c.magia !== PROPULSAO && c.magia !== ESFERAS && c.magia !== EMBALO;
  // O Desequilíbrio virou o resultado: a magia que tinha acabado volta a valer.
  if (c.tipo === "repetir" && !pegou && c.desequilibrio && c.origem) {
    for (const efeito of (await ultimasVoltas(campaignId, c.id)).flatMap((x) => x.efeitos?.lista ?? [])) comandos.push({ t: "porEfeito", efeito });
  }
  if (c.magia === ULTIMO_CICLO && c.tipo === "conjurar" && para) {
    const maquina = estadoDe(await trilhaDaCena(c.sceneId), para.tokenId).maquina;
    if (maquina && !maquina.ciclo) { comandos.push({ t: "maquina", id: para.tokenId, maquina: { ...maquina, ciclo: true } }); voltas.push({ tokenId: para.tokenId, ciclo: { cena: c.sceneId } }); }
  }
  let tirado: Efeito | undefined, tirouPa: Volta | null = null;
  const perde = para ? sofreu(c).pa : 0;
  const g = await gravarNaCena(c.sceneId, [c.de.tokenId, ...(para ? [para.tokenId] : [])], (e) => {
    tirado = (c.tipo === "repetir" && pegou) || EXPLOSOES.includes(c.magia) ? e.efeitos.find((x) => x.id === c.origem) : undefined;
    let x = comandos.reduce(aplicarComando, e);
    if (deixa) {
      const efeito: Efeito = efeitoNovo({
        id: c.tipo === "atingir" ? `${c.grupo}:${para!.tokenId}` : c.id, magia: c.magia, escolha: c.escolha, nivel: c.nivel, vertente: c.vertente, de: c.de.tokenId, ...prazoDe(c.magia, x),
        em: para && !c.emObjeto ? para.tokenId : m.emSi || m.segue || c.emVolta || !c.lugar ? c.de.tokenId : null, lugar: m.segue || c.emVolta ? null : c.lugar, pd: pdDaBarreira, pdMax: pdDaBarreira, arma: c.arma, alvo: c.alvo, quem: c.quem ?? null, dispositivos: c.dispositivos, ...(c.discreta ? { discreta: true as const } : {}),
      });
      if (trouxe) efeito.traz = m.traz;
      if (m.observa && c.tipo === "conjurar") efeito.gente = c.juntos ?? [];
      const quemSofre = para ? x.participantes.find((y) => y.id === para.tokenId) : undefined;
      // Já agiu: a ordem vale para o próximo turno, na outra rodada; e o PA do Redline também.
      if (c.magia === COMANDO && quemSofre && !naoAgiu(quemSofre)) efeito.ate = { rodada: x.rodada + 1, janela: "lentos" };
      if (c.magia === REDLINE) efeito.feito = !!quemSofre && naoAgiu(quemSofre);
      const alvo = c.magia === PARASITA ? x.participantes.find((y) => y.id === para?.tokenId) : null;
      // O parasita age no começo do turno: se o turno já passou, só na próxima rodada.
      if (alvo && (alvo.aberto || alvo.paGasto > 0)) efeito.usadoEm = x.rodada;
      if (c.magia === PARASITA && c.impacto) efeito.impacto = c.impacto;
      const gente = c.magia === ENLACE ? c.juntos ?? [] : c.magia === VEU ? c.juntos ?? [] : c.magia === PULSO || c.magia === PEM ? c.atingidos ?? [] : null;
      x = gente ? gente.reduce((y, id, i) => aplicarComando(y, { t: "porEfeito", efeito: { ...efeito, id: i ? `${c.id}:${i}` : c.id, em: id, lugar: null } }), x) : aplicarComando(x, { t: "porEfeito", efeito });
    }
    const lento = perde ? x.participantes.find((y) => y.id === para!.tokenId) : null;
    if (lento) {
      // Ainda não agiu: o próximo turno é nesta rodada. Se já agiu, só na outra.
      const quanto = lento.aberto || lento.encerrou ? 0 : Math.min(perde, lento.paTotal - lento.paGasto);
      tirouPa = quanto > 0 ? { tokenId: lento.id, pa: { cena: c.sceneId, quanto } } : { tokenId: lento.id, semEfeito: { cena: c.sceneId, id: `${c.id}:pa` } };
      x = quanto > 0 ? aplicarComando(x, { t: "pa", id: lento.id, gasto: lento.paGasto + quanto }) : aplicarComando(x, { t: "porEfeito", efeito: efeitoNovo({ id: `${c.id}:pa`, magia: c.magia, de: c.de.tokenId, em: lento.id, vertente: 0, texto: `${perde} PA a menos no próximo turno` }) });
    }
    if (c.magia === "cognitiva_ruido_mental" && pegou && para) {
      const p = x.participantes.find((y) => y.id === para.tokenId);
      // Já gastou tudo: a próxima rodada começa com 1 a menos.
      if (p && p.paGasto < p.paTotal) x = aplicarComando(x, { t: "pa", id: p.id, gasto: p.paGasto + 1 });
      else if (p) x = aplicarComando(x, { t: "porEfeito", efeito: efeitoNovo({ id: c.id, magia: c.magia, de: c.de.tokenId, em: p.id, vertente: c.vertente, texto: "1 PA a menos na próxima rodada" }) });
    }
    return x;
  });
  // Sem combate, a condição já está na ficha e não há onde guardar o resto.
  if (!g.ok && c.rodada !== 0 && (deixa || comandos.length > 0)) return nao(g.erro);
  if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));

  if (c.tipo === "conjurar" && c.atingidos?.length && m.teste) await atingir(campaignId, q, visibility, c);

  // Desfazer só um dos alvos tira o que ficou nele.
  if (deixa && c.tipo === "atingir") voltas.push({ tokenId: para!.tokenId, semEfeito: { cena: c.sceneId, id: `${c.grupo}:${para!.tokenId}` } });
  const guardar = [...voltas, tirouPa].filter((x): x is Volta => !!x), doEfeito: Volta[] = tirado ? [{ tokenId: c.de.tokenId, efeitos: { cena: c.sceneId, lista: [tirado] } }] : [];
  const log = await escrever(campaignId, q, visibility, { ...c, fim: { dano, feito: guardar.map((x) => x.tokenId), metros } });
  await addLog({ campaignId, type: "magia_snapshot", visibility: "gm", payload: { workflowId: c.id, voltas: [...guardar, ...doEfeito] } }).catch(seguirSem("conjuracaoActions.addLog", null));
  return { ok: true, dados: log };
}
const EXPLOSOES = Object.values(EXPLODE);
/** O que a última aplicação guardou para poder voltar. */
async function ultimasVoltas(campaignId: string, id: string): Promise<Volta[]> {
  const client = await getScopedTableClient();
  const { data } = await client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "magia_snapshot").eq("payload->>workflowId", id).order("created_at", { ascending: false }).limit(1);
  return (data as { payload: { voltas?: Volta[] } }[] | null)?.[0]?.payload.voltas ?? [];
}

// ── 5. Voltar atrás ─────────────────────────────────────────────────

/** Antes de valer: quem conjurou desiste ou o narrador recusa, e o custo volta. */
export async function cancelarConjuracaoAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u || !manda(v.quem, u.c.de.characterId)) return nao(FORA);
    // Quem foi atingido junto com outros não sai sozinho: a magia inteira volta.
    // Os de um tiro não têm magia por trás: cada um sai sozinho.
    if (u.c.grupo && !u.c.golpe && v.quem.narrador) return desfazerConjuracaoAction({ campaignId: p.campaignId, id: u.c.grupo });
    return await cancelarUma(p.campaignId, v.quem, u);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao cancelar a magia."));
  }
}
async function cancelarUma(campaignId: string, q: Quem, u: { c: ConjuracaoLida; visibility: TableLogEntry["visibility"] }): Promise<Resposta> {
  const c = limpa(u.c), fase = faseDe(c);
  if (fase === "fim" || fase === "cancelada" || (!q.narrador && c.resposta && c.teste !== "Tecnomagia")) return nao("Esta magia já foi resolvida.");
  if (!(q.narrador ? await pegarVez(campaignId, c) : await travarPasso(campaignId, c.id, "defesa", u.c.logId, { cancelada: true }))) return nao("Esta magia já foi resolvida.");
  await devolver(campaignId, c);
  await voltarResposta(campaignId, c);
  await devolverSurtos(campaignId, c);
  return { ok: true, dados: await escrever(campaignId, q, u.visibility, { ...c, passo: c.passo + 1, cancelada: true }) };
}

/** Narrador: a magia para onde está, com o custo já pago. Numa área, vale para todos que ainda faltavam. `reabrir`: volta a esperar do mesmo ponto. */
export async function encerrarConjuracaoAction(p: { campaignId: string; id: string; reabrir?: boolean }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador encerra uma magia." };
    const u = await lerUltima(campaignId, p.id);
    if (!u) return { ok: false, erro: FORA };
    const juntas = u.c.grupo ? await daMesmaArea(campaignId, u.c.grupo) : [u], mudam = juntas.filter((x) => (p.reabrir ? faseDe(x.c) === "encerrada" : podeEncerrar(x.c)));
    if (!mudam.length) return { ok: false, erro: p.reabrir ? FORA : "Esta magia já está valendo." };
    return { ok: true, dados: await Promise.all(mudam.map((x) => {
      const { encerrada: _e, ...c } = limpa(x.c);
      return escrever(campaignId, v.quem, x.visibility, { ...c, passo: c.passo + 1, ...(p.reabrir ? {} : { encerrada: true as const }) });
    })) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, p.reabrir ? "Falha ao reabrir a magia." : "Falha ao encerrar a magia.") };
  }
}

/** Narrador: depois de valer, desfaz o que a magia mudou e devolve o custo. */
export async function desfazerConjuracaoAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  const { campaignId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao("Só o narrador desfaz.");
    const u = await lerUltima(campaignId, p.id);
    if (!u?.c.fim || u.c.desfeita) return nao(FORA);
    if (!(await travarPasso(campaignId, p.id, "desfazer_magia", u.c.logId, {}))) return nao("Esta magia já foi desfeita.");
    // Desfazer a área desfaz o que ela fez em cada pessoa.
    if (u.c.atingidos?.length) for (const x of (await daMesmaArea(campaignId, p.id)).reverse()) await (x.c.fim ? desfazerConjuracaoAction({ campaignId, id: x.c.id }) : cancelarUma(campaignId, v.quem, x));
    const voltas = await ultimasVoltas(campaignId, p.id), c = limpa(u.c);
    // Do último para o primeiro: dois danos no mesmo corpo se desfazem na ordem inversa.
    for (const x of [...voltas].reverse()) {
      const l = c.para?.tokenId === x.tokenId ? c.para : c.de;
      await voltar(campaignId, l, x);
      if (x.item && l.characterId) await mudarFicha(campaignId, l.characterId, (f) => x.item!.reduce((a, i) => (i.tipo === "pd" ? setItemPdAtual(a, i.id, i.valor) : setItemMitAtual(a, i.id, i.valor, null, i.regiao)), f));
    }
    // A trilha acompanha a condição que voltou, sem esperar uma tela aberta.
    for (const id of new Set(voltas.flatMap((x) => (x.mudancas || x.tirar || x.por ? [x.tokenId] : [])))) await trazerDaFicha(campaignId, c.sceneId, id).catch(seguirSem("conjuracaoActions.trazerDaFicha"));
    if (c.origem && c.tipo === "pisar") await gravarNaCena(c.sceneId, [], (e) => aplicarComando(e, { t: "mudarEfeito", efeitoId: c.origem!, mudar: { feito: false } }));
    if (c.tipo === "conjurar" || c.tipo === "avancar") await devolver(campaignId, c);
    await voltarResposta(campaignId, c);
    await devolverSurtos(campaignId, c);
    if (c.escondida) await tirarDaMesa(campaignId, c.id);
    return { ok: true, dados: await escrever(campaignId, v.quem, u.visibility, { ...c, passo: c.passo + 1, desfeita: true }) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao desfazer a magia."));
  }
}

/** O dano do sucesso crítico foi desfeito: os testes que ele abriu também, do último para o primeiro. */
export async function voltarTestesDoCritico(campaignId: string, critico: unknown): Promise<void> {
  const v = await quemPede(campaignId);
  if (!v.ok || !v.quem.narrador) return;
  for (const { id } of [...(criticoDeJson(critico)?.testes ?? [])].reverse()) {
    const u = await lerUltima(campaignId, id);
    if (!u?.c.golpe || u.c.cancelada || u.c.desfeita) continue;
    await (u.c.fim ? desfazerConjuracaoAction({ campaignId, id }) : cancelarUma(campaignId, v.quem, u));
  }
}

// ── 6. O que acontece sozinho ───────────────────────────────────────

/** Febre: na primeira vez em que gasta o 3º PA da rodada, 1d4 + Biótica. */
export async function febreAction(p: { campaignId: string; sceneId: string; efeitoId: string; dado: number }): Promise<ResultadoPainel<{ nome: string; dano: number }>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador || !face(p.dado, 4)) return nao(FORA);
    const [trilha, tokens] = await Promise.all([trilhaDaCena(p.sceneId), tokensDaCena(p.sceneId)]);
    const e = trilha?.efeitos.find((x) => x.id === p.efeitoId), alvo = tokens.find((t) => t.id === e?.em);
    if (!trilha || !e || !alvo || e.usadoEm === trilha.rodada) return nao(FORA);
    const g = await gravarNaCena(p.sceneId, [], (x) => aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: { usadoEm: x.rodada } }));
    if (!g.ok) return g;
    const dano = p.dado + e.vertente;
    await mudarPv(p.campaignId, lutadorDe(alvo), -dano);
    return { ok: true, dados: { nome: alvo.nome, dano } };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao aplicar a Febre."));
  }
}

/** O parasita morde no primeiro turno da rodada, e quem o pôs recupera metade do que ele tirou. */
export async function parasitaAction(p: { campaignId: string; sceneId: string; efeitoId: string; dados: number[] }): Promise<ResultadoPainel<{ nome: string; dano: number; dono: string; cura: number }>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador || !Array.isArray(p.dados) || !p.dados.every((d) => face(d, 4))) return nao(FORA);
    const [trilha, tokens] = await Promise.all([trilhaDaCena(p.sceneId), tokensDaCena(p.sceneId)]);
    const e = trilha?.efeitos.find((x) => x.id === p.efeitoId && x.magia === PARASITA), alvo = tokens.find((t) => t.id === e?.em), dono = tokens.find((t) => t.id === e?.de);
    if (!trilha || !e || !alvo || e.usadoEm === trilha.rodada || p.dados.length !== 1 + (e.impacto ?? 0) || !(await travarPasso(p.campaignId, `${e.id}:${trilha.rodada}`, "parasita", null, {}))) return nao(FORA);
    const g = await gravarNaCena(p.sceneId, [], (x) => aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: { usadoEm: x.rodada, impacto: null } }));
    if (!g.ok) return g;
    const quanto = somaComImpacto(p.dados, e.impacto) + e.vertente, antes = await pvDe(alvo.id), r = await mudarPv(p.campaignId, lutadorDe(alvo), -quanto), depois = await pvDe(alvo.id);
    const dano = antes !== null && depois !== null ? Math.max(0, antes - depois) : r.final, cura = dono ? (await curar(p.campaignId, p.sceneId, lutadorDe(dono), Math.floor(dano / 2))).final : 0;
    return { ok: true, dados: { nome: alvo.nome, dano, dono: dono?.nome ?? "", cura } };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao aplicar o Parasita."));
  }
}
/** Uma conjuração nascida de uma magia que já está valendo em alguém. */
async function doEfeito(sceneId: string, e: Efeito, rodada: number, x: Pick<Conjuracao, "tipo" | "teste" | "dados"> & { depois: NonNullable<Conjuracao["depois"]> }): Promise<Conjuracao | null> {
  const tokens = await tokensDaCena(sceneId), alvo = tokens.find((t) => t.id === e.em), dono = tokens.find((t) => t.id === e.de), m = magiaDoCombate(e.magia)!;
  return alvo ? {
    id: crypto.randomUUID(), passo: 0, sceneId, rodada, de: dono ? lutadorDe(dono) : { tokenId: e.de, characterId: null, nome: m.nome, pn: true }, para: lutadorDe(alvo),
    magia: e.magia, escolha: e.escolha, nivel: e.nivel, vertente: e.vertente, cd: cdDe(m, e.vertente), esferas: null, arma: null, emObjeto: false, lugar: null, alvo: null, porta: null, protegido: false,
    metros: null, destino: null, origem: e.id, testada: x.teste as Testada | null, resposta: null, freio: 0, liberada: !x.teste,
    custo: { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false }, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null, ...(e.quem ? { quem: e.quem } : {}), ...x,
  } : null;
}
/** Narrador: a Manada cobra de quem contrariou o impulso, e o Assombrar, de quem ignorou a sombra. */
export async function cobrarAction(p: { campaignId: string; sceneId: string; efeitoId: string; dados: number[] }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const trilha = await trilhaDaCena(p.sceneId), e = trilha?.efeitos.find((x) => x.id === p.efeitoId);
    if (!v.quem.narrador || !trilha || !e?.em) return nao(FORA);
    const ignorou = cobraDeQuemIgnorou(e, trilha.participantes.find((x) => x.id === e.em) ?? null, trilha.rodada), dado = ignorou ? "1d6" : e.deve?.dado, lados = dado ? dadosDoGolpe(dado) : [];
    if (!dado || p.dados.length !== lados.length || !lados.every((l, i) => face(p.dados[i], l))) return nao(FORA);
    if (!(await travarPasso(p.campaignId, `${e.id}:${ignorou ? trilha.rodada : e.deve!.rodada}`, "cobrar", null, {}))) return nao(FORA);
    const c = await doEfeito(p.sceneId, e, trilha.rodada, { tipo: "sofrer", teste: null, dados: p.dados, depois: { dado, soma: somaCognitiva(e, trilha.rodada) } });
    if (!c) return nao(FORA);
    const g = await gravar(p.sceneId, (x) => aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: ignorou ? { usadoEm: x.rodada } : { deve: undefined } }));
    return g.ok ? await concluir(p.campaignId, v.quem, "public", c) : g;
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao cobrar o dano."));
  }
}

/** Narrador: o Redline terminou e a máquina perde 1d6 PD, sem Resistência. */
export async function terminarRedlineAction(p: { campaignId: string; sceneId: string; id: string; dado: number }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const [trilha, u] = await Promise.all([trilhaDaCena(p.sceneId), lerUltima(p.campaignId, p.id)]), mae = u?.c;
    if (!v.quem.narrador || !trilha || !mae?.para || mae.magia !== REDLINE || mae.tipo !== "conjurar" || !mae.fim || mae.desfeita || mae.cancelada || mae.sceneId !== p.sceneId || trilha.efeitos.some((x) => x.id === p.id) || !face(p.dado, 6)) return nao(FORA);
    if (!(await travarPasso(p.campaignId, `${p.id}:acabou`, "cobrar", null, {}))) return nao(FORA);
    const e = efeitoNovo({ id: p.id, magia: REDLINE, de: mae.de.tokenId, em: mae.para.tokenId, nivel: mae.nivel, vertente: mae.vertente });
    const c = await doEfeito(p.sceneId, e, trilha.rodada, { tipo: "sofrer", teste: null, dados: [p.dado], depois: { dado: "1d6", soma: false } });
    return c ? await concluir(p.campaignId, v.quem, "public", c) : nao(FORA);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao encerrar o Redline."));
  }
}

/** Assombrar: quem conjurou diz de que lado a sombra vem nesta rodada, e pode mudar até o alvo responder. Fugir e Confrontar custam 1 PA. `onde`: de onde quem foge saiu. */
export async function assustarAction(p: { campaignId: string; sceneId: string; efeitoId: string; rumo?: number; resposta?: RespostaAoSusto; onde?: PontoAxial }): Promise<ResultadoPainel<TableLogEntry | null>> {
  try {
    const s = await sombraDe(p);
    if (!s.ok) return s;
    const { q, trilha, e, dono } = s;
    if (p.resposta === undefined) {
      if (!Number.isFinite(p.rumo) || (e.susto?.rodada === trilha.rodada && e.susto.resposta)) return nao(FORA);
      if (!manda(q, dono(e.de))) return nao("Você não controla quem conjurou.");
      const g = await gravar(p.sceneId, (x) => (x.efeitos.find((y) => y.id === e.id)?.susto?.rodada === x.rodada && x.efeitos.find((y) => y.id === e.id)?.susto?.resposta ? x
        : aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: { susto: { rodada: x.rodada, rumo: ((p.rumo! % 360) + 360) % 360, resposta: null } } })));
      return g.ok ? { ok: true, dados: null } : g;
    }
    const { resposta } = p;
    if (!manda(q, dono(e.em))) return nao("Só quem controla o alvo (ou o narrador) responde.");
    if (!respostasAoSusto(e, trilha.rodada, true).includes(resposta)) return nao(FORA);
    const quem = trilha.participantes.find((x) => x.id === e.em);
    if (resposta !== "ignorar" && !quem) return nao(FORA);
    const onde = resposta === "fugir" && Number.isFinite(p.onde?.q) && Number.isFinite(p.onde?.r) ? { c: { q: p.onde!.q, r: p.onde!.r } } : {};
    const c = resposta === "confrontar" ? await contraASombra(p.sceneId, e, trilha.rodada) : null;
    if (resposta === "confrontar" && !c) return nao(FORA);
    const g = await gravar(p.sceneId, (x) => comResposta(x, e.id, resposta, { ...onde, ...(c ? { teste: c.id } : {}) }));
    if (!g.ok) return g;
    if (g.antes === g.depois) return nao(FORA);
    await espelharNasFichas(p.campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));
    return { ok: true, dados: c && await escrever(p.campaignId, q, "public", c) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao responder à sombra."));
  }
}
const contraASombra = (sceneId: string, e: Efeito, rodada: number) => doEfeito(sceneId, e, rodada, { tipo: "repetir", teste: "Vontade", dados: [], depois: { dado: "1d4", soma: somaCognitiva(e, rodada) } });
async function sombraDe(p: { campaignId: string; sceneId: string; efeitoId: string }): Promise<{ ok: false; erro: string } | { ok: true; q: Quem; trilha: EstadoTrilha; e: Efeito & { em: string }; dono: (id: string) => string | null }> {
  const v = await quemPede(p.campaignId);
  if (!v.ok) return v;
  const [trilha, tokens] = await Promise.all([trilhaDaCena(p.sceneId), tokensDaCena(p.sceneId)]), e = trilha?.efeitos.find((x) => x.id === p.efeitoId && x.magia === ASSOMBRAR);
  return trilha && e?.em ? { ok: true, q: v.quem, trilha, e: { ...e, em: e.em }, dono: (id) => tokens.find((t) => t.id === id)?.character_id ?? null } : nao(FORA);
}

/** O que o alvo precisa tirar no dado para confrontar a sombra. */
export async function testeDaSombraAction(p: { campaignId: string; sceneId: string; efeitoId: string }): Promise<ResultadoPainel<{ cd: number; bonus: number }>> {
  try {
    const s = await sombraDe(p);
    if (!s.ok) return s;
    if (!manda(s.q, s.dono(s.e.em))) return nao(FORA);
    const c = await contraASombra(p.sceneId, s.e, s.trilha.rodada);
    return c ? { ok: true, dados: { cd: c.cd, bonus: (await testesDoAlvo(p.campaignId, { ...c, para: c.para && (await comFichas(p.sceneId, [c.para]))(c.para) }))[0]?.bonus ?? 0 } } : nao(FORA);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao ler o teste."));
  }
}

/** Voltar atrás na resposta: antes de o dano de quem ignorou cair, ou de o teste de quem confronta rolar. */
export async function desfazerSustoAction(p: { campaignId: string; sceneId: string; efeitoId: string }): Promise<ResultadoPainel<TableLogEntry | null>> {
  try {
    const s = await sombraDe(p);
    if (!s.ok) return s;
    const { q, trilha, e } = s, susto = e.susto;
    if (!manda(q, s.dono(e.em))) return nao("Só quem controla o alvo (ou o narrador) desfaz.");
    if (!susto?.resposta || susto.rodada !== trilha.rodada || (susto.resposta === "ignorar" && e.usadoEm === trilha.rodada)) return nao(FORA);
    if (susto.resposta === "confrontar") {
      const u = susto.volta?.teste ? await lerUltima(p.campaignId, susto.volta.teste) : null;
      return !u || u.c.resposta ? nao("O teste já foi rolado.") : await cancelarUma(p.campaignId, q, u);
    }
    const g = await gravar(p.sceneId, (x) => semResposta(x, e.id));
    if (!g.ok) return g;
    await espelharNasFichas(p.campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));
    return { ok: true, dados: null };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao desfazer a resposta."));
  }
}
/** O teste de quem confrontou não valeu: a sombra espera de novo e o PA volta. */
async function voltarResposta(campaignId: string, c: Conjuracao): Promise<void> {
  if (c.magia !== ASSOMBRAR || c.tipo !== "repetir" || !c.origem) return;
  const g = await gravar(c.sceneId, (e) => (e.efeitos.find((x) => x.id === c.origem)?.susto?.volta?.teste === c.id ? semResposta(e, c.origem!) : e));
  if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("conjuracaoActions.espelharNasFichas"));
}
const pvDe = async (tokenId: string): Promise<number | null> => { const hud = await readSelectedTokenHud(tokenId); return hud?.character ? normalizeCharacter(hud.character).recursos_atuais?.pv ?? null : hud?.resources?.pv?.atual ?? null; };

/** Contravetor no meio da magia de outro: o empurrão perde até 5 m. */
export async function frearAction(p: { campaignId: string; id: string; tokenId: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id), fase = u && faseDe(u.c);
    if (!u?.c.para || fase !== "freio" || !u.c.segura!.por.includes(p.tokenId)) return nao(FORA);
    const quem = await reagirCom(p.campaignId, v.quem, u.c.sceneId, p.tokenId, u.c.para.tokenId, CONTRAVETOR);
    if (!quem.ok) return quem;
    return await seguir(p.campaignId, v.quem, u.visibility, { ...limpa(u.c), freio: 5, metros: u.c.metros === null ? null : Math.max(0, u.c.metros - 5) });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao usar o Contravetor."));
  }
}
/** Quem podia segurar deixou, ou o tempo acabou. */
export async function soltarEmpurraoAction(p: { campaignId: string; id: string }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerUltima(p.campaignId, p.id);
    if (!u || faseDe(u.c) !== "freio") return nao(FORA);
    const { ate, por } = u.c.segura!, donos = por.length === 1 ? (await tokensDaCena(u.c.sceneId)).filter((t) => t.id === por[0]).map((t) => t.character_id) : [];
    // Antes do tempo, só quem é o único que pode segurar, ou o narrador.
    if (!v.quem.narrador && Date.now() < ate - 500 && !donos.some((d) => manda(v.quem, d))) return nao(FORA);
    return await seguir(p.campaignId, v.quem, u.visibility, { ...limpa(u.c), solta: true });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao continuar a magia."));
  }
}

/** Quem esta pessoa comanda e sabe reagir com magia. O narrador responde só pelos PN. */
export async function reacoesMagicasAction(p: { campaignId: string; sceneId: string }): Promise<ResultadoPainel<{ tokenId: string; nome: string; pn: boolean; magias: string[]; bonus: number; cinetica: number }[]>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const tokens = (await tokensDaCena(p.sceneId)).filter((t) => t.character_id && manda(v.quem, t.character_id) && (!v.quem.narrador || t.lado !== "pj"));
    const lidos = await Promise.all(tokens.map(async (t) => {
      const r = await getCharacterForCampaign(p.campaignId, t.character_id!), ficha = r ? normalizeCharacter(r.payload) : null;
      const magias = ficha ? ["cinetica_prumo", "biotica_sobressalto", CONTRAVETOR, DEFLETIR, ABSORVER, ESCUDO_INSTINTIVO, HESITACAO, PACOTE, USURPACAO, LAPLACE].filter((m) => isSpellLearned(ficha, m)) : [];
      return { tokenId: t.id, nome: t.nome, pn: t.lado !== "pj", magias, bonus: Math.trunc(ficha?.atributos.corpo ?? 0) + Math.trunc(ficha?.pericias.reflexos ?? 0), cinetica: (ficha && getVertenteLevel(ficha, "cinetica") || 1) + Math.trunc(ficha?.pericias.reflexos ?? 0) };
    }));
    return { ok: true, dados: lidos.filter((x) => x.magias.length > 0) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao ler as Reações."));
  }
}

/** Narrador: a Estase acabou e o alvo volta ao chão. */
export async function soltarAction(p: { campaignId: string; tokenId: string }): Promise<ResultadoPainel<null>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return nao(FORA);
    await condicao(p.campaignId, p.tokenId, "agarrado", false);
    return { ok: true, dados: null };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao encerrar a Estase."));
  }
}

/** Sobressalto contra uma magia ou armadilha: Reflexos contra a CD. */
export async function sobressaltoNaMagiaAction(p: { campaignId: string; id: string; tokenId: string } & ParDoTeste): Promise<Resposta & ComEscolha> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerAberta(p.campaignId, p.id);
    if (!u?.c.para || u.c.resposta || u.c.sobressalto || u.c.cancelada || u.c.fim) return nao(FORA);
    if (!face(p.dado, 10)) return nao("O Sobressalto rola 1d10.");
    const { cd, logId } = u.c, pagos = recibosValidos([p.pago]);
    const r = await reagirCom(p.campaignId, v.quem, u.c.sceneId, p.tokenId, u.c.para.tokenId, SOBRESSALTO, {
      escolher: (f, quem) => aEscolher(p, { quem, soma: Math.trunc(f.atributos.corpo ?? 0) + Math.trunc(f.pericias.reflexos ?? 0), muda: (t) => t >= cd }),
      pegar: () => travarPasso(p.campaignId, `${p.id}:sobressalto`, "defesa", logId, { dado: p.dado }), erro: "Esta magia já teve um Sobressalto.",
    });
    if (!r.ok) return r;
    const total = p.dado + Math.trunc(r.ficha.atributos.corpo ?? 0) + Math.trunc(r.ficha.pericias.reflexos ?? 0), passou = total >= u.c.cd;
    return await seguir(p.campaignId, v.quem, u.visibility, { ...limpa(u.c), ...(pagos.length ? { pagos: [...(u.c.pagos ?? []), ...pagos] } : {}), sobressalto: { por: { tokenId: p.tokenId, characterId: null, nome: r.nome, pn: false }, dado: p.dado, ...(pagos.length ? { sobrecarga: true as const } : {}), total, passou, aberto: passou, destino: null } });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao usar o Sobressalto."));
  }
}

/** `livre`: saiu do alcance, da linha ou da área, e a magia não o afeta. */
export async function sairDaMagiaAction(p: { campaignId: string; id: string; destino: PontoAxial | null; livre: boolean }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const u = await lerAberta(p.campaignId, p.id), s = u?.c.sobressalto;
    if (!u?.c.para || !s?.aberto) return nao(FORA);
    const dono = (await tokensDaCena(u.c.sceneId)).find((t) => t.id === s.por.tokenId);
    if (!manda(v.quem, u.c.para.characterId) && !manda(v.quem, dono?.character_id ?? null)) return nao("Só quem reagiu escolhe para onde sair.");
    const destino = p.destino && Number.isFinite(p.destino.q) && Number.isFinite(p.destino.r) ? { q: p.destino.q, r: p.destino.r } : null, c = limpa(u.c), sobressalto = { ...s, aberto: false, destino };
    if (!destino || !p.livre) return await seguir(p.campaignId, v.quem, u.visibility, { ...c, sobressalto });
    if (!(await travarPasso(p.campaignId, c.id, "defesa", u.c.logId, { dado: s.dado }))) return nao("O teste já foi feito.");
    return await seguir(p.campaignId, v.quem, u.visibility, { ...c, sobressalto, testada: "Sobressalto", liberada: true, resposta: { dado: s.dado, parcelas: [{ nome: "Reflexos", valor: s.total - s.dado }].filter((x) => x.valor !== 0), total: s.total, passou: true, reacao: false } });
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao sair do lugar."));
  }
}

// ── 7. O que está instalado no mapa ─────────────────────────────────

/** Uma mina ou carga que só quem instalou e o narrador recebem. */
export interface Escondido { id: string; magia: string; de: Lutador; lugar: Lugar; rodada: number }

/** Some da tela de quem instalou. Só o id vai para a mesa: nem o lugar, nem o que era. */
async function tirarDaMesa(campaignId: string, id: string): Promise<TableLogEntry> {
  return addLog({ campaignId, type: "objeto_fora", visibility: "public", payload: { objetoId: id } });
}
/** As instalações escondidas que ainda valem. O banco só devolve as que esta pessoa pode ler. */
async function escondidos(campaignId: string, sceneId: string): Promise<(Escondido & { explosoes: number })[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).in("type", ["spell_cast", "magia_passo"]).eq("payload->conjuracao->>escondida", "true").eq("payload->conjuracao->>sceneId", sceneId).is("deleted_at", null);
  if (error) throw new Error(error.message);
  const ultimas = new Map<string, ConjuracaoLida>();
  for (const l of (data ?? []) as TableLogEntry[]) { const c = lerConjuracao(l), v = c && ultimas.get(c.id); if (c && (!v || c.passo > v.passo)) ultimas.set(c.id, c); }
  const vivas = [...ultimas.values()].filter((c) => c.fim && !c.desfeita && !c.cancelada && c.lugar), ids = vivas.map((c) => c.id);
  if (!ids.length) return [];
  const [fora, feitas] = await Promise.all([
    client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "objeto_fora").in("payload->>objetoId", ids),
    client.from("table_logs").select().eq("campaign_id", campaignId).in("type", ["spell_cast", "magia_passo"]).in("payload->conjuracao->>origem", ids).is("deleted_at", null),
  ]);
  if (fora.error || feitas.error) throw new Error((fora.error ?? feitas.error)!.message);
  const sairam = new Set(((fora.data ?? []) as { payload: P }[]).map((x) => x.payload.objetoId)), explosoes = new Map<string, ConjuracaoLida>();
  for (const l of (feitas.data ?? []) as TableLogEntry[]) { const c = lerConjuracao(l), v = c && explosoes.get(c.id); if (c && c.tipo === "conjurar" && (!v || c.passo > v.passo)) explosoes.set(c.id, c); }
  return vivas.flatMap((c) => {
    const dela = [...explosoes.values()].filter((x) => x.origem === c.id);
    return sairam.has(c.id) || dela.some((x) => !x.desfeita && !x.cancelada) ? [] : [{ id: c.id, magia: c.magia, de: c.de, lugar: c.lugar!, rodada: c.rodada, explosoes: dela.length }];
  });
}
export async function escondidosAction(p: { campaignId: string; sceneId: string }): Promise<ResultadoPainel<Escondido[]>> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    return { ok: true, dados: (await escondidos(p.campaignId, p.sceneId)).map(({ explosoes: _e, ...x }) => x) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao ler o que está instalado."));
  }
}

/** O objeto instalado, à vista ou não, e quem o pôs. */
async function instalado(campaignId: string, sceneId: string, id: string, trilha: EstadoTrilha | null): Promise<{ magia: string; lugar: Lugar; de: string; efeito: Efeito | null; vez: number } | null> {
  const e = trilha?.efeitos.find((x) => x.id === id && x.lugar && ehInstalado(x.magia));
  if (e) {
    const client = await getScopedTableClient(), { data } = await client.from("table_logs").select("workflowId:payload->>workflowId").eq("campaign_id", campaignId).eq("payload->conjuracao->>origem", id).eq("payload->conjuracao->>tipo", "conjurar");
    return { magia: e.magia, lugar: e.lugar!, de: e.de, efeito: e, vez: new Set(((data ?? []) as { workflowId: string }[]).map((x) => x.workflowId)).size };
  }
  const x = (await escondidos(campaignId, sceneId)).find((y) => y.id === id);
  return x ? { magia: x.magia, lugar: x.lugar, de: x.de.tokenId, efeito: null, vez: x.explosoes } : null;
}

/** A mina percebe alguém (só a mesa do narrador diz) ou quem instalou aciona o detonador. */
export async function detonarAction(p: { campaignId: string; sceneId: string; objetoId: string; lugar: Lugar; atingidos: string[] }): Promise<Resposta> {
  const { campaignId, sceneId } = p;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaOuLivre(sceneId, [])]), o = await instalado(campaignId, sceneId, p.objetoId, trilha), dono = tokens.find((t) => t.id === o?.de), lugar = lugarDeJson(p.lugar);
    if (!o || !trilha) return nao("Este explosivo não está mais no mapa.");
    if (o.magia === MINA ? !v.quem.narrador : !manda(v.quem, dono?.character_id)) return nao(o.magia === MINA ? "A mina explode quando alguém chega perto." : "Só quem instalou aciona o detonador.");
    if (!lugar || metrosEntre(lugar.c, o.lugar.c) > 0.6) return nao("Lugar inválido.");
    const slug = EXPLODE[o.magia], m = magiaDoCombate(slug)!, daCarga = o.magia === CARGA_REMOTA;
    // "defesa": o passo que o banco também deixa o jogador gravar. Quem pode detonar já foi conferido acima.
    if (!(await travarPasso(campaignId, `${p.objetoId}:explode:${o.vez}`, "defesa", null, {}))) return nao("Este explosivo já detonou.");
    const oculto = !!dono && dono.lado !== "pj" && (await visibilidadeDe(dono.id, dono.id)) === "gm";
    const de: Lutador = dono ? { ...lutadorDe(dono), ...(oculto ? { characterId: null, nome: m.nome } : {}) } : { tokenId: o.de, characterId: null, nome: m.nome, pn: true };
    const semCusto = { pa: 0, abriu: false, mana: 0, temporaria: 0, reacao: false };
    let custo: Conjuracao["custo"] = semCusto;
    if (daCarga && dono?.character_id) {
      const pago = await cobrar(campaignId, sceneId, lutadorDe(dono), { pa: PA_DE_DETONAR, mana: 0, reacao: false });
      if (!pago.ok) return pago;
      custo = pago.custo;
    }
    const c: Conjuracao = {
      id: crypto.randomUUID(), passo: 0, sceneId, rodada: trilha.rodada, tipo: "conjurar", de, para: null, magia: slug, escolha: 0, nivel: 1, vertente: 0, cd: cdDe(m, 0), esferas: null, arma: null, emObjeto: false, lugar, alvo: null, porta: null, protegido: false,
      metros: null, destino: null, origem: p.objetoId, teste: null, testada: null, resposta: null, freio: 0, liberada: true, dados: [], custo, dispositivos: [], fim: null, cancelada: false, desfeita: false, sobressalto: null,
      atingidos: [...new Set(p.atingidos)].filter((id) => tokens.some((t) => t.id === id)).slice(0, 40),
    };
    const cartao: P = {
      source: "vtt_conjuracao", sceneId, castId: c.id, spellSlug: slug, spellNome: m.nome, characterNome: de.nome, conjuradorNome: de.nome, vertente: m.vertente, nivel: 1, alvoNome: null, paGasto: custo.pa, manaGasta: 0, alcance: daCarga ? `${METROS_DO_DETONADOR} m` : `${m.raio} m`,
      resistencia: `Esquivar contra CD ${c.cd}`, conjuracaoTexto: null,
    };
    const log = await escrever(campaignId, v.quem, "public", c, cartao);
    return await concluir(campaignId, v.quem, "public", { ...c, passo: 1 }, log);
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao detonar."));
  }
}

/** `mostrar`: passa a aparecer para todos. Sem isso, sai do mapa. Quem instalou ou o narrador. */
export async function mudarEscondidoAction(p: { campaignId: string; sceneId: string; objetoId: string; mostrar: boolean }): Promise<Resposta> {
  try {
    const v = await quemPede(p.campaignId);
    if (!v.ok) return v;
    const x = (await escondidos(p.campaignId, p.sceneId)).find((y) => y.id === p.objetoId);
    if (!x) return nao("Este explosivo não está mais no mapa.");
    if (p.mostrar) {
      const g = await gravarNaCena(p.sceneId, [], (e) => aplicarComando(e, { t: "porEfeito", efeito: efeitoNovo({ id: x.id, magia: x.magia, de: x.de.tokenId, vertente: 0, lugar: x.lugar, ...prazoDe(x.magia, e) }) }));
      if (!g.ok) return g;
    }
    return { ok: true, dados: await tirarDaMesa(p.campaignId, x.id) };
  } catch (e) {
    return nao(mensagemDeErro(e, "Falha ao mudar o explosivo."));
  }
}

/** O golpe foi desfeito: o que o tiro abriu em volta e deixou no mapa também volta. */
export async function voltarDoTiro(campaignId: string, sceneId: string, workflowId: string, grupoId: string | null): Promise<void> {
  const v = await quemPede(campaignId);
  if (!v.ok || !v.quem.narrador) return;
  const client = await getScopedTableClient(), { data, error } = await client.from("table_logs").select("workflowId:payload->>workflowId").eq("campaign_id", campaignId).eq("payload->conjuracao->golpe->>workflowId", workflowId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  for (const id of new Set(((data ?? []) as { workflowId: string }[]).map((x) => x.workflowId))) {
    const u = await lerUltima(campaignId, id);
    if (!u || u.c.cancelada || u.c.desfeita || magiaDoCombate(u.c.magia)?.vertente !== VERTENTE_DO_ARSENAL) continue;
    await (u.c.fim ? desfazerConjuracaoAction({ campaignId, id }) : cancelarUma(campaignId, v.quem, u));
  }
  let preso: string | null = null, sairam: Efeito[] = [];
  await gravarNaCena(sceneId, [], (e) => (sairam = e.efeitos.filter((x) => x.id.startsWith(`${workflowId}:`)), e).efeitos.filter((x) => x.id.startsWith(`${workflowId}:`) || (grupoId && x.id.startsWith(`${grupoId}:`))).reduce((y, x) => { if (x.magia === FIXACAO && x.feito) preso = x.em; return aplicarComando(y, { t: "tirarEfeito", efeitoId: x.id, volta: true }); }, e.participantes.reduce((y, x) => {
    const ficam = x.estado.caidas.filter((i) => !lancadaPor(i, workflowId)), marcas = x.estado.marcas.filter((m) => !m.id.startsWith(`${workflowId}:`));
    return ficam.length === x.estado.caidas.length && marcas.length === x.estado.marcas.length ? y : aplicarComando(y, { t: "mudarEstado", id: x.id, mudar: { caidas: ficam, marcas } });
  }, e)));
  if (preso) { await condicao(campaignId, preso, "agarrado", false); await trazerDaFicha(campaignId, sceneId, preso); }
  await devolverDaHabilidade(campaignId, sceneId, sairam);
}
