"use server";

/**
 * A troca de ataque e defesa do combate — a escrita no servidor.
 *
 *   atacar → defender → (trocar pelo Dado de Sobrecarga) → região e dano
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

import { type ComEscolha, type ParDoTeste, aEscolher, pedirEscolha } from "../combate/dadoDeSobrecarga";
import { devolverDados, recibosValidos } from "./dadoServidor";
import { itemDisplayName, semArmaBase } from "@/lib/character/itemDisplayName";
import "server-only";
import { getScopedTableClient } from "@/lib/auth/scopedClient";
import { fetchControlledCharacterIdsStrict } from "@/lib/campaign/session";
import {
  consumeAttackAmmo, devolverMunicaoDoAtaque, getEquippedDefenseProfile, getVertenteLevel, isSpellLearned, normalizeCharacter, normalizeCombatActionContent, normalizeItemContent, resolveAttackDetails, setItemPdAtual,
  type Character, type CombatActionContent, type ItemContent,
} from "@/lib/character";
import { damageDice } from "@/lib/character/attack";
import { ataqueCorpoACorpo } from "@/lib/character/attackWeapon";
import { nasDuasMaos } from "@/lib/character/kits";
import { efeitoDaRajada, municaoPorDisparo, perfilDaRajada } from "@/lib/character/rajada";
import { periciaAtual } from "@/lib/character/periciasRenomeadas";
import { devolverSobrecarga, lerCobranca, type CobrancaDeSobrecarga } from "@/lib/character/sobrecargaCobranca";
import { getCharacterForCampaign } from "@/lib/character/storage";
import { dispersaoEm, weaponRangeAt } from "@/lib/character/weaponRange";
import { getCombatAction, getItem } from "@/lib/content";
import { addLog } from "@/lib/table/storage";
import type { TableLogEntry } from "@/lib/table";
import { carregarTrilha } from "@/lib/vtt/sceneStorage";
import { danificarObjeto } from "@/lib/vtt/sceneStorage";
import { ehMagista, montarArsenal } from "../combate/arsenal";
import { type AcaoDaMaquina, type Substituida, acoesDaMaquina, substituidaDeJson } from "../combate/substituir";
import { empurraoDeJson, propriedadesDoCritico, type EmpurraoDoCritico } from "../combate/criticos";
import { ehLeve, municaoDoTiro } from "../combate/bolsa";
import { ajusteDaCobertura, grauValido, type Grau } from "../combate/cobertura";
import { ajustesDoGolpe, marcaNova, marcasDe, semMarcas, type EstadoDoCorpo, type Ferimento, type LadoDoCorpo, type TipoDeFerimento } from "../combate/estado";
import type { PontoAxial } from "../dominio/escalaMapa";
import { efeitoNovo, laplaceDe, valeEm, type Efeito } from "../combate/efeitos";
import { ABSORVER, DEFLETIR, EMBALO, ESCUDO_INSTINTIVO, HESITACAO, LAPLACE, PACOTE, PRUMO, RAJADA, SOBRESSALTO, USURPACAO, magiaDoCombate } from "../combate/magias";
import {
  ARSENAL, CAMA, PECONHA, RAJADAS, RICOCHETE, armaDoArsenal, cargaDe, chavesDoTeste, daMagia, danoDaRajada, doLaplace, ehDeArremesso, ehProjetilFisico, extrasDeQuemSofre, extrasDoAtaque, extrasDoRevestimento, parcelasDasChaves, penalidadeDoGiro,
} from "../combate/noAtaque";
import { auraPerdida, revelar, velar } from "../combate/mente";
import { aplicarComando, cicloUsado, reacoesRestantes, type EstadoTrilha } from "../combate/modelo";
import { trilhaDeJson } from "../combate/serializacao";
import { impactoNaMagia, pontosDos, surtosDeJson, urgenciaMaxima, type SurtosAoConjurar } from "../combate/surtos";
import type { SurtoCobrado } from "@/lib/character/surtoCobranca";
import {
  CD_SEM_DEFESA, SEM_DEFESA, atingiu, cobriuOGolpe, dadoDaDefesa, trocaDaDefesaMuda, podeSeguir, cdDoAtaque, cdDoAtaqueValida, erraSemDefesa, COBERTURA_TOTAL, DESARMADO, SEM_PA_DO_PACOTE, chaveDaDefesa, ehProjetil, reacoesDeJson, semDefesaPossivel, usaSistema, vezDaDefesa, nomeDaDefesa, NOME_DA_DEFESA, PA_DO_ATAQUE, ajustesDaDefesa, ajustesDoAtaque, defesasPossiveis, defesaAutomaticaDe, desfecho, maisNoDano, massivoDe, opcoesDeJson, somar, encerradosDe, trocadosPorOutro, type NaCobertura,
  type ArmaUsada, type DadoExtra, type LaplaceFeita, type Lutador, type OpcaoDeDefesa, type ReacaoNaAcao, type Sobressalto, type Parcela, type TipoDeDefesa,
} from "../combate/troca";
import { ATRIBUTOS, MODIFICADOR_MAX, dadoNormalValido, nomePericia, num, travarPasso, txt, type P, ultimaDefesa } from "../painel/acoes/ataqueComum";
import { desfazerDanoAction } from "../painel/acoes/combatePainel";
import { exigirAcessoPainel, mensagemDeErro, type ResultadoPainel } from "../painel/acoes/comum";
import { distanciaTokens } from "../painel/acoes/distanciaTokens";
import { comoMesa, temMesa } from "@/lib/vtt/comoMesa";
import { espelharNasFichas, gravar, gravarNaCena, gravarOuCalcular, recursosDaFicha, regras, tokensDaCena, trilhaOuLivre, type LinhaToken } from "./combateServidor";
import { porMana, reagirCom, tirarMana } from "./magiaServidor";
import { anotarUsurpacao, cobrarPacote, devolverPacote, esperar, gravarReacao, mandaNaReacao, naAcaoDe, pelaMesa, reagirComLaplace, reagirNaAcao, travados, voltarReacao, voltarReacoes, type PedidoDeReacao } from "./reacaoServidor";
import { cobrarSurtos, prepararSurtos, semSurtos, type FacesDosSurtos } from "./surtoServidor";
import { mudarFichaDoToken, trazerDaFicha } from "./corpoServidor";
import { voltarDoTiro, voltarTestesDoCritico } from "./conjuracaoActions";
import { ficaOndeCai, pecasNaMao } from "../combate/arremessadas";
import { type Desvio, erroNosDesvios, juntarDesvios } from "../combate/serpentina";
import { depoisDoTiro, rastroDeJson } from "./tiroServidor";
import { AUTONOMIA, DANO_DA_EXPLOSIVA, FANTASMA, DA_FLECHA, SINTONIA, flechaDe, type Rastro } from "../combate/arsenalNoMapa";
import { voltarCondicoes } from "./criticoServidor";
import {
  BRASA, ENTRE_OS_DA_VARREDURA, ESPECTRO, SOMBRA, VELADA, VELADA_NO_REGISTRO, PROJETEIS_FANTASMA, fantasmaDe, projeteisDe, METROS_DA_VARREDURA, METROS_DO_DESVIO, SCIZZORS, acelerou, danoDaArea, soResiste, METROS_DO_VINCULO, acesaDe, ajustesDaArma, autonomiaDe, cadenciaDe, comODado, coneDasEscolhas, doGolpe, ehFlatline, ehRevenant, ehSidewinder, reparteOsDesvios, extrasDaChamada, semAsPecas, escolhasValidas, habilidadeDeJson, ignoraParcial, jaGastouAutonomia, outraDoPar, semSeDeslocar, sintoniaDe,
  type HabilidadeDoGolpe,
} from "../combate/familias";
import { ajustarDesvios, depoisDaHabilidade } from "./habilidadeServidor";
import { abrirToxina } from "./toxina";
import { cobrarODado, armaUsada, armaduraDoAlvo, comFichas, comQueSeDefende, estaIncapaz, estadoDe, lutadorDe, manda, modelo, mudarFicha, quemPede, reacoesDe, trilhaDaCena, type Quem } from "./trocaServidor";
import { seguirSem } from "@/lib/logger";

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
  /** Os Surtos anunciados com a Rajada Elemental, um por ponto. */
  surtos?: SurtoCobrado[];
  /** A carga da Motosserra desta rodada, que volta com o cancelamento. */
  autonomia?: string;
  /** A aura de Nublar que este ataque tirou de quem atacou. */
  aura?: string;
  /** As magias que este ataque usou, como estavam antes. */
  efeitos: Efeito[];
  mana?: { normal: number; temporaria: number };
  /** Mira, Finta e o que mais o golpe gastou, como estava antes. */
  estado?: Pick<EstadoDoCorpo, "marcas" | "oculto" | "leve" | "secundario"> & Partial<Pick<EstadoDoCorpo, "caidas" | "soltos">>;
  /** Reações que o ataque gastou de quem atacou. */
  reacao?: number;
}

// ── Peças ───────────────────────────────────────────────────────────

/** O passo mais novo de cada ataque pedido. O que o narrador encerrou antes do dano só vem com `comEncerrados`. */
async function lerPassos(campaignId: string, campo: "workflowId" | "grupoId", id: string, comEncerrados = false): Promise<TableLogEntry[]> {
  const client = await getScopedTableClient();
  const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq(`payload->>${campo}`, id)
    .in("type", [...PASSOS, "attack_closed"]).is("deleted_at", null).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const lidos = (data ?? []) as TableLogEntry[], passos = lidos.filter((l) => l.type !== "attack_closed"), vistos = new Set<string>(), velhos = trocadosPorOutro(passos), fechados = comEncerrados ? null : encerradosDe(lidos);
  return passos.filter((l) => {
    const w = txt(l.payload, "workflowId");
    if (!w || velhos.has(w) || l.payload.troca !== true || vistos.has(w)) return false;
    vistos.add(w);
    // O projétil que ia desviar e não desviou mais.
    if (campo === "grupoId" && l.type === "attack_cancelled" && habilidadeDeJson(l.payload.habilidade)?.desvioDe) return false;
    return !(fechados?.has(w) && (l.type === "attack_declared" || l.type === "attack_defended"));
  }).sort((a, b) => (num(a.payload, "grupoIndice") ?? 0) - (num(b.payload, "grupoIndice") ?? 0));
}

/** O registro é de quem atacou; quem só responde não pode assinar por ele. */
function escrever(campaignId: string, q: Quem, base: Pick<TableLogEntry, "visibility">, type: string, payload: P): Promise<TableLogEntry> {
  const dono = txt(payload, "atacanteCharacterId");
  return addLog({ campaignId, characterId: manda(q, dono) ? dono ?? undefined : undefined, type, visibility: base.visibility, payload });
}

const MESA: Quem = { narrador: true, meus: new Set() };
const ajusteValido = (n: number) => Number.isFinite(n) && Math.abs(Math.trunc(n)) <= MODIFICADOR_MAX;
// ── 1. Atacar ───────────────────────────────────────────────────────

export interface PedidoDeAtaque {
  campaignId: string;
  sceneId: string;
  atacanteTokenId: string;
  /** O primeiro é o alvo principal; mais de um só com Rajada. */
  alvos: { tokenId: string; disparos: number; /** Pelas costas deste, ou sem ele perceber: +1 contra ele, e o escudo dele não cobre. */ pontoCego?: boolean }[];
  /** `null` = desarmado. */
  armaInstanceId: string | null;
  /** Na mão ou arremessada; sem ele, o primeiro da arma. */
  modo?: string;
  /** Trocados no ajuste; sem eles, os da arma. */
  atributoId?: string | null;
  periciaId?: string | null;
  ajuste: number;
  dado: number;
  dadoSobrecarga: number | null;
  /** Em vez da arma: as Esferas de Impacto suspensas. `gratis`: a que sai com a conjuração. */
  esferas?: { efeitoId: string; gratis: boolean } | null;
  /** Com outra arma leve, em um dos mesmos alvos: 1 PA. */
  secundario?: boolean;
  /** Rajada Elemental. `carga`: o que fazer com a energia absorvida. */
  rajada?: { escolha: number; carga: "pa" | "tipo" | null } | null;
  /** A arma que o Arsenal fez. */
  arsenal?: { efeitoId: string; arremesso: boolean } | null;
  /** Rebatido numa superfície; `metros` é a soma dos dois trechos. */
  quique?: { ponto: { q: number; r: number }; por: "ricochete" | "cama"; metros: number } | null;
  /** A linha cruza uma Barreira Giratória. */
  giro?: boolean;
  /** Rajada Elétrica: o alvo porta metal ou está molhado. */
  metal?: boolean;
  /** Assistente, Compilação, Enlace… */
  chaves?: string[];
  /** O que este disparo pega em volta, medido por quem atira. */ rastro?: Rastro | null;
  /** O que se escolheu das habilidades da arma. */
  habilidades?: string[];
  /** Revenant: as peças no chão que voltam e passam por dentro do alvo, e as que voltam sem passar. Gasta 1 Reação, sem PA. */
  chamada?: { passam: string[]; voltam: string[] };
  /** Só com a Rajada Elemental, que é uma magia. */
  surtos?: SurtosAoConjurar;
  facesDosSurtos?: FacesDosSurtos;
}

export async function atacarAction(pedido: PedidoDeAtaque): Promise<ResultadoPainel<TableLogEntry[]> & { precisaD4?: number }> {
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
    const daCena = tokensDaCena(sceneId);
    const [trilha, registro, tokens, distancias, acao] = await Promise.all([
      trilhaOuLivre(sceneId, [pedido.atacanteTokenId, ...alvos.map((a) => a.tokenId)], daCena),
      getCharacterForCampaign(campaignId, ctx[0].actorCharacterId), daCena,
      Promise.all(alvos.map((a) => distanciaTokens(sceneId, pedido.atacanteTokenId, a.tokenId))), getCombatAction("atacar"),
    ]);
    const eu = tokens.find((t) => t.id === pedido.atacanteTokenId);
    if (!registro || !eu) return { ok: false, erro: "Você não controla este personagem." };
    const ficha = normalizeCharacter(registro.payload);

    const arma = pedido.armaInstanceId ? ficha.inventario?.find((i) => i.id === pedido.armaInstanceId) : null;
    if (pedido.armaInstanceId && !arma) return { ok: false, erro: "Arma não encontrada no inventário." };
    const item = arma ? await modelo(arma.itemSlug) : null, meu = estadoDe(trilha, eu.id);
    // Armas Revenant chamadas de volta: a primeira que passa pelo alvo faz o golpe, e as outras somam o próprio dado.
    const minhas = meu.soltos.filter((s) => pedido.chamada && [...(pedido.chamada.passam ?? []), ...(pedido.chamada.voltam ?? [])].includes(s.id)), passam = minhas.filter((s) => pedido.chamada!.passam.includes(s.id)), chama = passam.length > 0;
    const armaDe = (s: { id: string }) => ficha.inventario?.find((i) => i.id === s.id.split("#")[0]), dasPecas = await Promise.all(passam.map((s) => { const i = armaDe(s); return i && ehRevenant(i.itemSlug) ? modelo(i.itemSlug) : null; }));
    if (pedido.chamada && (!chama || dasPecas.some((i) => !i) || armaDe(passam[0])?.id !== arma?.id || pedido.alvos.length > 1)) return { ok: false, erro: "Essa arma não está mais vinculada." };
    if (chama && reacoesDe(trilha, eu.id) < 1) return { ok: false, erro: `${eu.nome} não tem Reação para chamar as armas.` };
    if (arma && !chama && !pecasNaMao(meu.caidas, arma)) return { ok: false, erro: `${semArmaBase(itemDisplayName(arma, item ?? undefined))} está no chão.` };
    const segunda = pedido.secundario === true;
    if (segunda && (!meu.leve || !arma || (arma.id === meu.leve.arma && !meu.leve.mesma) || !ehLeve(item) || alvos.length > 1 || !meu.leve.alvos.includes(alvos[0].tokenId))) return { ok: false, erro: "O Ataque Secundário pede outra arma leve, contra quem você acabou de atacar." };
    if (arma && !item) return { ok: false, erro: "Esta arma não está no catálogo." };
    const modo = (item?.modosAtaque?.find((m) => m.id === pedido.modo) ?? item?.modosAtaque?.[0])?.id;
    const orbe = pedido.esferas ? trilha?.efeitos.find((e) => e.id === pedido.esferas!.efeitoId && e.de === eu.id && e.esferas !== null) : null;
    if (pedido.esferas && !orbe) return { ok: false, erro: "As esferas já se desfizeram." };
    const efeitos = trilha?.efeitos ?? [], raj = pedido.rajada && RAJADAS[Math.trunc(pedido.rajada.escolha)] ? { ...RAJADAS[Math.trunc(pedido.rajada.escolha)], escolha: Math.trunc(pedido.rajada.escolha), m: magiaDoCombate(RAJADA)!, vertente: Math.max(1, getVertenteLevel(ficha, "energetica") ?? 1) } : null;
    if (pedido.rajada && (!raj || !isSpellLearned(ficha, RAJADA))) return { ok: false, erro: `${eu.nome} não conhece Rajada Elemental.` };
    const feito = pedido.arsenal ? efeitos.find((e) => e.id === pedido.arsenal!.efeitoId && e.em === eu.id && e.magia === ARSENAL) : null, materia = armaDoArsenal(feito), lanca = pedido.arsenal?.arremesso === true ? materia?.arremesso : undefined;
    if (pedido.arsenal && (!materia || (pedido.arsenal.arremesso && !lanca))) return { ok: false, erro: "Essa arma já se desfez." };
    if ([orbe, raj, materia, arma].filter(Boolean).length > 1) return { ok: false, erro: "Escolha uma arma só." };
    const absorvida = raj && pedido.rajada!.carga ? cargaDe(efeitos, eu.id) : null;
    if (pedido.rajada?.carga && (!absorvida || (pedido.rajada.carga === "tipo" && !absorvida.subtipo))) return { ok: false, erro: "A energia absorvida já se dissipou." };
    const surtos = surtosDeJson(raj ? pedido.surtos : null), pontos = pontosDos(surtos), impacto = raj && surtos.impacto ? impactoNaMagia(raj.m, raj.escolha, false, ficha) : orbe?.impacto ? { lados: 4, dados: orbe.impacto } : null;
    if (raj && surtos.urgencia > urgenciaMaxima(raj.m, pedido.rajada?.carga === "pa")) return { ok: false, erro: "A Urgência não passa do custo da magia em PA." };
    if (pontos.length) { const s = await prepararSurtos(campaignId, ctx[0].actorCharacterId, pontos, pedido.facesDosSurtos); if (!s.ok) return s; }
    // Rebatido, o caminho é a soma dos dois trechos.
    const quique = pedido.quique && Number.isFinite(pedido.quique.ponto?.q) && Number.isFinite(pedido.quique.ponto?.r) && pedido.quique.metros >= 0 && pedido.quique.metros <= 2000 ? pedido.quique : null;
    const ricochete = quique?.por === "ricochete" ? valeEm(efeitos, eu.id, RICOCHETE) : null;
    if (quique && (alvos.length > 1 || alvos[0].disparos > 1 || (quique.por === "ricochete" ? !ricochete : !efeitos.some((e) => e.magia === CAMA && e.lugar)))) return { ok: false, erro: "Este disparo não pode rebater." };
    if (quique) distancias[0] = Math.round(quique.metros);
    const escolhas = segunda || chama ? [] : escolhasValidas(item?.slug, !!item && !ataqueCorpoACorpo(item, modo), pedido.habilidades), ids = escolhas.map((x) => x.id), varre = ids.includes("varredura"), cone = coneDasEscolhas(escolhas), labareda = ids.includes("labareda"), area = danoDaArea(ids);
    const fio = labareda && arma ? acesaDe(efeitos, eu.id, arma.id) : null;
    if (labareda && !fio) return { ok: false, erro: "O Corte de Labareda pede a lâmina acesa." };
    const alcances = distancias.map((d) => (d === null ? null : cone || varre ? { allowed: d <= (cone ? cone + 1 : METROS_DA_VARREDURA), penalty: 0, maximum: cone ?? METROS_DA_VARREDURA } : chama ? { allowed: d <= METROS_DO_VINCULO, penalty: 0, maximum: METROS_DO_VINCULO } : raj ? { allowed: d <= raj.m.alcance, penalty: 0, maximum: raj.m.alcance } : materia ? (lanca ? { allowed: d <= lanca.max, penalty: d > lanca.eficaz ? -2 : 0, maximum: lanca.max } : { allowed: d <= materia.metros, penalty: 0, maximum: materia.metros }) : orbe ? { allowed: d <= 12, penalty: 0, maximum: 12 } : item ? weaponRangeAt(item, d, modo) : { allowed: d <= 1, penalty: 0, maximum: 1 }));
    const longe = alcances.find((a) => a && !a.allowed);
    if (longe) return { ok: false, erro: `Alvo fora do alcance (${longe.maximum} m).` };
    const corpoACorpo = !orbe && !raj && !lanca && !area && !chama && (!item || ataqueCorpoACorpo(item, modo));

    const projetil = !corpoACorpo && !area && !orbe && !raj && (!!lanca || ehProjetilFisico(item?.subtipo)), arremesso = !!lanca || (projetil && ehDeArremesso(item?.subtipo));
    if (quique && !projetil) return { ok: false, erro: "Só um projétil físico rebate." };
    const disparos = alvos.reduce((s, a) => s + a.disparos, 0);
    const perfil = perfilDaRajada(item, modo), tiros = cone || varre ? 1 : disparos;

    if (escolhas.some((x) => semSeDeslocar(x.id)) && trilha?.participantes.find((x) => x.id === eu.id)?.mov) return { ok: false, erro: "O Feixe Concentrado pede quem ainda não se deslocou neste turno." };
    if (varre) {
      const entre = alvos.length === 2 ? await distanciaTokens(sceneId, alvos[0].tokenId, alvos[1].tokenId) : 0;
      if (alvos.length > 2 || disparos > alvos.length || distancias.some((d) => d !== null && d > METROS_DA_VARREDURA) || (entre !== null && entre > ENTRE_OS_DA_VARREDURA)) return { ok: false, erro: "A Varredura Extensível atinge até duas criaturas a até 3 m, a até 2 m uma da outra." };
    }
    if (disparos > (varre ? 2 : cone ? alvos.length : orbe ? orbe.esferas! : perfil?.max ?? 1)) return { ok: false, erro: orbe ? "Não há tantas esferas suspensas." : "Esta arma não faz essa quantidade de disparos." };
    if (arremesso && !chama && arma && disparos > pecasNaMao(meu.caidas, arma)) return { ok: false, erro: "Não há tantas na mão." };
    const aMais = escolhas.reduce((s, x) => s + x.cargas, 0), municao = item?.usesAmmunition ? (cone ? 1 : disparos) * municaoPorDisparo(item) + aMais : 0;
    const gasto = municao ? consumeAttackAmmo(ficha, [item!], { weaponInstanceId: arma!.id, quantidade: municao }) : null;
    if (gasto?.motivoFalha) return { ok: false, erro: SEM_MUNICAO[gasto.motivoFalha] ?? SEM_MUNICAO.sem_municao };

    // A flecha escolhida muda o golpe; a Explosiva entra no lugar do dano do arco.
    const flecha = flechaDe(gasto?.consumedFlechaSlug), daFlecha = flecha ? DA_FLECHA[flecha] : undefined, explode = flecha === "explosiva";
    const golpe = (n: number, d: number | null) => resolveAttackDetails(segunda ? { atributos: { ...ficha.atributos, corpo: 0 } } : ficha, (acao?.payload ?? {}) as CombatActionContent, comODado(item, d, ids), modo,
      { disparos: n, bonusPorDisparo: efeitoDaRajada(perfil, n > 1 ? n : tiros, d).bonusPorDisparo });
    const base = golpe(1, null);
    const atributo = (pedido.atributoId && ATRIBUTOS[pedido.atributoId] ? pedido.atributoId : materia ? "corpo" : base.attribute ?? "corpo") as keyof Character["atributos"];
    const pericia = pedido.periciaId === undefined ? (orbe || raj || lanca || chama ? "pontaria" : base.skill) : periciaAtual(pedido.periciaId);
    if (pericia && !/^[a-z_]{2,40}$/.test(pericia)) return { ok: false, erro: "Perícia inválida." };

    // Um teste por turno vale para todas as esferas que saírem nele.
    const jaRolado = orbe?.teste && orbe.teste.rodada === trilha!.rodada ? orbe.teste : null, dado = jaRolado?.dado ?? pedido.dado;
    const meus = (slug: string) => trilha?.efeitos.find((e) => e.em === eu.id && e.magia === slug);
    const impulso = corpoACorpo && pericia === "luta" ? meus("biotica_carga_muscular") : undefined, carga = impulso && impulso.usadoEm !== trilha!.rodada && (trilha!.participantes.find((q) => q.id === eu.id)?.andou ?? 0) >= 2 ? impulso : null;
    // Condições, Postura, Mira e o resto do que cada um carrega.
    const rodada = trilha?.rodada ?? 0;
    const corpo = ajustesDoGolpe(meu, alvos.map((a) => ({ id: a.tokenId, estado: estadoDe(trilha, a.tokenId), pontoCego: a.pontoCego === true })), { pericia, perto: corpoACorpo, quemId: eu.id, rodada, atributo, arma: arma?.id });
    const maisDanoEm = (i: number) => corpo.contra[i].marcas.reduce((s, m) => s + m.dano, 0);
    const atinge = orbe || raj ? undefined : corpoACorpo || arremesso ? arma?.id ?? null : (projetil && item && arma && municaoDoTiro(ficha, item, arma.id)) || undefined;
    const extras: DadoExtra[] = area ? [] : [
      ...(carga ? [{ nome: "Carga Muscular", sinal: 1 as const, mod: 0, efeitoId: null }] : []),
      ...extrasDoRevestimento(efeitos, eu.id, atinge, rodada),
      ...extrasDoAtaque(efeitos, eu.id, { rodada, corpoACorpo, arremesso }),
      ...(raj?.escolha === 2 && pedido.metal ? [{ nome: "Condução", sinal: 1 as const, lados: 6, mod: 0, efeitoId: null }] : []),
      ...(chama ? extrasDaChamada(dasPecas.slice(1) as ItemContent[]) : []),
      ...(daFlecha?.extra ? [{ nome: daFlecha.extra, sinal: 1 as const, lados: 6, mod: 0, efeitoId: null }] : []),
    ];
    // A habilidade da arma, contra cada alvo.
    const daHabilidade = (tokenId: string, d: number | null) => doGolpe({ item: orbe || raj || materia ? null : item, metros: d, escolhas: ids, mira: corpo.contra[alvos.findIndex((a) => a.tokenId === tokenId)].marcas.some((m) => m.nome === "Mira"), efeitos, de: eu.id, alvo: tokenId, arma: arma?.id ?? null });
    const habilidades = alvos.map((a, i) => daHabilidade(a.tokenId, distancias[i])), outra = outraDoPar(ficha.inventario, arma, meu.caidas), cadencia = cadenciaDe(efeitos, eu.id, arma?.id ?? null, alvos[0].tokenId);
    const lamina = arma && item ? (outra && item.slug === SCIZZORS ? { id: outra.id, nome: semArmaBase(itemDisplayName(outra, item)) } : ehFlatline(item.slug) && item.slug !== SCIZZORS ? { id: arma.id, nome: semArmaBase(itemDisplayName(arma, item)) } : null) : null;
    const autonomia = autonomiaDe(arma), ligaMotor = autonomia !== null && !jaGastouAutonomia(efeitos, eu.id, arma!.id, rodada);
    if (autonomia !== null && ligaMotor && autonomia < 1) return { ok: false, erro: "A Motosserra está sem carga." };
    // A Espectro gasta os próprios projéteis, contados no combate.
    const participa = trilha?.participantes.find((q) => q.id === eu.id), espectro = item?.slug === ESPECTRO && !!participa, falta = espectro ? fantasmaDe(efeitos, eu.id, arma!.id) : null, prontos = espectro ? projeteisDe(efeitos, eu.id, participa!.aberto)[arma!.id] ?? PROJETEIS_FANTASMA : 0;
    if (espectro && prontos < 1) return { ok: false, erro: "A Espectro está sem projéteis." };
    const daArma = item ? armaUsada(item, modo) : null, mais = [...habilidades[0].propriedades,...(daFlecha?.propriedade ? [daFlecha.propriedade] : []), ...(item?.slug === "armas_criojetor" ? ["congelamento"] : [])];
    const usada: ArmaUsada | null = daArma ? { ...daArma, propriedades: explode ? [] : [...new Set(area ? [] : [...daArma.propriedades, ...mais, ...(chama ? dasPecas.slice(1).flatMap((i) => i!.propertySlugs) : [])])], ...(gasto?.consumedFlechaSlug ? { flecha: gasto.consumedFlechaSlug } : {}) } : orbe || raj || materia ? null : { slug: DESARMADO, subtipo: null, modo: null, propriedades: [] };
    const pa = orbe ? (pedido.esferas!.gratis && !orbe.feito && disparos === 1 ? 0 : disparos) : chama ? 0 : segunda ? 1 : PA_DO_ATAQUE + escolhas.reduce((s, x) => s + x.pa, 0) - (cadencia ? 1 : 0) - (absorvida && pedido.rajada!.carga === "pa" ? 1 : 0) - surtos.urgencia;
    const manaMax = raj ? recursosDaFicha(registro.payload, await regras()).derived.mana_max : 0, mana = raj ? tirarMana(ficha, raj.m.mana, manaMax) : null;
    if (raj && !mana) return { ok: false, erro: "Mana insuficiente." };
    const chaves = chavesDoTeste(efeitos, eu.id, { pericia, rodada, nomeDe: () => "" }), ligadas = parcelasDasChaves(chaves, pedido.chaves), enlace = ligadas.some((x) => x.nome === "Enlace") ? efeitos.find((e) => e.em === eu.id && e.magia === "sinaptica_enlace") : undefined;
    const gastos = [ricochete, absorvida?.efeito, segunda || chama ? null : cadencia, fio].filter((e): e is Efeito => !!e);
    // A Sintonia continua: este turno já teve um ataque contra ela.
    const sintonias = efeitos.filter((e) => e.magia === SINTONIA && e.de === eu.id && !e.feito && alvos.some((a) => a.tokenId === e.em));
    const g = await gravarOuCalcular(sceneId, trilha, (inicio) => {
      const e = revelar(inicio, eu.id, alvos.map((a) => a.tokenId));
      let x = pa ? aplicarComando(e, { t: "acao", id: eu.id, pa }) : e;
      if (chama) x = aplicarComando(aplicarComando(x, { t: "reagir", id: eu.id }), { t: "mudarEstado", id: eu.id, mudar: semAsPecas(estadoDe(x, eu.id), minhas.map((s) => s.id)) });
      if (orbe) x = aplicarComando(x, { t: "mudarEfeito", efeitoId: orbe.id, mudar: { esferas: orbe.esferas! - disparos, feito: true, teste: { rodada: x.rodada, dado, sobrecarga: jaRolado?.sobrecarga ?? false }, ...(orbe.impacto ? { impacto: null } : {}) } });
      if (corpo.usadas.length || meu.oculto.length) {
        const agora = estadoDe(x, eu.id);
        x = aplicarComando(x, { t: "mudarEstado", id: eu.id, mudar: { marcas: semMarcas(agora, corpo.usadas), oculto: agora.oculto.filter((q) => !alvos.some((a) => a.tokenId === q)) } });
      }
      // Uma arma leve abre o Ataque Secundário contra os mesmos alvos.
      const leve = !segunda && !chama && arma && ehLeve(item) ? { arma: arma.id, alvos: alvos.map((a) => a.tokenId), ...(nasDuasMaos(arma) && pecasNaMao(meu.caidas, arma) > (arremesso ? disparos : 1) ? { mesma: true as const } : {}) } : null;
      if (segunda || leve || meu.leve) x = aplicarComando(x, { t: "mudarEstado", id: eu.id, mudar: { leve, ...(segunda ? { secundario: true } : {}) } });
      for (const e of gastos) x = aplicarComando(x, { t: "tirarEfeito", efeitoId: e.id });
      for (const e of sintonias) x = aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: { feito: true } });
      if (ligaMotor) x = aplicarComando(x, { t: "porEfeito", efeito: efeitoNovo({ id: `autonomia:${arma!.id}`, magia: AUTONOMIA, de: eu.id, em: eu.id, vertente: 0, arma: { id: arma!.id, nome: semArmaBase(itemDisplayName(arma!, item ?? undefined)) }, usadoEm: x.rodada, ate: { rodada: x.rodada, janela: "lentos" } }) });
      if (espectro) x = aplicarComando(x, { t: "porEfeito", efeito: efeitoNovo({ id: `fantasma:${arma!.id}`, magia: FANTASMA, de: eu.id, em: eu.id, vertente: 0, arma: { id: arma!.id, nome: semArmaBase(itemDisplayName(arma!, item ?? undefined)) }, esferas: prontos - 1 }) });
      for (const e of [carga, enlace]) if (e) x = aplicarComando(x, { t: "mudarEfeito", efeitoId: e.id, mudar: { usadoEm: x.rodada } });
      return x;
    });
    if (!g.ok) return g;
    const antes = g.antes.participantes.find((p) => p.id === eu.id), depois = g.depois.participantes.find((p) => p.id === eu.id);
    const custo: Custo = {
      pa: (depois?.paGasto ?? 0) - (antes?.paGasto ?? 0), abriu: !!antes && !antes.aberto && g.depois !== g.antes && !cicloUsado(g.antes, g.depois, eu.id),
      municao: gasto?.consumedFromInstanceId ? { instanceId: gasto.consumedFromInstanceId, flechaSlug: gasto.consumedFlechaSlug, quantidade: municao } : ligaMotor ? { instanceId: arma!.id, flechaSlug: null, quantidade: 1 } : null,
      sobrecarga: null, ...(auraPerdida(g.antes, g.depois, eu.id) ? { aura: auraPerdida(g.antes, g.depois, eu.id) } : {}), ...(ligaMotor ? { autonomia: `autonomia:${arma!.id}` } : espectro ? { autonomia: `fantasma:${arma!.id}` } : {}), efeitos: [falta, orbe, carga, enlace, ...sintonias, ...gastos, cicloUsado(g.antes, g.depois, eu.id)].filter((e): e is Efeito => !!e), ...(mana ? { mana: { normal: mana.mana, temporaria: mana.temporaria } } : {}),
      ...(antes ? { estado: { marcas: antes.estado.marcas, oculto: antes.estado.oculto, leve: antes.estado.leve, secundario: antes.estado.secundario, ...(chama ? { caidas: antes.estado.caidas, soltos: antes.estado.soltos } : {}) } } : {}), ...(chama ? { reacao: 1 } : {}),
    };
    const gastar = (c: Character) => (raj ? tirarMana(c, raj.m.mana, manaMax)?.ficha ?? c : municao ? consumeAttackAmmo(c, [item!], { weaponInstanceId: arma!.id, quantidade: municao }).character : ligaMotor ? { ...c, inventario: c.inventario?.map((i) => (i.id === arma!.id ? { ...i, municaoAtual: autonomia! - 1 } : i)) } : c), paga = !!municao || !!raj || ligaMotor;
    if (antes) await espelharNasFichas(campaignId, g.antes, g.depois, paga ? { tokenId: eu.id, mudar: gastar } : undefined);
    else if (paga) await mudarFicha(campaignId, ctx[0].actorCharacterId, gastar);

    const parcelasAtaque: Parcela[] = [
      orbe ? { nome: "Cinética", valor: orbe.vertente } : raj ? { nome: "Energética", valor: raj.vertente } : { nome: ATRIBUTOS[atributo], valor: Math.trunc(ficha.atributos[atributo] ?? 0) },
      ...(pericia ? [{ nome: nomePericia(pericia), valor: Math.trunc(ficha.pericias[pericia] ?? 0) }] : []),
    ].filter((x) => x.valor !== 0);
    // O dado é um só; o que depende da distância (Distância, Rajada, Manejo Difícil) é de cada alvo.
    const ajustesContra = (i: number): Parcela[] => [...(segunda ? [{ nome: "Secundário", valor: corpoACorpo ? -1 : -2 }] : []), ...(carga ? [{ nome: "Carga Muscular", valor: 1 }] : []), ...daMagia(efeitos, eu.id, pericia ?? null), ...doLaplace(efeitos, eu.id), ...ligadas, ...(corpoACorpo ? [] : ajustesDaArma(item, distancias[i])),
      ...(quique?.por === "cama" ? [{ nome: "Cama Elástica", valor: -1 }] : []), ...(pedido.giro && projetil && penalidadeDoGiro(item?.subtipo) ? [{ nome: "Barreira Giratória", valor: lanca ? -2 : penalidadeDoGiro(item?.subtipo) }] : []), ...ajustesDoAtaque({
      corpoACorpo, correu: antes?.correu === true, distancia: Math.min(0, alcances[i]?.penalty ?? 0),
      corpo: corpo.contra[i].ajustes, rajada: orbe ? 0 : efeitoDaRajada(perfil, tiros, distancias[i]).penalidade, ajuste: Math.trunc(pedido.ajuste),
    })];
    const sobrecarga = !jaRolado && pedido.dadoSobrecarga !== null && ehMagista(ficha) ? pedido.dadoSobrecarga : null;
    const doTiro = alvos.length === 1 && usada && item ? rastroDeJson(pedido.rastro, item.slug, gasto?.consumedFlechaSlug ?? null) : null;
    // A arma arremessada fica onde cair.
    const lancada = arremesso && !chama && arma && item && antes && (ficaOndeCai(item.slug) || ids.includes("fica")) ? { arma: null, flecha: null, lugar: null, perto: [], parede: null, peca: { id: arma.id, nome: semArmaBase(itemDisplayName(arma, item)) } } : null;
    const grupoId = crypto.randomUUID(), atacante = lutadorDe(eu, ctx[0].actorCharacterId);
    const visibility = ctx.some((c) => c.logVisibility === "gm") ? "gm" as const : "public" as const;
    const defesaDe = (t: LinhaToken): P => pelaPropriaMesa(g.depois, v.quem, t);
    const desistir = () => devolver(campaignId, sceneId, eu.id, ctx[0].actorCharacterId, custo).catch(seguirSem("trocaActions.devolver"));
    if (pontos.length) {
      const s = await cobrarSurtos(campaignId, visibility, ctx[0].actorCharacterId, pontos, pedido.facesDosSurtos).catch((e: unknown) => ({ ok: false as const, erro: mensagemDeErro(e, "Falha ao usar o Surto.") }));
      if (!s.ok) { await desistir(); return s; }
      custo.surtos = s.surtos;
    }
    const velado = !corpoACorpo && item?.slug === SOMBRA && !!usada;
    try {
      if (velado) await addLog({ campaignId, characterId: ctx[0].actorCharacterId ?? undefined, type: VELADA_NO_REGISTRO, visibility: "gm", payload: { grupoId, sceneId, armaUsada: usada } });
      // Trajetória Serpentina: quanto cada disparo que desviar leva daqui, de 1 a todos. Para onde, quem atacou diz depois de acertar.
      const danosDoDesvio = (i: number, n: number): P => (projetil && !explode && ehSidewinder(item?.slug) ? { danosDoDesvio: Array.from({ length: Math.max(n, disparos) }, (_, k) => golpe(k + 1, distancias[i]).danoBase) } : {});
      const nomes = arma ? semArmaBase(itemDisplayName(arma, item ?? undefined)) : "";
      const habilidadeDe = (a: { tokenId: string }, i: number): HabilidadeDoGolpe | null => {
        const s = sintoniaDe(efeitos, eu.id, arma?.id ?? ""), h: HabilidadeDoGolpe = {
          escolhas: ids, ...(lamina ? { sintoniza: lamina } : {}), ...(s?.em === a.tokenId ? { ressoa: true as const } : {}), ...(acelerou(item?.slug, distancias[i]) ? { acelera: true as const } : {}),
          ...(outra && item?.slug !== SCIZZORS ? { outra: { id: outra.id, nome: nomes } } : {}), ...(item?.slug === BRASA && arma && acesaDe(efeitos, eu.id, arma.id) ? { acesa: true as const } : {}),
        };
        if (chama) h.chamada = passam.map((s) => s.para);
        return ids.length || Object.keys(h).length > 1 ? h : null;
      };
      const logs = await Promise.all(alvos.map((a, i) => {
        const t = tokens.find((x) => x.id === a.tokenId)!, alvo = lutadorDe(t, ctx[i].alvoCharacterId), dano = golpe(a.disparos, distancias[i]), espalha = raj || orbe || materia ? null : dispersaoEm(item, distancias[i], modo), ajustesAtaque = ajustesContra(i), maisDano = maisDanoEm(i), duas = corpo.contra[i].marcas.some((m) => m.duas);
        const extrasDele: DadoExtra[] = [...(area ? [] : corpo.contra[i].marcas.filter((m) => m.d4).map((m) => ({ nome: m.nome, sinal: 1 as const, mod: 0, efeitoId: null }))), ...extras];
        return escrever(campaignId, v.quem, { visibility }, "attack_declared", {
          troca: true, source: "vtt_ataque_contestado", sceneId, rodada: g.depois.rodada,
          workflowId: crypto.randomUUID(), grupoId, grupoIndice: i, grupoTamanho: alvos.length,
          atacante, atacanteCharacterId: atacante.characterId, atacanteNome: registro.name, actorTokenId: atacante.tokenId, atacanteEhPn: atacante.pn,
          alvoOriginal: alvo, alvoTokenId: alvo.tokenId, alvoCharacterId: alvo.characterId, alvoNome: alvo.nome, ...defesaDe(t),
          ...(habilidadeDe(a, i) ? { habilidade: habilidadeDe(a, i) } : {}), ...danosDoDesvio(i, a.disparos),
          ...(habilidades[i].ignoraMit ? { ignoraMit: habilidades[i].ignoraMit } : {}), ...(habilidades[i].gastaMit ? { gastaMit: habilidades[i].gastaMit } : {}), ...(habilidades[i].dobraPd ? { dobraPd: true } : {}),
          armaNome: orbe ? "Esferas de Impacto" : raj ? `Rajada ${raj.nome}` : materia?.nome ?? (arma && semArmaBase(itemDisplayName(arma, item ?? undefined))) ?? "Desarmado", ...(usada ? { armaUsada: velado ? { ...usada, slug: VELADA, subtipo: null, modo: null } : usada } : {}), ...(velado ? { velado: true } : {}), projetil, armaInstanceId: arma?.id ?? null, extras: habilidades[i].extras.length ? [...extrasDele, ...habilidades[i].extras] : i === 0 && impacto ? [...extrasDele, { nome: "Impacto", sinal: 1 as const, lados: impacto.lados, n: impacto.dados, mod: 0, efeitoId: null, ...(impacto.dados === 2 ? { maior: true as const } : {}) }] : extrasDele, ...(surtos.discricao ? { discreta: true } : {}), ...(orbe ? { esferasId: orbe.id } : {}), corpoACorpo, disparos: a.disparos, ...(duas ? { duas } : {}), ...(a.pontoCego === true ? { pontoCego: true } : {}), ...(quique ? { quique: { ponto: { q: quique.ponto.q, r: quique.ponto.r }, por: quique.por } } : {}),
          ...(soResiste(ids) ? { resiste: true } : {}), ...(area || cone ? { emArea: true } : {}),
          ...(area ? { danoFormula: area.dado, tipoDano: area.tipo, subtipoDano: area.subtipo } : raj ? { rajadaElemental: { escolha: raj.escolha }, danoFormula: maisNoDano(danoDaRajada(raj.escolha, raj.vertente), maisDano), tipoDano: "energetico", subtipoDano: pedido.rajada!.carga === "tipo" ? absorvida!.subtipo : raj.subtipo }
            : materia ? { danoFormula: maisNoDano(materia.dado, Math.trunc(ficha.atributos.corpo ?? 0) + maisDano), tipoDano: "fisico", subtipoDano: materia.subtipo } : orbe ? { danoFormula: maisNoDano(`${a.disparos}d4+${orbe.vertente}`, maisDano), tipoDano: "fisico", subtipoDano: "contundente" } : explode ? { danoFormula: maisNoDano(DANO_DA_EXPLOSIVA, maisDano), tipoDano: "energetico", subtipoDano: "igneo" } : { danoFormula: dano.danoBase && maisNoDano(dano.danoBase, maisDano), tipoDano: dano.tipoDano, subtipoDano: dano.subtipoDano ?? item?.subtiposDanoPossiveis?.[0] ?? null }),
          // O gelo tira a Perfuração do que ele cobre.
          ...(!area && !extras.some((x) => x.nome === "Gélido") && (materia ? materia.perfuracao : !raj && !orbe && !explode && (habilidades[i].perfuracao || item?.propertySlugs.includes("perfuracao"))) ? { perfuracao: true } : {}),
          ...(espalha && !explode && !cone ? { dispersao: espalha } : {}), ...(doTiro ?? lancada ? { doTiro: doTiro ?? lancada } : {}),
          dadosAtaque: [dado], dadoNormal: dado, parcelasAtaque, ajustesAtaque, modificadorAtaque: somar(ajustesAtaque),
          periciaAtaque: pericia ? nomePericia(pericia) : null, totalAtaque: dado + somar(parcelasAtaque) + somar(ajustesAtaque),
          dadoSobrecarga: sobrecarga, sobrecarga: sobrecarga === null ? null : "pendente",
          // O teste e o PA são um só: aparecem no primeiro cartão da Rajada dividida.
          ...(i === 0 ? { paGasto: custo.pa } : {}), ...(municao ? { municaoGasta: cone ? (i ? 0 : municao) : a.disparos * municaoPorDisparo(item) + (i ? 0 : aMais) } : {}), municaoDoGrupo: municao, custo,
        });
      }));
      return { ok: true, dados: logs };
    } catch (e) {
      await desistir();
      throw e;
    }
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao atacar.") };
  }
}

/** Devolve PA, munição e Sobrecarga de um ataque que não aconteceu. */
async function devolver(campaignId: string, sceneId: string, tokenId: string, characterId: string | null, custo: Custo): Promise<void> {
  const g = await gravarNaCena(sceneId, [tokenId], (inicio) => { const e = velar(inicio, tokenId, custo.aura); return (custo.efeitos ?? []).reduce((x, efeito) => aplicarComando(x, { t: "porEfeito", efeito }), aplicarComando(custo.autonomia ? aplicarComando(custo.estado ? aplicarComando(e, { t: "mudarEstado", id: tokenId, mudar: custo.estado }) : e, { t: "tirarEfeito", efeitoId: custo.autonomia }) : custo.estado ? aplicarComando(e, { t: "mudarEstado", id: tokenId, mudar: custo.estado }) : e, { t: "devolverAcao", id: tokenId, pa: custo.pa, fecha: custo.abriu })); }), h = custo.reacao ? await gravar(sceneId, (e) => devolverReacoes(e, tokenId, custo.reacao!)) : null;
  if (h?.ok && g.ok) g.depois = h.depois;
  const mudar = (c: Character) => {
    const m = custo.municao ? devolverMunicaoDoAtaque(c, custo.municao) : c;
    const s = semSurtos(custo.sobrecarga ? devolverSobrecarga(m, custo.sobrecarga) ?? m : m, custo.surtos);
    return custo.mana ? porMana(s, custo.mana.normal, custo.mana.temporaria) : s;
  };
  const muda = !!custo.municao || !!custo.sobrecarga || !!custo.surtos?.length || !!custo.mana;
  if (g.ok && g.depois.participantes.some((p) => p.id === tokenId)) await espelharNasFichas(campaignId, g.antes, g.depois, muda ? { tokenId, mudar } : undefined);
  else if (muda && characterId) await mudarFicha(campaignId, characterId, mudar);
}

/** Com as duas chaves ligadas, a defesa do PN sai da tela de quem atacou, sem esperar a do narrador. */
const pelaPropriaMesa = (e: EstadoTrilha, q: Quem, t: LinhaToken): { defesaSozinha?: "nada" | "rola" } =>
  (!(e.defesaAutomatica && e.liberacaoAutomatica && (q.narrador || temMesa())) || t.lado === "pj" || e.participantes.find((x) => x.id === t.id)?.defesaPreferida === "escolho" ? {} : { defesaSozinha: estaIncapaz(t, e) ? "nada" : "rola" });

// ── 2. Dado de Sobrecarga ───────────────────────────────────────────

/** O que a defesa registrou e sai se ela tiver que ser feita de novo. */
const DA_DEFESA = ["armaduraDoAlvo", "defesaTipo", "defesaNome", "defesaOrigem", "dadosDefesa", "parcelasDefesa", "ajustesDefesa", "modificadorDefesa", "totalDefesa", "usouReacao", "bloqueadoPor", "bloqueou", "acertou", "margem", "faixaMargem", "regioesPermitidas", "naCobertura", "daDefesa", "desviou", "armaDaDefesa", "cdDoAtaque", "defesaSobrecarga"];
/** O que o Dado de Sobrecarga custou a quem se defendeu. */
interface CustoDaDefesa { characterId: string; cobranca: CobrancaDeSobrecarga }
const custoDaDefesa = (p: P): CustoDaDefesa[] => (Array.isArray(p.custoDaDefesa) ? p.custoDaDefesa as CustoDaDefesa[] : []);
/** O golpe não vai mais acontecer: quem trocou o dado da defesa recebe o ponto de volta. */
const devolverDaDefesa = async (campaignId: string, p: P): Promise<void> => {
  for (const x of custoDaDefesa(p)) { const c = lerCobranca(x.cobranca); if (c) await mudarFicha(campaignId, x.characterId, (f) => devolverSobrecarga(f, c) ?? f).catch(seguirSem("trocaActions.mudarFicha")); }
};
/** O que dá para refazer a conta da defesa se o total do ataque mudar. */
interface DaDefesa { grau: Grau; objeto: { id: string; nome: string; grande: boolean } | null; /** Quantos extras já vinham no ataque e quantos a defesa pôs. */ extras: [number, number] }

/** O Prumo e a Trajetória Serpentina passam pela cobertura parcial. */
const semParcial = (p: P): boolean => ignoraParcial(txt((p.armaUsada ?? {}) as P, "slug"), (p.ajustesAtaque as Parcela[] | undefined) ?? []);
/** Os desvios da Trajetória Serpentina entram ou saem conforme quem desviava foi atingido. */
const desviar = async (campaignId: string, q: Quem, log: TableLogEntry): Promise<TableLogEntry[]> => (!ehSidewinder(txt((log.payload.armaUsada ?? {}) as P, "slug")) ? []
  : porDesvios(campaignId, q, await lerPassos(campaignId, "grupoId", txt(log.payload, "grupoId")!)));
const porDesvios = (campaignId: string, q: Quem, grupo: readonly TableLogEntry[]): Promise<TableLogEntry[]> => (
  ajustarDesvios(campaignId, q, grupo, escrever, (p) => {
    const dela = p.daDefesa as DaDefesa | undefined, extras = Array.isArray(p.extras) ? p.extras : [];
    return { ...Object.fromEntries(Object.entries(p).filter(([k]) => !DA_DEFESA.includes(k))), extras: dela ? extras.slice(0, dela.extras[0]) : extras };
  }, async (l) => {
    await devolverDaDefesa(campaignId, l.payload);
    if (l.type !== "attack_defended" || l.payload.usouReacao !== true) return;
    const quem = (l.payload.bloqueadoPor ?? l.payload.alvoOriginal) as Lutador, g = await gravar(txt(l.payload, "sceneId")!, (e) => devolverReacoes(e, quem.tokenId, 1));
    if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
  }));
/** O que o resultado da defesa grava, dado o total do ataque. */
function resultadoDaDefesa(p: P, d: { tipo: TipoDeDefesa | null; total: number | null; ajustes: Parcela[]; quem: string; grau: Grau; objeto: DaDefesa["objeto"]; extras: unknown[]; depois: unknown[] }, efeitos: readonly Efeito[], rodada: number) {
  const r = desfecho(num(p, "totalAtaque")!, d.tipo ? { tipo: d.tipo, total: d.total! } : null, p.metade === true, { cd: cdDoAtaque(p) + somar(d.ajustes), podeErrar: erraSemDefesa(p) });
  // Errou por pouco: o golpe fica no que protegia.
  const naCobertura = cobriuOGolpe(r, d.ajustes, d.grau, d.objeto);
  // Precisão: mais um dado da arma, do mesmo tipo dos outros.
  const preciso = propriedadesDoCritico({ ...p, ...r, naCobertura }).includes("precisao") ? damageDice(txt(p, "danoFormula"), true) : null;
  const dela: DadoExtra[] = [...(preciso ? [{ nome: "Precisão", sinal: 1 as const, mod: 0, efeitoId: null, lados: preciso.lados }] : []), ...(r.bloqueou && r.margem <= -7 ? [{ nome: "Bloqueio crítico", sinal: -1 as const, mod: 0, efeitoId: null }] : []), ...(r.acertou && !r.bloqueou ? extrasDeQuemSofre([...efeitos], d.quem, { rodada, subtipo: txt(p, "subtipoDano") }) : [])];
  return {
    r, campos: {
      bloqueou: r.bloqueou, acertou: r.acertou, margem: r.margem, faixaMargem: r.faixa, regioesPermitidas: r.regioes, naCobertura,
      extras: [...d.extras, ...dela, ...d.depois], daDefesa: { grau: d.grau, objeto: d.objeto, extras: [d.extras.length, dela.length] } satisfies DaDefesa,
    },
  };
}

/** Refaz o resultado com `p.totalAtaque` já trocado. `reabre`: o que segurava o golpe deixou de bastar, e o alvo ainda se defende. */
function contraOutroTotal(p: P, efeitos: readonly Efeito[], rodada: number): { p: P; reabre: boolean } {
  const total = num(p, "totalAtaque")!, alvo = p.alvoOriginal as Lutador, por = p.bloqueadoPor as Lutador | null, dela = p.daDefesa as DaDefesa | undefined, extras = Array.isArray(p.extras) ? p.extras : [];
  const reabrir = (mais: P): { p: P; reabre: boolean } => ({ reabre: true, p: {
    ...Object.fromEntries(Object.entries(p).filter(([k]) => !DA_DEFESA.includes(k))), extras: dela ? extras.slice(0, dela.extras[0]) : extras,
    alvoTokenId: alvo.tokenId, alvoCharacterId: alvo.characterId, alvoNome: alvo.nome, reabriu: true, vez: vezDaDefesa(p) + 1, ...mais,
  } });
  if (semDefesaPossivel(txt(p, "defesaNome"))) return { p, reabre: false };
  const desviou = p.desviou as { por: Lutador; dado: number; total: number } | undefined;
  if (desviou) return total >= desviou.total ? reabrir({ defletir: desviou }) : { p: { ...p, margem: total - desviou.total }, reabre: false };
  const salto = p.defesaNome === "Sobressalto" ? p.sobressalto as Sobressalto : null;
  if (salto) return total >= salto.total ? reabrir({ sobressalto: { ...salto, passou: false } }) : { p: { ...p, margem: total - salto.total }, reabre: false };
  const [vinham, dessa] = dela?.extras ?? [extras.length, 0];
  const x = resultadoDaDefesa(p, { tipo: p.defesaTipo as TipoDeDefesa | null, total: num(p, "totalDefesa"), ajustes: (p.ajustesDefesa as Parcela[] | undefined) ?? [], quem: (por ?? alvo).tokenId,
    grau: dela?.grau ?? 0, objeto: dela?.objeto ?? null, extras: extras.slice(0, vinham), depois: extras.slice(vinham + dessa) }, efeitos, rodada);
  if (por && x.r.acertou) return reabrir({ bloqueioFalhou: por });
  return { p: { ...p, ...x.campos }, reabre: false };
}

const aparadaCritica = (e: EstadoTrilha, atacante: string, quem: string): EstadoTrilha => {
  const x = aplicarComando(e, { t: "marca", id: atacante, marca: marcaNova({ id: `aparado:${quem}`, nome: "Aparado", valor: -1, onde: "defesa", contra: quem, ate: e.rodada + 1, fica: true }) });
  return aplicarComando(x, { t: "marca", id: quem, marca: marcaNova({ id: `contragolpe:${atacante}`, nome: "Contragolpe", valor: 0, d4: true, onde: "ataque", contra: atacante, ate: e.rodada + 1, noTurno: true }) });
};
const semAparadaCritica = (e: EstadoTrilha, atacante: string, quem: string): EstadoTrilha =>
  ([[atacante, `aparado:${quem}`], [quem, `contragolpe:${atacante}`]] as const).reduce((x, [id, marca]) => aplicarComando(x, { t: "mudarEstado", id, mudar: { marcas: estadoDe(x, id).marcas.filter((m) => m.id !== marca) } }), e);

/** A mesma defesa contra o total novo de cada golpe já respondido; o que ainda espera a defesa só troca o total. */
async function regravarComTotal(campaignId: string, q: Quem, passos: readonly TableLogEntry[], mudar: (p: P) => P): Promise<TableLogEntry[]> {
  const sceneId = txt(passos[0].payload, "sceneId")!, trilha = await trilhaOuLivre(sceneId, []), atacante = txt(passos[0].payload, "actorTokenId")!;
  const novos = passos.map((l) => (l.type === "attack_declared" ? { l, p: mudar(l.payload), reabre: true } : { l, ...contraOutroTotal(mudar(l.payload), trilha?.efeitos ?? [], trilha?.rodada ?? 0) }));
  for (const x of novos) {
    const antes = aparouNoCritico(x.l.payload), depois = aparouNoCritico(x.p), quem = (x.l.payload.alvoOriginal as Lutador).tokenId;
    if (antes !== depois) await gravarNaCena(sceneId, [atacante, quem], (e) => (depois ? aparadaCritica(e, atacante, quem) : semAparadaCritica(e, atacante, quem)));
  }
  return Promise.all(novos.map((x) => escrever(campaignId, q, x.l, x.reabre ? "attack_declared" : "attack_defended", x.p)));
}

/** Com o resultado à vista e antes do dano: ficar com o Dado Normal ou trocar pelo de Sobrecarga. */
export async function decidirSobrecargaAction(pedido: { campaignId: string; grupoId: string; usar: boolean; d4?: number[] }): Promise<ResultadoPainel<TableLogEntry[]> & { precisaD4?: number }> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId);
    const p = passos[0]?.payload as P | undefined;
    if (!p || passos.some((l) => l.type === "attack_cancelled")) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (passos.some((l) => l.type === "attack_declared")) return { ok: false, erro: "O resultado deste ataque ainda não saiu." };
    if (passos.some((l) => l.type !== "attack_defended")) return { ok: false, erro: "O dano deste ataque já saiu." };
    const characterId = txt(p, "atacanteCharacterId"), novo = num(p, "dadoSobrecarga"), normal = num(p, "dadoNormal");
    if (!characterId || !manda(v.quem, characterId)) return { ok: false, erro: "Só quem atacou decide sobre o Dado de Sobrecarga." };
    if (passos.some((l) => l.payload.sobrecarga !== "pendente") || novo === null || normal === null) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };

    const cobrado = pedido.usar ? await cobrarODado(campaignId, characterId, pedido.d4) : null;
    if (cobrado && !cobrado.ok) return cobrado;
    const custo: Custo = cobrado ? { ...(p.custo as Custo), sobrecarga: cobrado.cobranca } : p.custo as Custo;
    if (!(await travarPasso(campaignId, pedido.grupoId, "defesa", passos[0].id, { usar: pedido.usar }))) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };
    await cobrado?.gravar();
    const orbe = txt(p, "esferasId");
    if (orbe && pedido.usar) await gravarNaCena(txt(p, "sceneId")!, [], (e) => aplicarComando(e, { t: "mudarEfeito", efeitoId: orbe, mudar: { teste: { rodada: e.rodada, dado: novo, sobrecarga: true } } }));
    if (!pedido.usar) return { ok: true, dados: await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, l.type, { ...l.payload, sobrecarga: "normal" }))) };
    // O resultado já saiu: a mesma defesa, contra o total novo.
    const dados = await regravarComTotal(campaignId, v.quem, passos, (x) => ({ ...x, custo, sobrecarga: "usada", dadosAtaque: [novo], totalAtaque: num(x, "totalAtaque")! - ((x.dadosAtaque as number[] | undefined)?.[0] ?? normal) + novo }));
    return { ok: true, dados: [...dados, ...await desviar(campaignId, v.quem, dados[0])] };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao decidir o Dado de Sobrecarga.") };
  }
}

/** Depois de quem atacou, e antes da Região e do dano: quem se defendeu fica com o Dado Normal ou troca pelo de Sobrecarga. */
export async function escolherDadoDaDefesaAction(pedido: { campaignId: string; workflowId: string; usar: boolean; d4?: number[] }): Promise<ResultadoPainel<TableLogEntry[]> & { precisaD4?: number }> {
  const { campaignId, workflowId, usar } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const este = (await lerPassos(campaignId, "workflowId", workflowId))[0], grupo = este ? await lerPassos(campaignId, "grupoId", txt(este.payload, "grupoId")!) : [];
    const passo = grupo.find((l) => txt(l.payload, "workflowId") === workflowId) ?? este, p = passo?.payload as P | undefined;
    if (!p || passo.type !== "attack_defended") return { ok: false, erro: p && passo.type !== "attack_declared" ? "O dano deste ataque já saiu." : "Este ataque não está mais disponível." };
    const quem = (p.bloqueadoPor as Lutador | null) ?? p.alvoOriginal as Lutador, dele = dadoDaDefesa(p), era = (p.dadosDefesa as number[] | undefined)?.[0], doAtaque = num(p, "dadoSobrecarga");
    if (!quem.characterId || !manda(v.quem, quem.characterId)) return { ok: false, erro: "Só quem se defendeu decide sobre o Dado de Sobrecarga." };
    if (dele?.estado !== "pendente" || era === undefined) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };
    if (grupo.every((l) => l.payload.sobrecarga === "pendente") && doAtaque !== null && doAtaque > ((p.dadosAtaque as number[] | undefined)?.[0] ?? 0)) return { ok: false, erro: `${(p.atacante as Lutador).nome} escolhe primeiro.` };

    const cobrado = usar ? await cobrarODado(campaignId, quem.characterId, pedido.d4) : null;
    if (cobrado && !cobrado.ok) return cobrado;
    if (!(await travarPasso(campaignId, `${chaveDaDefesa(p)}:dado`, "defesa", passo.id, { usar }))) return { ok: false, erro: "O Dado de Sobrecarga já foi decidido." };
    await cobrado?.gravar();
    const com = (x: P): P => ({
      ...x, ...(x.sobrecarga === "pendente" ? { sobrecarga: "normal" } : {}), defesaSobrecarga: { dado: dele.dado, estado: usar ? "usada" : "normal" },
      ...(cobrado ? { dadosDefesa: [dele.dado], totalDefesa: num(x, "totalDefesa")! - era + dele.dado, custoDaDefesa: [...custoDaDefesa(x), { characterId: quem.characterId!, cobranca: cobrado.cobranca }] } : {}),
    });
    // Ficou com o que tinha: só quem não conseguiu proteger o outro devolve a vez a ele.
    if (!usar && !(p.bloqueadoPor && p.acertou === true)) return { ok: true, dados: [await escrever(campaignId, v.quem, passo, passo.type, com(p))] };
    const [dados] = await regravarComTotal(campaignId, v.quem, [passo], com);
    if (dados.type === "attack_defended" && p.acertou === true && !dados.payload.acertou) { await depoisDoTiro(campaignId, dados.payload, null, passo.visibility); await depoisDaHabilidade(campaignId, dados.payload, null); }
    return { ok: true, dados: [dados, ...await desviar(campaignId, v.quem, dados)] };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao decidir o Dado de Sobrecarga.") };
  }
}

// ── Trajetória Serpentina ───────────────────────────────────────────

/** Depois de acertar: para onde os disparos seguem. O resto do dano só sai quando os novos alvos se defenderem. */
export async function desviarAction(pedido: { campaignId: string; grupoId: string; desvios: Desvio[] }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, grupoId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", grupoId), p = passos[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!manda(v.quem, txt(p, "atacanteCharacterId"))) return { ok: false, erro: "Só quem atacou (ou o narrador) desvia os disparos." };
    if (passos.some((l) => l.type !== "attack_declared" && l.type !== "attack_defended")) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (passos.some((l) => l.type === "attack_declared")) return { ok: false, erro: "O resultado deste ataque ainda não saiu." };
    const quemE = (l: TableLogEntry) => (l.payload.alvoOriginal as Lutador).tokenId, origens = passos.filter((l) => podeSeguir(l.payload));
    if (!origens.length) return { ok: false, erro: "Os disparos já foram desviados." };
    const desvios = juntarDesvios((Array.isArray(pedido.desvios) ? pedido.desvios : []).slice(0, 12).map((d) => ({ de: String(d.de), para: String(d.para), disparos: Math.trunc(Number(d.disparos)) })));
    const erro = erroNosDesvios(origens.map((l) => ({ tokenId: quemE(l), disparos: num(l.payload, "disparos") ?? 1 })), reparteOsDesvios(txt((p.armaUsada ?? {}) as P, "slug")), desvios);
    if (erro) return { ok: false, erro };
    const sceneId = txt(p, "sceneId")!, eu = txt(p, "actorTokenId")!, client = await getScopedTableClient(), daCena = tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(sceneId, desvios.map((d) => d.para), daCena)]);
    const alvos = new Map<string, { alvo: Lutador; defesaSozinha?: "nada" | "rola" }>();
    for (const para of new Set(desvios.map((d) => d.para))) {
      const t = tokens.find((x) => x.id === para && x.id !== eu), ja = passos.find((l) => quemE(l) === para);
      if (!t) return { ok: false, erro: "Este alvo não está mais na cena." };
      if (ja && !atingiu(ja.payload)) return { ok: false, erro: `${t.nome} já escapou deste ataque.` };
      const { data } = await client.rpc("read_vtt_action_context", { p_actor_id: eu, p_target_id: para });
      if (!data) return { ok: false, erro: "Este alvo não está mais na cena." };
      alvos.set(para, { alvo: lutadorDe(t, (data as { alvoCharacterId?: string | null }).alvoCharacterId ?? null), ...pelaPropriaMesa(trilha, v.quem, t) });
    }
    const longes = await Promise.all(desvios.map((d) => distanciaTokens(sceneId, d.de, d.para))), longe = desvios.find((_, i) => (longes[i] ?? 0) > METROS_DO_DESVIO);
    if (longe) return { ok: false, erro: `${alvos.get(longe.para)!.alvo.nome} está a mais de ${METROS_DO_DESVIO} m.` };
    if (!(await travarPasso(campaignId, `${grupoId}:desvio:${origens[0].id}`, "defesa", origens[0].id, { desvios }))) return { ok: false, erro: "Os disparos já foram desviados." };
    const feitas = await Promise.all(origens.map((l) => escrever(campaignId, v.quem, l, l.type, { ...l.payload, segundos: desvios.filter((d) => d.de === quemE(l)).map((d) => ({ ...alvos.get(d.para)!, disparos: d.disparos })) })));
    return { ok: true, dados: [...feitas, ...await porDesvios(campaignId, v.quem, passos.map((l) => feitas[origens.indexOf(l)] ?? l))] };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desviar os disparos.") };
  }
}

/** Volta a escolher para onde os disparos seguem, enquanto ninguém respondeu ao desvio. O narrador volta até o dano sair. */
export async function voltarDesvioAction(pedido: { campaignId: string; grupoId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, grupoId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", grupoId), p = passos[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!manda(v.quem, txt(p, "atacanteCharacterId"))) return { ok: false, erro: "Só quem atacou (ou o narrador) muda o desvio." };
    if (passos.some((l) => l.type !== "attack_declared" && l.type !== "attack_defended")) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (!v.quem.narrador && passos.some((l) => l.type === "attack_defended" && habilidadeDeJson(l.payload.habilidade)?.desvioDe)) return { ok: false, erro: "A defesa já foi registrada." };
    const origens = passos.filter((l) => Array.isArray(l.payload.segundos));
    if (!origens.length) return { ok: true, dados: [] };
    if (!(await travarPasso(campaignId, `${grupoId}:volta:${origens[0].id}`, "defesa", origens[0].id, {}))) return { ok: false, erro: "O desvio já foi desfeito." };
    const feitas = await Promise.all(origens.map((l) => escrever(campaignId, v.quem, l, l.type, Object.fromEntries(Object.entries(l.payload).filter(([k]) => k !== "segundos")))));
    return { ok: true, dados: [...feitas, ...await porDesvios(campaignId, v.quem, passos.map((l) => feitas[origens.indexOf(l)] ?? l))] };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer o desvio.") };
  }
}

// ── 3. Defender ─────────────────────────────────────────────────────

export interface DefesaDisponivel { tokenId: string; nome: string; opcoes: OpcaoDeDefesa[]; /** A cobertura que o escudo dele dá. */ escudo: 0 | 1 | 2; /** Rola também o Dado de Sobrecarga. */ magista: boolean }
/** O que quem pergunta pode responder a este ataque: pelo alvo e por quem está ao lado dele com escudo. */
export async function opcoesDeDefesaAction(params: { campaignId: string; workflowId: string }): Promise<ResultadoPainel<{ alvo: DefesaDisponivel | null; aliados: DefesaDisponivel[] }>> {
  const { campaignId } = params;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const p = (await lerPassos(campaignId, "workflowId", params.workflowId))[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    const sceneId = txt(p, "sceneId")!, alvo = p.alvoOriginal as Lutador, corpoACorpo = p.corpoACorpo === true, atacante = txt(p, "actorTokenId");
    const daCena = tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(sceneId, [alvo.tokenId], daCena)]);
    const contra = (id: string) => ({ resiste: p.resiste === true, velado: p.velado === true, estado: estadoDe(trilha, id), contra: atacante!, rodada: trilha?.rodada ?? 0, feito: valeEm(trilha?.efeitos ?? [], id, ARSENAL), laplace: !!laplaceDe(trilha?.efeitos ?? [], id) });
    const doAlvo = manda(v.quem, alvo.characterId)
      ? { tokenId: alvo.tokenId, nome: alvo.nome, ...comEscudo(p, await comQueSeDefende(campaignId, alvo.characterId, estaIncapaz(tokens.find((t) => t.id === alvo.tokenId), trilha), corpoACorpo, contra(alvo.tokenId))) } : null;
    // Só um PJ entra na frente de outro, com Reação própria, e uma única vez.
    const perto = alvo.pn || p.bloqueioFalhou ? [] : tokens.filter((t) => t.lado === "pj" && t.id !== alvo.tokenId && t.id !== atacante && manda(v.quem, t.character_id) && !!t.character_id
      && !estaIncapaz(t, trilha) && reacoesDe(trilha, t.id) > 0);
    const aliados = (await Promise.all(perto.map(async (t): Promise<DefesaDisponivel | null> => {
      const d = await distanciaTokens(sceneId, t.id, alvo.tokenId);
      if (d === null || d > 1) return null;
      const com = await comQueSeDefende(campaignId, t.character_id, false, corpoACorpo, contra(t.id)), opcoes = com.opcoes.filter((o) => o.tipo === "bloquear");
      return opcoes.length ? { tokenId: t.id, nome: t.nome, opcoes, escudo: 0, magista: com.magista } : null;
    }))).filter((x): x is DefesaDisponivel => !!x);
    return { ok: true, dados: { alvo: doAlvo, aliados } };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler as defesas.") };
  }
}
/** Pelas costas, o escudo não cobre. */
const comEscudo = <T extends { escudo: 0 | 1 | 2 }>(p: P, x: T): T => (p.pontoCego === true ? { ...x, escudo: 0 } : x);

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
  /** O que caiu junto, se quem se defende é magista. */ dadoSobrecarga?: number | null;
  /** O que há entre os dois. Total, só o narrador marca. */
  cobertura?: Grau;
  objeto?: { id: string; nome: string; grande: boolean } | null;
  /** Sem defesa: a CD do ataque, antes da cobertura. Só do narrador. */
  cd?: number;
}

export async function defenderAction(pedido: PedidoDeDefesa): Promise<ResultadoPainel<TableLogEntry>> {
  try {
    const v = await quemPede(pedido.campaignId);
    return v.ok ? await registrarDefesa(v.quem, pedido) : v;
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao defender.") };
  }
}

/** `sozinho`: é o PN respondendo por conta própria, com a defesa que ele prefere, na cena já conferida. */
async function registrarDefesa(q: Quem, pedido: PedidoDeDefesa, sozinho?: { sceneId: string }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  const linhas = sozinho ? tokensDaCena(sozinho.sceneId) : null;
  linhas?.catch(() => undefined);
  const [[passo], guardado] = await Promise.all([lerPassos(campaignId, "workflowId", workflowId), q.narrador ? dadoProposto(campaignId, workflowId) : null]), p = passo?.payload as P | undefined;
  if (!p || passo.type === "attack_cancelled") return { ok: false, erro: "Este ataque não está mais disponível." };
  if (passo.type !== "attack_declared") return { ok: false, erro: "A defesa já foi registrada." };
  if ((p.sobressalto as Sobressalto | undefined)?.aberto) return { ok: false, erro: "O Sobressalto ainda está em curso." };
  if (!ajusteValido(pedido.ajuste)) return { ok: false, erro: "Modificador fora da faixa." };
  const sceneId = txt(p, "sceneId")!, alvo = p.alvoOriginal as Lutador;
  const daCena = linhas ?? tokensDaCena(sceneId), [tokens, trilha] = await Promise.all([daCena, trilhaOuLivre(sceneId, [alvo.tokenId, ...(pedido.porTokenId ? [pedido.porTokenId] : [])], daCena)]);

  let por: Lutador | null = null;
  if (pedido.porTokenId) {
    const t = tokens.find((x) => x.id === pedido.porTokenId);
    if (!t || !manda(q, t.character_id)) return { ok: false, erro: "Você não controla quem vai bloquear." };
    if (pedido.defesa !== "bloquear" || alvo.pn || t.id === alvo.tokenId) return { ok: false, erro: "Só Bloquear protege outra pessoa." };
    if (p.bloqueioFalhou) return { ok: false, erro: "Alguém já tentou bloquear este ataque." };
    const d = await distanciaTokens(sceneId, t.id, alvo.tokenId);
    if (d === null || d > 1) return { ok: false, erro: "Quem bloqueia precisa estar ao lado do alvo." };
    if (reacoesDe(trilha, t.id) < 1) return { ok: false, erro: `${t.nome} não tem Reação para bloquear.` };
    por = lutadorDe(t);
  } else if (!manda(q, alvo.characterId)) return { ok: false, erro: "Só quem controla o alvo (ou o narrador) escolhe a defesa." };

  const quem = por ?? alvo, grau = por ? 0 : grauValido(pedido.cobertura), rodada = trilha?.rodada ?? 0, meu = estadoDe(trilha, quem.tokenId), contra = txt(p, "actorTokenId")!;
  if (grau === 3) {
    if (!q.narrador) return { ok: false, erro: "Só o narrador marca a Cobertura Total." };
    if (!(await travarPasso(campaignId, chaveDaDefesa(p), "defesa", passo.id, { total: true }))) return { ok: false, erro: "A defesa já foi registrada." };
    return { ok: true, dados: await escrever(campaignId, q, passo, "attack_defended", {
      ...p, defesaTipo: null, defesaNome: COBERTURA_TOTAL, defesaOrigem: "rolagem", dadosDefesa: [], parcelasDefesa: [], ajustesDefesa: [], modificadorDefesa: 0, totalDefesa: null,
      usouReacao: false, bloqueadoPor: null, bloqueou: false, acertou: false, margem: -7, faixaMargem: "miss", regioesPermitidas: [],
    }) };
  }
  let escudo: 0 | 1 | 2 = 0;
  const preco = p.duas === true ? 2 : 1;
  let parcelas: Parcela[] = [], ajustes: Parcela[] = [], dado: number | null = null, segundo: number | null = null, totalDefesa: number | null = null, reacao = false, { defesa } = pedido, podia: OpcaoDeDefesa[] = [], armaDaDefesa: ArmaUsada | null = null, magista = false;
  if (defesa || sozinho) {
    const com = comEscudo(p, await comQueSeDefende(campaignId, quem.characterId, estaIncapaz(tokens.find((t) => t.id === quem.tokenId), trilha), p.corpoACorpo === true, { resiste: p.resiste === true, velado: p.velado === true, estado: meu, contra, rodada, feito: valeEm(trilha?.efeitos ?? [], quem.tokenId, ARSENAL), laplace: !!laplaceDe(trilha?.efeitos ?? [], quem.tokenId) })), { opcoes } = com;
    escudo = por ? 0 : com.escudo;
    podia = opcoes;
    magista = com.magista;
    if (sozinho) {
      const preferida = trilha?.participantes.find((x) => x.id === quem.tokenId)?.defesaPreferida ?? "esquivar";
      if (preferida === "escolho") return { ok: false, erro: "O narrador escolhe esta defesa." };
      defesa = defesaAutomaticaDe(preferida, opcoes)?.tipo ?? null;
    }
  }
  if (defesa) {
    const op = podia.find((o) => o.tipo === defesa);
    if (!op) return { ok: false, erro: `${quem.nome} não pode usar ${NOME_DA_DEFESA[defesa]} agora.` };
    const caiu = guardado ?? pedido;
    dado = caiu.dado;
    if (dado === null || !dadoNormalValido([dado])) return { ok: false, erro: "A defesa rola 1d10." };
    segundo = magista && caiu.dadoSobrecarga && dadoNormalValido([caiu.dadoSobrecarga]) ? caiu.dadoSobrecarga : null;
    reacao = por !== null || (pedido.reacao && reacoesDe(trilha, quem.tokenId) >= preco);
    parcelas = op.parcelas;
    armaDaDefesa = op.arma ?? null;
    ajustes = ajustesDaDefesa({ reacao, ajuste: Math.trunc(pedido.ajuste), cobertura: grau, escudo, ignoraParcial: semParcial(p) });
    totalDefesa = dado + somar(parcelas) + somar(ajustes);
  }
  // Sem defesa, a cobertura do mapa soma na CD.
  else ajustes = ajusteDaCobertura(grau, 0, semParcial(p));
  const objeto = pedido.objeto && typeof pedido.objeto.id === "string" ? pedido.objeto : null, cd = defesa ? {} : { cdDoAtaque: q.narrador && cdDoAtaqueValida(pedido.cd) ? pedido.cd : CD_SEM_DEFESA };
  const { r, campos } = resultadoDaDefesa({ ...p, ...cd }, { tipo: defesa, total: totalDefesa, ajustes, quem: quem.tokenId, grau, objeto, extras: Array.isArray(p.extras) ? p.extras : [], depois: [] }, trilha?.efeitos ?? [], rodada);
  const doDado = segundo === null ? {} : { defesaSobrecarga: { dado: segundo, estado: "pendente" } };
  // Quem protege e pode trocar o dado ainda não falhou.
  const falhou = !!por && r.acertou && !trocaDaDefesaMuda({ ...p, ...campos, ...doDado, defesaTipo: defesa, dadosDefesa: [dado], totalDefesa, ajustesDefesa: ajustes });
  // Quem protege tem a própria trava: se não conseguir, o alvo ainda se defende.
  if (por && !(await travarPasso(campaignId, `${workflowId}:aliado`, "defesa", passo.id, { por: por.tokenId }))) return { ok: false, erro: "Alguém já tentou bloquear este ataque." };
  if (!falhou && !(await travarPasso(campaignId, chaveDaDefesa(p), "defesa", passo.id, { totalDefesa, margem: r.margem }))) return { ok: false, erro: "A defesa já foi registrada." };
  const usadas = defesa ? marcasDe(meu, { onde: "defesa", contra }, rodada).filter((m) => !m.fica) : [];
  // Defesa crítica: a pessoa ganha mais do que não ser atingida.
  const critica = !por && defesa && r.margem <= -7 ? defesa : null;
  let espelho: Promise<void> | undefined;
  if (critica === "aparar") await gravarOuCalcular(sceneId, trilha, (e) => aparadaCritica(e, contra, quem.tokenId));
  if (reacao || usadas.length) {
    const g = await gravarOuCalcular(sceneId, trilha, (e) => {
      const x = reacao ? aplicarComando(e, { t: "reagir", id: quem.tokenId, vezes: preco }) : e;
      return usadas.length ? aplicarComando(x, { t: "mudarEstado", id: quem.tokenId, mudar: { marcas: semMarcas(estadoDe(x, quem.tokenId), usadas) } }) : x;
    });
    if (g.ok) espelho = espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
  }
  // O que o PN podia ter feito fica com o narrador, que ainda corrige a defesa.
  const guarda = alvo.pn && dado !== null ? addLog({ campaignId, type: "attack_defense_proposed", visibility: "gm", payload: { workflowId, defesa, reacao, dado, dadoSobrecarga: segundo, opcoes: podia, escudo } }).catch(seguirSem("trocaActions.addLog")) : undefined;
  if (falhou) return { ok: true, dados: await escrever(campaignId, q, passo, "attack_declared", { ...p, bloqueioFalhou: por }) };
  // Acertou: quem ataca escolhe a Região vendo a armadura do alvo.
  const veste = r.acertou && !r.bloqueou ? await armaduraDoAlvo(campaignId, tokens.find((t) => t.id === alvo.tokenId)?.character_id ?? alvo.characterId, alvo.pn).catch(seguirSem("trocaActions.armaduraDoAlvo", null)) : null;
  const [dados] = await Promise.all([escrever(campaignId, q, passo, "attack_defended", {
    ...(veste ? { armaduraDoAlvo: veste } : {}),
    ...p, ...cd, defesaTipo: defesa, defesaNome: defesa ? nomeDaDefesa(podia.find((o) => o.tipo === defesa) ?? { tipo: defesa }) : SEM_DEFESA, defesaOrigem: "rolagem",
    dadosDefesa: dado === null ? [] : [dado], parcelasDefesa: parcelas, ajustesDefesa: ajustes, modificadorDefesa: somar(ajustes), totalDefesa,
    usouReacao: reacao, bloqueadoPor: por, armaDaDefesa, ...campos, ...doDado,
    // O golpe interceptado é de quem bloqueou: escudo, armadura e PV dele.
    ...(por ? { alvoTokenId: por.tokenId, alvoCharacterId: por.characterId, alvoNome: por.nome } : {}),
  }), espelho, guarda]);
  // Errou: o jato ainda deixa o chão congelado ou em chamas.
  if (!r.acertou) { await depoisDoTiro(campaignId, p, null, passo.visibility); await depoisDaHabilidade(campaignId, p, null); }
  await desviar(campaignId, q, dados);
  return { ok: true, dados };
}

/**
 * Com a Liberação automática, quem atacou joga na mesa a defesa dos PN, sem passar pela tela do
 * narrador. Do jogador só vem o dado: com o que cada um se defende, a mesa decide aqui.
 */
export async function defesaDosPnAction(pedido: { campaignId: string; defesas: { workflowId: string; dado: number | null; dadoSobrecarga?: number | null; cobertura: Grau; objeto: PedidoDeDefesa["objeto"] }[] }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = pedido;
  try {
    const defesas = pedido.defesas.slice(0, 12);
    const [v, passos] = await Promise.all([quemPede(campaignId), Promise.all(defesas.map(async (d) => (await lerPassos(campaignId, "workflowId", d.workflowId))[0]))]);
    if (!v.ok) return v;
    const sceneId = passos[0] ? txt(passos[0].payload, "sceneId") : null;
    if (!sceneId || passos.some((l) => !l || txt(l.payload, "sceneId") !== sceneId || !l.payload.defesaSozinha || !(l.payload.alvoOriginal as Lutador).pn || !manda(v.quem, txt(l.payload, "atacanteCharacterId")))) return { ok: false, erro: "Este ataque não está mais disponível." };
    const fazer = async (): Promise<ResultadoPainel<TableLogEntry[]>> => {
      const dados: TableLogEntry[] = [];
      let erro: string | null = null;
      // Uma de cada vez: todas gastam Reação no mesmo combate.
      for (const [i, d] of defesas.entries()) {
        if (passos[i].type !== "attack_declared") { dados.push(passos[i]); continue; }
        const r = await registrarDefesa(MESA, { campaignId, workflowId: d.workflowId, defesa: null, reacao: true, ajuste: 0, dado: d.dado, dadoSobrecarga: d.dadoSobrecarga, cobertura: Math.min(2, grauValido(d.cobertura)) as Grau, objeto: d.objeto }, { sceneId });
        if (r.ok && r.dados) dados.push(r.dados); else erro = r.erro ?? "Falha ao defender.";
      }
      return erro ? { ok: false, erro } : { ok: true, dados };
    };
    return (v.quem.narrador ? await fazer() : await comoMesa(campaignId, sceneId, fazer)) ?? { ok: false, erro: "A mesa não pôde responder por este PN." };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao defender.") };
  }
}

/** Quais destes PN rolam também o Dado de Sobrecarga: a tela de quem atacou joga por eles e não vê a ficha. */
export async function magistasDosPnAction(pedido: { campaignId: string; workflowIds: string[] }): Promise<string[]> {
  const { campaignId } = pedido;
  try {
    const [v, passos] = await Promise.all([quemPede(campaignId), Promise.all(pedido.workflowIds.slice(0, 12).map(async (id) => (await lerPassos(campaignId, "workflowId", id))[0]))]);
    const deles = passos.filter((l) => l && v.ok && l.payload.defesaSozinha && (l.payload.alvoOriginal as Lutador).pn && manda(v.quem, txt(l.payload, "atacanteCharacterId"))), sceneId = deles[0] ? txt(deles[0].payload, "sceneId") : null;
    if (!v.ok || !sceneId) return [];
    const ler = async () => (await Promise.all(deles.map(async (l) => {
      const { characterId } = l.payload.alvoOriginal as Lutador, r = characterId ? await getCharacterForCampaign(campaignId, characterId) : null;
      return r && ehMagista(normalizeCharacter(r.payload)) ? [txt(l.payload, "workflowId")!] : [];
    }))).flat();
    return (v.quem.narrador ? await ler() : await comoMesa(campaignId, sceneId, ler)) ?? [];
  } catch {
    return [];
  }
}

const aparouNoCritico = (p: P) => p.defesaTipo === "aparar" && !p.bloqueadoPor && (num(p, "margem") ?? 0) <= -7;

/** Narrador: o PN se defende de outro jeito, com o mesmo dado, enquanto o dano não sai. */
export async function corrigirDefesaAction(pedido: { campaignId: string; workflowId: string; defesa: TipoDeDefesa; reacao: boolean; ajuste: number; cobertura: Grau; objeto?: PedidoDeDefesa["objeto"] }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador corrige a defesa." };
    if (!ajusteValido(pedido.ajuste)) return { ok: false, erro: "Modificador fora da faixa." };
    const client = await getScopedTableClient();
    const [passos, guardadas] = await Promise.all([lerPassos(campaignId, "workflowId", workflowId),
      client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defense_proposed").eq("payload->>workflowId", workflowId).order("created_at", { ascending: false }).limit(4)]);
    const passo = passos[0], p = passo?.payload as P | undefined;
    if (p?.defesaNome === SEM_PA_DO_PACOTE) return { ok: false, erro: "Este ataque falhou antes da defesa." };
    if (!p || passo.type !== "attack_defended") return { ok: false, erro: p ? "O dano deste ataque já saiu." : "Este ataque não está mais disponível." };
    const guardada = ((guardadas.data ?? []) as { payload: P }[]).find((x) => Array.isArray(x.payload.opcoes))?.payload, alvo = p.alvoOriginal as Lutador;
    const op = opcoesDeJson(guardada?.opcoes).find((o) => o.tipo === pedido.defesa), dele = dadoDaDefesa(p), dado = dele?.estado === "usada" ? dele.dado : guardada ? num(guardada, "dado") : null;
    if (!alvo.pn || p.bloqueadoPor || !op || dado === null) return { ok: false, erro: `${alvo.nome} não pode trocar esta defesa.` };
    const sceneId = txt(p, "sceneId")!, contra = txt(p, "actorTokenId")!, trilha = await trilhaOuLivre(sceneId, [alvo.tokenId]), preco = p.duas === true ? 2 : 1, tinha = p.usouReacao === true, grau = grauValido(pedido.cobertura);
    const reacao = grau !== 3 && pedido.reacao && reacoesDe(trilha, alvo.tokenId) + (tinha ? preco : 0) >= preco;
    const extras = Array.isArray(p.extras) ? p.extras : [], [vinham, dessa] = (p.daDefesa as DaDefesa | undefined)?.extras ?? [extras.length, 0], antes = extras.slice(0, vinham), depois = extras.slice(vinham + dessa);
    const ajustes = grau === 3 ? [] : ajustesDaDefesa({ reacao, ajuste: Math.trunc(pedido.ajuste), cobertura: grau, escudo: guardada!.escudo === 1 || guardada!.escudo === 2 ? guardada!.escudo : 0, ignoraParcial: semParcial(p) });
    const total = dado + somar(op.parcelas) + somar(ajustes), objeto = pedido.objeto && typeof pedido.objeto.id === "string" ? pedido.objeto : null;
    const nova: P = grau === 3 ? {
      ...p, defesaTipo: null, defesaNome: COBERTURA_TOTAL, dadosDefesa: [], parcelasDefesa: [], ajustesDefesa: [], modificadorDefesa: 0, totalDefesa: null, usouReacao: false,
      bloqueou: false, acertou: false, margem: -7, faixaMargem: "miss", regioesPermitidas: [], naCobertura: null, armaDaDefesa: null, extras: [...antes, ...depois], daDefesa: { grau, objeto: null, extras: [vinham, 0] } satisfies DaDefesa,
    } : {
      ...p, defesaTipo: op.tipo, defesaNome: nomeDaDefesa(op), armaDaDefesa: op.arma ?? null, dadosDefesa: [dado], parcelasDefesa: op.parcelas, ajustesDefesa: ajustes, modificadorDefesa: somar(ajustes), totalDefesa: total, usouReacao: reacao,
      ...resultadoDaDefesa(p, { tipo: op.tipo, total, ajustes, quem: alvo.tokenId, grau, objeto, extras: antes, depois }, trilha?.efeitos ?? [], trilha?.rodada ?? 0).campos,
    };
    const mais = (reacao ? preco : 0) - (tinha ? preco : 0), era = aparouNoCritico(p), ficou = aparouNoCritico(nova);
    let espelho: Promise<void> | undefined;
    if (mais || era !== ficou) {
      const g = await gravarOuCalcular(sceneId, trilha, (e) => devolverReacoes(era === ficou ? e : ficou ? aparadaCritica(e, contra, alvo.tokenId) : semAparadaCritica(e, contra, alvo.tokenId), alvo.tokenId, -mais));
      if (g.ok) espelho = espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
    }
    const [dados] = await Promise.all([escrever(campaignId, v.quem, passo, "attack_defended", nova), espelho]);
    if (!nova.acertou) { await depoisDoTiro(campaignId, nova, null, passo.visibility); await depoisDaHabilidade(campaignId, nova, null); }
    await desviar(campaignId, v.quem, dados);
    return { ok: true, dados };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao corrigir a defesa.") };
  }
}

/** Narrador: outra CD para o ataque contra quem não se defendeu, enquanto o dano não sai. */
export async function mudarCdDoAtaqueAction(pedido: { campaignId: string; workflowId: string; cd: number }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId, cd } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador muda a CD." };
    if (!cdDoAtaqueValida(cd)) return { ok: false, erro: "CD fora da faixa." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined;
    if (!p || passo.type !== "attack_defended") return { ok: false, erro: p ? "O dano deste ataque já saiu." : "Este ataque não está mais disponível." };
    if (p.defesaNome !== SEM_DEFESA) return { ok: false, erro: "Este ataque foi contra uma defesa." };
    const trilha = await trilhaOuLivre(txt(p, "sceneId")!, []), { p: nova } = contraOutroTotal({ ...p, cdDoAtaque: cd }, trilha?.efeitos ?? [], trilha?.rodada ?? 0);
    const dados = await escrever(campaignId, v.quem, passo, "attack_defended", nova);
    if (!nova.acertou) { await depoisDoTiro(campaignId, nova, null, passo.visibility); await depoisDaHabilidade(campaignId, nova, null); }
    await desviar(campaignId, v.quem, dados);
    return { ok: true, dados };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao mudar a CD.") };
  }
}

/** O escudo ou o objeto que segurou o golpe recebe de volta a Durabilidade. */
async function consertarCobertura(campaignId: string, p: P): Promise<void> {
  const cob = p.naCobertura as NaCobertura | null | undefined, prot = p.protecao as { antes: number; depois: number } | null | undefined, perdeu = prot ? prot.antes - prot.depois : 0;
  if (!cob || perdeu <= 0) return;
  if (!cob.id) {
    const alvo = p.alvoOriginal as Lutador, r = alvo.characterId ? await getCharacterForCampaign(campaignId, alvo.characterId) : null;
    const itens = r ? (await Promise.all([...new Set((normalizeCharacter(r.payload).inventario ?? []).filter((i) => i.equipadoDefensivo || i.estado === "empunhado").map((i) => i.itemSlug))].map(modelo))).filter((i): i is ItemContent => !!i) : [];
    await mudarFichaDoToken(campaignId, alvo.tokenId, (c) => {
      const { escudo } = getEquippedDefenseProfile(c, itens);
      return escudo ? setItemPdAtual(c, escudo.instance.id, Math.min(escudo.pdMax, escudo.pdAtual + perdeu), escudo.pdMax) : c;
    });
    return;
  }
  const client = await getScopedTableClient();
  for (let i = 0; i < 3; i++) {
    const { data } = await client.from("vtt_objects").select("revision, scene_id").eq("id", cob.id).maybeSingle(), o = data as { revision: number; scene_id: string } | null;
    if (!o || o.scene_id !== txt(p, "sceneId") || (await danificarObjeto({ objectId: cob.id, revisionEsperada: o.revision, delta: perdeu })).ok) return;
  }
}

/** Narrador: o ataque volta para antes do dano. A vida volta, o que o golpe gastou ao acertar volta, e a defesa pode ser corrigida. Cada golpe recomeça como um ataque novo do mesmo grupo. */
export async function voltarAntesDoDanoAction(pedido: { campaignId: string; grupoId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador desfaz o dano." };
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId), feitos = passos.filter((l) => l.type === "attack_damage_applied");
    if (passos.some((l) => l.type === "attack_resolved")) return { ok: false, erro: "O dano ainda está entrando." };
    if (!feitos.length) return { ok: false, erro: "Este ataque não tem dano para desfazer." };
    const client = await getScopedTableClient(), novos: TableLogEntry[] = [];
    for (const l of feitos) {
      const p = l.payload as P, workflowId = txt(p, "workflowId")!, sceneId = txt(p, "sceneId")!, quem = (p.bloqueadoPor ?? p.alvoOriginal) as Lutador;
      const { data, error } = await client.from("table_logs").select().eq("campaign_id", campaignId).eq("payload->>workflowId", workflowId).in("type", ["attack_defense_proposed", "attack_wound"]).is("deleted_at", null).order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const lados = (data ?? []) as TableLogEntry[], proposta = lados.find((x) => x.type === "attack_defense_proposed" && Array.isArray(x.payload.opcoes)), ferida = lados.find((x) => x.type === "attack_wound")?.payload.ferimento as Omit<Ferimento, "id"> | null | undefined;
      // Gravado pelo banco junto com a ficha: só este mexeu na vida de alguém.
      if (p.source === "vtt_painel_combate") {
        const r = await desfazerDanoAction({ campaignId, workflowId, sentido: "desfazer" });
        if (!r.ok) return { ok: false, erro: r.erro };
      } else {
        await voltarDoTiro(campaignId, sceneId, workflowId, null);
        await voltarTestesDoCritico(campaignId, p.critico);
        await voltarCondicoes(campaignId, p);
      }
      if (!(await travarPasso(campaignId, `${workflowId}:voltou`, "defesa", l.id, {}))) continue;
      await consertarCobertura(campaignId, p);
      if (ferida) {
        await mudarFichaDoToken(campaignId, quem.tokenId, (c) => {
          const lista = c.condicoes_ativas ?? [], dela = lista.filter((x) => x.ferimento?.parte === ferida.parte && x.ferimento.lado === ferida.lado && x.ferimento.tipo === ferida.tipo).at(-1);
          return dela ? { ...c, condicoes_ativas: lista.filter((x) => x !== dela) } : c;
        });
        await trazerDaFicha(campaignId, sceneId, quem.tokenId);
      }
      const gastos = Array.isArray(p.gastos) ? (p.gastos as Efeito[]) : [];
      if (gastos.length) await gravarNaCena(sceneId, [], (e) => gastos.reduce((x, efeito) => aplicarComando(x, { t: "porEfeito", efeito }), e));
      const defesa = await ultimaDefesa(campaignId, l), novo = { workflowId: crypto.randomUUID(), voltouDe: workflowId };
      if (proposta) novos.push(await addLog({ campaignId, type: "attack_defense_proposed", visibility: "gm", payload: { ...proposta.payload, workflowId: novo.workflowId } }));
      novos.push(await escrever(campaignId, v.quem, defesa, "attack_defended", { ...defesa.payload, ...novo }));
    }
    return { ok: true, dados: novos };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer o dano.") };
  }
}
const devolverReacoes = (e: EstadoTrilha, id: string, n: number): EstadoTrilha => {
  const x = n ? e.participantes.find((q) => q.id === id) : undefined;
  return x ? aplicarComando(e, { t: "reacoes", id, gastas: Math.max(0, (x.reacoesGastas ?? 0) - n) }) : e;
};

/** Narrador: o golpe que errou por pouco tira Durabilidade do que protegia. O que passar se perde. */
export async function danoNaCoberturaAction(pedido: { campaignId: string; workflowId: string }): Promise<ResultadoPainel<TableLogEntry | null>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só a mesa do narrador aplica o dano na cobertura." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, cob = p?.naCobertura as NaCobertura | undefined, bruto = p ? num(p, "danoBruto") ?? num(p, "dano") : null, dano = bruto === null ? null : bruto * (p?.dobraPd === true ? 2 : 1);
    if (!p || !cob || dano === null || p.danoAplicado === true) return { ok: true, dados: null };
    if (!(await travarPasso(campaignId, workflowId, "aplicar_dano", passo.id, { cobertura: cob.nome, dano }))) return { ok: true, dados: null };
    let protecao: { tipo: "pd"; antes: number; depois: number } | null = null, nome = cob.nome;
    if (cob.id) {
      const client = await getScopedTableClient();
      for (let i = 0; i < 3; i++) {
        const { data } = await client.from("vtt_objects").select("revision, pd, scene_id").eq("id", cob.id).maybeSingle();
        const o = data as { revision: number; pd: number | null; scene_id: string } | null;
        if (!o || o.scene_id !== txt(p, "sceneId") || o.pd === null) break;
        const r = await danificarObjeto({ objectId: cob.id, revisionEsperada: o.revision, delta: -dano });
        if (r.ok && r.objeto) { protecao = { tipo: "pd", antes: o.pd, depois: r.objeto.pd ?? 0 }; break; }
      }
    } else {
      const alvo = p.alvoOriginal as Lutador, r = alvo.characterId ? await getCharacterForCampaign(campaignId, alvo.characterId) : null;
      const itens = r ? (await Promise.all([...new Set((normalizeCharacter(r.payload).inventario ?? []).filter((i) => i.equipadoDefensivo || i.estado === "empunhado").map((i) => i.itemSlug))].map(modelo))).filter((i): i is ItemContent => !!i) : [];
      await mudarFichaDoToken(campaignId, alvo.tokenId, (c) => {
        const { escudo } = getEquippedDefenseProfile(c, itens);
        if (!escudo) return c;
        protecao = { tipo: "pd", antes: escudo.pdAtual, depois: Math.max(0, escudo.pdAtual - dano) };
        nome = "escudo";
        return setItemPdAtual(c, escudo.instance.id, protecao.depois, escudo.pdMax);
      });
    }
    return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_damage_applied", { ...p, naCobertura: { ...cob, nome }, danoAplicado: true, dano: 0, danoBruto: dano, protecao }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao aplicar o dano na cobertura.") };
  }
}

/** Dano Massivo: quem atacou (ou o narrador) escolhe o que ele deixa. `null` = Sem Ferimento. A mesa do narrador escreve na ficha. */
export async function escolherFerimentoAction(pedido: { campaignId: string; workflowId: string; ferimento: { tipo: TipoDeFerimento; lado: LadoDoCorpo | null } | null }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, massivo = p?.danoAplicado === true ? massivoDe(p.massivo) : null;
    if (!p || !massivo) return { ok: false, erro: "Este golpe não foi um Dano Massivo." };
    if (!manda(v.quem, txt(p, "atacanteCharacterId"))) return { ok: false, erro: "Só quem atacou (ou o narrador) escolhe o Ferimento." };
    const f = pedido.ferimento, lado = f?.lado === "esquerdo" || f?.lado === "direito" ? f.lado : null;
    if (f && (!massivo.tipos.includes(f.tipo) || (massivo.parte !== "cabeca" && !lado))) return { ok: false, erro: "Este golpe não deixa esse Ferimento." };
    if (!(await travarPasso(campaignId, `${workflowId}:ferimento`, "defesa", passo.id, {}))) return { ok: false, erro: "O Ferimento já foi escolhido." };
    const ferimento: Omit<Ferimento, "id"> | null = f ? { parte: massivo.parte, tipo: f.tipo, lado: massivo.parte === "cabeca" ? null : lado } : null;
    return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_wound", { workflowId, atacanteCharacterId: txt(p, "atacanteCharacterId"), ferimento }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao escolher o Ferimento.") };
  }
}

// ── Reações mágicas ─────────────────────────────────────────────────

/** Prumo: +1 no ataque de quem dispara um projétil, antes de o resultado sair. */
export async function prumoAction(pedido: { campaignId: string; grupoId: string; tokenId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId), p = passos[0]?.payload as P | undefined;
    if (!p || passos.some((l) => l.type !== "attack_declared")) return { ok: false, erro: "O resultado deste ataque já saiu." };
    if (!ehProjetil(p)) return { ok: false, erro: "Prumo só corrige projéteis físicos." };
    if ((p.ajustesAtaque as Parcela[]).some((x) => x.nome === "Prumo")) return { ok: false, erro: "Este ataque já recebeu Prumo." };
    if (!(await travarPasso(campaignId, `${pedido.grupoId}:prumo`, "defesa", passos[0].id, {}))) return { ok: false, erro: "Este ataque já recebeu Prumo." };
    const r = await reagirCom(campaignId, v.quem, txt(p, "sceneId")!, pedido.tokenId, txt(p, "actorTokenId")!, PRUMO);
    if (!r.ok) return r;
    return { ok: true, dados: await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, "attack_declared", {
      ...l.payload, ajustesAtaque: [...(l.payload.ajustesAtaque as Parcela[]), { nome: "Prumo", valor: 1 }], modificadorAtaque: (num(l.payload, "modificadorAtaque") ?? 0) + 1, totalAtaque: num(l.payload, "totalAtaque")! + 1,
    }))) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao usar o Prumo.") };
  }
}

const SEM_ESTE_ATAQUE = "Este ataque não está mais disponível.";
const antesDoDano = (l: TableLogEntry) => l.type === "attack_declared" || l.type === "attack_defended";
const maisNoAtaque = (p: P, nome: string, valor: number): P => {
  const lista = (p.ajustesAtaque as Parcela[] | undefined) ?? [], i = lista.findIndex((x) => x.nome === nome);
  return { ...p, ajustesAtaque: valor < 0 ? [...lista, { nome, valor }] : lista.filter((_, j) => j !== i), modificadorAtaque: (num(p, "modificadorAtaque") ?? 0) + valor, totalAtaque: num(p, "totalAtaque")! + valor };
};
const maisPa = (p: P, pa: number): P => (pa ? { ...p, custo: { ...(p.custo as Custo), pa: Math.max(0, (p.custo as Custo).pa + pa) }, ...(num(p, "paGasto") !== null ? { paGasto: Math.max(0, num(p, "paGasto")! + pa) } : {}) } : p);
/** O ataque como estava antes de alguém se defender dele. */
function semADefesa(p: P): P {
  const alvo = p.alvoOriginal as Lutador, extras = Array.isArray(p.extras) ? p.extras : [], dela = p.daDefesa as DaDefesa | undefined;
  return { ...Object.fromEntries(Object.entries(p).filter(([k]) => !DA_DEFESA.includes(k))), extras: dela ? extras.slice(0, dela.extras[0]) : extras, alvoTokenId: alvo.tokenId, alvoCharacterId: alvo.characterId, alvoNome: alvo.nome };
}

/** Faltou o PA do Pacote: nada sai da arma, e quem já tinha se defendido recebe a Reação de volta. */
async function engasgar(campaignId: string, q: Quem, passos: readonly TableLogEntry[], com: (p: P) => P): Promise<TableLogEntry[]> {
  const prontos: TableLogEntry[] = [];
  // Quem está respondendo agora termina antes: na próxima leitura a defesa dele já aparece.
  for (const l of passos) if (l.type === "attack_defended" || (await travarPasso(campaignId, chaveDaDefesa(l.payload), "defesa", l.id, { pacote: true }))) prontos.push(l);
  const feitas = prontos.filter((l) => l.type === "attack_defended");
  for (const l of prontos) await devolverDaDefesa(campaignId, l.payload);
  if (feitas.length) {
    const g = await gravar(txt(feitas[0].payload, "sceneId")!, (e) => feitas.reduce((x, l) => {
      const p = l.payload, alvo = p.alvoOriginal as Lutador, quem = (p.bloqueadoPor as Lutador | null) ?? alvo;
      return devolverReacoes(aparouNoCritico(p) ? semAparadaCritica(x, txt(p, "actorTokenId")!, alvo.tokenId) : x, quem.tokenId, p.usouReacao === true ? (p.duas === true ? 2 : 1) : 0);
    }, e));
    if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
  }
  return Promise.all(prontos.map((l) => escrever(campaignId, q, l, "attack_defended", {
    ...com(semADefesa(l.payload)), custoDaDefesa: [], defesaTipo: null, defesaNome: SEM_PA_DO_PACOTE, defesaOrigem: "rolagem", dadosDefesa: [], parcelasDefesa: [], ajustesDefesa: [], modificadorDefesa: 0, totalDefesa: null,
    usouReacao: false, bloqueadoPor: null, bloqueou: false, acertou: false, margem: -7, faixaMargem: "miss", regioesPermitidas: [],
  })));
}

/** Hesitação ou Pacote no ataque de outra pessoa, até o dano sair. O teste cai junto, à vista de todos. */
export async function reagirNoAtaqueAction(pedido: PedidoDeReacao & { grupoId: string }): Promise<ResultadoPainel<TableLogEntry[]> & ComEscolha> {
  const { campaignId, grupoId, magia } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", grupoId), p = passos[0]?.payload as P | undefined;
    if (!p || passos.some((l) => l.type === "attack_cancelled")) return { ok: false, erro: SEM_ESTE_ATAQUE };
    if (!passos.every(antesDoDano)) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (p.defesaNome === SEM_PA_DO_PACOTE) return { ok: false, erro: "Este ataque já falhou." };
    const sceneId = txt(p, "sceneId")!, atacante = p.atacante as Lutador;
    if (magia === PACOTE && !usaSistema(p.armaUsada as ArmaUsada | undefined) && !estadoDe(await trilhaDaCena(sceneId), atacante.tokenId).maquina) return { ok: false, erro: "Pacote só alcança uma ação feita por um sistema." };
    if ((magia === USURPACAO || magia === LAPLACE) && passos.some((l) => l.type !== "attack_declared")) return { ok: false, erro: "Este ataque já foi respondido." };
    return await pelaMesa<ResultadoPainel<TableLogEntry[]> & ComEscolha>(campaignId, v.quem, sceneId, async () => {
      const r = await reagirNaAcao(v.quem, pedido, { sceneId, rodada: num(p, "rodada") ?? 0, visibility: passos[0].visibility, quem: atacante, naAcao: { tipo: "troca", id: grupoId }, feitas: reacoesDeJson(p.reacoes) });
      if (!r.ok) return r;
      const pago = magia === PACOTE && r.pegou ? await cobrarPacote(campaignId, sceneId, atacante.tokenId) : { ok: true as const, pago: 0 };
      const pa = pago.ok ? pago.pago : 0, c = pa === null ? { ...r.c, naAcao: { ...r.c.naAcao!, faltou: true as const } } : r.c, nova = naAcaoDe(c, r.pegou, pa);
      const com = (x: P): P => {
        const y = maisPa({ ...x, reacoes: [...reacoesDeJson(x.reacoes), nova] }, pa ?? 0);
        return magia === HESITACAO && r.pegou ? maisNoAtaque(y, "Hesitação", -2) : y;
      };
      const tem = (l: TableLogEntry) => reacoesDeJson(l.payload.reacoes).some((x) => x.id === nova.id), dados = new Map<string, TableLogEntry>();
      // Uma defesa pode estar sendo gravada agora mesmo, ainda com a conta de antes: relê até todas terem a Reação.
      for (let i = 0; i < 10; i++) {
        const agora = await lerPassos(campaignId, "grupoId", grupoId), faltam = agora.filter((l) => antesDoDano(l) && !tem(l));
        if (faltam.length) for (const l of await (pa === null ? engasgar(campaignId, v.quem, faltam, com) : regravarComTotal(campaignId, v.quem, faltam, com))) dados.set(txt(l.payload, "workflowId")!, l);
        const abertos = agora.filter((l) => l.type === "attack_declared").map((l) => chaveDaDefesa(l.payload));
        if (pa === null ? dados.size >= passos.length : i > 0 && !faltam.length && !(await travados(campaignId, abertos, "defesa"))) break;
        if (!dados.size && !faltam.length) break;
        if (i) await esperar(250);
      }
      if (!dados.size) {
        await devolverPacote(campaignId, sceneId, atacante.tokenId, pa ?? 0);
        await gravarReacao(campaignId, v.quem, passos[0].visibility, c);
        await voltarReacao(campaignId, v.quem, c.id);
        return { ok: false, erro: SEM_ESTE_ATAQUE };
      }
      const cartao = await gravarReacao(campaignId, v.quem, passos[0].visibility, c);
      return { ok: true, dados: [cartao, ...dados.values()] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao reagir.") };
  }
}

/** Antes do dano: a Hesitação ou o Pacote saem do ataque, e tudo volta à conta de antes. */
export async function desfazerReacaoNoAtaqueAction(pedido: { campaignId: string; grupoId: string; id: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, grupoId, id } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", grupoId), p = passos[0]?.payload as P | undefined, r = reacoesDeJson(p?.reacoes).find((x) => x.id === id && !x.desfeita);
    if (!p || !r || !passos.every(antesDoDano)) return { ok: false, erro: p && r ? "O dano deste ataque já saiu." : SEM_ESTE_ATAQUE };
    const sceneId = txt(p, "sceneId")!;
    if (!(await mandaNaReacao(v.quem, sceneId, r))) return { ok: false, erro: "Só quem reagiu (ou o narrador) desfaz." };
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, v.quem, sceneId, async () => {
      // Quem ia ser atacado volta a ser o alvo antes de a Reação voltar.
      const mirado = r.magia === USURPACAO && r.novo ? await mirarEm(campaignId, v.quem, passos[0], r.era!, (x) => ({ ...x, reacoes: reacoesDeJson(x.reacoes).map((q): ReacaoNaAcao => (q.id === id ? { ...q, pegou: false, desfeita: true } : q)) })) : null;
      const cartao = await voltarReacao(campaignId, v.quem, id);
      if (!cartao) return { ok: false, erro: "Esta Reação já foi desfeita." };
      if (mirado) return { ok: true, dados: [cartao, ...mirado] };
      if (r.pa) await devolverPacote(campaignId, sceneId, txt(p, "actorTokenId")!, r.pa);
      const sem = (x: P): P => {
        const y = maisPa({ ...x, reacoes: reacoesDeJson(x.reacoes).map((q): ReacaoNaAcao => (q.id === id ? { ...q, pegou: false, desfeita: true } : q)) }, -(r.pa ?? 0));
        return r.magia === HESITACAO && r.pegou ? maisNoAtaque(y, "Hesitação", 2) : r.laplace?.vale === 1 ? comODadoDe(y, r.laplace, 0) : y;
      };
      const dados = r.faltou ? await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, "attack_declared", { ...sem(semADefesa(l.payload)), reabriu: true, vez: vezDaDefesa(l.payload) + 1 })))
        : await regravarComTotal(campaignId, v.quem, passos, sem);
      return { ok: true, dados: [cartao, ...dados] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer a Reação.") };
  }
}

/** O ataque ou a defesa com um dos dois dados do Segundo Desfecho. */
function comODadoDe(p: P, x: LaplaceFeita, vale: 0 | 1): P {
  if (!x.dados || (x.lado === "defesa" && txt(p, "workflowId") !== x.golpe)) return p;
  const [dados, total] = x.lado === "defesa" ? ["dadosDefesa", "totalDefesa"] : ["dadosAtaque", "totalAtaque"], era = (p[dados] as number[] | undefined)?.[0];
  return era === undefined || num(p, total) === null ? p : { ...p, [dados]: [x.dados[vale]], [total]: num(p, total)! - era + x.dados[vale] };
}
/** O ataque já tem resultado e o dano ainda não saiu. */
const temResultado = (passos: readonly TableLogEntry[]) => passos.length > 0 && passos.every((l) => l.type === "attack_defended" && !semDefesaPossivel(txt(l.payload, "defesaNome")));

/** Segundo Desfecho de Laplace: depois do resultado e antes do dano, o ataque ou uma defesa ganha outro dado. Começa valendo o maior. */
export async function segundoDesfechoAction(pedido: { campaignId: string; grupoId: string; tokenId: string; lado: "ataque" | "defesa"; golpe?: string } & ParDoTeste): Promise<ResultadoPainel<TableLogEntry[]> & ComEscolha> {
  const { campaignId, grupoId, lado } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!dadoNormalValido([pedido.dado])) return { ok: false, erro: "Role 1d10 na mesa." };
    const passos = await lerPassos(campaignId, "grupoId", grupoId), l = lado === "defesa" ? passos.find((x) => txt(x.payload, "workflowId") === pedido.golpe) : passos[0], p = l?.payload as P | undefined;
    if (!p || !l) return { ok: false, erro: SEM_ESTE_ATAQUE };
    if (!temResultado(passos)) return { ok: false, erro: passos.every(antesDoDano) ? "O resultado deste ataque ainda não saiu." : "O dano deste ataque já saiu." };
    const feitas = reacoesDeJson(p.reacoes), golpe = lado === "defesa" ? txt(p, "workflowId")! : undefined, era = (p[lado === "defesa" ? "dadosDefesa" : "dadosAtaque"] as number[] | undefined)?.[0];
    if (era === undefined) return { ok: false, erro: "Não houve teste para refazer." };
    if (lado === "ataque" ? p.sobrecarga === "usada" : dadoDaDefesa(p)?.estado === "usada") return { ok: false, erro: "O Dado de Sobrecarga já foi usado." };
    if (feitas.some((r) => !r.desfeita && r.laplace?.lado === lado && r.laplace.golpe === golpe)) return { ok: false, erro: "Este teste já foi refeito." };
    const sceneId = txt(p, "sceneId")!, atacante = p.atacante as Lutador, alvo = p.alvoOriginal as Lutador, quem = lado === "ataque" ? atacante : (p.bloqueadoPor as Lutador | null) ?? alvo;
    // Só pergunta se o segundo dado passa a ser o melhor dos dois.
    const total = num(p, lado === "ataque" ? "totalAtaque" : "totalDefesa"), e = aEscolher(pedido, { quem, soma: (total ?? era) - era, muda: (t) => t > (total ?? era) && t > pedido.dado + (total ?? era) - era });
    if (e) return pedirEscolha(e);
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, v.quem, sceneId, async () => {
      const r = await reagirComLaplace(campaignId, v.quem, { sceneId, rodada: num(p, "rodada") ?? 0, tokenId: pedido.tokenId, para: quem.tokenId, modo: "segundo", age: quem.tokenId, naAcao: { tipo: "troca", id: grupoId }, vez: feitas.filter((x) => x.magia === LAPLACE).length, trilho: [atacante.tokenId, alvo.tokenId] });
      if (!r.ok) return r;
      const base = naAcaoDe(r.c, true, 0), laplace: LaplaceFeita = { ...base.laplace!, lado, ...(golpe ? { golpe } : {}), dados: [era, pedido.dado], vale: pedido.dado > era ? 1 : 0 };
      const dados = await regravarComTotal(campaignId, v.quem, passos, (x) => comODadoDe({ ...x, reacoes: [...reacoesDeJson(x.reacoes), { ...base, laplace }] }, laplace, laplace.vale!));
      const cartao = await gravarReacao(campaignId, v.quem, l.visibility, { ...r.c, pagos: recibosValidos([pedido.pago]) });
      return { ok: true, dados: [cartao, ...dados, ...await desviar(campaignId, v.quem, dados[0])] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao refazer o teste.") };
  }
}

/** Qual dos dois dados fica valendo. Muda quantas vezes quiser, até o dano sair. */
export async function escolherDesfechoAction(pedido: { campaignId: string; grupoId: string; id: string; vale: 0 | 1 }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, grupoId, id } = pedido, vale = pedido.vale === 1 ? 1 : 0;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", grupoId), p = passos[0]?.payload as P | undefined, r = reacoesDeJson(p?.reacoes).find((x) => x.id === id && !x.desfeita), x = r?.laplace;
    if (!p || !x?.dados || !temResultado(passos)) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (x.lado === "ataque" ? p.sobrecarga === "usada" : passos.some((l) => txt(l.payload, "workflowId") === x.golpe && dadoDaDefesa(l.payload)?.estado === "usada")) return { ok: false, erro: "O Dado de Sobrecarga já foi usado." };
    const sceneId = txt(p, "sceneId")!, dono = (await comFichas(sceneId, [{ ...x.para, characterId: null }]))({ ...x.para, characterId: null });
    if (!(await mandaNaReacao(v.quem, sceneId, r!)) && !manda(v.quem, dono.characterId)) return { ok: false, erro: "Só quem refez o teste escolhe o dado." };
    if (x.vale === vale) return { ok: true, dados: [] };
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, v.quem, sceneId, async () => {
      const dados = await regravarComTotal(campaignId, v.quem, passos, (y) => comODadoDe({ ...y, reacoes: reacoesDeJson(y.reacoes).map((q): ReacaoNaAcao => (q.id === id ? { ...q, laplace: { ...x, vale } } : q)) }, x, vale));
      return { ok: true, dados: [...dados, ...await desviar(campaignId, v.quem, dados[0])] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao escolher o dado.") };
  }
}

/** O ataque passa a ser contra outra pessoa, que ainda não se defendeu. A distância até ela refaz a conta. */
async function mirarEm(campaignId: string, q: Quem, l: TableLogEntry, em: Lutador, mais: (p: P) => P): Promise<TableLogEntry[]> {
  const p = l.payload as P, sceneId = txt(p, "sceneId")!, eu = txt(p, "actorTokenId")!, [tokens, trilha] = await Promise.all([tokensDaCena(sceneId), trilhaDaCena(sceneId)]), t = tokens.find((x) => x.id === em.tokenId);
  if (l.type === "attack_declared") { if (!(await travarPasso(campaignId, chaveDaDefesa(p), "defesa", l.id, { usurpada: true }))) throw new Error("Este ataque já foi respondido."); }
  else if (p.usouReacao === true) {
    const g = await gravar(sceneId, (e) => devolverReacoes(e, ((p.bloqueadoPor as Lutador | null) ?? p.alvoOriginal as Lutador).tokenId, p.duas === true ? 2 : 1));
    if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
  }
  if (aparouNoCritico(p)) await gravar(sceneId, (e) => semAparadaCritica(e, eu, (p.alvoOriginal as Lutador).tokenId));
  await devolverDaDefesa(campaignId, p);
  const usada = p.armaUsada as ArmaUsada | undefined, item = usada ? await modelo(usada.slug) : null, d = item ? await distanciaTokens(sceneId, eu, em.tokenId) : null;
  const limpo = semADefesa(p), ajustes = ((limpo.ajustesAtaque as Parcela[] | undefined) ?? []).filter((x) => x.nome !== "Distância"), longe = item && d !== null ? weaponRangeAt(item, d, usada!.modo ?? undefined).penalty : 0;
  const ajustesAtaque = [...ajustes, ...(longe ? [{ nome: "Distância", valor: longe }] : [])], tinha = (limpo.ajustesAtaque as Parcela[] | undefined) ?? [], { defesaSozinha: _d, dispersao: _e, ...resto } = limpo;
  const direto = trilha?.defesaAutomatica && trilha.liberacaoAutomatica && t && t.lado !== "pj" && trilha.participantes.find((x) => x.id === t.id)?.defesaPreferida !== "escolho" && (q.narrador || temMesa());
  const espalha = item && p.dispersao ? dispersaoEm(item, d, usada!.modo ?? undefined) : null;
  return [await escrever(campaignId, q, l, "attack_declared", mais({
    ...resto, ...(direto ? { defesaSozinha: estaIncapaz(t, trilha) ? "nada" : "rola" } : {}), ...(espalha ? { dispersao: espalha } : {}), custoDaDefesa: [], pontoCego: false,
    ajustesAtaque, modificadorAtaque: somar(ajustesAtaque), totalAtaque: num(p, "totalAtaque")! - somar(tinha) + somar(ajustesAtaque),
    alvoOriginal: em, alvoTokenId: em.tokenId, alvoCharacterId: em.characterId, alvoNome: em.nome, reabriu: true, vez: vezDaDefesa(p) + 1,
  }))];
}

/** Um ataque de um alvo só, que ainda espera a defesa, com a Usurpação que pegou e não escolheu nada. */
async function usurpada(campaignId: string, grupoId: string, id: string): Promise<{ ok: true; q: Quem; l: TableLogEntry; p: P; r: ReacaoNaAcao; sceneId: string } | { ok: false; erro: string }> {
  const v = await quemPede(campaignId);
  if (!v.ok) return v;
  const passos = await lerPassos(campaignId, "grupoId", grupoId), l = passos[0], p = l?.payload as P | undefined, r = reacoesDeJson(p?.reacoes).find((x) => x.id === id && !x.desfeita && x.pegou && x.magia === USURPACAO);
  if (!p || !r || r.novo || passos.length !== 1 || l.type !== "attack_declared") return { ok: false, erro: "Este ataque já foi respondido." };
  const sceneId = txt(p, "sceneId")!;
  return (await mandaNaReacao(v.quem, sceneId, r)) ? { ok: true, q: v.quem, l, p, r, sceneId } : { ok: false, erro: "Só quem usurpou (ou o narrador) escolhe." };
}

/** Redirecionar: a máquina ataca quem quem usurpou escolher. Alcance e munição são os do ataque dela. */
export async function redirecionarAction(pedido: { campaignId: string; grupoId: string; id: string; alvoTokenId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, id } = pedido;
  try {
    const u = await usurpada(campaignId, pedido.grupoId, id);
    if (!u.ok) return u;
    const { p, sceneId } = u, eu = txt(p, "actorTokenId")!, era = p.alvoOriginal as Lutador;
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, u.q, sceneId, async () => {
      const t = (await tokensDaCena(sceneId)).find((x) => x.id === pedido.alvoTokenId);
      if (!t || t.id === eu || t.id === era.tokenId) return { ok: false, erro: "Escolha outro alvo." };
      const usada = p.armaUsada as ArmaUsada | undefined, item = usada ? await modelo(usada.slug) : null, d = await distanciaTokens(sceneId, eu, t.id), ate = p.rajadaElemental ? magiaDoCombate(RAJADA)!.alcance : txt(p, "esferasId") ? 12 : 1;
      if (d !== null && !(item ? weaponRangeAt(item, d, usada!.modo ?? undefined).allowed : d <= ate)) return { ok: false, erro: "Fora do alcance da máquina." };
      const em = (await comFichas(sceneId, [lutadorDe(t)]))(lutadorDe(t));
      const dados = await mirarEm(campaignId, u.q, u.l, em, (x) => ({ ...x, reacoes: reacoesDeJson(x.reacoes).map((q): ReacaoNaAcao => (q.id === id ? { ...q, novo: em, era } : q)) }));
      const cartao = await anotarUsurpacao(campaignId, u.q, id, em);
      return { ok: true, dados: [...(cartao ? [cartao] : []), ...dados] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao redirecionar.") };
  }
}

/** As ações da ficha da máquina que cabem no PA que o ataque já gastou. */
async function acoesDela(campaignId: string, p: P): Promise<AcaoDaMaquina[]> {
  const sceneId = txt(p, "sceneId")!, eu = txt(p, "actorTokenId")!, trilha = await trilhaDaCena(sceneId), quem = trilha?.participantes.find((x) => x.id === eu);
  if (!trilha || !quem) return [];
  const { characterId } = (await comFichas(sceneId, [p.atacante as Lutador]))(p.atacante as Lutador), registro = characterId ? await getCharacterForCampaign(campaignId, characterId) : null, ficha = registro ? normalizeCharacter(registro.payload) : null;
  if (!ficha) return acoesDaMaquina(null, quem, paDoAtaque(p));
  const [atacar, ...itens] = await Promise.all([getCombatAction("atacar"), ...[...new Set((ficha.inventario ?? []).map((i) => i.itemSlug))].map(modelo)]);
  const arsenal = montarArsenal(ficha, { items: itens.flatMap((i) => i ?? []), spells: [], combatActions: atacar ? [normalizeCombatActionContent(atacar.payload as P)] : [], regras: null }, { caidas: quem.estado.caidas, naMao: quem.estado.naMao, projeteis: projeteisDe(trilha.efeitos, eu, quem.aberto) });
  return acoesDaMaquina(arsenal, quem, paDoAtaque(p));
}
const paDoAtaque = (p: P): number => num(p, "paGasto") ?? (p.custo as Custo).pa;

/** O que quem usurpou pode mandar a máquina fazer no lugar do ataque. */
export async function acoesDaUsurpacaoAction(pedido: { campaignId: string; grupoId: string; id: string }): Promise<ResultadoPainel<AcaoDaMaquina[]>> {
  try {
    const u = await usurpada(pedido.campaignId, pedido.grupoId, pedido.id);
    if (!u.ok) return u;
    return await pelaMesa<ResultadoPainel<AcaoDaMaquina[]>>(pedido.campaignId, u.q, u.sceneId, async () => ({ ok: true, dados: await acoesDela(pedido.campaignId, u.p) }));
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao ler as ações da máquina.") };
  }
}

/** Substituir: o ataque não acontece, nada do que ele gastou volta, e a máquina faz já outra ação de custo igual ou menor. Quem a conduz é a mesa do narrador. */
export async function substituirAction(pedido: { campaignId: string; grupoId: string; id: string; chave: string; alvo?: string; destino?: PontoAxial; origem?: PontoAxial }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, id } = pedido;
  try {
    const u = await usurpada(campaignId, pedido.grupoId, id);
    if (!u.ok) return u;
    const { p, sceneId } = u, eu = txt(p, "actorTokenId")!, ponto = (v?: PontoAxial) => (v && Number.isFinite(v.q) && Number.isFinite(v.r) ? { q: v.q, r: v.r } : null), destino = ponto(pedido.destino), origem = ponto(pedido.origem);
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, u.q, sceneId, async () => {
      const acao = (await acoesDela(campaignId, p)).find((a) => a.chave === pedido.chave);
      if (!acao) return { ok: false, erro: "A máquina não pode fazer isso agora." };
      if (acao.tipo === "andar" ? !destino || !origem : !pedido.alvo || pedido.alvo === eu || !(await tokensDaCena(sceneId)).some((t) => t.id === pedido.alvo)) return { ok: false, erro: acao.tipo === "andar" ? "Escolha para onde ir." : "Escolha outro alvo." };
      const d = acao.tipo === "arma" ? await distanciaTokens(sceneId, eu, pedido.alvo!) : null;
      if (d !== null && acao.ate !== null && d > acao.ate) return { ok: false, erro: "Fora do alcance da máquina." };
      if (!(await travarPasso(campaignId, chaveDaDefesa(p), "defesa", u.l.id, { usurpada: true }))) return { ok: false, erro: "Este ataque já foi respondido." };
      const efeito = `${id}:substitui:${vezDaDefesa(p)}`;
      const g = await gravar(sceneId, (e) => aplicarComando(e, { t: "porEfeito", efeito: efeitoNovo({ id: efeito, magia: USURPACAO, de: u.r.por.tokenId, em: eu, livre: Math.max(1, paDoAtaque(p)), ate: { rodada: e.rodada, janela: "lentos" } }) }));
      if (!g.ok) return g;
      const substituida: Substituida = { id, efeito, tipo: acao.tipo, nome: acao.nome, mov: g.antes.participantes.find((x) => x.id === eu)?.mov ?? null, ...(acao.ate !== null ? { ate: acao.ate } : {}),
        ...(acao.tipo === "andar" ? { destino: destino!, origem: origem! } : { alvo: pedido.alvo! }), ...(acao.arma ? { arma: { id: acao.arma.id, ...(acao.arma.modo ? { modo: acao.arma.modo } : {}) } } : {}) };
      const cartao = await anotarUsurpacao(campaignId, u.q, id, null, true);
      return { ok: true, dados: [...(cartao ? [cartao] : []), await escrever(campaignId, u.q, u.l, "attack_cancelled", { ...p, desfez: undefined, substituida })] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao substituir a ação.") };
  }
}

/** Narrador: a tela dele conduz a ação nova da máquina, uma vez só. */
export async function conduzirSubstituicaoAction(pedido: { campaignId: string; efeito: string }): Promise<ResultadoPainel<null>> {
  try {
    const v = await quemPede(pedido.campaignId);
    if (!v.ok) return v;
    return v.quem.narrador && (await travarPasso(pedido.campaignId, pedido.efeito, "cobrar", null, {})) ? { ok: true, dados: null } : { ok: false, erro: "Esta ação já foi conduzida." };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao conduzir a máquina.") };
  }
}

/** O ataque da máquina volta a esperar, e a Usurpação volta às duas escolhas. O que a ação nova fez, a mesa do narrador desfaz. */
export async function desfazerSubstituirAction(pedido: { campaignId: string; grupoId: string; id: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, id } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const l = (await lerPassos(campaignId, "grupoId", pedido.grupoId))[0], p = l?.payload as P | undefined, s = substituidaDeJson(p?.substituida), r = reacoesDeJson(p?.reacoes).find((x) => x.id === id && !x.desfeita);
    if (!p || !r || l.type !== "attack_cancelled" || s?.id !== id) return { ok: false, erro: SEM_ESTE_ATAQUE };
    const sceneId = txt(p, "sceneId")!, eu = txt(p, "actorTokenId")!;
    if (!(await mandaNaReacao(v.quem, sceneId, r))) return { ok: false, erro: "Só quem usurpou (ou o narrador) desfaz." };
    return await pelaMesa<ResultadoPainel<TableLogEntry[]>>(campaignId, v.quem, sceneId, async () => {
      if (s.tipo === "arma") {
        const { data } = await (await getScopedTableClient()).from("table_logs").select("id").eq("campaign_id", campaignId).eq("payload->>actorTokenId", eu).in("type", ["attack_resolved", "attack_damage_applied"]).gt("created_at", l.created_at).is("deleted_at", null).limit(1);
        if (data?.length) return { ok: false, erro: "O dano do outro ataque já saiu." };
      }
      if (!(await travarPasso(campaignId, s.efeito, "desfazer_magia", l.id, {}))) return { ok: false, erro: "Isto já foi desfeito." };
      const g = await gravar(sceneId, (e) => {
        const x = aplicarComando(e, { t: "tirarEfeito", efeitoId: s.efeito });
        return s.tipo === "andar" ? aplicarComando(x, { t: "devolverAcao", id: eu, pa: 0, fecha: false, mov: s.mov ?? null }) : x;
      });
      if (!g.ok) return g;
      const cartao = await anotarUsurpacao(campaignId, v.quem, id, null);
      return { ok: true, dados: [...(cartao ? [cartao] : []), await escrever(campaignId, v.quem, l, "attack_declared", { ...p, substituida: undefined, desfez: s, reabriu: true, vez: vezDaDefesa(p) + 1 })] };
    });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desfazer a troca de ação.") };
  }
}

/** Os Dados de Sobrecarga usados nas Reações deste ataque: voltam se ele for cancelado. */
const maisRecibos = (p: P, pagos: string[]): P => (pagos.length ? { pagos: [...recibosValidos(p.pagos as unknown[] | undefined), ...pagos] } : {});
/** Sobressalto: Reflexos contra o resultado do ataque. Passando, o alvo sai até 3 m. */
export async function sobressaltoAction(pedido: { campaignId: string; workflowId: string; tokenId: string } & ParDoTeste): Promise<ResultadoPainel<TableLogEntry> & ComEscolha> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined;
    if (!p || passo.type !== "attack_declared") return { ok: false, erro: "Este ataque não está mais disponível." };
    if (p.sobressalto) return { ok: false, erro: "Este ataque já teve um Sobressalto." };
    if (!dadoNormalValido([pedido.dado])) return { ok: false, erro: "O Sobressalto rola 1d10." };
    const ataque = num(p, "totalAtaque")!, pagos = recibosValidos([pedido.pago]);
    const r = await reagirCom(campaignId, v.quem, txt(p, "sceneId")!, pedido.tokenId, (p.alvoOriginal as Lutador).tokenId, SOBRESSALTO, {
      escolher: (f, quem) => aEscolher(pedido, { quem, soma: Math.trunc(f.atributos.corpo ?? 0) + Math.trunc(f.pericias.reflexos ?? 0), muda: (t) => t > ataque }),
      pegar: () => travarPasso(campaignId, `${workflowId}:sobressalto`, "defesa", passo.id, { dado: pedido.dado }), erro: "Este ataque já teve um Sobressalto.",
    });
    if (!r.ok) return r;
    const total = pedido.dado + Math.trunc(r.ficha.atributos.corpo ?? 0) + Math.trunc(r.ficha.pericias.reflexos ?? 0), passou = total > ataque;
    const por: Lutador = { tokenId: pedido.tokenId, characterId: null, nome: r.nome, pn: false };
    return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_declared", { ...p, ...maisRecibos(p, pagos), sobressalto: { por, dado: pedido.dado, ...(pagos.length ? { sobrecarga: true as const } : {}), total, passou, aberto: passou, destino: null } satisfies Sobressalto }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao usar o Sobressalto.") };
  }
}

/** Defletir Projétil: Cinética + Reflexos contra o resultado, antes da defesa. Vale para a Rajada inteira. */
export async function defletirAction(pedido: { campaignId: string; grupoId: string; tokenId: string } & ParDoTeste): Promise<ResultadoPainel<TableLogEntry[]> & ComEscolha> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const abertos = (await lerPassos(campaignId, "grupoId", pedido.grupoId)).filter((l) => l.type === "attack_declared"), p = abertos[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!ehProjetil(p)) return { ok: false, erro: "Só projéteis físicos podem ser desviados." };
    if (!dadoNormalValido([pedido.dado])) return { ok: false, erro: "Defletir rola 1d10." };
    const ataque = (l: TableLogEntry) => num(l.payload, "totalAtaque")!;
    // Vale a pessoa mais perto de quem reage.
    const perto = await Promise.all(abertos.map(async (l) => { const id = (l.payload.alvoOriginal as Lutador).tokenId; return { id, d: id === pedido.tokenId ? 0 : await distanciaTokens(txt(p, "sceneId")!, pedido.tokenId, id) ?? 0 }; }));
    const r = await reagirCom(campaignId, v.quem, txt(p, "sceneId")!, pedido.tokenId, perto.sort((a, b) => a.d - b.d)[0].id, DEFLETIR, {
      escolher: (f, quem, vertente) => aEscolher(pedido, { quem, soma: vertente + Math.trunc(f.pericias.reflexos ?? 0), muda: (t) => abertos.filter((l) => t > ataque(l)).length }),
      pegar: () => travarPasso(campaignId, `${pedido.grupoId}:defletir`, "defesa", abertos[0].id, { dado: pedido.dado }), erro: "Alguém já tentou desviar este ataque.",
    });
    if (!r.ok) return r;
    const pagos = recibosValidos([pedido.pago]), parcelas = [{ nome: "Cinética", valor: r.vertente }, { nome: "Reflexos", valor: Math.trunc(r.ficha.pericias.reflexos ?? 0) }].filter((x) => x.valor !== 0), total = pedido.dado + somar(parcelas);
    const por: Lutador = { tokenId: pedido.tokenId, characterId: null, nome: r.nome, pn: false };
    const dados: TableLogEntry[] = [];
    for (const l of abertos) {
      // Na Rajada dividida, cada alvo tem o próprio total: o que não foi superado segue.
      if (total <= ataque(l)) { dados.push(await escrever(campaignId, v.quem, l, "attack_declared", { ...l.payload, ...maisRecibos(l.payload, pagos), defletir: { por, dado: pedido.dado, total } })); continue; }
      if (!(await travarPasso(campaignId, chaveDaDefesa(l.payload), "defesa", l.id, { defletido: true }))) continue;
      dados.push(await escrever(campaignId, v.quem, l, "attack_defended", {
        ...l.payload, ...maisRecibos(l.payload, pagos), desviou: { por, dado: pedido.dado, total }, defesaTipo: null, defesaNome: `Defletir Projétil de ${r.nome}`, defesaOrigem: "rolagem", dadosDefesa: [pedido.dado], parcelasDefesa: parcelas, ajustesDefesa: [], modificadorDefesa: 0,
        totalDefesa: total, usouReacao: false, bloqueadoPor: null, bloqueou: false, acertou: false, margem: ataque(l) - total, faixaMargem: "miss", regioesPermitidas: [],
      }));
    }
    return { ok: true, dados };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao desviar o projétil.") };
  }
}

/** Absorver Energia (–1d6) e Escudo Instintivo (placa de 5 PD): o golpe acertou e o dano ainda não foi rolado. */
export async function segurarDanoAction(pedido: { campaignId: string; workflowId: string; tokenId: string; magia: string }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, absorve = pedido.magia === ABSORVER, nome = absorve ? "Absorver Energia" : "Escudo Instintivo";
    if (!absorve && pedido.magia !== ESCUDO_INSTINTIVO) return { ok: false, erro: "Magia inválida." };
    if (!p || passo.type !== "attack_defended" || p.acertou !== true || p.bloqueou === true) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (absorve && p.tipoDano !== "energetico") return { ok: false, erro: "Absorver Energia só segura dano energético." };
    const alvo = txt(p, "alvoTokenId")!, sceneId = txt(p, "sceneId")!;
    if (absorve && pedido.tokenId !== alvo) return { ok: false, erro: "Absorver Energia só protege quem conjura." };
    if (!(await travarPasso(campaignId, `${workflowId}:${absorve ? "absorver" : "escudo"}`, "defesa", passo.id, {}))) return { ok: false, erro: `Este golpe já teve ${nome}.` };
    const r = await reagirCom(campaignId, v.quem, sceneId, pedido.tokenId, alvo, pedido.magia);
    if (!r.ok) return r;
    // A carga vale até o fim do próximo turno.
    if (absorve) await gravarNaCena(sceneId, [], (e) => aplicarComando(e, { t: "porEfeito", efeito: efeitoNovo({ id: `${workflowId}:absorver`, magia: ABSORVER, de: alvo, em: alvo, vertente: r.vertente, alvo: txt(p, "subtipoDano"), ate: { rodada: e.rodada + 1, janela: "lentos" } }) }));
    // Outra Reação pode ter chegado enquanto esta era paga.
    const agora = (await lerPassos(campaignId, "workflowId", workflowId))[0];
    if (agora?.type !== "attack_defended") return { ok: false, erro: "O dano deste ataque já saiu." };
    const extra: DadoExtra = absorve ? { nome, sinal: -1, lados: 6, mod: 0, efeitoId: null } : { nome, sinal: -1, n: 0, mod: -5, efeitoId: null };
    return { ok: true, dados: await escrever(campaignId, v.quem, agora, "attack_defended", { ...agora.payload, extras: [...(Array.isArray(agora.payload.extras) ? agora.payload.extras : []), extra] }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao segurar o dano.") };
  }
}

/** Narrador: a arma envenenada feriu alguém, que agora resiste à toxina. */
export async function toxinaAction(pedido: { campaignId: string; workflowId: string }): Promise<ResultadoPainel<TableLogEntry | null>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só a mesa do narrador abre este teste." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, t = p?.toxina as { de: string; vertente: number } | undefined;
    if (!p || p.danoAplicado !== true || !t) return { ok: true, dados: null };
    if (!(await travarPasso(campaignId, `${workflowId}:toxina`, "defesa", passo.id, {}))) return { ok: true, dados: null };
    return await abrirToxina({ campaignId, sceneId: txt(p, "sceneId")!, deTokenId: t.de, paraTokenId: txt(p, "alvoTokenId")!, vertente: t.vertente });
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao abrir o teste da toxina.") };
  }
}

/** Narrador: a tela dele já sabe onde o Empurrão para. Guarda o caminho, para a cena e para o Desfazer. */
export async function empurraoAction(pedido: { campaignId: string; workflowId: string; empurrao: EmpurraoDoCritico }): Promise<ResultadoPainel<TableLogEntry | null>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só a mesa do narrador empurra o alvo." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, empurrao = empurraoDeJson(pedido.empurrao);
    if (!p || !empurrao || p.danoAplicado !== true || !propriedadesDoCritico(p).includes("empurrao")) return { ok: false, erro: "Este ataque não empurra o alvo." };
    if (!(await travarPasso(campaignId, `${workflowId}:empurrao`, "defesa", passo.id, {}))) return { ok: true, dados: null };
    return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_pushed", { workflowId, empurrao }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao empurrar o alvo.") };
  }
}

/** Para onde saiu. `livre`: ficou fora do alcance ou da linha, e o ataque não acha ninguém. */
export async function sairAction(pedido: { campaignId: string; workflowId: string; destino: { q: number; r: number } | null; livre: boolean }): Promise<ResultadoPainel<TableLogEntry>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0], p = passo?.payload as P | undefined, s = p?.sobressalto as Sobressalto | undefined;
    if (!p || passo.type !== "attack_declared" || !s?.aberto) return { ok: false, erro: "Este ataque não está mais disponível." };
    const dono = (await tokensDaCena(txt(p, "sceneId")!, [s.por.tokenId]))[0];
    if (!manda(v.quem, (p.alvoOriginal as Lutador).characterId) && !manda(v.quem, dono?.character_id)) return { ok: false, erro: "Só quem reagiu escolhe para onde sair." };
    const destino = pedido.destino && Number.isFinite(pedido.destino.q) && Number.isFinite(pedido.destino.r) ? { q: pedido.destino.q, r: pedido.destino.r } : null;
    const sobressalto: Sobressalto = { ...s, aberto: false, destino };
    if (!destino || !pedido.livre) return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_declared", { ...p, sobressalto }) };
    const total = num(p, "totalAtaque")!, margem = Math.min(-1, total - s.total);
    if (!(await travarPasso(campaignId, chaveDaDefesa(p), "defesa", passo.id, { margem }))) return { ok: false, erro: "A defesa já foi registrada." };
    return { ok: true, dados: await escrever(campaignId, v.quem, passo, "attack_defended", {
      ...p, sobressalto, defesaTipo: null, defesaNome: "Sobressalto", defesaOrigem: "rolagem", dadosDefesa: [s.dado], parcelasDefesa: [{ nome: "Reflexos", valor: s.total - s.dado }].filter((x) => x.valor !== 0), ajustesDefesa: [], modificadorDefesa: 0,
      totalDefesa: s.total, usouReacao: false, bloqueadoPor: null, bloqueou: false, acertou: false, margem, faixaMargem: "miss", regioesPermitidas: [],
    }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao sair do lugar.") };
  }
}

/** A defesa automática guarda o dado que caiu: recarregar a página não rola outro. */
async function dadoProposto(campaignId: string, workflowId: string): Promise<{ dado: number; dadoSobrecarga: number | null } | null> {
  const client = await getScopedTableClient();
  const { data } = await client.from("table_logs").select("payload").eq("campaign_id", campaignId).eq("type", "attack_defense_proposed")
    .eq("payload->>workflowId", workflowId).order("created_at", { ascending: false }).limit(1);
  const p = ((data as { payload: P }[] | null) ?? [])[0]?.payload ?? {}, dado = num(p, "dado");
  return dado === null ? null : { dado, dadoSobrecarga: num(p, "dadoSobrecarga") };
}

/** Narrador: registra a defesa que o PN rolou sozinho. Só ele vê, até liberar. */
export async function proporDefesaAction(pedido: { campaignId: string; workflowId: string; defesa: TipoDeDefesa; reacao: boolean; dado: number; dadoSobrecarga?: number | null }): Promise<ResultadoPainel<TableLogEntry | null>> {
  const { campaignId, workflowId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador defende pelos PN." };
    const passo = (await lerPassos(campaignId, "workflowId", workflowId))[0];
    if (passo?.type !== "attack_declared" || !dadoNormalValido([pedido.dado]) || !(pedido.defesa in NOME_DA_DEFESA)) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!(await travarPasso(campaignId, chaveDaDefesa(passo.payload), "proposta", passo.id, { dado: pedido.dado }))) return { ok: true, dados: null };
    return { ok: true, dados: await addLog({
      campaignId, type: "attack_defense_proposed", visibility: "gm",
      payload: { workflowId, defesa: pedido.defesa, reacao: pedido.reacao === true, dado: pedido.dado, dadoSobrecarga: pedido.dadoSobrecarga ?? null },
    }) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao registrar a defesa.") };
  }
}

// ── Cancelar e recusar ──────────────────────────────────────────────

/** Antes da defesa, quem atacou volta atrás. O narrador recusa até o dano sair. Nada é gasto. */
export async function cancelarAtaqueAction(pedido: { campaignId: string; grupoId: string }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    const passos = await lerPassos(campaignId, "grupoId", pedido.grupoId), p = passos[0]?.payload as P | undefined;
    if (!p) return { ok: false, erro: "Este ataque não está mais disponível." };
    if (!manda(v.quem, txt(p, "atacanteCharacterId"))) return { ok: false, erro: "Só quem atacou (ou o narrador) cancela." };
    const feitas = passos.filter((l) => l.type === "attack_defended");
    if (passos.some((l) => l.type !== "attack_declared" && l.type !== "attack_defended")) return { ok: false, erro: "O dano deste ataque já saiu." };
    if (feitas.length && !v.quem.narrador) return { ok: false, erro: "A defesa já foi registrada." };
    for (const l of passos) {
      const feita = feitas.includes(l);
      if (!(await travarPasso(campaignId, feita ? txt(l.payload, "workflowId")! : chaveDaDefesa(l.payload), feita ? "dano_rolado" : "defesa", l.id, { cancelado: true }))) return { ok: false, erro: feita ? "O dano deste ataque já saiu." : "A defesa já foi registrada." };
    }
    if (feitas.length) {
      const g = await gravarNaCena(txt(p, "sceneId")!, [txt(p, "actorTokenId")!, ...feitas.map((l) => (l.payload.alvoOriginal as Lutador).tokenId)], (e) => feitas.reduce((x, l) => {
        const q = l.payload, alvo = q.alvoOriginal as Lutador, quem = (q.bloqueadoPor as Lutador | null) ?? alvo;
        return devolverReacoes(aparouNoCritico(q) ? semAparadaCritica(x, txt(q, "actorTokenId")!, alvo.tokenId) : x, quem.tokenId, q.usouReacao === true ? (q.duas === true ? 2 : 1) : 0);
      }, e));
      if (g.ok) await espelharNasFichas(campaignId, g.antes, g.depois).catch(seguirSem("trocaActions.espelharNasFichas"));
      for (const l of feitas) await devolverDaDefesa(campaignId, l.payload);
      for (const l of feitas) if (l.payload.doTiro || l.payload.habilidade) await voltarDoTiro(campaignId, txt(p, "sceneId")!, txt(l.payload, "workflowId")!, null);
    }
    const custo = p.custo as Custo;
    await devolver(campaignId, txt(p, "sceneId")!, txt(p, "actorTokenId")!, txt(p, "atacanteCharacterId"), { ...custo, sobrecarga: lerCobranca(custo.sobrecarga) });
    // A Rajada dividida repete o recibo em cada alvo: ele volta uma vez só.
    await devolverDados(campaignId, passos.flatMap((l) => recibosValidos(l.payload.pagos as unknown[] | undefined))).catch(seguirSem("trocaActions.devolverDados"));
    await voltarReacoes(campaignId, v.quem, txt(p, "sceneId")!, reacoesDeJson(p.reacoes));
    return { ok: true, dados: await Promise.all(passos.map((l) => escrever(campaignId, v.quem, l, "attack_cancelled", { ...l.payload, recusado: v.quem.narrador && !(p.atacante as Lutador).pn }))) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, "Falha ao cancelar o ataque.") };
  }
}

/** Narrador: o ataque para onde está, e o que ele gastou continua gasto. `reabrir`: volta a esperar do mesmo ponto. */
export async function encerrarAtaqueAction(pedido: { campaignId: string; grupoId: string; reabrir?: boolean }): Promise<ResultadoPainel<TableLogEntry[]>> {
  const { campaignId, grupoId } = pedido;
  try {
    const v = await quemPede(campaignId);
    if (!v.ok) return v;
    if (!v.quem.narrador) return { ok: false, erro: "Só o narrador encerra um ataque." };
    const passos = await lerPassos(campaignId, "grupoId", grupoId, true);
    if (!passos.length || passos.some((l) => l.type === "attack_cancelled")) return { ok: false, erro: "Este ataque não está mais disponível." };
    const esperam = passos.filter((l) => l.type !== "attack_resolved");
    if (!esperam.length) return { ok: false, erro: "O dano ainda está entrando." };
    return { ok: true, dados: await Promise.all(esperam.map((l) => escrever(campaignId, v.quem, l, "attack_closed", {
      troca: true, sceneId: txt(l.payload, "sceneId"), grupoId, workflowId: txt(l.payload, "workflowId"), atacanteCharacterId: txt(l.payload, "atacanteCharacterId"), encerrado: pedido.reabrir !== true,
    }))) };
  } catch (e) {
    return { ok: false, erro: mensagemDeErro(e, pedido.reabrir ? "Falha ao reabrir o ataque." : "Falha ao encerrar o ataque.") };
  }
}
